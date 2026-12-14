import crypto from 'node:crypto';

const MEDIAFIRE_API_BASE = 'https://www.mediafire.com/api/1.5';

export interface MediaFireConfig {
  email: string;
  password: string;
  appId: string;
  apiKey: string;
  folderKey?: string;
}

export interface MediaFireAccountStatus {
  configured: boolean;
  connected: boolean;
  email?: string;
  displayName?: string;
  usedStorageBytes?: number;
  storageLimitBytes?: number;
  isPremium?: boolean;
  error?: string;
}

export interface MediaFireFileDetails {
  quickKey: string;
  filename: string;
  sizeBytes: number;
  mimeType: string;
  createdAt?: string;
  normalDownloadUrl: string;
  directDownloadUrl?: string | null;
  viewUrl?: string | null;
}

interface CachedSession {
  token: string;
  obtainedAt: number;
}

let cachedSession: CachedSession | null = null;
const cachedLinks = new Map<
  string,
  { directDownloadUrl?: string | null; normalDownloadUrl: string; fetchedAt: number }
>();

export function getMediaFireConfig(): MediaFireConfig | null {
  const email = (process.env.MEDIAFIRE_EMAIL || '').trim();
  const password = (process.env.MEDIAFIRE_PASSWORD || '').trim();
  const appId = (process.env.MEDIAFIRE_APP_ID || '').trim();
  const apiKey = (process.env.MEDIAFIRE_API_KEY || '').trim();
  const folderKey = (process.env.MEDIAFIRE_FOLDER_KEY || '').trim() || undefined;

  if (!email || !password || !appId) {
    return null;
  }

  return { email, password, appId, apiKey, folderKey };
}

function buildAuthSignature(cfg: MediaFireConfig): string {
  const raw = `${cfg.email}${cfg.password}${cfg.appId}${cfg.apiKey}`;
  return crypto.createHash('sha1').update(raw, 'utf8').digest('hex');
}

function isAllowedMediaFireHost(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    return host === 'mediafire.com' || host.endsWith('.mediafire.com');
  } catch {
    return false;
  }
}

async function postForm(endpoint: string, params: Record<string, string>): Promise<any> {
  const body = new URLSearchParams({
    ...params,
    response_format: 'json',
  });
  const res = await fetch(`${MEDIAFIRE_API_BASE}/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const json = (await res.json()) as { response?: any };
  const payload = json?.response;
  if (!payload || payload.result !== 'Success') {
    const errMsg =
      payload?.message || `MediaFire API error (${payload?.error || res.status})`;
    throw new Error(errMsg);
  }
  return payload;
}

export async function getMediaFireSessionToken(forceRefresh = false): Promise<string> {
  const cfg = getMediaFireConfig();
  if (!cfg) {
    throw new Error(
      'MediaFire credentials are not configured on the server (MEDIAFIRE_EMAIL, MEDIAFIRE_PASSWORD, MEDIAFIRE_APP_ID).'
    );
  }

  if (!forceRefresh && cachedSession && Date.now() - cachedSession.obtainedAt < 8 * 60_000) {
    return cachedSession.token;
  }

  const signature = buildAuthSignature(cfg);
  const payload = await postForm('user/get_session_token.php', {
    email: cfg.email,
    password: cfg.password,
    application_id: cfg.appId,
    signature,
    token_version: '1',
  });

  const token = String(payload.session_token || '').trim();
  if (!token) {
    throw new Error('MediaFire did not return a valid session token.');
  }

  cachedSession = { token, obtainedAt: Date.now() };
  return token;
}

async function withSessionRetry<T>(fn: (token: string) => Promise<T>): Promise<T> {
  const token = await getMediaFireSessionToken(false);
  try {
    return await fn(token);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (/session|token|denied|expired/i.test(msg)) {
      const freshToken = await getMediaFireSessionToken(true);
      return await fn(freshToken);
    }
    throw err;
  }
}

export async function getMediaFireAccountStatus(): Promise<MediaFireAccountStatus> {
  const cfg = getMediaFireConfig();
  if (!cfg) {
    return {
      configured: false,
      connected: false,
    };
  }

  try {
    const info = await withSessionRetry((token) =>
      postForm('user/get_info.php', { session_token: token })
    );
    const userInfo = info.user_info || {};
    return {
      configured: true,
      connected: true,
      email: userInfo.email || cfg.email,
      displayName: userInfo.display_name || userInfo.first_name || cfg.email,
      usedStorageBytes: Number(userInfo.used_storage_size || 0),
      storageLimitBytes: Number(userInfo.storage_limit || 0),
      isPremium: String(userInfo.premium || '').toLowerCase() === 'yes',
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      error: err instanceof Error ? err.message : 'Unable to connect to MediaFire.',
    };
  }
}

export async function listMediaFireRemoteFiles(folderKey?: string): Promise<
  Array<{
    quickKey: string;
    filename: string;
    sizeBytes: number;
    mimeType: string;
    createdAt?: string;
    normalDownloadUrl: string;
  }>
> {
  const cfg = getMediaFireConfig();
  if (!cfg) return [];
  const targetFolder = (folderKey || cfg.folderKey || 'myfiles').trim();

  const payload = await withSessionRetry((token) =>
    postForm('folder/get_content.php', {
      session_token: token,
      folder_key: targetFolder,
      content_type: 'files',
      chunk: '1',
      chunk_size: '100',
    })
  );

  const files = Array.isArray(payload?.folder_content?.files)
    ? payload.folder_content.files
    : [];

  return files.map((f: any) => {
    const quickKey = String(f.quickkey || '');
    const filename = String(f.filename || 'file');
    return {
      quickKey,
      filename,
      sizeBytes: Number(f.size || 0),
      mimeType: String(f.mimetype || 'application/octet-stream'),
      createdAt: f.created ? String(f.created) : undefined,
      normalDownloadUrl: `https://www.mediafire.com/file/${encodeURIComponent(quickKey)}/${encodeURIComponent(filename)}/file`,
    };
  });
}

export async function getMediaFireFileLinks(
  quickKey: string,
  forceRefresh = false
): Promise<{ directDownloadUrl: string | null; normalDownloadUrl: string }> {
  const cleanKey = quickKey.trim();
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(cleanKey)) {
    throw new Error('Invalid MediaFire file identifier.');
  }

  const cached = cachedLinks.get(cleanKey);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < 5 * 60_000) {
    return {
      directDownloadUrl: cached.directDownloadUrl || null,
      normalDownloadUrl: cached.normalDownloadUrl,
    };
  }

  const payload = await withSessionRetry((token) =>
    postForm('file/get_links.php', {
      session_token: token,
      quick_key: cleanKey,
      link_type: 'direct_download,normal_download',
    })
  );

  const linksArr = Array.isArray(payload.links) ? payload.links : [];
  const entry = linksArr[0] || {};
  const rawNormal = String(
    entry.normal_download || `https://www.mediafire.com/file/${encodeURIComponent(cleanKey)}`
  );
  const rawDirect = typeof entry.direct_download === 'string' ? entry.direct_download.trim() : '';

  const normalDownloadUrl = isAllowedMediaFireHost(rawNormal)
    ? rawNormal
    : `https://www.mediafire.com/file/${encodeURIComponent(cleanKey)}`;
  const directDownloadUrl =
    rawDirect && isAllowedMediaFireHost(rawDirect) ? rawDirect : null;

  cachedLinks.set(cleanKey, {
    directDownloadUrl,
    normalDownloadUrl,
    fetchedAt: Date.now(),
  });

  return { directDownloadUrl, normalDownloadUrl };
}

export async function getMediaFireFileInfo(quickKey: string): Promise<MediaFireFileDetails> {
  const cleanKey = quickKey.trim();
  const [infoRes, linksRes] = await Promise.all([
    withSessionRetry((token) =>
      postForm('file/get_info.php', {
        session_token: token,
        quick_key: cleanKey,
      })
    ),
    getMediaFireFileLinks(cleanKey, true),
  ]);

  const fileInfo = infoRes.file_info || {};
  return {
    quickKey: String(fileInfo.quickkey || cleanKey),
    filename: String(fileInfo.filename || 'media'),
    sizeBytes: Number(fileInfo.size || 0),
    mimeType: String(fileInfo.mimetype || 'application/octet-stream'),
    createdAt: fileInfo.created ? String(fileInfo.created) : undefined,
    normalDownloadUrl: linksRes.normalDownloadUrl,
    directDownloadUrl: linksRes.directDownloadUrl,
    viewUrl: typeof fileInfo.links?.view === 'string' ? fileInfo.links.view : null,
  };
}

export async function uploadBufferToMediaFire(input: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  folderKey?: string;
}): Promise<MediaFireFileDetails> {
  const cfg = getMediaFireConfig();
  if (!cfg) {
    throw new Error('MediaFire credentials are not configured on the server.');
  }

  const sha256 = crypto.createHash('sha256').update(input.buffer).digest('hex');
  const safeName = input.filename.replace(/[\r\n"/\\]/g, '_').slice(0, 180) || 'upload.bin';
  const targetFolder = (input.folderKey || cfg.folderKey || '').trim();

  const uploadRes = await withSessionRetry(async (token) => {
    const params = new URLSearchParams({
      session_token: token,
      action_on_duplicate: 'keep',
      response_format: 'json',
    });
    if (targetFolder) {
      params.set('folder_key', targetFolder);
    }

    const res = await fetch(`${MEDIAFIRE_API_BASE}/upload/simple.php?${params.toString()}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Filename': safeName,
        'X-Filesize': String(input.buffer.length),
        'X-Filehash': sha256,
      },
      body: new Uint8Array(input.buffer),
    });

    const json = (await res.json()) as { response?: any };
    const payload = json?.response;
    if (!payload || payload.result !== 'Success') {
      throw new Error(payload?.message || 'MediaFire simple upload failed.');
    }
    return payload;
  });

  const uploadKey = String(uploadRes?.doupload?.key || '').trim();
  if (!uploadKey) {
    throw new Error('MediaFire did not return an upload polling key.');
  }

  // Poll upload/poll_upload.php until status === 99 (complete)
  let quickKey = '';
  for (let attempt = 0; attempt < 30; attempt++) {
    const poll = await withSessionRetry((token) =>
      postForm('upload/poll_upload.php', {
        session_token: token,
        key: uploadKey,
      })
    );
    const doupload = poll.doupload || {};
    const status = String(doupload.status || '');
    const result = String(doupload.result || '');
    if (result && result !== '0') {
      throw new Error(doupload.description || 'MediaFire upload processing failed.');
    }
    if (status === '99' && doupload.quickkey) {
      quickKey = String(doupload.quickkey);
      break;
    }
    await new Promise((r) => setTimeout(r, 1200));
  }

  if (!quickKey) {
    throw new Error('Timed out waiting for MediaFire to finalize the uploaded file.');
  }

  return getMediaFireFileInfo(quickKey);
}

export async function deleteMediaFireRemoteFile(quickKey: string): Promise<void> {
  const cleanKey = quickKey.trim();
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(cleanKey)) {
    throw new Error('Invalid MediaFire file identifier.');
  }
  await withSessionRetry((token) =>
    postForm('file/delete.php', {
      session_token: token,
      quick_key: cleanKey,
    })
  );
  cachedLinks.delete(cleanKey);
}
