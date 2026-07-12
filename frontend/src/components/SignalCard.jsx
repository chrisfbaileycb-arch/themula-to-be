import { Copy, ArrowUpRight, ArrowDownRight, Minus, Target, Percent } from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";

const CONFIG = {
  BUY: { color: "#059669", bg: "bg-emerald-50", border: "border-emerald-200", text: "text-emerald-700", Icon: ArrowUpRight },
  SELL: { color: "#DC2626", bg: "bg-red-50", border: "border-red-200", text: "text-red-700", Icon: ArrowDownRight },
  HOLD: { color: "#6B7280", bg: "bg-gray-50", border: "border-gray-200", text: "text-gray-600", Icon: Minus },
};

const fmtPrice = (v) =>
  v == null ? "—" : v >= 1000 ? v.toLocaleString(undefined, { maximumFractionDigits: 0 }) : v.toFixed(v >= 1 ? 2 : 5);

const Stat = ({ label, value, mono = true }) => (
  <div className="flex items-center justify-between py-2 border-b border-gray-100">
    <span className="text-xs text-gray-500">{label}</span>
    <span className={`text-sm text-[#0F172A] ${mono ? "font-mono font-semibold" : "font-medium"}`}>{value}</span>
  </div>
);

export const SignalCard = ({ symbol, interval, signal, params }) => {
  if (!signal) {
    return (
      <div data-testid="signal-card-empty" className="flex-1 flex flex-col items-center justify-center text-center p-8 text-gray-400">
        <Target className="h-8 w-8 mb-3" />
        <p className="text-sm">Run a forecast to generate a Kronos signal.</p>
      </div>
    );
  }
  const cfg = CONFIG[signal.action];
  const { Icon } = cfg;

  const copyText = [
    `KRONOS SIGNAL — ${symbol} (${interval})`,
    `Action: ${signal.action}`,
    `Confidence: ${signal.confidence}%`,
    `Current: ${fmtPrice(signal.current_price)}`,
    `Target: ${fmtPrice(signal.target_price)} (${signal.expected_change_pct > 0 ? "+" : ""}${signal.expected_change_pct}%)`,
    `Horizon range: ${fmtPrice(signal.horizon_low)} – ${fmtPrice(signal.horizon_high)}`,
    `Model: Kronos-mini | T=${params.T} top_p=${params.top_p} n=${params.sample_count} horizon=${params.pred_len}`,
    `NOTE: Model forecast, not financial advice.`,
  ].join("\n");

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(copyText);
      toast.success("Signal copied to clipboard");
    } catch {
      toast.error("Copy failed");
    }
  };

  return (
    <div data-testid="signal-card" className="flex-1 flex flex-col">
      <motion.div
        key={signal.action + signal.target_price}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className={`m-4 border ${cfg.border} ${cfg.bg} p-5`}
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-500">Kronos Signal</div>
            <div className="flex items-center gap-2 mt-1">
              <Icon className="h-7 w-7" style={{ color: cfg.color }} />
              <span className="text-3xl font-bold tracking-tight" style={{ color: cfg.color }}>{signal.action}</span>
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono text-sm font-semibold text-[#0F172A]">{symbol}</div>
            <div className="font-mono text-[10px] text-gray-400">{interval}</div>
          </div>
        </div>
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
            <span className="flex items-center gap-1"><Percent className="h-3 w-3" /> Path agreement</span>
            <span className="font-mono font-semibold text-[#0F172A]">{signal.confidence}%</span>
          </div>
          <div className="h-1.5 w-full bg-white border border-gray-200">
            <div className="h-full" style={{ width: `${signal.confidence}%`, background: cfg.color }} />
          </div>
        </div>
      </motion.div>

      <div className="px-5 flex-1">
        <Stat label="Current price" value={fmtPrice(signal.current_price)} />
        <Stat
          label="Target (median)"
          value={<span style={{ color: cfg.color }}>{fmtPrice(signal.target_price)}</span>}
        />
        <Stat
          label="Expected change"
          value={
            <span style={{ color: signal.expected_change_pct >= 0 ? "#059669" : "#DC2626" }}>
              {signal.expected_change_pct > 0 ? "+" : ""}{signal.expected_change_pct}%
            </span>
          }
        />
        <Stat label="Horizon low (p10)" value={fmtPrice(signal.horizon_low)} />
        <Stat label="Horizon high (p90)" value={fmtPrice(signal.horizon_high)} />
        <Stat label="Paths up / down" value={`${signal.path_up_pct}% / ${signal.path_down_pct}%`} />
      </div>

      <div className="p-4">
        <button
          data-testid="copy-signal-btn"
          onClick={onCopy}
          className="w-full flex items-center justify-center gap-2 bg-[#0F172A] text-white py-3 text-sm font-semibold hover:bg-gray-800 active:scale-[0.98] transition-all duration-200"
        >
          <Copy className="h-4 w-4" /> Copy signal for broker
        </button>
        <p className="text-[10px] text-gray-400 mt-2 text-center">Paste into your own trading platform. No orders are executed here.</p>
      </div>
    </div>
  );
};
