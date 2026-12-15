import crypto from 'node:crypto';
import type { PublicUser, StoredUser } from '../src/types/cinema.ts';

export const SESSION_COOKIE_NAME = 'kegafilms_session';
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const SESSION_TTL_SEC = Math.floor(SESSION_TTL_MS / 1000);

export function randomHex(byteLength = 8): string {
  return crypto.randomBytes(byteLength).toString('hex');
}

export function randomIntCode(min = 100000, max = 999999): string {
  return String(crypto.randomInt(min, max));
}

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, storedHash?: string, storedSalt?: string): boolean {
  if (!storedHash || !storedSalt) return false;
  try {
    const derived = crypto.scryptSync(password, storedSalt, 64);
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateOpaqueToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function toSafeUser(user: StoredUser): PublicUser {
  const { passwordHash: _h, passwordSalt: _s, ...safe } = user;
  return {
    ...safe,
    name: safe.name || 'Member',
    myList: Array.isArray(safe.myList) ? safe.myList : [],
    watchLater: Array.isArray(safe.watchLater) ? safe.watchLater : [],
    watchHistory: Array.isArray(safe.watchHistory) ? safe.watchHistory : [],
    preferredGenres: Array.isArray(safe.preferredGenres) ? safe.preferredGenres : [],
    preferredNarratorIds: Array.isArray(safe.preferredNarratorIds) ? safe.preferredNarratorIds : [],
  };
}

export function userHasActiveVip(user?: PublicUser | StoredUser | null): boolean {
  if (!user) return false;
  if (user.status === 'suspended') return false;
  if (user.role === 'admin') return true;
  if (user.vipStatus !== 'active') return false;
  if (user.vipExpiresAt) {
    const exp = Date.parse(user.vipExpiresAt);
    if (Number.isFinite(exp) && exp < Date.now()) {
      return false;
    }
  }
  return true;
}

export function extractSessionToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const cookieHeader = request.headers.get('cookie');
  if (cookieHeader && cookieHeader.length > 0) {
    const pairs = cookieHeader.split(';');
    for (const pair of pairs) {
      const idx = pair.indexOf('=');
      if (idx === -1) continue;
      const key = pair.slice(0, idx).trim();
      if (key === SESSION_COOKIE_NAME) {
        const rawVal = pair.slice(idx + 1).trim();
        try {
          return decodeURIComponent(rawVal);
        } catch {
          return rawVal;
        }
      }
    }
  }

  return null;
}

export function buildSessionCookieHeader(token: string): string {
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_TTL_SEC}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function buildClearSessionCookieHeader(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function verifyCsrfForRequest(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return true;
  }

  const cookieHeader = request.headers.get('cookie') || '';
  if (!cookieHeader.includes(SESSION_COOKIE_NAME)) {
    return true;
  }

  const requestedWith = request.headers.get('x-requested-with');
  if (requestedWith === 'XMLHttpRequest' || requestedWith === 'KEGAFILMS') {
    return true;
  }

  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (origin && host) {
    try {
      if (new URL(origin).host === host) {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}
