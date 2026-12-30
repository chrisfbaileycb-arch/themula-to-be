import React, { useState, useEffect, useMemo } from "react";
import { Search, Landmark, Coins, TrendingUp, X, Loader2 } from "lucide-react";
import { searchSymbols } from "@/lib/api";

const GROUPS = [
  { key: "crypto", label: "Crypto" },
  { key: "index", label: "Indices" },
  { key: "dow", label: "Dow 30" },
  { key: "stock", label: "Stocks" },
];

export default function AssetSelector({ assets = [], selectedSymbol, onSelect }) {
  const [group, setGroup] = useState("crypto");
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  // Sync active group tab when user picks a symbol from movers/watchlist
  useEffect(() => {
    const found = assets.find((a) => a.symbol === selectedSymbol);
    if (found?.group && !query) {
      setGroup(found.group);
    }
  }, [selectedSymbol, assets, query]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchSymbols(trimmed);
        if (!cancelled) {
          setSearchResults(res.results || []);
        }
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const displayed = useMemo(() => {
    if (query.trim()) {
      return searchResults;
    }
    return assets.filter((a) => a.group === group);
  }, [assets, group, query, searchResults]);

  const renderIcon = (type) => {
    if (type === "index") return <Landmark className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
    if (type === "crypto") return <Coins className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
    return <TrendingUp className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
  };

  return (
    <div className="border-b border-gray-200 bg-gray-50/70">
      <div className="p-4 border-b border-gray-200 bg-white">
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500">
            Instruments
          </h2>
          <span className="text-xs font-mono text-gray-400 tabular-nums">
            {assets.length} featured
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any US stock, index, or crypto…"
            className="w-full pl-8 pr-8 py-2 text-xs bg-gray-50 border border-gray-200 rounded-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-1 focus:ring-slate-900 focus:bg-white transition-colors"
            data-testid="asset-search-input"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
              aria-label="Clear search"
            >
              {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {!query.trim() && (
          <div className="grid grid-cols-4 gap-1 mt-3 border-b border-gray-200">
            {GROUPS.map((g) => {
              const active = group === g.key;
              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => setGroup(g.key)}
                  className={`pb-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? "text-slate-900 border-b-2 border-slate-900 -mb-[1px]"
                      : "text-gray-500 hover:text-gray-900"
                  }`}
                  data-testid={`asset-group-${g.key}`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="max-h-[260px] overflow-y-auto divide-y divide-gray-100 bg-white">
        {displayed.length === 0 ? (
          <div className="p-4 text-xs text-gray-500 text-center">
            {searching ? "Searching markets…" : "No matching symbols found."}
          </div>
        ) : (
          displayed.map((asset) => {
            const active = asset.symbol === selectedSymbol;
            return (
              <button
                key={asset.symbol}
                type="button"
                onClick={() => {
                  onSelect(asset.symbol);
                  if (query.trim()) setQuery("");
                }}
                className={`w-full flex items-center justify-between px-4 py-2.5 text-left transition-colors ${
                  active
                    ? "bg-slate-900 text-white"
                    : "hover:bg-gray-100 text-gray-900"
                }`}
                data-testid={`asset-option-${asset.symbol}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={active ? "text-slate-300" : ""}>
                    {renderIcon(asset.type)}
                  </span>
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-semibold tracking-tight truncate">
                      {asset.symbol}
                    </div>
                    <div
                      className={`text-[11px] truncate ${
                        active ? "text-slate-300" : "text-gray-500"
                      }`}
                    >
                      {asset.name}
                    </div>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-mono uppercase tracking-wider shrink-0 ml-2 ${
                    active ? "text-slate-300" : "text-gray-400"
                  }`}
                >
                  {asset.type}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
