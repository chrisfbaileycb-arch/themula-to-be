import React, { useMemo } from "react";
import { Star, Trash2 } from "lucide-react";
import { formatPrice, formatPct } from "@/lib/format";

const GROUP_LABELS = {
  crypto: "Crypto",
  index: "Indices",
  dow: "Dow 30",
  stock: "Stocks",
};

const GROUP_ORDER = ["crypto", "index", "dow", "stock"];

export default function WatchlistPanel({
  watchlist = [],
  assets = [],
  movers = [],
  selectedSymbol,
  onSelect,
  onRemove,
}) {
  const assetGroupMap = useMemo(() => {
    const map = {};
    for (const a of assets) {
      map[a.symbol] = a.group || "stock";
    }
    return map;
  }, [assets]);

  const moverMap = useMemo(() => {
    const map = {};
    for (const m of movers) {
      map[m.symbol] = m;
    }
    return map;
  }, [movers]);

  const grouped = useMemo(() => {
    const buckets = { crypto: [], index: [], dow: [], stock: [] };
    for (const item of watchlist) {
      const grp = assetGroupMap[item.symbol] || (item.type === "crypto" ? "crypto" : item.type === "index" ? "index" : "stock");
      if (!buckets[grp]) buckets.stock.push(item);
      else buckets[grp].push(item);
    }
    return buckets;
  }, [watchlist, assetGroupMap]);

  return (
    <div className="flex-1 flex flex-col bg-gray-50/50" data-testid="watchlist-panel">
      <div className="px-4 py-3 border-b border-gray-200 bg-white flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Star className="w-3.5 h-3.5 text-slate-800" />
          <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500">
            Watchlist
          </h2>
        </div>
        <span className="text-xs font-mono text-gray-400 tabular-nums">
          {watchlist.length}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto bg-white">
        {watchlist.length === 0 ? (
          <div className="p-5 text-xs text-gray-500 leading-relaxed">
            No pinned symbols yet. Click the star button in the chart header to track assets here.
          </div>
        ) : (
          GROUP_ORDER.map((groupKey) => {
            const rows = grouped[groupKey];
            if (!rows || rows.length === 0) return null;
            return (
              <div key={groupKey} className="border-b border-gray-100 last:border-b-0">
                <div className="px-4 py-1.5 bg-gray-50 text-[10px] font-semibold uppercase tracking-[0.16em] text-gray-500">
                  {GROUP_LABELS[groupKey]}
                </div>
                <div>
                  {rows.map((item) => {
                    const m = moverMap[item.symbol];
                    const active = item.symbol === selectedSymbol;
                    const up = m ? m.change_24h >= 0 : true;
                    return (
                      <div
                        key={item.symbol}
                        className={`group flex items-center justify-between px-4 py-2 transition-colors ${
                          active ? "bg-slate-100" : "hover:bg-gray-100"
                        }`}
                        data-testid={`watchlist-row-${item.symbol}`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelect(item.symbol)}
                          className="flex-1 flex items-center justify-between text-left min-w-0 pr-2"
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-xs font-semibold text-gray-900 truncate">
                              {item.symbol}
                            </div>
                            <div className="text-[11px] text-gray-500 truncate">
                              {item.name}
                            </div>
                          </div>
                          {m && (
                            <div className="text-right font-mono tabular-nums ml-2 shrink-0">
                              <div className="text-xs text-gray-900">
                                ${formatPrice(m.price)}
                              </div>
                              <div
                                className={`text-[11px] ${
                                  up ? "text-emerald-700" : "text-red-600"
                                }`}
                              >
                                {formatPct(m.change_24h)}
                              </div>
                            </div>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onRemove(item.symbol)}
                          className="p-1 text-gray-400 hover:text-red-600 opacity-60 group-hover:opacity-100 transition-colors"
                          aria-label={`Remove ${item.symbol} from watchlist`}
                          data-testid={`watchlist-remove-${item.symbol}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
