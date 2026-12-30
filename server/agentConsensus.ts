import axios from 'axios';
import { GoogleGenAI } from '@google/genai';

export interface AgentDecision {
  name: string;
  model: string;
  stance: 'BUY' | 'SELL' | 'HOLD';
  confidence: number;
  rationale: string;
}

export interface ConsensusResult {
  agents: AgentDecision[];
  consensus: {
    action: 'BUY' | 'SELL' | 'HOLD';
    confidence: number;
    rationale: string;
  };
}

export interface SignalContext {
  symbol: string;
  interval: string;
  pred_len: number;
  current_price: number;
  expected_change_pct: number;
  target_price: number;
  horizon_low: number;
  horizon_high: number;
  confidence: number;
}

export const DEFAULT_OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-6-luna';

let geminiClient: GoogleGenAI | null = null;
function getGemini(): GoogleGenAI | null {
  if (!geminiClient && process.env.GEMINI_API_KEY) {
    try {
      geminiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    } catch {
      geminiClient = null;
    }
  }
  return geminiClient;
}

function buildAnalystPrompt(ctx: SignalContext, modelLabel: string): string {
  return `You are the Orchestrator and a panel of three research analysts reviewing a Kronos time-series price projection:
Asset: ${ctx.symbol} (${ctx.interval})
Current price: $${ctx.current_price}
Expected move: ${ctx.expected_change_pct}% over next ${ctx.pred_len} bars (Target: $${ctx.target_price}, Downside P10: $${ctx.horizon_low}, Upside P90: $${ctx.horizon_high}, Model Confidence: ${ctx.confidence}%)

Generate independent research stances for:
1. Momentum Analyst (trend-following, evaluates directional velocity)
2. Risk Manager (defensive, evaluates downside P10 band & uncertainty envelope)
3. Contrarian Macro (evaluates mean-reversion and potential overextension)
And finally synthesize the Orchestrator Research Consensus.

Respond strictly in valid JSON matching this exact structure:
{
  "agents": [
    {"name": "Momentum Analyst", "model": "${modelLabel}", "stance": "BUY|SELL|HOLD", "confidence": 0, "rationale": "short 1-sentence research note"},
    {"name": "Risk Manager", "model": "${modelLabel}", "stance": "BUY|SELL|HOLD", "confidence": 0, "rationale": "short 1-sentence research note"},
    {"name": "Contrarian Macro", "model": "${modelLabel}", "stance": "BUY|SELL|HOLD", "confidence": 0, "rationale": "short 1-sentence research note"}
  ],
  "consensus": {
    "action": "BUY|SELL|HOLD",
    "confidence": 0,
    "rationale": "concise synthesis of the research output"
  }
}`;
}

async function callOpenAiConsensus(ctx: SignalContext): Promise<ConsensusResult | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  const model = process.env.OPENAI_MODEL || 'gpt-6-luna';
  try {
    const res = await axios.post(
      'https://api.openai.com/v1/chat/completions',
      {
        model,
        reasoning_effort: 'none',
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You are a disciplined quantitative research panel producing structured JSON research outputs for self-directed review.',
          },
          {
            role: 'user',
            content: buildAnalystPrompt(ctx, model),
          },
        ],
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 15000,
      },
    );

    const content = res.data?.choices?.[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content);
    if (Array.isArray(parsed.agents) && parsed.consensus) {
      return parsed;
    }
  } catch (err) {
    console.warn(`OpenAI (${model}) consensus fallback:`, err instanceof Error ? err.message : err);
  }
  return null;
}

export async function runAgentConsensus(ctx: SignalContext): Promise<ConsensusResult> {
  const activeModel = process.env.OPENAI_MODEL || 'gpt-6-luna';

  // 1. Primary lightweight LLM: OpenAI gpt-6-luna with reasoning_effort: "none"
  const openAiResult = await callOpenAiConsensus(ctx);
  if (openAiResult) {
    return openAiResult;
  }

  // 2. Optional secondary fallback: Gemini if configured
  const gemini = getGemini();
  if (gemini) {
    try {
      const res = await gemini.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: buildAnalystPrompt(ctx, 'gemini-2.5-flash'),
        config: { responseMimeType: 'application/json' },
      });

      const parsed = JSON.parse(res.text || '{}');
      if (parsed.agents && parsed.consensus) {
        return parsed;
      }
    } catch (e) {
      console.warn('Gemini MoA fallback to quantitative rules:', e);
    }
  }

  // 3. Deterministic quantitative multi-perspective research fallback
  const expectedMove = ctx.expected_change_pct;
  const downsideBand = ((ctx.horizon_low - ctx.current_price) / ctx.current_price) * 100;
  const upsideBand = ((ctx.horizon_high - ctx.current_price) / ctx.current_price) * 100;
  const modelConf = ctx.confidence;

  // Momentum Analyst
  let momStance: 'BUY' | 'SELL' | 'HOLD' = 'HOLD';
  let momConf = Math.min(95, Math.max(30, Math.round(modelConf + 5)));
  let momRationale = '';
  if (expectedMove > 1.2 && modelConf >= 55) {
    momStance = 'BUY';
    momRationale = `Strong bullish velocity (+${expectedMove}%) with high path agreement toward $${ctx.target_price}.`;
  } else if (expectedMove < -1.2 && modelConf >= 55) {
    momStance = 'SELL';
    momRationale = `Sustained downward slope (-${Math.abs(expectedMove)}%). Momentum favors defensive reduction or short bias.`;
  } else {
    momStance = 'HOLD';
    momConf = 45;
    momRationale = `Indecisive trajectory (${expectedMove >= 0 ? '+' : ''}${expectedMove}%). Insufficient conviction for momentum entry.`;
  }

  // Risk Manager
  let riskStance: 'BUY' | 'SELL' | 'HOLD' = 'HOLD';
  let riskConf = 65;
  let riskRationale = '';
  const riskReward = Math.abs(upsideBand) / (Math.abs(downsideBand) || 1);
  if (Math.abs(downsideBand) > 6.0) {
    riskStance = 'HOLD';
    riskConf = 75;
    riskRationale = `Wide uncertainty envelope (downside tail ${downsideBand.toFixed(1)}%). Risk tolerance suggests standing aside.`;
  } else if (momStance === 'BUY' && riskReward > 1.6 && modelConf >= 60) {
    riskStance = 'BUY';
    riskConf = Math.min(85, Math.round(modelConf - 5));
    riskRationale = `Asymmetric payoff with bounded P10 tail (${downsideBand.toFixed(1)}% vs +${upsideBand.toFixed(1)}%). Size carefully.`;
  } else if (expectedMove < -2.0) {
    riskStance = 'SELL';
    riskConf = 70;
    riskRationale = `Elevated downside vulnerability. Trimming exposure may help manage drawdown risk.`;
  } else {
    riskStance = 'HOLD';
    riskConf = 60;
    riskRationale = `Balanced risk-reward profile (${riskReward.toFixed(2)}x). Neutral defensive stance.`;
  }

  // Contrarian Macro
  let macroStance: 'BUY' | 'SELL' | 'HOLD' = 'HOLD';
  let macroConf = 55;
  let macroRationale = '';
  if (expectedMove > 4.5) {
    macroStance = 'HOLD';
    macroConf = 60;
    macroRationale = `Projected move appears stretched (+${expectedMove}%). Watch for mean-reversion pullback before chasing.`;
  } else if (expectedMove < -4.5) {
    macroStance = 'BUY';
    macroConf = 58;
    macroRationale = `Oversold reading on deep downside forecast. Potential contrarian mean-reversion candidate.`;
  } else if (momStance === 'BUY') {
    macroStance = 'BUY';
    macroConf = 62;
    macroRationale = `Macro baseline aligns with directional trend. Moderate bullish posture.`;
  } else {
    macroStance = 'HOLD';
    macroConf = 50;
    macroRationale = `Macro signals remain neutral in the current liquidity regime.`;
  }

  // Consensus Aggregation
  const votes = [momStance, riskStance, macroStance];
  const buyVotes = votes.filter((v) => v === 'BUY').length;
  const sellVotes = votes.filter((v) => v === 'SELL').length;

  let consensusAction: 'BUY' | 'SELL' | 'HOLD' = 'HOLD';
  let consensusConf = 50;
  let consensusRationale = '';

  if (buyVotes >= 2 && riskStance !== 'SELL') {
    consensusAction = 'BUY';
    consensusConf = Math.round((momConf + riskConf + macroConf) / 3);
    consensusRationale = `Majority bullish research alignment (+${expectedMove}% projected target) with bounded downside range.`;
  } else if (sellVotes >= 2) {
    consensusAction = 'SELL';
    consensusConf = Math.round((momConf + riskConf + macroConf) / 3);
    consensusRationale = `Majority agreement on downside risk. Defensive exit or reduced exposure indicated.`;
  } else {
    consensusAction = 'HOLD';
    consensusConf = 52;
    consensusRationale = `Divergent analyst views between momentum and risk filters. Awaiting clearer structural confirmation.`;
  }

  return {
    agents: [
      { name: 'Momentum Analyst', model: activeModel, stance: momStance, confidence: momConf, rationale: momRationale },
      { name: 'Risk Manager', model: activeModel, stance: riskStance, confidence: riskConf, rationale: riskRationale },
      { name: 'Contrarian Macro', model: activeModel, stance: macroStance, confidence: macroConf, rationale: macroRationale },
    ],
    consensus: {
      action: consensusAction,
      confidence: consensusConf,
      rationale: consensusRationale,
    },
  };
}
