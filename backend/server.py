import os
import uuid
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
