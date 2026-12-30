import React, { useState, useEffect, useRef } from "react";
import { Play, Loader2, CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { postBacktest, getBacktest, getBacktestHistory } from "@/lib/api";
import { formatCurrency, formatPct, formatDateTime, signalColorClass } from "@/lib/format";

const ANCHOR_OPTIONS = [4, 6, 8, 12];

export default function BacktestPanel({ symbol, interval, params }) {
  const [evalPoints, setEvalPoints] = useState(6);
  const [job, setJob] = useState(null);
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState([]);
  const pollRef = useRef(null);

  const loadHistory = async () => {
    try {
      const res = await getBacktestHistory(symbol);
      setHistory(res.history || []);
    } catch {
      setHistory([]);
    }
  };

  useEffect(() => {
    loadHistory();
    setJob(null);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [symbol]);

  const startBacktest = async () => {
    if (pollRef.current) clearInterval(pollRef.current);
    setRunning(true);
    try {
      const started = await postBacktest({
        symbol,
        interval,
        lookback: Math.min(params.lookback, 200),
        pred_len: params.pred_len,
        T: params.T,
        top_p: params.top_p,
        sample_count: Math.min(params.sample_count, 8),
        threshold_pct: params.threshold_pct,
        eval_points: evalPoints,
        model: params.model,
      });

      setJob({
        job_id: started.job_id,
        status: "running",
        progress: 0,
        total: started.total || evalPoints,
        result: null,
      });

      pollRef.current = setInterval(async () => {
        try {
          const status = await getBacktest(started.job_id);
          setJob(status);
          if (status.status === "done") {
            clearInterval(pollRef.current);
            setRunning(false);
            toast.success(`Backtest completed for ${symbol}`);
            loadHistory();
          } else if (status.status === "error") {
            clearInterval(pollRef.current);
            setRunning(false);
            toast.error(status.error || "Backtest failed");
          }
        } catch {
          clearInterval(pollRef.current);
          setRunning(false);
        }
      }, 1200);
    } catch (err) {
      setRunning(false);
      toast.error(err?.response?.data?.detail || "Could not start backtest");
    }
  };

  const result = job?.result;
  const pctDone = job?.total ? Math.round((job.progress / job.total) * 100) : 0;

  return (
    <div className="space-y-6" data-testid="backtest-panel">
      {/* Configuration Header */}
      <div className="border border-gray-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              Walk-Forward Backtest · <span className="font-mono">{symbol}</span>
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Evaluates Kronos forecasts across historical rolling windows against Buy &amp; Hold ({interval} interval, horizon {params.pred_len} bars, threshold ±{params.threshold_pct}%).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center border border-gray-200 bg-gray-50 p-0.5">
              {ANCHOR_OPTIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setEvalPoints(n)}
                  disabled={running}
                  className={`px-3 py-1.5 text-xs font-mono transition-colors ${
                    evalPoints === n
                      ? "bg-slate-900 text-white font-semibold"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                  data-testid={`backtest-anchors-${n}`}
                >
                  {n} anchors
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={startBacktest}
              disabled={running}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
              data-testid="run-backtest-btn"
            >
              {running ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Running ({job?.progress || 0}/{job?.total || evalPoints})</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Run Backtest</span>
                </>
              )}
            </button>
          </div>
        </div>

        {running && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs font-mono text-gray-600 mb-1.5">
              <span>Evaluating historical anchor windows…</span>
              <span>{pctDone}%</span>
            </div>
            <div className="h-2 bg-gray-100 w-full overflow-hidden">
              <div
                className="h-full bg-slate-900 transition-all duration-300"
                style={{ width: `${pctDone}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Results Summary + Trades Table */}
      {result && (
        <div className="border border-gray-200 bg-white">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-gray-200 border-b border-gray-200 font-mono tabular-nums">
            <div className="p-5">
              <div className="text-xs font-sans text-gray-500">Strategy Return</div>
              <div
                className={`text-2xl font-bold mt-1 ${
                  result.strategy_return_pct >= 0 ? "text-emerald-700" : "text-red-600"
                }`}
              >
                {formatPct(result.strategy_return_pct)}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs font-sans text-gray-500">Buy &amp; Hold Return</div>
              <div
                className={`text-2xl font-bold mt-1 ${
                  result.buy_hold_return_pct >= 0 ? "text-emerald-700" : "text-red-600"
                }`}
              >
                {formatPct(result.buy_hold_return_pct)}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs font-sans text-gray-500">Directional Accuracy</div>
              <div className="text-2xl font-bold text-gray-900 mt-1">
                {result.directional_accuracy_pct}%
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs font-sans text-gray-500">Active Trades</div>
              <div className="text-2xl font-bold text-gray-900 mt-1">
                {result.num_trades} / {result.eval_points}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Anchor Time</th>
                  <th className="py-3 px-4 font-semibold">Signal</th>
                  <th className="py-3 px-4 font-semibold text-right">Entry</th>
                  <th className="py-3 px-4 font-semibold text-right">Realised Exit</th>
                  <th className="py-3 px-4 font-semibold text-right">Predicted</th>
                  <th className="py-3 px-4 font-semibold text-right">Realised</th>
                  <th className="py-3 px-4 font-semibold text-right">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-mono tabular-nums">
                {(result.trades || []).map((t, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="py-2.5 px-4 text-gray-600">{formatDateTime(t.timestamp)}</td>
                    <td className={`py-2.5 px-4 font-semibold ${signalColorClass(t.action)}`}>
                      {t.action}
                    </td>
                    <td className="py-2.5 px-4 text-right text-gray-900">
                      {formatCurrency(t.entry_price)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-gray-900">
                      {formatCurrency(t.exit_price)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-gray-700">
                      {formatPct(t.predicted_change_pct)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-semibold ${
                        t.realised_change_pct >= 0 ? "text-emerald-700" : "text-red-600"
                      }`}
                    >
                      {formatPct(t.realised_change_pct)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {t.action === "HOLD" ? (
                        <span className="text-gray-400">Flat</span>
                      ) : t.correct ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Hit
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-600">
                          <XCircle className="w-3.5 h-3.5" /> Miss
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Backtest History Comparison */}
      <div className="border border-gray-200 bg-white">
        <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500">
            Recent Backtest Runs ({symbol})
          </h3>
          <span className="text-xs font-mono text-gray-400">{history.length} saved</span>
        </div>

        {history.length === 0 ? (
          <div className="p-6 text-xs text-gray-500">
            No completed backtests recorded for {symbol} in this session yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Run At</th>
                  <th className="py-2.5 px-4 font-semibold">Interval / Horizon</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Strategy</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Buy &amp; Hold</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Accuracy</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Trades</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-mono tabular-nums">
                {history.map((h) => (
                  <tr key={h.id} className="hover:bg-gray-50">
                    <td className="py-2.5 px-4 text-gray-600">{formatDateTime(h.created_at)}</td>
                    <td className="py-2.5 px-4 text-gray-800">
                      {h.interval} · {h.pred_len} bars (lb {h.lookback})
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-semibold ${
                        h.strategy_return_pct >= 0 ? "text-emerald-700" : "text-red-600"
                      }`}
                    >
                      {formatPct(h.strategy_return_pct)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-gray-700">
                      {formatPct(h.buy_hold_return_pct)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-gray-900">
                      {h.directional_accuracy_pct}%
                    </td>
                    <td className="py-2.5 px-4 text-right text-gray-600">{h.num_trades}</td>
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
