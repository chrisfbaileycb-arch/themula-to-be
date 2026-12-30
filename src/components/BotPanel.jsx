import React, { useState, useEffect } from "react";
import { StepForward, RotateCcw, ShieldAlert, Loader2, FileCheck2 } from "lucide-react";
import { toast } from "sonner";
import {
  getBot,
  getBotTrades,
  botStep,
  botReset,
  setKillSwitch,
  getDrafts,
} from "@/lib/api";
import { formatCurrency, formatDateTime, signalColorClass } from "@/lib/format";
import StagedDraftCard from "@/components/StagedDraftCard";

export default function BotPanel({
  connections = [],
  manualBrokerMode = false,
  onBillingUpdated,
  onCreditExhausted,
}) {
  const [botState, setBotState] = useState(null);
  const [trades, setTrades] = useState([]);
  const [drafts, setDrafts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    try {
      const [b, t, d] = await Promise.all([getBot(), getBotTrades(), getDrafts()]);
      setBotState(b);
      setTrades(t.trades || []);
      setDrafts(d.drafts || []);
    } catch {
      toast.error("Failed to load staged drafts and paper simulator");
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
      const res = await fn();
      if (res?.billing && onBillingUpdated) onBillingUpdated(res.billing);
      await refresh();
      if (successMsg) toast.success(successMsg);
    } catch (err) {
      if (err?.response?.status === 402 || err?.response?.data?.code === "CREDIT_EXHAUSTED") {
        if (err?.response?.data?.billing && onBillingUpdated) {
          onBillingUpdated(err.response.data.billing);
        }
        toast.error("AI API credit hard stop reached ($0.00 remaining)");
        if (onCreditExhausted) onCreditExhausted();
      } else {
        toast.error(err?.response?.data?.detail || "Action failed");
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading || !botState) {
    return (
      <div className="border border-gray-200 bg-white p-10 text-center text-xs font-mono text-gray-500">
        Loading Staged Trade Drafts &amp; Paper Simulator…
      </div>
    );
  }

  const acc = botState.account;
  const totalVal = botState.total_value ?? acc.cash + acc.vault;
  const progressPct = Math.min(100, Math.max(0, (totalVal / acc.target) * 100));

  return (
    <div className="space-y-6" data-testid="bot-panel">
      {/* Staged Trade Drafts Queue (Mode 1: Draft & Verify) */}
      <div className="border border-gray-200 bg-white">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-slate-900" />
            <div>
              <h2 className="text-base font-semibold text-gray-950">
                Staged Trade Drafts — User-Approved Execution Queue
              </h2>
              <p className="text-xs text-gray-500">
                Generated from Kronos + 3-agent research outputs. Drafts never execute automatically without your explicit confirmation.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono text-gray-500">{drafts.length} drafts</span>
        </div>

        <div className="p-5">
          {drafts.length === 0 ? (
            <div className="py-6 text-center text-xs text-gray-500">
              No staged trade drafts yet. Run 3-agent consensus on the Chart tab to generate a pre-filled Order Ticket JSON for your review.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {drafts.slice(0, 6).map((draft) => (
                <StagedDraftCard
                  key={draft.id}
                  draft={draft}
                  connections={connections}
                  manualBrokerMode={manualBrokerMode}
                  onUpdated={(updated) =>
                    setDrafts((prev) => prev.map((d) => (d.id === updated.id ? updated : d)))
                  }
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Paper Strategy Simulator */}
      <div className="border border-gray-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-gray-900">
              Paper Research Simulator · <span className="font-mono">{acc.symbol}</span>
            </h2>
            <span className="text-xs font-mono uppercase tracking-wider text-gray-600">
              PAPER ONLY · MANUAL STEP
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Simulate paper bankroll rules ($200 reserve sweep per $500 cash milestone + drawdown guard) step by step for research evaluation. No live funds are traded here.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => runAction(botStep, "Paper evaluation step completed")}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 transition-colors"
            data-testid="bot-step-btn"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <StepForward className="w-3.5 h-3.5" />}
            <span>Run Paper Step ($0.50 credit)</span>
          </button>

          <button
            type="button"
            onClick={() => runAction(() => botReset(100), "Paper simulator reset to $100")}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-gray-200 text-gray-600 text-xs font-medium rounded-sm hover:bg-gray-100 transition-colors"
            data-testid="bot-reset-btn"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset $100</span>
          </button>
        </div>
      </div>

      {/* Paper KPI Strip */}
      <div className="border border-gray-200 bg-white">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-gray-200 font-mono tabular-nums">
          <div className="p-5">
            <div className="text-xs font-sans text-gray-500">Paper Trading Equity</div>
            <div className="text-2xl font-bold text-gray-900 mt-1">
              {formatCurrency(botState.equity)}
            </div>
            <div className="text-[11px] text-gray-500 mt-1">
              Cash {formatCurrency(acc.cash)} · {acc.position ? `Long ${acc.position.qty} ${acc.symbol}` : "Flat"}
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-sans text-gray-500">Paper Reserve Vault</div>
            <div className="text-2xl font-bold text-emerald-700 mt-1">
              {formatCurrency(acc.vault)}
            </div>
            <div className="text-[11px] text-gray-500 mt-1">
              Next $200 sweep at {formatCurrency(acc.next_threshold)}
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-sans text-gray-500">Simulated Total Value</div>
            <div className="text-2xl font-bold text-gray-900 mt-1">
              {formatCurrency(totalVal)}
            </div>
            <div className="text-[11px] text-gray-500 mt-1">
              Peak {formatCurrency(acc.peak_value)} · Live {acc.symbol} {formatCurrency(botState.price)}
            </div>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between text-xs font-sans text-gray-500">
              <span>Drawdown Guard</span>
              <ShieldAlert className="w-3.5 h-3.5 text-gray-500" />
            </div>
            <div className="flex items-center gap-2 mt-2">
              <button
                type="button"
                onClick={() =>
                  runAction(
                    () => setKillSwitch(!acc.kill_switch_enabled, acc.kill_switch_pct),
                    `Drawdown guard ${!acc.kill_switch_enabled ? "armed" : "off"}`,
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
                    `Drawdown guard set to -${e.target.value}%`,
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

        <div className="px-5 py-3.5 border-t border-gray-200 bg-gray-50/70">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1.5">
            <span className="text-gray-600">Paper Milestone Benchmark ({formatCurrency(acc.target)})</span>
            <span className="font-semibold text-gray-900">{progressPct.toFixed(1)}%</span>
          </div>
          <div className="h-2 bg-gray-200 w-full overflow-hidden">
            <div className="h-full bg-slate-900" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </div>

      {/* Simulation Log */}
      <div className="border border-gray-200 bg-white">
        <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500">
            Paper Evaluation Log
          </h3>
          <span className="text-xs font-mono text-gray-400">{trades.length} entries</span>
        </div>

        {trades.length === 0 ? (
          <div className="p-6 text-xs text-gray-500">
            No paper evaluation steps logged yet. Click &ldquo;Run Paper Step&rdquo; above to log a simulated research cycle.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                  <th className="py-2.5 px-4 font-semibold">Research Output</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Price</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Paper Fill</th>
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
