let inMemorySessionToken: string | null = null;

function normalizeBaseUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return trimmed.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export const API_BASE_URL = normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL);

export function resolveApiUrl(pathOrUrl: string): string {
  const trimmed = (pathOrUrl || '').trim();
  if (!trimmed) return '';
  if (!API_BASE_URL) return trimmed;
  if (trimmed.startsWith('/api/') || trimmed === '/ads.txt') {
    return `${API_BASE_URL}${trimmed}`;
  }
  return trimmed;
}

export function setAuthToken(token: string | null): void {
  inMemorySessionToken = token;
}

export function getAuthToken(): string | null {
  return inMemorySessionToken;
}

export async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'KEGAFILMS');
  if (inMemorySessionToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemorySessionToken}`);
  }
  if (options.body && typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const targetUrl = resolveApiUrl(url);
  const res = await fetch(targetUrl, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const rawText = await res.text();
  let parsedJson: unknown = undefined;
  let hasValidJson = false;

  if (rawText.trim().length > 0) {
    try {
      parsedJson = JSON.parse(rawText);
      hasValidJson = true;
    } catch {
      hasValidJson = false;
    }
  }

  if (!res.ok) {
    const message =
      hasValidJson &&
      parsedJson &&
      typeof parsedJson === 'object' &&
      'error' in parsedJson
        ? String((parsedJson as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(message);
  }

  if (!hasValidJson || (!contentType.includes('application/json') && typeof parsedJson !== 'object')) {
    const looksLikeHtml =
      contentType.includes('text/html') || /^\s*<!doctype\s+html|^\s*<html/i.test(rawText);
    if (looksLikeHtml) {
      throw new Error(
        'KEGAFILMS API returned HTML instead of JSON. Ensure Cloudflare Worker routing and D1 database binding "DB" are active.'
      );
    }
    throw new Error('Unexpected non-JSON response received from KEGAFILMS API.');
  }

  return parsedJson as T;
}
