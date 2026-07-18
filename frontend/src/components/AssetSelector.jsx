import { useMemo, useState, useEffect, useRef } from "react";
import { Search, Bitcoin, TrendingUp, Loader2, Globe } from "lucide-react";
import { searchSymbols } from "@/lib/api";

export const AssetSelector = ({ assets, selected, onSelect }) => {
  const [q, setQ] = useState("");
  const [remote, setRemote] = useState([]);
  const [searching, setSearching] = useState(false);
  const debounce = useRef(null);

  const curated = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return assets;
    return assets.filter(
      (a) => a.symbol.toLowerCase().includes(s) || a.name.toLowerCase().includes(s)
    );
  }, [q, assets]);

  useEffect(() => {
    const s = q.trim();
    if (debounce.current) clearTimeout(debounce.current);
    if (s.length < 1) { setRemote([]); setSearching(false); return; }
    setSearching(true);
    debounce.current = setTimeout(async () => {
      try {
        const d = await searchSymbols(s);
        const curatedSyms = new Set(assets.map((a) => a.symbol));
        setRemote(d.results.filter((r) => !curatedSyms.has(r.symbol)));
      } catch {
        setRemote([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => debounce.current && clearTimeout(debounce.current);
  }, [q, assets]);

  const Item = ({ a, remote: isRemote }) => {
    const active = a.symbol === selected;
    return (
      <button
        data-testid={`asset-option-${a.symbol}`}
        onClick={() => onSelect(a.symbol, a)}
        className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors duration-200 ${
          active ? "bg-[#0F172A] text-white" : "hover:bg-gray-100 text-gray-800"
        }`}
      >
        {a.type === "crypto" ? (
          <Bitcoin className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-amber-500"}`} />
        ) : (
          <TrendingUp className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-blue-500"}`} />
        )}
        <span className="font-mono text-sm font-semibold">{a.symbol}</span>
        <span className={`text-xs truncate ${active ? "text-gray-300" : "text-gray-400"}`}>{a.name}</span>
        {isRemote && a.exchange && (
          <span className="ml-auto text-[9px] font-mono text-gray-300 shrink-0">{a.exchange}</span>
        )}
      </button>
    );
  };

  return (
    <div data-testid="asset-selector" className="flex flex-col">
      <div className="relative mb-3">
        {searching ? (
          <Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 animate-spin" />
        ) : (
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        )}
        <input
          data-testid="asset-search-input"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search any US stock or crypto…"
          className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-gray-200 rounded-sm focus:outline-none focus:ring-2 focus:ring-[#0F172A] focus:border-transparent"
        />
      </div>
      <div className="max-h-72 overflow-y-auto -mx-1">
        {curated.map((a) => <Item key={a.symbol} a={a} />)}
        {remote.length > 0 && (
          <div className="flex items-center gap-1.5 px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-gray-400">
            <Globe className="h-3 w-3" /> Full US market
          </div>
        )}
        {remote.map((a) => <Item key={a.symbol} a={a} remote />)}
        {q.trim() && !searching && curated.length === 0 && remote.length === 0 && (
          <p className="px-3 py-3 text-xs text-gray-400">No matches for “{q}”.</p>
        )}
      </div>
    </div>
  );
};
