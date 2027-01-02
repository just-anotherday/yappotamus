# YapVibes Stocks - Deployment Guide

## Architecture

```
Frontend (Next.js 16)          Backend (FastAPI/Python 3.12)
├── Cloudflare Worker   ──▶   Render / Self-hosted Docker
└── Vercel (optional)         Supabase PostgreSQL (DB)
                              OpenAI API (production AI)
```

### Application time policy

Calendar days, date-only news/report filters, daily market-report grouping, and
daily price-history lookbacks use `America/New_York`. Both midnights are converted
separately to UTC so daylight-saving days correctly span 23 or 25 hours. A selected
end date includes the whole Eastern day and excludes the next midnight.

Database instants and elapsed-time windows remain UTC. API instants include their
UTC offset, and the frontend displays them in Eastern time. Do not set the server
or database session timezone to Eastern to implement calendar-day behavior.

The activity counter includes articles published **or** imported during that
Eastern day; it is not solely a count of newly inserted records.

---

## Backend Deployment (Render)

For owner-only Supabase email/password login, follow
[the private login setup](docs/supabase-login.md) for both backend and frontend
environment variables and the deployment order.

### Member rollout

Follow the [registration checklist](README.md#enable-registration) before enabling public accounts. Apply the member migration via the existing release workflow. Keep the owner UUID configured. Require email confirmation in Supabase, enable `MEMBER_ACCESS_ENABLED=true` on Render and rebuild Cloudflare with `NEXT_PUBLIC_MEMBER_ACCESS_ENABLED=true`. Verify that members can save private notes but cannot open owner endpoints. Charts and news use hosted TradingView widgets. No shared market-data credentials are needed. Leave member Finnhub settings off unless a separate contract covers the data use.

Keep `LOCAL_RESEARCH_PREVIEW` unset in all deployment environments. Enable `NEXT_PUBLIC_RESEARCH_DEMO` only for reviewed demo content. Build the Worker from a clean checkout, never from the locally running preview.

### Prerequisites
- Render account + web service created
- Supabase PostgreSQL instance running
- OpenAI API key for production AI analysis

### Environment Variables (set in Render dashboard)

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | **Yes** | Supabase PostgreSQL connection string |
| `ENVIRONMENT` | **Yes** | Set to `production`; disables development reload behavior and the in-process news scheduler. |
| `AUTH_PROVIDER` | **Yes** for Supabase login | Set `supabase` for owner-only account login; defaults to legacy `token` mode. |
| `SUPABASE_URL` | **Yes** for Supabase login | Supabase project URL. |
| `SUPABASE_PUBLISHABLE_KEY` | **Yes** for Supabase login | Public project key, starting with `sb_publishable_`. No admin key is needed for login. |
| `SUPABASE_ALLOWED_USER_ID` | **Yes** for Supabase login | Exact Supabase user UUID allowed to access the application. |
| `APP_ACCESS_TOKEN` | Only in `token` mode | Legacy shared browser token; ignored in Supabase mode. |
| `FINNHUB_API_KEY` | **Yes** | Market data API key |
| `FINNHUB_REQUESTS_PER_MINUTE` | No | Defaults to and is capped at `45`, reserving 25% below Finnhub Free's 60/minute ceiling. |
| `INTERNAL_JOB_TOKEN` | **Yes** for scheduled ingestion | Dedicated bearer token accepted only by `POST /internal/jobs/news-ingest`. |
| `MAINTENANCE_API_ENABLED` | No | Defaults to `false`. Enable only while the authenticated article-intelligence maintenance API is needed. |
| `MAINTENANCE_API_TOKEN` | **Yes** when maintenance is enabled | Dedicated bearer token for maintenance routes; do not reuse the browser or internal-job token. |
| `MAINTENANCE_MAX_REQUEST_BYTES` | No | Maximum maintenance request body, enforced while streaming. Defaults to `1048576` (1 MiB). |
| `NEWS_SCHEDULER_ENABLED` | **Yes** in production | Set `false`; the GitHub workflow is the production scheduler. |
| `NEWS_OVERLAP_MINUTES` | No | Defaults to `30`; combined with the 15-minute cadence this normally replays 45 minutes. |
| `NEWS_MAX_BACKFILL_HOURS` | No | Defaults to `72`; bounds recovery after an outage. |
| `NEWS_ENQUEUE_COMPANY_REPORTS` | No | Defaults to `false` so news collection cannot trigger unrelated quote/profile refreshes. |
| `YFINANCE_CACHE_DIR` | No | Writable yfinance SQLite cache path. Defaults to OS temp; it is an optimization and can remain ephemeral on Render. |
| `OPENAI_API_KEY` | **Yes** (prod) | OpenAI API key for AI analysis |
| `AI_PROVIDER` | No | Set to `openai` (default: `ollama`) |
| `OPENAI_MODEL` | No | Model name (default: `gpt-6-luna`) |
| `OPENAI_ALLOWED_MODELS` | **Yes** when OpenAI is used | Must include `OPENAI_MODEL` (for example `gpt-6-luna`) |
| `CORS_ORIGINS` | **Yes** | Include `https://stocks.yapvibes.com` and the Worker preview domain |
| `AI_STALE_JOB_RECOVERY_ENABLED` | No | Keep `false` until protected queue timestamps are verified |
| `PORT` | No | Override default port 8000 |

### Deployment Steps

Render Free does not execute pre-deploy commands. Production therefore uses the
dedicated `.github/workflows/stocks-production-release.yml` check as the schema
gate. The required ordering is:

```text
GitHub migration job succeeds
        -> Render deploys the same main-branch commit
        -> Render verifies /health/ready
        -> operator verifies production
```

Configure the release path as follows:

1. Connect Render to the GitHub repository, branch `main`, with service root
   directory `apps/stocks`, runtime `Docker`, and Dockerfile `Dockerfile`.
2. Store the production Supabase session-pooler connection string as the
   `STOCKS_DATABASE_URL` secret in the GitHub `stocks-production` environment.
   Restrict that environment to the `main` branch. Do not put the value in the
   workflow, repository, logs, or documentation.
3. Configure matching Render included-path filters for the backend image inputs:
   `apps/stocks/backend/**`, `apps/stocks/alembic/**`,
   `apps/stocks/alembic.ini`, `apps/stocks/Dockerfile`,
   `apps/stocks/requirements.txt`, and `apps/stocks/run.py`.
4. In Render, set **Auto-Deploy** to **After CI Checks Pass**. Do not use
   **On Commit**: the migration check is the release gate.
5. Set the Render workspace's **Overlapping Deploy Policy** to **Wait**. Render
   may skip an intermediate deploy when several commits arrive, but it must not
   cancel an in-progress deploy.
6. Keep the Render Docker Command empty so the image uses the Dockerfile
   `CMD`. Do not add migrations to application startup.
7. Keep the Render pre-deploy command empty on the Free plan; it is not an
   enforceable migration mechanism on that tier.
8. Set the Render health-check path to `/health/ready`, which verifies database
   connectivity. `/health/live` remains the process-only liveness endpoint.
9. Set `ENVIRONMENT=production` and `NEWS_SCHEDULER_ENABLED=false`; production
   article collection is initiated externally.

The workflow and Render build filters cover the same backend image inputs, so
frontend, documentation, and test-only commits do not run a production
migration or redeploy the backend. The additional workflow-file trigger
self-validates release-gate changes without triggering Render. The workflow can
also be invoked manually on `main`. It serializes production schema work with the
`production-stocks-release` concurrency group and does not cancel an in-flight
migration. It applies `python -m alembic upgrade head`, then requires
`python -m alembic current --check-heads` to pass. A missing secret, connection
failure, migration failure, or revision mismatch fails the check. Render must
then leave the previous healthy deployment running.

Migrations must be backward-compatible with the version already serving
traffic. Use expand-first changes; perform destructive contract changes only
in a later release after all running application versions no longer depend on
the old schema. Never automatically downgrade production after a failed
application deployment.

### Maintenance Request Body Defense in Depth

The application enforces `MAINTENANCE_MAX_REQUEST_BYTES` while consuming the
ASGI stream, but the production ingress should reject larger maintenance
requests before they reach the container as a separate resource-protection
layer. Configure the proxy or WAF in front of
`/api/maintenance/article-intelligence/v1/*` to block request bodies larger
than the same configured value (1 MiB by default), including requests that do
not supply `Content-Length`. For example, a Cloudflare WAF rule can use
[`http.request.body.size`](https://developers.cloudflare.com/ruleset-engine/rules-language/fields/reference/http.request.body.size/)
to evaluate the total byte count, but that field requires an Enterprise plan;
use another always-on proxy limit when it is unavailable.

This repository does not currently contain a Render Blueprint or a reverse
proxy configuration with a repository-managed body-size directive. The Render
web service is also reachable at its public `onrender.com` URL, so a custom
proxied API hostname does not provide complete protection if callers can bypass
it and reach that origin directly. Before treating a WAF rule as authoritative,
either restrict direct-origin access or apply an equivalent limit at a proxy
that all public traffic must traverse. Keep the application limit enabled even
after adding the ingress rule, and verify both declared-length and chunked
requests during deployment testing.

### Production Release Verification

For each release:

1. Confirm the `Stocks production release gate / Migrate production database`
   check passed for the exact commit being released.
2. Confirm Render deployed that same commit and reports it as **Live**.
3. Require HTTP 200 from both `/health/live` and `/health/ready`.
4. Confirm the successful workflow log includes
   `python -m alembic current --check-heads`; do not copy the production
   database URL to an operator shell for routine verification.
5. Check the authenticated `/api/operations/status` response and sanitized
   Render logs for database, startup, authentication, and feature errors.

If the migration workflow fails, stop. Diagnose or safely roll forward the
migration and rerun the gate. Do not manually deploy the new application,
stamp the database, edit an applied migration, or auto-downgrade the schema.

### Emergency Manual Release Gate

Manual Render deployments bypass CI and build filters, so use this procedure
only when GitHub Actions is unavailable:

1. Set Render Auto-Deploy to **Off** and positively identify the production
   Supabase project and database.
2. From the exact commit to release, inject `DATABASE_URL` from a secure secret
   store and run `python -m alembic upgrade head` from `apps/stocks`.
3. Run `python -m alembic current --check-heads`. Stop if either command fails.
4. Manually deploy that exact commit in Render.
5. Verify `/health/live`, `/health/ready`, the deployed commit, authenticated
   operations status, and relevant sanitized logs.
6. Restore **After CI Checks Pass** before resuming normal releases.

## Frontend Deployment (Cloudflare Workers)

### Prerequisites
- Cloudflare account with Workers enabled
- Repository dependencies installed locally or by CI (`npm ci` from the repository root)

### Build Configuration

**Cloudflare Workers Builds settings:**
- Root directory: `/` (repository root)
- Build command: `npm ci && npm run build:cf --workspace=apps/stocks/frontend`
- Deploy command: `npx opennextjs-cloudflare deploy --cwd apps/stocks/frontend`
- Wrangler config: `apps/stocks/frontend/wrangler.toml`

Do not publish `.next`, `.open-next`, or `.open-next/optimised` as a Pages static directory.
OpenNext generates a Worker entry point and an assets binding; deploying only a directory
causes the custom domain to return a 404 instead of invoking Next.js.

### Environment Variables (set in Cloudflare Workers Builds dashboard)

| Variable | Required | Description |
|----------|----------|-------------|
| `NEXT_PUBLIC_API_BASE` | **Yes** | `https://yapvibes-stocks-api.onrender.com` |
| `NEXT_PUBLIC_WS_URL` | No | Optional override; normally derived as `wss://yapvibes-stocks-api.onrender.com/ws` |
| `NEXT_PUBLIC_AUTH_PROVIDER` | **Yes** for private login | Set `supabase`, matching the backend. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | **Yes** for CAPTCHA | Public site key for the YapVibes Stocks widget in `.env.production`. Configure the matching secret only in Supabase Auth after verifying the deployed widget. |
| `NEXT_PUBLIC_SUPABASE_URL` | **Yes** for private login | Same project URL as backend `SUPABASE_URL`. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | **Yes** for private login | Public project key; follow `docs/supabase-login.md`. |

Install dependencies from the repository root and keep only the root
`package-lock.json`. Stale lockfiles in `apps/stocks` or
`apps/stocks/frontend` make OpenNext misidentify the monorepo root. The frontend
sets `outputFileTracingRoot` to the repository root so standalone output includes
hoisted dependencies and OpenNext can patch the Next.js runtime correctly.

`.open-next` and `.wrangler` are generated output and local Worker state; do not
commit them. After building, `wrangler dev --local` can verify the generated
Worker without deploying it.

### Manual Deployment

```bash
cd apps/stocks/frontend
npm run deploy:cf
```

The `NEXT_PUBLIC_*` values are compiled into the browser bundle, so set them
as **build variables before building**. They are not secrets.

The reports page offers both prompt v2.0 (Stable) and v3.0 (Experimental).
Deploy both the backend and frontend when releasing prompt selection changes.
The former `NEXT_PUBLIC_ENABLE_PROMPT_VERSION_SELECTOR` and
`ALLOW_PROMPT_VERSION_OVERRIDE` flags are no longer used. The selected version
applies to manual report requests; automated reports continue to default to v2.0.

### Custom Domain and 404 Recovery

1. Deploy the Worker and verify its generated `*.workers.dev` URL returns HTTP 200.
2. In **Workers & Pages → stocks-frontend → Settings → Domains & Routes**, add
   `stocks.yapvibes.com` as a custom domain.
3. Remove `stocks.yapvibes.com` from any old Pages project or legacy Worker route.
   Only one Cloudflare resource should own the hostname.
4. Keep the DNS record proxied. Cloudflare creates/updates the DNS target when the
   custom domain is attached to the Worker.

### Scheduled Article Collection

The production collector is a one-shot, authenticated internal operation. GitHub
Actions supplies an hourly baseline plus weekday quarter-hour triggers spanning
both EDT and EST, and can be run manually with `workflow_dispatch`; it wakes
Render if necessary. Each job polls the process-only `GET /health/live` endpoint
at most once every 10 seconds for up to 180 seconds. A 503 with Render's
`x-render-routing: hibernate-wake-error` extends the total wake budget to 300
seconds. HTTP 429 also allows 300 seconds total, with delays starting at 30
seconds and doubling up to 120 seconds. Longer numeric `Retry-After` values
take precedence. If the delay exceeds the budget or is nonnumeric, the job
stops at the deadline without another probe.
If wake fails, check [Render status](https://status.render.com/) and
service events. No ingestion POST was sent. After wake, the job makes at most three
sequential `GET /health/ready` database checks. It stops probing as soon as
readiness succeeds and makes exactly one authenticated ingestion POST. The POST
is deliberately not replayed after a timeout or gateway error because the client
cannot prove that the server did not already acquire the ingestion lease. HTTP
409 (`skipped_overlap`) and HTTP 424 (`partial`) remain visible workflow failures:
marking either as success could hide an earlier ambiguous request or an incomplete
provider window. Every phase logs the HTTP status and a bounded response-body
excerpt without printing the endpoint or bearer token.

For a partial run, open **Annotations** on the **Stocks news ingestion** run
page. The error lists each ticker the provider failed to fetch and its recorded
outcome, such as `SPY (timeout)`. Check the `phase=ingestion` response in the job
log for the successful ticker count and the number of articles inserted. News
already inserted stays available. The last successful checkpoint stays in place
so the next eligible run can retry the missed window within the backfill limit.
Confirm recovery by checking that a later run reports `completed` and advances
the checkpoint.

The workflow labels baseline versus quarter-hour triggers, and the service
applies the authoritative runtime schedule guard
in `America/New_York`: on weekdays from 4:00 AM until 8:00 PM it runs every 15
minutes, while overnight and on weekends it runs only once per hour.
Manual `workflow_dispatch` runs append `force=true` to bypass that cadence guard
and collect immediately.
Keep the production in-process scheduler disabled with
`NEWS_SCHEDULER_ENABLED=false`. Configure these repository secrets (names only):
`STOCKS_API_URL` and `STOCKS_INTERNAL_JOB_TOKEN`.

After the Render deployment, require HTTP 200 from `/health/live` and
`/health/ready`, then inspect the latest scheduled GitHub Actions run and the
authenticated `/api/operations/status` response. Confirm the checkpoint
advanced, consecutive failures are zero, and no lease is stuck. Only use one
manual `workflow_dispatch` if no scheduled run has occurred since the release;
do not repeatedly dispatch ingestion. The production watchlist must contain
tickers; startup seeds defaults when its migration tables are available.

---

## AI Provider Configuration

The backend supports two AI providers, switched via the `AI_PROVIDER` environment variable:

### Ollama (Local Development)
```env
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2
```

### OpenAI (Production)
```env
AI_PROVIDER=openai
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-6-luna
OPENAI_ALLOWED_MODELS=gpt-6-luna
```

No code changes needed to switch providers.

The stock OpenAI adapter uses `reasoning_effort=none` for GPT-6 Luna to preserve
the existing analysis sampling behavior, and sends output limits as
`max_completion_tokens`. Restart the backend after changing environment values.
For an existing deployment, update both model variables in its environment;
deployment environment values take precedence over the application defaults.

Saved analysis, company intelligence/history, and market reports include a
**Download PDF** action. Export runs in the browser using the saved report data;
it does not generate a new analysis or call OpenAI. The PDF includes metadata,
all stored report sections and source references, and page numbers. Deploy the
frontend with its `public/fonts` assets so the export fonts can load.

---

## Health Checks

| Endpoint | Description |
|----------|-------------|
| `GET /health/live` | Process-only liveness probe |
| `GET /health` and `GET /health/ready` | Database-connectivity readiness probe |
| `GET /api/operations/status` | Authenticated database, provider, worker, and ingestion diagnostics |
| `GET /api/ollama/config` | AI provider status and available models |
| `GET /api/analysis/status` | AI worker queue status |

---

## CORS Configuration

Production CORS origins are configured by default:
- `https://yapvibes.com`
- `https://stocks.yapvibes.com`
- `https://projects.yapvibes.com`
- `https://yapvibes-stocks.pages.dev`

Override with the `CORS_ORIGINS` environment variable.

---

## Troubleshooting

### Frontend Build Fails on Cloudflare
1. Use Node.js 20 or 22 LTS in Cloudflare Builds (not an untested current release)
2. Verify `@opennextjs/cloudflare` is installed by the root workspace lockfile
3. Run `npm run build:cf --workspace=apps/stocks/frontend` and confirm `.open-next/worker.js` and `.open-next/assets` exist

### Backend Connection Issues
1. Verify Supabase connection string includes the `+asyncpg` driver prefix
2. Check Render firewall allows outbound connections to Supabase
3. Test with `curl https://YOUR-RENDER-BACKEND/health/ready`

### AI Provider Errors
1. Confirm `AI_PROVIDER` matches available credentials
2. For OpenAI: verify API key has Chat Completions access
3. For Ollama: ensure the model is pulled and running locally


### Optional member OpenRouter connection

Install requirements.txt and migrate through 2026_12_27_member_ai. Enable verified member access as described in README.md. Configure MEMBER_OPENROUTER_SECRET on the backend only with a dedicated, randomly generated Fernet key (32 random bytes encoded with URL-safe base64). Use a secret manager and the same key across replicas. Leaving it empty disables member AI. Key replacement requires re-encryption or deleting existing connections and having members reconnect. Remove connection rows when accounts are deleted.

Deploy the frontend callback at https://stocks.yapvibes.com/openrouter.html and its openrouter-return.js asset. Keep callback query strings and authorization headers out of logs and analytics. The callback origin is fixed in backend/routers/member_ai.py. Verify the redirect preserves code and state and returns to the signed-in workspace in the same tab. Test cancellation, connection, a small authorized request and revocation with a dedicated account before public launch. OpenRouter handles inference charges. Hosting, auth, database and any licensed feeds remain operator costs.
