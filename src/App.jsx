import React from "react";
import { useQuery } from "@tanstack/react-query";
import { getHealth, getMobileOverview, API } from "./lib/api";

// Minimal web console for the Moola API. The full product UI lives in the
// Draftbit build (see /draftbit/README.md); this page exists so the web
// origin still serves something useful: live API status, the base URL to
// paste into Draftbit, and the endpoint catalogue.

const ENDPOINTS = [
  ["GET", "/api/health", "Liveness + whether an API key is required"],
  ["GET", "/api/mobile/overview", "Home screen payload: bot, watchlist, movers, digest"],
  ["GET", "/api/assets", "Featured instruments + supported intervals"],
  ["GET", "/api/search?q=", "Ticker search"],
  ["GET", "/api/movers", "24h movers strip"],
  ["GET", "/api/candles?symbol=&interval=&limit=", "OHLCV history"],
  ["POST", "/api/forecast", "Kronos forecast + BUY/SELL/HOLD signal"],
  ["POST", "/api/agents/analyze", "Mixture-of-Agents consensus"],
  ["POST", "/api/scan", "Batch forecast up to 12 symbols"],
  ["POST", "/api/backtest", "Start async walk-forward backtest (poll by job_id)"],
  ["GET", "/api/bot", "Autonomous bot account"],
  ["POST", "/api/bot/{start|stop|step|reset}", "Bot controls"],
  ["GET", "/api/watchlist", "Watchlist (POST to add, DELETE /:symbol to remove)"],
  ["GET", "/api/openapi.json", "Full OpenAPI 3.1 document"],
];

function Stat({ label, value, mono = true }) {
  return (
    <div className="border border-gray-200 bg-white p-6">
      <div className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-500">{label}</div>
      <div className={`mt-2 text-2xl text-gray-900 ${mono ? "font-mono" : ""}`}>{value}</div>
    </div>
  );
}

export default function App() {
  const health = useQuery({ queryKey: ["health"], queryFn: getHealth, refetchInterval: 30_000 });
  const overview = useQuery({ queryKey: ["overview"], queryFn: getMobileOverview, retry: false });
  const baseUrl = `${window.location.origin}${API}`;
  const bot = overview.data?.bot;

  return (
    <div className="min-h-screen bg-white">
      <div className="border-b border-yellow-200 bg-yellow-50 px-4 py-2 text-center text-xs text-yellow-800">
        Not financial advice · Mixed live performance · Paper trading by default
      </div>
      <div className="mx-auto max-w-6xl p-4 lg:p-6">
        <header className="mb-6 flex flex-wrap items-baseline justify-between gap-4 border-b border-gray-200 pb-4">
          <h1 className="text-3xl font-light tracking-tight text-gray-900 md:text-4xl">
            MOOLA <span className="text-gray-400">· API console</span>
          </h1>
          <span
            data-testid="health-badge"
            className={`font-mono text-xs uppercase tracking-widest ${
              health.isError ? "text-red-600" : health.data?.ok ? "text-emerald-600" : "text-gray-400"
            }`}
          >
            {health.isError ? "api down" : health.data?.ok ? "api live" : "checking"}
          </span>
        </header>

        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Stat label="Base URL for Draftbit" value={<span className="break-all text-base">{baseUrl}</span>} />
          <Stat label="Auth" value={health.data ? (health.data.auth_required ? "x-api-key" : "open") : "—"} />
          <Stat label="Consensus engine" value={health.data?.llm_consensus ?? "—"} />
        </section>

        {bot && (
          <section className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-4">
            <Stat label="Bot status" value={bot.status} />
            <Stat label="Equity" value={`$${bot.equity}`} />
            <Stat label="Vault" value={`$${bot.vault}`} />
            <Stat label="Progress to target" value={`${bot.progress_pct}%`} />
          </section>
        )}
        {overview.isError && (
          <p className="mt-4 text-sm text-gray-600">
            Overview is locked: this deployment requires an API key. The Draftbit build sends it in the
            <span className="font-mono"> x-api-key</span> header.
          </p>
        )}

        <section className="mt-8">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-500">Endpoints</h2>
          <div className="mt-2 overflow-x-auto border border-gray-200">
            <table className="w-full text-left text-sm">
              <tbody>
                {ENDPOINTS.map(([method, route, desc]) => (
                  <tr key={route} className="border-b border-gray-100 last:border-0 hover:bg-gray-100">
                    <td className="px-4 py-2 font-mono text-xs font-semibold text-gray-900">{method}</td>
                    <td className="px-4 py-2 font-mono text-xs text-gray-900">{route}</td>
                    <td className="px-4 py-2 text-gray-600">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm text-gray-600">
            Wiring guide for the Draftbit app: <span className="font-mono">draftbit/README.md</span> in the repo.
          </p>
        </section>
      </div>
    </div>
  );
}
