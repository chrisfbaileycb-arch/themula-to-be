import { useMemo } from "react";
import {
  ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { Loader2, LineChart as LineIcon } from "lucide-react";

const fmtPrice = (v) =>
  v == null ? "" : v >= 1000 ? v.toLocaleString(undefined, { maximumFractionDigits: 0 }) : v.toFixed(v >= 1 ? 2 : 5);

const fmtTime = (iso, interval) => {
  const d = new Date(iso);
  if (interval === "1d") return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit" });
};

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="bg-white border border-gray-300 shadow-sm px-3 py-2 text-xs">
      <div className="font-mono text-gray-500 mb-1">{p.time}</div>
      {p.actual != null && (
        <div className="font-mono text-[#0F172A]">actual {fmtPrice(p.actual)}</div>
      )}
      {p.median != null && (
        <div className="font-mono text-[#2563EB]">forecast {fmtPrice(p.median)}</div>
      )}
      {p.band && (
        <div className="font-mono text-gray-400">
          band {fmtPrice(p.band[0])}–{fmtPrice(p.band[1])}
        </div>
      )}
    </div>
  );
};

export const ForecastChart = ({ history, forecast, signal, interval, loading, symbol }) => {
  const data = useMemo(() => {
    if (!history?.length) return [];
    const rows = history.map((h) => ({
      time: fmtTime(h.timestamp, interval),
      actual: h.close,
    }));
    if (forecast && signal) {
      const last = history[history.length - 1];
      // bridge point so forecast lines start from the last actual close
      rows[rows.length - 1] = {
        ...rows[rows.length - 1],
        median: last.close,
        trend: last.close,
        band: [last.close, last.close],
      };
      forecast.timestamps.forEach((t, i) => {
        rows.push({
          time: fmtTime(t, interval),
          median: forecast.median.close[i],
          trend: signal.coarse_trend[i],
          band: [forecast.close_p10[i], forecast.close_p90[i]],
        });
      });
    }
    return rows;
  }, [history, forecast, signal, interval]);

  const forecastStart = history?.length ? data[history.length - 1]?.time : null;

  return (
    <div data-testid="forecast-chart" className="relative h-[420px] w-full">
      {loading && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/70 backdrop-blur-[1px]">
          <Loader2 className="h-6 w-6 animate-spin text-[#0F172A]" />
          <span className="mt-2 text-xs font-mono text-gray-500">Running Kronos inference…</span>
        </div>
      )}
      {!history?.length ? (
        <div className="h-full flex flex-col items-center justify-center text-gray-300">
          <LineIcon className="h-8 w-8 mb-2" />
          <span className="text-sm">Select an asset to load candles</span>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 12, right: 16, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="#f3f4f6" vertical={false} />
            <XAxis
              dataKey="time"
              tick={{ fontSize: 10, fontFamily: "JetBrains Mono", fill: "#9CA3AF" }}
              minTickGap={48}
              tickLine={false}
              axisLine={{ stroke: "#e5e7eb" }}
            />
            <YAxis
              orientation="right"
              domain={["auto", "auto"]}
              tick={{ fontSize: 10, fontFamily: "JetBrains Mono", fill: "#9CA3AF" }}
              tickFormatter={fmtPrice}
              tickLine={false}
              axisLine={false}
              width={54}
            />
            <Tooltip content={<CustomTooltip />} />
            <Area
              dataKey="band"
              stroke="none"
              fill="#2563EB"
              fillOpacity={0.08}
              isAnimationActive={false}
              connectNulls
            />
            {forecastStart && (
              <ReferenceLine x={forecastStart} stroke="#cbd5e1" strokeDasharray="3 3" />
            )}
            <Line
              dataKey="actual"
              stroke="#0F172A"
              strokeWidth={1.6}
              dot={false}
              isAnimationActive={false}
              connectNulls
            />
            <Line
              dataKey="trend"
              stroke="#0F172A"
              strokeOpacity={0.45}
              strokeWidth={2}
              strokeDasharray="7 5"
              dot={false}
              isAnimationActive={false}
              connectNulls
            />
            <Line
              dataKey="median"
              stroke="#2563EB"
              strokeWidth={1.8}
              strokeDasharray="4 3"
              dot={false}
              isAnimationActive={false}
              connectNulls
            />
          </ComposedChart>
        </ResponsiveContainer>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-gray-500">
        <span className="flex items-center gap-1.5"><span className="inline-block w-4 h-[2px] bg-[#0F172A]" /> Actual close</span>
        <span className="flex items-center gap-1.5"><span className="inline-block w-4 h-[2px] bg-[#2563EB] [border-top:1.8px_dashed_#2563EB]" style={{ background: "repeating-linear-gradient(90deg,#2563EB 0 4px,transparent 4px 7px)" }} /> Kronos fine detail</span>
        <span className="flex items-center gap-1.5"><span className="inline-block w-4 h-[2px]" style={{ background: "repeating-linear-gradient(90deg,rgba(15,23,42,.45) 0 7px,transparent 7px 12px)" }} /> Coarse trend</span>
        <span className="flex items-center gap-1.5"><span className="inline-block w-4 h-3 bg-[#2563EB] opacity-10" /> Confidence band (p10–p90)</span>
      </div>
    </div>
  );
};
