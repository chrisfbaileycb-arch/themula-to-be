import React, { useState, useEffect } from "react";
import { RefreshCw, Loader2 } from "lucide-react";
import { analyzeAgents } from "@/lib/api";
import { signalColorClass } from "@/lib/format";
import { toast } from "sonner";

const INDEX_SYMBOLS = new Set(["^DJI", "^GSPC", "^IXIC"]);

export default function AgentConsensusCard({ symbol, interval }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const isIndex = INDEX_SYMBOLS.has(symbol);

  useEffect(() => {
    setData(null);
  }, [symbol, interval]);

  const runAnalysis = async () => {
    setLoading(true);
    try {
      const res = await analyzeAgents({
        symbol,
        interval,
        lookback: 120,
        pred_len: 12,
        sample_count: 6,
      });
      setData(res);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Agent analysis failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-5 flex-1 flex flex-col bg-white" data-testid="agent-consensus-card">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500">
            {isIndex ? "Market Consensus" : "Agent Consensus"}
          </h2>
          <p className="text-[11px] text-gray-400 mt-0.5">
            {isIndex ? "Top-down index read · 3 analysts" : "Mixture of Agents · 3 analysts"}
          </p>
        </div>
        <button
          type="button"
          onClick={runAnalysis}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 text-xs font-medium text-gray-800 rounded-sm hover:bg-gray-100 disabled:opacity-50 transition-colors whitespace-nowrap"
          data-testid="run-agents-btn"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>{data ? "Re-run" : "Analyze"}</span>
        </button>
      </div>

      {!data ? (
        <div className="flex-1 flex flex-col justify-center py-6 text-xs text-gray-500 leading-relaxed">
          <p>
            Run the Mixture-of-Agents panel (Momentum Analyst, Risk Manager, Contrarian Macro) to cross-check the Kronos projection for <span className="font-mono font-semibold text-gray-800">{symbol}</span>.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Orchestrator Synthesis */}
          <div className="p-3.5 bg-gray-50 border border-gray-200">
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                Orchestrator Verdict
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums text-gray-700">
                {data.consensus.confidence}% conf
              </span>
            </div>
            <div className={`font-mono text-lg font-bold mb-1 ${signalColorClass(data.consensus.action)}`}>
              {data.consensus.action}
            </div>
            <p className="text-xs text-gray-700 leading-relaxed">
              {data.consensus.rationale}
            </p>
          </div>

          {/* Individual Analyst Stances */}
          <div className="divide-y divide-gray-100 border-t border-gray-100">
            {(data.agents || []).map((agent) => (
              <div key={agent.name} className="py-3 first:pt-2">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-gray-900">{agent.name}</span>
                    <span className="text-[11px] font-mono text-gray-400 ml-1.5">
                      · {agent.model}
                    </span>
                  </div>
                  <div className="font-mono text-xs font-semibold tabular-nums shrink-0">
                    <span className={signalColorClass(agent.stance)}>{agent.stance}</span>
                    <span className="text-gray-400 ml-1.5">{agent.confidence}%</span>
                  </div>
                </div>
                <p className="text-xs text-gray-600 leading-relaxed">{agent.rationale}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
