"""Mixture-of-Agents consensus layer for the Orchestrator of Fortune.

Several cheap LLM "analyst agents" (different providers/personas) independently
judge a Kronos forecast, then an aggregator ("the Orchestrator") synthesizes a
single BUY/SELL/HOLD decision. Uses the Emergent universal LLM key.
"""
import os
import re
import json
import asyncio

from dotenv import load_dotenv
from pathlib import Path

load_dotenv(Path(__file__).parent / ".env")
from emergentintegrations.llm.chat import LlmChat, UserMessage

KEY = os.environ.get("EMERGENT_LLM_KEY")

# Cheap small models to keep per-decision cost low
AGENTS = [
    {"name": "Momentum Analyst", "provider": "openai", "model": "gpt-5.4-mini",
     "persona": "a momentum / trend-following trader who favors riding established directional moves"},
    {"name": "Risk Manager", "provider": "anthropic", "model": "claude-haiku-4-5-20251001",
     "persona": "a cautious risk manager who weighs downside, volatility and wide uncertainty bands heavily and leans defensive"},
    {"name": "Contrarian Macro", "provider": "gemini", "model": "gemini-2.5-flash",
     "persona": "a contrarian macro trader who looks for mean-reversion and fades overreactions"},
]
AGGREGATOR = {"provider": "openai", "model": "gpt-5.4-mini"}


def _parse_json(text):
    if not text:
        return None
    m = re.search(r"\{.*\}", text, re.DOTALL)
    if not m:
        return None
    try:
        return json.loads(m.group(0))
    except Exception:
        return None


def _ctx_text(ctx):
    return (
        f"Asset: {ctx['symbol']} ({ctx['interval']}). Current price: {ctx['current_price']}. "
        f"Kronos AI forecasts a {ctx['expected_change_pct']}% move over the next {ctx['pred_len']} bars "
        f"(median target {ctx['target_price']}, downside p10 {ctx['horizon_low']}, upside p90 {ctx['horizon_high']}, "
        f"sampled-path agreement {ctx['confidence']}%)."
    )


async def _run_agent(a, ctx):
    sys = (
        f"You are {a['persona']}. You are one of several trading agents reviewing a Kronos AI price forecast. "
        "Respond with ONLY compact JSON, no prose: "
        '{"stance":"BUY|SELL|HOLD","confidence":<integer 0-100>,"rationale":"<max 20 words>"}'
    )
    try:
        chat = LlmChat(api_key=KEY, session_id=f"agent-{a['name']}", system_message=sys).with_model(a["provider"], a["model"])
        resp = await chat.send_message(UserMessage(text=_ctx_text(ctx)))
        data = _parse_json(resp) or {}
        return {
            "name": a["name"], "model": a["model"],
            "stance": str(data.get("stance", "HOLD")).upper(),
            "confidence": int(data.get("confidence", 0) or 0),
            "rationale": str(data.get("rationale", ""))[:160],
        }
    except Exception as e:  # noqa: BLE001
        return {"name": a["name"], "model": a["model"], "stance": "HOLD", "confidence": 0,
                "rationale": f"agent error: {str(e)[:80]}"}


async def run_consensus(ctx):
    agents = await asyncio.gather(*[_run_agent(a, ctx) for a in AGENTS])
    summary = "\n".join(
        f"- {r['name']} ({r['model']}): {r['stance']} (conf {r['confidence']}) — {r['rationale']}" for r in agents
    )
    sys = (
        "You are the Orchestrator, chief decision agent of the Orchestrator of Fortune. "
        "Given a Kronos forecast and several analyst opinions, synthesize ONE final trading decision, "
        "weighing agreement and risk. Respond with ONLY compact JSON: "
        '{"action":"BUY|SELL|HOLD","confidence":<integer 0-100>,"rationale":"<max 30 words>"}'
    )
    try:
        chat = LlmChat(api_key=KEY, session_id="orchestrator", system_message=sys).with_model(AGGREGATOR["provider"], AGGREGATOR["model"])
        resp = await chat.send_message(UserMessage(text=_ctx_text(ctx) + "\n\nAnalyst opinions:\n" + summary))
        data = _parse_json(resp) or {}
        consensus = {
            "action": str(data.get("action", "HOLD")).upper(),
            "confidence": int(data.get("confidence", 0) or 0),
            "rationale": str(data.get("rationale", ""))[:200],
        }
    except Exception as e:  # noqa: BLE001
        votes = [r["stance"] for r in agents]
        action = max(set(votes), key=votes.count) if votes else "HOLD"
        consensus = {"action": action, "confidence": 0, "rationale": f"aggregator error, majority vote used ({str(e)[:60]})"}

    return {"agents": agents, "consensus": consensus}
