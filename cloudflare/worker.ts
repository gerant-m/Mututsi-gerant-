import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  extractSessionToken,
  generateOpaqueToken,
  hashPassword,
  randomHex,
  randomIntCode,
  timingSafeEqualStrings,
  toSafeUser,
  userHasActiveVip,
  verifyCsrfForRequest,
  verifyPassword,
} from './auth.ts';
import {
  addComment,
  addWatchPartyMessage,
  attachTitlesEngagement,
  castAwardVote,
  castNarratorVote,
  claimFirstAdminAtomic,
  commentBelongsToTitle,
  createMovieRequest,
  createNotification,
  createSession,
  createWatchParty,
  deleteComment,
  deleteMediaRecord,
  deleteNarrator,
  deleteSessionByToken,
  deleteSessionsForUser,
  deleteTitle,
  ensureD1Schema,
  exportCatalogBackup,
  getAllNarrators,
  getAllTitles,
  getCommentsForTitle,
  getMediaRecord,
  getMediaRecordByRemoteId,
  getNarratorFollowerMap,
  getNarratorVotesSummary,
  getSettings,
  getTitleByIdOrSlug,
  getUserByEmail,
  getUserById,
  getUserBySessionToken,
  getWatchParty,
  incrementTitleView,
  isAdminSetupRequired,
  isMediaRestrictedToVipOrUnpublished,
  listAllUsers,
  listAwardCycles,
  listCollections,
  listMediaRecords,
  listMovieRequests,
  listNotificationsForUser,
  listPremieres,
  listRedCarpetPosts,
  listSpotlightSelections,
  listVipRequests,
  logAdminAction,
  markNotificationRead,
  rateTitle,
  redactTitleForViewer,
  saveMediaRecord,
  saveSettings,
  saveUser,
  saveVipRequest,
  toggleMovieRequestVote,
  toggleNarratorFollow,
  togglePremiereReminder,
  toggleTitleLike,
  updateMediaRecordLinks,
  updateWatchPartySync,
  upsertNarrator,
  upsertTitle,
} from './db.ts';
import {
  deleteMediaFireRemoteFile,
  getMediaFireAccountStatus,
  getMediaFireFileInfo,
  getMediaFireFileLinks,
  listMediaFireRemoteFiles,
  uploadBytesToMediaFire,
} from './mediafire.ts';
import { sendRegistrationEmails, sendTestEmail } from './email.ts';
import type { D1Database, R2Bucket, WorkerEnv, WorkerExecutionContext } from './types.ts';
import type { Narrator, StoredUser, TitleItem } from '../src/types/cinema.ts';

const DEFAULT_ADS_TXT = 'google.com, pub-7019914801167413, DIRECT, f08c47fec0942fa0';
const MAX_SINGLE_UPLOAD_BYTES = 95 * 1024 * 1024; // Within Cloudflare Workers 100 MB request cap

const ALLOWED_MIME_EXT: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const authAttempts = new Map<string, number[]>();

function isRateLimited(request: Request): boolean {
  const key = request.headers.get('cf-connecting-ip') || 'unknown';
  const now = Date.now();
  const recent = (authAttempts.get(key) || []).filter((ts) => now - ts < 60_000);
  if (recent.length >= 25) return true;
  recent.push(now);
  authAttempts.set(key, recent);
  return false;
}

function safeBasename(raw: string): string {
  const cleaned = raw.replace(/\\/g, '/').split('/').pop() || '';
  return cleaned.trim();
}

function decodeSafeFileName(raw: string, fallback: string): string {
  try {
    return safeBasename(decodeURIComponent(raw)).slice(0, 140) || fallback;
  } catch {
    return safeBasename(raw).slice(0, 140) || fallback;
  }
}

function buildCorsHeaders(request: Request, env: WorkerEnv): Headers {
  const headers = new Headers();
  const origin = request.headers.get('origin');
  const allowed = new Set(
    (env.CORS_ORIGIN || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  if (origin && allowed.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set(
      'Access-Control-Allow-Headers',
      'Authorization, Content-Type, X-Requested-With, X-File-Name, X-Upload-Id, X-Chunk-Index, X-Folder-Key, Range'
    );
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    headers.set('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges');
  }
  return headers;
}

function jsonResponse(
  payload: unknown,
  status = 200,
  extraHeaders?: HeadersInit
): Response {
  const headers = new Headers(extraHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  if (!headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'no-store');
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

async function readJsonBody<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    const text = await request.text();
    if (!text.trim()) return {} as T;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

async function streamR2Object(
  bucket: R2Bucket,
  keys: string[],
  rangeHeader: string | null,
  fallbackMime: string,
  cacheControl: string
): Promise<Response | null> {
  let matchedKey: string | null = null;
  let headObj = null;
  for (const k of keys) {
    const h = await bucket.head(k);
    if (h) {
      matchedKey = k;
      headObj = h;
      break;
    }
  }
  if (!matchedKey || !headObj) return null;

  const fileSize = headObj.size;
  const contentType = headObj.httpMetadata?.contentType || fallbackMime || 'application/octet-stream';

  if (rangeHeader) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader.trim());
    if (!match) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${fileSize}` },
      });
    }
    const start = Number(match[1]);
    const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= fileSize || start > end) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${fileSize}` },
      });
    }
    const length = end - start + 1;
    const obj = await bucket.get(matchedKey, { range: { offset: start, length } });
    if (!obj) return null;
    return new Response(obj.body, {
      status: 206,
      headers: {
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Content-Length': String(length),
        'Cache-Control': cacheControl,
      },
    });
  }

  const obj = await bucket.get(matchedKey);
  if (!obj) return null;
  return new Response(obj.body, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(fileSize),
      'Cache-Control': cacheControl,
    },
  });
}

async function testR2Status(env: WorkerEnv): Promise<{
  configured: boolean;
  connected: boolean;
  bucket?: string;
  objectCount?: number;
  totalBytes?: number;
  error?: string;
}> {
  if (!env.MEDIA_BUCKET) {
    return { configured: false, connected: false };
  }
  try {
    const listed = await env.MEDIA_BUCKET.list({ limit: 100 });
    const totalBytes = listed.objects.reduce((sum, o) => sum + (o.size || 0), 0);
    return {
      configured: true,
      connected: true,
      bucket: 'MEDIA_BUCKET (Cloudflare R2)',
      objectCount: listed.objects.length,
      totalBytes,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      bucket: 'MEDIA_BUCKET (Cloudflare R2)',
      error: err instanceof Error ? err.message : 'Unable to read Cloudflare R2 bucket.',
    };
  }
}

interface UploadSessionState {
  mediaId: string;
  fileName: string;
  r2Key: string;
  r2UploadId: string;
  mimeType: string;
}

function isSafePublicHttpUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h.endsWith('.local') ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
      h.startsWith('169.254.')
    ) {
      return null;
    }
    return u.toString();
  } catch {
    return null;
  }
}

async function resolveGoogleShareImageUrl(raw?: string): Promise<string | undefined> {
  const trimmed = (raw || '').trim();
  if (!trimmed) return undefined;
  let currentUrl: string;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    const isGoogleShare =
      host === 'share.google' ||
      ((host === 'google.com' || host.endsWith('.google.com')) && u.pathname === '/share.google');
    if (!isGoogleShare || u.protocol !== 'https:') {
      return trimmed;
    }
    currentUrl = u.toString();
  } catch {
    return trimmed;
  }

  for (let hop = 0; hop < 4; hop++) {
    try {
      const parsed = new URL(currentUrl);
      const host = parsed.hostname.toLowerCase();
      if ((host === 'google.com' || host.endsWith('.google.com')) && parsed.pathname === '/imgres') {
        const img = parsed.searchParams.get('imgurl');
        const safe = img ? isSafePublicHttpUrl(img) : null;
        if (safe) return safe;
      }
      if ((host === 'google.com' || host.endsWith('.google.com')) && parsed.pathname === '/url') {
        const target = parsed.searchParams.get('url') || parsed.searchParams.get('q');
        const safe = target ? isSafePublicHttpUrl(target) : null;
        if (safe) return safe;
      }
      const isAllowedGoogleHop =
        host === 'share.google' || host === 'google.com' || host.endsWith('.google.com');
      if (!isAllowedGoogleHop) break;

      const resp = await fetch(currentUrl, { redirect: 'manual' });
      const loc = resp.headers.get('location');
      if (!loc || resp.status < 300 || resp.status >= 400) break;
      currentUrl = new URL(loc, currentUrl).toString();
    } catch {
      break;
    }
  }
  return trimmed;
}

function sanitizePublicActionUrl(raw: string): string {
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}

async function handleApiRequest(
  request: Request,
  env: WorkerEnv,
  url: URL,
  ctx?: WorkerExecutionContext
): Promise<Response> {
  const method = request.method.toUpperCase();
  const path = url.pathname;
  const corsHeaders = buildCorsHeaders(request, env);

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  // /ads.txt works even before D1 is bound
  if (path === '/ads.txt' && method === 'GET') {
    let content = (env.ADS_TXT_CONTENT || '').trim();
    if (env.DB) {
      try {
        await ensureD1Schema(env.DB);
        const settings = await getSettings(env.DB);
        if (settings.adsTxtContent?.trim()) {
          content = settings.adsTxtContent.trim();
        }
      } catch {
        // fallback to env/default
      }
    }
    return new Response(content || DEFAULT_ADS_TXT, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  }

  // Require Cloudflare D1 binding for all /api/* routes
  if (!env.DB) {
    if (path === '/api/health') {
      return jsonResponse(
        {
          ok: false,
          service: 'KEGAFILMS.NET',
          db: 'unconfigured',
          error:
            'Cloudflare D1 database binding "DB" is missing. Bind a D1 database named DB in Cloudflare Workers Settings -> Bindings.',
        },
        503,
        corsHeaders
      );
    }
    return jsonResponse(
      {
        error:
          'Cloudflare D1 database binding "DB" is missing. Bind your D1 database as DB in Cloudflare Workers Settings -> Bindings.',
      },
      503,
      corsHeaders
    );
  }

  const db: D1Database = env.DB;
  await ensureD1Schema(db);

  if (path === '/api/health' && method === 'GET') {
    try {
      await db.prepare('SELECT 1 as ok').first();
      return jsonResponse(
        {
          ok: true,
          service: 'KEGAFILMS.NET',
          db: 'ok',
          storage: env.MEDIA_BUCKET ? 'r2' : 'unconfigured',
        },
        200,
        corsHeaders
      );
    } catch (err) {
      return jsonResponse(
        {
          ok: false,
          service: 'KEGAFILMS.NET',
          db: 'unavailable',
          error: err instanceof Error ? err.message : 'Database check failed.',
        },
        503,
        corsHeaders
      );
    }
  }

  // Public Mobile Money (PawaPay API v1) endpoints for Buy Me a Coffee support flow
  const getPawaPayConfig = () => {
    const token = (env.PAWAPAY_API_TOKEN || '').trim();
    const isSandbox = (env.PAWAPAY_ENV || '').trim().toLowerCase() === 'sandbox';
    return {
      configured: token.length > 0,
      token,
      environment: isSandbox ? 'sandbox' : 'production',
      baseUrl: isSandbox ? 'https://api.sandbox.pawapay.cloud' : 'https://api.pawapay.cloud',
    } as const;
  };

  if (path === '/api/payments/config' && method === 'GET') {
    const cfg = getPawaPayConfig();
    return jsonResponse(
      {
        pawapayConfigured: cfg.configured,
        environment: cfg.environment,
        currency: 'RWF',
        providers: ['MTN', 'AIRTEL'],
      },
      200,
      corsHeaders
    );
  }

  if (path === '/api/payments/pawapay/deposit' && method === 'POST') {
    const cfg = getPawaPayConfig();
    if (!cfg.configured) {
      return jsonResponse(
        {
          error: 'Automatic Mobile Money push is not configured yet. Please use direct MoMo USSD.',
          pawapayConfigured: false,
        },
        503,
        corsHeaders
      );
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const rawProvider = typeof body.provider === 'string' ? body.provider.trim().toUpperCase() : '';
    if (rawProvider !== 'MTN' && rawProvider !== 'AIRTEL') {
      return jsonResponse({ error: 'Please select MTN or Airtel.' }, 400, corsHeaders);
    }
    const correspondent = rawProvider === 'AIRTEL' ? 'AIRTEL_OAPI_RWA' : 'MTN_MOMO_RWA';

    const rawAmount = Number(body.amount);
    const amountInt = Math.floor(rawAmount);
    if (!Number.isFinite(rawAmount) || amountInt < 100 || amountInt > 500000) {
      return jsonResponse(
        { error: 'Amount must be between 100 RWF and 500,000 RWF.' },
        400,
        corsHeaders
      );
    }

    const rawPhoneDigits = (typeof body.phoneNumber === 'string' ? body.phoneNumber : '').replace(/[^\d]/g, '');
    const msisdn = /^07[2389]\d{7}$/.test(rawPhoneDigits)
      ? `250${rawPhoneDigits.slice(1)}`
      : /^2507[2389]\d{7}$/.test(rawPhoneDigits)
        ? rawPhoneDigits
        : null;
    if (!msisdn) {
      return jsonResponse(
        { error: 'Enter a valid Rwanda phone number (e.g. 078xxxxxxx or 073xxxxxxx).' },
        400,
        corsHeaders
      );
    }

    const depositId = crypto.randomUUID();
    const payload = {
      depositId,
      amount: String(amountInt),
      currency: 'RWF',
      correspondent,
      payer: {
        type: 'MSISDN',
        address: { value: msisdn },
      },
      customerTimestamp: new Date().toISOString(),
      statementDescription: 'KEGAFILMS Coffee',
    };

    try {
      const upstream = await fetch(`${cfg.baseUrl}/deposits`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
      if (!upstream.ok) {
        const rejection =
          (data.rejectionReason as { rejectionMessage?: string } | undefined)?.rejectionMessage ||
          (typeof data.errorMessage === 'string' ? data.errorMessage : '') ||
          'Mobile Money provider rejected this request.';
        return jsonResponse({ error: rejection, status: 'REJECTED' }, 400, corsHeaders);
      }

      return jsonResponse(
        {
          depositId: typeof data.depositId === 'string' ? data.depositId : depositId,
          status: typeof data.status === 'string' ? data.status : 'ACCEPTED',
          provider: rawProvider,
          amount: amountInt,
          currency: 'RWF',
        },
        201,
        corsHeaders
      );
    } catch {
      return jsonResponse(
        { error: 'Could not reach Mobile Money gateway. Please try again.' },
        502,
        corsHeaders
      );
    }
  }

  const pawapayStatusMatch = path.match(/^\/api\/payments\/pawapay\/status\/([^/]+)$/);
  if (pawapayStatusMatch && method === 'GET') {
    const cfg = getPawaPayConfig();
    if (!cfg.configured) {
      return jsonResponse({ error: 'Mobile Money gateway is not configured.' }, 503, corsHeaders);
    }
    const depositId = decodeURIComponent(pawapayStatusMatch[1] || '').trim();
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRe.test(depositId)) {
      return jsonResponse({ error: 'Invalid deposit reference.' }, 400, corsHeaders);
    }
    try {
      const upstream = await fetch(`${cfg.baseUrl}/deposits/${encodeURIComponent(depositId)}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          Accept: 'application/json',
        },
      });
      const data = (await upstream.json().catch(() => null)) as unknown;
      const record = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
      if (!upstream.ok || !record) {
        return jsonResponse({ depositId, status: 'SUBMITTED' }, 200, corsHeaders);
      }
      const status = typeof record.status === 'string' ? record.status : 'SUBMITTED';
      const failureReason =
        (record.failureReason as { failureMessage?: string } | undefined)?.failureMessage ||
        (record.rejectionReason as { rejectionMessage?: string } | undefined)?.rejectionMessage ||
        null;
      return jsonResponse({ depositId, status, failureReason }, 200, corsHeaders);
    } catch {
      return jsonResponse(
        { error: 'Could not check payment status right now.' },
        502,
        corsHeaders
      );
    }
  }

  // Attach authenticated user & validate CSRF
  const authToken = extractSessionToken(request);
  const authUser: StoredUser | null = authToken
    ? await getUserBySessionToken(db, authToken)
    : null;

  if (!verifyCsrfForRequest(request)) {
    return jsonResponse({ error: 'Cross-site request validation failed.' }, 403, corsHeaders);
  }

  const requireAuth = (): Response | null => {
    if (!authUser) {
      return jsonResponse({ error: 'Sign in required.' }, 401, corsHeaders);
    }
    if (authUser.status === 'suspended') {
      return jsonResponse({ error: 'Account is suspended.' }, 403, corsHeaders);
    }
    return null;
  };

  const requireAdmin = (): Response | null => {
    if (!authUser) {
      return jsonResponse({ error: 'Authentication required.' }, 401, corsHeaders);
    }
    if (authUser.role !== 'admin') {
      return jsonResponse({ error: 'Administrator access required.' }, 403, corsHeaders);
    }
    if (authUser.status === 'suspended') {
      return jsonResponse({ error: 'Account is suspended.' }, 403, corsHeaders);
    }
    return null;
  };

  // ==================== AUTH ROUTES ====================
  if (path === '/api/auth/session' && method === 'GET') {
    const [settings, adminSetupRequired] = await Promise.all([
      getSettings(db),
      isAdminSetupRequired(db),
    ]);
    return jsonResponse(
      {
        user: authUser ? toSafeUser(authUser) : null,
        adminSetupRequired,
        passcodeLoginEnabled: Boolean((env.ADMIN_PASSCODE || '').trim()),
        siteName: settings.siteName,
      },
      200,
      corsHeaders
    );
  }

  if (path === '/api/auth/register' && method === 'POST') {
    if (isRateLimited(request)) {
      return jsonResponse({ error: 'Too many authentication attempts. Please wait a minute.' }, 429, corsHeaders);
    }
    const body = await readJsonBody<{ name?: string; email?: string; password?: string }>(request);
    if (!body) return jsonResponse({ error: 'Invalid JSON payload.' }, 400, corsHeaders);

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!name || name.length < 2) {
      return jsonResponse({ error: 'Please enter your name (at least 2 characters).' }, 400, corsHeaders);
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse({ error: 'Please enter a valid email address.' }, 400, corsHeaders);
    }
    if (password.length < 6) {
      return jsonResponse({ error: 'Password must be at least 6 characters.' }, 400, corsHeaders);
    }
    if (await getUserByEmail(db, email)) {
      return jsonResponse({ error: 'An account with this email already exists.' }, 409, corsHeaders);
    }

    const { hash, salt } = hashPassword(password);
    const newUser: StoredUser = {
      id: `usr_${randomHex(8)}`,
      name,
      email,
      passwordHash: hash,
      passwordSalt: salt,
      role: 'user',
      status: 'active',
      vipStatus: 'none',
      vipPlan: null,
      vipExpiresAt: null,
      myList: [],
      watchLater: [],
      watchHistory: [],
      preferredGenres: [],
      preferredNarratorIds: [],
      createdAt: new Date().toISOString(),
    };
    await saveUser(db, newUser);
    const rawToken = generateOpaqueToken();
    await createSession(db, newUser.id, rawToken);

    const sendEmailsTask = (async () => {
      try {
        const siteSettings = await getSettings(db);
        const result = await sendRegistrationEmails(env, {
          userName: newUser.name,
          userEmail: newUser.email,
          userId: newUser.id,
          registeredAt: newUser.createdAt,
          siteOrigin: url.origin,
          siteName: siteSettings?.siteName || 'KEGAFILMS',
          contactEmail: siteSettings?.contactEmail,
        });
        if (result.configured && result.errors.length > 0) {
          console.error('[KEGAFILMS email]', result.errors.join(' | '));
        }
        await db
          .prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)')
          .bind(
            'email_last_status',
            JSON.stringify({
              at: new Date().toISOString(),
              configured: result.configured,
              adminSent: result.adminSent,
              userSent: result.userSent,
              errors: result.errors,
            })
          )
          .run();
      } catch (err) {
        console.error('[KEGAFILMS email] Unexpected error:', err instanceof Error ? err.message : String(err));
      }
    })();

    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(sendEmailsTask);
    } else {
      void sendEmailsTask;
    }

    const headers = new Headers(corsHeaders);
    headers.append('Set-Cookie', buildSessionCookieHeader(rawToken));
    return jsonResponse({ user: toSafeUser(newUser), token: rawToken }, 200, headers);
  }

  if (path === '/api/auth/login' && method === 'POST') {
    if (isRateLimited(request)) {
      return jsonResponse({ error: 'Too many authentication attempts. Please wait a minute.' }, 429, corsHeaders);
    }
    const body = await readJsonBody<{ email?: string; password?: string }>(request);
    if (!body) return jsonResponse({ error: 'Invalid JSON payload.' }, 400, corsHeaders);

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!email || !password) {
      return jsonResponse({ error: 'Email and password are required.' }, 400, corsHeaders);
    }

    const user = await getUserByEmail(db, email);
    if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
      return jsonResponse({ error: 'Invalid email or password.' }, 401, corsHeaders);
    }
    if (user.status === 'suspended') {
      return jsonResponse({ error: 'This account has been suspended.' }, 403, corsHeaders);
    }

    const rawToken = generateOpaqueToken();
    await createSession(db, user.id, rawToken);
    const headers = new Headers(corsHeaders);
    headers.append('Set-Cookie', buildSessionCookieHeader(rawToken));
    return jsonResponse({ user: toSafeUser(user), token: rawToken }, 200, headers);
  }

  if (path === '/api/auth/admin/claim' && method === 'POST') {
    if (isRateLimited(request)) {
      return jsonResponse({ error: 'Too many authentication attempts. Please wait a minute.' }, 429, corsHeaders);
    }
    if (!(await isAdminSetupRequired(db))) {
      return jsonResponse({ error: 'An administrator account has already been claimed.' }, 403, corsHeaders);
    }
    const body = await readJsonBody<{ name?: string; email?: string; password?: string }>(request);
    if (!body) return jsonResponse({ error: 'Invalid JSON payload.' }, 400, corsHeaders);

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!name || !email || password.length < 8) {
      return jsonResponse({ error: 'Valid name, email, and password (8+ chars) are required.' }, 400, corsHeaders);
    }

    try {
      const admin = await claimFirstAdminAtomic(db, email, name, password);
      const rawToken = generateOpaqueToken();
      await createSession(db, admin.id, rawToken);
      const headers = new Headers(corsHeaders);
      headers.append('Set-Cookie', buildSessionCookieHeader(rawToken));
      return jsonResponse({ user: toSafeUser(admin), token: rawToken }, 200, headers);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'ADMIN_ALREADY_CLAIMED') {
        return jsonResponse({ error: 'Administrator already claimed.' }, 403, corsHeaders);
      }
      return jsonResponse({ error: 'Unable to complete admin setup.' }, 400, corsHeaders);
    }
  }

  if (path === '/api/auth/admin/passcode' && method === 'POST') {
    if (isRateLimited(request)) {
      return jsonResponse({ error: 'Too many authentication attempts. Please wait a minute.' }, 429, corsHeaders);
    }
    const configuredPasscode = (env.ADMIN_PASSCODE || '').trim();
    if (!configuredPasscode) {
      return jsonResponse(
        { error: 'Server ADMIN_PASSCODE is not configured. Sign in with your admin email and password.' },
        400,
        corsHeaders
      );
    }
    const body = await readJsonBody<{ passcode?: string }>(request);
    const passcode = typeof body?.passcode === 'string' ? body.passcode.trim() : '';
    if (!passcode || !timingSafeEqualStrings(passcode, configuredPasscode)) {
      return jsonResponse({ error: 'Invalid admin passcode.' }, 401, corsHeaders);
    }

    const existingAdminRow = await db
      .prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at ASC LIMIT 1")
      .first<{ id: string }>();
    let adminUser = existingAdminRow ? await getUserById(db, existingAdminRow.id) : null;

    if (adminUser && adminUser.status === 'suspended') {
      return jsonResponse({ error: 'Administrator account is suspended.' }, 403, corsHeaders);
    }

    if (!adminUser) {
      adminUser = {
        id: `adm_${randomHex(8)}`,
        name: 'KEGAFILMS Admin',
        email: 'admin@kegafilms.net',
        role: 'admin',
        status: 'active',
        vipStatus: 'active',
        vipPlan: 'annual',
        vipExpiresAt: null,
        myList: [],
        watchLater: [],
        watchHistory: [],
        preferredGenres: [],
        preferredNarratorIds: [],
        createdAt: new Date().toISOString(),
      };
      await saveUser(db, adminUser);
    }

    const rawToken = generateOpaqueToken();
    await createSession(db, adminUser.id, rawToken);
    const headers = new Headers(corsHeaders);
    headers.append('Set-Cookie', buildSessionCookieHeader(rawToken));
    return jsonResponse({ user: toSafeUser(adminUser), token: rawToken }, 200, headers);
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    if (authToken) {
      await deleteSessionByToken(db, authToken);
    }
    const headers = new Headers(corsHeaders);
    headers.append('Set-Cookie', buildClearSessionCookieHeader());
    return jsonResponse({ ok: true }, 200, headers);
  }

  if (path === '/api/auth/forgot-password' && method === 'POST') {
    if (isRateLimited(request)) {
      return jsonResponse({ error: 'Too many attempts. Please wait a minute.' }, 429, corsHeaders);
    }
    const body = await readJsonBody<{ email?: string }>(request);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const user = email ? await getUserByEmail(db, email) : null;
    if (!user) {
      return jsonResponse(
        { ok: true, message: 'If an account matches that email, a reset request was registered.' },
        200,
        corsHeaders
      );
    }
    const code = randomIntCode(100000, 999999);
    const { hash, salt } = hashPassword(code);
    await db
      .prepare(
        'INSERT OR REPLACE INTO password_resets (email, code_hash, code_salt, attempts, expires_at) VALUES (?, ?, ?, 0, ?)'
      )
      .bind(email, hash, salt, Date.now() + 15 * 60_000)
      .run();
    return jsonResponse(
      {
        ok: true,
        message: 'Reset code generated. Contact KEGAFILMS WhatsApp support or enter your 6-digit verification code.',
      },
      200,
      corsHeaders
    );
  }

  if (path === '/api/auth/reset-password' && method === 'POST') {
    if (isRateLimited(request)) {
      return jsonResponse({ error: 'Too many attempts. Please wait a minute.' }, 429, corsHeaders);
    }
    const body = await readJsonBody<{ email?: string; code?: string; newPassword?: string }>(request);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    if (!email || !code || newPassword.length < 6) {
      return jsonResponse(
        { error: 'Email, verification code, and new password (6+ chars) are required.' },
        400,
        corsHeaders
      );
    }

    const row = await db
      .prepare('SELECT code_hash, code_salt, attempts, expires_at FROM password_resets WHERE email = ?')
      .bind(email)
      .first<{ code_hash: string; code_salt: string; attempts: number; expires_at: number }>();

    if (!row || row.expires_at < Date.now() || row.attempts >= 5) {
      await db.prepare('DELETE FROM password_resets WHERE email = ?').bind(email).run();
      return jsonResponse({ error: 'Verification code expired or exceeded max attempts.' }, 400, corsHeaders);
    }

    if (!verifyPassword(code, row.code_hash, row.code_salt)) {
      const nextAttempts = row.attempts + 1;
      if (nextAttempts >= 5) {
        await db.prepare('DELETE FROM password_resets WHERE email = ?').bind(email).run();
      } else {
        await db
          .prepare('UPDATE password_resets SET attempts = ? WHERE email = ?')
          .bind(nextAttempts, email)
          .run();
      }
      return jsonResponse({ error: 'Invalid verification code.' }, 401, corsHeaders);
    }

    const user = await getUserByEmail(db, email);
    if (!user) {
      return jsonResponse({ error: 'Account not found.' }, 404, corsHeaders);
    }

    const { hash, salt } = hashPassword(newPassword);
    user.passwordHash = hash;
    user.passwordSalt = salt;
    await saveUser(db, user);
    await db.prepare('DELETE FROM password_resets WHERE email = ?').bind(email).run();
    await deleteSessionsForUser(db, user.id);
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  // ==================== PUBLIC CATALOG & COMMUNITY ====================
  if (path === '/api/catalog' && method === 'GET') {
    const isAdmin = authUser?.role === 'admin';
    const [rawTitles, rawNarrators, settings, collections, spotlightSelections, redCarpetPosts, premieres, followerMap] =
      await Promise.all([
        getAllTitles(db, isAdmin),
        getAllNarrators(db),
        getSettings(db),
        listCollections(db),
        listSpotlightSelections(db),
        listRedCarpetPosts(db),
        listPremieres(db, authUser?.id),
        getNarratorFollowerMap(db, authUser?.id),
      ]);
    const narrators = rawNarrators.map((n) => ({
      ...n,
      followersCount: followerMap.counts[n.id] ?? (n.followersCount || 0),
      isFollowedByUser: followerMap.followedIds.has(n.id),
    }));
    const redactedTitles = rawTitles.map((t) => (isAdmin ? t : redactTitleForViewer(t, authUser)));
    const titles = await attachTitlesEngagement(db, redactedTitles, authUser?.id);
    return jsonResponse(
      { titles, narrators, settings, collections, spotlightSelections, redCarpetPosts, premieres },
      200,
      corsHeaders
    );
  }

  if (path === '/api/community' && method === 'GET') {
    const [awards, redCarpetPosts, premieres, collections, movieRequests, narratorVotes] =
      await Promise.all([
        listAwardCycles(db, authUser?.id),
        listRedCarpetPosts(db),
        listPremieres(db, authUser?.id),
        listCollections(db),
        listMovieRequests(db, authUser?.id),
        getNarratorVotesSummary(db, authUser?.id),
      ]);
    return jsonResponse(
      { awards, redCarpetPosts, premieres, collections, movieRequests, narratorVotes },
      200,
      corsHeaders
    );
  }

  const narVoteMatch = path.match(/^\/api\/narrators\/([^/]+)\/vote$/);
  if (narVoteMatch && method === 'POST') {
    const denied = requireAuth();
    if (denied) return denied;
    const narratorId = decodeURIComponent(narVoteMatch[1]).trim();
    const narrators = await getAllNarrators(db);
    if (!narrators.some((n) => n.id === narratorId)) {
      return jsonResponse({ error: 'Interpreter not found.' }, 404, corsHeaders);
    }
    const narratorVotes = await castNarratorVote(db, narratorId, authUser!.id);
    return jsonResponse({ ok: true, narratorVotes }, 200, corsHeaders);
  }

  const narFollowMatch = path.match(/^\/api\/narrators\/([^/]+)\/follow$/);
  if (narFollowMatch && method === 'POST') {
    const denied = requireAuth();
    if (denied) return denied;
    const narratorId = decodeURIComponent(narFollowMatch[1]).trim();
    const narrators = await getAllNarrators(db);
    if (!narrators.some((n) => n.id === narratorId)) {
      return jsonResponse({ error: 'Interpreter not found.' }, 404, corsHeaders);
    }
    const result = await toggleNarratorFollow(db, narratorId, authUser!.id);
    return jsonResponse({ ok: true, ...result }, 200, corsHeaders);
  }

  // Watch Party rooms (D1-backed synced viewing + live chat)
  if (path === '/api/watch-parties' && method === 'POST') {
    if (isRateLimited(request)) {
      return jsonResponse({ error: 'Too many requests. Please slow down.' }, 429, corsHeaders);
    }
    const body = (await readJsonBody<Record<string, unknown>>(request)) || {};
    const titleId = typeof body.titleId === 'string' ? body.titleId.trim().slice(0, 120) : '';
    if (!titleId || !(await getTitleByIdOrSlug(db, titleId, false))) {
      return jsonResponse({ error: 'Title not found.' }, 404, corsHeaders);
    }
    const episodeId = typeof body.episodeId === 'string' ? body.episodeId.trim().slice(0, 120) : null;
    const hostName =
      authUser?.name ||
      (typeof body.hostName === 'string' && body.hostName.trim()) ||
      'Host';
    const party = await createWatchParty(db, {
      titleId,
      episodeId,
      hostName,
      hostUserId: authUser?.id || null,
      currentSeconds: Number(body.currentSeconds) || 0,
      isPlaying: Boolean(body.isPlaying),
    });
    return jsonResponse({ party }, 200, corsHeaders);
  }

  const wpSyncMatch = path.match(/^\/api\/watch-parties\/([^/]+)\/sync$/);
  if (wpSyncMatch && method === 'POST') {
    const code = decodeURIComponent(wpSyncMatch[1]).trim().toUpperCase();
    const existing = await getWatchParty(db, code);
    if (!existing) return jsonResponse({ error: 'Watch Party room not found.' }, 404, corsHeaders);
    if (existing.hostUserId && authUser?.id !== existing.hostUserId && authUser?.role !== 'admin') {
      return jsonResponse({ error: 'Only the host can sync playback time.' }, 403, corsHeaders);
    }
    const body = (await readJsonBody<Record<string, unknown>>(request)) || {};
    const ok = await updateWatchPartySync(
      db,
      code,
      Number(body.currentSeconds) || 0,
      Boolean(body.isPlaying)
    );
    return jsonResponse({ ok }, 200, corsHeaders);
  }

  const wpMsgMatch = path.match(/^\/api\/watch-parties\/([^/]+)\/messages$/);
  if (wpMsgMatch && method === 'POST') {
    if (isRateLimited(request)) {
      return jsonResponse({ error: 'Too many messages. Please slow down.' }, 429, corsHeaders);
    }
    const code = decodeURIComponent(wpMsgMatch[1]).trim().toUpperCase();
    const body = (await readJsonBody<Record<string, unknown>>(request)) || {};
    const senderName =
      authUser?.name ||
      (typeof body.senderName === 'string' ? body.senderName.trim() : '') ||
      'Umushyitsi';
    const text = typeof body.body === 'string' ? body.body : '';
    const message = await addWatchPartyMessage(db, code, senderName, text);
    if (!message) return jsonResponse({ error: 'Could not send message.' }, 400, corsHeaders);
    return jsonResponse({ message }, 200, corsHeaders);
  }

  const wpGetMatch = path.match(/^\/api\/watch-parties\/([^/]+)$/);
  if (wpGetMatch && method === 'GET') {
    const party = await getWatchParty(db, decodeURIComponent(wpGetMatch[1]));
    if (!party) return jsonResponse({ error: 'Watch Party room not found or expired.' }, 404, corsHeaders);
    return jsonResponse({ party }, 200, corsHeaders);
  }

  if (path === '/api/resolve-image' && method === 'GET') {
    const rawTarget = url.searchParams.get('url')?.trim() || '';
    if (!rawTarget) {
      return jsonResponse({ error: 'Image URL is required.' }, 400, corsHeaders);
    }
    const resolved = await resolveGoogleShareImageUrl(rawTarget);
    if (!resolved || resolved === rawTarget) {
      return jsonResponse({ error: 'Unable to resolve image target.' }, 404, corsHeaders);
    }
    const headers = new Headers(corsHeaders);
    headers.set('Cache-Control', 'public, max-age=86400');
    headers.set('Location', resolved);
    return new Response(null, { status: 302, headers });
  }

  const titleViewMatch = path.match(/^\/api\/titles\/([^/]+)\/view$/);
  if (titleViewMatch && method === 'POST') {
    const views = await incrementTitleView(db, decodeURIComponent(titleViewMatch[1]));
    return jsonResponse({ ok: true, views }, 200, corsHeaders);
  }

  const titleLikeMatch = path.match(/^\/api\/titles\/([^/]+)\/like$/);
  if (titleLikeMatch && method === 'POST') {
    const denied = requireAuth();
    if (denied) return denied;
    const title = await getTitleByIdOrSlug(db, decodeURIComponent(titleLikeMatch[1]), false);
    if (!title) return jsonResponse({ error: 'Title not found.' }, 404, corsHeaders);
    const result = await toggleTitleLike(db, title.id, authUser!.id);
    return jsonResponse({ ok: true, ...result }, 200, corsHeaders);
  }

  const titleRateMatch = path.match(/^\/api\/titles\/([^/]+)\/rate$/);
  if (titleRateMatch && method === 'POST') {
    const denied = requireAuth();
    if (denied) return denied;
    const title = await getTitleByIdOrSlug(db, decodeURIComponent(titleRateMatch[1]), false);
    if (!title) return jsonResponse({ error: 'Title not found.' }, 404, corsHeaders);
    const body = await readJsonBody<{ rating?: unknown }>(request);
    const rating = Number(body?.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return jsonResponse({ error: 'Rating must be a whole number from 1 to 5.' }, 400, corsHeaders);
    }
    const result = await rateTitle(db, title.id, authUser!.id, rating);
    return jsonResponse({ ok: true, ...result }, 200, corsHeaders);
  }

  const titleCommentMatch = path.match(/^\/api\/titles\/([^/]+)\/comments$/);
  if (titleCommentMatch && method === 'POST') {
    const denied = requireAuth();
    if (denied) return denied;
    const title = await getTitleByIdOrSlug(db, decodeURIComponent(titleCommentMatch[1]), false);
    if (!title) return jsonResponse({ error: 'Title not found.' }, 404, corsHeaders);
    const body = await readJsonBody<{ body?: string; parentId?: string }>(request);
    const text = typeof body?.body === 'string' ? body.body.trim() : '';
    if (!text || text.length > 1000) {
      return jsonResponse({ error: 'Comment must be between 1 and 1000 characters.' }, 400, corsHeaders);
    }
    const rawParentId = typeof body?.parentId === 'string' ? body.parentId.trim() : '';
    if (rawParentId && !(await commentBelongsToTitle(db, rawParentId, title.id))) {
      return jsonResponse({ error: 'Parent comment not found on this title.' }, 400, corsHeaders);
    }
    const comment = await addComment(
      db,
      title.id,
      authUser!.id,
      authUser!.name,
      text,
      rawParentId || null
    );
    return jsonResponse({ comment }, 200, corsHeaders);
  }

  const titleDetailMatch = path.match(/^\/api\/titles\/([^/]+)$/);
  if (titleDetailMatch && method === 'GET') {
    const isAdmin = authUser?.role === 'admin';
    const raw = await getTitleByIdOrSlug(db, decodeURIComponent(titleDetailMatch[1]), isAdmin);
    if (!raw) return jsonResponse({ error: 'Title not found.' }, 404, corsHeaders);
    const redacted = isAdmin ? raw : redactTitleForViewer(raw, authUser);
    const [title] = await attachTitlesEngagement(db, [redacted], authUser?.id);
    const comments = await getCommentsForTitle(db, raw.id);
    return jsonResponse({ title, comments }, 200, corsHeaders);
  }

  // ==================== MEDIA STREAMING & VIP GATING ====================
  const mediaMatch = path.match(/^\/api\/media\/([^/]+)$/);
  if (mediaMatch && method === 'GET') {
    const mediaId = decodeURIComponent(mediaMatch[1]);
    const record = await getMediaRecord(db, mediaId);
    if (!record) return jsonResponse({ error: 'Media not found.' }, 404, corsHeaders);

    const access = await isMediaRestrictedToVipOrUnpublished(db, record.id);
    if (access.unpublishedRestricted && authUser?.role !== 'admin') {
      return jsonResponse({ error: 'This title is not published yet.' }, 403, corsHeaders);
    }
    if (access.vipRestricted && !userHasActiveVip(authUser)) {
      return jsonResponse({ error: 'VIP membership required to stream this title.' }, 403, corsHeaders);
    }

    if (!env.MEDIA_BUCKET) {
      return jsonResponse(
        { error: 'Cloudflare R2 storage binding "MEDIA_BUCKET" is not configured.' },
        503,
        corsHeaders
      );
    }

    const cacheControl =
      access.vipRestricted || access.unpublishedRestricted
        ? 'private, no-store'
        : 'public, max-age=86400';
    const streamed = await streamR2Object(
      env.MEDIA_BUCKET,
      [`media/${record.fileName}`, record.fileName],
      request.headers.get('range'),
      record.mimeType,
      cacheControl
    );
    if (!streamed) {
      return jsonResponse({ error: 'Media file unavailable in R2 storage.' }, 404, corsHeaders);
    }
    return streamed;
  }

  const cloudMediaMatch = path.match(/^\/api\/cloud-media\/(.+)$/);
  if (cloudMediaMatch && method === 'GET') {
    let key = '';
    try {
      key = decodeURIComponent(cloudMediaMatch[1]).trim();
    } catch {
      return jsonResponse({ error: 'Invalid media key encoding.' }, 400, corsHeaders);
    }
    if (!key || key.includes('..') || key.startsWith('/') || key.includes('\\')) {
      return jsonResponse({ error: 'Invalid media key.' }, 400, corsHeaders);
    }

    const access = await isMediaRestrictedToVipOrUnpublished(db, key);
    if (access.unpublishedRestricted && authUser?.role !== 'admin') {
      return jsonResponse({ error: 'This media is not published yet.' }, 403, corsHeaders);
    }
    if (access.vipRestricted && !userHasActiveVip(authUser)) {
      return jsonResponse({ error: 'VIP membership required to stream this cloud media.' }, 403, corsHeaders);
    }

    if (!env.MEDIA_BUCKET) {
      return jsonResponse(
        { error: 'Cloudflare R2 storage binding "MEDIA_BUCKET" is not configured.' },
        503,
        corsHeaders
      );
    }

    const cacheControl =
      access.vipRestricted || access.unpublishedRestricted
        ? 'private, no-store'
        : 'private, max-age=300';
    const streamed = await streamR2Object(
      env.MEDIA_BUCKET,
      [key, `media/${key}`],
      request.headers.get('range'),
      'application/octet-stream',
      cacheControl
    );
    if (!streamed) {
      return jsonResponse({ error: 'Cloud media object not found.' }, 404, corsHeaders);
    }
    return streamed;
  }

  const mfStreamMatch = path.match(/^\/api\/mediafire\/stream\/([^/]+)$/);
  if (mfStreamMatch && method === 'GET') {
    const quickKey = decodeURIComponent(mfStreamMatch[1]).trim();
    if (!/^[a-zA-Z0-9_-]{6,64}$/.test(quickKey)) {
      return jsonResponse({ error: 'Invalid MediaFire file identifier.' }, 400, corsHeaders);
    }

    const access = await isMediaRestrictedToVipOrUnpublished(db, quickKey);
    if (access.unpublishedRestricted && authUser?.role !== 'admin') {
      return jsonResponse({ error: 'This MediaFire title is not published yet.' }, 403, corsHeaders);
    }
    if (access.vipRestricted && !userHasActiveVip(authUser)) {
      return jsonResponse({ error: 'VIP membership required to stream this MediaFire file.' }, 403, corsHeaders);
    }

    const record = await getMediaRecordByRemoteId(db, quickKey);
    try {
      let links = await getMediaFireFileLinks(env, quickKey, false);
      if (!links.directDownloadUrl) {
        return jsonResponse(
          {
            error:
              'MediaFire did not provide a direct streaming URL for this file. Free MediaFire accounts or protected links require using the Download button.',
            downloadUrl: `/api/mediafire/download/${encodeURIComponent(quickKey)}`,
          },
          422,
          corsHeaders
        );
      }

      const fetchUpstream = async (targetUrl: string) => {
        const headers: Record<string, string> = {};
        const range = request.headers.get('range');
        if (range) headers.Range = range;
        return fetch(targetUrl, { headers, redirect: 'follow' });
      };

      let upstream = await fetchUpstream(links.directDownloadUrl);
      const firstType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (!upstream.ok || firstType.includes('text/html')) {
        links = await getMediaFireFileLinks(env, quickKey, true);
        if (!links.directDownloadUrl) {
          return jsonResponse(
            {
              error: 'MediaFire direct streaming link expired or is unavailable for this account tier.',
              downloadUrl: `/api/mediafire/download/${encodeURIComponent(quickKey)}`,
            },
            422,
            corsHeaders
          );
        }
        upstream = await fetchUpstream(links.directDownloadUrl);
      }

      const finalType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (!upstream.ok || finalType.includes('text/html') || !upstream.body) {
        return jsonResponse(
          {
            error:
              'MediaFire returned an interstitial page instead of a raw media stream. Use the Download button to open the file.',
            downloadUrl: `/api/mediafire/download/${encodeURIComponent(quickKey)}`,
          },
          422,
          corsHeaders
        );
      }

      const outHeaders = new Headers(corsHeaders);
      outHeaders.set(
        'Content-Type',
        finalType && finalType !== 'application/octet-stream'
          ? finalType
          : record?.mimeType || 'video/mp4'
      );
      outHeaders.set('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
      const contentLen = upstream.headers.get('content-length');
      if (contentLen) outHeaders.set('Content-Length', contentLen);
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) outHeaders.set('Content-Range', contentRange);
      outHeaders.set('Cache-Control', 'private, max-age=300');

      return new Response(upstream.body, {
        status: upstream.status === 206 ? 206 : 200,
        headers: outHeaders,
      });
    } catch (err) {
      return jsonResponse(
        {
          error: err instanceof Error ? err.message : 'Unable to stream file from MediaFire.',
          downloadUrl: `/api/mediafire/download/${encodeURIComponent(quickKey)}`,
        },
        502,
        corsHeaders
      );
    }
  }

  const mfDownloadMatch = path.match(/^\/api\/mediafire\/download\/([^/]+)$/);
  if (mfDownloadMatch && method === 'GET') {
    const quickKey = decodeURIComponent(mfDownloadMatch[1]).trim();
    if (!/^[a-zA-Z0-9_-]{6,64}$/.test(quickKey)) {
      return jsonResponse({ error: 'Invalid MediaFire file identifier.' }, 400, corsHeaders);
    }

    const access = await isMediaRestrictedToVipOrUnpublished(db, quickKey);
    if (access.unpublishedRestricted && authUser?.role !== 'admin') {
      return jsonResponse({ error: 'This MediaFire title is not published yet.' }, 403, corsHeaders);
    }
    if (access.vipRestricted && !userHasActiveVip(authUser)) {
      return jsonResponse({ error: 'VIP membership required to download this file.' }, 403, corsHeaders);
    }

    try {
      const links = await getMediaFireFileLinks(env, quickKey, true);
      return Response.redirect(links.directDownloadUrl || links.normalDownloadUrl, 302);
    } catch {
      return Response.redirect(`https://www.mediafire.com/file/${encodeURIComponent(quickKey)}`, 302);
    }
  }

  // ==================== AUTHENTICATED USER ROUTES ====================
  if (path === '/api/profile' && method === 'PATCH') {
    const denied = requireAuth();
    if (denied) return denied;
    const body = await readJsonBody<Record<string, unknown>>(request);
    if (!body) return jsonResponse({ error: 'Invalid JSON payload.' }, 400, corsHeaders);

    const user = { ...authUser! };
    if (typeof body.name === 'string' && body.name.trim().length >= 2) {
      user.name = body.name.trim().slice(0, 80);
    }
    if (Array.isArray(body.myList)) {
      user.myList = body.myList.filter((id): id is string => typeof id === 'string').slice(0, 200);
    }
    if (Array.isArray(body.watchLater)) {
      user.watchLater = body.watchLater.filter((id): id is string => typeof id === 'string').slice(0, 200);
    }
    if (Array.isArray(body.watchHistory)) {
      user.watchHistory = body.watchHistory.slice(0, 100) as StoredUser['watchHistory'];
    }
    if (Array.isArray(body.preferredGenres)) {
      user.preferredGenres = body.preferredGenres.filter((g): g is string => typeof g === 'string').slice(0, 20);
    }
    if (Array.isArray(body.preferredNarratorIds)) {
      user.preferredNarratorIds = body.preferredNarratorIds.filter((n): n is string => typeof n === 'string').slice(0, 30);
    }
    await saveUser(db, user);
    return jsonResponse({ user: toSafeUser(user) }, 200, corsHeaders);
  }

  if (path === '/api/vip/request' && method === 'POST') {
    const denied = requireAuth();
    if (denied) return denied;
    const body = await readJsonBody<{ plan?: string; paymentReference?: string; notes?: string }>(request);
    const plan = body?.plan === 'annual' ? 'annual' : 'monthly';
    const paymentReference = typeof body?.paymentReference === 'string' ? body.paymentReference.trim() : '';
    const notes = typeof body?.notes === 'string' ? body.notes.trim() : '';

    if (!paymentReference) {
      return jsonResponse({ error: 'Payment reference or MoMo transaction ID is required.' }, 400, corsHeaders);
    }

    const user = { ...authUser! };
    const requestItem = {
      id: `vip_${randomHex(8)}`,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      plan,
      paymentReference,
      notes,
      status: 'pending' as const,
      createdAt: new Date().toISOString(),
    };
    await saveVipRequest(db, requestItem);
    if (user.vipStatus !== 'active') {
      user.vipStatus = 'pending';
      user.vipPlan = plan;
      await saveUser(db, user);
    }
    return jsonResponse({ ok: true, request: requestItem, user: toSafeUser(user) }, 200, corsHeaders);
  }

  if (path === '/api/notifications' && method === 'GET') {
    const denied = requireAuth();
    if (denied) return denied;
    const notifications = await listNotificationsForUser(db, authUser!.id);
    return jsonResponse({ notifications }, 200, corsHeaders);
  }

  const notifReadMatch = path.match(/^\/api\/notifications\/([^/]+)\/read$/);
  if (notifReadMatch && method === 'POST') {
    const denied = requireAuth();
    if (denied) return denied;
    await markNotificationRead(db, authUser!.id, decodeURIComponent(notifReadMatch[1]));
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  if (path === '/api/requests' && method === 'POST') {
    const denied = requireAuth();
    if (denied) return denied;
    const body = await readJsonBody<{
      title?: string;
      type?: string;
      year?: unknown;
      interpreterHint?: string;
      notes?: string;
    }>(request);
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const type = body?.type === 'series' ? 'series' : 'movie';
    const year = typeof body?.year === 'number' ? body.year : null;
    const interpreterHint = typeof body?.interpreterHint === 'string' ? body.interpreterHint.trim() : null;
    const notes = typeof body?.notes === 'string' ? body.notes.trim() : null;
    if (!title) {
      return jsonResponse({ error: 'Movie or series title is required.' }, 400, corsHeaders);
    }
    const item = await createMovieRequest(db, {
      userId: authUser!.id,
      userName: authUser!.name,
      title,
      type,
      year,
      interpreterHint,
      notes,
    });
    return jsonResponse({ request: item }, 200, corsHeaders);
  }

  const reqVoteMatch = path.match(/^\/api\/requests\/([^/]+)\/vote$/);
  if (reqVoteMatch && method === 'POST') {
    const denied = requireAuth();
    if (denied) return denied;
    const voted = await toggleMovieRequestVote(db, decodeURIComponent(reqVoteMatch[1]), authUser!.id);
    return jsonResponse({ ok: true, voted }, 200, corsHeaders);
  }

  if (path === '/api/awards/vote' && method === 'POST') {
    const denied = requireAuth();
    if (denied) return denied;
    const body = await readJsonBody<{ categoryId?: string; nomineeId?: string }>(request);
    const categoryId = typeof body?.categoryId === 'string' ? body.categoryId : '';
    const nomineeId = typeof body?.nomineeId === 'string' ? body.nomineeId : '';
    if (!categoryId || !nomineeId) {
      return jsonResponse({ error: 'Category and nominee are required.' }, 400, corsHeaders);
    }
    await castAwardVote(db, categoryId, nomineeId, authUser!.id);
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  const premiereRemindMatch = path.match(/^\/api\/premieres\/([^/]+)\/remind$/);
  if (premiereRemindMatch && method === 'POST') {
    const denied = requireAuth();
    if (denied) return denied;
    const active = await togglePremiereReminder(db, decodeURIComponent(premiereRemindMatch[1]), authUser!.id);
    return jsonResponse({ ok: true, active }, 200, corsHeaders);
  }

  // ==================== ADMIN ROUTES ====================
  if (path === '/api/admin/overview' && method === 'GET') {
    const denied = requireAdmin();
    if (denied) return denied;
    const [titles, narrators, users, vipRequests, rawMedia, settings, movieRequests, cloudStatus, mediafireStatus] =
      await Promise.all([
        getAllTitles(db, true),
        getAllNarrators(db),
        listAllUsers(db),
        listVipRequests(db),
        listMediaRecords(db),
        getSettings(db),
        listMovieRequests(db),
        testR2Status(env),
        getMediaFireAccountStatus(env),
      ]);

    const mediaFiles = await Promise.all(
      rawMedia.map(async (m) => {
        if (m.storageProvider === 'mediafire') {
          return { ...m, availableOnDisk: true };
        }
        if (!env.MEDIA_BUCKET) {
          return { ...m, availableOnDisk: false };
        }
        const exists =
          Boolean(await env.MEDIA_BUCKET.head(`media/${m.fileName}`)) ||
          Boolean(await env.MEDIA_BUCKET.head(m.fileName));
        return { ...m, availableOnDisk: exists };
      })
    );

    return jsonResponse(
      {
        titles,
        narrators,
        users,
        vipRequests,
        mediaFiles,
        settings,
        movieRequests,
        cloudStatus,
        mediafireStatus,
      },
      200,
      corsHeaders
    );
  }

  if (path === '/api/admin/titles' && method === 'POST') {
    const denied = requireAdmin();
    if (denied) return denied;
    const body = await readJsonBody<Partial<TitleItem>>(request);
    if (!body?.title || !body.title.trim()) {
      return jsonResponse({ error: 'Title is required.' }, 400, corsHeaders);
    }
    const id = (body.id || `ttl_${randomHex(6)}`).trim();
    const slugBase = (body.slug || body.title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const item: TitleItem = {
      id,
      slug: slugBase || id,
      title: body.title.trim(),
      type: body.type === 'series' ? 'series' : 'movie',
      year: Number(body.year) || new Date().getFullYear(),
      country: body.country?.trim() || 'Rwanda',
      durationMinutes: body.durationMinutes ? Number(body.durationMinutes) : undefined,
      rating: typeof body.rating === 'number' ? body.rating : null,
      maturityRating: body.maturityRating?.trim() || '16+',
      genres: Array.isArray(body.genres) && body.genres.length > 0 ? body.genres : ['Action'],
      audioType: body.audioType?.trim() || 'Agasobanuye',
      narratorId: body.narratorId || undefined,
      director: typeof body.director === 'string' ? body.director.trim() || undefined : undefined,
      cast: Array.isArray(body.cast)
        ? await Promise.all(
            body.cast
              .filter((c: { name?: unknown }) => typeof c?.name === 'string' && c.name.trim())
              .slice(0, 40)
              .map(async (c: { name: string; character?: string; photoUrl?: string }) => ({
                name: c.name.trim().slice(0, 100),
                character: typeof c.character === 'string' ? c.character.trim().slice(0, 100) || undefined : undefined,
                photoUrl:
                  typeof c.photoUrl === 'string' && c.photoUrl.trim()
                    ? await resolveGoogleShareImageUrl(c.photoUrl.trim().slice(0, 500))
                    : undefined,
              }))
          )
        : [],
      crew: Array.isArray(body.crew)
        ? await Promise.all(
            body.crew
              .filter((c: { name?: unknown }) => typeof c?.name === 'string' && c.name.trim())
              .slice(0, 30)
              .map(async (c: { name: string; role?: string; photoUrl?: string }) => ({
                name: c.name.trim().slice(0, 100),
                role: typeof c.role === 'string' ? c.role.trim().slice(0, 100) || undefined : undefined,
                photoUrl:
                  typeof c.photoUrl === 'string' && c.photoUrl.trim()
                    ? await resolveGoogleShareImageUrl(c.photoUrl.trim().slice(0, 500))
                    : undefined,
              }))
          )
        : [],
      synopsis: body.synopsis?.trim() || '',
      seoTitle: body.seoTitle?.trim() || undefined,
      seoDescription: body.seoDescription?.trim() || undefined,
      posterUrl: await resolveGoogleShareImageUrl(body.posterUrl),
      backdropUrl: await resolveGoogleShareImageUrl(body.backdropUrl),
      trailerUrl: body.trailerUrl?.trim() || undefined,
      posterArtStyle: body.posterArtStyle || 'noir-crimson',
      videoSources: Array.isArray(body.videoSources) ? body.videoSources : [],
      bunnyPlayerUrl: body.bunnyPlayerUrl?.trim() || undefined,
      downloadUrl: body.downloadUrl?.trim() || undefined,
      seasons: Array.isArray(body.seasons) ? body.seasons : [],
      accessTier: body.accessTier === 'vip' ? 'vip' : 'public',
      isPublished: body.isPublished !== false,
      views: Number(body.views) || 0,
      isSpotlight: Boolean(body.isSpotlight),
      isTrending: Boolean(body.isTrending),
      isLatest: Boolean(body.isLatest),
      isPopular: Boolean(body.isPopular),
      skipIntroSeconds: Number(body.skipIntroSeconds) || 0,
      skipRecapSeconds: Number(body.skipRecapSeconds) || 0,
      seriesStatus:
        body.seriesStatus === 'completed' || body.seriesStatus === 'ongoing'
          ? body.seriesStatus
          : undefined,
      addedAt: body.addedAt || new Date().toISOString().slice(0, 10),
    };

    const saved = await upsertTitle(db, item);
    if (saved.isPublished) {
      const narName = saved.narratorId
        ? (await getAllNarrators(db)).find((n) => n.id === saved.narratorId)?.name
        : undefined;
      await createNotification(db, {
        titleId: saved.id,
        kind: 'release',
        title: narName ? `Nshya kuri ${narName}: ${saved.title}` : `New on KEGAFILMS: ${saved.title}`,
        message: saved.synopsis.slice(0, 120) || 'Now streaming in Kinyarwanda Agasobanuye.',
      });
    }
    await logAdminAction(
      db,
      authUser!.id,
      authUser!.email,
      'upsert_title',
      'title',
      saved.id,
      `Saved title ${saved.title}`
    );
    return jsonResponse({ title: saved }, 200, corsHeaders);
  }

  const adminTitleMatch = path.match(/^\/api\/admin\/titles\/([^/]+)$/);
  if (adminTitleMatch && method === 'PUT') {
    const denied = requireAdmin();
    if (denied) return denied;
    const idParam = decodeURIComponent(adminTitleMatch[1]);
    const existing = await getTitleByIdOrSlug(db, idParam, true);
    if (!existing) return jsonResponse({ error: 'Title not found.' }, 404, corsHeaders);
    const body = await readJsonBody<Partial<TitleItem>>(request);
    if (!body) return jsonResponse({ error: 'Invalid JSON payload.' }, 400, corsHeaders);
    const resolvedPoster = body.posterUrl !== undefined ? await resolveGoogleShareImageUrl(body.posterUrl) : existing.posterUrl;
    const resolvedBackdrop = body.backdropUrl !== undefined ? await resolveGoogleShareImageUrl(body.backdropUrl) : existing.backdropUrl;
    const resolvedCast = Array.isArray(body.cast)
      ? await Promise.all(
          body.cast
            .filter((c: { name?: unknown }) => typeof c?.name === 'string' && c.name.trim())
            .slice(0, 40)
            .map(async (c: { name: string; character?: string; photoUrl?: string }) => ({
              name: c.name.trim().slice(0, 100),
              character: typeof c.character === 'string' ? c.character.trim().slice(0, 100) || undefined : undefined,
              photoUrl:
                typeof c.photoUrl === 'string' && c.photoUrl.trim()
                  ? await resolveGoogleShareImageUrl(c.photoUrl.trim().slice(0, 500))
                  : undefined,
            }))
        )
      : existing.cast;
    const resolvedCrew = Array.isArray(body.crew)
      ? await Promise.all(
          body.crew
            .filter((c: { name?: unknown }) => typeof c?.name === 'string' && c.name.trim())
            .slice(0, 30)
            .map(async (c: { name: string; role?: string; photoUrl?: string }) => ({
              name: c.name.trim().slice(0, 100),
              role: typeof c.role === 'string' ? c.role.trim().slice(0, 100) || undefined : undefined,
              photoUrl:
                typeof c.photoUrl === 'string' && c.photoUrl.trim()
                  ? await resolveGoogleShareImageUrl(c.photoUrl.trim().slice(0, 500))
                  : undefined,
            }))
        )
      : existing.crew;
    const updated: TitleItem = {
      ...existing,
      ...body,
      cast: resolvedCast,
      crew: resolvedCrew,
      posterUrl: resolvedPoster,
      backdropUrl: resolvedBackdrop,
      id: existing.id,
    };
    const saved = await upsertTitle(db, updated);
    await logAdminAction(
      db,
      authUser!.id,
      authUser!.email,
      'update_title',
      'title',
      saved.id,
      `Updated title ${saved.title}`
    );
    return jsonResponse({ title: saved }, 200, corsHeaders);
  }

  if (adminTitleMatch && method === 'DELETE') {
    const denied = requireAdmin();
    if (denied) return denied;
    const idParam = decodeURIComponent(adminTitleMatch[1]);
    const ok = await deleteTitle(db, idParam);
    if (!ok) return jsonResponse({ error: 'Title not found.' }, 404, corsHeaders);
    await logAdminAction(
      db,
      authUser!.id,
      authUser!.email,
      'delete_title',
      'title',
      idParam,
      `Deleted title ${idParam}`
    );
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  if (path === '/api/admin/narrators' && method === 'POST') {
    const denied = requireAdmin();
    if (denied) return denied;
    const body = await readJsonBody<Partial<Narrator>>(request);
    if (!body?.name?.trim()) {
      return jsonResponse({ error: 'Interpreter name is required.' }, 400, corsHeaders);
    }
    const id =
      (body.id || body.name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `nar_${randomHex(4)}`;
    const narrator: Narrator = {
      id,
      name: body.name.trim(),
      handle: body.handle?.trim() || `@${id}`,
      tagline: body.tagline?.trim() || 'Kinyarwanda Film Interpreter',
      bio: body.bio?.trim() || 'Featured interpreter on KEGAFILMS.NET.',
      specialtyGenres:
        Array.isArray(body.specialtyGenres) && body.specialtyGenres.length > 0
          ? body.specialtyGenres
          : ['Action'],
      featuredQuote: body.featuredQuote?.trim() || '',
      accentColor: body.accentColor || '#E50914',
      avatarPreset: body.avatarPreset || 'noir-crimson',
      avatarUrl: await resolveGoogleShareImageUrl(body.avatarUrl),
      followersCount: typeof body.followersCount === 'number' ? body.followersCount : 0,
    };
    const saved = await upsertNarrator(db, narrator);
    await logAdminAction(
      db,
      authUser!.id,
      authUser!.email,
      'upsert_narrator',
      'narrator',
      saved.id,
      `Saved interpreter ${saved.name}`
    );
    return jsonResponse({ narrator: saved }, 200, corsHeaders);
  }

  const adminNarMatch = path.match(/^\/api\/admin\/narrators\/([^/]+)$/);
  if (adminNarMatch && method === 'DELETE') {
    const denied = requireAdmin();
    if (denied) return denied;
    const ok = await deleteNarrator(db, decodeURIComponent(adminNarMatch[1]));
    if (!ok) return jsonResponse({ error: 'Interpreter not found.' }, 404, corsHeaders);
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  const adminCommentMatch = path.match(/^\/api\/admin\/comments\/([^/]+)$/);
  if (adminCommentMatch && method === 'DELETE') {
    const denied = requireAdmin();
    if (denied) return denied;
    const commentId = decodeURIComponent(adminCommentMatch[1]);
    const ok = await deleteComment(db, commentId);
    if (!ok) return jsonResponse({ error: 'Comment not found.' }, 404, corsHeaders);
    await logAdminAction(
      db,
      authUser!.id,
      authUser!.email,
      'delete_comment',
      'comment',
      commentId,
      `Deleted comment ${commentId}`
    );
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  if (path === '/api/admin/settings' && method === 'PUT') {
    const denied = requireAdmin();
    if (denied) return denied;
    const raw = (await readJsonBody<Record<string, unknown>>(request)) || {};
    const cleanPayload: Record<string, unknown> = {};
    if (typeof raw.siteName === 'string') cleanPayload.siteName = raw.siteName.trim().slice(0, 120);
    if (typeof raw.tagline === 'string') cleanPayload.tagline = raw.tagline.trim().slice(0, 200);
    if (typeof raw.adsEnabled === 'boolean') cleanPayload.adsEnabled = raw.adsEnabled;
    if (typeof raw.adsenseClientId === 'string') cleanPayload.adsenseClientId = raw.adsenseClientId.trim().slice(0, 80);
    if (typeof raw.bannerSlotId === 'string') cleanPayload.bannerSlotId = raw.bannerSlotId.trim().slice(0, 80);
    if (typeof raw.inlineSlotId === 'string') cleanPayload.inlineSlotId = raw.inlineSlotId.trim().slice(0, 80);
    if (typeof raw.adsTxtContent === 'string') cleanPayload.adsTxtContent = raw.adsTxtContent.trim().slice(0, 2000);
    if (typeof raw.whatsappUrl === 'string') cleanPayload.whatsappUrl = sanitizePublicActionUrl(raw.whatsappUrl);
    if (typeof raw.whatsappChannelUrl === 'string') cleanPayload.whatsappChannelUrl = sanitizePublicActionUrl(raw.whatsappChannelUrl);
    if (typeof raw.whatsappChannelText === 'string') cleanPayload.whatsappChannelText = raw.whatsappChannelText.trim().slice(0, 280);
    if (typeof raw.instagramUrl === 'string') cleanPayload.instagramUrl = sanitizePublicActionUrl(raw.instagramUrl);
    if (typeof raw.youtubeUrl === 'string') cleanPayload.youtubeUrl = sanitizePublicActionUrl(raw.youtubeUrl);
    if (typeof raw.tiktokUrl === 'string') cleanPayload.tiktokUrl = sanitizePublicActionUrl(raw.tiktokUrl);
    if (typeof raw.contactPhone === 'string') cleanPayload.contactPhone = raw.contactPhone.trim().slice(0, 40);
    if (typeof raw.contactEmail === 'string') cleanPayload.contactEmail = raw.contactEmail.trim().slice(0, 120);
    if (typeof raw.vipNoticeText === 'string') cleanPayload.vipNoticeText = raw.vipNoticeText.trim().slice(0, 500);
    if (typeof raw.vipMonthlyPrice === 'string') cleanPayload.vipMonthlyPrice = raw.vipMonthlyPrice.trim().slice(0, 60);
    if (typeof raw.vipAnnualPrice === 'string') cleanPayload.vipAnnualPrice = raw.vipAnnualPrice.trim().slice(0, 60);
    if (typeof raw.vipMomoCode === 'string') cleanPayload.vipMomoCode = raw.vipMomoCode.trim().slice(0, 120);
    if (typeof raw.vipMomoName === 'string') cleanPayload.vipMomoName = raw.vipMomoName.trim().slice(0, 120);
    if (typeof raw.supportEnabled === 'boolean') cleanPayload.supportEnabled = raw.supportEnabled;
    if (typeof raw.supportTitle === 'string') cleanPayload.supportTitle = raw.supportTitle.trim().slice(0, 140);
    if (typeof raw.supportMomoNumber === 'string') cleanPayload.supportMomoNumber = raw.supportMomoNumber.trim().slice(0, 60);
    if (typeof raw.supportMomoName === 'string') cleanPayload.supportMomoName = raw.supportMomoName.trim().slice(0, 120);
    if (typeof raw.supportAirtelNumber === 'string') cleanPayload.supportAirtelNumber = raw.supportAirtelNumber.trim().slice(0, 60);
    if (typeof raw.seoDefaultTitle === 'string') cleanPayload.seoDefaultTitle = raw.seoDefaultTitle.trim().slice(0, 160);
    if (typeof raw.seoDefaultDescription === 'string') cleanPayload.seoDefaultDescription = raw.seoDefaultDescription.trim().slice(0, 320);
    if (Array.isArray(raw.topTenTitleIds)) {
      cleanPayload.topTenTitleIds = raw.topTenTitleIds
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        .slice(0, 10);
    }
    if (Array.isArray(raw.homepageSections)) cleanPayload.homepageSections = raw.homepageSections;

    const settings = await saveSettings(db, cleanPayload);
    await logAdminAction(
      db,
      authUser!.id,
      authUser!.email,
      'update_settings',
      'settings',
      '1',
      'Updated platform settings'
    );
    return jsonResponse({ settings }, 200, corsHeaders);
  }

  const adminUserMatch = path.match(/^\/api\/admin\/users\/([^/]+)$/);
  if (adminUserMatch && method === 'PATCH') {
    const denied = requireAdmin();
    if (denied) return denied;
    const target = await getUserById(db, decodeURIComponent(adminUserMatch[1]));
    if (!target) return jsonResponse({ error: 'User not found.' }, 404, corsHeaders);
    const body = await readJsonBody<{ status?: string; vipStatus?: string; role?: string }>(request);
    if (body?.status === 'suspended' || body?.status === 'active') {
      target.status = body.status;
      if (target.status === 'suspended') {
        await deleteSessionsForUser(db, target.id);
      }
    }
    if (body?.vipStatus === 'active' || body?.vipStatus === 'none' || body?.vipStatus === 'pending') {
      target.vipStatus = body.vipStatus;
    }
    if (body?.role === 'admin' || body?.role === 'user') {
      target.role = body.role;
    }
    await saveUser(db, target);
    return jsonResponse({ user: toSafeUser(target) }, 200, corsHeaders);
  }

  const vipResolveMatch = path.match(/^\/api\/admin\/vip-requests\/([^/]+)\/resolve$/);
  if (vipResolveMatch && method === 'POST') {
    const denied = requireAdmin();
    if (denied) return denied;
    const body = await readJsonBody<{ action?: string }>(request);
    const action = body?.action === 'approve' ? 'approved' : 'rejected';
    const all = await listVipRequests(db);
    const target = all.find((r) => r.id === decodeURIComponent(vipResolveMatch[1]));
    if (!target) return jsonResponse({ error: 'VIP request not found.' }, 404, corsHeaders);
    target.status = action;
    target.reviewedAt = new Date().toISOString();
    await saveVipRequest(db, target);

    const user = await getUserById(db, target.userId);
    if (user) {
      user.vipStatus = action === 'approved' ? 'active' : 'none';
      if (action === 'approved') {
        const days = target.plan === 'annual' ? 365 : 30;
        user.vipPlan = target.plan;
        user.vipExpiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
      }
      await saveUser(db, user);
    }
    return jsonResponse({ ok: true, request: target }, 200, corsHeaders);
  }

  const adminReqMatch = path.match(/^\/api\/admin\/requests\/([^/]+)$/);
  if (adminReqMatch && method === 'PATCH') {
    const denied = requireAdmin();
    if (denied) return denied;
    const body = await readJsonBody<{ status?: string }>(request);
    const status = typeof body?.status === 'string' ? body.status : 'approved';
    await db
      .prepare('UPDATE movie_requests SET status = ?, reviewed_at = ? WHERE id = ?')
      .bind(status, new Date().toISOString(), decodeURIComponent(adminReqMatch[1]))
      .run();
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  if (path === '/api/admin/email/test' && method === 'POST') {
    const denied = requireAdmin();
    if (denied) return denied;
    const siteSettings = await getSettings(db);
    const result = await sendTestEmail(env, {
      siteName: siteSettings?.siteName || 'KEGAFILMS',
      contactEmail: siteSettings?.contactEmail,
      siteOrigin: url.origin,
    });
    const lastRow = await db
      .prepare('SELECT value FROM meta WHERE key = ?')
      .bind('email_last_status')
      .first<{ value: string }>();
    let lastSignupEmail: unknown = null;
    if (lastRow?.value) {
      try {
        lastSignupEmail = JSON.parse(lastRow.value);
      } catch {
        lastSignupEmail = null;
      }
    }
    return jsonResponse({ ...result, lastSignupEmail }, result.ok ? 200 : 400, corsHeaders);
  }

  // ==================== ADMIN R2 & MEDIAFIRE UPLOADS ====================
  if (path === '/api/admin/upload' && method === 'POST') {
    const denied = requireAdmin();
    if (denied) return denied;
    if (!env.MEDIA_BUCKET) {
      return jsonResponse(
        { error: 'Cloudflare R2 storage binding "MEDIA_BUCKET" is not configured.' },
        503,
        corsHeaders
      );
    }
    const contentType = String(request.headers.get('content-type') || 'application/octet-stream')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const ext = ALLOWED_MIME_EXT[contentType];
    if (!ext) {
      return jsonResponse(
        { error: 'Unsupported media format. Upload MP4, WebM, MOV, JPG, PNG, or WebP.' },
        400,
        corsHeaders
      );
    }
    const data = await request.arrayBuffer();
    if (data.byteLength === 0) {
      return jsonResponse({ error: 'Empty file upload.' }, 400, corsHeaders);
    }
    if (data.byteLength > MAX_SINGLE_UPLOAD_BYTES) {
      return jsonResponse(
        { error: 'Single upload exceeds 95 MB Cloudflare limit. Use chunked upload.' },
        413,
        corsHeaders
      );
    }

    const id = `med_${randomHex(10)}`;
    const fileName = `${id}${ext}`;
    const r2Key = `media/${fileName}`;
    await env.MEDIA_BUCKET.put(r2Key, data, { httpMetadata: { contentType } });

    const safeOrig = decodeSafeFileName(request.headers.get('x-file-name') || fileName, fileName);
    const record = {
      id,
      originalName: safeOrig,
      mimeType: contentType,
      sizeBytes: data.byteLength,
      fileName,
      storageProvider: 's3' as const,
      uploadStatus: 'ready' as const,
      createdAt: new Date().toISOString(),
    };
    await saveMediaRecord(db, record);
    await logAdminAction(
      db,
      authUser!.id,
      authUser!.email,
      'upload_media',
      'media',
      id,
      `Uploaded ${safeOrig} (${data.byteLength} bytes) to R2`
    );
    return jsonResponse({ ok: true, id, url: `/api/media/${id}`, record }, 200, corsHeaders);
  }

  if (path === '/api/admin/upload/init' && method === 'POST') {
    const denied = requireAdmin();
    if (denied) return denied;
    if (!env.MEDIA_BUCKET) {
      return jsonResponse(
        { error: 'Cloudflare R2 storage binding "MEDIA_BUCKET" is not configured.' },
        503,
        corsHeaders
      );
    }
    const body = await readJsonBody<{ mimeType?: string }>(request);
    const mimeType = String(body?.mimeType || 'video/mp4').toLowerCase();
    const ext = ALLOWED_MIME_EXT[mimeType];
    if (!ext) {
      return jsonResponse({ error: 'Unsupported media format.' }, 400, corsHeaders);
    }

    const uploadId = `up_${randomHex(10)}`;
    const mediaId = `med_${randomHex(10)}`;
    const fileName = `${mediaId}${ext}`;
    const r2Key = `media/${fileName}`;
    const mpu = await env.MEDIA_BUCKET.createMultipartUpload(r2Key, {
      httpMetadata: { contentType: mimeType },
    });

    const state: UploadSessionState = {
      mediaId,
      fileName,
      r2Key,
      r2UploadId: mpu.uploadId,
      mimeType,
    };
    await db
      .prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)')
      .bind(`r2_up:${uploadId}`, JSON.stringify(state))
      .run();

    return jsonResponse({ ok: true, uploadId }, 200, corsHeaders);
  }

  if (path === '/api/admin/upload/status' && method === 'GET') {
    const denied = requireAdmin();
    if (denied) return denied;
    const uploadId = String(url.searchParams.get('uploadId') || '').trim();
    if (!/^[a-zA-Z0-9_-]{6,64}$/.test(uploadId)) {
      return jsonResponse({ error: 'Invalid upload ID.' }, 400, corsHeaders);
    }
    const metaRow = await db
      .prepare('SELECT value FROM meta WHERE key = ?')
      .bind(`r2_up:${uploadId}`)
      .first<{ value: string }>();
    if (!metaRow) {
      return jsonResponse({ ok: true, exists: false, uploadedChunks: [] }, 200, corsHeaders);
    }
    const partRows = await db
      .prepare('SELECT key FROM meta WHERE key LIKE ? ORDER BY key ASC')
      .bind(`r2_part:${uploadId}:%`)
      .all<{ key: string }>();
    const uploadedChunks = partRows.results
      .map((r) => Number(r.key.split(':').pop()))
      .filter((n) => Number.isInteger(n) && n >= 0);
    return jsonResponse({ ok: true, exists: true, uploadedChunks }, 200, corsHeaders);
  }

  if (path === '/api/admin/upload/abort' && method === 'POST') {
    const denied = requireAdmin();
    if (denied) return denied;
    const body = await readJsonBody<{ uploadId?: string }>(request);
    const uploadId = String(body?.uploadId || '').trim();
    if (!/^[a-zA-Z0-9_-]{6,64}$/.test(uploadId)) {
      return jsonResponse({ error: 'Invalid upload ID.' }, 400, corsHeaders);
    }
    const metaRow = await db
      .prepare('SELECT value FROM meta WHERE key = ?')
      .bind(`r2_up:${uploadId}`)
      .first<{ value: string }>();
    if (metaRow && env.MEDIA_BUCKET) {
      try {
        const state = JSON.parse(metaRow.value) as UploadSessionState;
        const mpu = env.MEDIA_BUCKET.resumeMultipartUpload(state.r2Key, state.r2UploadId);
        await mpu.abort();
      } catch {
        // ignore if already aborted/completed
      }
    }
    await db.batch([
      db.prepare('DELETE FROM meta WHERE key = ?').bind(`r2_up:${uploadId}`),
      db.prepare('DELETE FROM meta WHERE key LIKE ?').bind(`r2_part:${uploadId}:%`),
    ]);
    return jsonResponse({ ok: true }, 200, corsHeaders);
  }

  if (path === '/api/admin/upload/chunk' && method === 'POST') {
    const denied = requireAdmin();
    if (denied) return denied;
    if (!env.MEDIA_BUCKET) {
      return jsonResponse(
        { error: 'Cloudflare R2 storage binding "MEDIA_BUCKET" is not configured.' },
        503,
        corsHeaders
      );
    }
    const uploadId = String(request.headers.get('x-upload-id') || '').trim();
    const chunkIndex = Number(request.headers.get('x-chunk-index'));
    if (!/^[a-zA-Z0-9_-]{6,64}$/.test(uploadId)) {
      return jsonResponse({ error: 'Invalid upload ID.' }, 400, corsHeaders);
    }
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex > 10000) {
      return jsonResponse({ error: 'Invalid chunk index.' }, 400, corsHeaders);
    }

    const metaRow = await db
      .prepare('SELECT value FROM meta WHERE key = ?')
      .bind(`r2_up:${uploadId}`)
      .first<{ value: string }>();
    if (!metaRow) {
      return jsonResponse({ error: 'Upload session not found.' }, 404, corsHeaders);
    }
    const state = JSON.parse(metaRow.value) as UploadSessionState;
    const buf = await request.arrayBuffer();
    if (buf.byteLength === 0) {
      return jsonResponse({ error: 'Empty chunk.' }, 400, corsHeaders);
    }

    const mpu = env.MEDIA_BUCKET.resumeMultipartUpload(state.r2Key, state.r2UploadId);
    const uploaded = await mpu.uploadPart(chunkIndex + 1, buf);
    await db
      .prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)')
      .bind(
        `r2_part:${uploadId}:${String(chunkIndex).padStart(5, '0')}`,
        JSON.stringify({
          partNumber: chunkIndex + 1,
          etag: uploaded.etag,
          bytes: buf.byteLength,
        })
      )
      .run();

    return jsonResponse({ ok: true, chunkIndex, bytes: buf.byteLength }, 200, corsHeaders);
  }

  if (path === '/api/admin/upload/complete' && method === 'POST') {
    const denied = requireAdmin();
    if (denied) return denied;
    if (!env.MEDIA_BUCKET) {
      return jsonResponse(
        { error: 'Cloudflare R2 storage binding "MEDIA_BUCKET" is not configured.' },
        503,
        corsHeaders
      );
    }
    const body = await readJsonBody<{
      uploadId?: string;
      totalChunks?: number;
      fileName?: string;
      mimeType?: string;
    }>(request);
    const uploadId = String(body?.uploadId || '').trim();
    const totalChunks = Number(body?.totalChunks || 0);
    const originalName = String(body?.fileName || 'video.mp4');
    const mimeType = String(body?.mimeType || 'video/mp4').toLowerCase();

    if (!/^[a-zA-Z0-9_-]{6,64}$/.test(uploadId) || !Number.isInteger(totalChunks) || totalChunks < 1) {
      return jsonResponse({ error: 'Invalid upload completion payload.' }, 400, corsHeaders);
    }

    const metaRow = await db
      .prepare('SELECT value FROM meta WHERE key = ?')
      .bind(`r2_up:${uploadId}`)
      .first<{ value: string }>();
    if (!metaRow) {
      return jsonResponse({ error: 'Upload session not found.' }, 404, corsHeaders);
    }
    const state = JSON.parse(metaRow.value) as UploadSessionState;

    const partRows = await db
      .prepare('SELECT key, value FROM meta WHERE key LIKE ? ORDER BY key ASC')
      .bind(`r2_part:${uploadId}:%`)
      .all<{ key: string; value: string }>();

    const parts = partRows.results.map(
      (r) => JSON.parse(r.value) as { partNumber: number; etag: string; bytes: number }
    );
    parts.sort((a, b) => a.partNumber - b.partNumber);

    for (let i = 0; i < totalChunks; i++) {
      if (!parts[i] || parts[i].partNumber !== i + 1) {
        return jsonResponse({ error: `Missing chunk ${i}.` }, 400, corsHeaders);
      }
    }

    const mpu = env.MEDIA_BUCKET.resumeMultipartUpload(state.r2Key, state.r2UploadId);
    await mpu.complete(parts.slice(0, totalChunks).map((p) => ({ partNumber: p.partNumber, etag: p.etag })));

    const totalBytes = parts.slice(0, totalChunks).reduce((sum, p) => sum + p.bytes, 0);
    await db.batch([
      db.prepare('DELETE FROM meta WHERE key = ?').bind(`r2_up:${uploadId}`),
      db.prepare('DELETE FROM meta WHERE key LIKE ?').bind(`r2_part:${uploadId}:%`),
    ]);

    const record = {
      id: state.mediaId,
      originalName: safeBasename(originalName).slice(0, 140) || state.fileName,
      mimeType,
      sizeBytes: totalBytes,
      fileName: state.fileName,
      storageProvider: 's3' as const,
      uploadStatus: 'ready' as const,
      createdAt: new Date().toISOString(),
    };
    await saveMediaRecord(db, record);
    await logAdminAction(
      db,
      authUser!.id,
      authUser!.email,
      'upload_media',
      'media',
      state.mediaId,
      `Uploaded ${record.originalName} (${totalBytes} bytes) to R2`
    );
    return jsonResponse({ ok: true, id: state.mediaId, url: `/api/media/${state.mediaId}`, record }, 200, corsHeaders);
  }

  if (path === '/api/admin/cloud-status' && method === 'GET') {
    const denied = requireAdmin();
    if (denied) return denied;
    return jsonResponse(await testR2Status(env), 200, corsHeaders);
  }

  if (path === '/api/admin/cloud-presign' && method === 'POST') {
    const denied = requireAdmin();
    if (denied) return denied;
    return jsonResponse(
      { error: 'Use the built-in R2 chunked upload in Admin Studio (native Worker R2 binding active).' },
      400,
      corsHeaders
    );
  }

  // ==================== ADMIN MEDIAFIRE ====================
  if (path === '/api/admin/mediafire/status' && method === 'GET') {
    const denied = requireAdmin();
    if (denied) return denied;
    const status = await getMediaFireAccountStatus(env);
    let remoteFiles: Awaited<ReturnType<typeof listMediaFireRemoteFiles>> = [];
    if (status.connected) {
      try {
        remoteFiles = await listMediaFireRemoteFiles(env);
      } catch {
        // preserve connected status if folder listing fails
      }
    }
    return jsonResponse({ ...status, remoteFiles }, 200, corsHeaders);
  }

  if (path === '/api/admin/mediafire/upload' && method === 'POST') {
    const denied = requireAdmin();
    if (denied) return denied;
    const contentType = String(request.headers.get('content-type') || 'application/octet-stream')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const ext = ALLOWED_MIME_EXT[contentType];
    if (!ext) {
      return jsonResponse(
        { error: 'Unsupported media format. Upload MP4, WebM, MOV, JPG, PNG, or WebP.' },
        400,
        corsHeaders
      );
    }

    const data = await request.arrayBuffer();
    if (data.byteLength === 0) {
      return jsonResponse({ error: 'Empty file upload.' }, 400, corsHeaders);
    }
    if (data.byteLength > MAX_SINGLE_UPLOAD_BYTES) {
      return jsonResponse(
        {
          error:
            'Files over 95 MB exceed Cloudflare Worker single-request upload limits. Upload large movies directly to MediaFire and paste the file link, or use R2 chunked upload.',
        },
        413,
        corsHeaders
      );
    }

    const safeOrig = decodeSafeFileName(request.headers.get('x-file-name') || `media${ext}`, `media${ext}`);
    const folderKey = request.headers.get('x-folder-key')?.trim() || undefined;

    try {
      const uploaded = await uploadBytesToMediaFire(env, {
        data,
        filename: safeOrig,
        mimeType: contentType,
        folderKey,
      });

      const id = `mf_${uploaded.quickKey}`;
      const isImage = contentType.startsWith('image/');
      const streamEndpoint = `/api/mediafire/stream/${uploaded.quickKey}`;
      const downloadEndpoint = `/api/mediafire/download/${uploaded.quickKey}`;

      const record = {
        id,
        originalName: uploaded.filename || safeOrig,
        mimeType: contentType,
        sizeBytes: uploaded.sizeBytes || data.byteLength,
        fileName: uploaded.filename || safeOrig,
        storageProvider: 'mediafire' as const,
        remoteId: uploaded.quickKey,
        streamUrl: uploaded.directDownloadUrl ? streamEndpoint : null,
        downloadUrl: downloadEndpoint,
        uploadStatus: 'ready' as const,
        createdAt: new Date().toISOString(),
      };
      await saveMediaRecord(db, record);
      await logAdminAction(
        db,
        authUser!.id,
        authUser!.email,
        'mediafire_upload',
        'media',
        id,
        `Uploaded ${record.originalName} to MediaFire (quickkey ${uploaded.quickKey})`
      );

      return jsonResponse(
        {
          ok: true,
          id,
          quickKey: uploaded.quickKey,
          url: isImage
            ? uploaded.directDownloadUrl
              ? streamEndpoint
              : uploaded.normalDownloadUrl
            : uploaded.directDownloadUrl
              ? streamEndpoint
              : '',
          streamUrl: uploaded.directDownloadUrl ? streamEndpoint : null,
          directStreamingSupported: Boolean(uploaded.directDownloadUrl),
          downloadUrl: downloadEndpoint,
          normalDownloadUrl: uploaded.normalDownloadUrl,
          record,
        },
        200,
        corsHeaders
      );
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'MediaFire upload failed.' },
        502,
        corsHeaders
      );
    }
  }

  const mfRefreshMatch = path.match(/^\/api\/admin\/mediafire\/files\/([^/]+)\/refresh$/);
  if (mfRefreshMatch && method === 'POST') {
    const denied = requireAdmin();
    if (denied) return denied;
    const quickKey = decodeURIComponent(mfRefreshMatch[1]).trim();
    try {
      const info = await getMediaFireFileInfo(env, quickKey);
      const existing = await getMediaRecordByRemoteId(db, quickKey);
      const streamEndpoint = info.directDownloadUrl ? `/api/mediafire/stream/${info.quickKey}` : null;
      const downloadEndpoint = `/api/mediafire/download/${info.quickKey}`;

      if (existing) {
        await updateMediaRecordLinks(db, existing.id, streamEndpoint, downloadEndpoint);
      } else {
        await saveMediaRecord(db, {
          id: `mf_${info.quickKey}`,
          originalName: info.filename,
          mimeType: info.mimeType,
          sizeBytes: info.sizeBytes,
          fileName: info.filename,
          storageProvider: 'mediafire',
          remoteId: info.quickKey,
          streamUrl: streamEndpoint,
          downloadUrl: downloadEndpoint,
          uploadStatus: 'ready',
          createdAt: new Date().toISOString(),
        });
      }

      return jsonResponse(
        {
          ok: true,
          info,
          streamUrl: streamEndpoint,
          downloadUrl: downloadEndpoint,
        },
        200,
        corsHeaders
      );
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Unable to refresh MediaFire file info.' },
        502,
        corsHeaders
      );
    }
  }

  const mfDeleteMatch = path.match(/^\/api\/admin\/mediafire\/files\/([^/]+)$/);
  if (mfDeleteMatch && method === 'DELETE') {
    const denied = requireAdmin();
    if (denied) return denied;
    const body = await readJsonBody<{ confirm?: boolean }>(request);
    if (body?.confirm !== true) {
      return jsonResponse(
        { error: 'Explicit administrator confirmation is required to delete remote MediaFire files.' },
        400,
        corsHeaders
      );
    }
    const quickKey = decodeURIComponent(mfDeleteMatch[1]).trim();
    try {
      await deleteMediaFireRemoteFile(env, quickKey);
      const existing = await getMediaRecordByRemoteId(db, quickKey);
      if (existing) {
        await deleteMediaRecord(db, existing.id);
      }
      await logAdminAction(
        db,
        authUser!.id,
        authUser!.email,
        'mediafire_delete',
        'media',
        quickKey,
        `Deleted remote MediaFire file ${quickKey}`
      );
      return jsonResponse({ ok: true }, 200, corsHeaders);
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Unable to delete remote MediaFire file.' },
        502,
        corsHeaders
      );
    }
  }

  if (path === '/api/admin/export' && method === 'GET') {
    const denied = requireAdmin();
    if (denied) return denied;
    return jsonResponse(await exportCatalogBackup(db), 200, corsHeaders);
  }

  if (path === '/api/admin/import' && method === 'POST') {
    const denied = requireAdmin();
    if (denied) return denied;
    const payload = await readJsonBody<{ titles?: TitleItem[]; narrators?: Narrator[] }>(request);
    let importedTitles = 0;
    let importedNarrators = 0;
    if (Array.isArray(payload?.narrators)) {
      for (const nar of payload.narrators) {
        if (nar?.id && nar?.name) {
          await upsertNarrator(db, nar);
          importedNarrators++;
        }
      }
    }
    if (Array.isArray(payload?.titles)) {
      for (const item of payload.titles) {
        if (item?.id && item?.title) {
          await upsertTitle(db, item);
          importedTitles++;
        }
      }
    }
    await logAdminAction(
      db,
      authUser!.id,
      authUser!.email,
      'import_catalog',
      'catalog',
      null,
      `Imported ${importedTitles} titles and ${importedNarrators} interpreters`
    );
    return jsonResponse({ ok: true, importedTitles, importedNarrators }, 200, corsHeaders);
  }

  return jsonResponse({ error: 'API endpoint not found.' }, 404, corsHeaders);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(raw: string): string {
  return escapeHtml(raw);
}

function resolveSharePosterUrl(raw: string | undefined, origin: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return `${origin}${trimmed}`;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    const host = u.hostname.toLowerCase();
    if ((host === 'google.com' || host.endsWith('.google.com')) && u.pathname === '/imgres') {
      const inner = u.searchParams.get('imgurl');
      if (inner) return resolveSharePosterUrl(inner, origin);
    }
    if (host === 'drive.google.com' || host === 'docs.google.com') {
      const fileMatch = u.pathname.match(/\/file\/d\/([^/]+)/);
      const id = fileMatch?.[1] || u.searchParams.get('id');
      if (id) return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1200`;
    }
    return u.toString();
  } catch {
    return '';
  }
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx?: WorkerExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);
    const isApiRoute = url.pathname === '/api' || url.pathname.startsWith('/api/');
    const isAdsTxt = url.pathname === '/ads.txt';

    if (isApiRoute || isAdsTxt) {
      try {
        return await handleApiRequest(request, env, url, ctx);
      } catch (err) {
        return jsonResponse(
          {
            error: err instanceof Error ? err.message : 'Unexpected server error.',
          },
          500,
          buildCorsHeaders(request, env)
        );
      }
    }

    if (url.pathname === '/robots.txt' && request.method === 'GET') {
      const body = `User-agent: *\nAllow: /\nSitemap: ${url.origin}/sitemap.xml\n`;
      return new Response(body, {
        status: 200,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    if (url.pathname === '/sitemap.xml' && request.method === 'GET') {
      const urls: Array<{ loc: string; lastmod?: string; priority: string }> = [
        { loc: `${url.origin}/`, priority: '1.0' },
      ];
      if (env.DB) {
        try {
          await ensureD1Schema(env.DB);
          const titles = await getAllTitles(env.DB, false);
          for (const item of titles) {
            const key = encodeURIComponent(item.slug || item.id);
            urls.push({
              loc: `${url.origin}/?title=${key}`,
              lastmod: (item.addedAt || '').slice(0, 10) || undefined,
              priority: item.isSpotlight || item.isTrending ? '0.9' : '0.8',
            });
          }
        } catch {
          // fallback to root URL only
        }
      }
      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls.map(
          (entry) =>
            `  <url><loc>${escapeXml(entry.loc)}</loc>${
              entry.lastmod ? `<lastmod>${escapeXml(entry.lastmod)}</lastmod>` : ''
            }<priority>${entry.priority}</priority></url>`
        ),
        '</urlset>',
      ].join('\n');
      return new Response(xml, {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'public, max-age=600',
        },
      });
    }

    if (url.pathname === '/.well-known/assetlinks.json' && request.method === 'GET') {
      const pkg = (env.ANDROID_PACKAGE_NAME || '').trim();
      const sha = (env.ANDROID_SHA256_FINGERPRINT || '').trim();
      const payload =
        pkg && sha
          ? [
              {
                relation: ['delegate_permission/common.handle_all_urls'],
                target: {
                  namespace: 'android_app',
                  package_name: pkg,
                  sha256_cert_fingerprints: sha.split(',').map((s) => s.trim()).filter(Boolean),
                },
              },
            ]
          : [];
      return new Response(JSON.stringify(payload, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    const titleParam = url.pathname === '/' ? url.searchParams.get('title')?.trim() : '';
    const assetResponse = await env.ASSETS.fetch(request);

    if (
      titleParam &&
      env.DB &&
      request.method === 'GET' &&
      (assetResponse.headers.get('content-type') || '').includes('text/html')
    ) {
      try {
        await ensureD1Schema(env.DB);
        const found = await getTitleByIdOrSlug(env.DB, titleParam, false);
        if (found) {
          const narrators = await getAllNarrators(env.DB);
          const narrator = found.narratorId
            ? narrators.find((n) => n.id === found.narratorId)
            : undefined;
          const pageTitle = escapeHtml(
            found.seoTitle?.trim() ||
              `${found.title} (${found.year}) · Agasobanuye${
                narrator ? ` by ${narrator.name}` : ''
              } — KEGAFILMS.NET`
          );
          const rawDesc =
            found.seoDescription?.trim() ||
            found.synopsis?.trim() ||
            `Reba cyangwa ukore download ya ${found.title} (${found.year}) mu Kinyarwanda kuri KEGAFILMS.NET.`;
          const pageDesc = escapeHtml(rawDesc.slice(0, 280));
          const canonicalUrl = `${url.origin}/?title=${encodeURIComponent(found.slug || found.id)}`;
          const imageUrl = resolveSharePosterUrl(found.backdropUrl || found.posterUrl, url.origin);
          const jsonLd = JSON.stringify({
            '@context': 'https://schema.org',
            '@type': found.type === 'series' ? 'TVSeries' : 'Movie',
            name: found.title,
            datePublished: String(found.year || ''),
            description: rawDesc.slice(0, 280),
            url: canonicalUrl,
            ...(imageUrl ? { image: imageUrl } : {}),
            ...(narrator ? { creator: { '@type': 'Person', name: narrator.name } } : {}),
          }).replace(/</g, '\\u003c');

          let html = await assetResponse.text();
          html = html
            .replace(/<title>[\s\S]*?<\/title>/i, `<title>${pageTitle}</title>`)
            .replace(
              /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
              `<meta name="description" content="${pageDesc}" />`
            )
            .replace(
              /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
              `<meta property="og:title" content="${pageTitle}" />`
            )
            .replace(
              /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
              `<meta property="og:description" content="${pageDesc}" />`
            )
            .replace(
              /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
              `<meta name="twitter:title" content="${pageTitle}" />`
            )
            .replace(
              /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
              `<meta name="twitter:description" content="${pageDesc}" />`
            );

          const extraHead = [
            `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
            `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
            ...(imageUrl
              ? [
                  `<meta property="og:image" content="${escapeHtml(imageUrl)}" />`,
                  `<meta name="twitter:image" content="${escapeHtml(imageUrl)}" />`,
                ]
              : []),
            `<script type="application/ld+json">${jsonLd}</script>`,
          ].join('\n    ');

          html = html.replace('</head>', `    ${extraHead}\n  </head>`);
          const headers = new Headers(assetResponse.headers);
          headers.set('Content-Type', 'text/html; charset=utf-8');
          headers.delete('Content-Length');
          return new Response(html, { status: assetResponse.status, headers });
        }
      } catch {
        return assetResponse;
      }
    }

    return assetResponse;
  },
};
