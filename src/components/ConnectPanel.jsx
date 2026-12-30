import React, { useState, useEffect } from "react";
import { KeyRound, CheckCircle2, Trash2, Send, Bell, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import {
  getExchanges,
  getConnections,
  saveConnection,
  deleteConnection,
  testConnection,
  getBot,
  setBotMode,
  getDiscord,
  saveDiscord,
  deleteDiscord,
  testDiscord,
} from "@/lib/api";

export default function ConnectPanel() {
  const [exchanges, setExchanges] = useState([]);
  const [connections, setConnections] = useState([]);
  const [botAccount, setBotAccount] = useState(null);
  const [selectedEx, setSelectedEx] = useState("alpaca");
  const [creds, setCreds] = useState({});
  const [savingEx, setSavingEx] = useState(false);

  // Discord state
  const [discord, setDiscord] = useState({
    configured: false,
    enabled: false,
    events: { signals: true, digest: true },
    min_confidence: 60,
    webhook_masked: "••••",
  });
  const [webhookUrl, setWebhookUrl] = useState("");
  const [savingDiscord, setSavingDiscord] = useState(false);

  const loadAll = async () => {
    try {
      const [exRes, connRes, botRes, discRes] = await Promise.all([
        getExchanges(),
        getConnections(),
        getBot(),
        getDiscord(),
      ]);
      setExchanges(exRes.exchanges || []);
      setConnections(connRes.connections || []);
      setBotAccount(botRes.account || null);
      setDiscord(discRes);
    } catch {
      toast.error("Failed to load connection settings");
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const currentMeta = exchanges.find((e) => e.id === selectedEx);
  const existingConn = connections.find((c) => c.exchange === selectedEx);

  const handleSaveExchange = async (e) => {
    e.preventDefault();
    setSavingEx(true);
    try {
      await saveConnection(selectedEx, creds);
      setCreds({});
      toast.success(`Saved ${currentMeta?.name || selectedEx} credentials`);
      await loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to save credentials");
    } finally {
      setSavingEx(false);
    }
  };

  const handleTestExchange = async (exId) => {
    try {
      const res = await testConnection(exId);
      toast.success(res.message || "Connection verified");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Connection test failed");
    }
  };

  const handleDeleteExchange = async (exId) => {
    try {
      await deleteConnection(exId);
      toast.success(`Removed ${exId} connection`);
      await loadAll();
    } catch {
      toast.error("Failed to remove connection");
    }
  };

  const handleModeSwitch = async (mode, exchange = null) => {
    try {
      await setBotMode(mode, exchange);
      toast.success(mode === "live" ? `Switched bot routing to LIVE (${exchange})` : "Switched bot to PAPER mode");
      await loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Could not change trading mode");
    }
  };

  const handleSaveDiscord = async (e) => {
    e.preventDefault();
    setSavingDiscord(true);
    try {
      await saveDiscord({
        webhook_url: webhookUrl.trim() || undefined,
        enabled: discord.enabled,
        events: discord.events,
        min_confidence: discord.min_confidence,
      });
      setWebhookUrl("");
      toast.success("Discord alert settings saved");
      await loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to save Discord settings");
    } finally {
      setSavingDiscord(false);
    }
  };

  const handleTestDiscord = async () => {
    try {
      await testDiscord();
      toast.success("Test alert sent to Discord");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Discord test failed");
    }
  };

  const handleDeleteDiscord = async () => {
    try {
      await deleteDiscord();
      toast.success("Discord webhook removed");
      await loadAll();
    } catch {
      toast.error("Failed to remove Discord webhook");
    }
  };

  return (
    <div className="space-y-6" data-testid="connect-panel">
      {/* Paper vs Live Routing */}
      {botAccount && (
        <div className="border border-gray-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Execution Routing Mode</h2>
            <p className="text-xs text-gray-500 mt-1">
              Default is Paper mode with zero capital risk. Connect an exchange below before enabling Live mirror routing.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleModeSwitch("paper")}
              className={`px-4 py-2 text-xs font-semibold rounded-sm border transition-colors ${
                botAccount.trading_mode === "paper"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
              }`}
              data-testid="mode-paper-btn"
            >
              Paper Mode
            </button>
            <button
              type="button"
              disabled={connections.length === 0}
              onClick={() => handleModeSwitch("live", connections[0]?.exchange)}
              className={`px-4 py-2 text-xs font-semibold rounded-sm border transition-colors disabled:opacity-40 ${
                botAccount.trading_mode === "live"
                  ? "bg-emerald-700 text-white border-emerald-700"
                  : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
              }`}
              data-testid="mode-live-btn"
            >
              Live Mode {botAccount.exchange ? `(${botAccount.exchange})` : ""}
            </button>
          </div>
        </div>
      )}

      {/* Exchange Connections Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border border-gray-200 bg-white">
        {/* Venue Selector */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-gray-200 bg-gray-50/50">
          <div className="px-5 py-3.5 border-b border-gray-200 bg-white flex items-center gap-2">
            <KeyRound className="w-3.5 h-3.5 text-slate-800" />
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500">
              Broker &amp; Exchange Venues
            </h3>
          </div>
          <div className="divide-y divide-gray-200">
            {exchanges.map((ex) => {
              const connected = connections.some((c) => c.exchange === ex.id);
              const active = selectedEx === ex.id;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    setSelectedEx(ex.id);
                    setCreds({});
                  }}
                  className={`w-full px-5 py-3.5 text-left flex items-center justify-between transition-colors ${
                    active ? "bg-slate-900 text-white" : "bg-white hover:bg-gray-100 text-gray-900"
                  }`}
                  data-testid={`exchange-tab-${ex.id}`}
                >
                  <div>
                    <div className="text-xs font-semibold">{ex.name}</div>
                    <div className={`text-[11px] mt-0.5 ${active ? "text-slate-300" : "text-gray-500"}`}>
                      {ex.assets}
                    </div>
                  </div>
                  {connected && (
                    <span className={`text-[11px] font-mono ${active ? "text-emerald-300" : "text-emerald-700"}`}>
                      Connected
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Venue Setup Form & Security Guide */}
        <div className="lg:col-span-8 p-6">
          {currentMeta && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold text-gray-900">{currentMeta.name}</h3>
                  <p className="text-xs text-gray-500">{currentMeta.assets} · Trade-only permissions recommended</p>
                </div>
                <a
                  href={currentMeta.docs_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                >
                  <span>API Portal</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {existingConn && (
                <div className="p-4 bg-emerald-50/70 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs">
                    <div className="font-semibold text-emerald-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      <span>Credentials stored (masked)</span>
                    </div>
                    <div className="font-mono text-[11px] text-emerald-800 mt-1">
                      {Object.entries(existingConn.masked || {})
                        .map(([k, v]) => `${k}: ${v}`)
                        .join(" · ")}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTestExchange(existingConn.exchange)}
                      className="px-3 py-1.5 bg-white border border-emerald-300 text-emerald-800 text-xs font-semibold rounded-sm hover:bg-emerald-100 transition-colors"
                      data-testid={`test-exchange-${existingConn.exchange}`}
                    >
                      Test Connection
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteExchange(existingConn.exchange)}
                      className="p-1.5 border border-red-200 bg-white text-red-600 hover:bg-red-50 rounded-sm transition-colors"
                      aria-label="Remove connection"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handleSaveExchange} className="space-y-3">
                {currentMeta.fields.map((f) => (
                  <div key={f.key}>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      {f.label}
                    </label>
                    <input
                      type={f.secret ? "password" : "text"}
                      required
                      value={creds[f.key] || ""}
                      onChange={(e) => setCreds({ ...creds, [f.key]: e.target.value })}
                      placeholder={`Enter ${f.label}`}
                      className="w-full px-3 py-2 text-xs font-mono border border-gray-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-slate-900"
                      data-testid={`exchange-input-${f.key}`}
                    />
                  </div>
                ))}
                <button
                  type="submit"
                  disabled={savingEx}
                  className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 disabled:opacity-60 transition-colors"
                  data-testid="save-exchange-btn"
                >
                  {savingEx ? "Saving…" : `Save ${currentMeta.name} Keys`}
                </button>
              </form>

              <div className="pt-4 border-t border-gray-200">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-2">
                  Safe Setup Checklist
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-xs text-gray-600">
                  {(currentMeta.guide || []).map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Discord Alerts Card */}
      <div className="border border-gray-200 bg-white p-6" data-testid="discord-card">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-200 mb-4">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-slate-900" />
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Discord Webhook Alerts</h3>
              <p className="text-xs text-gray-500">
                Push actionable BUY/SELL signals and Daily Signal Digests directly into your Discord channel.
              </p>
            </div>
          </div>
          {discord.configured && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-gray-500">{discord.webhook_masked}</span>
              <button
                type="button"
                onClick={handleTestDiscord}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 text-xs font-semibold text-gray-800 rounded-sm hover:bg-gray-100 transition-colors"
                data-testid="discord-test-btn"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Test</span>
              </button>
              <button
                type="button"
                onClick={handleDeleteDiscord}
                className="p-1.5 border border-red-200 text-red-600 rounded-sm hover:bg-red-50 transition-colors"
                aria-label="Remove Discord webhook"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSaveDiscord} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-6">
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Discord Webhook URL
            </label>
            <input
              type="url"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder={
                discord.configured
                  ? `Saved (${discord.webhook_masked}) — enter new URL to replace`
                  : "https://discord.com/api/webhooks/..."
              }
              className="w-full px-3 py-2 text-xs font-mono border border-gray-300 rounded-sm focus:outline-none focus:ring-1 focus:ring-slate-900"
              data-testid="discord-webhook-input"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Min Confidence
            </label>
            <input
              type="number"
              min={10}
              max={99}
              value={discord.min_confidence}
              onChange={(e) =>
                setDiscord({ ...discord, min_confidence: Number(e.target.value) })
              }
              className="w-full px-3 py-2 text-xs font-mono border border-gray-300 rounded-sm"
            />
          </div>

          <div className="md:col-span-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-xs text-gray-700">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={discord.enabled}
                  onChange={(e) => setDiscord({ ...discord, enabled: e.target.checked })}
                  className="accent-slate-900"
                />
                <span>Enabled</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={discord.events?.signals ?? true}
                  onChange={(e) =>
                    setDiscord({
                      ...discord,
                      events: { ...discord.events, signals: e.target.checked },
                    })
                  }
                  className="accent-slate-900"
                />
                <span>Signals</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={discord.events?.digest ?? true}
                  onChange={(e) =>
                    setDiscord({
                      ...discord,
                      events: { ...discord.events, digest: e.target.checked },
                    })
                  }
                  className="accent-slate-900"
                />
                <span>Digest</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingDiscord}
              className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 disabled:opacity-60 transition-colors"
              data-testid="discord-save-btn"
            >
              {savingDiscord ? "Saving…" : "Save Alerts"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
