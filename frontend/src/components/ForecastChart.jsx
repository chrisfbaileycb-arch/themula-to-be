import { useMemo } from "react";
import {
  ComposedChart, Bar, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Brush,
} from "recharts";
import { Loader2, LineChart as LineIcon } from "lucide-react";

const fmtPrice = (v) =>
  v == null ? "" : v >= 1000 ? v.toLocaleString(undefined, { maximumFractionDigits: 0 }) : v.toFixed(v >= 1 ? 2 : 5);

const fmtTime = (iso, interval) => {
  const d = new Date(iso);
  if (interval === "1d") return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit" });
};

// Custom candlestick shape. Recharts maps the [low, high] range to (y, height),
// so we derive open/close pixel positions from that linear mapping.
const Candle = (props) => {
  const { x, width, y, height, payload, series } = props;
  const isFc = series === "fc";
  const o = isFc ? payload.oFc : payload.oHist;
  const c = isFc ? payload.cFc : payload.cHist;
  const hi = isFc ? payload.hFc : payload.hHist;
  const lo = isFc ? payload.lFc : payload.lHist;
  if (o == null || c == null || hi == null || lo == null || height == null || y == null) return null;

  const range = hi - lo;
  const ratio = range > 0 ? height / range : 0;
  const openY = y + (hi - o) * ratio;
  const closeY = y + (hi - c) * ratio;
  const up = c >= o;
  const cx = x + width / 2;
  const bw = Math.max(width * 0.62, 1);
  const bodyTop = Math.min(openY, closeY);
  const bodyH = Math.max(Math.abs(closeY - openY), 1);

  const stroke = isFc ? "#2563EB" : up ? "#059669" : "#DC2626";
  const fill = isFc ? "rgba(37,99,235,0.22)" : up ? "#059669" : "#DC2626";

  return (
    <g>
      <line x1={cx} x2={cx} y1={y} y2={y + height} stroke={stroke} strokeWidth={1} opacity={isFc ? 0.75 : 0.9} />
      <rect x={cx - bw / 2} y={bodyTop} width={bw} height={bodyH} fill={fill} stroke={stroke} strokeWidth={0.75} />
    </g>
  );
};

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  const hist = p.oHist != null;
  const fc = p.oFc != null;
  return (
    <div className="bg-white border border-gray-300 shadow-sm px-3 py-2 text-xs">
      <div className="font-mono text-gray-500 mb-1">{p.time}</div>
      {hist && (
        <div className="grid grid-cols-2 gap-x-3 font-mono text-[#0F172A]">
          <span className="text-gray-400">O {fmtPrice(p.oHist)}</span>
          <span className="text-gray-400">H {fmtPrice(p.hHist)}</span>
          <span className="text-gray-400">L {fmtPrice(p.lHist)}</span>
          <span className="text-gray-400">C {fmtPrice(p.cHist)}</span>
        </div>
      )}
      {fc && (
        <div className="mt-1 font-mono text-[#2563EB]">
          <div>forecast C {fmtPrice(p.cFc)}</div>
          {p.band && <div className="text-gray-400">band {fmtPrice(p.band[0])}–{fmtPrice(p.band[1])}</div>}
        </div>
      )}
    </div>
  );
};

export const ForecastChart = ({ history, forecast, signal, interval, loading, symbol }) => {
  const { data, domain, forecastStart } = useMemo(() => {
    if (!history?.length) return { data: [], domain: ["auto", "auto"], forecastStart: null };
    const rows = history.map((h) => ({
      time: fmtTime(h.timestamp, interval),
      hlHist: [h.low, h.high],
      oHist: h.open, hHist: h.high, lHist: h.low, cHist: h.close,
    }));

    const lows = history.map((h) => h.low);
    const highs = history.map((h) => h.high);
    let fStart = null;

    if (forecast && signal) {
      fStart = rows[rows.length - 1]?.time;
      const m = forecast.median;
      forecast.timestamps.forEach((t, i) => {
        rows.push({
          time: fmtTime(t, interval),
          hlFc: [m.low[i], m.high[i]],
          oFc: m.open[i], hFc: m.high[i], lFc: m.low[i], cFc: m.close[i],
          trend: signal.coarse_trend[i],
          band: [forecast.close_p10[i], forecast.close_p90[i]],
        });
        lows.push(m.low[i], forecast.close_p10[i]);
        highs.push(m.high[i], forecast.close_p90[i]);
      });
    }

    const min = Math.min(...lows);
    const max = Math.max(...highs);
    const pad = (max - min) * 0.05 || max * 0.01;
    return { data: rows, domain: [min - pad, max + pad], forecastStart: fStart };
  }, [history, forecast, signal, interval]);

  // default brush window: focus the most recent ~90 bars + the forecast region
  const startIndex = Math.max(0, data.length - 90);
  const endIndex = data.length > 0 ? data.length - 1 : 0;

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
          <ComposedChart key={`${symbol}-${data.length}`} data={data} margin={{ top: 12, right: 16, bottom: 4, left: 4 }} barCategoryGap={1}>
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
              domain={domain}
              tick={{ fontSize: 10, fontFamily: "JetBrains Mono", fill: "#9CA3AF" }}
              tickFormatter={fmtPrice}
              tickLine={false}
              axisLine={false}
              width={54}
            />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(0,0,0,0.03)" }} />
            <Area
              dataKey="band"
              stroke="none"
              fill="#2563EB"
              fillOpacity={0.08}
              isAnimationActive={false}
              connectNulls
            />
            {forecastStart && <ReferenceLine x={forecastStart} stroke="#cbd5e1" strokeDasharray="3 3" />}
            <Bar dataKey="hlHist" shape={<Candle series="hist" />} isAnimationActive={false} />
            <Bar dataKey="hlFc" shape={<Candle series="fc" />} isAnimationActive={false} />
            <Line
              dataKey="trend"
              stroke="#0F172A"
              strokeOpacity={0.5}
              strokeWidth={2}
              strokeDasharray="7 5"
              dot={false}
              isAnimationActive={false}
              connectNulls
            />
            <Brush
              dataKey="time"
              height={22}
              stroke="#94a3b8"
              fill="#fafafa"
              travellerWidth={8}
              startIndex={startIndex}
              endIndex={endIndex}
              tickFormatter={() => ""}
            />
          </ComposedChart>
        </ResponsiveContainer>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-gray-500">
        <span className="flex items-center gap-1.5"><span className="inline-block w-2.5 h-3 bg-[#059669]" /> Up candle</span>
        <span className="flex items-center gap-1.5"><span className="inline-block w-2.5 h-3 bg-[#DC2626]" /> Down candle</span>
        <span className="flex items-center gap-1.5"><span className="inline-block w-2.5 h-3 border border-[#2563EB]" style={{ background: "rgba(37,99,235,0.22)" }} /> Kronos forecast candle</span>
        <span className="flex items-center gap-1.5"><span className="inline-block w-4 h-[2px]" style={{ background: "repeating-linear-gradient(90deg,rgba(15,23,42,.5) 0 7px,transparent 7px 12px)" }} /> Coarse trend</span>
        <span className="flex items-center gap-1.5"><span className="inline-block w-4 h-3 bg-[#2563EB] opacity-10" /> Confidence band (p10–p90)</span>
      </div>
    </div>
  );
};
