import { useState } from "react";
import { Users, Loader2, ArrowUpRight, ArrowDownRight, Minus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { analyzeAgents } from "@/lib/api";

const CFG = {
  BUY: { color: "#059669", bg: "bg-emerald-50", border: "border-emerald-200", Icon: ArrowUpRight },
  SELL: { color: "#DC2626", bg: "bg-red-50", border: "border-red-200", Icon: ArrowDownRight },
  HOLD: { color: "#6B7280", bg: "bg-gray-50", border: "border-gray-200", Icon: Minus },
};

const StanceBadge = ({ stance }) => {
  const cfg = CFG[stance] || CFG.HOLD;
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-semibold rounded-sm"
      style={{ color: cfg.color, background: `${cfg.color}14` }}>
      {stance}
    </span>
  );
};

export const AgentConsensusCard = ({ symbol, interval, params, isIndex, assetName }) => {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);

  const run = async () => {
    setLoading(true);
    setData(null);
    try {
      const d = await analyzeAgents({
        symbol,
        interval,
        lookback: 120,
        pred_len: 12,
        sample_count: 6,
        model: params?.model || "mini",
      });
      setData(d);
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Agent consensus failed");
    } finally {
      setLoading(false);
    }
  };

  const consensus = data?.consensus;
  const cfg = consensus ? CFG[consensus.action] || CFG.HOLD : null;

  return (
    <div data-testid="agent-consensus-card" className="border-t border-gray-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#2563EB]" />
          <span className="text-xs font-semibold uppercase tracking-[0.15em] text-gray-600">
            {isIndex ? "Market Consensus" : "Agent Consensus"}
          </span>
        </div>
        <span className="font-mono text-[10px] text-gray-400">{symbol}</span>
      </div>

      <p className="text-[11px] text-gray-400 mb-3 leading-relaxed">
        {isIndex
          ? `Top-down read on ${assetName || symbol}: three AI analysts (Momentum, Risk, Contrarian) debate the Kronos forecast and the Orchestrator synthesizes a verdict.`
          : "Three AI analysts judge the Kronos forecast; the Orchestrator synthesizes a BUY/SELL/HOLD verdict."}
      </p>

      <button
        data-testid="run-consensus-btn"
        onClick={run}
        disabled={loading}
        className="w-full flex items-center justify-center gap-2 bg-[#0F172A] text-white py-2.5 text-sm font-semibold hover:bg-gray-800 active:scale-[0.98] transition-all duration-200 disabled:opacity-50"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
        {loading ? "Consulting agents…" : isIndex ? "Run top-down market read" : "Run agent consensus"}
      </button>
      {loading && <p className="text-[10px] text-gray-400 mt-2 text-center">Running Kronos + 3 agents — this can take ~20–40s.</p>}

      {consensus && (
        <motion.div
          key={consensus.action + consensus.confidence}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="mt-4"
        >
          <div className={`border ${cfg.border} ${cfg.bg} p-3`}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gray-500">Orchestrator</span>
              <span className="font-mono text-xs font-semibold text-[#0F172A]">{consensus.confidence}%</span>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <cfg.Icon className="h-5 w-5" style={{ color: cfg.color }} />
              <span className="text-2xl font-bold tracking-tight" style={{ color: cfg.color }}>{consensus.action}</span>
            </div>
            {consensus.rationale && (
              <p className="text-[11px] text-gray-600 mt-2 leading-relaxed">{consensus.rationale}</p>
            )}
          </div>

          <div className="mt-3 space-y-2">
            {(data.agents || []).map((a) => (
              <div key={a.name} data-testid={`agent-${a.name}`} className="border border-gray-100 rounded-sm p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0F172A]">{a.name}</span>
                  <div className="flex items-center gap-2">
                    <StanceBadge stance={a.stance} />
                    <span className="font-mono text-[10px] text-gray-400">{a.confidence}%</span>
                  </div>
                </div>
                {a.rationale && <p className="text-[11px] text-gray-500 mt-1 leading-snug">{a.rationale}</p>}
                <p className="font-mono text-[9px] text-gray-300 mt-1">{a.model}</p>
              </div>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  );
};
