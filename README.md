# AnalytiQ — Business Analytics & Telemetry Dashboard

**AnalytiQ** is a full-stack, production-ready Business Analytics & Telemetry application engineered for single-service deployment on **Render** (`render.com`).

## Architecture

- **Single-Service Full-Stack (Render Web Service):**
  - **Backend (`server/`):** Node.js + Express + TypeScript serving `/api/*`, `/metrics` (Prometheus text exposition), and compiled frontend assets (`client/dist`) on `process.env.PORT`.
  - **Frontend (`client/`):** React + Vite + TypeScript + Tailwind CSS + Recharts + Lucide icons + jsPDF executive report exports.
  - **Database:** PostgreSQL (`pg`) using `process.env.DATABASE_URL` with SSL (`{ rejectUnauthorized: false }`) in production, and automatic local persistent fallback (`server/.local-data/analytiq.json`) when `DATABASE_URL` is unset during local development.
  - **Infrastructure as Code (`render.yaml`):** Blueprint defining the `analytiq` Web Service (`/api/health` health check) and managed `analytiq-db` PostgreSQL database.

## Local Development

```bash
npm install
npm run dev
```

- Frontend (Vite): `http://localhost:5173`
- Backend API & `/metrics`: `http://localhost:3001`

## Production Build & Start

```bash
npm install && npm run build
npm start
```

On first boot, AnalytiQ automatically seeds **90 days** of realistic business KPI metrics and telemetry samples if the database tables are empty.

## Deploying to Render

1. Push this repository (`analytiq/`) to GitHub/GitLab.
2. In Render, click **New → Blueprint** and select your repository.
3. Render reads `render.yaml`, provisions `analytiq-db` (PostgreSQL) and the `analytiq` Web Service, sets `DATABASE_URL` and `NODE_ENV=production`, runs `npm install && npm run build`, and starts with `npm start`.

## Key Endpoints

- `GET /api/health` — Service, memory, and database health check (used by Render)
- `GET /api/analytics/overview?range=30d&region=...&segment=...` — Filtered KPIs, trends, and breakdowns
- `GET /api/analytics/export.csv` — Download filtered KPI breakdown as CSV
- `POST /api/metrics/ingest` — Ingest Prometheus text exposition (`text/plain`) or JSON metric samples
- `GET /api/metrics/telemetry` — Query telemetry time-series samples
- `GET /metrics` — Prometheus exposition endpoint for AnalytiQ operational & business gauges
- `GET / POST /api/reports` — Executive PDF export history
