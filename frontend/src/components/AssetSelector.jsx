import { useMemo, useState, useEffect, useRef } from "react";
import { Search, Bitcoin, TrendingUp, Loader2, Globe, Landmark } from "lucide-react";
import { searchSymbols } from "@/lib/api";

const GROUP_ORDER = ["crypto", "index", "dow", "stock"];
const GROUP_LABELS = { crypto: "Crypto", index: "Indices", dow: "Dow 30", stock: "Stocks" };

const AssetIcon = ({ a, active }) => {
  if (a.type === "crypto")
    return <Bitcoin className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-amber-500"}`} />;
  if (a.type === "index" || a.group === "index")
    return <Landmark className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-violet-500"}`} />;
  return <TrendingUp className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-blue-500"}`} />;
};

const AssetItem = ({ a, selected, onSelect, isRemote }) => {
  const active = a.symbol === selected;
  return (
    <button
      data-testid={`asset-option-${a.symbol}`}
      onClick={() => onSelect(a.symbol, a)}
      className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors duration-200 ${
        active ? "bg-[#0F172A] text-white" : "hover:bg-gray-100 text-gray-800"
      }`}
    >
      <AssetIcon a={a} active={active} />
      <span className="font-mono text-sm font-semibold">{a.symbol}</span>
      <span className={`text-xs truncate ${active ? "text-gray-300" : "text-gray-400"}`}>{a.name}</span>
      {isRemote && a.exchange && (
        <span className="ml-auto text-[9px] font-mono text-gray-300 shrink-0">{a.exchange}</span>
      )}
    </button>
  );
};

export const AssetSelector = ({ assets, selected, onSelect }) => {
  const [q, setQ] = useState("");
  const [remote, setRemote] = useState([]);
  const [searching, setSearching] = useState(false);
  const [group, setGroup] = useState(null);
  const debounce = useRef(null);

  // Ordered list of groups that actually exist in the asset universe
  const groups = useMemo(() => {
    const present = new Set(assets.map((a) => a.group || "stock"));
    return GROUP_ORDER.filter((g) => present.has(g));
  }, [assets]);

  // Default the active tab to the group of the currently selected asset (or the first group)
  useEffect(() => {
    if (group && groups.includes(group)) return;
    const selAsset = assets.find((a) => a.symbol === selected);
    setGroup((selAsset && selAsset.group) || groups[0] || "crypto");
  }, [assets, groups, selected, group]);

  const searchActive = q.trim().length > 0;

  const curated = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return assets.filter((a) => (a.group || "stock") === group);
    return assets.filter(
      (a) => a.symbol.toLowerCase().includes(s) || a.name.toLowerCase().includes(s)
    );
  }, [q, assets, group]);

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

      {!searchActive && groups.length > 1 && (
        <div data-testid="asset-group-tabs" className="flex items-center gap-1 mb-2">
          {groups.map((g) => (
            <button
              key={g}
              data-testid={`asset-group-${g}`}
              onClick={() => setGroup(g)}
              className={`flex-1 px-1.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] rounded-sm transition-colors duration-200 ${
                group === g
                  ? "bg-[#0F172A] text-white"
                  : "bg-gray-100 text-gray-500 hover:bg-gray-200"
              }`}
            >
              {GROUP_LABELS[g] || g}
            </button>
          ))}
        </div>
      )}

      <div className="max-h-72 overflow-y-auto -mx-1">
        {curated.map((a) => (
          <AssetItem key={a.symbol} a={a} selected={selected} onSelect={onSelect} />
        ))}
        {remote.length > 0 && (
          <div className="flex items-center gap-1.5 px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-gray-400">
            <Globe className="h-3 w-3" /> Full US market
          </div>
        )}
        {remote.map((a) => (
          <AssetItem key={a.symbol} a={a} selected={selected} onSelect={onSelect} isRemote />
        ))}
        {searchActive && !searching && curated.length === 0 && remote.length === 0 && (
          <p className="px-3 py-3 text-xs text-gray-400">No matches for “{q}”.</p>
        )}
      </div>
    </div>
  );
};
