import { useEffect, useState } from "react";
import { TrendingUp, TrendingDown, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { getMovers } from "@/lib/api";

const fmtPrice = (n) =>
  n == null ? "—" : n >= 1000 ? n.toLocaleString(undefined, { maximumFractionDigits: 0 }) : n.toFixed(n >= 1 ? 2 : 4);

const Pill = ({ m, onSelect }) => {
  const up = m.change_pct >= 0;
  return (
    <button
      data-testid={`mover-${m.symbol}`}
      onClick={() => onSelect(m.symbol, m)}
      className="inline-flex items-center gap-2 px-4 py-1.5 border-r border-gray-800/60 hover:bg-white/5 transition-colors duration-200 shrink-0"
    >
      <span className="font-mono text-xs font-semibold text-gray-200">{m.symbol}</span>
      <span className="font-mono text-xs text-gray-500">{fmtPrice(m.price)}</span>
      <span className={`inline-flex items-center gap-0.5 font-mono text-xs font-semibold ${up ? "text-emerald-400" : "text-red-400"}`}>
        {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
        {up ? "+" : ""}{m.change_pct}%
      </span>
    </button>
  );
};

export const MoversStrip = ({ onSelect }) => {
  const [movers, setMovers] = useState([]);

  useEffect(() => {
    let alive = true;
    const load = () => getMovers().then((d) => { if (alive) setMovers(d.movers || []); }).catch(() => {});
    load();
    const id = setInterval(load, 300000); // refresh every 5 min
    return () => { alive = false; clearInterval(id); };
  }, []);

  if (!movers.length) return null;

  const sorted = [...movers].sort((a, b) => b.change_pct - a.change_pct);
  const topGainer = sorted[0];
  const topLoser = sorted[sorted.length - 1];
  // Duplicate the list so the marquee can loop seamlessly (-50% translate)
  const loop = [...sorted, ...sorted];

  return (
    <div data-testid="movers-strip" className="bg-[#0F172A] text-white border-b border-gray-200 flex items-stretch overflow-hidden">
      <div className="hidden md:flex items-center gap-4 px-4 shrink-0 border-r border-gray-800/60 bg-black/20">
        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-400">
          <TrendingUp className="h-3.5 w-3.5" /> {topGainer.symbol} +{topGainer.change_pct}%
        </span>
        <span className="inline-flex items-center gap-1 text-[11px] font-mono text-red-400">
          <TrendingDown className="h-3.5 w-3.5" /> {topLoser.symbol} {topLoser.change_pct}%
        </span>
      </div>
      <div className="moola-marquee-wrap relative flex-1 overflow-hidden">
        <div className="moola-marquee-track py-0.5">
          {loop.map((m, i) => (
            <Pill key={`${m.symbol}-${i}`} m={m} onSelect={onSelect} />
          ))}
        </div>
      </div>
    </div>
  );
};
