import { useMemo, useState } from "react";
import { Search, Bitcoin, TrendingUp } from "lucide-react";

export const AssetSelector = ({ assets, selected, onSelect }) => {
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return assets;
    return assets.filter(
      (a) => a.symbol.toLowerCase().includes(s) || a.name.toLowerCase().includes(s)
    );
  }, [q, assets]);

  return (
    <div data-testid="asset-selector" className="flex flex-col">
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        <input
          data-testid="asset-search-input"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search BTC, AAPL…"
          className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-gray-200 rounded-sm focus:outline-none focus:ring-2 focus:ring-[#0F172A] focus:border-transparent"
        />
      </div>
      <div className="max-h-64 overflow-y-auto -mx-1">
        {filtered.map((a) => {
          const active = a.symbol === selected;
          return (
            <button
              key={a.symbol}
              data-testid={`asset-option-${a.symbol}`}
              onClick={() => onSelect(a.symbol)}
              className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors duration-200 ${
                active ? "bg-[#0F172A] text-white" : "hover:bg-gray-100 text-gray-800"
              }`}
            >
              {a.type === "crypto" ? (
                <Bitcoin className={`h-4 w-4 ${active ? "text-white" : "text-amber-500"}`} />
              ) : (
                <TrendingUp className={`h-4 w-4 ${active ? "text-white" : "text-blue-500"}`} />
              )}
              <span className="font-mono text-sm font-semibold">{a.symbol}</span>
              <span className={`text-xs truncate ${active ? "text-gray-300" : "text-gray-400"}`}>
                {a.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
