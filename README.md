# MOOLA · The AI Trading Platform

Kronos multi-path forecasts, BUY/SELL/HOLD signals, Mixture-of-Agents consensus, walk-forward
backtests, and a paper-trading bot with a vault rule and kill switch. This repository is the
**API + web console**; the product UI is the Draftbit build, wired per
[`draftbit/README.md`](draftbit/README.md).

## Run locally

```
cp .env.example .env      # optional; everything has a default
npm install
npm run dev               # API + Vite dev server on http://localhost:3000
```

`npm run build && npm start` serves the built console from `dist/` (set `NODE_ENV=production`).
`npm run typecheck` runs the TypeScript check. `npm run smoke` hits a running API end to end.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Listen port |
| `MOOLA_API_KEY` | empty (open) | When set, every `/api` route except `/health`, `/openapi.json` and `/` requires `x-api-key` or `Authorization: Bearer`. Set this on any public deployment. |
| `CORS_ORIGINS` | `*` | Comma-separated browser origin allowlist |
| `GEMINI_API_KEY` | empty | Enables the Gemini-backed agent panel; otherwise the quantitative fallback runs |
| `NODE_ENV` | `development` | `production` serves `dist/` |

## Deploy

`Dockerfile` builds a production image (`node dist/server.cjs`). Any container host works;
inject `PORT`, `MOOLA_API_KEY`, and optionally `GEMINI_API_KEY`. The public URL plus `/api`
is what the Draftbit service points at. `GET /api/openapi.json` documents every route.

## Layout

```
server.ts            Express app: routes, auth gate, health, OpenAPI, mobile overview
server/              marketData (Binance/Yahoo + fallback), kronosEngine, agentConsensus, stateStore
src/                 Web console (React + Tailwind); src/lib/api.js is the browser client
draftbit/            OpenAPI doc, Draftbit wiring guide, custom-code client
scripts/smoke.mjs    End-to-end API checks
memory/PRD.md        Product history and decisions
```

State is in-memory (watchlist, bot, connections, digests) and resets on restart.

Not financial advice. Paper trading by default; live routing requires exchange keys entered in-app.
