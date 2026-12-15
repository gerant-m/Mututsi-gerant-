-- KEGAFILMS.NET Cloudflare D1 Initial Schema (25 tables + indexes)

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS titles (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  access_tier TEXT NOT NULL,
  is_published INTEGER NOT NULL,
  views INTEGER NOT NULL,
  added_at TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS narrators (
  id TEXT PRIMARY KEY,
  sort_order INTEGER NOT NULL,
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL,
  status TEXT NOT NULL,
  vip_status TEXT NOT NULL,
  vip_plan TEXT,
  vip_expires_at TEXT,
  created_at TEXT NOT NULL,
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vip_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token_hash TEXT UNIQUE NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  code_salt TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media_files (
  id TEXT PRIMARY KEY,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  file_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  storage_provider TEXT NOT NULL DEFAULT 'local',
  remote_id TEXT,
  stream_url TEXT,
  download_url TEXT,
  upload_status TEXT NOT NULL DEFAULT 'ready'
);

CREATE TABLE IF NOT EXISTS title_views (
  id TEXT PRIMARY KEY,
  title_id TEXT NOT NULL,
  viewed_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  title_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  title_id TEXT NOT NULL,
  episode_id TEXT,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notification_reads (
  user_id TEXT NOT NULL,
  notification_id TEXT NOT NULL,
  read_at TEXT NOT NULL,
  PRIMARY KEY (user_id, notification_id)
);

CREATE TABLE IF NOT EXISTS spotlight_selections (
  id TEXT PRIMARY KEY,
  title_id TEXT NOT NULL,
  cadence TEXT NOT NULL,
  kicker TEXT NOT NULL,
  editorial_note TEXT NOT NULL,
  curator_name TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS award_cycles (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  season_label TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  closes_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS award_categories (
  id TEXT PRIMARY KEY,
  cycle_id TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS award_nominees (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL,
  target_id TEXT,
  name TEXT NOT NULL,
  subtitle TEXT,
  image_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS award_votes (
  category_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  nominee_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (category_id, user_id)
);

CREATE TABLE IF NOT EXISTS red_carpet_posts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  summary TEXT NOT NULL,
  body TEXT NOT NULL,
  cover_image_url TEXT,
  related_title_id TEXT,
  author_name TEXT,
  is_published INTEGER NOT NULL DEFAULT 1,
  published_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS premieres (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  narrator_id TEXT,
  release_date TEXT NOT NULL,
  poster_url TEXT,
  trailer_url TEXT,
  synopsis TEXT NOT NULL,
  linked_title_id TEXT,
  access_tier TEXT NOT NULL DEFAULT 'public',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS premiere_reminders (
  premiere_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (premiere_id, user_id)
);

CREATE TABLE IF NOT EXISTS collections (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  tagline TEXT NOT NULL,
  description TEXT NOT NULL,
  kind TEXT NOT NULL,
  narrator_id TEXT,
  cover_url TEXT,
  accent_tone TEXT,
  title_ids_json TEXT NOT NULL,
  is_published INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS movie_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_name TEXT NOT NULL,
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  year INTEGER,
  interpreter_hint TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);

CREATE TABLE IF NOT EXISTS movie_request_votes (
  request_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (request_id, user_id)
);

CREATE TABLE IF NOT EXISTS admin_activity_logs (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  admin_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_titles_pub_order ON titles(is_published, sort_order, added_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_comments_title_status ON comments(title_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_remote_id ON media_files(remote_id);
CREATE INDEX IF NOT EXISTS idx_title_views_title ON title_views(title_id, viewed_at);
