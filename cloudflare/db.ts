import {
  hashPassword,
  hashToken,
  randomHex,
  SESSION_TTL_MS,
  toSafeUser,
  userHasActiveVip,
} from './auth.ts';
import type { D1Database } from './types.ts';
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
  supportEnabled: true,
  supportTitle: 'Welcome to KEGAFILMS — Your support keeps us going!',
  supportMomoNumber: '',
  supportMomoName: '',
  supportAirtelNumber: '',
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

const SCHEMA_STATEMENTS = [
  'CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS titles (id TEXT PRIMARY KEY, type TEXT NOT NULL, access_tier TEXT NOT NULL, is_published INTEGER NOT NULL, views INTEGER NOT NULL, added_at TEXT NOT NULL, sort_order INTEGER NOT NULL, data TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS narrators (id TEXT PRIMARY KEY, sort_order INTEGER NOT NULL, data TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, role TEXT NOT NULL, status TEXT NOT NULL, vip_status TEXT NOT NULL, vip_plan TEXT, vip_expires_at TEXT, created_at TEXT NOT NULL, data TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS vip_requests (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, data TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT UNIQUE NOT NULL, expires_at INTEGER NOT NULL, created_at TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS password_resets (email TEXT PRIMARY KEY, code_hash TEXT NOT NULL, code_salt TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, expires_at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL)',
  "CREATE TABLE IF NOT EXISTS media_files (id TEXT PRIMARY KEY, original_name TEXT NOT NULL, mime_type TEXT NOT NULL, size_bytes INTEGER NOT NULL, file_name TEXT NOT NULL, created_at TEXT NOT NULL, storage_provider TEXT NOT NULL DEFAULT 'local', remote_id TEXT, stream_url TEXT, download_url TEXT, upload_status TEXT NOT NULL DEFAULT 'ready')",
  'CREATE TABLE IF NOT EXISTS title_views (id TEXT PRIMARY KEY, title_id TEXT NOT NULL, viewed_at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS title_likes (title_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (title_id, user_id))',
  'CREATE TABLE IF NOT EXISTS title_ratings (title_id TEXT NOT NULL, user_id TEXT NOT NULL, rating INTEGER NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (title_id, user_id))',
  'CREATE TABLE IF NOT EXISTS narrator_votes (month_key TEXT NOT NULL, user_id TEXT NOT NULL, narrator_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (month_key, user_id))',
  'CREATE TABLE IF NOT EXISTS comments (id TEXT PRIMARY KEY, title_id TEXT NOT NULL, user_id TEXT NOT NULL, user_name TEXT NOT NULL, body TEXT NOT NULL, parent_id TEXT, status TEXT NOT NULL, created_at TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY, title_id TEXT NOT NULL, episode_id TEXT, kind TEXT NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL, created_at TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS notification_reads (user_id TEXT NOT NULL, notification_id TEXT NOT NULL, read_at TEXT NOT NULL, PRIMARY KEY (user_id, notification_id))',
  'CREATE TABLE IF NOT EXISTS spotlight_selections (id TEXT PRIMARY KEY, title_id TEXT NOT NULL, cadence TEXT NOT NULL, kicker TEXT NOT NULL, editorial_note TEXT NOT NULL, curator_name TEXT, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)',
  "CREATE TABLE IF NOT EXISTS award_cycles (id TEXT PRIMARY KEY, title TEXT NOT NULL, season_label TEXT NOT NULL, description TEXT, status TEXT NOT NULL DEFAULT 'open', closes_at TEXT, created_at TEXT NOT NULL)",
  'CREATE TABLE IF NOT EXISTS award_categories (id TEXT PRIMARY KEY, cycle_id TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS award_nominees (id TEXT PRIMARY KEY, category_id TEXT NOT NULL, target_id TEXT, name TEXT NOT NULL, subtitle TEXT, image_url TEXT, sort_order INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS award_votes (category_id TEXT NOT NULL, user_id TEXT NOT NULL, nominee_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (category_id, user_id))',
  'CREATE TABLE IF NOT EXISTS red_carpet_posts (id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, summary TEXT NOT NULL, body TEXT NOT NULL, cover_image_url TEXT, related_title_id TEXT, author_name TEXT, is_published INTEGER NOT NULL DEFAULT 1, published_at TEXT NOT NULL)',
  "CREATE TABLE IF NOT EXISTS premieres (id TEXT PRIMARY KEY, title TEXT NOT NULL, type TEXT NOT NULL, narrator_id TEXT, release_date TEXT NOT NULL, poster_url TEXT, trailer_url TEXT, synopsis TEXT NOT NULL, linked_title_id TEXT, access_tier TEXT NOT NULL DEFAULT 'public', created_at TEXT NOT NULL)",
  'CREATE TABLE IF NOT EXISTS premiere_reminders (premiere_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (premiere_id, user_id))',
  'CREATE TABLE IF NOT EXISTS collections (id TEXT PRIMARY KEY, title TEXT NOT NULL, tagline TEXT NOT NULL, description TEXT NOT NULL, kind TEXT NOT NULL, narrator_id TEXT, cover_url TEXT, accent_tone TEXT, title_ids_json TEXT NOT NULL, is_published INTEGER NOT NULL DEFAULT 1, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)',
  "CREATE TABLE IF NOT EXISTS movie_requests (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, user_name TEXT NOT NULL, title TEXT NOT NULL, type TEXT NOT NULL, year INTEGER, interpreter_hint TEXT, notes TEXT, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL, reviewed_at TEXT)",
  'CREATE TABLE IF NOT EXISTS movie_request_votes (request_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (request_id, user_id))',
  'CREATE TABLE IF NOT EXISTS admin_activity_logs (id TEXT PRIMARY KEY, admin_id TEXT NOT NULL, admin_email TEXT NOT NULL, action TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT, summary TEXT NOT NULL, created_at TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS narrator_follows (user_id TEXT NOT NULL, narrator_id TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (user_id, narrator_id))',
  'CREATE TABLE IF NOT EXISTS watch_parties (code TEXT PRIMARY KEY, title_id TEXT NOT NULL, episode_id TEXT, host_name TEXT NOT NULL, host_user_id TEXT, current_seconds REAL NOT NULL DEFAULT 0, is_playing INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL, created_at TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS watch_party_messages (id TEXT PRIMARY KEY, party_code TEXT NOT NULL, sender_name TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS idx_titles_pub_order ON titles(is_published, sort_order, added_at DESC)',
  'CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at)',
  'CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)',
  'CREATE INDEX IF NOT EXISTS idx_comments_title_status ON comments(title_id, status, created_at DESC)',
  'CREATE INDEX IF NOT EXISTS idx_media_remote_id ON media_files(remote_id)',
  'CREATE INDEX IF NOT EXISTS idx_title_views_title ON title_views(title_id, viewed_at)',
  'CREATE INDEX IF NOT EXISTS idx_wp_messages_code ON watch_party_messages(party_code, created_at DESC)',
];

const initializedDbs = new WeakSet<D1Database>();

export async function ensureD1Schema(db: D1Database): Promise<void> {
  if (initializedDbs.has(db)) return;
  await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
  try {
    const commentCols = await db
      .prepare('PRAGMA table_info(comments)')
      .all<{ name: string }>();
    if (!commentCols.results.some((c) => c.name === 'parent_id')) {
      await db.prepare('ALTER TABLE comments ADD COLUMN parent_id TEXT').run();
    }
  } catch {
    // ignore if column already exists or PRAGMA unsupported
  }
  initializedDbs.add(db);
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function getSettings(db: D1Database): Promise<SiteSettings> {
  const row = await db.prepare('SELECT data FROM settings WHERE id = 1').first<{ data: string }>();
  if (!row) {
    await db
      .prepare('INSERT OR IGNORE INTO settings (id, data) VALUES (1, ?)')
      .bind(JSON.stringify(DEFAULT_SETTINGS))
      .run();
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

export async function saveSettings(db: D1Database, next: Partial<SiteSettings>): Promise<SiteSettings> {
  const current = await getSettings(db);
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
    supportEnabled:
      typeof next.supportEnabled === 'boolean'
        ? next.supportEnabled
        : current.supportEnabled !== false,
    supportTitle:
      typeof next.supportTitle === 'string'
        ? next.supportTitle.trim()
        : current.supportTitle || DEFAULT_SETTINGS.supportTitle,
    supportMomoNumber:
      typeof next.supportMomoNumber === 'string'
        ? next.supportMomoNumber.trim()
        : current.supportMomoNumber || '',
    supportMomoName:
      typeof next.supportMomoName === 'string'
        ? next.supportMomoName.trim()
        : current.supportMomoName || '',
    supportAirtelNumber:
      typeof next.supportAirtelNumber === 'string'
        ? next.supportAirtelNumber.trim()
        : current.supportAirtelNumber || '',
    topTenTitleIds: Array.isArray(next.topTenTitleIds)
      ? Array.from(
          new Set(
            next.topTenTitleIds
              .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
              .map((id) => id.trim())
          )
        ).slice(0, 10)
      : current.topTenTitleIds || [],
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
  };
  await db
    .prepare(
      'INSERT INTO settings (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
    )
    .bind(JSON.stringify(merged))
    .run();
  return merged;
}

export async function getAllTitles(db: D1Database, includeUnpublished = false): Promise<TitleItem[]> {
  const res = await db
    .prepare('SELECT views, data FROM titles ORDER BY sort_order ASC, added_at DESC')
    .all<{ views: number; data: string }>();
  const list: TitleItem[] = [];
  for (const row of res.results) {
    const parsed = safeParseJson<TitleItem | null>(row.data, null);
    if (!parsed) continue;
    parsed.views = typeof row.views === 'number' ? row.views : parsed.views || 0;
    if (!includeUnpublished && !parsed.isPublished) continue;
    list.push(parsed);
  }
  return list;
}

export async function getTitleByIdOrSlug(
  db: D1Database,
  idOrSlug: string,
  includeUnpublished = false
): Promise<TitleItem | null> {
  const all = await getAllTitles(db, includeUnpublished);
  return all.find((item) => item.id === idOrSlug || item.slug === idOrSlug) || null;
}

export async function upsertTitle(db: D1Database, item: TitleItem): Promise<TitleItem> {
  const existing = await db
    .prepare('SELECT sort_order, views FROM titles WHERE id = ?')
    .bind(item.id)
    .first<{ sort_order: number; views: number }>();
  const maxOrderRow = await db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) as maxOrder FROM titles')
    .first<{ maxOrder: number }>();
  const sortOrder = existing ? existing.sort_order : (maxOrderRow?.maxOrder ?? -1) + 1;
  const views = existing ? existing.views : item.views || 0;
  const normalized: TitleItem = { ...item, views };
  await db
    .prepare(
      `INSERT INTO titles (id, type, access_tier, is_published, views, added_at, sort_order, data)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         type = excluded.type,
         access_tier = excluded.access_tier,
         is_published = excluded.is_published,
         added_at = excluded.added_at,
         data = excluded.data`
    )
    .bind(
      normalized.id,
      normalized.type,
      normalized.accessTier,
      normalized.isPublished ? 1 : 0,
      views,
      normalized.addedAt,
      sortOrder,
      JSON.stringify(normalized)
    )
    .run();
  return normalized;
}

export async function deleteTitle(db: D1Database, id: string): Promise<boolean> {
  const res = await db.prepare('DELETE FROM titles WHERE id = ?').bind(id).run();
  return Number(res.meta?.changes || 0) > 0;
}

export async function incrementTitleView(db: D1Database, titleId: string): Promise<number> {
  const row = await db
    .prepare('SELECT views, data FROM titles WHERE id = ?')
    .bind(titleId)
    .first<{ views: number; data: string }>();
  if (!row) return 0;
  const nextViews = (row.views || 0) + 1;
  const parsed = safeParseJson<TitleItem | null>(row.data, null);
  const viewId = `vw_${randomHex(8)}`;
  const nowMs = Date.now();
  if (parsed) {
    parsed.views = nextViews;
    await db.batch([
      db
        .prepare('UPDATE titles SET views = ?, data = ? WHERE id = ?')
        .bind(nextViews, JSON.stringify(parsed), titleId),
      db
        .prepare('INSERT INTO title_views (id, title_id, viewed_at) VALUES (?, ?, ?)')
        .bind(viewId, titleId, nowMs),
    ]);
  } else {
    await db.batch([
      db.prepare('UPDATE titles SET views = ? WHERE id = ?').bind(nextViews, titleId),
      db
        .prepare('INSERT INTO title_views (id, title_id, viewed_at) VALUES (?, ?, ?)')
        .bind(viewId, titleId, nowMs),
    ]);
  }
  return nextViews;
}

export async function attachTitlesEngagement(
  db: D1Database,
  titles: TitleItem[],
  userId?: string
): Promise<TitleItem[]> {
  if (titles.length === 0) return titles;

  const [likeRows, ratingRows] = await Promise.all([
    db
      .prepare('SELECT title_id, COUNT(*) as c FROM title_likes GROUP BY title_id')
      .all<{ title_id: string; c: number }>(),
    db
      .prepare('SELECT title_id, AVG(rating) as avgRating, COUNT(*) as c FROM title_ratings GROUP BY title_id')
      .all<{ title_id: string; avgRating: number; c: number }>(),
  ]);

  const likeMap = new Map(likeRows.results.map((r) => [r.title_id, Number(r.c)]));
  const ratingMap = new Map(
    ratingRows.results.map((r) => [
      r.title_id,
      { average: Math.round(Number(r.avgRating) * 10) / 10, count: Number(r.c) },
    ])
  );

  const userLikeSet = new Set<string>();
  const userRatingMap = new Map<string, number>();
  if (userId) {
    const [ulRows, urRows] = await Promise.all([
      db
        .prepare('SELECT title_id FROM title_likes WHERE user_id = ?')
        .bind(userId)
        .all<{ title_id: string }>(),
      db
        .prepare('SELECT title_id, rating FROM title_ratings WHERE user_id = ?')
        .bind(userId)
        .all<{ title_id: string; rating: number }>(),
    ]);
    ulRows.results.forEach((r) => userLikeSet.add(r.title_id));
    urRows.results.forEach((r) => userRatingMap.set(r.title_id, Number(r.rating)));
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

export async function toggleTitleLike(
  db: D1Database,
  titleId: string,
  userId: string
): Promise<{ liked: boolean; likesCount: number }> {
  const exists = await db
    .prepare('SELECT 1 FROM title_likes WHERE title_id = ? AND user_id = ?')
    .bind(titleId, userId)
    .first();
  if (exists) {
    await db
      .prepare('DELETE FROM title_likes WHERE title_id = ? AND user_id = ?')
      .bind(titleId, userId)
      .run();
  } else {
    await db
      .prepare('INSERT INTO title_likes (title_id, user_id, created_at) VALUES (?, ?, ?)')
      .bind(titleId, userId, new Date().toISOString())
      .run();
  }
  const row = await db
    .prepare('SELECT COUNT(*) as c FROM title_likes WHERE title_id = ?')
    .bind(titleId)
    .first<{ c: number }>();
  return { liked: !exists, likesCount: Number(row?.c || 0) };
}

export async function rateTitle(
  db: D1Database,
  titleId: string,
  userId: string,
  rating: number
): Promise<{ averageRating: number; ratingCount: number; userRating: number }> {
  await db
    .prepare(
      `INSERT INTO title_ratings (title_id, user_id, rating, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(title_id, user_id) DO UPDATE SET rating = excluded.rating, created_at = excluded.created_at`
    )
    .bind(titleId, userId, rating, new Date().toISOString())
    .run();
  const row = await db
    .prepare('SELECT AVG(rating) as avgRating, COUNT(*) as c FROM title_ratings WHERE title_id = ?')
    .bind(titleId)
    .first<{ avgRating: number; c: number }>();
  return {
    averageRating: row ? Math.round(Number(row.avgRating) * 10) / 10 : rating,
    ratingCount: Number(row?.c || 1),
    userRating: rating,
  };
}

export async function getNarratorVotesSummary(
  db: D1Database,
  userId?: string
): Promise<NarratorVotesSummary> {
  const monthKey = new Date().toISOString().slice(0, 7);
  const countRows = await db
    .prepare(
      'SELECT narrator_id as narratorId, COUNT(*) as voteCount FROM narrator_votes WHERE month_key = ? GROUP BY narrator_id'
    )
    .bind(monthKey)
    .all<{ narratorId: string; voteCount: number }>();

  let userVotedNarratorId: string | null = null;
  if (userId) {
    const uRow = await db
      .prepare('SELECT narrator_id FROM narrator_votes WHERE month_key = ? AND user_id = ?')
      .bind(monthKey, userId)
      .first<{ narrator_id: string }>();
    userVotedNarratorId = uRow?.narrator_id || null;
  }
  return {
    monthKey,
    counts: countRows.results.map((r) => ({
      narratorId: r.narratorId,
      voteCount: Number(r.voteCount),
    })),
    userVotedNarratorId,
  };
}

export async function castNarratorVote(
  db: D1Database,
  narratorId: string,
  userId: string
): Promise<NarratorVotesSummary> {
  const monthKey = new Date().toISOString().slice(0, 7);
  await db
    .prepare(
      `INSERT INTO narrator_votes (month_key, user_id, narrator_id, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(month_key, user_id) DO UPDATE SET narrator_id = excluded.narrator_id, created_at = excluded.created_at`
    )
    .bind(monthKey, userId, narratorId, new Date().toISOString())
    .run();
  return getNarratorVotesSummary(db, userId);
}

export function redactTitleForViewer(
  title: TitleItem,
  viewer?: PublicUser | StoredUser | null
): TitleItem {
  const isVip = userHasActiveVip(viewer);
  const titleLocked = title.accessTier === 'vip' && !isVip;

  const redactedSeasons = title.seasons?.map((season) => ({
    ...season,
    episodes: (season.episodes || []).map((ep) => {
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

export async function isMediaRestrictedToVipOrUnpublished(
  db: D1Database,
  mediaIdOrKey: string
): Promise<{
  vipRestricted: boolean;
  unpublishedRestricted: boolean;
}> {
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

  const titles = await getAllTitles(db, true);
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

export async function getAllNarrators(db: D1Database): Promise<Narrator[]> {
  const res = await db
    .prepare('SELECT data FROM narrators ORDER BY sort_order ASC')
    .all<{ data: string }>();
  return res.results
    .map((r) => safeParseJson<Narrator | null>(r.data, null))
    .filter((n): n is Narrator => Boolean(n));
}

export async function upsertNarrator(db: D1Database, narrator: Narrator): Promise<Narrator> {
  const existing = await db
    .prepare('SELECT sort_order FROM narrators WHERE id = ?')
    .bind(narrator.id)
    .first<{ sort_order: number }>();
  const maxOrderRow = await db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) as maxOrder FROM narrators')
    .first<{ maxOrder: number }>();
  const sortOrder = existing ? existing.sort_order : (maxOrderRow?.maxOrder ?? -1) + 1;
  await db
    .prepare(
      `INSERT INTO narrators (id, sort_order, data) VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET data = excluded.data`
    )
    .bind(narrator.id, sortOrder, JSON.stringify(narrator))
    .run();
  return narrator;
}

export async function deleteNarrator(db: D1Database, id: string): Promise<boolean> {
  const res = await db.prepare('DELETE FROM narrators WHERE id = ?').bind(id).run();
  return Number(res.meta?.changes || 0) > 0;
}

export async function getUserByEmail(db: D1Database, email: string): Promise<StoredUser | null> {
  const normalized = email.trim().toLowerCase();
  const row = await db
    .prepare('SELECT data FROM users WHERE LOWER(email) = ?')
    .bind(normalized)
    .first<{ data: string }>();
  if (!row) return null;
  return safeParseJson<StoredUser | null>(row.data, null);
}

export async function getUserById(db: D1Database, id: string): Promise<StoredUser | null> {
  const row = await db
    .prepare('SELECT data FROM users WHERE id = ?')
    .bind(id)
    .first<{ data: string }>();
  if (!row) return null;
  return safeParseJson<StoredUser | null>(row.data, null);
}

export async function listAllUsers(db: D1Database): Promise<PublicUser[]> {
  const res = await db
    .prepare('SELECT data FROM users ORDER BY created_at DESC')
    .all<{ data: string }>();
  return res.results
    .map((r) => safeParseJson<StoredUser | null>(r.data, null))
    .filter((u): u is StoredUser => Boolean(u))
    .map(toSafeUser);
}

export async function saveUser(db: D1Database, user: StoredUser): Promise<StoredUser> {
  await db
    .prepare(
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
    )
    .bind(
      user.id,
      user.email.trim().toLowerCase(),
      user.role,
      user.status,
      user.vipStatus,
      user.vipPlan || null,
      user.vipExpiresAt || null,
      user.createdAt,
      JSON.stringify(user)
    )
    .run();
  return user;
}

export async function isAdminSetupRequired(db: D1Database): Promise<boolean> {
  const claimed = await db
    .prepare("SELECT value FROM meta WHERE key = 'admin_claimed'")
    .first<{ value: string }>();
  if (claimed?.value === '1') return false;
  const adminRow = await db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").first();
  return !adminRow;
}

export async function claimFirstAdminAtomic(
  db: D1Database,
  email: string,
  name: string,
  password: string
): Promise<StoredUser> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!(await isAdminSetupRequired(db))) {
    throw new Error('ADMIN_ALREADY_CLAIMED');
  }
  if (await getUserByEmail(db, normalizedEmail)) {
    throw new Error('EMAIL_IN_USE');
  }

  const { hash, salt } = hashPassword(password);
  const now = new Date().toISOString();
  const admin: StoredUser = {
    id: `adm_${randomHex(8)}`,
    name: name.trim(),
    email: normalizedEmail,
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

  // Atomic conditional insert in D1 batch prevents race conditions creating two initial admins
  const results = await db.batch([
    db
      .prepare(
        `INSERT INTO users (id, email, role, status, vip_status, vip_plan, vip_expires_at, created_at, data)
         SELECT ?, ?, 'admin', 'active', 'active', 'annual', NULL, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin')
           AND NOT EXISTS (SELECT 1 FROM meta WHERE key = 'admin_claimed' AND value = '1')`
      )
      .bind(admin.id, normalizedEmail, now, JSON.stringify(admin)),
    db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('admin_claimed', '1')"),
  ]);

  if (Number(results[0]?.meta?.changes || 0) === 0) {
    throw new Error('ADMIN_ALREADY_CLAIMED');
  }
  return admin;
}

export async function createSession(
  db: D1Database,
  userId: string,
  rawToken: string
): Promise<void> {
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    db
      .prepare(
        'INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
      )
      .bind(
        `ses_${randomHex(8)}`,
        userId,
        hashToken(rawToken),
        expiresAt,
        new Date(now).toISOString()
      ),
  ]);
}

export async function getUserBySessionToken(
  db: D1Database,
  rawToken: string
): Promise<StoredUser | null> {
  const tokenHash = hashToken(rawToken);
  const row = await db
    .prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?')
    .bind(tokenHash)
    .first<{ user_id: string; expires_at: number }>();
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
    return null;
  }
  const user = await getUserById(db, row.user_id);
  if (!user || user.status === 'suspended') return null;
  return user;
}

export async function deleteSessionByToken(db: D1Database, rawToken: string): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(hashToken(rawToken)).run();
}

export async function deleteSessionsForUser(db: D1Database, userId: string): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run();
}

export async function saveVipRequest(
  db: D1Database,
  reqItem: VipRequestItem
): Promise<VipRequestItem> {
  await db
    .prepare(
      `INSERT INTO vip_requests (id, user_id, status, created_at, data)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET status = excluded.status, data = excluded.data`
    )
    .bind(reqItem.id, reqItem.userId, reqItem.status, reqItem.createdAt, JSON.stringify(reqItem))
    .run();
  return reqItem;
}

export async function listVipRequests(db: D1Database): Promise<VipRequestItem[]> {
  const res = await db
    .prepare('SELECT data FROM vip_requests ORDER BY created_at DESC')
    .all<{ data: string }>();
  return res.results
    .map((r) => safeParseJson<VipRequestItem | null>(r.data, null))
    .filter((v): v is VipRequestItem => Boolean(v));
}

export async function getCommentsForTitle(
  db: D1Database,
  titleId: string
): Promise<CommentItem[]> {
  const res = await db
    .prepare(
      "SELECT id, title_id as titleId, user_id as userId, user_name as userName, body, parent_id as parentId, status, created_at as createdAt FROM comments WHERE title_id = ? AND status = 'published' ORDER BY created_at DESC LIMIT 200"
    )
    .bind(titleId)
    .all<CommentItem>();
  return res.results;
}

export async function commentBelongsToTitle(
  db: D1Database,
  commentId: string,
  titleId: string
): Promise<boolean> {
  const row = await db
    .prepare('SELECT 1 FROM comments WHERE id = ? AND title_id = ?')
    .bind(commentId, titleId)
    .first();
  return Boolean(row);
}

export async function addComment(
  db: D1Database,
  titleId: string,
  userId: string,
  userName: string,
  body: string,
  parentId?: string | null
): Promise<CommentItem> {
  const item: CommentItem = {
    id: `cmt_${randomHex(8)}`,
    titleId,
    userId,
    userName,
    body,
    parentId: parentId || null,
    status: 'published',
    createdAt: new Date().toISOString(),
  };
  await db
    .prepare(
      'INSERT INTO comments (id, title_id, user_id, user_name, body, parent_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(
      item.id,
      item.titleId,
      item.userId,
      item.userName,
      item.body,
      item.parentId || null,
      item.status,
      item.createdAt
    )
    .run();
  return item;
}

export async function deleteComment(db: D1Database, commentId: string): Promise<boolean> {
  const res = await db
    .prepare('DELETE FROM comments WHERE id = ? OR parent_id = ?')
    .bind(commentId, commentId)
    .run();
  return Number(res.meta?.changes || 0) > 0;
}

export async function listNotificationsForUser(
  db: D1Database,
  userId?: string
): Promise<NotificationItem[]> {
  const res = await db
    .prepare(
      'SELECT id, title_id as titleId, episode_id as episodeId, kind, title, message, created_at as createdAt FROM notifications ORDER BY created_at DESC LIMIT 30'
    )
    .all<NotificationItem>();
  if (!userId) return res.results;
  const readRows = await db
    .prepare('SELECT notification_id FROM notification_reads WHERE user_id = ?')
    .bind(userId)
    .all<{ notification_id: string }>();
  const readSet = new Set(readRows.results.map((r) => r.notification_id));
  return res.results.map((n) => ({ ...n, isRead: readSet.has(n.id) }));
}

export async function markNotificationRead(
  db: D1Database,
  userId: string,
  notificationId: string
): Promise<void> {
  await db
    .prepare(
      'INSERT OR IGNORE INTO notification_reads (user_id, notification_id, read_at) VALUES (?, ?, ?)'
    )
    .bind(userId, notificationId, new Date().toISOString())
    .run();
}

export async function createNotification(
  db: D1Database,
  input: Omit<NotificationItem, 'id' | 'createdAt'>
): Promise<void> {
  await db
    .prepare(
      'INSERT INTO notifications (id, title_id, episode_id, kind, title, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(
      `ntf_${randomHex(8)}`,
      input.titleId,
      input.episodeId || null,
      input.kind,
      input.title,
      input.message,
      new Date().toISOString()
    )
    .run();
}

export async function listSpotlightSelections(db: D1Database): Promise<SpotlightSelection[]> {
  const res = await db
    .prepare(
      'SELECT id, title_id as titleId, cadence, kicker, editorial_note as editorialNote, curator_name as curatorName, sort_order as sortOrder, created_at as createdAt FROM spotlight_selections ORDER BY sort_order ASC, created_at DESC'
    )
    .all<SpotlightSelection>();
  return res.results;
}

export async function listRedCarpetPosts(db: D1Database): Promise<RedCarpetPost[]> {
  const res = await db
    .prepare(
      'SELECT id, title, category, summary, body, cover_image_url as coverImageUrl, related_title_id as relatedTitleId, author_name as authorName, is_published as isPublished, published_at as publishedAt FROM red_carpet_posts WHERE is_published = 1 ORDER BY published_at DESC'
    )
    .all<Omit<RedCarpetPost, 'isPublished'> & { isPublished: number }>();
  return res.results.map((r) => ({ ...r, isPublished: Boolean(r.isPublished) }));
}

export async function listPremieres(db: D1Database, userId?: string): Promise<PremiereItem[]> {
  const rows = await db
    .prepare(
      'SELECT id, title, type, narrator_id as narratorId, release_date as releaseDate, poster_url as posterUrl, trailer_url as trailerUrl, synopsis, linked_title_id as linkedTitleId, access_tier as accessTier, created_at as createdAt FROM premieres ORDER BY release_date ASC'
    )
    .all<PremiereItem>();
  const counts = await db
    .prepare('SELECT premiere_id, COUNT(*) as c FROM premiere_reminders GROUP BY premiere_id')
    .all<{ premiere_id: string; c: number }>();
  const countMap = new Map(counts.results.map((c) => [c.premiere_id, Number(c.c)]));
  const userSet = new Set<string>();
  if (userId) {
    const uRows = await db
      .prepare('SELECT premiere_id FROM premiere_reminders WHERE user_id = ?')
      .bind(userId)
      .all<{ premiere_id: string }>();
    uRows.results.forEach((r) => userSet.add(r.premiere_id));
  }
  return rows.results.map((p) => ({
    ...p,
    reminderCount: countMap.get(p.id) || 0,
    hasReminder: userSet.has(p.id),
  }));
}

export async function togglePremiereReminder(
  db: D1Database,
  premiereId: string,
  userId: string
): Promise<boolean> {
  const exists = await db
    .prepare('SELECT 1 FROM premiere_reminders WHERE premiere_id = ? AND user_id = ?')
    .bind(premiereId, userId)
    .first();
  if (exists) {
    await db
      .prepare('DELETE FROM premiere_reminders WHERE premiere_id = ? AND user_id = ?')
      .bind(premiereId, userId)
      .run();
    return false;
  }
  await db
    .prepare('INSERT INTO premiere_reminders (premiere_id, user_id, created_at) VALUES (?, ?, ?)')
    .bind(premiereId, userId, new Date().toISOString())
    .run();
  return true;
}

export async function listCollections(db: D1Database): Promise<CollectionItem[]> {
  const res = await db
    .prepare(
      'SELECT id, title, tagline, description, kind, narrator_id as narratorId, cover_url as coverUrl, accent_tone as accentTone, title_ids_json as titleIdsJson, is_published as isPublished, sort_order as sortOrder, created_at as createdAt FROM collections WHERE is_published = 1 ORDER BY sort_order ASC'
    )
    .all<
      Omit<CollectionItem, 'titleIds' | 'isPublished'> & {
        titleIdsJson: string;
        isPublished: number;
      }
    >();
  return res.results.map((r) => ({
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

export async function listMovieRequests(
  db: D1Database,
  userId?: string
): Promise<MovieRequestItem[]> {
  const rows = await db
    .prepare(
      'SELECT id, user_id as userId, user_name as userName, title, type, year, interpreter_hint as interpreterHint, notes, status, created_at as createdAt, reviewed_at as reviewedAt FROM movie_requests ORDER BY created_at DESC'
    )
    .all<MovieRequestItem>();
  const voteRows = await db
    .prepare('SELECT request_id, COUNT(*) as c FROM movie_request_votes GROUP BY request_id')
    .all<{ request_id: string; c: number }>();
  const voteMap = new Map(voteRows.results.map((v) => [v.request_id, Number(v.c)]));
  const userVotes = new Set<string>();
  if (userId) {
    const uRows = await db
      .prepare('SELECT request_id FROM movie_request_votes WHERE user_id = ?')
      .bind(userId)
      .all<{ request_id: string }>();
    uRows.results.forEach((r) => userVotes.add(r.request_id));
  }
  return rows.results.map((r) => ({
    ...r,
    voteCount: voteMap.get(r.id) || 0,
    hasVoted: userVotes.has(r.id),
  }));
}

export async function createMovieRequest(
  db: D1Database,
  input: {
    userId: string;
    userName: string;
    title: string;
    type: 'movie' | 'series';
    year?: number | null;
    interpreterHint?: string | null;
    notes?: string | null;
  }
): Promise<MovieRequestItem> {
  const id = `req_${randomHex(8)}`;
  const createdAt = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        'INSERT INTO movie_requests (id, user_id, user_name, title, type, year, interpreter_hint, notes, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .bind(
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
      ),
    db
      .prepare(
        'INSERT OR IGNORE INTO movie_request_votes (request_id, user_id, created_at) VALUES (?, ?, ?)'
      )
      .bind(id, input.userId, createdAt),
  ]);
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

export async function toggleMovieRequestVote(
  db: D1Database,
  requestId: string,
  userId: string
): Promise<boolean> {
  const exists = await db
    .prepare('SELECT 1 FROM movie_request_votes WHERE request_id = ? AND user_id = ?')
    .bind(requestId, userId)
    .first();
  if (exists) {
    await db
      .prepare('DELETE FROM movie_request_votes WHERE request_id = ? AND user_id = ?')
      .bind(requestId, userId)
      .run();
    return false;
  }
  await db
    .prepare('INSERT INTO movie_request_votes (request_id, user_id, created_at) VALUES (?, ?, ?)')
    .bind(requestId, userId, new Date().toISOString())
    .run();
  return true;
}

export async function listAwardCycles(db: D1Database, userId?: string): Promise<AwardCycle[]> {
  const [cycles, categories, nominees, voteCounts] = await Promise.all([
    db
      .prepare(
        'SELECT id, title, season_label as seasonLabel, description, status, closes_at as closesAt FROM award_cycles ORDER BY created_at DESC'
      )
      .all<Omit<AwardCycle, 'categories'>>(),
    db
      .prepare(
        'SELECT id, cycle_id as cycleId, name, kind, sort_order as sortOrder FROM award_categories ORDER BY sort_order ASC'
      )
      .all<{ id: string; cycleId: string; name: string; kind: string; sortOrder: number }>(),
    db
      .prepare(
        'SELECT id, category_id as categoryId, target_id as targetId, name, subtitle, image_url as imageUrl, sort_order as sortOrder FROM award_nominees ORDER BY sort_order ASC'
      )
      .all<{
        id: string;
        categoryId: string;
        targetId?: string;
        name: string;
        subtitle?: string;
        imageUrl?: string;
      }>(),
    db
      .prepare('SELECT nominee_id, COUNT(*) as c FROM award_votes GROUP BY nominee_id')
      .all<{ nominee_id: string; c: number }>(),
  ]);

  const voteMap = new Map(voteCounts.results.map((v) => [v.nominee_id, Number(v.c)]));
  const userVoteMap = new Map<string, string>();
  if (userId) {
    const uVotes = await db
      .prepare('SELECT category_id, nominee_id FROM award_votes WHERE user_id = ?')
      .bind(userId)
      .all<{ category_id: string; nominee_id: string }>();
    uVotes.results.forEach((v) => userVoteMap.set(v.category_id, v.nominee_id));
  }

  return cycles.results.map((cycle) => ({
    ...cycle,
    categories: categories.results
      .filter((cat) => cat.cycleId === cycle.id)
      .map((cat) => ({
        id: cat.id,
        cycleId: cat.cycleId,
        name: cat.name,
        kind: cat.kind,
        userVotedNomineeId: userVoteMap.get(cat.id) || null,
        nominees: nominees.results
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

export async function castAwardVote(
  db: D1Database,
  categoryId: string,
  nomineeId: string,
  userId: string
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO award_votes (category_id, user_id, nominee_id, created_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(category_id, user_id) DO UPDATE SET nominee_id = excluded.nominee_id, created_at = excluded.created_at`
    )
    .bind(categoryId, userId, nomineeId, new Date().toISOString())
    .run();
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

export async function saveMediaRecord(db: D1Database, record: MediaFileRecord): Promise<void> {
  await db
    .prepare(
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
    )
    .bind(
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
    )
    .run();
}

export async function getMediaRecord(db: D1Database, id: string): Promise<MediaFileRecord | null> {
  const row = await db.prepare(`${MEDIA_SELECT} WHERE id = ?`).bind(id).first<MediaFileRecord>();
  return row || null;
}

export async function getMediaRecordByRemoteId(
  db: D1Database,
  remoteId: string
): Promise<MediaFileRecord | null> {
  const row = await db
    .prepare(`${MEDIA_SELECT} WHERE remote_id = ?`)
    .bind(remoteId)
    .first<MediaFileRecord>();
  return row || null;
}

export async function updateMediaRecordLinks(
  db: D1Database,
  id: string,
  streamUrl: string | null,
  downloadUrl: string | null
): Promise<void> {
  await db
    .prepare('UPDATE media_files SET stream_url = ?, download_url = ? WHERE id = ?')
    .bind(streamUrl, downloadUrl, id)
    .run();
}

export async function deleteMediaRecord(db: D1Database, id: string): Promise<boolean> {
  const res = await db.prepare('DELETE FROM media_files WHERE id = ?').bind(id).run();
  return Number(res.meta?.changes || 0) > 0;
}

export async function listMediaRecords(db: D1Database): Promise<MediaFileRecord[]> {
  const res = await db
    .prepare(`${MEDIA_SELECT} ORDER BY created_at DESC`)
    .all<MediaFileRecord>();
  return res.results;
}

export async function logAdminAction(
  db: D1Database,
  adminId: string,
  adminEmail: string,
  action: string,
  targetType: string,
  targetId: string | null,
  summary: string
): Promise<void> {
  await db
    .prepare(
      'INSERT INTO admin_activity_logs (id, admin_id, admin_email, action, target_type, target_id, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(
      `log_${randomHex(8)}`,
      adminId,
      adminEmail,
      action,
      targetType,
      targetId,
      summary,
      new Date().toISOString()
    )
    .run();
}

export async function exportCatalogBackup(db: D1Database): Promise<{
  catalogRevision: number;
  updatedAt: string;
  titles: TitleItem[];
  narrators: Narrator[];
  settings: SiteSettings;
}> {
  const [titles, narrators, settings] = await Promise.all([
    getAllTitles(db, true),
    getAllNarrators(db),
    getSettings(db),
  ]);
  return {
    catalogRevision: 1,
    updatedAt: new Date().toISOString(),
    titles,
    narrators,
    settings,
  };
}

export async function getNarratorFollowerMap(
  db: D1Database,
  userId?: string | null
): Promise<{ counts: Record<string, number>; followedIds: Set<string> }> {
  const { results: rows } = await db
    .prepare('SELECT narrator_id as narratorId, COUNT(*) as cnt FROM narrator_follows GROUP BY narrator_id')
    .all<{ narratorId: string; cnt: number }>();
  const counts: Record<string, number> = {};
  for (const r of rows || []) counts[r.narratorId] = Number(r.cnt) || 0;

  const followedIds = new Set<string>();
  if (userId) {
    const { results: mine } = await db
      .prepare('SELECT narrator_id as narratorId FROM narrator_follows WHERE user_id = ?')
      .bind(userId)
      .all<{ narratorId: string }>();
    for (const r of mine || []) followedIds.add(r.narratorId);
  }
  return { counts, followedIds };
}

export async function toggleNarratorFollow(
  db: D1Database,
  narratorId: string,
  userId: string
): Promise<{ following: boolean; followersCount: number }> {
  const existing = await db
    .prepare('SELECT 1 as ok FROM narrator_follows WHERE user_id = ? AND narrator_id = ?')
    .bind(userId, narratorId)
    .first<{ ok: number }>();
  let following = false;
  if (existing) {
    await db
      .prepare('DELETE FROM narrator_follows WHERE user_id = ? AND narrator_id = ?')
      .bind(userId, narratorId)
      .run();
    following = false;
  } else {
    await db
      .prepare('INSERT OR IGNORE INTO narrator_follows (user_id, narrator_id, created_at) VALUES (?, ?, ?)')
      .bind(userId, narratorId, new Date().toISOString())
      .run();
    following = true;
  }
  const cntRow = await db
    .prepare('SELECT COUNT(*) as cnt FROM narrator_follows WHERE narrator_id = ?')
    .bind(narratorId)
    .first<{ cnt: number }>();
  return { following, followersCount: Number(cntRow?.cnt) || 0 };
}

export async function createWatchParty(
  db: D1Database,
  input: {
    titleId: string;
    episodeId?: string | null;
    hostName: string;
    hostUserId?: string | null;
    currentSeconds?: number;
    isPlaying?: boolean;
  }
) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = new Uint8Array(6);
  crypto.getRandomValues(rand);
  let code = '';
  for (let i = 0; i < 6; i++) code += alphabet[rand[i] % alphabet.length];
  const now = new Date().toISOString();
  const secs = Math.max(0, Number(input.currentSeconds) || 0);
  const playing = input.isPlaying ? 1 : 0;
  await db
    .prepare(
      'INSERT INTO watch_parties (code, title_id, episode_id, host_name, host_user_id, current_seconds, is_playing, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(
      code,
      input.titleId,
      input.episodeId || null,
      input.hostName.slice(0, 40),
      input.hostUserId || null,
      secs,
      playing,
      now,
      now
    )
    .run();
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

export async function getWatchParty(db: D1Database, code: string) {
  const normalized = code.trim().toUpperCase().slice(0, 12);
  const row = await db
    .prepare(
      'SELECT code, title_id as titleId, episode_id as episodeId, host_name as hostName, host_user_id as hostUserId, current_seconds as currentSeconds, is_playing as isPlaying, updated_at as updatedAt, created_at as createdAt FROM watch_parties WHERE code = ?'
    )
    .bind(normalized)
    .first<{
      code: string;
      titleId: string;
      episodeId: string | null;
      hostName: string;
      hostUserId: string | null;
      currentSeconds: number;
      isPlaying: number;
      updatedAt: string;
      createdAt: string;
    }>();
  if (!row) return null;
  const { results: msgs } = await db
    .prepare(
      'SELECT id, party_code as partyCode, sender_name as senderName, body, created_at as createdAt FROM watch_party_messages WHERE party_code = ? ORDER BY created_at DESC LIMIT 40'
    )
    .bind(normalized)
    .all<{
      id: string;
      partyCode: string;
      senderName: string;
      body: string;
      createdAt: string;
    }>();
  return {
    ...row,
    isPlaying: Boolean(row.isPlaying),
    messages: (msgs || []).reverse(),
  };
}

export async function updateWatchPartySync(
  db: D1Database,
  code: string,
  currentSeconds: number,
  isPlaying: boolean
): Promise<boolean> {
  const normalized = code.trim().toUpperCase().slice(0, 12);
  const now = new Date().toISOString();
  const res = await db
    .prepare('UPDATE watch_parties SET current_seconds = ?, is_playing = ?, updated_at = ? WHERE code = ?')
    .bind(Math.max(0, Number(currentSeconds) || 0), isPlaying ? 1 : 0, now, normalized)
    .run();
  return Boolean(res.meta?.changes && res.meta.changes > 0);
}

export async function addWatchPartyMessage(
  db: D1Database,
  code: string,
  senderName: string,
  body: string
) {
  const normalized = code.trim().toUpperCase().slice(0, 12);
  const exists = await db
    .prepare('SELECT 1 as ok FROM watch_parties WHERE code = ?')
    .bind(normalized)
    .first<{ ok: number }>();
  if (!exists) return null;
  const id = `wpm_${randomHex(6)}`;
  const now = new Date().toISOString();
  const safeSender = senderName.trim().slice(0, 40) || 'Guest';
  const safeBody = body.trim().slice(0, 280);
  if (!safeBody) return null;
  await db
    .prepare(
      'INSERT INTO watch_party_messages (id, party_code, sender_name, body, created_at) VALUES (?, ?, ?, ?, ?)'
    )
    .bind(id, normalized, safeSender, safeBody, now)
    .run();
  return { id, partyCode: normalized, senderName: safeSender, body: safeBody, createdAt: now };
}
