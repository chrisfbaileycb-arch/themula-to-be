import React, { useState } from "react";
import { Copy, Check, ArrowUpRight, ArrowDownRight, Minus } from "lucide-react";
import { toast } from "sonner";
import { formatCurrency, formatPct, signalColorClass } from "@/lib/format";

export default function SignalCard({ symbol, interval, forecastData, loading }) {
  const [copied, setCopied] = useState(false);
  const signal = forecastData?.signal;

  const handleCopy = async () => {
    if (!signal) return;
    const text = [
      `MOOLA SIGNAL · ${symbol} (${interval})`,
      `Action: ${signal.action} (${signal.confidence}% path agreement)`,
      `Current: ${formatCurrency(signal.current_price)} -> Target: ${formatCurrency(signal.target_price)} (${formatPct(signal.expected_change_pct)})`,
      `P10–P90 Band: ${formatCurrency(signal.horizon_low)} – ${formatCurrency(signal.horizon_high)}`,
      `Note: Research signal only, not financial advice.`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(`Copied ${signal.action} signal for ${symbol}`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Unable to access clipboard");
    }
  };

  if (loading && !signal) {
    return (
      <div className="p-5 border-b border-gray-200 bg-white">
        <div className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500 mb-3">
          Kronos Signal
        </div>
        <div className="h-28 flex items-center justify-center text-xs font-mono text-gray-500">
          Computing multi-path signal…
        </div>
      </div>
    );
  }

  if (!signal) {
    return (
      <div className="p-5 border-b border-gray-200 bg-white">
        <div className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500 mb-2">
          Kronos Signal
        </div>
        <p className="text-xs text-gray-500 leading-relaxed">
          Run a forecast to generate an actionable BUY, SELL, or HOLD signal with confidence bounds.
        </p>
      </div>
    );
  }

  const ActionIcon =
    signal.action === "BUY"
      ? ArrowUpRight
      : signal.action === "SELL"
        ? ArrowDownRight
        : Minus;

  return (
    <div className="p-5 border-b border-gray-200 bg-white" data-testid="signal-card">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500">
          Kronos Signal
        </h2>
        <span className="text-xs font-mono text-gray-500">
          {symbol} · {interval}
        </span>
      </div>

      {/* Verdict Header */}
      <div className="flex items-baseline justify-between pb-4 border-b border-gray-100">
        <div className={`flex items-center gap-1.5 text-3xl font-mono font-bold tracking-tight ${signalColorClass(signal.action)}`}>
          <ActionIcon className="w-6 h-6 shrink-0" />
          <span data-testid="signal-action">{signal.action}</span>
        </div>
        <div className="text-right font-mono tabular-nums">
          <div className="text-lg font-semibold text-gray-900" data-testid="signal-confidence">
            {signal.confidence}%
          </div>
          <div className="text-[11px] text-gray-500">Confidence</div>
        </div>
      </div>

      {/* Quantitative Metrics */}
      <div className="grid grid-cols-2 gap-y-3 gap-x-4 py-4 border-b border-gray-100 font-mono tabular-nums">
        <div>
          <div className="text-[11px] font-sans text-gray-500">Current Price</div>
          <div className="text-sm font-semibold text-gray-900">
            {formatCurrency(signal.current_price)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[11px] font-sans text-gray-500">Median Target</div>
          <div className="text-sm font-semibold text-gray-900">
            {formatCurrency(signal.target_price)}
          </div>
        </div>
        <div>
          <div className="text-[11px] font-sans text-gray-500">Expected Move</div>
          <div
            className={`text-sm font-semibold ${
              signal.expected_change_pct > 0
                ? "text-emerald-700"
                : signal.expected_change_pct < 0
                  ? "text-red-600"
                  : "text-gray-700"
            }`}
          >
            {formatPct(signal.expected_change_pct)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[11px] font-sans text-gray-500">P10 – P90 Range</div>
          <div className="text-xs font-medium text-gray-700">
            {formatCurrency(signal.horizon_low)} – {formatCurrency(signal.horizon_high)}
          </div>
        </div>
      </div>

      {/* Path Agreement Split */}
      <div className="py-4">
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1.5">
          <span className="text-emerald-700">Up {signal.path_up_pct}%</span>
          <span className="text-gray-400">Path Vote</span>
          <span className="text-red-600">Down {signal.path_down_pct}%</span>
        </div>
        <div className="h-2 w-full bg-gray-100 flex overflow-hidden">
          <div
            className="bg-emerald-600 h-full"
            style={{ width: `${signal.path_up_pct}%` }}
          />
          <div
            className="bg-red-600 h-full ml-auto"
            style={{ width: `${signal.path_down_pct}%` }}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={handleCopy}
        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-950 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 active:scale-95 transition-colors"
        data-testid="copy-signal-btn"
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5" />
            <span>Copied for Broker</span>
          </>
        ) : (
          <>
            <Copy className="w-3.5 h-3.5" />
            <span>Copy Signal</span>
          </>
        )}
      </button>
    </div>
  );
}
