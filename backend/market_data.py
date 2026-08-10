"""Market data ingestion.

Crypto  -> Binance public REST klines (no API key)
Equities -> yfinance
Both are normalised to a common OHLCV candle schema:
  {timestamp(iso), open, high, low, close, volume}
"""
import time
from datetime import datetime, timezone
import requests
import pandas as pd
import yfinance as yf

BINANCE_BASE = "https://api.binance.us/api/v3/klines"
YAHOO_SEARCH = "https://query2.finance.yahoo.com/v1/finance/search"
_UA = {"User-Agent": "Mozilla/5.0"}
_US_EXCHANGES = {"NMS", "NYQ", "NGM", "NCM", "ASE", "PCX", "BATS", "NYS", "NAS"}

# Supported universe shown in the UI
ASSETS = [
    # ---- Crypto (Binance.US) ----
    {"symbol": "BTC", "name": "Bitcoin", "type": "crypto", "pair": "BTCUSDT", "group": "crypto"},
    {"symbol": "ETH", "name": "Ethereum", "type": "crypto", "pair": "ETHUSDT", "group": "crypto"},
    {"symbol": "SOL", "name": "Solana", "type": "crypto", "pair": "SOLUSDT", "group": "crypto"},
    {"symbol": "BNB", "name": "BNB", "type": "crypto", "pair": "BNBUSDT", "group": "crypto"},
    {"symbol": "XRP", "name": "XRP", "type": "crypto", "pair": "XRPUSDT", "group": "crypto"},
    {"symbol": "DOGE", "name": "Dogecoin", "type": "crypto", "pair": "DOGEUSDT", "group": "crypto"},
    {"symbol": "ADA", "name": "Cardano", "type": "crypto", "pair": "ADAUSDT", "group": "crypto"},
    # ---- Indices (real index levels via Yahoo) + tradable index ETFs ----
    {"symbol": "^DJI", "name": "Dow Jones Industrial Average", "type": "index", "pair": "^DJI", "group": "index"},
    {"symbol": "^GSPC", "name": "S&P 500 Index", "type": "index", "pair": "^GSPC", "group": "index"},
    {"symbol": "^IXIC", "name": "Nasdaq Composite", "type": "index", "pair": "^IXIC", "group": "index"},
    {"symbol": "DIA", "name": "Dow Jones 30 ETF", "type": "stock", "pair": "DIA", "group": "index"},
    {"symbol": "SPY", "name": "S&P 500 ETF", "type": "stock", "pair": "SPY", "group": "index"},
    {"symbol": "QQQ", "name": "Nasdaq 100 ETF", "type": "stock", "pair": "QQQ", "group": "index"},
    # ---- Dow Jones Industrial Average 30 components ----
    {"symbol": "AAPL", "name": "Apple", "type": "stock", "pair": "AAPL", "group": "dow"},
    {"symbol": "AMGN", "name": "Amgen", "type": "stock", "pair": "AMGN", "group": "dow"},
    {"symbol": "AMZN", "name": "Amazon", "type": "stock", "pair": "AMZN", "group": "dow"},
    {"symbol": "AXP", "name": "American Express", "type": "stock", "pair": "AXP", "group": "dow"},
    {"symbol": "BA", "name": "Boeing", "type": "stock", "pair": "BA", "group": "dow"},
    {"symbol": "CAT", "name": "Caterpillar", "type": "stock", "pair": "CAT", "group": "dow"},
    {"symbol": "CRM", "name": "Salesforce", "type": "stock", "pair": "CRM", "group": "dow"},
    {"symbol": "CSCO", "name": "Cisco", "type": "stock", "pair": "CSCO", "group": "dow"},
    {"symbol": "CVX", "name": "Chevron", "type": "stock", "pair": "CVX", "group": "dow"},
    {"symbol": "DIS", "name": "Disney", "type": "stock", "pair": "DIS", "group": "dow"},
    {"symbol": "GS", "name": "Goldman Sachs", "type": "stock", "pair": "GS", "group": "dow"},
    {"symbol": "HD", "name": "Home Depot", "type": "stock", "pair": "HD", "group": "dow"},
    {"symbol": "HON", "name": "Honeywell", "type": "stock", "pair": "HON", "group": "dow"},
    {"symbol": "IBM", "name": "IBM", "type": "stock", "pair": "IBM", "group": "dow"},
    {"symbol": "JNJ", "name": "Johnson & Johnson", "type": "stock", "pair": "JNJ", "group": "dow"},
    {"symbol": "JPM", "name": "JPMorgan Chase", "type": "stock", "pair": "JPM", "group": "dow"},
    {"symbol": "KO", "name": "Coca-Cola", "type": "stock", "pair": "KO", "group": "dow"},
    {"symbol": "MCD", "name": "McDonald's", "type": "stock", "pair": "MCD", "group": "dow"},
    {"symbol": "MMM", "name": "3M", "type": "stock", "pair": "MMM", "group": "dow"},
    {"symbol": "MRK", "name": "Merck", "type": "stock", "pair": "MRK", "group": "dow"},
    {"symbol": "MSFT", "name": "Microsoft", "type": "stock", "pair": "MSFT", "group": "dow"},
    {"symbol": "NKE", "name": "Nike", "type": "stock", "pair": "NKE", "group": "dow"},
    {"symbol": "NVDA", "name": "NVIDIA", "type": "stock", "pair": "NVDA", "group": "dow"},
    {"symbol": "PG", "name": "Procter & Gamble", "type": "stock", "pair": "PG", "group": "dow"},
    {"symbol": "SHW", "name": "Sherwin-Williams", "type": "stock", "pair": "SHW", "group": "dow"},
    {"symbol": "TRV", "name": "Travelers", "type": "stock", "pair": "TRV", "group": "dow"},
    {"symbol": "UNH", "name": "UnitedHealth", "type": "stock", "pair": "UNH", "group": "dow"},
    {"symbol": "V", "name": "Visa", "type": "stock", "pair": "V", "group": "dow"},
    {"symbol": "VZ", "name": "Verizon", "type": "stock", "pair": "VZ", "group": "dow"},
    {"symbol": "WMT", "name": "Walmart", "type": "stock", "pair": "WMT", "group": "dow"},
    # ---- Other mega-caps (not in the Dow) ----
    {"symbol": "GOOGL", "name": "Alphabet", "type": "stock", "pair": "GOOGL", "group": "stock"},
    {"symbol": "META", "name": "Meta Platforms", "type": "stock", "pair": "META", "group": "stock"},
    {"symbol": "TSLA", "name": "Tesla", "type": "stock", "pair": "TSLA", "group": "stock"},
]
ASSET_MAP = {a["symbol"]: a for a in ASSETS}

# interval -> (binance code, yfinance interval, yfinance period, pandas freq)
INTERVALS = {
    "15m": ("15m", "15m", "60d", "15min"),
    "1h": ("1h", "1h", "730d", "1h"),
    "4h": ("4h", "1h", "730d", "4h"),   # yfinance has no 4h; resampled from 1h
    "1d": ("1d", "1d", "5y", "1D"),
}


def _binance_klines(pair, interval, limit):
    b_code = INTERVALS[interval][0]
    # Binance has no native 4h? it does: 4h exists. Use it directly.
    params = {"symbol": pair, "interval": b_code, "limit": min(limit, 1000)}
    r = requests.get(BINANCE_BASE, params=params, timeout=20)
    r.raise_for_status()
    rows = r.json()
    out = []
    for k in rows:
        out.append({
            "timestamp": datetime.fromtimestamp(k[0] / 1000, tz=timezone.utc).isoformat(),
            "open": float(k[1]), "high": float(k[2]), "low": float(k[3]),
            "close": float(k[4]), "volume": float(k[5]),
        })
    return out


def _yf_candles(symbol, interval, limit):
    yf_int, yf_period = INTERVALS[interval][1], INTERVALS[interval][2]
    tk = yf.Ticker(symbol)
    hist = tk.history(period=yf_period, interval=yf_int, auto_adjust=False)
    if hist.empty:
        return []
    hist = hist.dropna()
    if interval == "4h":
        hist = hist.resample("4h").agg({
            "Open": "first", "High": "max", "Low": "min", "Close": "last", "Volume": "sum"
        }).dropna()
    hist = hist.tail(limit)
    out = []
    for ts, row in hist.iterrows():
        ts_utc = ts.tz_convert("UTC") if ts.tzinfo else ts.tz_localize("UTC")
        out.append({
            "timestamp": ts_utc.isoformat(),
            "open": float(row["Open"]), "high": float(row["High"]),
            "low": float(row["Low"]), "close": float(row["Close"]),
            "volume": float(row["Volume"]),
        })
    return out


def get_candles(symbol, limit=300, interval="1h"):
    asset = resolve_asset(symbol)
    if asset is None:
        raise ValueError(f"Unknown symbol {symbol}")
    if interval not in INTERVALS:
        raise ValueError(f"Unsupported interval {interval}")
    if asset["type"] == "crypto":
        return _binance_klines(asset["pair"], interval, limit)
    return _yf_candles(asset["pair"], interval, limit)


def resolve_asset(symbol):
    """Resolve a symbol to an asset descriptor.

    Curated crypto/stock symbols map directly. Any other symbol is treated as a
    US equity/ETF ticker served via yfinance (full US market support).
    """
    symbol = symbol.upper().strip()
    if symbol in ASSET_MAP:
        return ASSET_MAP[symbol]
    return {"symbol": symbol, "name": symbol, "type": "stock", "pair": symbol}


def search_symbols(query, limit=12):
    """Search the full US market (equities + ETFs) via Yahoo Finance."""
    q = query.strip()
    if not q:
        return []
    try:
        r = requests.get(
            YAHOO_SEARCH,
            params={"q": q, "quotesCount": 20, "newsCount": 0},
            headers=_UA, timeout=10,
        )
        r.raise_for_status()
        quotes = r.json().get("quotes", [])
    except Exception:
        return []

    out = []
    seen = set()
    for item in quotes:
        sym = item.get("symbol")
        qtype = item.get("quoteType")
        exch = item.get("exchange", "")
        if not sym or sym in seen:
            continue
        # crypto results from Yahoo look like BTC-USD; prefer our curated crypto
        if qtype == "CRYPTOCURRENCY":
            continue
        if qtype not in ("EQUITY", "ETF"):
            continue
        if exch not in _US_EXCHANGES:
            continue
        seen.add(sym)
        out.append({
            "symbol": sym,
            "name": item.get("longname") or item.get("shortname") or sym,
            "type": "stock",
            "exchange": item.get("exchDisp", ""),
        })
        if len(out) >= limit:
            break
    return out


def get_movers():
    """24h % change across the featured universe (crypto via Binance.US, equities/indices via yfinance)."""
    import json as _json
    crypto = [a for a in ASSETS if a["type"] == "crypto"]
    others = [a for a in ASSETS if a["type"] != "crypto"]
    out = []

    # ---- Crypto: single Binance.US 24hr ticker call ----
    try:
        pairs = [a["pair"] for a in crypto]
        r = requests.get(
            "https://api.binance.us/api/v3/ticker/24hr",
            params={"symbols": _json.dumps(pairs, separators=(",", ":"))},
            timeout=15,
        )
        r.raise_for_status()
        data = {d["symbol"]: d for d in r.json()}
        for a in crypto:
            d = data.get(a["pair"])
            if not d:
                continue
            out.append({
                "symbol": a["symbol"], "name": a["name"], "type": a["type"], "group": a.get("group", "crypto"),
                "price": float(d["lastPrice"]), "change_pct": round(float(d["priceChangePercent"]), 2),
            })
    except Exception:
        pass

    # ---- Equities + indices: batched yfinance daily download ----
    try:
        syms = [a["pair"] for a in others]
        df = yf.download(
            " ".join(syms), period="5d", interval="1d",
            group_by="ticker", threads=True, progress=False, auto_adjust=False,
        )
        for a in others:
            try:
                sub = df[a["pair"]].dropna()
                if len(sub) < 2:
                    continue
                prev = float(sub["Close"].iloc[-2])
                last = float(sub["Close"].iloc[-1])
                chg = ((last - prev) / prev * 100) if prev else 0.0
                out.append({
                    "symbol": a["symbol"], "name": a["name"], "type": a["type"], "group": a.get("group", "stock"),
                    "price": last, "change_pct": round(chg, 2),
                })
            except Exception:
                continue
    except Exception:
        pass

    return out




def candles_to_df(candles):
    df = pd.DataFrame(candles)
    df["timestamps"] = pd.to_datetime(df["timestamp"])
    return df


def future_timestamps(last_ts, pred_len, interval):
    freq = INTERVALS[interval][3]
    start = pd.to_datetime(last_ts)
    rng = pd.date_range(start=start, periods=pred_len + 1, freq=freq)[1:]
    return pd.Series(rng)
