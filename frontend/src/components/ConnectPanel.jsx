import { useState, useEffect, useCallback } from "react";
import {
  getExchanges, getConnections, saveConnection, deleteConnection, testConnection, setBotMode, getBot,
} from "@/lib/api";
import {
  Loader2, Plug, CheckCircle2, XCircle, Trash2, ShieldCheck, ShieldAlert, ChevronDown, ExternalLink, Radio,
} from "lucide-react";
import { toast } from "sonner";
import { DiscordCard } from "@/components/DiscordCard";

const ExchangeCard = ({ ex, connection, onSaved, onDeleted, mode, activeExchange, onGoLive }) => {
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [showGuide, setShowGuide] = useState(false);

  const connected = !!connection;
  const isLiveHere = mode === "live" && activeExchange === ex.id;

  const save = async () => {
    setSaving(true);
    try {
      await saveConnection(ex.id, form);
      toast.success(`${ex.name} connected`);
      setForm({});
      onSaved();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Save failed");
    } finally { setSaving(false); }
  };

  const test = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const r = await testConnection(ex.id);
      setTestResult(r);
    } catch (e) {
      setTestResult({ ok: false, message: e?.response?.data?.detail || "Test failed" });
    } finally { setTesting(false); }
  };

  const remove = async () => {
    await deleteConnection(ex.id);
    toast.info(`${ex.name} disconnected`);
    onDeleted();
  };

  return (
    <div data-testid={`exchange-card-${ex.id}`} className="border border-gray-200 bg-white">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#0F172A]">{ex.name}</span>
            {connected && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
            {isLiveHere && <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold uppercase bg-red-50 text-red-700 flex items-center gap-1"><Radio className="h-2.5 w-2.5" /> live</span>}
          </div>
          <div className="text-[11px] text-gray-400">{ex.assets}</div>
        </div>
        <a href={ex.docs_url} target="_blank" rel="noreferrer" className="text-gray-300 hover:text-[#2563EB] transition-colors" title="Open exchange docs">
          <ExternalLink className="h-4 w-4" />
        </a>
      </div>

      <div className="p-4">
        {connected ? (
          <div>
            <div className="grid gap-1.5 mb-3">
              {Object.entries(connection.masked).map(([k, v]) => (
                <div key={k} className="flex items-center justify-between text-xs">
                  <span className="text-gray-500 font-mono">{k}</span>
                  <span className="font-mono text-gray-700">{v}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {ex.test_supported && (
                <button data-testid={`test-${ex.id}`} onClick={test} disabled={testing}
                  className="flex items-center gap-1.5 text-xs bg-gray-100 hover:bg-gray-200 px-3 py-1.5 transition-colors disabled:opacity-50">
                  {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />} Test
                </button>
              )}
              {!isLiveHere && (
                <button data-testid={`golive-${ex.id}`} onClick={() => onGoLive(ex.id)}
                  className="flex items-center gap-1.5 text-xs bg-[#0F172A] text-white hover:bg-gray-800 px-3 py-1.5 transition-colors">
                  <Radio className="h-3.5 w-3.5" /> Set bot live here
                </button>
              )}
              <button data-testid={`disconnect-${ex.id}`} onClick={remove}
                className="flex items-center gap-1.5 text-xs text-red-600 hover:bg-red-50 px-3 py-1.5 transition-colors">
                <Trash2 className="h-3.5 w-3.5" /> Disconnect
              </button>
            </div>
            {testResult && (
              <div className={`mt-3 flex items-start gap-1.5 text-xs ${testResult.ok === true ? "text-emerald-700" : testResult.ok === false ? "text-red-700" : "text-gray-500"}`}>
                {testResult.ok === true ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : testResult.ok === false ? <XCircle className="h-4 w-4 shrink-0" /> : <ShieldCheck className="h-4 w-4 shrink-0" />}
                {testResult.message}
              </div>
            )}
          </div>
        ) : (
          <div className="grid gap-2">
            {ex.fields.map((f) => (
              <input
                key={f.key}
                data-testid={`input-${ex.id}-${f.key}`}
                type={f.secret ? "password" : "text"}
                placeholder={f.label}
                value={form[f.key] || ""}
                onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-white border border-gray-200 rounded-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0F172A]"
              />
            ))}
            <button data-testid={`save-${ex.id}`} onClick={save} disabled={saving}
              className="flex items-center justify-center gap-2 bg-[#2563EB] text-white py-2 text-sm font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plug className="h-4 w-4" />} Connect
            </button>
          </div>
        )}

        <button onClick={() => setShowGuide((v) => !v)} className="mt-3 flex items-center gap-1 text-[11px] text-gray-400 hover:text-gray-600 transition-colors">
          <ChevronDown className={`h-3 w-3 transition-transform ${showGuide ? "rotate-180" : ""}`} /> Setup guide (safe permissions)
        </button>
        {showGuide && (
          <ol className="mt-2 space-y-1 text-[11px] text-gray-500 list-decimal list-inside">
            {ex.guide.map((g, i) => <li key={i}>{g}</li>)}
          </ol>
        )}
      </div>
    </div>
  );
};

export const ConnectPanel = () => {
  const [exchanges, setExchanges] = useState([]);
  const [connections, setConnections] = useState([]);
  const [mode, setMode] = useState("paper");
  const [activeExchange, setActiveExchange] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [ex, cn, bot] = await Promise.all([getExchanges(), getConnections(), getBot()]);
      setExchanges(ex.exchanges);
      setConnections(cn.connections);
      setMode(bot.account.trading_mode);
      setActiveExchange(bot.account.exchange);
    } catch { /* ignore */ } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const connMap = Object.fromEntries(connections.map((c) => [c.exchange, c]));

  const goLive = async (exId) => {
    try {
      await setBotMode("live", exId);
      toast.success(`Bot set to LIVE on ${exId}`);
      load();
    } catch (e) { toast.error(e?.response?.data?.detail || "Could not enable live"); }
  };
  const goPaper = async () => {
    try { await setBotMode("paper"); toast.info("Bot back to paper mode"); load(); }
    catch (e) { toast.error("Could not switch to paper"); }
  };

  if (loading) return <div className="py-16 flex justify-center text-gray-400"><Loader2 className="h-6 w-6 animate-spin" /></div>;

  const live = mode === "live";

  return (
    <div data-testid="connect-panel" className="p-4">
      <div className="flex items-center gap-2 mb-1">
        <Plug className="h-5 w-5 text-[#0F172A]" />
        <h3 className="text-lg font-medium text-[#0F172A]">Exchange connections</h3>
      </div>
      <p className="text-xs text-gray-500 mb-4 max-w-xl">
        Enter your exchange API keys here — never in code. Keys are encrypted at rest and only ever shown masked. Use <span className="font-semibold">trade-only</span> permissions and disable withdrawals.
      </p>

      {/* Trading mode banner */}
      <div data-testid="mode-banner" className={`flex items-center justify-between px-4 py-3 mb-5 border ${live ? "bg-red-50 border-red-200" : "bg-emerald-50 border-emerald-200"}`}>
        <div className="flex items-center gap-2">
          {live ? <ShieldAlert className="h-5 w-5 text-red-600" /> : <ShieldCheck className="h-5 w-5 text-emerald-600" />}
          <div>
            <div className={`text-sm font-bold ${live ? "text-red-700" : "text-emerald-700"}`}>
              {live ? `LIVE — real orders route to ${activeExchange}` : "PAPER — simulated, no real funds"}
            </div>
            <div className="text-[11px] text-gray-500">The autonomous bot uses this mode. Live routing mirrors bot trades to your exchange.</div>
          </div>
        </div>
        {live ? (
          <button data-testid="mode-paper-btn" onClick={goPaper} className="text-xs font-semibold bg-white border border-gray-200 px-3 py-1.5 hover:bg-gray-100 transition-colors">
            Switch to paper
          </button>
        ) : (
          <span className="text-[11px] text-gray-400">Connect an exchange below, then “Set bot live here”.</span>
        )}
      </div>

      <DiscordCard />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {exchanges.map((ex) => (
          <ExchangeCard
            key={ex.id}
            ex={ex}
            connection={connMap[ex.id]}
            onSaved={load}
            onDeleted={load}
            mode={mode}
            activeExchange={activeExchange}
            onGoLive={goLive}
          />
        ))}
      </div>
    </div>
  );
};
