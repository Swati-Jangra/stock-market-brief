# Market Brief
Factual market brief from imported end-of-day prices. Every imported instrument is included automatically; the watchlist remains an optional management feature. No advice, targets or predictions.

Status: code and local tests complete. Not yet run on the assignment CSV, under Docker, or deployed.

Without Docker (Node 22):

    npm install
    npm run dev:api    # http://localhost:3001/health
    npm run dev:web    # http://localhost:3000 (second terminal)

With Docker (locally tested):

    cp .env.example .env
    docker compose up --build

## Import (Docker)
The dashboard has an **Import data** page at `/import`. Select or drop a `.csv` or `.xlsx` file (first worksheet; old `.xls` is not supported), then review the imported/skipped row counts and open the dashboard. Uploads are limited to 10 MB.

For command-line imports, place the file at `data/raw/stocks.csv`, or for Excel save it as `data/raw/stocks.xlsx` and add
`DATA_FILE=stocks.xlsx` to `.env`. Then:

    docker compose run --rm importer

## Data rules
Invalid rows are rejected. Exact duplicates are kept once. Differing rows for the same symbol and date are all skipped.
A symbol with differing name or sector in one file is skipped entirely. Stored rows are never overwritten.
Rejections are written to `data/logs/rejected_rows.csv`. The whole import is one transaction.

## Importer tests
The database test EMPTIES the tables, so use a separate database that has the migration applied.

    pip install -r importer/requirements.txt
    TEST_DATABASE_URL=postgresql://... python -m unittest discover -s importer/tests

## Engine tests

    npm test -w api

## API
Before the first local run: `npm run prisma:generate -w api`

| Endpoint | Success | Errors |
| --- | --- | --- |
| GET /health | 200 | 500 |
| GET /instruments | 200 | |
| GET /watchlist | 200 | |
| POST /watchlist `{"symbol":"ALPHAENG"}` | 201 | 400, 404, 409 |
| DELETE /watchlist/:symbol | 200 | 400, 404 |
| GET /brief?date=YYYY-MM-DD | 200 | 400, 404 |
| POST /imports (multipart field `file`) | 201 | 400 |

Limit: 100 requests per minute per client on each route (429). API tests need `TEST_DATABASE_URL` and EMPTY that database.

## Web tests

    npm test -w web

## Verify calculations
With the API running and imported price history in the database:

    DATABASE_URL=postgresql://... python scripts/verify_brief.py

## Features and stack
Watchlist management, daily brief with rule-based flags, safe CSV import.
Next.js, React, Tailwind; NestJS; PostgreSQL, Prisma; Python (psycopg); Jest, Supertest, unittest; Docker Compose.

## Architecture and folders
    Browser -> Next.js -> NestJS -> PostgreSQL <- Python importer <- CSV

    apps/web    pages, components, API client
    apps/api    controllers and the Brief Engine
    importer    CSV validation and loading
    apps/api/prisma schema and migrations
    scripts     independent calculation check

## Database
Instrument (unique symbol), DailyPrice (unique instrument and date), Watchlist (unique instrument).
Full definition: `apps/api/prisma/schema.prisma`.

## Calculations
Only the same stock's records are used. 21 records up to the brief date are required.

- Day change % = (close - previous close) / previous close x 100
- Volume ratio = volume / average volume of the previous 20 records
- 20-day high and low = highest and lowest close of the previous 20 records

| Flag | Level | Rule |
| --- | --- | --- |
| Large move | Critical | absolute change >= 5% |
| Notable move | Caution | absolute change >= 2% and < 5% |
| Volume spike | Caution | ratio >= 2.0 |
| New 20-day high | Info | close > previous high close |
| New 20-day low | Info | close < previous low close |

Order: critical, caution, info, none, no calculation; then larger absolute change, then symbol.

## Migrations

Run pending migrations with:

    docker compose run --rm migrate

For Neon, set `DIRECT_DATABASE_URL` to the direct/unpooled URL. The migration service uses it in preference to the pooled app URL. `migrate deploy` applies pending migrations and does not reset the database.

## Deployment (Vercel + Render)

Vercel hosts the Next.js frontend. The NestJS API and its Python CSV/XLSX importer run as a Docker web service on Render; the API is not deployed to Vercel as-is.

### Deploy the API

1. Push this repository to GitHub and create a Render Blueprint from it. The root [`render.yaml`](./render.yaml) describes the API service and uses [`apps/api/Dockerfile`](./apps/api/Dockerfile).
2. Set the Blueprint's environment variables:
   - `EXTERNAL_DATABASE_URL`: Neon pooled URL (the host includes `-pooler`).
   - `DIRECT_DATABASE_URL`: Neon direct/unpooled URL, used for Prisma migrations.
   - `WEB_ORIGIN`: the exact Vercel production origin, such as `https://your-app.vercel.app` (no trailing slash).
3. Deploy the service and verify `https://<render-api-host>/health` returns `{"status":"ok"}`.

For a new Neon branch, run `docker compose run --rm migrate` from this repository with both Neon URLs in `.env` before deploying the API. This project's currently configured Neon branch already has the migration applied.

### Deploy the frontend

1. Import the same GitHub repository into Vercel.
2. Set **Root Directory** to `apps/web` and select the Next.js framework preset. Keep the default install/build settings for the npm workspace.
3. Set `NEXT_PUBLIC_API_URL` to the Render API origin, such as `https://your-api.onrender.com`. Set it for Production; Preview deployments need a matching API CORS origin too.
4. Deploy, then update Render's `WEB_ORIGIN` to the deployed Vercel production origin and redeploy the API if needed.
5. Visit the Vercel site's `/import` page to upload a CSV or `.xlsx` file; market data is not fetched automatically.

Do not put either Neon URL in a `NEXT_PUBLIC_` variable. The API currently has no authentication, so anyone who can reach it can upload data or change the watchlist; add access control before exposing sensitive data.

Live URL: none yet.

## Known limitations
- No authentication: anyone who can reach the API can change the watchlist.
- Rate limiting is not yet configured for a reverse proxy.
- `npm audit` reports high-severity warnings in Prisma 6's dependencies.
- No date picker in the web app (the API accepts `?date=`).
- No browser end-to-end tests.

## Future improvements
Authentication, date picker, end-to-end tests, CI, Prisma upgrade.

## Development time
To be filled in by the author.

## Connect a hosted PostgreSQL database

For Neon, set both URLs in `.env`: use the pooled connection string (host contains `-pooler`) for `EXTERNAL_DATABASE_URL`, and the direct/unpooled connection string for `DIRECT_DATABASE_URL`. Keep `sslmode=require` on both.

    EXTERNAL_DATABASE_URL=postgresql://user:password@host:5432/database?sslmode=require
    DIRECT_DATABASE_URL=postgresql://user:password@host:5432/database?sslmode=require

The Docker API, browser uploads, and command-line importer use the pooled URL. Prisma migrations use the direct URL when present, falling back to the pooled URL. The local API also prefers `EXTERNAL_DATABASE_URL` over `DATABASE_URL`.

To create the tables and start the Docker stack:

    docker compose up --build -d

Migrations run automatically on startup. To run the API locally instead, first apply migrations through Docker Compose, then start `npm run dev:api`:

    docker compose run --rm migrate
    npm run dev:api

To verify the API is connected, open `http://localhost:3101/health`. Then import a CSV or Excel file through `http://localhost:3100/import`.
# stock-market-brief
