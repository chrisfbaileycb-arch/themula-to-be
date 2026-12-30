import React from "react";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { formatPrice, formatPct } from "@/lib/format";

export default function MoversStrip({ movers = [], selectedSymbol, onSelect }) {
  if (!movers.length) {
    return (
      <div className="bg-slate-950 text-slate-400 border-b border-slate-800 px-4 py-2 text-xs font-mono">
        Loading 24h market movers…
      </div>
    );
  }

  const topGainer = [...movers].sort((a, b) => b.change_24h - a.change_24h)[0];
  const topLoser = [...movers].sort((a, b) => a.change_24h - b.change_24h)[0];
  const loopItems = [...movers, ...movers];

  return (
    <div
      className="bg-slate-950 text-slate-100 border-b border-slate-800 flex items-center overflow-hidden select-none"
      data-testid="movers-strip"
    >
      <div className="hidden md:flex items-center gap-4 px-4 py-2 bg-slate-900 border-r border-slate-800 shrink-0 text-xs font-mono tabular-nums">
        <span className="text-slate-400 uppercase tracking-wider text-[11px]">24h Movers</span>
        {topGainer && (
          <button
            type="button"
            onClick={() => onSelect(topGainer.symbol)}
            className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
            data-testid={`mover-top-gainer-${topGainer.symbol}`}
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>{topGainer.symbol}</span>
            <span>{formatPct(topGainer.change_24h)}</span>
          </button>
        )}
        {topLoser && (
          <button
            type="button"
            onClick={() => onSelect(topLoser.symbol)}
            className="inline-flex items-center gap-1 text-red-400 hover:text-red-300 transition-colors whitespace-nowrap"
            data-testid={`mover-top-loser-${topLoser.symbol}`}
          >
            <ArrowDownRight className="w-3.5 h-3.5" />
            <span>{topLoser.symbol}</span>
            <span>{formatPct(topLoser.change_24h)}</span>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-hidden">
        <div className="animate-ticker py-2">
          {loopItems.map((m, idx) => {
            const up = m.change_24h >= 0;
            const active = m.symbol === selectedSymbol;
            return (
              <button
                key={`${m.symbol}-${idx}`}
                type="button"
                onClick={() => onSelect(m.symbol)}
                className={`inline-flex items-center gap-2 px-4 text-xs font-mono tabular-nums border-r border-slate-800/80 transition-colors whitespace-nowrap ${
                  active ? "text-white bg-slate-800/70" : "text-slate-300 hover:text-white hover:bg-slate-900"
                }`}
                data-testid={`mover-item-${m.symbol}`}
              >
                <span className="font-semibold text-white">{m.symbol}</span>
                <span className="text-slate-400">${formatPrice(m.price)}</span>
                <span className={up ? "text-emerald-400" : "text-red-400"}>
                  {formatPct(m.change_24h)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
