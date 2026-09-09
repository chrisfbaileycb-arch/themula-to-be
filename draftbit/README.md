# Wiring the Draftbit build to Moola

Moola is the backend (Express + Kronos engine + Mixture-of-Agents + paper bot).
The Draftbit project is the mobile/web UI. They become one product by pointing the
Draftbit app's REST service at Moola's `/api` and binding screens to the endpoints below.

Nothing in Draftbit needs to call Moola's code directly; everything goes over HTTPS JSON.

## 0. What has to exist first

| Piece | Where | Status |
|---|---|---|
| Moola API reachable on a public HTTPS URL | any Node host (Dockerfile in repo root) | you deploy it |
| `MOOLA_API_KEY` set on that host | host env vars | you generate it (`openssl rand -hex 32`) |
| Same key stored in Draftbit | Draftbit → Settings → Environment / Constants | you paste it |

Local dev works without a key: run `npm run dev`, open http://localhost:3000, and use the
Draftbit web preview against `http://localhost:3000/api` (CORS is open by default).

## 1. Draftbit service

Draftbit → your app → **Data & APIs** → **Add a REST service**

| Field | Value |
|---|---|
| Name | `Moola` |
| Base URL | `https://<your-host>/api` |
| Header | `x-api-key` → `{{MOOLA_API_KEY}}` (a Draftbit constant / env variable) |
| Header | `Content-Type` → `application/json` |

`GET /api/openapi.json` on the running server returns the full OpenAPI 3.1 document with
`servers` already set to that host. `draftbit/openapi.json` is the same document in the repo.

## 2. Endpoints to create on the service

| Draftbit endpoint name | Method | Path | Body / params | Bind to |
|---|---|---|---|---|
| Health | GET | `/health` | — | splash / settings status pill |
| Overview | GET | `/mobile/overview` | — | Home screen (one Fetch) |
| Assets | GET | `/assets` | — | asset picker (`assets[]`, `intervals[]`) |
| Search | GET | `/search?q={{q}}` | query `q` | search box |
| Movers | GET | `/movers` | — | movers strip (`movers[]`) |
| Candles | GET | `/candles?symbol={{symbol}}&interval={{interval}}&limit=300` | query | price chart |
| Forecast | POST | `/forecast` | `{symbol, interval, lookback, pred_len, sample_count}` | signal card + forecast overlay |
| AgentsAnalyze | POST | `/agents/analyze` | same as Forecast | agent votes + consensus |
| Scan | POST | `/scan` | `{symbols: [...], interval}` (≤12) | scanner list |
| BacktestStart | POST | `/backtest` | Forecast body + `eval_points` | returns `job_id` |
| BacktestStatus | GET | `/backtest/{{jobId}}` | path | poll every 2 s until `status == done` |
| BacktestHistory | GET | `/backtest/history?symbol={{symbol}}` | query | history table |
| Bot | GET | `/bot` | — | bot panel |
| BotStart / BotStop / BotStep | POST | `/bot/start` `/bot/stop` `/bot/step` | — | buttons |
| BotReset | POST | `/bot/reset` | `{initial}` | reset dialog |
| BotTrades | GET | `/bot/trades` | — | trade log |
| BotMode | POST | `/bot/mode` | `{mode: 'paper'|'live', exchange}` | paper/live toggle |
| KillSwitch | POST | `/bot/killswitch` | `{enabled, pct}` | kill-switch control |
| Watchlist | GET | `/watchlist` | — | watchlist |
| WatchlistAdd | POST | `/watchlist` | `{symbol, name}` | add button |
| WatchlistRemove | DELETE | `/watchlist/{{symbol}}` | path | swipe-to-remove |
| Exchanges | GET | `/exchanges` | — | connect screen (guides, fields) |
| Connections | GET/POST | `/connections` | `{exchange, credentials}` | connect screen |
| ConnectionDelete | DELETE | `/connections/{{exchange}}` | path | |
| ConnectionTest | POST | `/connections/{{exchange}}/test` | path | |
| Discord | GET/POST/DELETE | `/discord` | `{webhook_url, enabled, events, min_confidence}` | alerts screen |
| DiscordTest | POST | `/discord/test` | — | |
| Digest | GET / POST | `/digest/latest` / `/digest/run` | — | digest screen |

Every error is `{ "detail": "..." }` with a 4xx/5xx status. A 401 means the key header is
missing or wrong.

## 3. Screen map for the existing build

| Draftbit screen | Primary data | Notes |
|---|---|---|
| Home | `Overview` | `bot.progress_pct` drives the vault progress bar; `movers[]` the ticker strip; `watchlist[]` the list; `digest` may be `null`. |
| Asset detail | `Candles` then `Forecast` | Render `history[]` as the price line, `forecast.median.close[]` as the dashed forecast, `close_p10[]`/`close_p90[]` as the band. `signal` fills the BUY/SELL/HOLD card. |
| Agents | `AgentsAnalyze` | `agents[]` (3 votes) + `consensus`. |
| Bot | `Bot`, `BotTrades` + action endpoints | Re-fetch `Bot` after any action. |
| Backtest | `BacktestStart` → poll `BacktestStatus` | Use `runBacktestAndWait` from the custom-code file instead of hand-rolling polling. |
| Watchlist | `Watchlist` + add/remove | |
| Connect / Alerts | `Exchanges`, `Connections`, `Discord` | Credentials are never returned; only masked tails. |

Design tokens for the UI live in `design_guidelines.json` (Manrope for UI, JetBrains Mono for
numbers, green `#059669` / red `#DC2626` only for signal state, 1 px gray borders, no shadows).

## 4. Custom code file

`draftbit/custom-code/moolaApi.js` is a dependency-free fetch client for Draftbit's
**Custom Code → Files**. It wraps every endpoint, adds the key header, times out long calls,
polls backtests, flattens forecasts into chart rows, and formats the copy-to-broker text.

## 5. Prompt for the Draftbit-side Claude Code thread

Draftbit runs Claude Code threads inside the app sandbox on your connected Claude plan.
Paste this into a thread in the Draftbit project to have it do the wiring:

> Connect this app to the Moola API. Read `draftbit/README.md` and `draftbit/openapi.json`
> from https://github.com/chrisfbaileycb-arch/themula-to-be (branch `main` once PR #1 is merged;
> until then branch `claude/mullah-draft-bit-unify-5a82tt`). Create a REST
> service named Moola with base URL `<YOUR_HOST>/api` and an `x-api-key` header bound to a
> `MOOLA_API_KEY` constant. Create the endpoints listed in section 2. Add
> `draftbit/custom-code/moolaApi.js` as a custom code file. Bind the Home screen to
> `/mobile/overview`, the asset detail screen to `/candles` + `/forecast`, the Bot screen to
> `/bot` and `/bot/trades`, and the Backtest screen to `runBacktestAndWait`. Keep the existing
> visual design; only add data bindings.

## 6. Agent skills that travel with the repo

`.claude/skills/` is picked up automatically by Claude Code (and by the Claude thread inside
Draftbit once it clones this repo). Other assistants read the same folders from the paths listed in
the awesome-agent-skills index (`.cursor/skills/`, `.agents/skills/`, and so on).

| Skill | Source | Purpose |
|---|---|---|
| `moola-draftbit-integration` | this repo | The Moola contract: auth header, base URL, screen→endpoint map, shapes, display rules |
| `expo-data-fetching` | [expo/skills](https://github.com/expo/skills) (MIT, vendored, see `PROVENANCE.md`) | The client-side pattern the Draftbit/Expo app should follow when calling Moola |

Worth installing on the Draftbit side but not vendored (large, profiling-oriented):
[callstackincubator/react-native-best-practices](https://github.com/callstackincubator/agent-skills)
for FPS, list virtualization and bundle size once the screens exist.

Both came from the curated index at
[chrisfbaileycb-arch/awesome-agent-skills](https://github.com/chrisfbaileycb-arch/awesome-agent-skills).
Nothing in that index targets Draftbit directly; Draftbit exports Expo, so the Expo skills apply.

## 7. Verify

```
MOOLA_BASE_URL=https://<your-host>/api MOOLA_API_KEY=<key> npm run smoke
```

runs 20+ live checks (auth gate, forecast, agents, backtest polling, watchlist CRUD, 404 shape).
