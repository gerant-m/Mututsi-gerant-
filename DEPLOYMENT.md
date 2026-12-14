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

## 3. Cloudflare Compatibility (DNS, SSL, Caching, and Optional R2)
Use Cloudflare in front of your persistent Node.js origin:
1. **DNS & SSL:** Point `kegafilms.net` (proxied orange cloud) to your Node.js host IP/hostname and set SSL/TLS mode to **Full (strict)**.
2. **Cache Rules (Critical):** Create a Cloudflare Cache Rule to **Bypass cache** for:
   - `/api/*` (protects VIP checks, auth sessions, Admin Studio, and signed redirects)
   - `/ads.txt` (ensures live AdSense updates take effect immediately)
3. **Upload Limits:** Cloudflare Free/Pro proxy enforces a 100 MB request body cap on proxied uploads. For uploads >100 MB, either upload via your origin admin domain (DNS-only / Cloudflare Tunnel / direct origin) or enable **Cloudflare R2** (`S3_ENDPOINT`, `S3_REGION=auto`, `S3_BUCKET_NAME`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`) for direct presigned browser-to-R2 uploads.

---

## 4. GitHub Repository Hygiene
- `.gitignore` excludes `dist/`, `dev-dist/`, `node_modules/`, and `.env*` (keeping `.env.example`).
- Before pushing to a public or external GitHub repository, add `data/` to `.gitignore` (or keep `data/` out of commits) so `data/kegafilms.sqlite`, `data/backups/`, and uploaded binaries are never committed to GitHub.
