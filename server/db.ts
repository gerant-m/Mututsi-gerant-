import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  hashPassword,
  hashToken,
  SESSION_TTL_MS,
  toSafeUser,
  userHasActiveVip,
} from './auth.ts';
import type {
  AwardCycle,
  CollectionItem,
  CommentItem,
  MediaFileRecord,
  MovieRequestItem,
  Narrator,
  NarratorVotesSummary,
  NotificationItem,
  PremiereItem,
  PublicUser,
  RedCarpetPost,
  SiteSettings,
  SpotlightSelection,
  StoredUser,
  TitleItem,
  VipRequestItem,
} from '../src/types/cinema.ts';

const configuredDataDir = (process.env.KEGAFILMS_DATA_DIR || process.env.DATA_DIR || '').trim();
const DATA_DIR = configuredDataDir ? path.resolve(configuredDataDir) : path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_PATH = path.resolve(DATA_DIR, 'kegafilms.sqlite');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA synchronous = NORMAL;');

export const DEFAULT_SETTINGS: SiteSettings = {
  siteName: 'KEGAFILMS.NET',
  tagline: 'Movies & Series in Kinyarwanda',
  adsEnabled: true,
  adsenseClientId: 'ca-pub-7019914801167413',
  bannerSlotId: '',
  inlineSlotId: '',
  adsTxtContent: 'google.com, pub-7019914801167413, DIRECT, f08c47fec0942fa0',
  whatsappUrl: 'https://wa.me/250794186614',
  whatsappChannelUrl: '',
  whatsappChannelText:
    'Kurikira WhatsApp Channel yacu umenye filime nshya zikimara kugera ku rubuga',
  instagramUrl: 'https://www.instagram.com/kega_update',
  youtubeUrl: '',
  tiktokUrl: '',
  contactPhone: '+250 794 186 614',
  contactEmail: 'info@kegafilms.net',
  vipNoticeText:
    'VIP membership unlocks exclusive Kinyarwanda Agasobanuye premieres, VIP series seasons, and 1080p / 480p Data Saver access.',
  vipMonthlyPrice: '',
  vipAnnualPrice: '',
  vipMomoCode: '',
  vipMomoName: '',
  seoDefaultTitle: 'KEGAFILMS — The Home of Agasobanuye',
  seoDefaultDescription:
    'Watch curated movies and multi-season series in Kinyarwanda (Agasobanuye) with top interpreters, VIP premieres, and HD streaming on KEGAFILMS.',
  homepageSections: [
    { id: 'hero', label: 'Featured Hero Banner', enabled: true },
    { id: 'spotlight', label: 'KEGA Spotlight', enabled: true },
    { id: 'recently_added', label: 'Latest Movies & Recently Added', enabled: true },
    { id: 'continue_watching', label: 'Continue Watching', enabled: true },
    { id: 'top_10', label: 'Top 10 Movies on KEGAFILMS', enabled: true },
    { id: 'trending', label: 'Trending Movies', enabled: true },
    { id: 'popular_movies', label: 'Popular Movies', enabled: true },
    { id: 'popular_series', label: 'Popular Series', enabled: true },
    { id: 'interpreters', label: 'Browse by Interpreter', enabled: true },
    { id: 'genres', label: 'Browse by Category', enabled: true },
    { id: 'kega_voices', label: 'KEGA Voices (Red Carpet)', enabled: true },
    { id: 'premiere', label: 'KEGA Premiere', enabled: true },
    { id: 'collections', label: 'KEGA Collections', enabled: true },
  ],
};

// Ensure tables exist WITHOUT ever modifying or deleting existing records
db.exec(`
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS titles (
    id TEXT PRIMARY KEY, type TEXT NOT NULL, access_tier TEXT NOT NULL,
    is_published INTEGER NOT NULL, views INTEGER NOT NULL, added_at TEXT NOT NULL,
    sort_order INTEGER NOT NULL, data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS narrators (id TEXT PRIMARY KEY, sort_order INTEGER NOT NULL, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, role TEXT NOT NULL, status TEXT NOT NULL,
    vip_status TEXT NOT NULL, vip_plan TEXT, vip_expires_at TEXT, created_at TEXT NOT NULL, data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS vip_requests (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT UNIQUE NOT NULL, expires_at INTEGER NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS password_resets (
    email TEXT PRIMARY KEY, code_hash TEXT NOT NULL, code_salt TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS media_files (
    id TEXT PRIMARY KEY, original_name TEXT NOT NULL, mime_type TEXT NOT NULL, size_bytes INTEGER NOT NULL, file_name TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS title_views (id TEXT PRIMARY KEY, title_id TEXT NOT NULL, viewed_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS title_likes (
    title_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (title_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS title_ratings (
    title_id TEXT NOT NULL, user_id TEXT NOT NULL, rating INTEGER NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (title_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS narrator_votes (
    month_key TEXT NOT NULL, user_id TEXT NOT NULL, narrator_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (month_key, user_id)
  );
  CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY, title_id TEXT NOT NULL, user_id TEXT NOT NULL, user_name TEXT NOT NULL, body TEXT NOT NULL, parent_id TEXT, status TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY, title_id TEXT NOT NULL, episode_id TEXT, kind TEXT NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS notification_reads (
    user_id TEXT NOT NULL, notification_id TEXT NOT NULL, read_at TEXT NOT NULL, PRIMARY KEY (user_id, notification_id)
  );
  CREATE TABLE IF NOT EXISTS spotlight_selections (
    id TEXT PRIMARY KEY, title_id TEXT NOT NULL, cadence TEXT NOT NULL, kicker TEXT NOT NULL, editorial_note TEXT NOT NULL, curator_name TEXT, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS award_cycles (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, season_label TEXT NOT NULL, description TEXT, status TEXT NOT NULL DEFAULT 'open', closes_at TEXT, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS award_categories (
    id TEXT PRIMARY KEY, cycle_id TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS award_nominees (
    id TEXT PRIMARY KEY, category_id TEXT NOT NULL, target_id TEXT, name TEXT NOT NULL, subtitle TEXT, image_url TEXT, sort_order INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS award_votes (
    category_id TEXT NOT NULL, user_id TEXT NOT NULL, nominee_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (category_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS red_carpet_posts (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, summary TEXT NOT NULL, body TEXT NOT NULL, cover_image_url TEXT, related_title_id TEXT, author_name TEXT, is_published INTEGER NOT NULL DEFAULT 1, published_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS premieres (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, type TEXT NOT NULL, narrator_id TEXT, release_date TEXT NOT NULL, poster_url TEXT, trailer_url TEXT, synopsis TEXT NOT NULL, linked_title_id TEXT, access_tier TEXT NOT NULL DEFAULT 'public', created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS premiere_reminders (
    premiere_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (premiere_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS collections (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, tagline TEXT NOT NULL, description TEXT NOT NULL, kind TEXT NOT NULL, narrator_id TEXT, cover_url TEXT, accent_tone TEXT, title_ids_json TEXT NOT NULL, is_published INTEGER NOT NULL DEFAULT 1, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS movie_requests (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL, user_name TEXT NOT NULL, title TEXT NOT NULL, type TEXT NOT NULL, year INTEGER, interpreter_hint TEXT, notes TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL, reviewed_at TEXT
  );
  CREATE TABLE IF NOT EXISTS movie_request_votes (
    request_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (request_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS admin_activity_logs (
    id TEXT PRIMARY KEY, admin_id TEXT NOT NULL, admin_email TEXT NOT NULL, action TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT, summary TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS narrator_follows (
    user_id TEXT NOT NULL, narrator_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, narrator_id)
  );
  CREATE TABLE IF NOT EXISTS watch_parties (
    code TEXT PRIMARY KEY, title_id TEXT NOT NULL, episode_id TEXT, host_name TEXT NOT NULL, host_user_id TEXT,
    current_seconds REAL NOT NULL DEFAULT 0, is_playing INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS watch_party_messages (
    id TEXT PRIMARY KEY, party_code TEXT NOT NULL, sender_name TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_wp_messages_code ON watch_party_messages(party_code, created_at DESC);
`);

// Non-destructive column extension for multi-provider cloud media (local | s3 | mediafire)
const existingMediaCols = new Set(
  (db.prepare('PRAGMA table_info(media_files)').all() as Array<{ name: string }>).map((c) => c.name)
);
const mediaMigrations: Array<[string, string]> = [
  ['storage_provider', "TEXT NOT NULL DEFAULT 'local'"],
  ['remote_id', 'TEXT'],
  ['stream_url', 'TEXT'],
  ['download_url', 'TEXT'],
  ['upload_status', "TEXT NOT NULL DEFAULT 'ready'"],
];
for (const [col, def] of mediaMigrations) {
  if (!existingMediaCols.has(col)) {
    db.exec(`ALTER TABLE media_files ADD COLUMN ${col} ${def};`);
  }
}

// Non-destructive migration for threaded comment replies
const existingCommentCols = new Set(
  (db.prepare('PRAGMA table_info(comments)').all() as Array<{ name: string }>).map((c) => c.name)
);
if (!existingCommentCols.has('parent_id')) {
  db.exec('ALTER TABLE comments ADD COLUMN parent_id TEXT;');
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getSettings(): SiteSettings {
  const row = db.prepare('SELECT data FROM settings WHERE id = 1').get() as { data: string } | undefined;
  if (!row) {
    db.prepare('INSERT OR IGNORE INTO settings (id, data) VALUES (1, ?)').run(JSON.stringify(DEFAULT_SETTINGS));
    return DEFAULT_SETTINGS;
  }
  const parsed = safeParseJson<Partial<SiteSettings>>(row.data, {});
  return {
    ...DEFAULT_SETTINGS,
    ...parsed,
    topTenTitleIds: Array.isArray(parsed.topTenTitleIds)
      ? parsed.topTenTitleIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 10)
      : [],
    homepageSections:
      Array.isArray(parsed.homepageSections) && parsed.homepageSections.length > 0
        ? parsed.homepageSections
        : DEFAULT_SETTINGS.homepageSections,
  };
}

export function saveSettings(next: Partial<SiteSettings>): SiteSettings {
  const current = getSettings();
  const merged: SiteSettings = {
    ...current,
    ...next,
    adsEnabled: typeof next.adsEnabled === 'boolean' ? next.adsEnabled : current.adsEnabled,
    adsenseClientId:
      typeof next.adsenseClientId === 'string'
        ? next.adsenseClientId.trim()
        : current.adsenseClientId,
    bannerSlotId:
      typeof next.bannerSlotId === 'string'
        ? next.bannerSlotId.trim()
        : current.bannerSlotId || '',
    inlineSlotId:
      typeof next.inlineSlotId === 'string'
        ? next.inlineSlotId.trim()
        : current.inlineSlotId || '',
    adsTxtContent:
      typeof next.adsTxtContent === 'string' ? next.adsTxtContent.trim() : current.adsTxtContent,
    vipMonthlyPrice:
      typeof next.vipMonthlyPrice === 'string'
        ? next.vipMonthlyPrice.trim()
        : current.vipMonthlyPrice || '',
    vipAnnualPrice:
      typeof next.vipAnnualPrice === 'string'
        ? next.vipAnnualPrice.trim()
        : current.vipAnnualPrice || '',
    vipMomoCode:
      typeof next.vipMomoCode === 'string'
        ? next.vipMomoCode.trim()
        : current.vipMomoCode || '',
    vipMomoName:
      typeof next.vipMomoName === 'string'
        ? next.vipMomoName.trim()
        : current.vipMomoName || '',
    whatsappChannelUrl:
      typeof next.whatsappChannelUrl === 'string'
        ? next.whatsappChannelUrl.trim()
        : current.whatsappChannelUrl || '',
    whatsappChannelText:
      typeof next.whatsappChannelText === 'string'
        ? next.whatsappChannelText.trim()
        : current.whatsappChannelText || DEFAULT_SETTINGS.whatsappChannelText,
    youtubeUrl:
      typeof next.youtubeUrl === 'string' ? next.youtubeUrl.trim() : current.youtubeUrl || '',
    tiktokUrl:
      typeof next.tiktokUrl === 'string' ? next.tiktokUrl.trim() : current.tiktokUrl || '',
    contactPhone:
      typeof next.contactPhone === 'string'
        ? next.contactPhone.trim()
        : current.contactPhone || DEFAULT_SETTINGS.contactPhone,
    contactEmail:
      typeof next.contactEmail === 'string'
        ? next.contactEmail.trim()
        : current.contactEmail || DEFAULT_SETTINGS.contactEmail,
    topTenTitleIds: Array.isArray(next.topTenTitleIds)
      ? Array.from(
          new Set(
            next.topTenTitleIds
              .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
              .map((id) => id.trim())
          )
        ).slice(0, 10)
      : current.topTenTitleIds || [],
  };
  db.prepare(
    'INSERT INTO settings (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
  ).run(JSON.stringify(merged));
  return merged;
}

export function getAllTitles(includeUnpublished = false): TitleItem[] {
  const rows = db
    .prepare('SELECT views, data FROM titles ORDER BY sort_order ASC, added_at DESC')
    .all() as Array<{ views: number; data: string }>;
  const list: TitleItem[] = [];
  for (const row of rows) {
    const parsed = safeParseJson<TitleItem | null>(row.data, null);
    if (!parsed) continue;
    parsed.views = typeof row.views === 'number' ? row.views : parsed.views || 0;
    if (!includeUnpublished && !parsed.isPublished) continue;
    list.push(parsed);
  }
  return list;
}

export function getTitleByIdOrSlug(idOrSlug: string, includeUnpublished = false): TitleItem | null {
  const all = getAllTitles(includeUnpublished);
  return all.find((item) => item.id === idOrSlug || item.slug === idOrSlug) || null;
}

export function upsertTitle(item: TitleItem): TitleItem {
  const existing = db.prepare('SELECT sort_order, views FROM titles WHERE id = ?').get(item.id) as
    | { sort_order: number; views: number }
    | undefined;
  const maxOrderRow = db.prepare('SELECT COALESCE(MAX(sort_order), -1) as maxOrder FROM titles').get() as {
    maxOrder: number;
  };
  const sortOrder = existing ? existing.sort_order : maxOrderRow.maxOrder + 1;
  const views = existing ? existing.views : item.views || 0;
  const normalized: TitleItem = { ...item, views };
  db.prepare(
    `INSERT INTO titles (id, type, access_tier, is_published, views, added_at, sort_order, data)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       type = excluded.type,
       access_tier = excluded.access_tier,
       is_published = excluded.is_published,
       added_at = excluded.added_at,
       data = excluded.data`
  ).run(
    normalized.id,
    normalized.type,
    normalized.accessTier,
    normalized.isPublished ? 1 : 0,
    views,
    normalized.addedAt,
    sortOrder,
    JSON.stringify(normalized)
  );
  return normalized;
}

export function deleteTitle(id: string): boolean {
  const res = db.prepare('DELETE FROM titles WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function incrementTitleView(titleId: string): number {
  const row = db.prepare('SELECT views, data FROM titles WHERE id = ?').get(titleId) as
    | { views: number; data: string }
    | undefined;
  if (!row) return 0;
  const nextViews = (row.views || 0) + 1;
  const parsed = safeParseJson<TitleItem | null>(row.data, null);
  if (parsed) {
    parsed.views = nextViews;
    db.prepare('UPDATE titles SET views = ?, data = ? WHERE id = ?').run(nextViews, JSON.stringify(parsed), titleId);
  } else {
    db.prepare('UPDATE titles SET views = ? WHERE id = ?').run(nextViews, titleId);
  }
  db.prepare('INSERT INTO title_views (id, title_id, viewed_at) VALUES (?, ?, ?)').run(
    `vw_${crypto.randomBytes(8).toString('hex')}`,
    titleId,
    Date.now()
  );
  return nextViews;
}

export function attachTitlesEngagement(titles: TitleItem[], userId?: string): TitleItem[] {
  if (titles.length === 0) return titles;

  const likeRows = db
    .prepare('SELECT title_id, COUNT(*) as c FROM title_likes GROUP BY title_id')
    .all() as Array<{ title_id: string; c: number }>;
  const likeMap = new Map(likeRows.map((r) => [r.title_id, Number(r.c)]));

  const ratingRows = db
    .prepare('SELECT title_id, AVG(rating) as avgRating, COUNT(*) as c FROM title_ratings GROUP BY title_id')
    .all() as Array<{ title_id: string; avgRating: number; c: number }>;
  const ratingMap = new Map(
    ratingRows.map((r) => [
      r.title_id,
      { average: Math.round(Number(r.avgRating) * 10) / 10, count: Number(r.c) },
    ])
  );

  const userLikeSet = new Set<string>();
  const userRatingMap = new Map<string, number>();
  if (userId) {
    const ulRows = db
      .prepare('SELECT title_id FROM title_likes WHERE user_id = ?')
      .all(userId) as Array<{ title_id: string }>;
    ulRows.forEach((r) => userLikeSet.add(r.title_id));

    const urRows = db
      .prepare('SELECT title_id, rating FROM title_ratings WHERE user_id = ?')
      .all(userId) as Array<{ title_id: string; rating: number }>;
    urRows.forEach((r) => userRatingMap.set(r.title_id, Number(r.rating)));
  }

  return titles.map((t) => {
    const rStats = ratingMap.get(t.id);
    return {
      ...t,
      likesCount: likeMap.get(t.id) || 0,
      averageRating: rStats ? rStats.average : 0,
      ratingCount: rStats ? rStats.count : 0,
      ...(userId
        ? {
            userLiked: userLikeSet.has(t.id),
            userRating: userRatingMap.get(t.id) ?? null,
          }
        : {}),
    };
  });
}

export function toggleTitleLike(titleId: string, userId: string): { liked: boolean; likesCount: number } {
  const exists = db
    .prepare('SELECT 1 FROM title_likes WHERE title_id = ? AND user_id = ?')
    .get(titleId, userId);
  if (exists) {
    db.prepare('DELETE FROM title_likes WHERE title_id = ? AND user_id = ?').run(titleId, userId);
  } else {
    db.prepare('INSERT INTO title_likes (title_id, user_id, created_at) VALUES (?, ?, ?)').run(
      titleId,
      userId,
      new Date().toISOString()
    );
  }
  const row = db
    .prepare('SELECT COUNT(*) as c FROM title_likes WHERE title_id = ?')
    .get(titleId) as { c: number } | undefined;
  return { liked: !exists, likesCount: Number(row?.c || 0) };
}

export function rateTitle(
  titleId: string,
  userId: string,
  rating: number
): { averageRating: number; ratingCount: number; userRating: number } {
  db.prepare(
    `INSERT INTO title_ratings (title_id, user_id, rating, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(title_id, user_id) DO UPDATE SET rating = excluded.rating, created_at = excluded.created_at`
  ).run(titleId, userId, rating, new Date().toISOString());
  const row = db
    .prepare('SELECT AVG(rating) as avgRating, COUNT(*) as c FROM title_ratings WHERE title_id = ?')
    .get(titleId) as { avgRating: number; c: number } | undefined;
  return {
    averageRating: row ? Math.round(Number(row.avgRating) * 10) / 10 : rating,
    ratingCount: Number(row?.c || 1),
    userRating: rating,
  };
}

export function getNarratorVotesSummary(userId?: string): NarratorVotesSummary {
  const monthKey = new Date().toISOString().slice(0, 7);
  const countRows = db
    .prepare('SELECT narrator_id as narratorId, COUNT(*) as voteCount FROM narrator_votes WHERE month_key = ? GROUP BY narrator_id')
    .all(monthKey) as Array<{ narratorId: string; voteCount: number }>;
  let userVotedNarratorId: string | null = null;
  if (userId) {
    const uRow = db
      .prepare('SELECT narrator_id FROM narrator_votes WHERE month_key = ? AND user_id = ?')
      .get(monthKey, userId) as { narrator_id: string } | undefined;
    userVotedNarratorId = uRow?.narrator_id || null;
  }
  return {
    monthKey,
    counts: countRows.map((r) => ({ narratorId: r.narratorId, voteCount: Number(r.voteCount) })),
    userVotedNarratorId,
  };
}

export function castNarratorVote(narratorId: string, userId: string): NarratorVotesSummary {
  const monthKey = new Date().toISOString().slice(0, 7);
  db.prepare(
    `INSERT INTO narrator_votes (month_key, user_id, narrator_id, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(month_key, user_id) DO UPDATE SET narrator_id = excluded.narrator_id, created_at = excluded.created_at`
  ).run(monthKey, userId, narratorId, new Date().toISOString());
  return getNarratorVotesSummary(userId);
}

export function redactTitleForViewer(title: TitleItem, viewer?: PublicUser | StoredUser | null): TitleItem {
  const isVip = userHasActiveVip(viewer);
  const titleLocked = title.accessTier === 'vip' && !isVip;

  const redactedSeasons = title.seasons?.map((season) => ({
    ...season,
    episodes: season.episodes.map((ep) => {
      const epLocked = (ep.accessTier || title.accessTier) === 'vip' && !isVip;
      if (!epLocked) return ep;
      return {
        ...ep,
        videoSources: [],
        bunnyPlayerUrl: undefined,
        downloadUrl: undefined,
      };
    }),
  }));

  if (!titleLocked) {
    return {
      ...title,
      seasons: redactedSeasons,
    };
  }

  return {
    ...title,
    videoSources: [],
    bunnyPlayerUrl: undefined,
    downloadUrl: undefined,
    seasons: redactedSeasons,
  };
}

export function isMediaRestrictedToVipOrUnpublished(mediaIdOrKey: string): {
  vipRestricted: boolean;
  unpublishedRestricted: boolean;
} {
  const rawKey = mediaIdOrKey.trim();
  const encodedKey = encodeURIComponent(rawKey);
  const encodedPath = rawKey
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');

  const needles = Array.from(
    new Set([
      `/api/media/${rawKey}`,
      `/api/mediafire/stream/${rawKey}`,
      `/api/mediafire/download/${rawKey}`,
      `/api/cloud-media/${rawKey}`,
      `/api/cloud-media/${encodedKey}`,
      `/api/cloud-media/${encodedPath}`,
    ])
  );

  const matchesMediaReference = (val?: string | null): boolean => {
    if (!val) return false;
    const trimmed = val.trim();
    if (!trimmed) return false;

    for (const needle of needles) {
      const idx = trimmed.indexOf(needle);
      if (idx !== -1) {
        const nextChar = trimmed.charAt(idx + needle.length);
        if (!nextChar || nextChar === '?' || nextChar === '#') {
          return true;
        }
      }
    }

    // Match direct S3_PUBLIC_BASE_URL links referencing the same cloud object key
    if (
      trimmed.endsWith(`/${rawKey}`) ||
      trimmed.endsWith(`/${encodedPath}`) ||
      trimmed.endsWith(`/${encodedKey}`)
    ) {
      return true;
    }

    return false;
  };

  let vipRestricted = false;
  let matchedAnyPublished = false;
  let matchedAnyUnpublished = false;

  const titles = getAllTitles(true);
  for (const title of titles) {
    const titleHasSource =
      matchesMediaReference(title.bunnyPlayerUrl) ||
      matchesMediaReference(title.downloadUrl) ||
      (title.videoSources || []).some((src) => matchesMediaReference(src.url));

    if (titleHasSource) {
      if (title.isPublished) {
        matchedAnyPublished = true;
      } else {
        matchedAnyUnpublished = true;
      }
      if (title.accessTier === 'vip') {
        vipRestricted = true;
      }
    }

    for (const season of title.seasons || []) {
      for (const ep of season.episodes || []) {
        const epHasSource =
          matchesMediaReference(ep.bunnyPlayerUrl) ||
          matchesMediaReference(ep.downloadUrl) ||
          (ep.videoSources || []).some((src) => matchesMediaReference(src.url));
        if (epHasSource) {
          if (title.isPublished) {
            matchedAnyPublished = true;
          } else {
            matchedAnyUnpublished = true;
          }
          if ((ep.accessTier || title.accessTier) === 'vip') {
            vipRestricted = true;
          }
        }
      }
    }
  }

  return {
    vipRestricted,
    unpublishedRestricted: matchedAnyUnpublished && !matchedAnyPublished,
  };
}

export function isMediaUrlRestrictedToVip(mediaIdOrKey: string): boolean {
  return isMediaRestrictedToVipOrUnpublished(mediaIdOrKey).vipRestricted;
}

export function getAllNarrators(): Narrator[] {
  const rows = db.prepare('SELECT data FROM narrators ORDER BY sort_order ASC').all() as Array<{ data: string }>;
  return rows
    .map((r) => safeParseJson<Narrator | null>(r.data, null))
    .filter((n): n is Narrator => Boolean(n));
}

export function upsertNarrator(narrator: Narrator): Narrator {
  const existing = db.prepare('SELECT sort_order FROM narrators WHERE id = ?').get(narrator.id) as
    | { sort_order: number }
    | undefined;
  const maxOrderRow = db.prepare('SELECT COALESCE(MAX(sort_order), -1) as maxOrder FROM narrators').get() as {
    maxOrder: number;
  };
  const sortOrder = existing ? existing.sort_order : maxOrderRow.maxOrder + 1;
  db.prepare(
    `INSERT INTO narrators (id, sort_order, data) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET data = excluded.data`
  ).run(narrator.id, sortOrder, JSON.stringify(narrator));
  return narrator;
}

export function deleteNarrator(id: string): boolean {
  const res = db.prepare('DELETE FROM narrators WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function getUserByEmail(email: string): StoredUser | null {
  const normalized = email.trim().toLowerCase();
  const row = db.prepare('SELECT data FROM users WHERE LOWER(email) = ?').get(normalized) as { data: string } | undefined;
  if (!row) return null;
  return safeParseJson<StoredUser | null>(row.data, null);
}

export function getUserById(id: string): StoredUser | null {
  const row = db.prepare('SELECT data FROM users WHERE id = ?').get(id) as { data: string } | undefined;
  if (!row) return null;
  return safeParseJson<StoredUser | null>(row.data, null);
}

export function listAllUsers(): PublicUser[] {
  const rows = db.prepare('SELECT data FROM users ORDER BY created_at DESC').all() as Array<{ data: string }>;
  return rows
    .map((r) => safeParseJson<StoredUser | null>(r.data, null))
    .filter((u): u is StoredUser => Boolean(u))
    .map(toSafeUser);
}

export function saveUser(user: StoredUser): StoredUser {
  db.prepare(
    `INSERT INTO users (id, email, role, status, vip_status, vip_plan, vip_expires_at, created_at, data)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       email = excluded.email,
       role = excluded.role,
       status = excluded.status,
       vip_status = excluded.vip_status,
       vip_plan = excluded.vip_plan,
       vip_expires_at = excluded.vip_expires_at,
       data = excluded.data`
  ).run(
    user.id,
    user.email.trim().toLowerCase(),
    user.role,
    user.status,
    user.vipStatus,
    user.vipPlan || null,
    user.vipExpiresAt || null,
    user.createdAt,
    JSON.stringify(user)
  );
  return user;
}

export function isAdminSetupRequired(): boolean {
  const claimed = db.prepare("SELECT value FROM meta WHERE key = 'admin_claimed'").get() as { value: string } | undefined;
  if (claimed?.value === '1') return false;
  const adminRow = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  return !adminRow;
}

export function claimFirstAdminAtomic(email: string, name: string, password: string): StoredUser {
  db.exec('BEGIN IMMEDIATE');
  try {
    if (!isAdminSetupRequired()) {
      throw new Error('ADMIN_ALREADY_CLAIMED');
    }
    const existing = getUserByEmail(email);
    if (existing) {
      throw new Error('EMAIL_IN_USE');
    }
    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();
    const admin: StoredUser = {
      id: `adm_${crypto.randomBytes(8).toString('hex')}`,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash: hash,
      passwordSalt: salt,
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
      createdAt: now,
    };
    saveUser(admin);
    db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('admin_claimed', '1')").run();
    db.exec('COMMIT');
    return admin;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function createSession(userId: string, rawToken: string): void {
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
  db.prepare(
    'INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(
    `ses_${crypto.randomBytes(8).toString('hex')}`,
    userId,
    hashToken(rawToken),
    expiresAt,
    new Date(now).toISOString()
  );
}

export function getUserBySessionToken(rawToken: string): StoredUser | null {
  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash) as { user_id: string; expires_at: number } | undefined;
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  const user = getUserById(row.user_id);
  if (!user || user.status === 'suspended') return null;
  return user;
}

export function deleteSessionByToken(rawToken: string): void {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(rawToken));
}

export function deleteSessionsForUser(userId: string): void {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

export function saveVipRequest(reqItem: VipRequestItem): VipRequestItem {
  db.prepare(
    `INSERT INTO vip_requests (id, user_id, status, created_at, data)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET status = excluded.status, data = excluded.data`
  ).run(reqItem.id, reqItem.userId, reqItem.status, reqItem.createdAt, JSON.stringify(reqItem));
  return reqItem;
}

export function listVipRequests(): VipRequestItem[] {
  const rows = db.prepare('SELECT data FROM vip_requests ORDER BY created_at DESC').all() as Array<{ data: string }>;
  return rows
    .map((r) => safeParseJson<VipRequestItem | null>(r.data, null))
    .filter((v): v is VipRequestItem => Boolean(v));
}

export function getCommentsForTitle(titleId: string): CommentItem[] {
  return db
    .prepare("SELECT id, title_id as titleId, user_id as userId, user_name as userName, body, parent_id as parentId, status, created_at as createdAt FROM comments WHERE title_id = ? AND status = 'published' ORDER BY created_at DESC LIMIT 200")
    .all(titleId) as unknown as CommentItem[];
}

export function commentBelongsToTitle(commentId: string, titleId: string): boolean {
  const row = db
    .prepare('SELECT 1 FROM comments WHERE id = ? AND title_id = ?')
    .get(commentId, titleId);
  return Boolean(row);
}

export function addComment(
  titleId: string,
  userId: string,
  userName: string,
  body: string,
  parentId?: string | null
): CommentItem {
  const item: CommentItem = {
    id: `cmt_${crypto.randomBytes(8).toString('hex')}`,
    titleId,
    userId,
    userName,
    body,
    parentId: parentId || null,
    status: 'published',
    createdAt: new Date().toISOString(),
  };
  db.prepare(
    'INSERT INTO comments (id, title_id, user_id, user_name, body, parent_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    item.id,
    item.titleId,
    item.userId,
    item.userName,
    item.body,
    item.parentId || null,
    item.status,
    item.createdAt
  );
  return item;
}

export function deleteComment(commentId: string): boolean {
  const res = db.prepare('DELETE FROM comments WHERE id = ? OR parent_id = ?').run(commentId, commentId);
  return res.changes > 0;
}

export function listNotificationsForUser(userId?: string): NotificationItem[] {
  const rows = db
    .prepare('SELECT id, title_id as titleId, episode_id as episodeId, kind, title, message, created_at as createdAt FROM notifications ORDER BY created_at DESC LIMIT 30')
    .all() as unknown as NotificationItem[];
  if (!userId) return rows;
  const readRows = db
    .prepare('SELECT notification_id FROM notification_reads WHERE user_id = ?')
    .all(userId) as Array<{ notification_id: string }>;
  const readSet = new Set(readRows.map((r) => r.notification_id));
  return rows.map((n) => ({ ...n, isRead: readSet.has(n.id) }));
}

export function markNotificationRead(userId: string, notificationId: string): void {
  db.prepare(
    'INSERT OR IGNORE INTO notification_reads (user_id, notification_id, read_at) VALUES (?, ?, ?)'
  ).run(userId, notificationId, new Date().toISOString());
}

export function createNotification(input: Omit<NotificationItem, 'id' | 'createdAt'>): void {
  db.prepare(
    'INSERT INTO notifications (id, title_id, episode_id, kind, title, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    `ntf_${crypto.randomBytes(8).toString('hex')}`,
    input.titleId,
    input.episodeId || null,
    input.kind,
    input.title,
    input.message,
    new Date().toISOString()
  );
}

export function listSpotlightSelections(): SpotlightSelection[] {
  return db
    .prepare(
      'SELECT id, title_id as titleId, cadence, kicker, editorial_note as editorialNote, curator_name as curatorName, sort_order as sortOrder, created_at as createdAt FROM spotlight_selections ORDER BY sort_order ASC, created_at DESC'
    )
    .all() as unknown as SpotlightSelection[];
}

export function listRedCarpetPosts(): RedCarpetPost[] {
  const rows = db
    .prepare(
      'SELECT id, title, category, summary, body, cover_image_url as coverImageUrl, related_title_id as relatedTitleId, author_name as authorName, is_published as isPublished, published_at as publishedAt FROM red_carpet_posts WHERE is_published = 1 ORDER BY published_at DESC'
    )
    .all() as Array<Omit<RedCarpetPost, 'isPublished'> & { isPublished: number }>;
  return rows.map((r) => ({ ...r, isPublished: Boolean(r.isPublished) }));
}

export function listPremieres(userId?: string): PremiereItem[] {
  const rows = db
    .prepare(
      'SELECT id, title, type, narrator_id as narratorId, release_date as releaseDate, poster_url as posterUrl, trailer_url as trailerUrl, synopsis, linked_title_id as linkedTitleId, access_tier as accessTier, created_at as createdAt FROM premieres ORDER BY release_date ASC'
    )
    .all() as unknown as PremiereItem[];
  const counts = db
    .prepare('SELECT premiere_id, COUNT(*) as c FROM premiere_reminders GROUP BY premiere_id')
    .all() as Array<{ premiere_id: string; c: number }>;
  const countMap = new Map(counts.map((c) => [c.premiere_id, Number(c.c)]));
  const userSet = new Set<string>();
  if (userId) {
    const uRows = db
      .prepare('SELECT premiere_id FROM premiere_reminders WHERE user_id = ?')
      .all(userId) as Array<{ premiere_id: string }>;
    uRows.forEach((r) => userSet.add(r.premiere_id));
  }
  return rows.map((p) => ({
    ...p,
    reminderCount: countMap.get(p.id) || 0,
    hasReminder: userSet.has(p.id),
  }));
}

export function togglePremiereReminder(premiereId: string, userId: string): boolean {
  const exists = db
    .prepare('SELECT 1 FROM premiere_reminders WHERE premiere_id = ? AND user_id = ?')
    .get(premiereId, userId);
  if (exists) {
    db.prepare('DELETE FROM premiere_reminders WHERE premiere_id = ? AND user_id = ?').run(premiereId, userId);
    return false;
  }
  db.prepare('INSERT INTO premiere_reminders (premiere_id, user_id, created_at) VALUES (?, ?, ?)').run(
    premiereId,
    userId,
    new Date().toISOString()
  );
  return true;
}

export function listCollections(): CollectionItem[] {
  const rows = db
    .prepare(
      'SELECT id, title, tagline, description, kind, narrator_id as narratorId, cover_url as coverUrl, accent_tone as accentTone, title_ids_json as titleIdsJson, is_published as isPublished, sort_order as sortOrder, created_at as createdAt FROM collections WHERE is_published = 1 ORDER BY sort_order ASC'
    )
    .all() as Array<Omit<CollectionItem, 'titleIds' | 'isPublished'> & { titleIdsJson: string; isPublished: number }>;
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    tagline: r.tagline,
    description: r.description,
    kind: r.kind,
    narratorId: r.narratorId,
    coverUrl: r.coverUrl,
    accentTone: r.accentTone,
    titleIds: safeParseJson<string[]>(r.titleIdsJson, []),
    isPublished: Boolean(r.isPublished),
    sortOrder: r.sortOrder,
    createdAt: r.createdAt,
  }));
}

export function listMovieRequests(userId?: string): MovieRequestItem[] {
  const rows = db
    .prepare(
      'SELECT id, user_id as userId, user_name as userName, title, type, year, interpreter_hint as interpreterHint, notes, status, created_at as createdAt, reviewed_at as reviewedAt FROM movie_requests ORDER BY created_at DESC'
    )
    .all() as unknown as MovieRequestItem[];
  const voteRows = db
    .prepare('SELECT request_id, COUNT(*) as c FROM movie_request_votes GROUP BY request_id')
    .all() as Array<{ request_id: string; c: number }>;
  const voteMap = new Map(voteRows.map((v) => [v.request_id, Number(v.c)]));
  const userVotes = new Set<string>();
  if (userId) {
    const uRows = db
      .prepare('SELECT request_id FROM movie_request_votes WHERE user_id = ?')
      .all(userId) as Array<{ request_id: string }>;
    uRows.forEach((r) => userVotes.add(r.request_id));
  }
  return rows.map((r) => ({
    ...r,
    voteCount: voteMap.get(r.id) || 0,
    hasVoted: userVotes.has(r.id),
  }));
}

export function createMovieRequest(input: {
  userId: string;
  userName: string;
  title: string;
  type: 'movie' | 'series';
  year?: number | null;
  interpreterHint?: string | null;
  notes?: string | null;
}): MovieRequestItem {
  const id = `req_${crypto.randomBytes(8).toString('hex')}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    'INSERT INTO movie_requests (id, user_id, user_name, title, type, year, interpreter_hint, notes, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    input.userId,
    input.userName,
    input.title,
    input.type,
    input.year || null,
    input.interpreterHint || null,
    input.notes || null,
    'pending',
    createdAt
  );
  db.prepare('INSERT OR IGNORE INTO movie_request_votes (request_id, user_id, created_at) VALUES (?, ?, ?)').run(
    id,
    input.userId,
    createdAt
  );
  return {
    id,
    userId: input.userId,
    userName: input.userName,
    title: input.title,
    type: input.type,
    year: input.year || null,
    interpreterHint: input.interpreterHint || null,
    notes: input.notes || null,
    status: 'pending',
    voteCount: 1,
    hasVoted: true,
    createdAt,
  };
}

export function toggleMovieRequestVote(requestId: string, userId: string): boolean {
  const exists = db
    .prepare('SELECT 1 FROM movie_request_votes WHERE request_id = ? AND user_id = ?')
    .get(requestId, userId);
  if (exists) {
    db.prepare('DELETE FROM movie_request_votes WHERE request_id = ? AND user_id = ?').run(requestId, userId);
    return false;
  }
  db.prepare('INSERT INTO movie_request_votes (request_id, user_id, created_at) VALUES (?, ?, ?)').run(
    requestId,
    userId,
    new Date().toISOString()
  );
  return true;
}

export function listAwardCycles(userId?: string): AwardCycle[] {
  const cycles = db
    .prepare(
      'SELECT id, title, season_label as seasonLabel, description, status, closes_at as closesAt FROM award_cycles ORDER BY created_at DESC'
    )
    .all() as Array<Omit<AwardCycle, 'categories'>>;
  const categories = db
    .prepare(
      'SELECT id, cycle_id as cycleId, name, kind, sort_order as sortOrder FROM award_categories ORDER BY sort_order ASC'
    )
    .all() as Array<{ id: string; cycleId: string; name: string; kind: string; sortOrder: number }>;
  const nominees = db
    .prepare(
      'SELECT id, category_id as categoryId, target_id as targetId, name, subtitle, image_url as imageUrl, sort_order as sortOrder FROM award_nominees ORDER BY sort_order ASC'
    )
    .all() as Array<{ id: string; categoryId: string; targetId?: string; name: string; subtitle?: string; imageUrl?: string }>;
  const voteCounts = db
    .prepare('SELECT nominee_id, COUNT(*) as c FROM award_votes GROUP BY nominee_id')
    .all() as Array<{ nominee_id: string; c: number }>;
  const voteMap = new Map(voteCounts.map((v) => [v.nominee_id, Number(v.c)]));
  const userVoteMap = new Map<string, string>();
  if (userId) {
    const uVotes = db
      .prepare('SELECT category_id, nominee_id FROM award_votes WHERE user_id = ?')
      .all(userId) as Array<{ category_id: string; nominee_id: string }>;
    uVotes.forEach((v) => userVoteMap.set(v.category_id, v.nominee_id));
  }

  return cycles.map((cycle) => ({
    ...cycle,
    categories: categories
      .filter((cat) => cat.cycleId === cycle.id)
      .map((cat) => ({
        id: cat.id,
        cycleId: cat.cycleId,
        name: cat.name,
        kind: cat.kind,
        userVotedNomineeId: userVoteMap.get(cat.id) || null,
        nominees: nominees
          .filter((nom) => nom.categoryId === cat.id)
          .map((nom) => ({
            id: nom.id,
            categoryId: nom.categoryId,
            targetId: nom.targetId || null,
            name: nom.name,
            subtitle: nom.subtitle || null,
            imageUrl: nom.imageUrl || null,
            voteCount: voteMap.get(nom.id) || 0,
          })),
      })),
  }));
}

export function castAwardVote(categoryId: string, nomineeId: string, userId: string): void {
  db.prepare(
    `INSERT INTO award_votes (category_id, user_id, nominee_id, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(category_id, user_id) DO UPDATE SET nominee_id = excluded.nominee_id, created_at = excluded.created_at`
  ).run(categoryId, userId, nomineeId, new Date().toISOString());
}

const MEDIA_SELECT = `
  SELECT
    id,
    original_name as originalName,
    mime_type as mimeType,
    size_bytes as sizeBytes,
    file_name as fileName,
    storage_provider as storageProvider,
    remote_id as remoteId,
    stream_url as streamUrl,
    download_url as downloadUrl,
    upload_status as uploadStatus,
    created_at as createdAt
  FROM media_files
`;

export function saveMediaRecord(record: MediaFileRecord): void {
  db.prepare(
    `INSERT INTO media_files
      (id, original_name, mime_type, size_bytes, file_name, storage_provider, remote_id, stream_url, download_url, upload_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       original_name = excluded.original_name,
       mime_type = excluded.mime_type,
       size_bytes = excluded.size_bytes,
       file_name = excluded.file_name,
       storage_provider = excluded.storage_provider,
       remote_id = excluded.remote_id,
       stream_url = excluded.stream_url,
       download_url = excluded.download_url,
       upload_status = excluded.upload_status`
  ).run(
    record.id,
    record.originalName,
    record.mimeType,
    record.sizeBytes,
    record.fileName,
    record.storageProvider || 'local',
    record.remoteId || null,
    record.streamUrl || null,
    record.downloadUrl || null,
    record.uploadStatus || 'ready',
    record.createdAt
  );
}

export function getMediaRecord(id: string): MediaFileRecord | null {
  const row = db.prepare(`${MEDIA_SELECT} WHERE id = ?`).get(id) as MediaFileRecord | undefined;
  return row || null;
}

export function getMediaRecordByRemoteId(remoteId: string): MediaFileRecord | null {
  const row = db
    .prepare(`${MEDIA_SELECT} WHERE remote_id = ?`)
    .get(remoteId) as MediaFileRecord | undefined;
  return row || null;
}

export function updateMediaRecordLinks(
  id: string,
  streamUrl: string | null,
  downloadUrl: string | null
): void {
  db.prepare('UPDATE media_files SET stream_url = ?, download_url = ? WHERE id = ?').run(
    streamUrl,
    downloadUrl,
    id
  );
}

export function deleteMediaRecord(id: string): boolean {
  const res = db.prepare('DELETE FROM media_files WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export function listMediaRecords(): MediaFileRecord[] {
  return db
    .prepare(`${MEDIA_SELECT} ORDER BY created_at DESC`)
    .all() as unknown as MediaFileRecord[];
}

export function logAdminAction(
  adminId: string,
  adminEmail: string,
  action: string,
  targetType: string,
  targetId: string | null,
  summary: string
): void {
  db.prepare(
    'INSERT INTO admin_activity_logs (id, admin_id, admin_email, action, target_type, target_id, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    `log_${crypto.randomBytes(8).toString('hex')}`,
    adminId,
    adminEmail,
    action,
    targetType,
    targetId,
    summary,
    new Date().toISOString()
  );
}

export function exportCatalogBackup(): {
  catalogRevision: number;
  updatedAt: string;
  titles: TitleItem[];
  narrators: Narrator[];
  settings: SiteSettings;
} {
  return {
    catalogRevision: 1,
    updatedAt: new Date().toISOString(),
    titles: getAllTitles(true),
    narrators: getAllNarrators(),
    settings: getSettings(),
  };
}

export function getNarratorFollowerMap(userId?: string | null): {
  counts: Record<string, number>;
  followedIds: Set<string>;
} {
  const rows = db
    .prepare('SELECT narrator_id as narratorId, COUNT(*) as cnt FROM narrator_follows GROUP BY narrator_id')
    .all() as Array<{ narratorId: string; cnt: number }>;
  const counts: Record<string, number> = {};
  for (const r of rows) {
    counts[r.narratorId] = Number(r.cnt) || 0;
  }
  const followedIds = new Set<string>();
  if (userId) {
    const mine = db
      .prepare('SELECT narrator_id as narratorId FROM narrator_follows WHERE user_id = ?')
      .all(userId) as Array<{ narratorId: string }>;
    for (const r of mine) followedIds.add(r.narratorId);
  }
  return { counts, followedIds };
}

export function toggleNarratorFollow(
  narratorId: string,
  userId: string
): { following: boolean; followersCount: number } {
  const existing = db
    .prepare('SELECT 1 FROM narrator_follows WHERE user_id = ? AND narrator_id = ?')
    .get(userId, narratorId);
  let following = false;
  if (existing) {
    db.prepare('DELETE FROM narrator_follows WHERE user_id = ? AND narrator_id = ?').run(userId, narratorId);
    following = false;
  } else {
    db.prepare(
      'INSERT OR IGNORE INTO narrator_follows (user_id, narrator_id, created_at) VALUES (?, ?, ?)'
    ).run(userId, narratorId, new Date().toISOString());
    following = true;
  }
  const cntRow = db
    .prepare('SELECT COUNT(*) as cnt FROM narrator_follows WHERE narrator_id = ?')
    .get(narratorId) as { cnt: number } | undefined;
  return { following, followersCount: Number(cntRow?.cnt) || 0 };
}

export function createWatchParty(input: {
  titleId: string;
  episodeId?: string | null;
  hostName: string;
  hostUserId?: string | null;
  currentSeconds?: number;
  isPlaying?: boolean;
}) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) code += alphabet[bytes[i] % alphabet.length];
  const now = new Date().toISOString();
  const secs = Math.max(0, Number(input.currentSeconds) || 0);
  const playing = input.isPlaying ? 1 : 0;
  db.prepare(
    'INSERT INTO watch_parties (code, title_id, episode_id, host_name, host_user_id, current_seconds, is_playing, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(code, input.titleId, input.episodeId || null, input.hostName.slice(0, 40), input.hostUserId || null, secs, playing, now, now);
  return {
    code,
    titleId: input.titleId,
    episodeId: input.episodeId || null,
    hostName: input.hostName.slice(0, 40),
    hostUserId: input.hostUserId || null,
    currentSeconds: secs,
    isPlaying: Boolean(playing),
    updatedAt: now,
    createdAt: now,
    messages: [],
  };
}

export function getWatchParty(code: string) {
  const normalized = code.trim().toUpperCase().slice(0, 12);
  const row = db
    .prepare(
      'SELECT code, title_id as titleId, episode_id as episodeId, host_name as hostName, host_user_id as hostUserId, current_seconds as currentSeconds, is_playing as isPlaying, updated_at as updatedAt, created_at as createdAt FROM watch_parties WHERE code = ?'
    )
    .get(normalized) as
    | {
        code: string;
        titleId: string;
        episodeId: string | null;
        hostName: string;
        hostUserId: string | null;
        currentSeconds: number;
        isPlaying: number;
        updatedAt: string;
        createdAt: string;
      }
    | undefined;
  if (!row) return null;
  const messages = (
    db
      .prepare(
        'SELECT id, party_code as partyCode, sender_name as senderName, body, created_at as createdAt FROM watch_party_messages WHERE party_code = ? ORDER BY created_at DESC LIMIT 40'
      )
      .all(normalized) as Array<{
      id: string;
      partyCode: string;
      senderName: string;
      body: string;
      createdAt: string;
    }>
  ).reverse();
  return {
    ...row,
    isPlaying: Boolean(row.isPlaying),
    messages,
  };
}

export function updateWatchPartySync(
  code: string,
  currentSeconds: number,
  isPlaying: boolean
): boolean {
  const normalized = code.trim().toUpperCase().slice(0, 12);
  const now = new Date().toISOString();
  const res = db
    .prepare('UPDATE watch_parties SET current_seconds = ?, is_playing = ?, updated_at = ? WHERE code = ?')
    .run(Math.max(0, Number(currentSeconds) || 0), isPlaying ? 1 : 0, now, normalized);
  return Number(res.changes) > 0;
}

export function addWatchPartyMessage(code: string, senderName: string, body: string) {
  const normalized = code.trim().toUpperCase().slice(0, 12);
  const exists = db.prepare('SELECT 1 FROM watch_parties WHERE code = ?').get(normalized);
  if (!exists) return null;
  const id = `wpm_${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  const safeSender = senderName.trim().slice(0, 40) || 'Guest';
  const safeBody = body.trim().slice(0, 280);
  if (!safeBody) return null;
  db.prepare(
    'INSERT INTO watch_party_messages (id, party_code, sender_name, body, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, normalized, safeSender, safeBody, now);
  return { id, partyCode: normalized, senderName: safeSender, body: safeBody, createdAt: now };
}
