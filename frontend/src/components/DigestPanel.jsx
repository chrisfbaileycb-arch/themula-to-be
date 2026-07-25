import { useState, useEffect } from "react";
import { getDigest, runDigest } from "@/lib/api";
import { Loader2, RefreshCw, Newspaper, ArrowUpRight, ArrowDownRight, Minus, Clock } from "lucide-react";
import { toast } from "sonner";

const CONFIG = {
  BUY: { Icon: ArrowUpRight, bg: "bg-emerald-50 text-emerald-700" },
  SELL: { Icon: ArrowDownRight, bg: "bg-red-50 text-red-700" },
  HOLD: { Icon: Minus, bg: "bg-gray-100 text-gray-600" },
};

export const DigestPanel = ({ onSelect }) => {
  const [digest, setDigest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  const load = async () => {
    try {
      const d = await getDigest();
      setDigest(d.digest);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const refresh = async () => {
    setRunning(true);
    try {
      const d = await runDigest();
      setDigest(d.digest);
      toast.success("Digest refreshed");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Digest refresh failed");
    } finally {
      setRunning(false);
    }
  };

  const buys = digest?.results.filter((r) => r.signal.action === "BUY").length || 0;
  const sells = digest?.results.filter((r) => r.signal.action === "SELL").length || 0;

  return (
    <div data-testid="digest-panel" className="p-4">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h3 className="text-lg font-medium text-[#0F172A] flex items-center gap-2">
            <Newspaper className="h-4 w-4" /> Daily signal digest
          </h3>
          <p className="text-xs text-gray-500 mt-1 max-w-md">
            Auto-generated once daily — a Kronos batch scan of your watchlist (or featured assets), ranked by signal strength. Runs on the 1h timeframe.
          </p>
        </div>
        <button
          data-testid="refresh-digest-btn"
          onClick={refresh}
          disabled={running}
          className="shrink-0 flex items-center gap-2 bg-[#0F172A] text-white px-4 py-2 text-sm font-semibold hover:bg-gray-800 active:scale-[0.98] transition-all duration-200 disabled:opacity-50"
        >
          {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Refresh now
        </button>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center text-gray-400"><Loader2 className="h-6 w-6 animate-spin" /></div>
      ) : !digest ? (
        <div className="py-12 text-center text-gray-400 text-sm">No digest yet. Click “Refresh now” to generate one.</div>
      ) : (
        <>
          <div className="flex items-center gap-4 mb-4 text-xs">
            <span className="flex items-center gap-1.5 text-gray-500">
              <Clock className="h-3.5 w-3.5" />
              {new Date(digest.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
            </span>
            <span className="px-2 py-0.5 bg-gray-100 text-gray-600 font-mono">{digest.universe}</span>
            <span className="font-mono text-emerald-600">{buys} BUY</span>
            <span className="font-mono text-red-600">{sells} SELL</span>
          </div>

          <div data-testid="digest-result" className="border border-gray-200">
            <div className="grid grid-cols-[36px_1fr_90px_90px_110px] bg-gray-50 border-b border-gray-200 text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
              <div className="p-2">#</div>
              <div className="p-2">Asset</div>
              <div className="p-2 text-center">Signal</div>
              <div className="p-2 text-right">Conf.</div>
              <div className="p-2 text-right">Exp. move</div>
            </div>
            {digest.results.map((r, i) => {
              const cfg = CONFIG[r.signal.action];
              const { Icon } = cfg;
              return (
                <button
                  key={r.symbol}
                  data-testid={`digest-row-${r.symbol}`}
                  onClick={() => onSelect(r.symbol, { symbol: r.symbol, name: r.name, type: r.type })}
                  className="w-full grid grid-cols-[36px_1fr_90px_90px_110px] border-b border-gray-100 text-xs items-center hover:bg-gray-50 transition-colors duration-200 text-left"
                >
                  <div className="p-2 font-mono text-gray-400">{i + 1}</div>
                  <div className="p-2">
                    <span className="font-mono font-semibold text-[#0F172A]">{r.symbol}</span>
                    <span className="text-gray-400 ml-2 truncate">{r.name}</span>
                  </div>
                  <div className="p-2 flex justify-center">
                    <span className={`flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-semibold ${cfg.bg}`}>
                      <Icon className="h-3 w-3" /> {r.signal.action}
                    </span>
                  </div>
                  <div className="p-2 text-right font-mono">{r.signal.confidence}%</div>
                  <div className="p-2 text-right font-mono" style={{ color: r.signal.expected_change_pct >= 0 ? "#059669" : "#DC2626" }}>
                    {r.signal.expected_change_pct > 0 ? "+" : ""}{r.signal.expected_change_pct}%
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
