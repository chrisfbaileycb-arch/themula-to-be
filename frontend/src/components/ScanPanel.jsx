import { useState } from "react";
import { postScan } from "@/lib/api";
import { Loader2, Radar, ArrowUpRight, ArrowDownRight, Minus } from "lucide-react";
import { toast } from "sonner";

const CONFIG = {
  BUY: { color: "#059669", Icon: ArrowUpRight, bg: "bg-emerald-50 text-emerald-700" },
  SELL: { color: "#DC2626", Icon: ArrowDownRight, bg: "bg-red-50 text-red-700" },
  HOLD: { color: "#6B7280", Icon: Minus, bg: "bg-gray-100 text-gray-600" },
};

const fmtPrice = (v) =>
  v == null ? "—" : v >= 1000 ? v.toLocaleString(undefined, { maximumFractionDigits: 0 }) : v.toFixed(v >= 1 ? 2 : 4);

export const ScanPanel = ({ watch, assets, params, onSelect }) => {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const featured = assets.slice(0, 6).map((a) => a.symbol);
  const watchSyms = watch.map((w) => w.symbol);
  const useWatch = watchSyms.length > 0;
  const targets = (useWatch ? watchSyms : featured).slice(0, 8);

  const run = async () => {
    setLoading(true);
    setResult(null);
    try {
      const d = await postScan({
        symbols: targets,
        interval: params.interval,
        lookback: Math.min(params.lookback, 120),
        pred_len: Math.min(params.pred_len, 12),
        T: params.T,
        top_p: params.top_p,
        sample_count: Math.min(params.sample_count, 6),
        threshold_pct: params.threshold_pct,
        model: params.model,
      });
      setResult(d);
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Scan failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div data-testid="scan-panel" className="p-4">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h3 className="text-lg font-medium text-[#0F172A]">Multi-asset scan</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-md">
            Batch-forecasts {targets.length} {useWatch ? "watchlist" : "featured"} assets in a single Kronos <span className="font-mono">predict_batch</span> pass on the {params.interval} timeframe, then ranks by signal strength (confidence × expected move).
          </p>
        </div>
        <button
          data-testid="run-scan-btn"
          onClick={run}
          disabled={loading || targets.length === 0}
          className="shrink-0 flex items-center gap-2 bg-[#0F172A] text-white px-4 py-2 text-sm font-semibold hover:bg-gray-800 active:scale-[0.98] transition-all duration-200 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radar className="h-4 w-4" />}
          Scan {useWatch ? "watchlist" : "featured"}
        </button>
      </div>

      <div className="flex flex-wrap gap-1 mb-4">
        {targets.map((s) => (
          <span key={s} className="font-mono text-[11px] px-2 py-0.5 bg-gray-100 text-gray-600">{s}</span>
        ))}
      </div>

      {loading && (
        <div className="py-12 flex flex-col items-center text-gray-500">
          <Loader2 className="h-6 w-6 animate-spin mb-2 text-[#0F172A]" />
          <span className="text-xs font-mono">Batch-forecasting {targets.length} assets…</span>
        </div>
      )}

      {result && (
        <div data-testid="scan-result" className="border border-gray-200">
          <div className="grid grid-cols-[36px_1fr_90px_90px_110px] bg-gray-50 border-b border-gray-200 text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
            <div className="p-2">#</div>
            <div className="p-2">Asset</div>
            <div className="p-2 text-center">Signal</div>
            <div className="p-2 text-right">Conf.</div>
            <div className="p-2 text-right">Exp. move</div>
          </div>
          {result.results.map((r, i) => {
            const cfg = CONFIG[r.signal.action];
            const { Icon } = cfg;
            return (
              <button
                key={r.symbol}
                data-testid={`scan-row-${r.symbol}`}
                onClick={() => onSelect(r.symbol, { symbol: r.symbol, name: r.name, type: r.type })}
                className="w-full grid grid-cols-[36px_1fr_90px_90px_110px] border-b border-gray-100 text-xs items-center hover:bg-gray-50 transition-colors duration-200 text-left"
              >
                <div className="p-2 font-mono text-gray-400">{i + 1}</div>
                <div className="p-2">
                  <span className="font-mono font-semibold text-[#0F172A]">{r.symbol}</span>
                  <span className="text-gray-400 ml-2 truncate">{r.name}</span>
                </div>
                <div className="p-2 flex justify-center">
                  <span className={`flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-semibold ${cfg.bg}`}>
                    <Icon className="h-3 w-3" /> {r.signal.action}
                  </span>
                </div>
                <div className="p-2 text-right font-mono">{r.signal.confidence}%</div>
                <div className="p-2 text-right font-mono" style={{ color: r.signal.expected_change_pct >= 0 ? "#059669" : "#DC2626" }}>
                  {r.signal.expected_change_pct > 0 ? "+" : ""}{r.signal.expected_change_pct}%
                </div>
              </button>
            );
          })}
        </div>
      )}

      {!result && !loading && (
        <div className="py-12 text-center text-gray-400 text-sm">
          {targets.length === 0 ? "Add assets to your watchlist to scan them." : "Run a scan to rank signals across assets."}
        </div>
      )}
    </div>
  );
};
