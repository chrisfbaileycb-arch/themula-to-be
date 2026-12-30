import React, { useState, useEffect } from "react";
import { RefreshCw, Loader2, Lock } from "lucide-react";
import { analyzeAgents } from "@/lib/api";
import { signalColorClass } from "@/lib/format";
import { toast } from "sonner";
import StagedDraftCard from "@/components/StagedDraftCard";

const INDEX_SYMBOLS = new Set(["^DJI", "^GSPC", "^IXIC"]);

export default function AgentConsensusCard({
  symbol,
  interval,
  billing,
  connections = [],
  manualBrokerMode = false,
  onBillingUpdated,
  onCreditExhausted,
  onDraftCreated,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const isIndex = INDEX_SYMBOLS.has(symbol);
  const hardStopped = billing ? billing.creditRemainingUsd <= 0 : false;

  useEffect(() => {
    setData(null);
  }, [symbol, interval]);

  const runAnalysis = async () => {
    if (hardStopped) {
      if (onCreditExhausted) onCreditExhausted();
      return;
    }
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
      if (res.billing && onBillingUpdated) onBillingUpdated(res.billing);
      if (res.stagedDraft && onDraftCreated) onDraftCreated(res.stagedDraft);
    } catch (err) {
      if (err?.response?.status === 402 || err?.response?.data?.code === "CREDIT_EXHAUSTED") {
        if (err?.response?.data?.billing && onBillingUpdated) {
          onBillingUpdated(err.response.data.billing);
        }
        toast.error("AI API credit hard stop reached ($0.00 remaining)");
        if (onCreditExhausted) onCreditExhausted();
      } else {
        toast.error(err?.response?.data?.detail || "Agent analysis failed");
      }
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
            {isIndex ? "Top-down index research · 3 analysts" : "Research output · 3 analysts ($0.50 credit)"}
          </p>
        </div>
        <button
          type="button"
          onClick={runAnalysis}
          disabled={loading}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs font-medium rounded-sm transition-colors whitespace-nowrap ${
            hardStopped
              ? "border-red-300 bg-red-50 text-red-700 hover:bg-red-100"
              : "border-gray-300 text-gray-800 hover:bg-gray-100"
          } disabled:opacity-50`}
          data-testid="run-agents-btn"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : hardStopped ? (
            <Lock className="w-3.5 h-3.5" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>{hardStopped ? "Top-Up Needed" : data ? "Re-run" : "Analyze"}</span>
        </button>
      </div>

      {!data ? (
        <div className="flex-1 flex flex-col justify-center py-5 text-xs text-gray-500 leading-relaxed">
          <p>
            Run the 3-agent research panel (Momentum Analyst, Risk Manager, Contrarian Macro) to evaluate the Kronos forecast for{" "}
            <span className="font-mono font-semibold text-gray-800">{symbol}</span> and generate a pre-filled{" "}
            <strong>Staged Trade Draft</strong> for your review.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Orchestrator Synthesis */}
          <div className="p-3.5 bg-gray-50 border border-gray-200">
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                Research Consensus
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
              <div key={agent.name} className="py-2.5 first:pt-2">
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

          {/* Mode 1: Staged Trade Draft — Ready for Your Review */}
          {data.stagedDraft && (
            <StagedDraftCard
              compact
              draft={data.stagedDraft}
              connections={connections}
              manualBrokerMode={manualBrokerMode}
              onUpdated={(updated) => setData((prev) => ({ ...prev, stagedDraft: updated }))}
            />
          )}
        </div>
      )}
    </div>
  );
}
