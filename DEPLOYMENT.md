# KEGAFILMS.NET — Production Hosting & Operations Guide

## Architecture Overview
KEGAFILMS.NET runs as a unified Node.js 22+ Express application (`server.ts`) serving:
- Built React + Vite SPA assets from `dist/`
- Persistent SQLite database (`node:sqlite`) at `${DATA_DIR}/kegafilms.sqlite`
- MediaFire Core API v1.5 proxy (`/api/mediafire/*`)
- Optional Cloudflare R2 / S3-compatible object storage (`/api/cloud-media/*`)
- Local disk media fallback (`/api/media/*`) with HTTP Range streaming

Because the backend uses a persistent Node.js server (`app.listen`) and `node:sqlite`, deploy it on **persistent Node.js hosting** with a mounted disk volume—not Cloudflare Workers/Pages serverless functions.

---

## 1. Persistent Node.js Hosting (Recommended: VPS, Render, Railway, Fly.io, or Docker)

### Required Runtime
- **Node.js:** `>= 22.18` (tested on `v22.23.5` with native TypeScript execution via `node server.ts`)
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start` (runs `node server.ts`)
- **Health Check:** `GET /api/health` (returns HTTP `200` with `{"ok":true,"service":"KEGAFILMS.NET","db":"ok"}`)
- **Persistent Disk Mount:** Mount a persistent volume and set `DATA_DIR=/app/data` (or your host's volume path) so `kegafilms.sqlite` and local uploads survive redeploys.

### Docker Deployment
A production `Dockerfile` is included in the repository root:
```bash
docker build -t kegafilms-app .
docker run -d \
  -p 3000:3000 \
  -v kegafilms_data:/app/data \
  --env-file .env \
  --name kegafilms \
  kegafilms-app
```

---

## 2. MediaFire API Credentials (Server-Side Only)
Never expose MediaFire credentials in client code or `VITE_*` variables. Set these in your hosting provider's secret/environment dashboard:

| Variable | Required | Purpose |
|---|---|---|
| `MEDIAFIRE_EMAIL` | Yes | MediaFire account login email |
| `MEDIAFIRE_PASSWORD` | Yes | MediaFire account password |
| `MEDIAFIRE_APP_ID` | Yes | MediaFire Developer App ID |
| `MEDIAFIRE_API_KEY` | Recommended | MediaFire App API Key (used in SHA-1 auth signature) |
| `MEDIAFIRE_FOLDER_KEY` | Optional | Target MediaFire folder key for uploads (`myfiles` by default) |

After configuring these variables and restarting the server, open **Admin Studio → Media & Cloud** and click **Refresh** in the MediaFire panel to verify the connection.

> **Important MediaFire Notes:**
> - Direct browser-to-server relay uploads via `/api/admin/mediafire/upload` support files up to **250 MB** (`MP4`, `WebM`, `MOV`, `JPG`, `PNG`, `WebP`). For movies larger than 250 MB, upload directly to MediaFire/R2 and paste the file link or QuickKey in Admin Studio.
> - MediaFire free-tier accounts or restricted share links may omit `direct_download` URLs; KEGAFILMS automatically detects HTML interstitials and shows the **Download** button instead of faking playback.

---

## 3. Cloudflare Compatibility (Workers, DNS, SSL, Caching, and Optional R2)
KEGAFILMS includes `wrangler.toml` and `cloudflare/worker.ts` for Cloudflare Workers Static Assets deployments:
- **Worker Entry Point:** `cloudflare/worker.ts` (`run_worker_first = ["/api/*", "/ads.txt"]`) ensures `/api/*` requests are never hijacked by SPA `index.html` fallback.
- **Required Backend Connection (Choose One):**
  1. **Cloudflare Worker Proxy (Recommended):** Set `BACKEND_ORIGIN` in Cloudflare Worker **Variables and Secrets** (e.g. `https://api.kegafilms.net`) pointing to your persistent Node.js `server.ts` instance. All `/api/*` and `/ads.txt` requests stay same-origin.
  2. **Direct Cross-Origin API:** Set `VITE_API_BASE_URL` during the Cloudflare build (e.g. `https://api.kegafilms.net`) and set `CORS_ORIGIN=https://kegafilms.net,https://<your-worker>.workers.dev` on the Node.js server.
- **DNS & SSL (Origin Proxy Mode):** Point `kegafilms.net` (proxied orange cloud) to your Node.js host and set SSL/TLS mode to **Full (strict)**.
- **Cache Rules (Critical):** Create a Cloudflare Cache Rule to **Bypass cache** for `/api/*` (protects VIP checks, auth sessions, Admin Studio, and signed redirects) and `/ads.txt`.
- **Upload Limits:** Cloudflare Free/Pro proxy enforces a 100 MB request body cap on proxied uploads. For uploads >100 MB, either upload via your origin admin domain or enable **Cloudflare R2** (`S3_ENDPOINT`, `S3_REGION=auto`, `S3_BUCKET_NAME`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`).

---

## 4. GitHub Repository Hygiene
- `.gitignore` excludes `dist/`, `dev-dist/`, `node_modules/`, and `.env*` (keeping `.env.example`).
- Before pushing to a public or external GitHub repository, add `data/` to `.gitignore` (or keep `data/` out of commits) so `data/kegafilms.sqlite`, `data/backups/`, and uploaded binaries are never committed to GitHub.
