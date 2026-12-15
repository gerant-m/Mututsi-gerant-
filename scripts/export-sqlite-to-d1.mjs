import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const sourcePath = path.resolve(process.argv[2] || 'data/kegafilms.sqlite');
const outPath = path.resolve(process.argv[3] || 'migrations/seed-from-sqlite.sql');

if (!fs.existsSync(sourcePath)) {
  console.error(`Source SQLite database not found: ${sourcePath}`);
  process.exit(1);
}

const TABLES_IN_ORDER = [
  'meta',
  'settings',
  'narrators',
  'titles',
  'users',
  'sessions',
  'password_resets',
  'vip_requests',
  'media_files',
  'title_views',
  'comments',
  'notifications',
  'notification_reads',
  'spotlight_selections',
  'award_cycles',
  'award_categories',
  'award_nominees',
  'award_votes',
  'red_carpet_posts',
  'premieres',
  'premiere_reminders',
  'collections',
  'movie_requests',
  'movie_request_votes',
  'admin_activity_logs',
];

function sqlLiteral(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (typeof val === 'bigint') return val.toString();
  if (val instanceof Uint8Array) {
    return `X'${Buffer.from(val).toString('hex')}'`;
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

const db = new DatabaseSync(sourcePath, { readOnly: true });
const existingTables = new Set(
  db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .all()
    .map((r) => r.name)
);

const lines = [
  `-- Lossless D1 data export generated from ${path.basename(sourcePath)} at ${new Date().toISOString()}`,
  `-- Safe for: npx wrangler d1 execute kegafilms-db --remote --file=${path.relative(process.cwd(), outPath)}`,
  '',
];

let totalRows = 0;
for (const table of TABLES_IN_ORDER) {
  if (!existingTables.has(table)) continue;
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (cols.length === 0) continue;
  const rows = db.prepare(`SELECT * FROM ${table}`).all();
  if (rows.length === 0) continue;

  lines.push(`-- Table: ${table} (${rows.length} rows)`);
  const colList = cols.map((c) => `"${c}"`).join(', ');
  for (const row of rows) {
    const vals = cols.map((c) => sqlLiteral(row[c])).join(', ');
    lines.push(`INSERT OR IGNORE INTO "${table}" (${colList}) VALUES (${vals});`);
    totalRows++;
  }
  lines.push('');
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, lines.join('\n'), 'utf8');
console.log(`Exported ${totalRows} rows from ${sourcePath} to ${outPath}`);
