import React, { useState, useEffect } from "react";
import { RefreshCw, Loader2, ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { getDigest, runDigest } from "@/lib/api";
import { formatCurrency, formatPct, formatDateTime, signalColorClass } from "@/lib/format";

export default function DigestPanel({ onOpenChart }) {
  const [digest, setDigest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await getDigest();
        setDigest(res.digest || null);
      } catch {
        setDigest(null);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleRun = async () => {
    setRefreshing(true);
    try {
      const res = await runDigest();
      setDigest(res.digest);
      toast.success("Daily signal digest generated");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to generate digest");
    } finally {
      setRefreshing(false);
    }
  };

  const results = digest?.results || [];
  const buys = results.filter((r) => r.signal.action === "BUY").length;
  const sells = results.filter((r) => r.signal.action === "SELL").length;
  const holds = results.filter((r) => r.signal.action === "HOLD").length;

  return (
    <div className="space-y-6" data-testid="digest-panel">
      <div className="border border-gray-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Daily Signal Digest</h2>
          <p className="text-xs text-gray-500 mt-1">
            {digest
              ? `Generated ${formatDateTime(digest.created_at)} · Universe: ${digest.universe} · ${digest.interval} horizon`
              : "Automated Kronos ranking across your watchlist with optional Discord webhook delivery."}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRun}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
          data-testid="refresh-digest-btn"
        >
          {refreshing ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Generating…</span>
            </>
          ) : (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{digest ? "Refresh Now" : "Generate Digest"}</span>
            </>
          )}
        </button>
      </div>

      {loading ? (
        <div className="border border-gray-200 bg-white p-10 text-center text-xs font-mono text-gray-500">
          Loading latest digest…
        </div>
      ) : !digest ? (
        <div className="border border-gray-200 bg-white p-10 text-center">
          <p className="text-xs text-gray-600 mb-4">
            No digest has been generated yet for today. Click below to run a fresh Kronos scan over your watchlist.
          </p>
          <button
            type="button"
            onClick={handleRun}
            disabled={refreshing}
            className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 transition-colors"
          >
            Generate Today&apos;s Digest
          </button>
        </div>
      ) : (
        <div className="border border-gray-200 bg-white">
          <div className="grid grid-cols-3 divide-x divide-gray-200 border-b border-gray-200 font-mono tabular-nums">
            <div className="p-5">
              <div className="text-xs font-sans text-gray-500">BUY Signals</div>
              <div className="text-2xl font-bold text-emerald-700 mt-1">{buys}</div>
            </div>
            <div className="p-5">
              <div className="text-xs font-sans text-gray-500">SELL Signals</div>
              <div className="text-2xl font-bold text-red-600 mt-1">{sells}</div>
            </div>
            <div className="p-5">
              <div className="text-xs font-sans text-gray-500">HOLD / Neutral</div>
              <div className="text-2xl font-bold text-gray-700 mt-1">{holds}</div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Rank</th>
                  <th className="py-3 px-4 font-semibold">Symbol</th>
                  <th className="py-3 px-4 font-semibold">Action</th>
                  <th className="py-3 px-4 font-semibold text-right">Confidence</th>
                  <th className="py-3 px-4 font-semibold text-right">Current</th>
                  <th className="py-3 px-4 font-semibold text-right">Target</th>
                  <th className="py-3 px-4 font-semibold text-right">Move</th>
                  <th className="py-3 px-4 font-semibold text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-mono tabular-nums">
                {results.map((r, i) => (
                  <tr key={r.symbol} className="hover:bg-gray-50">
                    <td className="py-3 px-4 text-gray-400">{i + 1}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-gray-900">{r.symbol}</div>
                      <div className="text-[11px] font-sans text-gray-500">{r.name}</div>
                    </td>
                    <td className={`py-3 px-4 font-bold ${signalColorClass(r.signal.action)}`}>
                      {r.signal.action}
                    </td>
                    <td className="py-3 px-4 text-right text-gray-900">{r.signal.confidence}%</td>
                    <td className="py-3 px-4 text-right text-gray-900">
                      {formatCurrency(r.signal.current_price)}
                    </td>
                    <td className="py-3 px-4 text-right text-gray-900">
                      {formatCurrency(r.signal.target_price)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-semibold ${
                        r.signal.expected_change_pct >= 0 ? "text-emerald-700" : "text-red-600"
                      }`}
                    >
                      {formatPct(r.signal.expected_change_pct)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenChart(r.symbol)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 border border-gray-300 font-sans text-[11px] font-medium text-gray-800 hover:bg-slate-900 hover:text-white hover:border-slate-900 transition-colors"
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
        </div>
      )}
    </div>
  );
}
