# Kronos Signal Engine — PRD

## Original Problem Statement
Build a trading application integrating the Kronos AI foundation model for Bitcoin
and US stock forecasting. User clarified it should be a PREDICTION / SIGNAL ENGINE
(not a trade executor): view Kronos forecasts on charts and copy generated
BUY/SELL/HOLD signals to paste into their own broker.

## User Choices
- Real Kronos-mini (4.1M) inference on CPU (authentic forecasts)
- Data: Binance.US (crypto) + yfinance / Yahoo (equities)
- Prediction/paper only — copyable signals, no order execution
- Priority v1: chart + Kronos forecast visualization
- UI: light modern fintech (Swiss/high-contrast terminal), Manrope + JetBrains Mono

## Architecture
- **Frontend** (React, CRACO, Tailwind, recharts, framer-motion, sonner):
  Dashboard with asset selector + full US market search, forecast controls, candlestick/line
  chart with Kronos overlay (fine-detail median dashed line, coarse-trend line, p10–p90 confidence band),
  signal card with copy-to-clipboard, backtest tab, watchlist.
- **Backend** (FastAPI): `/api/assets`, `/api/search`, `/api/candles`, `/api/forecast`,
  `/api/backtest`, `/api/watchlist` (CRUD), `/api/forecasts`. CPU-bound Kronos calls run in threadpool.
- **Kronos inference layer** (`kronos_service.py`): vendored model code in `kronos_model/`,
  lazy singleton load of NeoQuasar/Kronos-mini + Kronos-Tokenizer-2k, custom multi-path AR
  inference returning all sampled paths for confidence bands.
- **Data pipeline** (`market_data.py`): Binance.US klines (crypto), yfinance (equities),
  Yahoo Finance search for full US market; normalized OHLCV schema.
- **Signals/backtest** (`signals.py`): signal derivation + lightweight walk-forward backtest.
- **DB**: MongoDB (watchlist, saved forecasts) with uuid ids.

## Implemented (2026-07)
- Real Kronos-mini CPU inference (forecast ~4-13s warm) with median + p10/p90 bands ✅
- Unified crypto + equities data ingestion ✅
- Chart with forecast overlay (coarse trend vs fine detail + confidence band) ✅
- BUY/SELL/HOLD signal card with confidence, target, horizon range, copy-for-broker ✅
- Configurable controls: interval, lookback, horizon, T, top_p, sample paths, threshold ✅
- Walk-forward backtest vs buy&hold with directional accuracy + trades table ✅
- Watchlist CRUD ✅
- Prominent risk/disclaimer banner ✅
- **Full US stock market search** via Yahoo Finance (any ticker) ✅ (2026-07-18)
- Backtest params tuned to fit 60s ingress limit (lookback≤120, pred_len≤12, samples≤4, 4 anchors) ✅

## Known Constraints
- CPU-only inference: a forecast ~10-15s, backtest ~20-30s. No GPU in env.
- No authentication (open dashboard by design).
- Crypto limited to curated Binance.US pairs; equities = full US market.

## Rename + Mixture-of-Agents + Autonomous Bot (Phase 1, 2026-07-27)
- Rebranded app UI to **Orchestrator of Fortune** (Kronos foundation model keeps its name).
- **Mixture of Agents** (`agents.py`): 3 cheap LLM analyst agents via the Emergent universal key —
  Momentum (openai gpt-5.4-mini), Risk Manager (anthropic claude-haiku-4-5), Contrarian (gemini-2.5-flash) —
  each judge a Kronos forecast, then an Orchestrator aggregator synthesizes a BUY/SELL/HOLD consensus.
  `POST /api/agents/analyze`. Majority-vote fallback on aggregator error.
- **Autonomous bankroll bot (PAPER mode)**: singleton account in Mongo; Kronos forecast + agent
  consensus drive long/flat paper trades. Vault rule: each time cash crosses a $500 milestone, sweep
  $200 into a locked reserve the bot can't spend; start $100, target $2,500 (auto-stops at target).
  Endpoints: `GET /api/bot`, `POST /api/bot/{start,stop,step,reset}`, `GET /api/bot/trades`.
  Hourly APScheduler `bot_loop` evaluates when running. Frontend Bot tab (BotPanel) with equity/vault/
  total cards, progress bar, controls, live Orchestrator decision + agent votes, and trade log.

## Dashboard exchange connections + live routing (2026-07-27)
- **Connect tab** (ConnectPanel): users enter exchange API keys from the UI — never in code.
  Credentials are **Fernet-encrypted at rest** (EXCHANGE_ENC_KEY in .env) and only ever returned masked.
- Supported venues with in-app setup guides ("pathways" = trade-only perms, disable withdrawals, key URLs):
  Alpaca (stocks+crypto), Coinbase Advanced, Kraken, Binance.US.
- Endpoints: `GET /api/exchanges`, `GET/POST /api/connections`, `DELETE /api/connections/{ex}`,
  `POST /api/connections/{ex}/test` (real read-only check for Alpaca), `POST /api/bot/mode` (paper|live).
- **Paper ↔ Live toggle** on the account; when LIVE with a saved connection, the bot mirrors each paper
  trade to the exchange via `broker.place_order`. Alpaca adapter fully implemented (paper+live REST);
  Coinbase/Kraken/Binance.US return a clear "finalize on your stack" message (UNTESTED without keys).

## Kill switch (2026-07-27)
- Bot account gains `kill_switch_enabled` (default true), `kill_switch_pct` (default 20), `peak_value`.
  Each evaluation tracks peak total value; if total falls > pct below peak, the bot flattens the
  position (mirrors a live SELL when connected) and force-reverts to paper (`status=kill_switch`).
- `POST /api/bot/killswitch {enabled, pct}`. Frontend Bot tab shows an ARMED/OFF toggle + % selector.

## OUT OF SCOPE (different product)
- "Vibe / Menu Chain" Deno+Supabase POS subsystem and the POS→landing-page→AI-Phone-Agent goal are a
  SEPARATE product — not built here (this repo is Python/FastAPI+React trading). Needs its own workspace.
- **Live real-money execution**: NOT enabled. Requires user to choose an exchange (Coinbase/Kraken/
  Binance.US/Alpaca) and provide trade-scope API keys; then add a LiveBroker adapter behind a safety
  flag + kill switch. Bot is architected paper-first for a clean swap.
- **Math extraction / repo review**: BLOCKED — user has not yet provided repository links.
- Mixture of agents currently uses Emergent key (OpenAI/Anthropic/Gemini). OpenRouter/"Ornith" swap
  pending user's own key + model confirmation.

## Discord alerts (2026-08-06)
- `notify.py` (webhook POST + signal/digest embeds). Settings stored in `app_settings` (key "discord"),
  webhook Fernet-encrypted, returned masked. Endpoints: `GET/POST/DELETE /api/discord`, `POST /api/discord/test`.
- Auto-push hooked into `generate_digest` (daily digest) and `_bot_evaluate` (actionable non-HOLD signals,
  gated by enabled + events + min_confidence). Frontend DiscordCard in the Connect tab. Tested 100% (iteration_2).
- Delivery to a real channel needs the user's own webhook URL (external; graceful-failure path verified).

## Instrument groups + real index forecasting (2026-08-10)
- AssetSelector now renders group tabs (Crypto / Indices / Dow 30 / Stocks) derived from an
  `asset["group"]` field, keeping the 46-instrument list tidy; full-US-market search still spans all.
- Added real market indices (not just ETFs) to `market_data.ASSETS`, type "index":
  ^DJI (Dow Jones Industrial Average), ^GSPC (S&P 500), ^IXIC (Nasdaq Composite) — served via yfinance.
  Verified end-to-end: ^DJI candles + a real Kronos-mini forecast (median OHLC + p10/p90 bands).
  Indices get a distinct Landmark icon in the selector.

## Movers strip + Index/Agent Consensus card + Watchlist groups (2026-08-10)
- **MoversStrip** (under header): dark scrolling ticker of 24h % change across all 46 featured
  instruments (green/red), with a top gainer/loser badge; each pill click selects that instrument.
  Backed by new `GET /api/movers` (crypto via one Binance.US 24hr call, equities/indices via a
  batched yfinance daily download) with a ~5-min in-memory TTL cache. Refreshes every 5 min client-side.
- **AgentConsensusCard** (right column, below SignalCard): runs the Mixture-of-Agents
  (`POST /api/agents/analyze`) on the currently selected instrument — Momentum (gpt-5.4-mini),
  Risk Manager (claude-haiku-4-5), Contrarian (gemini-2.5-flash) + Orchestrator synthesis. Labeled
  "Market Consensus / top-down read" when an index is selected (^DJI/^GSPC/^IXIC), else "Agent Consensus".
  Uses light params (lookback 120, pred_len 12, samples 6) → ~18-25s. Verified on ^DJI.
- **Watchlist grouping**: watchlist rows now bucketed under Crypto / Indices / Dow 30 / Stocks
  headers (group looked up from the assets universe; unknown tickers default to Stocks).

## Backlog / Next
## Rebrand to MOOLA + Dow 30 built-in (2026-08-10)
- Renamed app UI/branding from "LOUIE" to **MOOLA** (header, browser tab title, Discord embed footers + test message).
- Expanded featured instrument universe (`market_data.ASSETS`) from 15 to 43: added index ETFs
  DIA (Dow Jones 30), QQQ (Nasdaq 100) alongside SPY, plus the full Dow Jones Industrial Average 30
  components (AMGN, AXP, BA, CAT, CRM, CSCO, CVX, DIS, GS, HD, HON, IBM, JNJ, JPM, KO, MCD, MMM, MRK,
  NKE, PG, SHW, TRV, UNH, V, VZ, WMT, etc.). Full US-market Yahoo search still covers any other ticker.
  Verified DIA pulls real candles via yfinance.

- P3: Email/push delivery of the daily digest (currently in-app only).
- P3: "Compare models" side-by-side view (mini vs small/base) on GPU.

## Chart brush + daily digest (2026-07-25)
- ForecastChart: added a recharts `<Brush>` for zoom/pan; default window focuses the
  most recent ~90 bars + the forecast region (chart re-keys when data changes).
- Daily digest: APScheduler `AsyncIOScheduler` cron job (DIGEST_HOUR_UTC, default 13:00)
  runs `generate_digest` — a Kronos batch scan of the watchlist (or featured fallback),
  stored in `db.digests` (one per day, upserted). Auto-generates on startup if missing.
- Endpoints: `GET /api/digest/latest`, `POST /api/digest/run` (manual). Frontend Digest
  tab (DigestPanel) shows generation time, universe, BUY/SELL counts, ranked table, and a
  Refresh-now button; rows link to the asset chart.

## Model selector + GPU gating (2026-07-18)
- `kronos_service` now has a `MODEL_ZOO` (mini/small/base) with per-model tokenizer,
  auto device detection (`cuda:0` if available else `cpu`), and a per-model cached
  `get_predictor(model_key)`. small/base are gated to GPU (`cpu_ok=False`).
- `GET /api/models` reports device, cuda flag, and each model's enabled state + reason.
- `model` field added to forecast/scan/backtest requests and threaded through inference
  and `run_backtest`; requesting a GPU-only model on CPU returns a clean 400 / job error.
- Frontend: model selector in ForecastControls (locked models greyed with tooltip),
  dynamic header badge showing active model + device.

## Multi-asset scan + backtest history (2026-07-18)
- `kronos_service.forecast_batch` + generalized `_ar_inference_paths` return per-series
  paths (num_series, sample_count, pred_len, feat) for true batched inference.
- `POST /api/scan` batch-forecasts up to 12 symbols (equal-length windows) and returns
  signals ranked by confidence × |expected move|. Frontend Scan tab (ScanPanel) scans the
  watchlist (or featured fallback); rows link to the asset chart.
- Completed backtests persist to `db.backtest_history`; `GET /api/backtest/history?symbol=`
  powers a per-symbol comparison table in BacktestPanel (T/top_p/horizon/anchors vs
  strategy/buy&hold/accuracy).

## Candlesticks (2026-07-18)
- ForecastChart now renders true OHLC candlesticks via a custom recharts Bar shape
  (maps [low,high] range to pixels, derives open/close). History candles are
  green(up)/red(down); Kronos forecast candles are hollow blue, shown alongside the
  p10–p90 confidence band and coarse-trend line. Tooltip shows full OHLC.

## Async Backtest (2026-07-18)
- `POST /api/backtest` now returns a `job_id` immediately and runs the walk-forward
  backtest as a background asyncio task (`BACKTEST_JOBS` in-memory store).
- `GET /api/backtest/{job_id}` returns status/progress/result for polling.
- `signals.run_backtest` accepts a `progress_cb(done, total)`.
- Frontend `BacktestPanel` polls every 2s, shows a progress bar, and allows deeper
  backtests (anchors 4/6/8/12, full user params — no 60s ingress cap). Verified a
  107s deep backtest completes successfully via polling.

## Draftbit unification (2026-09-09)
- Product split made explicit: this repo is the **Moola API + web console**; the **Draftbit build is the UI**.
  Draftbit talks to Moola over HTTPS JSON only. Full wiring guide: `draftbit/README.md`.
- Server hardening for a mobile client: `PORT`/`CORS_ORIGINS` env config, opt-in `MOOLA_API_KEY`
  gate (`x-api-key` or Bearer, timing-safe compare; `/health`, `/openapi.json`, `/` stay public),
  JSON 404 for unknown `/api` routes, JSON error handler, `dotenv` loaded.
- New endpoints: `GET /api/health`, `GET /api/openapi.json` (servers rewritten to answering host),
  `GET /api/mobile/overview` (bot + watchlist + movers + digest in one call for the Home screen).
- `draftbit/openapi.json` (OpenAPI 3.1, every route + schemas), `draftbit/custom-code/moolaApi.js`
  (dependency-free fetch client for Draftbit custom code: key header, timeouts, backtest polling,
  forecast→chart rows, copy-to-broker text), `scripts/smoke.mjs` (`npm run smoke`).
- Web build repaired: `src/App.jsx` + `src/index.css` were missing (Vite build failed). Replaced with
  a minimal API console (status, base URL to paste into Draftbit, endpoint catalogue). `date-fns`
  pinned to v3 to satisfy `react-day-picker@8` peer range so `npm install` resolves.
- `Dockerfile` + `.env.example` for a public deployment; the Draftbit service points at `<host>/api`.
- Not possible from the Claude Code web session: reading or editing the Draftbit project. Draftbit's
  hosts are blocked by the session network policy and no Draftbit connector exists. The Claude
  subscription connected in Draftbit → Settings → AI Providers runs Claude *inside* Draftbit, not
  the other way round. Section 5 of `draftbit/README.md` has the prompt for that thread.
- Agent skills added under `.claude/skills/` (2026-09-09): `moola-draftbit-integration` (authored here:
  the API contract as a skill, so the Claude thread inside Draftbit and any other assistant get the same
  rules) and `expo-data-fetching` (vendored MIT from expo/skills, reviewed, provenance recorded). Sourced
  via the user's fork of VoltAgent/awesome-agent-skills, which is an index of links, not skill files, and
  contains nothing Draftbit-specific.
- Follow-up (2026-09-09, session 2): `.env.example` had been swallowed by the `.env.*` gitignore rule and
  never reached the branch; un-ignored and committed. Synthetic candle fallback (used whenever Binance/Yahoo
  are unreachable) now anchors its walk to absolute interval bars over a fixed 1000-bar window and rescales
  to the baseline price, so `/candles` at any limit, `/forecast` history and `signal.current_price` agree
  (previously the tail price depended on the requested length, so the Asset screen's chart and signal
  card disagreed in any sandbox without market access). Verified: typecheck, build, `npm run smoke` 20/20
  against the production bundle. Not verified here: Docker image build (no daemon in the session
  sandbox) and a public HTTPS deploy (no host credentials available in the session).
