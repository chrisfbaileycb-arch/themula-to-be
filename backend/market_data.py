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
    {"symbol": "BTC", "name": "Bitcoin", "type": "crypto", "pair": "BTCUSDT"},
    {"symbol": "ETH", "name": "Ethereum", "type": "crypto", "pair": "ETHUSDT"},
    {"symbol": "SOL", "name": "Solana", "type": "crypto", "pair": "SOLUSDT"},
    {"symbol": "BNB", "name": "BNB", "type": "crypto", "pair": "BNBUSDT"},
    {"symbol": "XRP", "name": "XRP", "type": "crypto", "pair": "XRPUSDT"},
    {"symbol": "DOGE", "name": "Dogecoin", "type": "crypto", "pair": "DOGEUSDT"},
    {"symbol": "ADA", "name": "Cardano", "type": "crypto", "pair": "ADAUSDT"},
    # US market indices / ETFs
    {"symbol": "DIA", "name": "Dow Jones 30 ETF", "type": "stock", "pair": "DIA"},
    {"symbol": "SPY", "name": "S&P 500 ETF", "type": "stock", "pair": "SPY"},
    {"symbol": "QQQ", "name": "Nasdaq 100 ETF", "type": "stock", "pair": "QQQ"},
    # Mega-cap + full Dow Jones Industrial Average 30 components
    {"symbol": "AAPL", "name": "Apple", "type": "stock", "pair": "AAPL"},
    {"symbol": "AMGN", "name": "Amgen", "type": "stock", "pair": "AMGN"},
    {"symbol": "AMZN", "name": "Amazon", "type": "stock", "pair": "AMZN"},
    {"symbol": "AXP", "name": "American Express", "type": "stock", "pair": "AXP"},
    {"symbol": "BA", "name": "Boeing", "type": "stock", "pair": "BA"},
    {"symbol": "CAT", "name": "Caterpillar", "type": "stock", "pair": "CAT"},
    {"symbol": "CRM", "name": "Salesforce", "type": "stock", "pair": "CRM"},
    {"symbol": "CSCO", "name": "Cisco", "type": "stock", "pair": "CSCO"},
    {"symbol": "CVX", "name": "Chevron", "type": "stock", "pair": "CVX"},
    {"symbol": "DIS", "name": "Disney", "type": "stock", "pair": "DIS"},
    {"symbol": "GOOGL", "name": "Alphabet", "type": "stock", "pair": "GOOGL"},
    {"symbol": "GS", "name": "Goldman Sachs", "type": "stock", "pair": "GS"},
    {"symbol": "HD", "name": "Home Depot", "type": "stock", "pair": "HD"},
    {"symbol": "HON", "name": "Honeywell", "type": "stock", "pair": "HON"},
    {"symbol": "IBM", "name": "IBM", "type": "stock", "pair": "IBM"},
    {"symbol": "JNJ", "name": "Johnson & Johnson", "type": "stock", "pair": "JNJ"},
    {"symbol": "JPM", "name": "JPMorgan Chase", "type": "stock", "pair": "JPM"},
    {"symbol": "KO", "name": "Coca-Cola", "type": "stock", "pair": "KO"},
    {"symbol": "MCD", "name": "McDonald's", "type": "stock", "pair": "MCD"},
    {"symbol": "META", "name": "Meta Platforms", "type": "stock", "pair": "META"},
    {"symbol": "MMM", "name": "3M", "type": "stock", "pair": "MMM"},
    {"symbol": "MRK", "name": "Merck", "type": "stock", "pair": "MRK"},
    {"symbol": "MSFT", "name": "Microsoft", "type": "stock", "pair": "MSFT"},
    {"symbol": "NKE", "name": "Nike", "type": "stock", "pair": "NKE"},
    {"symbol": "NVDA", "name": "NVIDIA", "type": "stock", "pair": "NVDA"},
    {"symbol": "PG", "name": "Procter & Gamble", "type": "stock", "pair": "PG"},
    {"symbol": "SHW", "name": "Sherwin-Williams", "type": "stock", "pair": "SHW"},
    {"symbol": "TRV", "name": "Travelers", "type": "stock", "pair": "TRV"},
    {"symbol": "TSLA", "name": "Tesla", "type": "stock", "pair": "TSLA"},
    {"symbol": "UNH", "name": "UnitedHealth", "type": "stock", "pair": "UNH"},
    {"symbol": "V", "name": "Visa", "type": "stock", "pair": "V"},
    {"symbol": "VZ", "name": "Verizon", "type": "stock", "pair": "VZ"},
    {"symbol": "WMT", "name": "Walmart", "type": "stock", "pair": "WMT"},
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


def candles_to_df(candles):
    df = pd.DataFrame(candles)
    df["timestamps"] = pd.to_datetime(df["timestamp"])
    return df


def future_timestamps(last_ts, pred_len, interval):
    freq = INTERVALS[interval][3]
    start = pd.to_datetime(last_ts)
    rng = pd.date_range(start=start, periods=pred_len + 1, freq=freq)[1:]
    return pd.Series(rng)
