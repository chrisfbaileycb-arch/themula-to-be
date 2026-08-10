import os
import uuid
import time
import asyncio
import logging
from pathlib import Path
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import FastAPI, APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from pydantic import BaseModel, Field
import pandas as pd

import market_data
import kronos_service
import signals as signal_engine
import agents
import connections as conns
import broker
import notify

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="Kronos Signal Engine")
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# In-memory backtest job store (single worker process)
BACKTEST_JOBS = {}

scheduler = AsyncIOScheduler(timezone="UTC")


# ---------- Models ----------
class ForecastRequest(BaseModel):
    symbol: str
    interval: str = "1h"
    lookback: int = 200
    pred_len: int = 24
    T: float = 1.0
    top_p: float = 0.9
    sample_count: int = 10
    threshold_pct: float = 1.0
    model: str = "mini"


class BacktestRequest(BaseModel):
    symbol: str
    interval: str = "1h"
    lookback: int = 200
    pred_len: int = 24
    T: float = 1.0
    top_p: float = 0.9
    sample_count: int = 6
    threshold_pct: float = 1.0
    eval_points: int = 6
    model: str = "mini"


class WatchItem(BaseModel):
    symbol: str
    name: Optional[str] = None


class ScanRequest(BaseModel):
    symbols: List[str]
    interval: str = "1h"
    lookback: int = 150
    pred_len: int = 24
    T: float = 1.0
    top_p: float = 0.9
    sample_count: int = 10
    threshold_pct: float = 1.0
    model: str = "mini"


# ---------- Routes ----------
@api_router.get("/")
async def root():
    return {"message": "Kronos Signal Engine", "device": kronos_service.DEVICE}


@api_router.get("/models")
async def get_models():
    return kronos_service.list_models()


@api_router.get("/assets")
async def get_assets():
    return {"assets": market_data.ASSETS, "intervals": list(market_data.INTERVALS.keys())}


@api_router.get("/search")
async def search(q: str):
    results = await run_in_threadpool(market_data.search_symbols, q)
    return {"query": q, "results": results}


_MOVERS_CACHE = {"ts": 0.0, "data": None}


@api_router.get("/movers")
async def movers():
    """Top gainers/losers (24h % change) across the featured universe. Cached ~5 min."""
    now = time.time()
    if _MOVERS_CACHE["data"] is not None and (now - _MOVERS_CACHE["ts"]) < 300:
        return {"movers": _MOVERS_CACHE["data"], "cached": True}
    data = await run_in_threadpool(market_data.get_movers)
    _MOVERS_CACHE["data"] = data
    _MOVERS_CACHE["ts"] = now
    return {"movers": data, "cached": False}


@api_router.get("/candles")
async def get_candles(symbol: str, interval: str = "1h", limit: int = 300):
    try:
        candles = await run_in_threadpool(market_data.get_candles, symbol, limit, interval)
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
    if not candles:
        raise HTTPException(status_code=404, detail="No candles returned for this symbol/interval")
    return {"symbol": symbol, "interval": interval, "candles": candles}


def _run_forecast(req: ForecastRequest):
    candles = market_data.get_candles(req.symbol, limit=req.lookback + 5, interval=req.interval)
    df = market_data.candles_to_df(candles)
    if len(df) < 30:
        raise ValueError("Insufficient historical data")
    window = df.tail(req.lookback)
    x_df = window[["open", "high", "low", "close", "volume"]].reset_index(drop=True)
    x_ts = pd.Series(window["timestamps"].values)
    last_ts = window["timestamps"].iloc[-1]
    last_close = float(window["close"].iloc[-1])
    y_ts = market_data.future_timestamps(last_ts, req.pred_len, req.interval)

    fc = kronos_service.forecast(
        x_df, x_ts, y_ts, req.pred_len,
        T=req.T, top_p=req.top_p, sample_count=req.sample_count, model=req.model,
    )
    sig = signal_engine.build_signal(last_close, fc, req.threshold_pct)
    history = [
        {"timestamp": r["timestamp"], "open": r["open"], "high": r["high"],
         "low": r["low"], "close": r["close"], "volume": r["volume"]}
        for r in candles[-req.lookback:]
    ]
    return fc, sig, history


@api_router.post("/forecast")
async def create_forecast(req: ForecastRequest):
    try:
        fc, sig, history = await run_in_threadpool(_run_forecast, req)
    except Exception as e:
        logger.exception("forecast failed")
        raise HTTPException(status_code=400, detail=str(e))

    record = {
        "id": str(uuid.uuid4()),
        "symbol": req.symbol,
        "interval": req.interval,
        "params": req.model_dump(),
        "signal": sig,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.forecasts.insert_one({**record})

    return {
        "id": record["id"],
        "symbol": req.symbol,
        "interval": req.interval,
        "history": history,
        "forecast": fc,
        "signal": sig,
        "created_at": record["created_at"],
    }


def _run_scan(req: ScanRequest):
    fetched = []
    min_len = req.lookback
    for sym in req.symbols:
        try:
            candles = market_data.get_candles(sym, limit=req.lookback + 5, interval=req.interval)
        except Exception:  # noqa: BLE001
            continue
        df = market_data.candles_to_df(candles)
        if len(df) < 30:
            continue
        fetched.append((sym, df))
        min_len = min(min_len, len(df))
    if not fetched:
        raise ValueError("No usable data for the requested symbols")

    L = min(req.lookback, min_len)
    inputs, infos = [], []
    for sym, df in fetched:
        window = df.tail(L)
        x_df = window[["open", "high", "low", "close", "volume"]].reset_index(drop=True)
        x_ts = pd.Series(window["timestamps"].values)
        last_ts = window["timestamps"].iloc[-1]
        last_close = float(window["close"].iloc[-1])
        y_ts = market_data.future_timestamps(last_ts, req.pred_len, req.interval)
        inputs.append({"df": x_df, "x_timestamp": x_ts, "y_timestamp": y_ts})
        infos.append({"symbol": sym, "last_close": last_close})

    fcs = kronos_service.forecast_batch(
        inputs, req.pred_len, T=req.T, top_p=req.top_p, sample_count=req.sample_count, model=req.model,
    )
    results = []
    for info, fc in zip(infos, fcs):
        sig = signal_engine.build_signal(info["last_close"], fc, req.threshold_pct)
        asset = market_data.resolve_asset(info["symbol"])
        results.append({
            "symbol": info["symbol"], "name": asset["name"], "type": asset["type"],
            "signal": {k: v for k, v in sig.items() if k != "coarse_trend"},
        })
    results.sort(
        key=lambda r: abs(r["signal"]["expected_change_pct"]) * r["signal"]["confidence"],
        reverse=True,
    )
    return {"count": len(results), "interval": req.interval, "lookback": L, "results": results}


@api_router.post("/scan")
async def scan(req: ScanRequest):
    if not req.symbols:
        raise HTTPException(status_code=400, detail="No symbols provided")
    if len(req.symbols) > 12:
        raise HTTPException(status_code=400, detail="Max 12 symbols per scan")
    try:
        return await run_in_threadpool(_run_scan, req)
    except Exception as e:  # noqa: BLE001
        logger.exception("scan failed")
        raise HTTPException(status_code=400, detail=str(e))


async def generate_digest():
    """Build a daily signal digest by scanning the watchlist (or featured assets)."""
    watch = await db.watchlist.find({}, {"_id": 0}).to_list(100)
    if watch:
        symbols = [w["symbol"] for w in watch][:8]
        universe = "watchlist"
    else:
        symbols = [a["symbol"] for a in market_data.ASSETS][:8]
        universe = "featured"

    req = ScanRequest(symbols=symbols, interval="1h", lookback=120, pred_len=12,
                      sample_count=6, threshold_pct=1.0, model="mini")
    scan_res = await run_in_threadpool(_run_scan, req)
    date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    doc = {
        "id": str(uuid.uuid4()),
        "date": date_str,
        "universe": universe,
        "interval": "1h",
        "results": scan_res["results"],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.digests.replace_one({"date": date_str}, {**doc}, upsert=True)
    logger.info("digest generated for %s (%d assets)", date_str, len(scan_res["results"]))
    await _notify_digest(doc)
    return doc


@api_router.get("/digest/latest")
async def digest_latest():
    doc = await db.digests.find_one({}, {"_id": 0}, sort=[("created_at", -1)])
    return {"digest": doc}


@api_router.post("/digest/run")
async def digest_run():
    try:
        doc = await generate_digest()
    except Exception as e:  # noqa: BLE001
        logger.exception("digest run failed")
        raise HTTPException(status_code=400, detail=str(e))
    doc.pop("_id", None)
    return {"digest": doc}


# ---------- Mixture of Agents + Autonomous Bot ----------
class BotReset(BaseModel):
    initial: float = 100.0

class ConnectionIn(BaseModel):
    exchange: str
    credentials: dict

class BotMode(BaseModel):
    mode: str
    exchange: Optional[str] = None

class KillSwitch(BaseModel):
    enabled: bool
    pct: float = 20.0

class DiscordIn(BaseModel):
    webhook_url: Optional[str] = None
    enabled: bool = True
    events: dict = {"signals": True, "digest": True}
    min_confidence: int = 60

BOT_ID = "main"
CONF_MIN = 55


def _ctx_from_signal(symbol, interval, sig, pred_len):
    return {
        "symbol": symbol, "interval": interval, "pred_len": pred_len,
        "current_price": sig["current_price"], "expected_change_pct": sig["expected_change_pct"],
        "target_price": sig["target_price"], "horizon_low": sig["horizon_low"],
        "horizon_high": sig["horizon_high"], "confidence": sig["confidence"],
    }


@api_router.post("/agents/analyze")
async def agents_analyze(req: ForecastRequest):
    try:
        fc, sig, history = await run_in_threadpool(_run_forecast, req)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(e))
    ctx = _ctx_from_signal(req.symbol, req.interval, sig, req.pred_len)
    moa = await agents.run_consensus(ctx)
    return {"symbol": req.symbol, "signal": sig, **moa}


async def _get_account():
    acc = await db.bot_account.find_one({"id": BOT_ID}, {"_id": 0})
    if not acc:
        now = datetime.now(timezone.utc).isoformat()
        acc = {"id": BOT_ID, "initial": 100.0, "cash": 100.0, "vault": 0.0, "position": None,
               "next_threshold": 500.0, "target": 2500.0, "status": "stopped", "symbol": "BTC",
               "interval": "1h", "trading_mode": "paper", "exchange": None,
               "kill_switch_enabled": True, "kill_switch_pct": 20.0, "peak_value": 100.0,
               "last_consensus": None, "last_agents": None, "last_eval_at": None,
               "created_at": now, "updated_at": now}
        await db.bot_account.insert_one({**acc})
    acc.setdefault("trading_mode", "paper")
    acc.setdefault("exchange", None)
    acc.setdefault("kill_switch_enabled", True)
    acc.setdefault("kill_switch_pct", 20.0)
    acc.setdefault("peak_value", acc.get("initial", 100.0))
    return acc


async def _save_account(acc):
    acc["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.bot_account.replace_one({"id": BOT_ID}, {**acc}, upsert=True)


async def _last_price(symbol, interval):
    candles = await run_in_threadpool(market_data.get_candles, symbol, 2, interval)
    return float(candles[-1]["close"])


async def _bot_evaluate(acc):
    symbol, interval = acc["symbol"], acc["interval"]
    req = ForecastRequest(symbol=symbol, interval=interval, lookback=120, pred_len=12, sample_count=6)
    fc, sig, history = await run_in_threadpool(_run_forecast, req)
    ctx = _ctx_from_signal(symbol, interval, sig, 12)
    moa = await agents.run_consensus(ctx)
    consensus = moa["consensus"]
    price = float(sig["current_price"])
    action, conf = consensus["action"], consensus["confidence"]

    cash, vault, pos, nt = acc["cash"], acc["vault"], acc["position"], acc["next_threshold"]
    trade = None
    if pos is None and action == "BUY" and conf >= CONF_MIN and cash > 1:
        spend = round(cash * 0.95, 2)
        qty = spend / price
        cash = round(cash - spend, 2)
        pos = {"qty": qty, "entry": price}
        trade = {"side": "BUY", "qty": qty, "price": price, "pnl": 0.0}
    elif pos is not None and action == "SELL":
        proceeds = pos["qty"] * price
        pnl = (price - pos["entry"]) * pos["qty"]
        cash = round(cash + proceeds, 2)
        trade = {"side": "SELL", "qty": pos["qty"], "price": price, "pnl": round(pnl, 2)}
        pos = None

    # Vault rule: each time available cash crosses a $500 milestone, sweep $200 into the locked reserve
    while cash >= nt and cash - 200 >= 0:
        vault = round(vault + 200, 2)
        cash = round(cash - 200, 2)
        nt += 500

    equity = round(cash + (pos["qty"] * price if pos else 0), 2)
    total = round(equity + vault, 2)

    live_order = None
    if trade and acc.get("trading_mode") == "live" and acc.get("exchange"):
        try:
            creds = await _get_creds(acc["exchange"])
            if creds:
                live_order = await run_in_threadpool(
                    broker.place_order, acc["exchange"], creds, True, symbol, trade["side"], trade["qty"],
                )
        except Exception as e:  # noqa: BLE001
            live_order = {"ok": False, "order_id": None, "message": f"live route error: {str(e)[:100]}"}

    # Kill switch: trailing-drawdown safety floor. If total value falls more than
    # kill_switch_pct below its peak, flatten any position and force paper mode.
    peak = max(float(acc.get("peak_value", acc["initial"])), total)
    ks_enabled = acc.get("kill_switch_enabled", True)
    ks_pct = float(acc.get("kill_switch_pct", 20.0))
    kill_event = None
    if ks_enabled and peak > 0 and total <= peak * (1 - ks_pct / 100.0):
        was_live = acc.get("trading_mode") == "live" and acc.get("exchange")
        if pos is not None:
            cash = round(cash + pos["qty"] * price, 2)
            if was_live:
                try:
                    creds = await _get_creds(acc["exchange"])
                    if creds:
                        await run_in_threadpool(broker.place_order, acc["exchange"], creds, True, symbol, "SELL", pos["qty"])
                except Exception:  # noqa: BLE001
                    logger.exception("kill-switch live flatten failed")
            pos = None
        acc["trading_mode"] = "paper"
        acc["exchange"] = None
        acc["status"] = "kill_switch"
        equity = round(cash, 2)
        total = round(equity + vault, 2)
        kill_event = f"KILL SWITCH tripped: value fell past {ks_pct}% below peak ${peak}. Position flattened, reverted to paper."

    acc.update({"cash": cash, "vault": vault, "position": pos, "next_threshold": nt, "peak_value": peak,
                "last_consensus": consensus, "last_agents": moa["agents"],
                "last_eval_at": datetime.now(timezone.utc).isoformat()})
    if acc["status"] != "kill_switch" and total >= acc["target"]:
        acc["status"] = "target_reached"
    await _save_account(acc)

    log = {"id": str(uuid.uuid4()), "symbol": symbol, "action": action, "confidence": conf,
           "rationale": kill_event or consensus["rationale"], "price": price, "cash_after": cash,
           "vault_after": vault, "equity_after": equity, "traded": trade is not None,
           "trade": trade, "live_order": live_order, "created_at": datetime.now(timezone.utc).isoformat()}
    await db.bot_trades.insert_one({**log})
    if consensus["action"] != "HOLD" and not kill_event:
        await _notify_signal(symbol, interval, {
            "action": consensus["action"], "confidence": consensus["confidence"],
            "expected_change_pct": sig["expected_change_pct"], "target_price": sig["target_price"],
        })
    return {"decision": consensus, "agents": moa["agents"], "trade": trade, "live_order": live_order,
            "kill_event": kill_event, "cash": cash, "vault": vault, "equity": equity, "position": pos, "price": price}


async def _bot_evaluate_safe():
    try:
        acc = await _get_account()
        if acc["status"] == "running":
            await _bot_evaluate(acc)
    except Exception:  # noqa: BLE001
        logger.exception("bot evaluate failed")


async def bot_loop():
    await _bot_evaluate_safe()


@api_router.get("/bot")
async def bot_state():
    acc = await _get_account()
    try:
        price = await _last_price(acc["symbol"], acc["interval"])
    except Exception:  # noqa: BLE001
        price = None
    pos = acc["position"]
    equity = acc["cash"] + (pos["qty"] * price if (pos and price) else 0)
    return {"account": acc, "price": price, "equity": round(equity, 2),
            "total_value": round(equity + acc["vault"], 2)}


@api_router.post("/bot/start")
async def bot_start():
    acc = await _get_account()
    if acc["status"] in ("stopped", "target_reached"):
        acc["status"] = "running"
        await _save_account(acc)
    asyncio.create_task(_bot_evaluate_safe())
    return {"status": acc["status"]}


@api_router.post("/bot/stop")
async def bot_stop():
    acc = await _get_account()
    acc["status"] = "stopped"
    await _save_account(acc)
    return {"status": "stopped"}


@api_router.post("/bot/step")
async def bot_step():
    acc = await _get_account()
    try:
        return await _bot_evaluate(acc)
    except Exception as e:  # noqa: BLE001
        logger.exception("bot step failed")
        raise HTTPException(status_code=400, detail=str(e))


@api_router.post("/bot/reset")
async def bot_reset(body: BotReset):
    now = datetime.now(timezone.utc).isoformat()
    acc = {"id": BOT_ID, "initial": body.initial, "cash": body.initial, "vault": 0.0, "position": None,
           "next_threshold": 500.0, "target": 2500.0, "status": "stopped", "symbol": "BTC",
           "interval": "1h", "trading_mode": "paper", "exchange": None,
           "kill_switch_enabled": True, "kill_switch_pct": 20.0, "peak_value": body.initial,
           "last_consensus": None, "last_agents": None, "last_eval_at": None,
           "created_at": now, "updated_at": now}
    await db.bot_account.replace_one({"id": BOT_ID}, {**acc}, upsert=True)
    await db.bot_trades.delete_many({})
    return {"status": "reset", "account": acc}


@api_router.get("/bot/trades")
async def bot_trades_list(limit: int = 50):
    docs = await db.bot_trades.find({}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return {"trades": docs}


# ---------- Discord alerts ----------
async def _discord_settings():
    return await db.app_settings.find_one({"key": "discord"}, {"_id": 0})


async def _notify_signal(symbol, interval, signal):
    s = await _discord_settings()
    if not s or not s.get("enabled") or not s.get("events", {}).get("signals"):
        return
    if signal.get("action") == "HOLD":
        return
    if signal.get("confidence", 0) < s.get("min_confidence", 0):
        return
    try:
        url = conns.decrypt(s["webhook"])
        await run_in_threadpool(notify.send_webhook, url, None, [notify.signal_embed(symbol, interval, signal)])
    except Exception:  # noqa: BLE001
        logger.exception("discord signal push failed")


async def _notify_digest(digest):
    s = await _discord_settings()
    if not s or not s.get("enabled") or not s.get("events", {}).get("digest"):
        return
    try:
        url = conns.decrypt(s["webhook"])
        await run_in_threadpool(notify.send_webhook, url, None, [notify.digest_embed(digest)])
    except Exception:  # noqa: BLE001
        logger.exception("discord digest push failed")


@api_router.get("/discord")
async def get_discord():
    s = await _discord_settings()
    if not s:
        return {"configured": False, "enabled": False, "events": {"signals": True, "digest": True}, "min_confidence": 60}
    return {"configured": True, "enabled": s.get("enabled", False),
            "events": s.get("events", {}), "min_confidence": s.get("min_confidence", 60),
            "webhook_masked": s.get("webhook_masked", "••••")}


@api_router.post("/discord")
async def save_discord(body: DiscordIn):
    existing = await db.app_settings.find_one({"key": "discord"})
    doc = {"key": "discord", "enabled": bool(body.enabled),
           "events": body.events or {"signals": True, "digest": True},
           "min_confidence": int(body.min_confidence)}
    if body.webhook_url:
        if not body.webhook_url.startswith("https://"):
            raise HTTPException(status_code=400, detail="Webhook URL must start with https://")
        doc["webhook"] = conns.encrypt(body.webhook_url)
        tail = body.webhook_url.rstrip("/").split("/")[-1]
        doc["webhook_masked"] = "••••" + tail[-6:] if len(tail) > 6 else "••••"
    elif existing and existing.get("webhook"):
        doc["webhook"] = existing["webhook"]
        doc["webhook_masked"] = existing.get("webhook_masked", "••••")
    else:
        raise HTTPException(status_code=400, detail="A webhook URL is required")
    await db.app_settings.replace_one({"key": "discord"}, doc, upsert=True)
    return {"status": "saved", "enabled": doc["enabled"]}


@api_router.delete("/discord")
async def delete_discord():
    await db.app_settings.delete_one({"key": "discord"})
    return {"status": "removed"}


@api_router.post("/discord/test")
async def test_discord():
    s = await _discord_settings()
    if not s or not s.get("webhook"):
        raise HTTPException(status_code=400, detail="Save a webhook URL first")
    try:
        url = conns.decrypt(s["webhook"])
        ok = await run_in_threadpool(
            notify.send_webhook, url,
            "🔔 MOOLA test alert — Discord notifications are wired up.", None,
        )
    except Exception:  # noqa: BLE001
        raise HTTPException(status_code=400, detail="Failed to reach the webhook URL")
    if not ok:
        raise HTTPException(status_code=400, detail="Discord rejected the webhook (check the URL)")
    return {"status": "sent"}


async def _get_creds(exchange):
    doc = await db.connections.find_one({"exchange": exchange})
    if not doc:
        return None
    return {k: conns.decrypt(v) for k, v in doc["credentials"].items()}


@api_router.get("/exchanges")
async def list_exchanges():
    return {"exchanges": list(conns.EXCHANGES.values())}


@api_router.get("/connections")
async def list_connections():
    docs = await db.connections.find({}).to_list(50)
    out = []
    for d in docs:
        meta = conns.EXCHANGES.get(d["exchange"], {})
        masked = {k: conns.mask(conns.decrypt(v)) for k, v in d["credentials"].items()}
        out.append({"exchange": d["exchange"], "name": meta.get("name", d["exchange"]),
                    "masked": masked, "test_supported": meta.get("test_supported", False),
                    "created_at": d.get("created_at")})
    return {"connections": out}


@api_router.post("/connections")
async def save_connection(body: ConnectionIn):
    if body.exchange not in conns.EXCHANGES:
        raise HTTPException(status_code=400, detail="Unsupported exchange")
    required = [f["key"] for f in conns.EXCHANGES[body.exchange]["fields"]]
    if any(not body.credentials.get(k) for k in required):
        raise HTTPException(status_code=400, detail="Missing required credential fields")
    enc = {k: conns.encrypt(str(body.credentials[k])) for k in required}
    doc = {"exchange": body.exchange, "credentials": enc,
           "created_at": datetime.now(timezone.utc).isoformat()}
    await db.connections.replace_one({"exchange": body.exchange}, doc, upsert=True)
    return {"exchange": body.exchange, "status": "saved"}


@api_router.delete("/connections/{exchange}")
async def delete_connection(exchange: str):
    await db.connections.delete_one({"exchange": exchange})
    acc = await _get_account()
    if acc.get("exchange") == exchange:
        acc["trading_mode"] = "paper"
        acc["exchange"] = None
        await _save_account(acc)
    return {"exchange": exchange, "status": "removed"}


@api_router.post("/connections/{exchange}/test")
async def test_connection(exchange: str):
    creds = await _get_creds(exchange)
    if not creds:
        raise HTTPException(status_code=404, detail="No saved connection for this exchange")
    result = await run_in_threadpool(conns.test_connection, exchange, creds)
    return result


@api_router.post("/bot/mode")
async def bot_set_mode(body: BotMode):
    if body.mode not in ("paper", "live"):
        raise HTTPException(status_code=400, detail="mode must be 'paper' or 'live'")
    acc = await _get_account()
    if body.mode == "live":
        if not body.exchange:
            raise HTTPException(status_code=400, detail="exchange required for live mode")
        doc = await db.connections.find_one({"exchange": body.exchange})
        if not doc:
            raise HTTPException(status_code=400, detail="Connect this exchange before enabling live mode")
        acc["trading_mode"] = "live"
        acc["exchange"] = body.exchange
    else:
        acc["trading_mode"] = "paper"
        acc["exchange"] = None
    await _save_account(acc)
    return {"trading_mode": acc["trading_mode"], "exchange": acc["exchange"]}


@api_router.post("/bot/killswitch")
async def bot_killswitch(body: KillSwitch):
    acc = await _get_account()
    acc["kill_switch_enabled"] = bool(body.enabled)
    acc["kill_switch_pct"] = max(1.0, min(90.0, float(body.pct)))
    await _save_account(acc)
    return {"kill_switch_enabled": acc["kill_switch_enabled"], "kill_switch_pct": acc["kill_switch_pct"]}


@api_router.post("/backtest")
async def start_backtest(req: BacktestRequest):
    job_id = str(uuid.uuid4())
    BACKTEST_JOBS[job_id] = {
        "job_id": job_id,
        "status": "pending",
        "progress": 0,
        "total": req.eval_points,
        "symbol": req.symbol,
        "interval": req.interval,
        "result": None,
        "error": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    asyncio.create_task(_execute_backtest(job_id, req))
    return {"job_id": job_id, "status": "pending", "total": req.eval_points}


async def _execute_backtest(job_id: str, req: BacktestRequest):
    job = BACKTEST_JOBS[job_id]
    job["status"] = "running"

    def progress_cb(done, total):
        job["progress"] = done
        job["total"] = total

    try:
        result = await run_in_threadpool(
            signal_engine.run_backtest, req.symbol, req.interval, req.lookback,
            req.pred_len, req.T, req.top_p, req.sample_count, req.threshold_pct,
            req.eval_points, progress_cb, req.model,
        )
        job["result"] = result
        job["status"] = "done"
        try:
            await db.backtest_history.insert_one({
                "id": job_id,
                "symbol": req.symbol,
                "interval": req.interval,
                "lookback": req.lookback,
                "pred_len": req.pred_len,
                "T": req.T,
                "top_p": req.top_p,
                "sample_count": req.sample_count,
                "threshold_pct": req.threshold_pct,
                "eval_points": req.eval_points,
                "model": req.model,
                "strategy_return_pct": result["strategy_return_pct"],
                "buy_hold_return_pct": result["buy_hold_return_pct"],
                "directional_accuracy_pct": result["directional_accuracy_pct"],
                "num_trades": result["num_trades"],
                "created_at": datetime.now(timezone.utc).isoformat(),
            })
        except Exception:  # noqa: BLE001
            logger.exception("failed to persist backtest history")
    except Exception as e:  # noqa: BLE001
        logger.exception("backtest job failed")
        job["error"] = str(e)
        job["status"] = "error"


@api_router.get("/backtest/history")
async def backtest_history(symbol: Optional[str] = None, limit: int = 25):
    query = {"symbol": symbol} if symbol else {}
    docs = await db.backtest_history.find(query, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return {"history": docs}


@api_router.get("/backtest/{job_id}")
async def get_backtest(job_id: str):
    job = BACKTEST_JOBS.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Backtest job not found")
    return job


@api_router.get("/forecasts")
async def recent_forecasts(limit: int = 20):
    docs = await db.forecasts.find({}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return {"forecasts": docs}


@api_router.get("/watchlist")
async def get_watchlist():
    docs = await db.watchlist.find({}, {"_id": 0}).to_list(100)
    return {"watchlist": docs}


@api_router.post("/watchlist")
async def add_watch(item: WatchItem):
    asset = market_data.resolve_asset(item.symbol)
    symbol = asset["symbol"]
    existing = await db.watchlist.find_one({"symbol": symbol})
    if existing:
        return {"symbol": symbol, "status": "exists"}
    doc = {"id": str(uuid.uuid4()), "symbol": symbol, "name": item.name or asset["name"],
           "type": asset["type"], "added_at": datetime.now(timezone.utc).isoformat()}
    await db.watchlist.insert_one({**doc})
    return {**doc, "status": "added"}


@api_router.delete("/watchlist/{symbol}")
async def remove_watch(symbol: str):
    await db.watchlist.delete_one({"symbol": symbol})
    return {"symbol": symbol, "status": "removed"}


app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def on_startup():
    hour = int(os.environ.get("DIGEST_HOUR_UTC", "13"))
    scheduler.add_job(generate_digest, "cron", hour=hour, minute=0, id="daily_digest", replace_existing=True)
    scheduler.add_job(bot_loop, "interval", minutes=60, id="bot_loop", replace_existing=True)
    scheduler.start()
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    existing = await db.digests.find_one({"date": today})
    if not existing:
        asyncio.create_task(generate_digest())


@app.on_event("shutdown")
async def shutdown_db_client():
    if scheduler.running:
        scheduler.shutdown(wait=False)
    client.close()
