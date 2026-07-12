"""Backend tests for Kronos Signal Engine.

Covers:
- health / assets
- candles (crypto BTC via Binance.US, equity AAPL via yfinance, invalid symbol)
- forecast (crypto + stock)  -- real Kronos CPU inference, generous timeouts
- backtest (crypto)          -- multiple inferences, longest timeout
- watchlist CRUD
- recent forecasts
"""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    # fall back to frontend/.env
    from pathlib import Path
    envp = Path("/app/frontend/.env")
    if envp.exists():
        for line in envp.read_text().splitlines():
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
                break
assert BASE_URL, "REACT_APP_BACKEND_URL missing"
API = f"{BASE_URL}/api"


@pytest.fixture(scope="session")
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


# ---------- health / assets ----------
class TestHealth:
    def test_root(self, client):
        r = client.get(f"{API}/", timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert "Kronos" in d.get("message", "")
        assert d.get("device") in ("cpu", "cuda")

    def test_assets(self, client):
        r = client.get(f"{API}/assets", timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert "assets" in d and "intervals" in d
        syms = {a["symbol"] for a in d["assets"]}
        assert {"BTC", "AAPL"}.issubset(syms)
        types = {a["type"] for a in d["assets"]}
        assert {"crypto", "stock"}.issubset(types)
        assert set(d["intervals"]) >= {"15m", "1h", "4h", "1d"}


# ---------- candles ----------
class TestCandles:
    def test_candles_btc(self, client):
        r = client.get(f"{API}/candles", params={"symbol": "BTC", "interval": "1h", "limit": 200}, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["symbol"] == "BTC" and d["interval"] == "1h"
        assert isinstance(d["candles"], list) and len(d["candles"]) > 50
        c = d["candles"][-1]
        for k in ("timestamp", "open", "high", "low", "close", "volume"):
            assert k in c
        assert c["close"] > 0

    def test_candles_aapl(self, client):
        r = client.get(f"{API}/candles", params={"symbol": "AAPL", "interval": "1d", "limit": 200}, timeout=60)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["symbol"] == "AAPL"
        assert len(d["candles"]) > 50
        assert d["candles"][-1]["close"] > 0

    def test_candles_invalid_symbol(self, client):
        r = client.get(f"{API}/candles", params={"symbol": "ZZZZZ", "interval": "1h"}, timeout=20)
        assert r.status_code == 400
        assert "detail" in r.json()


# ---------- forecast (real Kronos CPU inference) ----------
class TestForecast:
    def test_forecast_btc(self, client):
        payload = {
            "symbol": "BTC", "interval": "1h",
            "lookback": 120, "pred_len": 12,
            "T": 1.0, "top_p": 0.9, "sample_count": 6, "threshold_pct": 1.0,
        }
        t0 = time.time()
        r = client.post(f"{API}/forecast", json=payload, timeout=90)
        elapsed = time.time() - t0
        assert r.status_code == 200, f"{r.status_code} {r.text}"
        d = r.json()
        assert d["symbol"] == "BTC"
        assert isinstance(d["history"], list) and len(d["history"]) > 50
        fc = d["forecast"]
        assert len(fc["median"]["close"]) == 12
        assert len(fc["close_p10"]) == 12
        assert len(fc["close_p90"]) == 12
        assert len(fc["timestamps"]) == 12
        # p10 <= median close <= p90 (loose sanity)
        for lo, med, hi in zip(fc["close_p10"], fc["median"]["close"], fc["close_p90"]):
            assert lo <= hi
        sig = d["signal"]
        assert sig["action"] in ("BUY", "SELL", "HOLD")
        assert 0 <= sig["confidence"] <= 100
        assert sig["target_price"] > 0
        assert "expected_change_pct" in sig and "coarse_trend" in sig
        print(f"BTC forecast elapsed: {elapsed:.1f}s")

    def test_forecast_aapl(self, client):
        payload = {
            "symbol": "AAPL", "interval": "1d",
            "lookback": 120, "pred_len": 10,
            "T": 1.0, "top_p": 0.9, "sample_count": 6, "threshold_pct": 1.0,
        }
        t0 = time.time()
        r = client.post(f"{API}/forecast", json=payload, timeout=90)
        elapsed = time.time() - t0
        assert r.status_code == 200, f"{r.status_code} {r.text}"
        d = r.json()
        assert len(d["forecast"]["median"]["close"]) == 10
        assert d["signal"]["action"] in ("BUY", "SELL", "HOLD")
        print(f"AAPL forecast elapsed: {elapsed:.1f}s")


# ---------- backtest ----------
class TestBacktest:
    def test_backtest_btc(self, client):
        payload = {
            "symbol": "BTC", "interval": "1h",
            "lookback": 120, "pred_len": 12,
            "T": 1.0, "top_p": 0.9, "sample_count": 4,
            "threshold_pct": 1.0, "eval_points": 4,
        }
        t0 = time.time()
        r = client.post(f"{API}/backtest", json=payload, timeout=240)
        elapsed = time.time() - t0
        assert r.status_code == 200, f"{r.status_code} {r.text}"
        d = r.json()
        for k in ("strategy_return_pct", "buy_hold_return_pct",
                  "directional_accuracy_pct", "trades"):
            assert k in d
        assert isinstance(d["trades"], list) and len(d["trades"]) == 4
        t = d["trades"][0]
        for k in ("timestamp", "action", "predicted_change_pct",
                  "realised_change_pct", "entry_price", "exit_price"):
            assert k in t
        print(f"BTC backtest elapsed: {elapsed:.1f}s")


# ---------- watchlist CRUD ----------
class TestWatchlist:
    def test_watchlist_crud(self, client):
        # Cleanup first (idempotent)
        client.delete(f"{API}/watchlist/ETH", timeout=15)

        # Add
        r = client.post(f"{API}/watchlist", json={"symbol": "ETH"}, timeout=15)
        assert r.status_code == 200, r.text
        assert r.json().get("symbol") == "ETH"
        assert r.json().get("status") in ("added", "exists")

        # List
        r = client.get(f"{API}/watchlist", timeout=15)
        assert r.status_code == 200
        syms = [w["symbol"] for w in r.json()["watchlist"]]
        assert "ETH" in syms

        # Delete
        r = client.delete(f"{API}/watchlist/ETH", timeout=15)
        assert r.status_code == 200
        assert r.json()["status"] == "removed"

        # Verify removal
        r = client.get(f"{API}/watchlist", timeout=15)
        syms = [w["symbol"] for w in r.json()["watchlist"]]
        assert "ETH" not in syms

    def test_watchlist_invalid_symbol(self, client):
        r = client.post(f"{API}/watchlist", json={"symbol": "NOTREAL"}, timeout=15)
        assert r.status_code == 400


# ---------- recent forecasts (requires prior forecast test) ----------
class TestForecastList:
    def test_forecasts_recent(self, client):
        r = client.get(f"{API}/forecasts", params={"limit": 5}, timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert "forecasts" in d
        assert isinstance(d["forecasts"], list)
