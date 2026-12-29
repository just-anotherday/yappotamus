# Stock Data Dashboard

A full-stack stock market dashboard built with a **FastAPI** + **PostgreSQL** backend and **Next.js** frontend. It provides live price updates, persistent personal watchlists, Finnhub news ingestion, and optional AI analysis through Ollama or OpenAI.

## Tech Stack

| Layer | Technologies |
|-------|-------------|
| **Backend** | FastAPI, Python 3.12+, SQLAlchemy 2.x (async), asyncpg |
| **Database** | PostgreSQL (news articles + watchlist persistence) |
| **Frontend** | Next.js 16, TypeScript, React 19, Tailwind CSS |
| **Real-time** | WebSockets (yfinance live price streaming) |
| **External APIs** | Finnhub and yfinance (quotes, company data, and news) |

## Features

- **Stock Search** — Lookup any ticker for real-time quote + company fundamentals
- **Watchlist** — Persistent watchlist with real-time WebSocket price updates
- **Live Prices** — Sub-second price streaming via Yahoo Finance WebSockets
- **Market News** — Automated news ingestion (every 15 min during market hours) with full-text browsing per ticker
- **Dark/Light Theme** — Toggle between light and dark mode

## Project Structure

```
Stock Data Dashboard/
├── backend/                          # FastAPI backend
│   ├── main.py                       # App entry, lifespan, routes
│   ├── exceptions.py                 # Centralized exception handlers + logging
│   ├── config/                       # Database + watchlist configuration
│   │   ├── database.py               # SQLAlchemy async engine/session setup
│   │   └── watchlist.py              # Watchlist constants (max size, defaults)
│   ├── lib/                          # Shared utilities
│   │   └── tickers.py                # Ticker normalization + validation
│   ├── models/                       # SQLAlchemy ORM models
│   │   └── news.py                   # NewsArticle model + indexes
│   ├── routers/                      # API route modules
│   │   ├── watchlist.py              # Watchlist CRUD endpoints
│   │   ├── news.py                   # News query + ingestion endpoints
│   │   └── websocket.py              # WebSocket real-time price endpoint
│   └── services/                     # Business logic
│       ├── market_data_service.py    # Yahoo WebSocket listener (threaded)
│       ├── connection_manager.py     # WebSocket client connections
│       ├── news_ingestion_service.py # News upsert + scheduled ingestion
│       ├── news_query_service.py     # News query building with filters/sorting
│       ├── yfinance_service.py       # yfinance REST helper (ticker info, prices)
│       └── watchlist_service.py      # Watchlist CRUD via SQLAlchemy
├── frontend/                         # Next.js frontend
│   ├── app/                          # App Router pages + layout
│   │   ├── page.tsx                  # Home page entry
│   │   ├── components/HomeClient.tsx # Client-side home component
│   │   ├── news/page.tsx             # News listing page
│   │   └── news/[ticker]/page.tsx    # Per-ticker news detail
│   ├── components/                   # Shared React components
│   │   ├── ErrorBoundary.tsx         # Global error boundary
│   │   ├── watchlist/                # Watchlist table + tooltip
│   │   ├── stock/                    # Stock detail card
│   │   ├── news/                     # NewsCard, filters, pagination
│   │   └── ui/                       # Banners, headers, footer
│   ├── hooks/                        # Custom React hooks
│   │   ├── useWatchlist.ts           # Watchlist state + API calls
│   │   ├── useLivePrices.ts          # WebSocket price subscription
│   │   └── useNews.ts                # News fetching hook
│   ├── lib/                          # Frontend utilities
│   │   ├── api.ts                    # Centralized API client
│   │   └── formatters.ts             # Date + currency formatting
│   ├── types/                        # TypeScript interfaces
│   │   └── stock.ts                  # StockData, WatchlistItem, NewsArticle
│   └── public/                       # Static assets
├── docs/                             # Documentation
│   └── TECHNICAL_DEBT_REPORT.md      # Architecture audit + remediation log
├── requirements.txt                  # Python dependencies
└── README.md                         # This file
```

## Prerequisites

- **Python 3.12+** (matches the production Docker image)
- **Node.js 20+** and **npm**
- **PostgreSQL 14+** running locally (or accessible via connection string)
- A private app access token that you choose
- A Finnhub API key for Finnhub-backed quotes and news
- Ollama only if you want to use the default local AI provider

## Setup Instructions

### 1. Database

Create a PostgreSQL database:
```sql
CREATE DATABASE stock_dashboard;
```

### 2. Backend Setup

```bash
# Activate virtual environment
python -m venv .venv
.venv\Scripts\activate          # Windows CMD
.venv\Scripts\Activate.ps1      # Windows PowerShell
source .venv/bin/activate       # macOS/Linux

# Install dependencies
pip install -r requirements.txt
```

### 3. Environment Configuration

Copy the tracked example and edit the resulting `.env` file:

```powershell
Copy-Item .env.example .env
```

```env
# Private password chosen by you; this is not a Finnhub or OpenAI key
APP_ACCESS_TOKEN=generate_a_long_random_value

# Database
DATABASE_URL=postgresql+asyncpg://user:password@localhost:5432/stock_dashboard

# Your Finnhub account API key
FINNHUB_API_KEY=replace_with_your_key

# Optional: fetch news every 15 minutes while this backend remains running
NEWS_SCHEDULER_ENABLED=true

# CORS (comma-separated origins)
CORS_ORIGINS=http://localhost:3000

# WebSocket reconnect backoff (seconds)
WS_RECONNECT_BACKOFF_S=1
WS_RECONNECT_MAX_BACKOFF_S=30

# Quote cache max entries
QUOTE_CACHE_MAX_SIZE=256
```

> **Security**: Never commit `.env` with real credentials. It is listed in `.gitignore`.

### 4. Start the Application

Run commands below from `apps/stocks`.

**Database migrations (required before backend deployment):**
```bash
python -m alembic upgrade head
```

Review generated migrations before applying them. Application startup verifies
connectivity but never creates, drops, or alters tables.

**Terminal 1 — Backend (includes the in-process AI worker):**
```bash
python run.py
```

**Terminal 2 — Frontend:**
```bash
cd frontend
npm install          # first time only
npm run dev
```

**Verification commands:**
```bash
python -m pip install -r requirements-test.txt
python -m pytest tests -q
cd frontend
npm run typecheck
npm run build
```

Open **http://localhost:3000** in your browser. The AI worker currently starts
inside the FastAPI lifespan; there is no separate worker process command. Enter
the same `APP_ACCESS_TOKEN` when the frontend asks you to unlock the app.

Search for a ticker and add it to the watchlist to use the app with your own
stocks. The watchlist is stored in PostgreSQL, subscribes the ticker to live
updates, and starts an initial background news fetch for that symbol.

## API Endpoints

### Stock Data
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/stock/{symbol}` | Real-time quote + company info for a ticker |

### Watchlist (persistent in PostgreSQL)
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/watchlist` | List all watchlist items |
| `POST` | `/api/watchlist/add` | Add a ticker to the watchlist |
| `DELETE` | `/api/watchlist/{ticker}` | Remove a ticker from the watchlist |
| `PUT` | `/api/watchlist/order` | Reorder watchlist items |

### News
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/news` | Query news articles (supports filter, sort, pagination) |
| `GET` | `/news/tickers` | List tickers represented in stored news |
| `POST` | `/api/news/ingest` | Trigger manual news ingestion for default tickers |
| `POST` | `/api/news/ingest/{ticker}` | Ingest news for a specific ticker |

### Real-time Prices
| Protocol | Path | Description |
|----------|------|-------------|
| WebSocket | `/ws/prices` | Subscribe to live price updates for watchlist tickers |

## Architecture Notes

- **Database schema** is managed by Alembic (`python -m alembic upgrade head`); startup performs a connectivity check only.
- **News ingestion** is externally triggered every 15 minutes from 4 AM to 8 PM ET on weekdays, with hourly overnight/weekend coverage; the in-process scheduler remains a local-development option.
- Local automatic ingestion is disabled in `.env.example` to avoid unexpected Finnhub usage. Set `NEWS_SCHEDULER_ENABLED=true` and `FINNHUB_API_KEY` in `apps/stocks/.env`, then keep `python run.py` running. The scheduler runs in the FastAPI process every 15 minutes.
- For a one-time local run, keep FastAPI running and call `curl.exe -X POST -H "Authorization: Bearer YOUR_APP_ACCESS_TOKEN" http://localhost:8000/api/news/ingest`. Verify it through the response summary, backend `[NewsIngestion]` logs, and the `news_ingestion` object returned by `GET /health`.
- **WebSocket price streaming** uses a background thread to listen to Yahoo Finance WebSockets, then bridges events back to the FastAPI event loop.
- **Error handling** is centralized via FastAPI exception handlers (`backend/exceptions.py`).
- **API access is token protected** — use the `APP_ACCESS_TOKEN` value as a Bearer token for direct API calls.

## Troubleshooting

| Problem | Fix |
|---------|-----|
| Backend won't start / DB error | Verify `DATABASE_URL` points to a running PostgreSQL instance |
| Frontend shows "Failed to fetch" | Ensure backend is running on port 8000 |
| No live price updates | Check WebSocket connection in browser dev tools; verify yfinance connectivity |
| News not populating | Set `FINNHUB_API_KEY`; then use the authenticated manual ingestion command in Architecture Notes and inspect `/health` |

## Read-only research demo

The Stocks frontend can serve a standalone preview at `/demo`. Set `NEXT_PUBLIC_RESEARCH_DEMO=true` before building the frontend to enable the preview and its Try demo link. The snapshot endpoint returns 404 by default. This switch is independent of account registration. Only enable it for content approved for public release.

The demo reads one static snapshot through `/api/demo`. It mounts no account providers and uses no owner token, live feed, generation endpoint or scheduled task. Its overview, research and news views reuse the main dashboard navigation. The default fixture in `example.json` is fictional. For an approved local preview only, set `LOCAL_RESEARCH_PREVIEW=true` before the webpack build to substitute the Git-ignored `frontend/app/api/demo/snapshot.json`. Never set this flag on Cloudflare. Do not deploy local builds containing private data.

The optional export utility in `scripts/export_research_demo.py` prepares a replacement from local saved reports using a read-only transaction. Refreshes are manual. Only export with owner approval. Review generated text, source titles, links and redistribution permissions before including the snapshot in a commit or deployment. The snapshot is a build input, so changing database rows does not change an existing demo. Rebuild to refresh or remove it.

## Registered workspace

The owner's reports, live feeds, scheduled jobs, provider keys and private research remain owner-only. Verified members can save 20 symbols and up to 2,000 characters of notes per symbol for up to 20 symbols. The API derives identity from Supabase Auth and rejects stale writes.

Members can browse 29 US stocks and ETFs. TradingView hosts the charts and news in isolated frames. Symbols and the site origin are visible to TradingView. Quotes can be delayed, and some instruments may have no coverage. The widgets provide display only. Their data is never extracted or passed to an AI service. No member requests use the owner's Finnhub key or yfinance.

Members can enter seven closes they have rights to analyze. To also provide automatic history, first confirm the Finnhub agreement permits daily candles, display to members and forwarding prices for user-authorized AI analysis. Set a separate `MEMBER_FINNHUB_API_KEY` and `MEMBER_FINNHUB_ENABLED=true` on the API, then set `NEXT_PUBLIC_MEMBER_FINNHUB_ENABLED=true` at frontend build time. The API accepts only the supported symbols and caches completed daily candles for an hour per process. It excludes the current UTC date, so the series may lag that day's closing bell. If the provider is unavailable the user can still supply prices manually.

### Enable registration

1. Use a Supabase project intended for Stocks. Check that grants and row policies for all exposed tables are appropriate for newly registered accounts. All verified email accounts in this project qualify as members. Keep `SUPABASE_ALLOWED_USER_ID` set to the existing owner's UUID.
2. In Supabase Auth enable email/password signup and **Confirm email**. Configure the Stocks site URL and allow the exact redirect `https://stocks.yapvibes.com/`. Before accepting registrations, configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) with a verified sender and set signup rate limits. The default mailer only reaches project team members. Confirm delivery with an external test inbox. Users confirm their email, then sign in with their password. Disabling confirmation can cause Supabase to mark emails as confirmed automatically.
3. From `apps/stocks` with the target database configured, review pending revisions using `alembic current` and `alembic history`. Apply `alembic upgrade head`. The member revisions create `member_workspaces` and `member_openrouter` with row security enabled and browser access revoked. Use a backend database role with access to both tables. Account deletion requires separately deleting the corresponding workspace and connection rows.
4. Deploy the API first with `AUTH_PROVIDER=supabase`, existing Supabase URL and publishable key settings, and `MEMBER_ACCESS_ENABLED=true`. Keep CORS limited to your frontend origins.
5. Rebuild the frontend with `NEXT_PUBLIC_AUTH_PROVIDER=supabase`, `NEXT_PUBLIC_MEMBER_ACCESS_ENABLED=true`, the matching Supabase URL and publishable key, and your API origin. Do not put provider keys in frontend variables.
6. Check demo, signup, confirmation email, sign-in and saving with two separate staging accounts before public rollout. Confirm both accounts are denied access to the live API. Disable member requests immediately by setting the backend flag to false and restarting. Disable signups in Supabase and rebuild with the frontend flag false to hide registration. The read-only research demo has a separate switch.

### Optional member analysis

1. Sign in with a verified Stocks member account. Save changes to your watchlist and notes.
2. Below the notes, open **AI price analysis** and select **Connect OpenRouter**. If the panel is missing, ask the operator whether member AI is enabled.
3. Sign in or register on OpenRouter. Your ChatGPT login can be different. ChatGPT subscriptions do not pay for OpenRouter usage. No download or manual key entry is required.
4. Review or change the suggested $5 limit and approve access. This limit does not add funds. Return in the same tab and check for **Connected**.
5. Check your [OpenRouter balance](https://openrouter.ai/credits). Confirm the selected ticker and enter seven daily USD closing prices, oldest first, separated by commas. Choose **Use credits to analyze** only when ready to spend credits.
6. Use **Disconnect** to remove the saved connection. To revoke the credential at the provider, also delete it in [OpenRouter settings](https://openrouter.ai/settings/keys).

The backend exchanges a single-use code via S256 PKCE and stores the resulting credential encrypted per member.

Only the selected ticker and seven reviewed closing prices are added to a fixed GPT-4.1 mini prompt. Requests are limited to one every 30 seconds per member and 350 output tokens. There is no automatic analysis, owner billing fallback or local inference. See DEPLOYMENT.md for activation.

## Known Limitations

- Local automatic news ingestion runs only while FastAPI is running and only when `NEWS_SCHEDULER_ENABLED=true`.
- Ollama analysis requires a separately running Ollama service with the configured model already downloaded.
- Shared-token mode is for private, single-user use. Public member access requires Supabase mode.
- `MarketDataService` remains a process singleton.

See **[Technical Debt Report](docs/TECHNICAL_DEBT_REPORT.md)** for a complete audit and remediation roadmap.
