"""Discord channel notifications via incoming webhooks.

The user pastes a channel webhook URL in the dashboard (no bot token needed).
We POST rich embeds for actionable signals and the daily digest.
"""
import requests


def send_webhook(url, content=None, embeds=None):
    payload = {}
    if content:
        payload["content"] = content
    if embeds:
        payload["embeds"] = embeds
    r = requests.post(url, json=payload, timeout=10)
    return r.status_code in (200, 204)


def signal_embed(symbol, interval, signal, source="Kronos + agents"):
    color = 0x059669 if signal["action"] == "BUY" else 0xDC2626 if signal["action"] == "SELL" else 0x6B7280
    return {
        "title": f"{signal['action']} · {symbol} ({interval})",
        "color": color,
        "fields": [
            {"name": "Confidence", "value": f"{signal.get('confidence', 0)}%", "inline": True},
            {"name": "Expected move", "value": f"{signal.get('expected_change_pct', 0)}%", "inline": True},
            {"name": "Target", "value": f"{signal.get('target_price', '—')}", "inline": True},
        ],
        "footer": {"text": f"LOUIE · The AI Trading Platform · {source}"},
    }


def digest_embed(digest):
    lines = []
    for i, r in enumerate(digest.get("results", [])[:8]):
        s = r["signal"]
        lines.append(f"**{i+1}. {r['symbol']}** — {s['action']} ({s['confidence']}%, {s['expected_change_pct']}%)")
    return {
        "title": f"Daily Signal Digest — {digest.get('date', '')}",
        "description": "\n".join(lines) or "No signals.",
        "color": 0x2563EB,
        "footer": {"text": "LOUIE · The AI Trading Platform"},
    }
