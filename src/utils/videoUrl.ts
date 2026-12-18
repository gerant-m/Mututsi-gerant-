import { resolveApiUrl } from '../lib/api';

export type ParsedVideoSource =
  | { kind: 'iframe'; embedUrl: string; provider: 'drive' | 'youtube' | 'bunny' | 'embed' }
  | { kind: 'hls'; streamUrl: string }
  | { kind: 'video'; streamUrl: string; provider?: 'mediafire' | 'local' | 'direct' }
  | { kind: 'unavailable'; reason: string };

export function sanitizeMediaUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return resolveApiUrl(trimmed);
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function resolvePosterImageSrc(raw?: string | null, depth = 0): string {
  const safe = sanitizeMediaUrl(raw);
  if (!safe) return '';
  if (depth >= 2) return safe;
  try {
    const u = new URL(safe, window.location.origin);
    const host = u.hostname.toLowerCase();

    if ((host === 'google.com' || host.endsWith('.google.com')) && u.pathname === '/imgres') {
      const imgUrl = u.searchParams.get('imgurl');
      if (imgUrl) {
        const cleaned = sanitizeMediaUrl(imgUrl);
        if (cleaned) return resolvePosterImageSrc(cleaned, depth + 1);
      }
    }

    if ((host === 'google.com' || host.endsWith('.google.com')) && u.pathname === '/url') {
      const target = u.searchParams.get('url') || u.searchParams.get('q');
      if (target) {
        const cleaned = sanitizeMediaUrl(target);
        if (cleaned) return resolvePosterImageSrc(cleaned, depth + 1);
      }
    }

    if (
      host === 'share.google' ||
      ((host === 'google.com' || host.endsWith('.google.com')) && u.pathname === '/share.google')
    ) {
      return resolveApiUrl(`/api/resolve-image?url=${encodeURIComponent(safe)}`);
    }

    if (
      host === 'share.google' ||
      ((host === 'google.com' || host.endsWith('.google.com')) && u.pathname === '/share.google')
    ) {
      return resolveApiUrl(`/api/resolve-image?url=${encodeURIComponent(safe)}`);
    }

    if (host === 'drive.google.com' || host === 'docs.google.com') {
      const fileMatch = u.pathname.match(/\/file\/d\/([^/]+)/);
      const id = fileMatch?.[1] || u.searchParams.get('id');
      if (id) {
        return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1000`;
      }
    }
  } catch {
    return safe;
  }
  return safe;
}

export function extractMediaFireQuickKey(raw?: string | null): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  const internalMatch = trimmed.match(/\/api\/mediafire\/(?:stream|download)\/([a-zA-Z0-9_-]{6,64})/);
  if (internalMatch?.[1]) return internalMatch[1];

  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    if (host === 'mediafire.com' || host.endsWith('.mediafire.com')) {
      const fileMatch = u.pathname.match(/\/file(?:_premium)?\/([a-zA-Z0-9_-]{6,64})/i);
      if (fileMatch?.[1]) return fileMatch[1];
      const viewMatch = u.pathname.match(/\/view\/([a-zA-Z0-9_-]{6,64})/i);
      if (viewMatch?.[1]) return viewMatch[1];
      const queryKey = u.search.replace(/^\?/, '').split('&')[0];
      if (queryKey && /^[a-zA-Z0-9_-]{6,64}$/.test(queryKey)) return queryKey;
    }
  } catch {
    return null;
  }
  return null;
}

export function deriveMediaFireDownloadUrl(urls: Array<string | undefined | null>): string {
  for (const url of urls) {
    const qk = extractMediaFireQuickKey(url);
    if (qk) return resolveApiUrl(`/api/mediafire/download/${encodeURIComponent(qk)}`);
  }
  return '';
}

export function parseVideoUrl(raw?: string | null): ParsedVideoSource {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { kind: 'unavailable', reason: 'No video source attached yet.' };
  }
  if (trimmed.startsWith('kega://')) {
    return {
      kind: 'unavailable',
      reason: 'Preview placeholder stream. Attach an MP4, HLS, MediaFire, Google Drive, or YouTube source in Admin Studio.',
    };
  }

  const safeUrl = sanitizeMediaUrl(trimmed);
  if (!safeUrl) {
    return { kind: 'unavailable', reason: 'Invalid or unsupported video URL.' };
  }

  if (trimmed.startsWith('/api/mediafire/stream/')) {
    return { kind: 'video', streamUrl: safeUrl, provider: 'mediafire' };
  }

  if (trimmed.startsWith('/api/media/') || trimmed.startsWith('/api/cloud-media/')) {
    return { kind: 'video', streamUrl: safeUrl, provider: 'local' };
  }

  try {
    const u = new URL(safeUrl, window.location.origin);
    const host = u.hostname.toLowerCase();
    const pathname = u.pathname.toLowerCase();

    if (pathname.startsWith('/api/mediafire/stream/')) {
      return { kind: 'video', streamUrl: safeUrl, provider: 'mediafire' };
    }
    if (pathname.startsWith('/api/media/') || pathname.startsWith('/api/cloud-media/')) {
      return { kind: 'video', streamUrl: safeUrl, provider: 'local' };
    }

    // Never pass a MediaFire HTML sharing page directly to <video>; route via MediaFire API stream resolver
    if (host === 'mediafire.com' || host.endsWith('.mediafire.com')) {
      if (host.startsWith('download') && /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(pathname)) {
        return { kind: 'video', streamUrl: safeUrl, provider: 'mediafire' };
      }
      const quickKey = extractMediaFireQuickKey(safeUrl);
      if (quickKey) {
        return {
          kind: 'video',
          streamUrl: resolveApiUrl(`/api/mediafire/stream/${encodeURIComponent(quickKey)}`),
          provider: 'mediafire',
        };
      }
      return {
        kind: 'unavailable',
        reason:
          'This MediaFire sharing URL cannot be streamed directly without a valid file quickkey.',
      };
    }

    if (pathname.endsWith('.m3u8')) {
      return { kind: 'hls', streamUrl: safeUrl };
    }

    // Google Drive preview links
    if (host === 'drive.google.com' || host === 'docs.google.com') {
      const fileMatch = u.pathname.match(/\/file\/d\/([^/]+)/);
      const id = fileMatch?.[1] || u.searchParams.get('id');
      if (id) {
        return {
          kind: 'iframe',
          provider: 'drive',
          embedUrl: `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview`,
        };
      }
      return { kind: 'iframe', provider: 'drive', embedUrl: safeUrl };
    }

    // YouTube & Unlisted embeds
    if (
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtu.be' ||
      host === 'www.youtube-nocookie.com'
    ) {
      let videoId = '';
      if (host === 'youtu.be') {
        videoId = u.pathname.replace(/^\/+/, '').split('/')[0] || '';
      } else if (u.pathname.startsWith('/embed/')) {
        videoId = u.pathname.split('/embed/')[1]?.split('/')[0] || '';
      } else if (u.pathname.startsWith('/shorts/')) {
        videoId = u.pathname.split('/shorts/')[1]?.split('/')[0] || '';
      } else {
        videoId = u.searchParams.get('v') || '';
      }
      if (videoId) {
        return {
          kind: 'iframe',
          provider: 'youtube',
          embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0&modestbranding=1`,
        };
      }
    }

    // Bunny Stream or generic iframe embed players
    if (host.includes('mediadelivery.net') || host.includes('bunnycdn') || u.pathname.includes('/embed/')) {
      return { kind: 'iframe', provider: 'bunny', embedUrl: safeUrl };
    }

    if (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(pathname)) {
      return { kind: 'video', streamUrl: safeUrl, provider: 'direct' };
    }

    return { kind: 'video', streamUrl: safeUrl, provider: 'direct' };
  } catch {
    return { kind: 'video', streamUrl: safeUrl, provider: 'direct' };
  }
}
