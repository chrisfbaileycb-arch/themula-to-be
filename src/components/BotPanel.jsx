import React, { useState, useEffect } from "react";
import { Play, Square, StepForward, RotateCcw, ShieldAlert, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  getBot,
  getBotTrades,
  botStart,
  botStop,
  botStep,
  botReset,
  setKillSwitch,
} from "@/lib/api";
import { formatCurrency, formatDateTime, signalColorClass } from "@/lib/format";

export default function BotPanel() {
  const [botState, setBotState] = useState(null);
  const [trades, setTrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    try {
      const [b, t] = await Promise.all([getBot(), getBotTrades()]);
      setBotState(b);
      setTrades(t.trades || []);
    } catch {
      toast.error("Failed to load bot status");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const runAction = async (fn, successMsg) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
      if (successMsg) toast.success(successMsg);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Action failed");
    } finally {
      setBusy(false);
    }
  };

  if (loading || !botState) {
    return (
      <div className="border border-gray-200 bg-white p-10 text-center text-xs font-mono text-gray-500">
        Loading autonomous bankroll bot…
      </div>
    );
  }

  const acc = botState.account;
  const totalVal = botState.total_value ?? acc.cash + acc.vault;
  const progressPct = Math.min(100, Math.max(0, (totalVal / acc.target) * 100));

  return (
    <div className="space-y-6" data-testid="bot-panel">
      {/* Header & Controls */}
      <div className="border border-gray-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-gray-900">
              Autonomous Bankroll Bot · <span className="font-mono">{acc.symbol}</span>
            </h2>
            <span className="text-xs font-mono uppercase tracking-wider text-gray-600">
              {acc.trading_mode.toUpperCase()} · {acc.status.replace("_", " ").toUpperCase()}
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Kronos forecast + Mixture-of-Agents consensus drive entries/exits. Vault rule sweeps $200 into reserve at every $500 cash milestone toward the {formatCurrency(acc.target)} target.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {acc.status === "running" ? (
            <button
              type="button"
              onClick={() => runAction(botStop, "Bot stopped")}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-red-300 bg-red-50 text-red-700 text-xs font-semibold rounded-sm hover:bg-red-100 transition-colors"
              data-testid="bot-stop-btn"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => runAction(botStart, "Bot started")}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 transition-colors"
              data-testid="bot-start-btn"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start Bot</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => runAction(botStep, "Evaluation step completed")}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-gray-300 bg-white text-gray-800 text-xs font-semibold rounded-sm hover:bg-gray-100 transition-colors"
            data-testid="bot-step-btn"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <StepForward className="w-3.5 h-3.5" />}
            <span>Evaluate Step</span>
          </button>

          <button
            type="button"
            onClick={() => runAction(() => botReset(100), "Paper account reset to $100")}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-gray-200 text-gray-600 text-xs font-medium rounded-sm hover:bg-gray-100 transition-colors"
            data-testid="bot-reset-btn"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset $100</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="border border-gray-200 bg-white">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-gray-200 font-mono tabular-nums">
          <div className="p-5">
            <div className="text-xs font-sans text-gray-500">Active Trading Equity</div>
            <div className="text-2xl font-bold text-gray-900 mt-1">
              {formatCurrency(botState.equity)}
            </div>
            <div className="text-[11px] text-gray-500 mt-1">
              Cash {formatCurrency(acc.cash)} · {acc.position ? `Long ${acc.position.qty} ${acc.symbol}` : "Flat"}
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-sans text-gray-500">Locked Reserve Vault</div>
            <div className="text-2xl font-bold text-emerald-700 mt-1">
              {formatCurrency(acc.vault)}
            </div>
            <div className="text-[11px] text-gray-500 mt-1">
              Next $200 sweep at {formatCurrency(acc.next_threshold)}
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-sans text-gray-500">Total Account Value</div>
            <div className="text-2xl font-bold text-gray-900 mt-1">
              {formatCurrency(totalVal)}
            </div>
            <div className="text-[11px] text-gray-500 mt-1">
              Peak {formatCurrency(acc.peak_value)} · Live {acc.symbol} {formatCurrency(botState.price)}
            </div>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between text-xs font-sans text-gray-500">
              <span>Drawdown Kill Switch</span>
              <ShieldAlert className="w-3.5 h-3.5 text-gray-500" />
            </div>
            <div className="flex items-center gap-2 mt-2">
              <button
                type="button"
                onClick={() =>
                  runAction(
                    () => setKillSwitch(!acc.kill_switch_enabled, acc.kill_switch_pct),
                    `Kill switch ${!acc.kill_switch_enabled ? "armed" : "disabled"}`,
                  )
                }
                className={`px-2.5 py-1 text-xs font-semibold rounded-sm border transition-colors ${
                  acc.kill_switch_enabled
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-gray-100 text-gray-600 border-gray-300"
                }`}
                data-testid="killswitch-toggle-btn"
              >
                {acc.kill_switch_enabled ? "ARMED" : "OFF"}
              </button>
              <select
                value={acc.kill_switch_pct}
                onChange={(e) =>
                  runAction(
                    () => setKillSwitch(acc.kill_switch_enabled, Number(e.target.value)),
                    `Kill switch drawdown set to ${e.target.value}%`,
                  )
                }
                className="px-2 py-1 text-xs font-mono border border-gray-300 bg-white rounded-sm"
                data-testid="killswitch-pct-select"
              >
                {[10, 15, 20, 25, 30].map((p) => (
                  <option key={p} value={p}>
                    -{p}% max
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Target Progress Bar */}
        <div className="px-5 py-3.5 border-t border-gray-200 bg-gray-50/70">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1.5">
            <span className="text-gray-600">Progress to {formatCurrency(acc.target)} Target</span>
            <span className="font-semibold text-gray-900">{progressPct.toFixed(1)}%</span>
          </div>
          <div className="h-2 bg-gray-200 w-full overflow-hidden">
            <div className="h-full bg-slate-900" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </div>

      {/* Latest Orchestrator Consensus */}
      {acc.last_consensus && (
        <div className="border border-gray-200 bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500">
              Latest Bot Evaluation
            </h3>
            <span className="text-xs font-mono text-gray-400">
              {formatDateTime(acc.last_eval_at)}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-gray-50 border border-gray-200">
              <div className="text-[11px] text-gray-500 uppercase tracking-wider">Orchestrator</div>
              <div className={`font-mono text-xl font-bold mt-1 ${signalColorClass(acc.last_consensus.action)}`}>
                {acc.last_consensus.action} ({acc.last_consensus.confidence}%)
              </div>
              <p className="text-xs text-gray-600 mt-2 leading-relaxed">
                {acc.last_consensus.rationale}
              </p>
            </div>

            {(acc.last_agents || []).map((a) => (
              <div key={a.name} className="p-4 border border-gray-200 bg-white">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-900">{a.name}</span>
                  <span className={`font-mono text-xs font-bold ${signalColorClass(a.stance)}`}>
                    {a.stance} {a.confidence}%
                  </span>
                </div>
                <div className="text-[11px] font-mono text-gray-400 mt-0.5">{a.model}</div>
                <p className="text-xs text-gray-600 mt-2 leading-relaxed">{a.rationale}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Trade Log */}
      <div className="border border-gray-200 bg-white">
        <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500">
            Evaluation &amp; Trade Log
          </h3>
          <span className="text-xs font-mono text-gray-400">{trades.length} entries</span>
        </div>

        {trades.length === 0 ? (
          <div className="p-6 text-xs text-gray-500">
            No bot evaluations logged yet. Click &ldquo;Evaluate Step&rdquo; to run a live Kronos + MoA cycle.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                  <th className="py-2.5 px-4 font-semibold">Decision</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Price</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Execution</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Equity After</th>
                  <th className="py-2.5 px-4 font-semibold">Rationale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-mono tabular-nums">
                {trades.map((tr) => (
                  <tr key={tr.id} className="hover:bg-gray-50">
                    <td className="py-2.5 px-4 text-gray-500 whitespace-nowrap">
                      {formatDateTime(tr.created_at)}
                    </td>
                    <td className={`py-2.5 px-4 font-bold whitespace-nowrap ${signalColorClass(tr.action)}`}>
                      {tr.action} ({tr.confidence}%)
                    </td>
                    <td className="py-2.5 px-4 text-right text-gray-900">
                      {formatCurrency(tr.price)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {tr.trade ? (
                        <span className="font-semibold text-gray-900">
                          {tr.trade.side} {tr.trade.qty}
                        </span>
                      ) : (
                        <span className="text-gray-400">No fill</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right text-gray-900">
                      {formatCurrency(tr.equity_after)}
                    </td>
                    <td className="py-2.5 px-4 font-sans text-gray-600 max-w-md truncate">
                      {tr.rationale}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
