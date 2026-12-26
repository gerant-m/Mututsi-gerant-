import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { sendRegistrationEmails, sendTestEmail } from './cloudflare/email.ts';
import {
  clearSessionCookie,
  extractSessionToken,
  generateOpaqueToken,
  hashPassword,
  setSessionCookie,
  timingSafeEqualStrings,
  toSafeUser,
  userHasActiveVip,
  verifyCsrfForCookieMutation,
  verifyPassword,
} from './server/auth.ts';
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
  db,
  deleteComment,
  deleteMediaRecord,
  deleteNarrator,
  deleteSessionByToken,
  deleteSessionsForUser,
  deleteTitle,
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
  updateWatchPartySync,
  updateMediaRecordLinks,
  UPLOADS_DIR,
  upsertNarrator,
  upsertTitle,
  listNotificationsForUser,
} from './server/db.ts';
import {
  deleteMediaFireRemoteFile,
  getMediaFireAccountStatus,
  getMediaFireFileInfo,
  getMediaFireFileLinks,
  listMediaFireRemoteFiles,
  uploadBufferToMediaFire,
} from './server/mediafire.ts';
import { createSignedReadUrl, createSignedUploadUrl, testS3Connection } from './server/r2.ts';
import type { Narrator, StoredUser, TitleItem } from './src/types/cinema.ts';

dotenv.config();

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3000;

interface AuthedRequest extends Request {
  authUser?: StoredUser | null;
  authToken?: string | null;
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

// Sliding-window auth rate limiter
const authAttempts = new Map<string, number[]>();
function rateLimitAuth(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (authAttempts.get(key) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 25) {
    res.status(429).json({ error: 'Too many authentication attempts. Please wait a minute.' });
    return;
  }
  recent.push(now);
  authAttempts.set(key, recent);
  next();
}

function attachAuthUser(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractSessionToken(req);
  req.authToken = token;
  req.authUser = token ? getUserBySessionToken(token) : null;
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Sign in required.' });
    return;
  }
  if (req.authUser.status === 'suspended') {
    res.status(403).json({ error: 'Account is suspended.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  if (req.authUser.status === 'suspended') {
    res.status(403).json({ error: 'Account is suspended.' });
    return;
  }
  next();
}

const allowedCorsOrigins = new Set(
  (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (origin && allowedCorsOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Authorization, Content-Type, X-Requested-With, X-File-Name, X-Upload-Id, X-Chunk-Index, Range'
    );
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
  }
  next();
});

app.use(attachAuthUser);
app.use(verifyCsrfForCookieMutation);

// Raw binary upload endpoints BEFORE express.json so streams/chunks are fast
const ALLOWED_MIME_EXT: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function resolveSafeUploadPath(fileName: string): string | null {
  const base = path.basename(fileName);
  const resolved = path.resolve(UPLOADS_DIR, base);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return null;
  return resolved;
}

function resolveSafeStagingDir(uploadId: string): string | null {
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(uploadId)) return null;
  const stagingRoot = path.resolve(UPLOADS_DIR, 'staging');
  fs.mkdirSync(stagingRoot, { recursive: true });
  const target = path.resolve(stagingRoot, uploadId);
  if (!target.startsWith(stagingRoot + path.sep)) return null;
  return target;
}

app.post(
  '/api/admin/upload',
  requireAdmin,
  express.raw({ type: '*/*', limit: '250mb' }),
  (req: AuthedRequest, res: Response) => {
    const contentType = String(req.headers['content-type'] || 'application/octet-stream')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const rawName = String(req.headers['x-file-name'] || 'media');
    const ext = ALLOWED_MIME_EXT[contentType];
    if (!ext) {
      res.status(400).json({ error: 'Unsupported media format. Upload MP4, WebM, MOV, JPG, PNG, or WebP.' });
      return;
    }
    const bodyBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);
    if (bodyBuf.length === 0) {
      res.status(400).json({ error: 'Empty file upload.' });
      return;
    }

    const id = `med_${crypto.randomBytes(10).toString('hex')}`;
    const fileName = `${id}${ext}`;
    const targetPath = resolveSafeUploadPath(fileName);
    if (!targetPath) {
      res.status(400).json({ error: 'Invalid file destination.' });
      return;
    }

    fs.writeFileSync(targetPath, bodyBuf);
    const safeOrig = path.basename(decodeURIComponent(rawName)).slice(0, 140) || fileName;
    const record = {
      id,
      originalName: safeOrig,
      mimeType: contentType,
      sizeBytes: bodyBuf.length,
      fileName,
      createdAt: new Date().toISOString(),
    };
    saveMediaRecord(record);
    logAdminAction(
      req.authUser!.id,
      req.authUser!.email,
      'upload_media',
      'media',
      id,
      `Uploaded ${safeOrig} (${bodyBuf.length} bytes)`
    );
    res.json({ ok: true, id, url: `/api/media/${id}`, record });
  }
);

app.post(
  '/api/admin/upload/chunk',
  requireAdmin,
  express.raw({ type: '*/*', limit: '25mb' }),
  (req: AuthedRequest, res: Response) => {
    const uploadId = String(req.headers['x-upload-id'] || '');
    const chunkIndex = Number(req.headers['x-chunk-index']);
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex > 10000) {
      res.status(400).json({ error: 'Invalid chunk index.' });
      return;
    }
    const dir = resolveSafeStagingDir(uploadId);
    if (!dir || !fs.existsSync(dir)) {
      res.status(404).json({ error: 'Upload session not found.' });
      return;
    }
    const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);
    if (buf.length === 0) {
      res.status(400).json({ error: 'Empty chunk.' });
      return;
    }
    const chunkPath = path.resolve(dir, `chunk_${chunkIndex}.part`);
    if (!chunkPath.startsWith(dir + path.sep)) {
      res.status(400).json({ error: 'Invalid chunk path.' });
      return;
    }
    fs.writeFileSync(chunkPath, buf);
    res.json({ ok: true, chunkIndex, bytes: buf.length });
  }
);

app.post(
  '/api/admin/mediafire/upload',
  requireAdmin,
  express.raw({ type: '*/*', limit: '250mb' }),
  async (req: AuthedRequest, res: Response) => {
    const contentType = String(req.headers['content-type'] || 'application/octet-stream')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const rawName = String(req.headers['x-file-name'] || 'media');
    const folderKey = typeof req.headers['x-folder-key'] === 'string' ? req.headers['x-folder-key'].trim() : undefined;
    const ext = ALLOWED_MIME_EXT[contentType];
    if (!ext) {
      res.status(400).json({ error: 'Unsupported media format. Upload MP4, WebM, MOV, JPG, PNG, or WebP.' });
      return;
    }
    const bodyBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from([]);
    if (bodyBuf.length === 0) {
      res.status(400).json({ error: 'Empty file upload.' });
      return;
    }

    let safeOrig = 'media' + ext;
    try {
      safeOrig = path.basename(decodeURIComponent(rawName)).slice(0, 140) || safeOrig;
    } catch {
      safeOrig = path.basename(rawName).slice(0, 140) || safeOrig;
    }

    try {
      const uploaded = await uploadBufferToMediaFire({
        buffer: bodyBuf,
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
        sizeBytes: uploaded.sizeBytes || bodyBuf.length,
        fileName: uploaded.filename || safeOrig,
        storageProvider: 'mediafire' as const,
        remoteId: uploaded.quickKey,
        streamUrl: uploaded.directDownloadUrl ? streamEndpoint : null,
        downloadUrl: downloadEndpoint,
        uploadStatus: 'ready' as const,
        createdAt: new Date().toISOString(),
      };
      saveMediaRecord(record);
      logAdminAction(
        req.authUser!.id,
        req.authUser!.email,
        'mediafire_upload',
        'media',
        id,
        `Uploaded ${record.originalName} to MediaFire (quickkey ${uploaded.quickKey})`
      );

      res.json({
        ok: true,
        id,
        quickKey: uploaded.quickKey,
        url: isImage ? (uploaded.directDownloadUrl ? streamEndpoint : uploaded.normalDownloadUrl) : (uploaded.directDownloadUrl ? streamEndpoint : ''),
        streamUrl: uploaded.directDownloadUrl ? streamEndpoint : null,
        directStreamingSupported: Boolean(uploaded.directDownloadUrl),
        downloadUrl: downloadEndpoint,
        normalDownloadUrl: uploaded.normalDownloadUrl,
        record,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'MediaFire upload failed.',
      });
    }
  }
);

app.use(express.json({ limit: '5mb' }));

// Dynamic ads.txt serving settings or fallback public/ads.txt
app.get('/ads.txt', (_req, res) => {
  const settings = getSettings();
  const content = (settings.adsTxtContent || '').trim();
  res.type('text/plain').send(content || 'google.com, pub-7019914801167413, DIRECT, f08c47fec0942fa0');
});

app.get('/api/health', (_req, res) => {
  try {
    db.prepare('SELECT 1 as ok').get();
    res.json({ ok: true, service: 'KEGAFILMS.NET', db: 'ok' });
  } catch {
    res.status(503).json({ ok: false, service: 'KEGAFILMS.NET', db: 'unavailable' });
  }
});

// Public Mobile Money (PawaPay API v1) endpoints for Buy Me a Coffee support flow
const PAWAPAY_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pawapayRateBuckets = new Map<string, number[]>();

function getPawaPayConfig() {
  const token = (process.env.PAWAPAY_API_TOKEN || '').trim();
  const isSandbox = (process.env.PAWAPAY_ENV || '').trim().toLowerCase() === 'sandbox';
  return {
    configured: token.length > 0,
    token,
    environment: isSandbox ? 'sandbox' : 'production',
    baseUrl: isSandbox ? 'https://api.sandbox.pawapay.cloud' : 'https://api.pawapay.cloud',
  } as const;
}

function normalizeRwandaMsisdnServer(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, '');
  if (/^07[2389]\d{7}$/.test(digits)) return `250${digits.slice(1)}`;
  if (/^2507[2389]\d{7}$/.test(digits)) return digits;
  return null;
}

app.get('/api/payments/config', (_req, res: Response) => {
  const cfg = getPawaPayConfig();
  res.json({
    pawapayConfigured: cfg.configured,
    environment: cfg.environment,
    currency: 'RWF',
    providers: ['MTN', 'AIRTEL'],
  });
});

app.post('/api/payments/pawapay/deposit', async (req: AuthedRequest, res: Response) => {
  const cfg = getPawaPayConfig();
  if (!cfg.configured) {
    res.status(503).json({
      error: 'Automatic Mobile Money push is not configured yet. Please use direct MoMo USSD.',
      pawapayConfigured: false,
    });
    return;
  }

  const clientIp = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 80);
  const now = Date.now();
  const recent = (pawapayRateBuckets.get(clientIp) || []).filter((ts) => now - ts < 60_000);
  if (recent.length >= 6) {
    res.status(429).json({ error: 'Too many payment requests. Please wait a minute and try again.' });
    return;
  }
  recent.push(now);
  pawapayRateBuckets.set(clientIp, recent);

  const rawProvider = typeof req.body?.provider === 'string' ? req.body.provider.trim().toUpperCase() : '';
  if (rawProvider !== 'MTN' && rawProvider !== 'AIRTEL') {
    res.status(400).json({ error: 'Please select MTN or Airtel.' });
    return;
  }
  const correspondent = rawProvider === 'AIRTEL' ? 'AIRTEL_OAPI_RWA' : 'MTN_MOMO_RWA';

  const rawAmount = Number(req.body?.amount);
  const amountInt = Math.floor(rawAmount);
  if (!Number.isFinite(rawAmount) || amountInt < 100 || amountInt > 500000) {
    res.status(400).json({ error: 'Amount must be between 100 RWF and 500,000 RWF.' });
    return;
  }

  const rawPhone = typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber : '';
  const msisdn = normalizeRwandaMsisdnServer(rawPhone);
  if (!msisdn) {
    res.status(400).json({ error: 'Enter a valid Rwanda phone number (e.g. 078xxxxxxx or 073xxxxxxx).' });
    return;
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
      res.status(400).json({ error: rejection, status: 'REJECTED' });
      return;
    }

    res.status(201).json({
      depositId: typeof data.depositId === 'string' ? data.depositId : depositId,
      status: typeof data.status === 'string' ? data.status : 'ACCEPTED',
      provider: rawProvider,
      amount: amountInt,
      currency: 'RWF',
    });
  } catch {
    res.status(502).json({ error: 'Could not reach Mobile Money gateway. Please try again.' });
  }
});

app.get('/api/payments/pawapay/status/:depositId', async (req, res: Response) => {
  const cfg = getPawaPayConfig();
  if (!cfg.configured) {
    res.status(503).json({ error: 'Mobile Money gateway is not configured.' });
    return;
  }
  const depositId = String(req.params.depositId || '').trim();
  if (!PAWAPAY_UUID_RE.test(depositId)) {
    res.status(400).json({ error: 'Invalid deposit reference.' });
    return;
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
      res.json({ depositId, status: 'SUBMITTED' });
      return;
    }
    const status = typeof record.status === 'string' ? record.status : 'SUBMITTED';
    const failureReason =
      (record.failureReason as { failureMessage?: string } | undefined)?.failureMessage ||
      (record.rejectionReason as { rejectionMessage?: string } | undefined)?.rejectionMessage ||
      null;
    res.json({ depositId, status, failureReason });
  } catch {
    res.status(502).json({ error: 'Could not check payment status right now.' });
  }
});

// Auth endpoints
app.get('/api/auth/session', (req: AuthedRequest, res: Response) => {
  const settings = getSettings();
  res.json({
    user: req.authUser ? toSafeUser(req.authUser) : null,
    adminSetupRequired: isAdminSetupRequired(),
    passcodeLoginEnabled: Boolean((process.env.ADMIN_PASSCODE || '').trim()),
    siteName: settings.siteName,
  });
});

app.post('/api/auth/register', rateLimitAuth, (req: AuthedRequest, res: Response) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!name || name.length < 2) {
    res.status(400).json({ error: 'Please enter your name (at least 2 characters).' });
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  if (getUserByEmail(email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const { hash, salt } = hashPassword(password);
  const newUser: StoredUser = {
    id: `usr_${crypto.randomBytes(8).toString('hex')}`,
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
  saveUser(newUser);
  const rawToken = generateOpaqueToken();
  createSession(newUser.id, rawToken);

  try {
    const siteSettings = getSettings();
    const hostHeader = req.get('host');
    const siteOrigin = hostHeader ? `${req.protocol}://${hostHeader}` : 'https://kegafilms.net';
    void sendRegistrationEmails(
      {
        BREVO_API_KEY: process.env.BREVO_API_KEY,
        RESEND_API_KEY: process.env.RESEND_API_KEY,
        EMAIL_FROM: process.env.EMAIL_FROM,
        ADMIN_NOTIFICATION_EMAIL: process.env.ADMIN_NOTIFICATION_EMAIL,
      },
      {
        userName: newUser.name,
        userEmail: newUser.email,
        userId: newUser.id,
        registeredAt: newUser.createdAt,
        siteOrigin,
        siteName: siteSettings?.siteName || 'KEGAFILMS',
        contactEmail: siteSettings?.contactEmail,
      }
    )
      .then((result) => {
        if (result.configured && result.errors.length > 0) {
          console.error('[KEGAFILMS email]', result.errors.join(' | '));
        }
      })
      .catch(() => undefined);
  } catch {
    // non-fatal
  }

  setSessionCookie(res, rawToken);
  res.json({ user: toSafeUser(newUser), token: rawToken });
});

app.post('/api/auth/login', rateLimitAuth, (req: AuthedRequest, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const user = getUserByEmail(email);
  if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.status === 'suspended') {
    res.status(403).json({ error: 'This account has been suspended.' });
    return;
  }

  const rawToken = generateOpaqueToken();
  createSession(user.id, rawToken);
  setSessionCookie(res, rawToken);
  res.json({ user: toSafeUser(user), token: rawToken });
});

app.post('/api/auth/admin/claim', rateLimitAuth, (req: AuthedRequest, res: Response) => {
  if (!isAdminSetupRequired()) {
    res.status(403).json({ error: 'An administrator account has already been claimed.' });
    return;
  }
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!name || !email || password.length < 8) {
    res.status(400).json({ error: 'Valid name, email, and password (8+ chars) are required.' });
    return;
  }

  try {
    const admin = claimFirstAdminAtomic(email, name, password);
    const rawToken = generateOpaqueToken();
    createSession(admin.id, rawToken);
    setSessionCookie(res, rawToken);
    res.json({ user: toSafeUser(admin), token: rawToken });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'ADMIN_ALREADY_CLAIMED') {
      res.status(403).json({ error: 'Administrator already claimed.' });
      return;
    }
    res.status(400).json({ error: 'Unable to complete admin setup.' });
  }
});

app.post('/api/auth/admin/passcode', rateLimitAuth, (req: AuthedRequest, res: Response) => {
  const configuredPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  if (!configuredPasscode) {
    res.status(400).json({ error: 'Server ADMIN_PASSCODE is not configured. Sign in with your admin email and password.' });
    return;
  }

  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (!passcode || !timingSafeEqualStrings(passcode, configuredPasscode)) {
    res.status(401).json({ error: 'Invalid admin passcode.' });
    return;
  }

  const existingAdminRow = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY created_at ASC LIMIT 1").get() as
    | { id: string }
    | undefined;
  let adminUser = existingAdminRow ? getUserById(existingAdminRow.id) : null;

  if (adminUser && adminUser.status === 'suspended') {
    res.status(403).json({ error: 'Administrator account is suspended.' });
    return;
  }

  if (!adminUser) {
    adminUser = {
      id: `adm_${crypto.randomBytes(8).toString('hex')}`,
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
    saveUser(adminUser);
  }

  const rawToken = generateOpaqueToken();
  createSession(adminUser.id, rawToken);
  setSessionCookie(res, rawToken);
  res.json({ user: toSafeUser(adminUser), token: rawToken });
});

app.post('/api/auth/logout', (req: AuthedRequest, res: Response) => {
  if (req.authToken) {
    deleteSessionByToken(req.authToken);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.post('/api/auth/forgot-password', rateLimitAuth, (req: Request, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const user = email ? getUserByEmail(email) : null;
  if (!user) {
    res.json({ ok: true, message: 'If an account matches that email, a reset request was registered.' });
    return;
  }
  const code = String(crypto.randomInt(100000, 999999));
  const { hash, salt } = hashPassword(code);
  db.prepare(
    'INSERT OR REPLACE INTO password_resets (email, code_hash, code_salt, attempts, expires_at) VALUES (?, ?, ?, 0, ?)'
  ).run(email, hash, salt, Date.now() + 15 * 60_000);
  res.json({
    ok: true,
    message: 'Reset code generated. Contact KEGAFILMS WhatsApp support or enter your 6-digit verification code.',
  });
});

app.post('/api/auth/reset-password', rateLimitAuth, (req: Request, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (!email || !code || newPassword.length < 6) {
    res.status(400).json({ error: 'Email, verification code, and new password (6+ chars) are required.' });
    return;
  }

  const row = db
    .prepare('SELECT code_hash, code_salt, attempts, expires_at FROM password_resets WHERE email = ?')
    .get(email) as { code_hash: string; code_salt: string; attempts: number; expires_at: number } | undefined;

  if (!row || row.expires_at < Date.now() || row.attempts >= 5) {
    db.prepare('DELETE FROM password_resets WHERE email = ?').run(email);
    res.status(400).json({ error: 'Verification code expired or exceeded max attempts.' });
    return;
  }

  if (!verifyPassword(code, row.code_hash, row.code_salt)) {
    const nextAttempts = row.attempts + 1;
    if (nextAttempts >= 5) {
      db.prepare('DELETE FROM password_resets WHERE email = ?').run(email);
    } else {
      db.prepare('UPDATE password_resets SET attempts = ? WHERE email = ?').run(nextAttempts, email);
    }
    res.status(401).json({ error: 'Invalid verification code.' });
    return;
  }

  const user = getUserByEmail(email);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  const { hash, salt } = hashPassword(newPassword);
  user.passwordHash = hash;
  user.passwordSalt = salt;
  saveUser(user);
  db.prepare('DELETE FROM password_resets WHERE email = ?').run(email);
  deleteSessionsForUser(user.id);
  res.json({ ok: true });
});

// Public catalog & community reads (no login forced)
app.get('/api/catalog', (req: AuthedRequest, res: Response) => {
  const settings = getSettings();
  const isAdmin = req.authUser?.role === 'admin';
  const rawTitles = getAllTitles(isAdmin).map((t) =>
    isAdmin ? t : redactTitleForViewer(t, req.authUser)
  );
  const titles = attachTitlesEngagement(rawTitles, req.authUser?.id);
  const followerMap = getNarratorFollowerMap(req.authUser?.id);
  const narrators = getAllNarrators().map((n) => ({
    ...n,
    followersCount: followerMap.counts[n.id] ?? (n.followersCount || 0),
    isFollowedByUser: followerMap.followedIds.has(n.id),
  }));
  const collections = listCollections();
  const spotlightSelections = listSpotlightSelections();
  const redCarpetPosts = listRedCarpetPosts();
  const premieres = listPremieres(req.authUser?.id);

  res.json({
    titles,
    narrators,
    settings,
    collections,
    spotlightSelections,
    redCarpetPosts,
    premieres,
  });
});

app.get('/api/titles/:idOrSlug', (req: AuthedRequest, res: Response) => {
  const isAdmin = authUserOrNull(req)?.role === 'admin';
  const raw = getTitleByIdOrSlug(req.params.idOrSlug, isAdmin);
  if (!raw) {
    res.status(404).json({ error: 'Title not found.' });
    return;
  }
  const redacted = isAdmin ? raw : redactTitleForViewer(raw, req.authUser);
  const [title] = attachTitlesEngagement([redacted], req.authUser?.id);
  const comments = getCommentsForTitle(raw.id);
  res.json({ title, comments });
});

function authUserOrNull(req: AuthedRequest): StoredUser | null {
  return req.authUser || null;
}

app.post('/api/titles/:id/view', (req: AuthedRequest, res: Response) => {
  const views = incrementTitleView(req.params.id);
  res.json({ ok: true, views });
});

app.post('/api/titles/:id/like', requireAuth, (req: AuthedRequest, res: Response) => {
  const title = getTitleByIdOrSlug(req.params.id, false);
  if (!title) {
    res.status(404).json({ error: 'Title not found.' });
    return;
  }
  const result = toggleTitleLike(title.id, req.authUser!.id);
  res.json({ ok: true, ...result });
});

app.post('/api/titles/:id/rate', requireAuth, (req: AuthedRequest, res: Response) => {
  const title = getTitleByIdOrSlug(req.params.id, false);
  if (!title) {
    res.status(404).json({ error: 'Title not found.' });
    return;
  }
  const rating = Number(req.body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    res.status(400).json({ error: 'Rating must be a whole number from 1 to 5.' });
    return;
  }
  const result = rateTitle(title.id, req.authUser!.id, rating);
  res.json({ ok: true, ...result });
});

app.get('/api/community', (req: AuthedRequest, res: Response) => {
  res.json({
    awards: listAwardCycles(req.authUser?.id),
    redCarpetPosts: listRedCarpetPosts(),
    premieres: listPremieres(req.authUser?.id),
    collections: listCollections(),
    movieRequests: listMovieRequests(req.authUser?.id),
    narratorVotes: getNarratorVotesSummary(req.authUser?.id),
  });
});

app.post('/api/narrators/:id/vote', requireAuth, (req: AuthedRequest, res: Response) => {
  const narratorId = decodeURIComponent(req.params.id || '').trim();
  const exists = getAllNarrators().some((n) => n.id === narratorId);
  if (!exists) {
    res.status(404).json({ error: 'Interpreter not found.' });
    return;
  }
  const narratorVotes = castNarratorVote(narratorId, req.authUser!.id);
  res.json({ ok: true, narratorVotes });
});

app.post('/api/narrators/:id/follow', requireAuth, (req: AuthedRequest, res: Response) => {
  const narratorId = decodeURIComponent(req.params.id || '').trim();
  const exists = getAllNarrators().some((n) => n.id === narratorId);
  if (!exists) {
    res.status(404).json({ error: 'Interpreter not found.' });
    return;
  }
  const result = toggleNarratorFollow(narratorId, req.authUser!.id);
  res.json({ ok: true, ...result });
});

// Watch Party rooms (D1/SQLite-backed synced viewing + live chat)
app.post('/api/watch-parties', (req: AuthedRequest, res: Response) => {
  const user = authUserOrNull(req);
  const titleId = typeof req.body?.titleId === 'string' ? req.body.titleId.trim().slice(0, 120) : '';
  if (!titleId || !getTitleByIdOrSlug(titleId, false)) {
    res.status(404).json({ error: 'Title not found.' });
    return;
  }
  const episodeId = typeof req.body?.episodeId === 'string' ? req.body.episodeId.trim().slice(0, 120) : null;
  const hostName =
    user?.name ||
    (typeof req.body?.hostName === 'string' && req.body.hostName.trim()) ||
    'Host';
  const party = createWatchParty({
    titleId,
    episodeId,
    hostName,
    hostUserId: user?.id || null,
    currentSeconds: Number(req.body?.currentSeconds) || 0,
    isPlaying: Boolean(req.body?.isPlaying),
  });
  res.json({ party });
});

app.get('/api/watch-parties/:code', (req: Request, res: Response) => {
  const party = getWatchParty(req.params.code || '');
  if (!party) {
    res.status(404).json({ error: 'Watch Party room not found or expired.' });
    return;
  }
  res.json({ party });
});

app.post('/api/watch-parties/:code/sync', (req: AuthedRequest, res: Response) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const existing = getWatchParty(code);
  if (!existing) {
    res.status(404).json({ error: 'Watch Party room not found.' });
    return;
  }
  const user = authUserOrNull(req);
  if (existing.hostUserId && user?.id !== existing.hostUserId && user?.role !== 'admin') {
    res.status(403).json({ error: 'Only the host can sync playback time.' });
    return;
  }
  const ok = updateWatchPartySync(code, Number(req.body?.currentSeconds) || 0, Boolean(req.body?.isPlaying));
  res.json({ ok });
});

app.post('/api/watch-parties/:code/messages', (req: AuthedRequest, res: Response) => {
  const user = authUserOrNull(req);
  const senderName =
    user?.name ||
    (typeof req.body?.senderName === 'string' ? req.body.senderName.trim() : '') ||
    'Umushyitsi';
  const body = typeof req.body?.body === 'string' ? req.body.body : '';
  const message = addWatchPartyMessage(req.params.code || '', senderName, body);
  if (!message) {
    res.status(400).json({ error: 'Could not send message.' });
    return;
  }
  res.json({ message });
});

app.get('/api/resolve-image', async (req: Request, res: Response) => {
  const rawTarget = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawTarget) {
    res.status(400).json({ error: 'Image URL is required.' });
    return;
  }
  const resolved = await resolveGoogleShareImageUrl(rawTarget);
  if (!resolved || resolved === rawTarget) {
    res.status(404).json({ error: 'Unable to resolve image target.' });
    return;
  }
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.redirect(302, resolved);
});

// Media streaming endpoint (supports Range requests + VIP gating)
app.get('/api/media/:id', async (req: AuthedRequest, res: Response) => {
  const record = getMediaRecord(req.params.id);
  if (!record) {
    res.status(404).json({ error: 'Media not found.' });
    return;
  }

  const access = isMediaRestrictedToVipOrUnpublished(record.id);
  if (access.unpublishedRestricted && req.authUser?.role !== 'admin') {
    res.status(403).json({ error: 'This title is not published yet.' });
    return;
  }
  if (access.vipRestricted && !userHasActiveVip(req.authUser)) {
    res.status(403).json({ error: 'VIP membership required to stream this title.' });
    return;
  }

  const filePath = resolveSafeUploadPath(record.fileName);
  if (!filePath || !fs.existsSync(filePath)) {
    // Optional cloud fallback if S3 is configured
    const signed = await createSignedReadUrl(record.fileName);
    if (signed) {
      res.redirect(302, signed);
      return;
    }
    res.status(404).json({ error: 'Media file unavailable on disk.' });
    return;
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  res.setHeader('Content-Type', record.mimeType || 'application/octet-stream');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=86400');

  if (range) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(range);
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const start = Number(match[1]);
    const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1;
    if (start >= fileSize || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', end - start + 1);
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.setHeader('Content-Length', fileSize);
  fs.createReadStream(filePath).pipe(res);
});

app.get('/api/cloud-media/:key', async (req: AuthedRequest, res: Response) => {
  let key = '';
  try {
    key = decodeURIComponent(req.params.key || '').trim();
  } catch {
    res.status(400).json({ error: 'Invalid media key encoding.' });
    return;
  }
  if (!key || key.includes('..') || key.startsWith('/') || key.includes('\\')) {
    res.status(400).json({ error: 'Invalid media key.' });
    return;
  }

  const access = isMediaRestrictedToVipOrUnpublished(key);
  if (access.unpublishedRestricted && req.authUser?.role !== 'admin') {
    res.status(403).json({ error: 'This media is not published yet.' });
    return;
  }
  if (access.vipRestricted && !userHasActiveVip(req.authUser)) {
    res.status(403).json({ error: 'VIP membership required to stream this cloud media.' });
    return;
  }

  const signed = await createSignedReadUrl(key);
  if (!signed) {
    res.status(404).json({ error: 'Cloud storage not configured.' });
    return;
  }
  res.setHeader('Cache-Control', access.vipRestricted || access.unpublishedRestricted ? 'private, no-store' : 'private, max-age=300');
  res.redirect(302, signed);
});

app.get('/api/mediafire/stream/:quickKey', async (req: AuthedRequest, res: Response) => {
  const quickKey = String(req.params.quickKey || '').trim();
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(quickKey)) {
    res.status(400).json({ error: 'Invalid MediaFire file identifier.' });
    return;
  }

  const access = isMediaRestrictedToVipOrUnpublished(quickKey);
  if (access.unpublishedRestricted && req.authUser?.role !== 'admin') {
    res.status(403).json({ error: 'This MediaFire title is not published yet.' });
    return;
  }
  if (access.vipRestricted && !userHasActiveVip(req.authUser)) {
    res.status(403).json({ error: 'VIP membership required to stream this MediaFire file.' });
    return;
  }

  const record = getMediaRecordByRemoteId(quickKey);
  try {
    let links = await getMediaFireFileLinks(quickKey, false);
    if (!links.directDownloadUrl) {
      res.status(422).json({
        error:
          'MediaFire did not provide a direct streaming URL for this file. Free MediaFire accounts or protected links require using the Download button.',
        downloadUrl: `/api/mediafire/download/${encodeURIComponent(quickKey)}`,
      });
      return;
    }

    const fetchUpstream = async (url: string) => {
      const headers: Record<string, string> = {};
      if (req.headers.range) {
        headers.Range = String(req.headers.range);
      }
      return fetch(url, { headers, redirect: 'follow' });
    };

    let upstream = await fetchUpstream(links.directDownloadUrl);
    const firstType = (upstream.headers.get('content-type') || '').toLowerCase();
    if (!upstream.ok || firstType.includes('text/html')) {
      links = await getMediaFireFileLinks(quickKey, true);
      if (!links.directDownloadUrl) {
        res.status(422).json({
          error: 'MediaFire direct streaming link expired or is unavailable for this account tier.',
          downloadUrl: `/api/mediafire/download/${encodeURIComponent(quickKey)}`,
        });
        return;
      }
      upstream = await fetchUpstream(links.directDownloadUrl);
    }

    const finalType = (upstream.headers.get('content-type') || '').toLowerCase();
    if (!upstream.ok || finalType.includes('text/html') || !upstream.body) {
      res.status(422).json({
        error:
          'MediaFire returned an interstitial page instead of a raw media stream. Use the Download button to open the file.',
        downloadUrl: `/api/mediafire/download/${encodeURIComponent(quickKey)}`,
      });
      return;
    }

    res.status(upstream.status === 206 ? 206 : 200);
    res.setHeader(
      'Content-Type',
      finalType && finalType !== 'application/octet-stream'
        ? finalType
        : record?.mimeType || 'video/mp4'
    );
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    const contentLen = upstream.headers.get('content-length');
    if (contentLen) res.setHeader('Content-Length', contentLen);
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);
    res.setHeader('Cache-Control', 'private, max-age=300');

    Readable.fromWeb(upstream.body as any).pipe(res);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to stream file from MediaFire.',
      downloadUrl: `/api/mediafire/download/${encodeURIComponent(quickKey)}`,
    });
  }
});

app.get('/api/mediafire/download/:quickKey', async (req: AuthedRequest, res: Response) => {
  const quickKey = String(req.params.quickKey || '').trim();
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(quickKey)) {
    res.status(400).json({ error: 'Invalid MediaFire file identifier.' });
    return;
  }

  const access = isMediaRestrictedToVipOrUnpublished(quickKey);
  if (access.unpublishedRestricted && req.authUser?.role !== 'admin') {
    res.status(403).json({ error: 'This MediaFire title is not published yet.' });
    return;
  }
  if (access.vipRestricted && !userHasActiveVip(req.authUser)) {
    res.status(403).json({ error: 'VIP membership required to download this file.' });
    return;
  }

  try {
    const links = await getMediaFireFileLinks(quickKey, true);
    res.redirect(302, links.directDownloadUrl || links.normalDownloadUrl);
  } catch {
    res.redirect(302, `https://www.mediafire.com/file/${encodeURIComponent(quickKey)}`);
  }
});

// Authenticated user routes
app.patch('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) {
    user.name = req.body.name.trim().slice(0, 80);
  }
  if (Array.isArray(req.body?.myList)) {
    user.myList = req.body.myList.filter((id: unknown): id is string => typeof id === 'string').slice(0, 200);
  }
  if (Array.isArray(req.body?.watchLater)) {
    user.watchLater = req.body.watchLater.filter((id: unknown): id is string => typeof id === 'string').slice(0, 200);
  }
  if (Array.isArray(req.body?.watchHistory)) {
    user.watchHistory = req.body.watchHistory.slice(0, 100);
  }
  if (Array.isArray(req.body?.preferredGenres)) {
    user.preferredGenres = req.body.preferredGenres.filter((g: unknown): g is string => typeof g === 'string').slice(0, 20);
  }
  if (Array.isArray(req.body?.preferredNarratorIds)) {
    user.preferredNarratorIds = req.body.preferredNarratorIds.filter((n: unknown): n is string => typeof n === 'string').slice(0, 30);
  }
  saveUser(user);
  res.json({ user: toSafeUser(user) });
});

app.post('/api/vip/request', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const plan = req.body?.plan === 'annual' ? 'annual' : 'monthly';
  const paymentReference = typeof req.body?.paymentReference === 'string' ? req.body.paymentReference.trim() : '';
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

  if (!paymentReference) {
    res.status(400).json({ error: 'Payment reference or MoMo transaction ID is required.' });
    return;
  }

  const requestItem = {
    id: `vip_${crypto.randomBytes(8).toString('hex')}`,
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
    plan,
    paymentReference,
    notes,
    status: 'pending' as const,
    createdAt: new Date().toISOString(),
  };
  saveVipRequest(requestItem);
  if (user.vipStatus !== 'active') {
    user.vipStatus = 'pending';
    user.vipPlan = plan;
    saveUser(user);
  }
  res.json({ ok: true, request: requestItem, user: toSafeUser(user) });
});

app.post('/api/titles/:id/comments', requireAuth, (req: AuthedRequest, res: Response) => {
  const title = getTitleByIdOrSlug(req.params.id, false);
  if (!title) {
    res.status(404).json({ error: 'Title not found.' });
    return;
  }
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  if (!body || body.length > 1000) {
    res.status(400).json({ error: 'Comment must be between 1 and 1000 characters.' });
    return;
  }
  const rawParentId = typeof req.body?.parentId === 'string' ? req.body.parentId.trim() : '';
  if (rawParentId && !commentBelongsToTitle(rawParentId, title.id)) {
    res.status(400).json({ error: 'Parent comment not found on this title.' });
    return;
  }
  const comment = addComment(title.id, req.authUser!.id, req.authUser!.name, body, rawParentId || null);
  res.json({ comment });
});

app.delete('/api/admin/comments/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const ok = deleteComment(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Comment not found.' });
    return;
  }
  logAdminAction(
    req.authUser!.id,
    req.authUser!.email,
    'delete_comment',
    'comment',
    req.params.id,
    `Deleted comment ${req.params.id}`
  );
  res.json({ ok: true });
});

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ notifications: listNotificationsForUser(req.authUser!.id) });
});

app.post('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res: Response) => {
  markNotificationRead(req.authUser!.id, req.params.id);
  res.json({ ok: true });
});

app.post('/api/requests', requireAuth, (req: AuthedRequest, res: Response) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const type = req.body?.type === 'series' ? 'series' : 'movie';
  const year = typeof req.body?.year === 'number' ? req.body.year : null;
  const interpreterHint = typeof req.body?.interpreterHint === 'string' ? req.body.interpreterHint.trim() : null;
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : null;
  if (!title) {
    res.status(400).json({ error: 'Movie or series title is required.' });
    return;
  }
  const item = createMovieRequest({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    title,
    type,
    year,
    interpreterHint,
    notes,
  });
  res.json({ request: item });
});

app.post('/api/requests/:id/vote', requireAuth, (req: AuthedRequest, res: Response) => {
  const voted = toggleMovieRequestVote(req.params.id, req.authUser!.id);
  res.json({ ok: true, voted });
});

app.post('/api/awards/vote', requireAuth, (req: AuthedRequest, res: Response) => {
  const categoryId = typeof req.body?.categoryId === 'string' ? req.body.categoryId : '';
  const nomineeId = typeof req.body?.nomineeId === 'string' ? req.body.nomineeId : '';
  if (!categoryId || !nomineeId) {
    res.status(400).json({ error: 'Category and nominee are required.' });
    return;
  }
  castAwardVote(categoryId, nomineeId, req.authUser!.id);
  res.json({ ok: true });
});

app.post('/api/premieres/:id/remind', requireAuth, (req: AuthedRequest, res: Response) => {
  const active = togglePremiereReminder(req.params.id, req.authUser!.id);
  res.json({ ok: true, active });
});

// Admin endpoints
app.get('/api/admin/overview', requireAdmin, async (_req: AuthedRequest, res: Response) => {
  const titles = getAllTitles(true);
  const narrators = getAllNarrators();
  const users = listAllUsers();
  const vipRequests = listVipRequests();
  const mediaFiles = listMediaRecords().map((m) => {
    if ((m.storageProvider || 'local') !== 'local') {
      return { ...m, availableOnDisk: true };
    }
    const localPath = resolveSafeUploadPath(m.fileName);
    return {
      ...m,
      availableOnDisk: Boolean(localPath && fs.existsSync(localPath)),
    };
  });
  const settings = getSettings();
  const movieRequests = listMovieRequests();
  const cloudStatus = await testS3Connection();
  const mediafireStatus = await getMediaFireAccountStatus();

  res.json({
    titles,
    narrators,
    users,
    vipRequests,
    mediaFiles,
    settings,
    movieRequests,
    cloudStatus,
    mediafireStatus,
  });
});

app.post('/api/admin/titles', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const body = req.body as Partial<TitleItem>;
  if (!body.title || !body.title.trim()) {
    res.status(400).json({ error: 'Title is required.' });
    return;
  }
  const id = (body.id || `ttl_${crypto.randomBytes(6).toString('hex')}`).trim();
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

  const saved = upsertTitle(item);
  if (saved.isPublished) {
    const narName = saved.narratorId
      ? getAllNarrators().find((n) => n.id === saved.narratorId)?.name
      : undefined;
    createNotification({
      titleId: saved.id,
      kind: 'release',
      title: narName ? `Nshya kuri ${narName}: ${saved.title}` : `New on KEGAFILMS: ${saved.title}`,
      message: saved.synopsis.slice(0, 120) || 'Now streaming in Kinyarwanda Agasobanuye.',
    });
  }
  logAdminAction(req.authUser!.id, req.authUser!.email, 'upsert_title', 'title', saved.id, `Saved title ${saved.title}`);
  res.json({ title: saved });
});

app.put('/api/admin/titles/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const existing = getTitleByIdOrSlug(req.params.id, true);
  if (!existing) {
    res.status(404).json({ error: 'Title not found.' });
    return;
  }
  const body = req.body as Partial<TitleItem>;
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
  const saved = upsertTitle(updated);
  logAdminAction(req.authUser!.id, req.authUser!.email, 'update_title', 'title', saved.id, `Updated title ${saved.title}`);
  res.json({ title: saved });
});

app.delete('/api/admin/titles/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const ok = deleteTitle(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Title not found.' });
    return;
  }
  logAdminAction(req.authUser!.id, req.authUser!.email, 'delete_title', 'title', req.params.id, `Deleted title ${req.params.id}`);
  res.json({ ok: true });
});

app.post('/api/admin/narrators', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const body = req.body as Partial<Narrator>;
  if (!body.name?.trim()) {
    res.status(400).json({ error: 'Interpreter name is required.' });
    return;
  }
  const id =
    (body.id || body.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `nar_${crypto.randomBytes(4).toString('hex')}`;

  const narrator: Narrator = {
    id,
    name: body.name.trim(),
    handle: body.handle?.trim() || `@${id}`,
    tagline: body.tagline?.trim() || 'Kinyarwanda Film Interpreter',
    bio: body.bio?.trim() || 'Featured interpreter on KEGAFILMS.NET.',
    specialtyGenres: Array.isArray(body.specialtyGenres) && body.specialtyGenres.length > 0 ? body.specialtyGenres : ['Action'],
    featuredQuote: body.featuredQuote?.trim() || '',
    accentColor: body.accentColor || '#E50914',
    avatarPreset: body.avatarPreset || 'noir-crimson',
    avatarUrl: await resolveGoogleShareImageUrl(body.avatarUrl),
    followersCount: typeof body.followersCount === 'number' ? body.followersCount : 0,
  };
  const saved = upsertNarrator(narrator);
  logAdminAction(req.authUser!.id, req.authUser!.email, 'upsert_narrator', 'narrator', saved.id, `Saved interpreter ${saved.name}`);
  res.json({ narrator: saved });
});

app.delete('/api/admin/narrators/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const ok = deleteNarrator(req.params.id);
  if (!ok) {
    res.status(404).json({ error: 'Interpreter not found.' });
    return;
  }
  res.json({ ok: true });
});

app.put('/api/admin/settings', requireAdmin, (req: AuthedRequest, res: Response) => {
  const raw = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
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

  const settings = saveSettings(cleanPayload);
  logAdminAction(req.authUser!.id, req.authUser!.email, 'update_settings', 'settings', '1', 'Updated platform settings');
  res.json({ settings });
});

app.patch('/api/admin/users/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const target = getUserById(req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (req.body?.status === 'suspended' || req.body?.status === 'active') {
    target.status = req.body.status;
    if (target.status === 'suspended') {
      deleteSessionsForUser(target.id);
    }
  }
  if (req.body?.vipStatus === 'active' || req.body?.vipStatus === 'none' || req.body?.vipStatus === 'pending') {
    target.vipStatus = req.body.vipStatus;
  }
  if (req.body?.role === 'admin' || req.body?.role === 'user') {
    target.role = req.body.role;
  }
  saveUser(target);
  res.json({ user: toSafeUser(target) });
});

app.post('/api/admin/vip-requests/:id/resolve', requireAdmin, (req: AuthedRequest, res: Response) => {
  const action = req.body?.action === 'approve' ? 'approved' : 'rejected';
  const all = listVipRequests();
  const target = all.find((r) => r.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'VIP request not found.' });
    return;
  }
  target.status = action;
  target.reviewedAt = new Date().toISOString();
  saveVipRequest(target);

  const user = getUserById(target.userId);
  if (user) {
    user.vipStatus = action === 'approved' ? 'active' : 'none';
    if (action === 'approved') {
      const days = target.plan === 'annual' ? 365 : 30;
      user.vipPlan = target.plan;
      user.vipExpiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
    }
    saveUser(user);
  }
  res.json({ ok: true, request: target });
});

app.post('/api/admin/email/test', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const siteSettings = getSettings();
  const hostHeader = req.get('host');
  const siteOrigin = hostHeader ? `${req.protocol}://${hostHeader}` : 'https://kegafilms.net';
  const result = await sendTestEmail(
    {
      BREVO_API_KEY: process.env.BREVO_API_KEY,
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      EMAIL_FROM: process.env.EMAIL_FROM,
      ADMIN_NOTIFICATION_EMAIL: process.env.ADMIN_NOTIFICATION_EMAIL,
    },
    {
      siteName: siteSettings?.siteName || 'KEGAFILMS',
      contactEmail: siteSettings?.contactEmail,
      siteOrigin,
    }
  );
  res.status(result.ok ? 200 : 400).json(result);
});

app.post('/api/admin/upload/init', requireAdmin, (req: AuthedRequest, res: Response) => {
  const mimeType = String(req.body?.mimeType || 'video/mp4').toLowerCase();
  if (!ALLOWED_MIME_EXT[mimeType]) {
    res.status(400).json({ error: 'Unsupported media format.' });
    return;
  }
  const uploadId = `up_${crypto.randomBytes(10).toString('hex')}`;
  const dir = resolveSafeStagingDir(uploadId);
  if (!dir) {
    res.status(400).json({ error: 'Unable to initialize upload session.' });
    return;
  }
  fs.mkdirSync(dir, { recursive: true });
  res.json({ ok: true, uploadId });
});

app.get('/api/admin/upload/status', requireAdmin, (req: AuthedRequest, res: Response) => {
  const uploadId = String(req.query?.uploadId || '').trim();
  const dir = resolveSafeStagingDir(uploadId);
  if (!dir || !fs.existsSync(dir)) {
    res.json({ ok: true, exists: false, uploadedChunks: [] });
    return;
  }
  const files = fs.readdirSync(dir);
  const uploadedChunks = files
    .map((f) => {
      const m = /^chunk_(\d+)\.part$/.exec(f);
      return m ? Number(m[1]) : -1;
    })
    .filter((n) => Number.isInteger(n) && n >= 0)
    .sort((a, b) => a - b);
  res.json({ ok: true, exists: true, uploadedChunks });
});

app.post('/api/admin/upload/abort', requireAdmin, (req: AuthedRequest, res: Response) => {
  const uploadId = String(req.body?.uploadId || '').trim();
  const dir = resolveSafeStagingDir(uploadId);
  if (dir && fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  res.json({ ok: true });
});

app.post('/api/admin/upload/complete', requireAdmin, (req: AuthedRequest, res: Response) => {
  const uploadId = String(req.body?.uploadId || '');
  const totalChunks = Number(req.body?.totalChunks || 0);
  const originalName = String(req.body?.fileName || 'video.mp4');
  const mimeType = String(req.body?.mimeType || 'video/mp4').toLowerCase();
  const ext = ALLOWED_MIME_EXT[mimeType];

  const dir = resolveSafeStagingDir(uploadId);
  if (!dir || !fs.existsSync(dir) || !ext || !Number.isInteger(totalChunks) || totalChunks < 1) {
    res.status(400).json({ error: 'Invalid upload completion payload.' });
    return;
  }

  const id = `med_${crypto.randomBytes(10).toString('hex')}`;
  const fileName = `${id}${ext}`;
  const targetPath = resolveSafeUploadPath(fileName);
  if (!targetPath) {
    res.status(400).json({ error: 'Invalid destination path.' });
    return;
  }

  const outStream = fs.createWriteStream(targetPath);
  let totalBytes = 0;
  try {
    for (let i = 0; i < totalChunks; i++) {
      const chunkPath = path.resolve(dir, `chunk_${i}.part`);
      if (!fs.existsSync(chunkPath)) {
        outStream.close();
        res.status(400).json({ error: `Missing chunk ${i}.` });
        return;
      }
      const data = fs.readFileSync(chunkPath);
      totalBytes += data.length;
      outStream.write(data);
    }
    outStream.end();
  } catch {
    res.status(500).json({ error: 'Failed to assemble uploaded chunks.' });
    return;
  }

  fs.rmSync(dir, { recursive: true, force: true });
  const record = {
    id,
    originalName: path.basename(originalName).slice(0, 140),
    mimeType,
    sizeBytes: totalBytes,
    fileName,
    createdAt: new Date().toISOString(),
  };
  saveMediaRecord(record);
  res.json({ ok: true, id, url: `/api/media/${id}`, record });
});

app.get('/api/admin/cloud-status', requireAdmin, async (_req: AuthedRequest, res: Response) => {
  const status = await testS3Connection();
  res.json(status);
});

app.get('/api/admin/mediafire/status', requireAdmin, async (_req: AuthedRequest, res: Response) => {
  const status = await getMediaFireAccountStatus();
  let remoteFiles: Awaited<ReturnType<typeof listMediaFireRemoteFiles>> = [];
  if (status.connected) {
    try {
      remoteFiles = await listMediaFireRemoteFiles();
    } catch {
      // keep status connected even if folder listing fails
    }
  }
  res.json({ ...status, remoteFiles });
});

app.post('/api/admin/mediafire/files/:quickKey/refresh', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const quickKey = String(req.params.quickKey || '').trim();
  try {
    const info = await getMediaFireFileInfo(quickKey);
    const existing = getMediaRecordByRemoteId(quickKey);
    const streamEndpoint = info.directDownloadUrl ? `/api/mediafire/stream/${info.quickKey}` : null;
    const downloadEndpoint = `/api/mediafire/download/${info.quickKey}`;

    if (existing) {
      updateMediaRecordLinks(existing.id, streamEndpoint, downloadEndpoint);
    } else {
      saveMediaRecord({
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

    res.json({
      ok: true,
      info,
      streamUrl: streamEndpoint,
      downloadUrl: downloadEndpoint,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to refresh MediaFire file info.',
    });
  }
});

app.delete('/api/admin/mediafire/files/:quickKey', requireAdmin, async (req: AuthedRequest, res: Response) => {
  if (req.body?.confirm !== true) {
    res.status(400).json({ error: 'Explicit administrator confirmation is required to delete remote MediaFire files.' });
    return;
  }
  const quickKey = String(req.params.quickKey || '').trim();
  try {
    await deleteMediaFireRemoteFile(quickKey);
    const existing = getMediaRecordByRemoteId(quickKey);
    if (existing) {
      deleteMediaRecord(existing.id);
    }
    logAdminAction(
      req.authUser!.id,
      req.authUser!.email,
      'mediafire_delete',
      'media',
      quickKey,
      `Deleted remote MediaFire file ${quickKey}`
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to delete remote MediaFire file.',
    });
  }
});

app.post('/api/admin/cloud-presign', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const fileName = typeof req.body?.fileName === 'string' ? path.basename(req.body.fileName) : 'media.mp4';
  const contentType = typeof req.body?.contentType === 'string' ? req.body.contentType : 'video/mp4';
  const key = `kegafilms/${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const signed = await createSignedUploadUrl(key, contentType);
  if (!signed) {
    res.status(400).json({ error: 'Cloud storage environment variables are not configured.' });
    return;
  }
  res.json(signed);
});

app.get('/api/admin/export', requireAdmin, (_req: AuthedRequest, res: Response) => {
  res.json(exportCatalogBackup());
});

app.post('/api/admin/import', requireAdmin, (req: AuthedRequest, res: Response) => {
  const payload = req.body as { titles?: TitleItem[]; narrators?: Narrator[] };
  let importedTitles = 0;
  let importedNarrators = 0;
  if (Array.isArray(payload?.narrators)) {
    for (const nar of payload.narrators) {
      if (nar?.id && nar?.name) {
        upsertNarrator(nar);
        importedNarrators++;
      }
    }
  }
  if (Array.isArray(payload?.titles)) {
    for (const item of payload.titles) {
      if (item?.id && item?.title) {
        upsertTitle(item);
        importedTitles++;
      }
    }
  }
  logAdminAction(
    req.authUser!.id,
    req.authUser!.email,
    'import_catalog',
    'catalog',
    null,
    `Imported ${importedTitles} titles and ${importedNarrators} interpreters`
  );
  res.json({ ok: true, importedTitles, importedNarrators });
});

app.patch('/api/admin/requests/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const status = typeof req.body?.status === 'string' ? req.body.status : 'approved';
  db.prepare('UPDATE movie_requests SET status = ?, reviewed_at = ? WHERE id = ?').run(
    status,
    new Date().toISOString(),
    req.params.id
  );
  res.json({ ok: true });
});

app.get('/robots.txt', (req: Request, res: Response) => {
  const origin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
  res.type('text/plain').send(`User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
});

app.get('/sitemap.xml', (req: Request, res: Response) => {
  const origin = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
  const titles = getAllTitles(false);
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const entries = [
    `  <url><loc>${esc(`${origin}/`)}</loc><priority>1.0</priority></url>`,
    ...titles.map((t) => {
      const loc = `${origin}/?title=${encodeURIComponent(t.slug || t.id)}`;
      const lastmod = (t.addedAt || '').slice(0, 10);
      return `  <url><loc>${esc(loc)}</loc>${lastmod ? `<lastmod>${esc(lastmod)}</lastmod>` : ''}<priority>0.8</priority></url>`;
    }),
  ];
  res
    .type('application/xml')
    .send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>`
    );
});

app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
  const pkg = (process.env.ANDROID_PACKAGE_NAME || '').trim();
  const sha = (process.env.ANDROID_SHA256_FINGERPRINT || '').trim();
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
  res.type('application/json').send(JSON.stringify(payload, null, 2));
});

async function startServer() {
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event !== 'dev' &&
      fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html')));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.info(`KEGAFILMS.NET listening on http://0.0.0.0:${PORT}`);
  });

  const handleShutdown = () => {
    try {
      db.exec('PRAGMA wal_checkpoint(PASSIVE);');
    } catch {
      // ignore checkpoint errors on exit
    }
    server.close(() => {
      process.exit(0);
    });
  };
  process.once('SIGINT', handleShutdown);
  process.once('SIGTERM', handleShutdown);
}

void startServer();
