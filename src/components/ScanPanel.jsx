import React, { useState } from "react";
import { Radar, Loader2, ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { postScan } from "@/lib/api";
import { formatCurrency, formatPct, signalColorClass } from "@/lib/format";

export default function ScanPanel({ watchlist = [], assets = [], interval, params, onOpenChart }) {
  const [universe, setUniverse] = useState("watchlist");
  const [loading, setLoading] = useState(false);
  const [scanData, setScanData] = useState(null);

  const getSymbolsToScan = () => {
    if (universe === "watchlist" && watchlist.length > 0) {
      return watchlist.map((w) => w.symbol).slice(0, 12);
    }
    if (universe === "crypto") {
      return assets.filter((a) => a.group === "crypto").map((a) => a.symbol).slice(0, 12);
    }
    if (universe === "indices") {
      return assets.filter((a) => a.group === "index").map((a) => a.symbol).slice(0, 12);
    }
    return assets.filter((a) => a.group === "dow").map((a) => a.symbol).slice(0, 12);
  };

  const handleScan = async () => {
    const symbols = getSymbolsToScan();
    if (!symbols.length) {
      toast.error("No symbols available in selected universe");
      return;
    }
    setLoading(true);
    try {
      const res = await postScan({
        symbols,
        interval,
        lookback: Math.min(params.lookback, 160),
        pred_len: params.pred_len,
        T: params.T,
        top_p: params.top_p,
        sample_count: Math.min(params.sample_count, 8),
        threshold_pct: params.threshold_pct,
      });
      setScanData(res);
      toast.success(`Scanned ${res.count} instruments`);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Batch scan failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="scan-panel">
      <div className="border border-gray-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Multi-Asset Kronos Scanner</h2>
          <p className="text-xs text-gray-500 mt-1">
            Batch forecasts up to 12 instruments simultaneously and ranks opportunities by confidence × expected move.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center border border-gray-200 bg-gray-50 p-0.5">
            {[
              { key: "watchlist", label: `Watchlist (${watchlist.length})` },
              { key: "crypto", label: "Crypto" },
              { key: "indices", label: "Indices" },
              { key: "dow", label: "Dow Top 12" },
            ].map((u) => (
              <button
                key={u.key}
                type="button"
                onClick={() => setUniverse(u.key)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  universe === u.key
                    ? "bg-slate-900 text-white"
                    : "text-gray-600 hover:text-gray-900"
                }`}
                data-testid={`scan-universe-${u.key}`}
              >
                {u.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleScan}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
            data-testid="run-scan-btn"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Scanning…</span>
              </>
            ) : (
              <>
                <Radar className="w-3.5 h-3.5" />
                <span>Run Batch Scan</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="border border-gray-200 bg-white">
        {!scanData ? (
          <div className="p-10 text-center text-xs text-gray-500">
            Select a universe above and run a batch scan to rank Kronos signals across multiple assets.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4 font-semibold">#</th>
                  <th className="py-3 px-4 font-semibold">Instrument</th>
                  <th className="py-3 px-4 font-semibold">Signal</th>
                  <th className="py-3 px-4 font-semibold text-right">Confidence</th>
                  <th className="py-3 px-4 font-semibold text-right">Current</th>
                  <th className="py-3 px-4 font-semibold text-right">Target</th>
                  <th className="py-3 px-4 font-semibold text-right">Expected Move</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-mono tabular-nums">
                {(scanData.results || []).map((row, idx) => (
                  <tr key={row.symbol} className="hover:bg-gray-50 transition-colors">
                    <td className="py-3 px-4 text-gray-400">{idx + 1}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-gray-900">{row.symbol}</div>
                      <div className="text-[11px] font-sans text-gray-500">{row.name}</div>
                    </td>
                    <td className={`py-3 px-4 font-bold ${signalColorClass(row.signal.action)}`}>
                      {row.signal.action}
                    </td>
                    <td className="py-3 px-4 text-right text-gray-900">{row.signal.confidence}%</td>
                    <td className="py-3 px-4 text-right text-gray-900">
                      {formatCurrency(row.signal.current_price)}
                    </td>
                    <td className="py-3 px-4 text-right text-gray-900">
                      {formatCurrency(row.signal.target_price)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-semibold ${
                        row.signal.expected_change_pct >= 0 ? "text-emerald-700" : "text-red-600"
                      }`}
                    >
                      {formatPct(row.signal.expected_change_pct)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenChart(row.symbol)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-gray-300 font-sans text-[11px] font-medium text-gray-800 hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-colors"
                        data-testid={`scan-open-${row.symbol}`}
                      >
                        <span>Chart</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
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
