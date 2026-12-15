# Deploy Estate Manager

## Stack

- **Frontend:** React (Vite) — static host (Render Static / Vercel / Netlify)
- **Backend:** NestJS + Prisma — Docker web service
- **Database:** PostgreSQL

## Option A — Render (recommended)

Free tier note: the API uses a **Node** runtime (not Docker). Docker on Render requires a paid plan.

1. Push this repo to GitHub.
2. Open [Render Blueprints](https://dashboard.render.com/blueprints) → **New Blueprint Instance** → select this repo (`render.yaml`).
3. If a previous sync failed on Docker, delete that Blueprint and create a new one (or Manual Sync after this fix).
4. After the API is live, copy its URL (e.g. `https://estate-manager-api.onrender.com`).
5. In **estate-manager-web** env: set `VITE_API_URL` to the **exact** API URL shown on the Render service page (e.g. `https://raut-estate-api.onrender.com`).
6. In the API service env: set `CORS_ORIGIN` and `PUBLIC_APP_URL` to the frontend URL.
7. Verify API health: open `https://<your-api-host>/health` — it should return `"service":"estate-manager-api"`. If you only see a generic health JSON without that field, you are hitting the wrong host. `/health/db` also checks the database connection.
8. Optional AI marketing: set `OPENAI_API_KEY` on the API.
9. Redeploy API first, then web (clear build cache on web after changing `VITE_API_URL`).

### Database (Neon)

Render's free Postgres expires after 30 days, so the database lives on [Neon](https://neon.tech)'s free plan, which never expires.

1. Create a Neon project in **AWS US West 2 (Oregon)** — the same region as the Render API.
2. Copy the connection string with **connection pooling turned off** (direct connection).
3. In the API service env on Render, set `DATABASE_URL` to that string and redeploy. Migrations run on start and create all tables.

### Keep the API awake

Free Render web services sleep after 15 minutes without traffic. A [cron-job.org](https://cron-job.org) job calls `https://<your-api-host>/health` every 10 minutes. `/health` doesn't touch the database, so Neon can still scale to zero between real requests.

## Option B — Docker Compose (VPS)

```bash
cd infra
docker compose up -d --build
```

- App: http://localhost:8080  
- API: http://localhost:3000  

Change `JWT_SECRET`, passwords, and `VITE_API_URL` / `CORS_ORIGIN` for a real domain.

## Local development

```bash
# DB
cd infra && docker compose up -d postgres

# API
cd backend/estate-manager-api
cp .env.example .env   # edit DATABASE_URL / JWT_SECRET
yarn install
npx prisma migrate deploy
yarn start:dev

# Frontend
cd frontend
cp .env.example .env
npm install
npm run dev
```
