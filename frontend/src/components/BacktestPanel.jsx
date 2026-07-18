import { useState } from "react";
import { postBacktest } from "@/lib/api";
import { Loader2, Play, TrendingUp, TrendingDown } from "lucide-react";
import { toast } from "sonner";

const fmtPrice = (v) =>
  v == null ? "—" : v >= 1000 ? v.toLocaleString(undefined, { maximumFractionDigits: 0 }) : v.toFixed(v >= 1 ? 2 : 4);

const ActionBadge = ({ action }) => {
  const map = { BUY: "text-emerald-700 bg-emerald-50", SELL: "text-red-700 bg-red-50", HOLD: "text-gray-600 bg-gray-100" };
  return <span className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold ${map[action]}`}>{action}</span>;
};

export const BacktestPanel = ({ symbol, interval, params }) => {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const run = async () => {
    setLoading(true);
    setResult(null);
    try {
      const r = await postBacktest({
        symbol, interval,
        lookback: Math.min(params.lookback, 120),
        pred_len: Math.min(params.pred_len, 12),
        T: params.T,
        top_p: params.top_p,
        sample_count: Math.min(params.sample_count, 4),
        threshold_pct: params.threshold_pct,
        eval_points: 4,
      });
      setResult(r);
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Backtest failed");
    } finally {
      setLoading(false);
    }
  };

  const beat = result && result.strategy_return_pct > result.buy_hold_return_pct;

  return (
    <div data-testid="backtest-panel" className="p-4">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h3 className="text-lg font-medium text-[#0F172A]">Walk-forward backtest</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-md">
            Runs Kronos at 4 historical anchors (capped for speed), derives a signal at each, and measures the realised move over the next {Math.min(params.pred_len, 12)} bars. Long on BUY, short on SELL, flat on HOLD.
          </p>
        </div>
        <button
          data-testid="run-backtest-btn"
          onClick={run}
          disabled={loading}
          className="shrink-0 flex items-center gap-2 bg-[#0F172A] text-white px-4 py-2 text-sm font-semibold hover:bg-gray-800 active:scale-[0.98] transition-all duration-200 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          Run backtest
        </button>
      </div>

      {loading && (
        <div className="py-12 flex flex-col items-center text-gray-400">
          <Loader2 className="h-6 w-6 animate-spin mb-2" />
          <span className="text-xs font-mono">Running 4 Kronos inferences — this can take ~20-30s…</span>
        </div>
      )}

      {result && (
        <div data-testid="backtest-result">
          <div className="grid grid-cols-3 gap-px bg-gray-200 border border-gray-200 mb-4">
            <div className="bg-white p-4">
              <div className="text-xs text-gray-500 mb-1">Kronos strategy</div>
              <div className={`font-mono text-xl font-bold ${result.strategy_return_pct >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                {result.strategy_return_pct > 0 ? "+" : ""}{result.strategy_return_pct}%
              </div>
            </div>
            <div className="bg-white p-4">
              <div className="text-xs text-gray-500 mb-1">Buy &amp; hold</div>
              <div className={`font-mono text-xl font-bold ${result.buy_hold_return_pct >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                {result.buy_hold_return_pct > 0 ? "+" : ""}{result.buy_hold_return_pct}%
              </div>
            </div>
            <div className="bg-white p-4">
              <div className="text-xs text-gray-500 mb-1">Directional accuracy</div>
              <div className="font-mono text-xl font-bold text-[#0F172A]">{result.directional_accuracy_pct}%</div>
            </div>
          </div>

          <div className={`flex items-center gap-2 text-sm mb-4 ${beat ? "text-emerald-700" : "text-gray-600"}`}>
            {beat ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
            {beat ? "Strategy beat buy & hold on this sample." : "Strategy did not beat buy & hold on this sample."}
            <span className="text-gray-400">({result.num_trades} active trades)</span>
          </div>

          <div className="border border-gray-200">
            <div className="grid grid-cols-5 bg-gray-50 border-b border-gray-200 text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
              <div className="p-2">Time</div>
              <div className="p-2">Signal</div>
              <div className="p-2 text-right">Predicted</div>
              <div className="p-2 text-right">Realised</div>
              <div className="p-2 text-right">Hit</div>
            </div>
            {result.trades.map((t, i) => (
              <div key={i} className="grid grid-cols-5 border-b border-gray-100 text-xs items-center hover:bg-gray-50">
                <div className="p-2 font-mono text-gray-500 text-[10px]">{new Date(t.timestamp).toLocaleDateString()}</div>
                <div className="p-2"><ActionBadge action={t.action} /></div>
                <div className="p-2 text-right font-mono">{t.predicted_change_pct > 0 ? "+" : ""}{t.predicted_change_pct}%</div>
                <div className={`p-2 text-right font-mono ${t.realised_change_pct >= 0 ? "text-emerald-600" : "text-red-600"}`}>{t.realised_change_pct > 0 ? "+" : ""}{t.realised_change_pct}%</div>
                <div className="p-2 text-right">{t.action === "HOLD" ? "—" : t.correct ? "✓" : "✗"}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!result && !loading && (
        <div className="py-12 text-center text-gray-400 text-sm">No backtest run yet. Configure params on the left and run.</div>
      )}
    </div>
  );
};
