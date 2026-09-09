---
name: moola-draftbit-integration
description: Use when wiring the Draftbit/Expo mobile build to the Moola trading API, adding a screen that reads or writes Moola data, or debugging a 401/404/timeout between the app and the API. Covers the auth header, base URL config, endpoint→screen mapping, long-running calls (forecast, agents, backtest), and the response shapes.
license: MIT
---

# Moola ↔ Draftbit integration

Moola (this repo) is the API. The Draftbit project is the UI. They talk over HTTPS JSON only.
Full endpoint catalogue: `draftbit/openapi.json` (or `GET /api/openapi.json` on a running server).
Human-readable wiring guide: `draftbit/README.md`. Ready-made client: `draftbit/custom-code/moolaApi.js`.

## Non-negotiables

1. **Base URL** is `https://<host>/api`. In Expo code read it from `EXPO_PUBLIC_MOOLA_API_URL`;
   in Draftbit use a constant / environment variable bound to the REST service's base URL.
2. **Auth** is a shared secret in the `x-api-key` header (Bearer also accepted). Store it with
   `expo-secure-store` on device, never in `EXPO_PUBLIC_*`. Draftbit: bind the service header to a
   secret variable. A 401 means the header is missing or wrong; `/health` reports `auth_required`.
3. **Every error is `{ "detail": string }`** with a 4xx/5xx status. Surface `detail` to the user.
4. **Long calls need a timeout ≥ 60 s** and a loading state: `/forecast` and `/agents/analyze`
   take 1–25 s depending on `sample_count`; `/backtest` is async (poll `GET /backtest/{job_id}`
   every 2 s until `status` is `done` or `error`). Never fire these on every keystroke.
5. **One home-screen call**: `GET /mobile/overview` returns bot, watchlist, movers, digest and
   recent forecasts. Do not fan out five requests for the Home screen.
6. **Signals are advisory**. BUY/SELL/HOLD copy must sit next to the disclaimer text; the app
   never places orders itself. Live routing happens server-side only after the user saves exchange
   keys in the Connect screen.

## Screen → endpoint map

| Screen | Read | Write |
|---|---|---|
| Home | `/mobile/overview` | — |
| Asset detail | `/candles?symbol&interval&limit`, then `POST /forecast` | `POST /watchlist` |
| Agents | `POST /agents/analyze` | — |
| Scanner | `POST /scan` (≤ 12 symbols) | — |
| Backtest | `POST /backtest` → poll `/backtest/{id}`; `/backtest/history?symbol` | — |
| Bot | `/bot`, `/bot/trades` | `/bot/start` `/bot/stop` `/bot/step` `/bot/reset` `/bot/mode` `/bot/killswitch` |
| Watchlist | `/watchlist` | `POST /watchlist`, `DELETE /watchlist/{symbol}` |
| Connect | `/exchanges`, `/connections` | `POST /connections`, `DELETE /connections/{ex}`, `POST /connections/{ex}/test` |
| Alerts | `/discord` | `POST /discord`, `DELETE /discord`, `POST /discord/test` |
| Digest | `/digest/latest` | `POST /digest/run` |

Re-fetch `/bot` (or `/mobile/overview`) after any bot write; re-fetch `/watchlist` after add/remove.

## Shapes you will bind most

- `signal`: `{ action, confidence, expected_change_pct, current_price, target_price, horizon_low, horizon_high }`
- `forecast`: `{ timestamps[], median.close[], close_p10[], close_p90[] }` — chart median as the
  dashed line, p10/p90 as the band. `forecastToSeries()` in `moolaApi.js` flattens history +
  forecast into one row array for a list or chart component.
- `agents[]`: `{ name, model, stance, confidence, rationale }` ×3, plus `consensus` with the same
  fields as a signal minus prices.
- `bot` (from overview): `{ status, trading_mode, cash, vault, equity, total_value, target, progress_pct, last_consensus }`.

## Display rules (from `design_guidelines.json`)

Manrope for UI text, JetBrains Mono for every number, ticker and price. Green `#059669` and red
`#DC2626` only for BUY/SELL or positive/negative change; grey `#6B7280` for HOLD. 1 px grey borders,
no drop shadows, sharp corners. The disclaimer banner is always visible at the top.

## Client pattern

Follow the `expo-data-fetching` skill (vendored in `.claude/skills/`): React Query with a 60 s
`staleTime` for market data, `isFetching` for background refresh, cached data kept visible when a
refresh fails, `RefreshControl` for pull-to-refresh, and four designed states per screen
(loading, error, empty, content). `movers` and `digest` can legitimately be empty/null.

## Verify

`npm run smoke` against the deployed base URL with `MOOLA_API_KEY` set exercises every endpoint
the app depends on, including the 401 path and backtest polling.
