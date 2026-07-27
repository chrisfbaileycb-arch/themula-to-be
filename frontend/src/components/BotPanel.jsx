import { useState, useEffect, useCallback, useRef } from "react";
import { getBot, botStart, botStop, botStep, botReset, getBotTrades, setKillSwitch } from "@/lib/api";
import {
  Loader2, Play, Square, StepForward, RotateCcw, Lock, ShieldAlert, Bot as BotIcon,
  ArrowUpRight, ArrowDownRight, Minus, ShieldX,
} from "lucide-react";
import { toast } from "sonner";

const fmtUsd = (v) => (v == null ? "—" : `$${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

const ACT = {
  BUY: { c: "#059669", Icon: ArrowUpRight, bg: "bg-emerald-50 text-emerald-700" },
  SELL: { c: "#DC2626", Icon: ArrowDownRight, bg: "bg-red-50 text-red-700" },
  HOLD: { c: "#6B7280", Icon: Minus, bg: "bg-gray-100 text-gray-600" },
};

const StatCard = ({ label, value, sub, accent }) => (
  <div className="bg-white p-4">
    <div className="text-[10px] uppercase tracking-[0.15em] text-gray-500 mb-1">{label}</div>
    <div className="font-mono text-2xl font-bold" style={{ color: accent || "#0F172A" }}>{value}</div>
    {sub && <div className="text-[10px] text-gray-400 mt-0.5">{sub}</div>}
  </div>
);

export const BotPanel = () => {
  const [state, setState] = useState(null);
  const [trades, setTrades] = useState([]);
  const [stepping, setStepping] = useState(false);
  const [busy, setBusy] = useState(false);
  const pollRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const [s, t] = await Promise.all([getBot(), getBotTrades()]);
      setState(s);
      setTrades(t.trades);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    load();
    pollRef.current = setInterval(load, 12000);
    return () => clearInterval(pollRef.current);
  }, [load]);

  const acc = state?.account;
  const running = acc?.status === "running";
  const total = state?.total_value ?? 0;
  const target = acc?.target ?? 2500;
  const pct = Math.min(100, (total / target) * 100);

  const doStep = async () => {
    setStepping(true);
    try {
      await botStep();
      await load();
      toast.success("Orchestrator evaluated the market");
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Evaluation failed");
    } finally {
      setStepping(false);
    }
  };
  const doStart = async () => { setBusy(true); try { await botStart(); toast.success("Bot started"); await load(); } finally { setBusy(false); } };
  const doStop = async () => { setBusy(true); try { await botStop(); toast.info("Bot stopped"); await load(); } finally { setBusy(false); } };
  const doReset = async () => { setBusy(true); try { await botReset(100); toast.info("Reset to $100"); await load(); } finally { setBusy(false); } };
  const toggleKs = async () => { try { await setKillSwitch(!acc.kill_switch_enabled, acc.kill_switch_pct); await load(); } catch { toast.error("Failed"); } };
  const changeKsPct = async (pct) => { try { await setKillSwitch(acc.kill_switch_enabled, pct); await load(); } catch { toast.error("Failed"); } };

  if (!state) return <div className="py-16 flex justify-center text-gray-400"><Loader2 className="h-6 w-6 animate-spin" /></div>;

  const consensus = acc.last_consensus;
  const cfg = consensus ? ACT[consensus.action] : null;

  return (
    <div data-testid="bot-panel" className="p-4">
      <div className="bg-[#FEF3C7] border border-yellow-300 px-3 py-2 flex items-center gap-2 text-[#92400E] mb-4">
        <ShieldAlert className="h-4 w-4 shrink-0" />
        <p className="text-xs font-medium">
          <span className="font-bold uppercase">Paper / simulated mode.</span> No real funds are traded. Live real-money execution requires connecting an exchange API key (trade-scope only) — not enabled yet.
        </p>
      </div>

      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <BotIcon className="h-5 w-5 text-[#0F172A]" />
          <h3 className="text-lg font-medium text-[#0F172A]">Autonomous bankroll bot</h3>
          <span className={`ml-2 px-2 py-0.5 text-[10px] font-mono font-semibold uppercase ${running ? "bg-emerald-50 text-emerald-700" : acc.status === "target_reached" ? "bg-blue-50 text-blue-700" : "bg-gray-100 text-gray-500"}`}>
            {acc.status.replace("_", " ")}
          </span>
        </div>
        <span className="font-mono text-xs text-gray-500">{acc.symbol} · {acc.interval} · Kronos + agents</span>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap gap-2 mb-4">
        {!running ? (
          <button data-testid="bot-start-btn" onClick={doStart} disabled={busy || acc.status === "target_reached"}
            className="flex items-center gap-2 bg-emerald-600 text-white px-4 py-2 text-sm font-semibold hover:bg-emerald-700 active:scale-[0.98] transition-all duration-200 disabled:opacity-50">
            <Play className="h-4 w-4" /> Start
          </button>
        ) : (
          <button data-testid="bot-stop-btn" onClick={doStop} disabled={busy}
            className="flex items-center gap-2 bg-[#DC2626] text-white px-4 py-2 text-sm font-semibold hover:bg-red-700 active:scale-[0.98] transition-all duration-200 disabled:opacity-50">
            <Square className="h-4 w-4" /> Stop
          </button>
        )}
        <button data-testid="bot-step-btn" onClick={doStep} disabled={stepping}
          className="flex items-center gap-2 bg-[#0F172A] text-white px-4 py-2 text-sm font-semibold hover:bg-gray-800 active:scale-[0.98] transition-all duration-200 disabled:opacity-50">
          {stepping ? <Loader2 className="h-4 w-4 animate-spin" /> : <StepForward className="h-4 w-4" />} Evaluate now
        </button>
        <button data-testid="bot-reset-btn" onClick={doReset} disabled={busy}
          className="flex items-center gap-2 bg-white border border-gray-200 text-gray-600 px-4 py-2 text-sm font-semibold hover:bg-gray-100 active:scale-[0.98] transition-all duration-200 disabled:opacity-50">
          <RotateCcw className="h-4 w-4" /> Reset
        </button>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-gray-200 border border-gray-200 mb-3">
        <StatCard label="Equity" value={fmtUsd(state.equity)} sub={`cash ${fmtUsd(acc.cash)}`} />
        <StatCard label="Locked vault" value={fmtUsd(acc.vault)} sub="bot cannot spend" accent="#2563EB" />
        <StatCard label="Total value" value={fmtUsd(total)} sub={`from ${fmtUsd(acc.initial)}`} accent={total >= acc.initial ? "#059669" : "#DC2626"} />
        <StatCard label="Live price" value={fmtUsd(state.price)} sub={acc.symbol} />
      </div>

      {/* Progress to target */}
      <div className="mb-5">
        <div className="flex items-center justify-between text-xs mb-1">
          <span className="text-gray-500 flex items-center gap-1"><Lock className="h-3 w-3" /> Progress to target</span>
          <span className="font-mono text-[#0F172A]">{fmtUsd(total)} / {fmtUsd(target)}</span>
        </div>
        <div className="h-2 w-full bg-gray-100 border border-gray-200">
          <div className="h-full bg-[#0F172A] transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>
        <div className="text-[10px] text-gray-400 mt-1">Vault rule: each time cash crosses a $500 milestone, $200 is swept into the locked reserve.</div>
      </div>

      {/* Kill switch */}
      <div data-testid="kill-switch" className={`border p-3 mb-5 ${acc.status === "kill_switch" ? "border-red-300 bg-red-50" : "border-gray-200 bg-white"}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldX className={`h-4 w-4 ${acc.kill_switch_enabled ? "text-red-600" : "text-gray-300"}`} />
            <span className="text-sm font-semibold text-[#0F172A]">Kill switch</span>
            {acc.status === "kill_switch" && <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase bg-red-100 text-red-700">tripped</span>}
          </div>
          <button data-testid="ks-toggle" onClick={toggleKs}
            className={`text-xs font-semibold px-3 py-1 transition-colors ${acc.kill_switch_enabled ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>
            {acc.kill_switch_enabled ? "ARMED" : "OFF"}
          </button>
        </div>
        <div className="flex items-center gap-2 mt-2">
          <span className="text-[11px] text-gray-500">Flatten &amp; revert to paper if value falls</span>
          <select data-testid="ks-pct" value={acc.kill_switch_pct} onChange={(e) => changeKsPct(Number(e.target.value))}
            className="text-xs font-mono border border-gray-200 px-2 py-1 bg-white focus:outline-none">
            {[10, 15, 20, 25, 30, 40].map((p) => <option key={p} value={p}>{p}%</option>)}
          </select>
          <span className="text-[11px] text-gray-500">below its peak (${(state.total_value || 0).toFixed(0)} now).</span>
        </div>
      </div>

      {/* Position */}
      {acc.position && (
        <div className="border border-gray-200 p-3 mb-5 flex items-center justify-between text-sm">
          <span className="font-semibold text-[#0F172A]">Open position</span>
          <span className="font-mono text-gray-600">{acc.position.qty.toFixed(6)} {acc.symbol} @ {fmtUsd(acc.position.entry)}</span>
        </div>
      )}

      {/* Orchestrator consensus */}
      {consensus && (
        <div className="border border-gray-200 mb-5" data-testid="bot-consensus">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.15em] text-gray-500">Orchestrator decision</span>
            <span className={`flex items-center gap-1 px-2 py-0.5 text-xs font-mono font-semibold ${cfg.bg}`}>
              <cfg.Icon className="h-3.5 w-3.5" /> {consensus.action} · {consensus.confidence}%
            </span>
          </div>
          <p className="px-4 py-2 text-sm text-gray-700 italic">“{consensus.rationale}”</p>
          <div className="px-4 pb-3 grid gap-1.5">
            {(acc.last_agents || []).map((a) => {
              const ac = ACT[a.stance] || ACT.HOLD;
              return (
                <div key={a.name} className="flex items-start gap-2 text-xs">
                  <span className={`px-1.5 py-0.5 font-mono font-semibold ${ac.bg} shrink-0`}>{a.stance}</span>
                  <span className="font-semibold text-[#0F172A] shrink-0">{a.name}</span>
                  <span className="text-gray-400 shrink-0">{a.confidence}%</span>
                  <span className="text-gray-500 truncate">— {a.rationale}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Trade log */}
      <div className="border border-gray-200">
        <div className="grid grid-cols-[110px_60px_50px_1fr_90px] bg-gray-50 border-b border-gray-200 text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
          <div className="p-2">When</div>
          <div className="p-2">Action</div>
          <div className="p-2 text-right">Conf</div>
          <div className="p-2">Rationale</div>
          <div className="p-2 text-right">Equity</div>
        </div>
        {trades.length === 0 ? (
          <div className="p-6 text-center text-gray-400 text-sm">No evaluations yet. Click “Evaluate now”.</div>
        ) : trades.map((t) => (
          <div key={t.id} className="grid grid-cols-[110px_60px_50px_1fr_90px] border-b border-gray-100 text-xs items-center hover:bg-gray-50">
            <div className="p-2 font-mono text-gray-500 text-[10px]">{new Date(t.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</div>
            <div className="p-2">
              <span className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold ${(ACT[t.action] || ACT.HOLD).bg}`}>{t.action}{t.traded ? "•" : ""}</span>
            </div>
            <div className="p-2 text-right font-mono">{t.confidence}%</div>
            <div className="p-2 text-gray-500 truncate">{t.rationale}</div>
            <div className="p-2 text-right font-mono text-[#0F172A]">{fmtUsd(t.equity_after)}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
