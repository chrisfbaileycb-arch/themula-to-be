import React, { useMemo } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Brush,
} from "recharts";
import { formatPrice, formatShortTime } from "@/lib/format";

function CandlestickShape(props) {
  const { x, y, width, height, payload } = props;
  if (!payload || payload.open == null || payload.high == null || payload.low == null || payload.close == null) {
    return null;
  }

  const { open, high, low, close, isForecast } = payload;
  const range = high - low;
  if (range <= 0 || height <= 0) {
    return (
      <line
        x1={x + width / 2}
        x2={x + width / 2}
        y1={y}
        y2={y + Math.max(height, 1)}
        stroke={isForecast ? "#2563EB" : "#4B5563"}
        strokeWidth={1}
      />
    );
  }

  const yForPrice = (val) => y + ((high - val) / range) * height;
  const openY = yForPrice(open);
  const closeY = yForPrice(close);
  const bodyTop = Math.min(openY, closeY);
  const bodyHeight = Math.max(Math.abs(closeY - openY), 1.5);
  const candleWidth = Math.max(Math.min(width * 0.72, 10), 2);
  const candleX = x + (width - candleWidth) / 2;
  const wickX = x + width / 2;

  const isUp = close >= open;
  if (isForecast) {
    return (
      <g>
        <line
          x1={wickX}
          x2={wickX}
          y1={y}
          y2={y + height}
          stroke="#2563EB"
          strokeWidth={1}
          strokeOpacity={0.8}
        />
        <rect
          x={candleX}
          y={bodyTop}
          width={candleWidth}
          height={bodyHeight}
          fill={isUp ? "#FFFFFF" : "#DBEAFE"}
          stroke="#2563EB"
          strokeWidth={1.2}
        />
      </g>
    );
  }

  const strokeColor = isUp ? "#059669" : "#DC2626";
  const fillColor = isUp ? "#059669" : "#DC2626";

  return (
    <g>
      <line x1={wickX} x2={wickX} y1={y} y2={y + height} stroke={strokeColor} strokeWidth={1} />
      <rect
        x={candleX}
        y={bodyTop}
        width={candleWidth}
        height={bodyHeight}
        fill={fillColor}
        stroke={strokeColor}
        strokeWidth={0.75}
      />
    </g>
  );
}

function CustomTooltip({ active, payload, interval }) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;

  return (
    <div className="bg-white border border-gray-300 shadow-sm px-3 py-2.5 text-xs font-mono tabular-nums min-w-[190px]">
      <div className="flex items-center justify-between gap-4 border-b border-gray-100 pb-1.5 mb-1.5">
        <span className="text-gray-900 font-semibold">{formatShortTime(d.timestamp, interval)}</span>
        <span className={d.isForecast ? "text-blue-600 font-semibold" : "text-gray-500"}>
          {d.isForecast ? "KRONOS" : "ACTUAL"}
        </span>
      </div>

      {d.open != null && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[11px]">
          <span className="text-gray-500">Open</span>
          <span className="text-right text-gray-900">${formatPrice(d.open)}</span>
          <span className="text-gray-500">High</span>
          <span className="text-right text-gray-900">${formatPrice(d.high)}</span>
          <span className="text-gray-500">Low</span>
          <span className="text-right text-gray-900">${formatPrice(d.low)}</span>
          <span className="text-gray-500">Close</span>
          <span className="text-right font-semibold text-gray-900">${formatPrice(d.close)}</span>
        </div>
      )}

      {d.isForecast && d.bandRange && (
        <div className="mt-1.5 pt-1.5 border-t border-gray-100 grid grid-cols-2 gap-x-4 gap-y-0.5 text-[11px]">
          <span className="text-blue-600">P90 High</span>
          <span className="text-right text-blue-700">${formatPrice(d.bandRange[1])}</span>
          <span className="text-blue-600">Median</span>
          <span className="text-right text-blue-700 font-semibold">${formatPrice(d.forecastMedian)}</span>
          <span className="text-blue-600">P10 Low</span>
          <span className="text-right text-blue-700">${formatPrice(d.bandRange[0])}</span>
        </div>
      )}
    </div>
  );
}

export default function ForecastChart({
  candles = [],
  forecastData = null,
  interval = "1h",
  chartMode = "candles",
  loading = false,
}) {
  const { data, forecastStartLabel, domain, defaultBrushStart } = useMemo(() => {
    const history = forecastData?.history?.length ? forecastData.history : candles;
    if (!history.length) {
      return { data: [], forecastStartLabel: null, domain: ["auto", "auto"], defaultBrushStart: 0 };
    }

    const rows = history.map((c) => ({
      timestamp: c.timestamp,
      label: formatShortTime(c.timestamp, interval),
      isForecast: false,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      historyClose: c.close,
      candleRange: [c.low, c.high],
      forecastMedian: null,
      coarseTrend: null,
      bandRange: null,
    }));

    let splitLabel = null;

    if (forecastData?.forecast?.timestamps?.length) {
      const fc = forecastData.forecast;
      const coarse = forecastData.signal?.coarse_trend || [];
      const lastHist = rows[rows.length - 1];
      splitLabel = lastHist.label;

      // Anchor line continuity on the final historical candle
      lastHist.forecastMedian = lastHist.close;
      lastHist.coarseTrend = lastHist.close;
      lastHist.bandRange = [lastHist.close, lastHist.close];

      for (let i = 0; i < fc.timestamps.length; i++) {
        const o = fc.median.open[i];
        const h = fc.median.high[i];
        const l = fc.median.low[i];
        const c = fc.median.close[i];
        const p10 = fc.close_p10[i];
        const p90 = fc.close_p90[i];
        rows.push({
          timestamp: fc.timestamps[i],
          label: formatShortTime(fc.timestamps[i], interval),
          isForecast: true,
          open: o,
          high: h,
          low: l,
          close: c,
          historyClose: null,
          candleRange: [l, h],
          forecastMedian: c,
          coarseTrend: coarse[i] ?? c,
          bandRange: [Math.min(p10, p90), Math.max(p10, p90)],
        });
      }
    }

    let minVal = Infinity;
    let maxVal = -Infinity;
    for (const r of rows) {
      const candidates = [r.low, r.high, r.bandRange?.[0], r.bandRange?.[1]].filter(
        (v) => v != null && Number.isFinite(v),
      );
      for (const v of candidates) {
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
    }
    const pad = Number.isFinite(maxVal - minVal) ? (maxVal - minVal) * 0.06 : 1;
    const fcLen = forecastData?.forecast?.timestamps?.length || 0;
    const brushStart = Math.max(0, rows.length - (90 + fcLen));

    return {
      data: rows,
      forecastStartLabel: splitLabel,
      domain: [
        Number.isFinite(minVal) ? Math.max(0, minVal - pad) : "auto",
        Number.isFinite(maxVal) ? maxVal + pad : "auto",
      ],
      defaultBrushStart: brushStart,
    };
  }, [candles, forecastData, interval]);

  const chartKey = `${forecastData?.id || "raw"}-${candles.length}-${interval}-${chartMode}`;

  if (loading && !data.length) {
    return (
      <div className="h-[440px] flex items-center justify-center bg-white text-xs font-mono text-gray-500">
        Loading historical market candles…
      </div>
    );
  }

  if (!data.length) {
    return (
      <div className="h-[440px] flex items-center justify-center bg-white text-xs text-gray-500">
        Select an instrument to view live OHLC data and Kronos multi-path projections.
      </div>
    );
  }

  return (
    <div className="bg-white p-4" data-testid="forecast-chart">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-[11px] font-mono text-gray-500">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-emerald-600 inline-block" />
            <span>History OHLC</span>
          </span>
          {forecastData && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 bg-blue-600 inline-block" />
                <span>Kronos Median</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-0.5 border-t-2 border-dashed border-slate-900 inline-block" />
                <span>Coarse Trend</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2.5 bg-blue-600/15 border border-blue-600/40 inline-block" />
                <span>P10–P90 Band</span>
              </span>
            </>
          )}
        </div>
        <span>Drag brush below to zoom window</span>
      </div>

      <div className="h-[410px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            key={chartKey}
            data={data}
            margin={{ top: 8, right: 16, left: 4, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="2 3" stroke="#E5E7EB" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10, fill: "#6B7280", fontFamily: '"JetBrains Mono", monospace' }}
              tickLine={false}
              axisLine={{ stroke: "#E5E7EB" }}
              minTickGap={36}
            />
            <YAxis
              domain={domain}
              orientation="right"
              tick={{ fontSize: 10, fill: "#4B5563", fontFamily: '"JetBrains Mono", monospace' }}
              tickFormatter={(v) => `$${formatPrice(v)}`}
              tickLine={false}
              axisLine={false}
              width={72}
            />
            <Tooltip content={<CustomTooltip interval={interval} />} />

            {forecastStartLabel && (
              <ReferenceLine
                x={forecastStartLabel}
                stroke="#0F172A"
                strokeDasharray="3 3"
                strokeOpacity={0.5}
              />
            )}

            {/* P10-P90 Confidence Band */}
            <Area
              type="monotone"
              dataKey="bandRange"
              fill="rgba(37, 99, 235, 0.10)"
              stroke="rgba(37, 99, 235, 0.35)"
              strokeWidth={1}
              isAnimationActive={false}
            />

            {/* Candlesticks or Close Line */}
            {chartMode === "candles" ? (
              <Bar
                dataKey="candleRange"
                shape={<CandlestickShape />}
                isAnimationActive={false}
              />
            ) : (
              <Line
                type="monotone"
                dataKey="historyClose"
                stroke="#0F172A"
                strokeWidth={1.75}
                dot={false}
                isAnimationActive={false}
              />
            )}

            {/* Kronos Fine-detail Median */}
            <Line
              type="monotone"
              dataKey="forecastMedian"
              stroke="#2563EB"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />

            {/* Kronos Coarse Linear Trend */}
            <Line
              type="linear"
              dataKey="coarseTrend"
              stroke="#0F172A"
              strokeWidth={1.75}
              strokeDasharray="5 4"
              dot={false}
              isAnimationActive={false}
            />

            <Brush
              dataKey="label"
              height={24}
              stroke="#94A3B8"
              fill="#F8FAFC"
              startIndex={defaultBrushStart}
              endIndex={data.length - 1}
              travellerWidth={8}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
