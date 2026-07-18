"""Derive trading signals from Kronos forecasts and run a walk-forward backtest."""
import numpy as np
import pandas as pd

import kronos_service
import market_data


def build_signal(last_close, forecast, threshold_pct=1.0):
    """Turn a Kronos forecast into a BUY / SELL / HOLD signal.

    - direction from median forecast horizon close vs current close
    - confidence from agreement across all sampled paths
    """
    close_median = np.array(forecast["median"]["close"])
    close_paths = np.array(forecast["close_paths"])  # (n, pred_len)

    target = float(close_median[-1])
    pct_change = (target - last_close) / last_close * 100.0

    # coarse trend = linear fit over the median path
    xs = np.arange(len(close_median))
    slope = float(np.polyfit(xs, close_median, 1)[0])
    coarse_trend = (np.polyval(np.polyfit(xs, close_median, 1), xs)).tolist()

    # path agreement on direction of the final step
    final_returns = (close_paths[:, -1] - last_close) / last_close * 100.0
    up_frac = float(np.mean(final_returns > 0))
    down_frac = float(np.mean(final_returns < 0))

    if pct_change >= threshold_pct:
        action = "BUY"
        agreement = up_frac
    elif pct_change <= -threshold_pct:
        action = "SELL"
        agreement = down_frac
    else:
        action = "HOLD"
        agreement = max(up_frac, down_frac)

    confidence = round(agreement * 100.0, 1)
    band_low = float(np.min(forecast["close_p10"]))
    band_high = float(np.max(forecast["close_p90"]))

    return {
        "action": action,
        "confidence": confidence,
        "expected_change_pct": round(pct_change, 2),
        "current_price": round(last_close, 4),
        "target_price": round(target, 4),
        "horizon_low": round(band_low, 4),
        "horizon_high": round(band_high, 4),
        "trend_slope": slope,
        "coarse_trend": coarse_trend,
        "path_up_pct": round(up_frac * 100, 1),
        "path_down_pct": round(down_frac * 100, 1),
    }


def run_backtest(symbol, interval, lookback, pred_len, T, top_p, sample_count,
                 threshold_pct=1.0, eval_points=6, progress_cb=None, model="mini"):
    """Lightweight walk-forward backtest.

    At several historical points we take `lookback` candles, forecast `pred_len`
    ahead with Kronos, derive a signal, then measure the realised return over the
    next `pred_len` candles. Strategy: go long only on BUY, flat otherwise.
    Compared against buy & hold. NOTE: capped eval points for CPU inference.
    """
    total_needed = lookback + pred_len * (eval_points + 1)
    candles = market_data.get_candles(symbol, limit=min(total_needed + 20, 1000), interval=interval)
    df = market_data.candles_to_df(candles)
    n = len(df)
    if n < lookback + pred_len + eval_points:
        raise ValueError("Not enough historical data for backtest")

    # evenly spaced evaluation anchors
    first = lookback
    last = n - pred_len - 1
    anchors = np.linspace(first, last, eval_points).astype(int).tolist()

    trades = []
    strat_return = 1.0
    hold_return = 1.0
    wins = 0

    if progress_cb:
        progress_cb(0, len(anchors))

    for step, a in enumerate(anchors):
        window = df.iloc[a - lookback:a]
        x_df = window[["open", "high", "low", "close", "volume"]].reset_index(drop=True)
        x_ts = pd.Series(window["timestamps"].values)
        last_ts = window["timestamps"].iloc[-1]
        y_ts = market_data.future_timestamps(last_ts, pred_len, interval)

        fc = kronos_service.forecast(x_df, x_ts, y_ts, pred_len, T=T, top_p=top_p, sample_count=sample_count, model=model)
        entry_price = float(df["close"].iloc[a - 1])
        sig = build_signal(entry_price, fc, threshold_pct)

        realised_price = float(df["close"].iloc[a - 1 + pred_len])
        realised_ret = (realised_price - entry_price) / entry_price

        hold_return *= (1 + realised_ret)
        if sig["action"] == "BUY":
            strat_return *= (1 + realised_ret)
            if realised_ret > 0:
                wins += 1
        elif sig["action"] == "SELL":
            strat_return *= (1 - realised_ret)  # treat as short
            if realised_ret < 0:
                wins += 1
        # HOLD -> no position

        trades.append({
            "timestamp": last_ts.isoformat(),
            "action": sig["action"],
            "predicted_change_pct": sig["expected_change_pct"],
            "realised_change_pct": round(realised_ret * 100, 2),
            "entry_price": round(entry_price, 4),
            "exit_price": round(realised_price, 4),
            "correct": bool(
                (sig["action"] == "BUY" and realised_ret > 0)
                or (sig["action"] == "SELL" and realised_ret < 0)
                or (sig["action"] == "HOLD")
            ),
        })

        if progress_cb:
            progress_cb(step + 1, len(anchors))

    active = [t for t in trades if t["action"] != "HOLD"]
    accuracy = round(100.0 * wins / len(active), 1) if active else 0.0

    return {
        "symbol": symbol,
        "interval": interval,
        "eval_points": eval_points,
        "strategy_return_pct": round((strat_return - 1) * 100, 2),
        "buy_hold_return_pct": round((hold_return - 1) * 100, 2),
        "directional_accuracy_pct": accuracy,
        "num_trades": len(active),
        "trades": trades,
    }
