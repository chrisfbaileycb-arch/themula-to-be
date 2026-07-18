import { useState, useRef, useEffect } from "react";
import { postBacktest, getBacktest, getBacktestHistory } from "@/lib/api";
import { Loader2, Play, TrendingUp, TrendingDown, History } from "lucide-react";
import { toast } from "sonner";

const ActionBadge = ({ action }) => {
  const map = { BUY: "text-emerald-700 bg-emerald-50", SELL: "text-red-700 bg-red-50", HOLD: "text-gray-600 bg-gray-100" };
  return <span className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold ${map[action]}`}>{action}</span>;
};

const ANCHOR_OPTIONS = [4, 6, 8, 12];

export const BacktestPanel = ({ symbol, interval, params }) => {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [evalPoints, setEvalPoints] = useState(6);
  const [history, setHistory] = useState([]);
  const pollRef = useRef(null);

  useEffect(() => () => pollRef.current && clearInterval(pollRef.current), []);

  const loadHistory = async () => {
    try {
      const d = await getBacktestHistory(symbol);
      setHistory(d.history);
    } catch { /* ignore */ }
  };
  useEffect(() => { loadHistory(); }, [symbol]); // eslint-disable-line

  const run = async () => {
    setLoading(true);
    setResult(null);
    setProgress({ done: 0, total: evalPoints });
    try {
      const { job_id } = await postBacktest({
        symbol, interval,
        lookback: params.lookback,
        pred_len: params.pred_len,
        T: params.T,
        top_p: params.top_p,
        sample_count: params.sample_count,
        threshold_pct: params.threshold_pct,
        eval_points: evalPoints,
        model: params.model,
      });

      pollRef.current = setInterval(async () => {
        try {
          const job = await getBacktest(job_id);
          setProgress({ done: job.progress, total: job.total });
          if (job.status === "done") {
            clearInterval(pollRef.current);
            setResult(job.result);
            setLoading(false);
            loadHistory();
          } else if (job.status === "error") {
            clearInterval(pollRef.current);
            toast.error(job.error || "Backtest failed");
            setLoading(false);
          }
        } catch (e) {
          clearInterval(pollRef.current);
          toast.error("Lost connection to backtest job");
          setLoading(false);
        }
      }, 2000);
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Could not start backtest");
      setLoading(false);
    }
  };

  const beat = result && result.strategy_return_pct > result.buy_hold_return_pct;
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div data-testid="backtest-panel" className="p-4">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h3 className="text-lg font-medium text-[#0F172A]">Walk-forward backtest</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-md">
            Runs Kronos at {evalPoints} historical anchors, derives a signal at each, and measures the realised move over the next {params.pred_len} bars. Long on BUY, short on SELL, flat on HOLD. Runs as a background job — no timeout caps.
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

      <div className="flex items-center gap-2 mb-4">
        <span className="text-xs font-semibold uppercase tracking-[0.15em] text-gray-500">Anchors</span>
        <div className="flex gap-1">
          {ANCHOR_OPTIONS.map((n) => (
            <button
              key={n}
              data-testid={`anchors-${n}`}
              disabled={loading}
              onClick={() => setEvalPoints(n)}
              className={`px-2.5 py-1 text-xs font-mono border transition-colors duration-200 ${
                evalPoints === n ? "bg-[#0F172A] text-white border-[#0F172A]" : "bg-white text-gray-600 border-gray-200 hover:bg-gray-100"
              } disabled:opacity-50`}
            >
              {n}
            </button>
          ))}
        </div>
        <span className="text-[11px] text-gray-400 font-mono ml-auto">
          ~{Math.round((params.pred_len * params.sample_count * evalPoints) / 40)}s est.
        </span>
      </div>

      {loading && (
        <div data-testid="backtest-progress" className="py-10 flex flex-col items-center text-gray-500">
          <Loader2 className="h-6 w-6 animate-spin mb-3 text-[#0F172A]" />
          <span className="text-xs font-mono mb-3">
            Running Kronos inference {progress.done}/{progress.total || evalPoints} anchors…
          </span>
          <div className="w-56 h-1.5 bg-gray-100 border border-gray-200">
            <div className="h-full bg-[#2563EB] transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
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

      {history.length > 0 && (
        <div data-testid="backtest-history" className="mt-8">
          <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-gray-500">
            <History className="h-3.5 w-3.5" /> {symbol} backtest history
          </div>
          <div className="border border-gray-200 overflow-x-auto">
            <div className="grid grid-cols-[110px_60px_60px_50px_60px_1fr_1fr_1fr] min-w-[640px] bg-gray-50 border-b border-gray-200 text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
              <div className="p-2">When</div>
              <div className="p-2 text-right">T</div>
              <div className="p-2 text-right">top_p</div>
              <div className="p-2 text-right">Hzn</div>
              <div className="p-2 text-right">Anchors</div>
              <div className="p-2 text-right">Strategy</div>
              <div className="p-2 text-right">Buy&amp;hold</div>
              <div className="p-2 text-right">Accuracy</div>
            </div>
            {history.map((h) => (
              <div key={h.id} className="grid grid-cols-[110px_60px_60px_50px_60px_1fr_1fr_1fr] min-w-[640px] border-b border-gray-100 text-xs items-center hover:bg-gray-50">
                <div className="p-2 font-mono text-gray-500 text-[10px]">{new Date(h.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</div>
                <div className="p-2 text-right font-mono">{h.T}</div>
                <div className="p-2 text-right font-mono">{h.top_p}</div>
                <div className="p-2 text-right font-mono">{h.pred_len}</div>
                <div className="p-2 text-right font-mono">{h.eval_points}</div>
                <div className={`p-2 text-right font-mono ${h.strategy_return_pct >= 0 ? "text-emerald-600" : "text-red-600"}`}>{h.strategy_return_pct > 0 ? "+" : ""}{h.strategy_return_pct}%</div>
                <div className={`p-2 text-right font-mono ${h.buy_hold_return_pct >= 0 ? "text-emerald-600" : "text-red-600"}`}>{h.buy_hold_return_pct > 0 ? "+" : ""}{h.buy_hold_return_pct}%</div>
                <div className="p-2 text-right font-mono text-[#0F172A]">{h.directional_accuracy_pct}%</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
