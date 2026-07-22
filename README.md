# CV Management System

Full-stack recruitment platform for customizable positions, reusable attributes, and automatic CV generation.

**Stack:** React + TypeScript + Vite + Bootstrap · Express + TypeScript · PostgreSQL + Prisma · Socket.IO · JWT cookies · Google/GitHub OAuth

---

## What this project includes

### Core
- Roles: Candidate, Recruiter, Administrator
- Email/password auth + optional email verification
- Google + GitHub social login (when credentials are configured)
- Personal profile: Me / Info / Projects / CVs with auto-save (7s) + optimistic locking
- Attribute library (all types + validators + prefix/category/recent)
- Positions: create/edit/duplicate, templates, access rules, project tag filters
- Automatic CV generation, publish gate, empty fields highlighted in red
- Recruiter likes, discussions (Socket.IO + polling fallback)
- Home: latest/popular tables, tag cloud, public stats
- Header full-text search (PostgreSQL `to_tsvector` + ILIKE)
- Table + toolbar UX (no row action buttons; no gallery tiles)
- English + Bangla UI · light/dark themes

### Optional extras
- PDF export with QR code linking back to the CV
- Email confirmation flow (SMTP or Resend)
- Achievement badges + downloadable SVG panel
- Attribute field tuning (length, regex, numeric ranges)
- Excel export of published CVs for a position
- Cloudinary drag-and-drop image URLs (no server file storage)

---

## What you must do on your machine

### 1. Install prerequisites

1. **Node.js 20+** — https://nodejs.org  
2. **pnpm** — `npm install -g pnpm`  
3. **Docker Desktop** (recommended for local Postgres) — https://www.docker.com/products/docker-desktop/  
   - Or install PostgreSQL 16 locally and create a database named `cv_management`

### 2. Clone / open the project

The runnable monorepo is inside:

```txt
cv-management-system-full/
```

(If you downloaded a zip, open that inner folder — it contains `apps/client` and `apps/server`.)

### 3. Start PostgreSQL

```bash
docker compose up -d
```

This starts Postgres on `localhost:5432` with:

- user: `postgres`
- password: `password`
- database: `cv_management`

### 4. Configure environment files

```bash
# from repo root
copy .env.example apps\server\.env
copy apps\client\.env.example apps\client\.env
```

On macOS/Linux use `cp` instead of `copy`.

Edit `apps/server/.env` at minimum:

| Variable | What to set |
|----------|-------------|
| `DATABASE_URL` | Keep default if using Docker Compose |
| `JWT_SECRET` | Long random string |
| `CLIENT_URL` | `http://localhost:5173` |
| `SKIP_EMAIL_VERIFICATION` | `true` for easy local demo; set `false` to require email verify |

**Optional but recommended for a full demo:**

| Feature | Variables you must fill |
|---------|-------------------------|
| Google login | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, callback `http://localhost:5000/api/auth/google/callback` |
| GitHub login | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, callback `http://localhost:5000/api/auth/github/callback` |
| Images | `CLOUDINARY_CLOUD_NAME` + unsigned `CLOUDINARY_UPLOAD_PRESET`, and the same values in `apps/client/.env` as `VITE_CLOUDINARY_*` |
| Email verify | SMTP (`SMTP_HOST`…) **or** `RESEND_API_KEY`, and set `SKIP_EMAIL_VERIFICATION=false` |

Create OAuth apps:
- Google Cloud Console → OAuth client (Web) → authorized redirect URI = Google callback above  
- GitHub → Settings → Developer settings → OAuth Apps → callback = GitHub callback above  

Cloudinary: create an **unsigned** upload preset in the Cloudinary dashboard.

### 5. Install, migrate, seed, run

```bash
pnpm install
pnpm db:generate
pnpm db:deploy
pnpm db:seed
pnpm dev
```

- Frontend: http://localhost:5173  
- API: http://localhost:5000  

### Demo accounts (password: `password123`)

| Email | Roles |
|-------|--------|
| `admin@example.com` | Admin + Recruiter + Candidate |
| `recruiter@example.com` | Recruiter |
| `candidate@example.com` | Candidate |

---

## Free deployment (Neon + Render + Vercel)

### A. Database — Neon (free)

1. Create a project at https://neon.tech  
2. Copy the connection string (`postgresql://...`)  
3. Use it as `DATABASE_URL` on the API host  

### B. API — Render (free web service)

1. Push this repo to GitHub  
2. Create a **Web Service** on https://render.com pointing at the repo  
3. Settings:
   - **Root directory:** `cv-management-system-full` (or repo root if that *is* the monorepo)
   - **Build command:** `pnpm install && pnpm db:generate && pnpm --filter server build && pnpm db:deploy && pnpm db:seed`
   - **Start command:** `pnpm --filter server start`
4. Environment variables (Render dashboard):

```txt
DATABASE_URL=<neon connection string>
CLIENT_URL=https://YOUR-VERCEL-APP.vercel.app
JWT_SECRET=<long random>
COOKIE_SECURE=true
SERVER_PORT=10000
SKIP_EMAIL_VERIFICATION=true
GOOGLE_... / GITHUB_... / CLOUDINARY_... / SMTP or RESEND as needed
```

5. After first deploy, update Google/GitHub callback URLs to:

```txt
https://YOUR-RENDER-SERVICE.onrender.com/api/auth/google/callback
https://YOUR-RENDER-SERVICE.onrender.com/api/auth/github/callback
```

### C. Frontend — Vercel (free)

1. Import the same GitHub repo in https://vercel.com  
2. Root directory: `apps/client` (or `cv-management-system-full/apps/client`)  
3. Framework: Vite  
4. Environment variables:

```txt
VITE_API_URL=https://YOUR-RENDER-SERVICE.onrender.com/api
VITE_SOCKET_URL=https://YOUR-RENDER-SERVICE.onrender.com
VITE_CLOUDINARY_CLOUD_NAME=...
VITE_CLOUDINARY_UPLOAD_PRESET=...
```

5. Redeploy after setting env vars  

### Production cookie notes

With `COOKIE_SECURE=true` the API sets `SameSite=None; Secure` so the Vercel frontend can send cookies cross-site. Both sites must use HTTPS.

---

## Grading checklist coverage

| Requirement | Status |
|-------------|--------|
| Table views for positions/CVs (no tiles) | Yes |
| Toolbar actions (no per-row Edit/Delete) | Yes |
| Attribute library + reusable values | Yes |
| Customizable positions + access rules | Yes |
| Auto CV generation + publish | Yes |
| Optimistic locking + profile auto-save | Yes |
| Full-text search in header | Yes |
| Discussions near-realtime | Yes (Socket.IO) |
| Likes (recruiter, one per CV) | Yes |
| i18n EN + Bangla | Yes |
| Light/dark themes | Yes |
| ORM (Prisma) + relational Postgres | Yes |
| Images as URLs only (Cloudinary) | Yes |
| PDF + QR, email verify, badges, validators, Excel export | Yes |

---

## Useful scripts

```bash
pnpm dev          # client + server
pnpm db:studio    # Prisma Studio
pnpm db:seed      # re-seed demo data
pnpm build        # production build
```

---

## Project layout

```txt
apps/client   React SPA
apps/server   Express API + Prisma
docker-compose.yml
```

If something fails locally, the usual fixes are: Docker not running, wrong `DATABASE_URL`, or forgetting `pnpm db:deploy` / `pnpm db:seed` after changing the schema.
