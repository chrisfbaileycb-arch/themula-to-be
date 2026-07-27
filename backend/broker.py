"""Order routing abstraction.

Paper accounting always stays inside the app (virtual bankroll + vault). When the
bot runs in LIVE mode with a saved connection, it ALSO mirrors the order to the
real exchange through the adapter below. Alpaca is the reference implementation;
other venues raise a clear message until finalized with your keys.
"""
import requests


def _alpaca_symbol(symbol):
    # Bot trades crypto symbols like "BTC"; Alpaca crypto uses "BTC/USD".
    return f"{symbol}/USD"


def place_order(exchange, creds, live, symbol, side, qty):
    """Submit a market order. Returns {ok, order_id|None, message}."""
    if exchange == "alpaca":
        base = "https://api.alpaca.markets" if live else "https://paper-api.alpaca.markets"
        try:
            r = requests.post(
                f"{base}/v2/orders",
                headers={
                    "APCA-API-KEY-ID": creds["api_key"],
                    "APCA-API-SECRET-KEY": creds["api_secret"],
                },
                json={
                    "symbol": _alpaca_symbol(symbol),
                    "qty": round(qty, 8),
                    "side": side.lower(),
                    "type": "market",
                    "time_in_force": "gtc",
                },
                timeout=12,
            )
            if r.status_code in (200, 201):
                return {"ok": True, "order_id": r.json().get("id"), "message": f"Alpaca {side} order accepted"}
            return {"ok": False, "order_id": None, "message": f"Alpaca error {r.status_code}: {r.text[:120]}"}
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "order_id": None, "message": f"Alpaca request failed: {str(e)[:100]}"}

    return {"ok": False, "order_id": None,
            "message": f"Live order routing for '{exchange}' is not finalized in-app; verify on your own stack."}
