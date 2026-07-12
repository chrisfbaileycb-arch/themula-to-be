import { X, Plus } from "lucide-react";

const fmt = (n) => (n >= 1000 ? n.toLocaleString(undefined, { maximumFractionDigits: 0 }) : n?.toFixed(2));

export const Watchlist = ({ items, quotes, selected, onSelect, onRemove, onAdd, canAdd }) => (
  <div data-testid="watchlist" className="mt-2">
    <div className="flex items-center justify-between mb-2">
      <span className="text-xs font-semibold uppercase tracking-[0.15em] text-gray-500">Watchlist</span>
      {canAdd && (
        <button
          data-testid="add-watch-btn"
          onClick={onAdd}
          className="flex items-center gap-1 text-xs text-[#2563EB] hover:text-[#0F172A] transition-colors duration-200"
        >
          <Plus className="h-3 w-3" /> Add current
        </button>
      )}
    </div>
    {items.length === 0 ? (
      <p className="text-xs text-gray-400 py-3">No tracked assets yet.</p>
    ) : (
      <div className="-mx-1">
        {items.map((it) => {
          const q = quotes[it.symbol];
          const active = it.symbol === selected;
          return (
            <div
              key={it.symbol}
              data-testid={`watch-row-${it.symbol}`}
              className={`group flex items-center justify-between px-3 py-2 cursor-pointer transition-colors duration-200 ${
                active ? "bg-gray-100" : "hover:bg-gray-100"
              }`}
              onClick={() => onSelect(it.symbol)}
            >
              <div className="flex flex-col">
                <span className="font-mono text-sm font-semibold text-[#0F172A]">{it.symbol}</span>
                <span className="text-[10px] text-gray-400 truncate max-w-[90px]">{it.name}</span>
              </div>
              <div className="flex items-center gap-2">
                {q != null ? (
                  <span className="font-mono text-xs text-gray-700">{fmt(q)}</span>
                ) : (
                  <span className="font-mono text-xs text-gray-300">—</span>
                )}
                <button
                  data-testid={`remove-watch-${it.symbol}`}
                  onClick={(e) => { e.stopPropagation(); onRemove(it.symbol); }}
                  className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-[#DC2626] transition-all duration-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    )}
  </div>
);
