import React, { useState, useEffect } from "react";
import {
  KeyRound,
  CheckCircle2,
  Trash2,
  Send,
  Bell,
  ExternalLink,
  ShieldCheck,
  Clock,
  FileCheck2,
  ClipboardCopy,
} from "lucide-react";
import { toast } from "sonner";
import {
  getExchanges,
  getConnections,
  saveConnection,
  deleteConnection,
  testConnection,
  setManualBrokerMode,
  getExecutionSchedule,
  getDiscord,
  saveDiscord,
  deleteDiscord,
  testDiscord,
} from "@/lib/api";

const MANUAL_BROKER_ID = "manual";

export default function ConnectPanel({ onConnectionsChanged, onManualBrokerChanged }) {
  const [exchanges, setExchanges] = useState([]);
  const [connections, setConnections] = useState([]);
  const [manualActive, setManualActive] = useState(false);
  const [dailySchedule, setDailySchedule] = useState(null);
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
      const [exRes, connRes, schedRes, discRes] = await Promise.all([
        getExchanges(),
        getConnections(),
        getExecutionSchedule(),
        getDiscord(),
      ]);
      setExchanges(exRes.exchanges || []);
      const conns = connRes.connections || [];
      setConnections(conns);
      const isManual = Boolean(connRes.manualBrokerMode);
      setManualActive(isManual);
      if (onConnectionsChanged) onConnectionsChanged(conns);
      if (onManualBrokerChanged) onManualBrokerChanged(isManual);
      setDailySchedule(schedRes.dailySchedule || null);
      setDiscord({
        ...discRes,
        events: {
          signals: discRes.events?.signals ?? true,
          digest: discRes.events?.digest ?? true,
        },
      });
    } catch {
      toast.error("Failed to load connection settings");
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const currentMeta = exchanges.find((e) => e.id === selectedEx);
  const existingConn = connections.find((c) => c.exchange === selectedEx);

  const handleToggleManualMode = async (enabled) => {
    setSavingEx(true);
    try {
      const res = await setManualBrokerMode(enabled);
      const nextVal = Boolean(res.manualBrokerMode);
      setManualActive(nextVal);
      if (onManualBrokerChanged) onManualBrokerChanged(nextVal);
      toast.success(
        nextVal
          ? "Manual / Any Broker mode active — one-click copy buttons enabled on Staged Trade Drafts"
          : "Disabled Manual / Any Broker mode",
      );
    } catch {
      toast.error("Could not update Manual Broker mode");
    } finally {
      setSavingEx(false);
    }
  };

  const handleSaveExchange = async (e) => {
    e.preventDefault();
    setSavingEx(true);
    try {
      await saveConnection(selectedEx, creds);
      setCreds({});
      toast.success(`Saved scoped ${currentMeta?.name || selectedEx} API keys`);
      await loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to save scoped API keys");
    } finally {
      setSavingEx(false);
    }
  };

  const handleTestExchange = async (exId) => {
    try {
      const res = await testConnection(exId);
      toast.success(res.message || "Scoped API key connection verified");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Connection test failed");
    }
  };

  const handleDeleteExchange = async (exId) => {
    try {
      await deleteConnection(exId);
      toast.success(`Removed ${exId} scoped API key`);
      await loadAll();
    } catch {
      toast.error("Failed to remove connection");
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
      {/* Execution Modes (Mode 1 Active vs Mode 2 Feature-Flagged Roadmap) */}
      <div className="border border-gray-200 bg-white">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-950">Execution Modes</h2>
          <p className="text-xs text-gray-500 mt-1">
            MOOLA never executes live orders without your review. Funds remain 100% in your own brokerage custody at all times.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-gray-200">
          {/* Mode 1: Active & Default */}
          <div className="p-6 bg-white" data-testid="execution-mode-1">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-slate-900" />
                <h3 className="text-sm font-semibold text-gray-950">
                  Mode 1 — Draft &amp; Verify (User Executes)
                </h3>
              </div>
              <span className="text-xs font-mono font-semibold text-emerald-700">
                DEFAULT · ACTIVE
              </span>
            </div>
            <p className="text-xs text-gray-600 leading-relaxed">
              After Kronos forecasting and 3-agent consensus, MOOLA builds a structured Order Ticket JSON (symbol, side, qty, orderType, limitPrice, stopLoss, takeProfit, rationale) as a{" "}
              <strong>Staged Trade Draft — Ready for Your Review</strong>. Submission or manual entry requires your explicit confirmation.
            </p>
          </div>

          {/* Mode 2: Feature-Flagged Future Roadmap */}
          <div className="p-6 bg-gray-50/70" data-testid="execution-mode-2">
            <div className="flex items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-4 h-4 text-gray-500 shrink-0" />
                <h3 className="text-sm font-semibold text-gray-700 truncate">
                  Mode 2 — Daily Batch Auto-Pilot
                </h3>
              </div>
              <span className="text-[11px] font-mono text-gray-500 whitespace-nowrap shrink-0">
                COMING SOON
              </span>
            </div>

            <label className="mt-3 flex items-center justify-between gap-3 p-3 border border-gray-200 bg-white opacity-75 cursor-not-allowed">
              <span className="text-xs font-medium text-gray-700">
                Daily Scheduled Mode (1x/day evaluation to minimize API cost)
              </span>
              <input
                type="checkbox"
                disabled
                checked={false}
                readOnly
                className="w-4 h-4 accent-slate-900 cursor-not-allowed"
                data-testid="daily-scheduled-mode-toggle"
              />
            </label>

            <p className="text-[11px] text-gray-500 mt-2.5 font-mono">
              Roadmap schema: frequency={dailySchedule?.frequency || "DAILY_1X"} · runAtUtc=
              {dailySchedule?.runAtUtc || "14:30"} · maxDailySpend=$
              {(dailySchedule?.maxDailyApiSpendUsd ?? 1.5).toFixed(2)} (no continuous polling)
            </p>
          </div>
        </div>
      </div>

      {/* Zero-Password Policy Callout */}
      <div className="border border-gray-200 bg-gray-50 px-5 py-3.5 flex items-center gap-3 text-xs text-gray-700">
        <ShieldCheck className="w-4 h-4 text-slate-900 shrink-0" />
        <span>
          <strong>Zero-Password Brokerage Policy:</strong> MOOLA never requests, accepts, or stores brokerage usernames or passwords. Use trade-scoped API keys for direct venues, or select <strong>Manual / Any Broker</strong> for zero-key copy/paste execution.
        </span>
      </div>

      {/* Broker & Exchange Connections Grid */}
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
                      Key Saved
                    </span>
                  )}
                </button>
              );
            })}

            {/* Fifth Option: Manual / Any Broker */}
            <button
              type="button"
              onClick={() => {
                setSelectedEx(MANUAL_BROKER_ID);
                setCreds({});
              }}
              className={`w-full px-5 py-3.5 text-left flex items-center justify-between gap-2 transition-colors ${
                selectedEx === MANUAL_BROKER_ID
                  ? "bg-slate-900 text-white"
                  : "bg-white hover:bg-gray-100 text-gray-900"
              }`}
              data-testid="exchange-tab-manual"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold leading-snug">
                  Manual / Any Broker (Schwab, E*TRADE, Fidelity, Edward Jones)
                </div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    selectedEx === MANUAL_BROKER_ID ? "text-slate-300" : "text-gray-500"
                  }`}
                >
                  No API keys · No passwords · Copy/paste ticket
                </div>
              </div>
              {manualActive && (
                <span
                  className={`text-[11px] font-mono shrink-0 ${
                    selectedEx === MANUAL_BROKER_ID ? "text-emerald-300" : "text-emerald-700"
                  }`}
                >
                  Active
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Venue Setup Form OR Manual / Any Broker Configuration */}
        <div className="lg:col-span-8 p-6">
          {selectedEx === MANUAL_BROKER_ID ? (
            <div className="space-y-5" data-testid="manual-broker-panel">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-base font-semibold text-gray-950">
                    Manual / Any Broker (Schwab, E*TRADE, Fidelity, Edward Jones)
                  </h3>
                  <p className="text-xs text-gray-500 mt-1">
                    Zero API keys and zero passwords required. Paste each staged order ticket field directly into your preferred brokerage app.
                  </p>
                </div>
                <ClipboardCopy className="w-5 h-5 text-slate-900 shrink-0" />
              </div>

              <div
                className={`p-4 border flex flex-wrap items-center justify-between gap-3 ${
                  manualActive
                    ? "bg-emerald-50/70 border-emerald-200"
                    : "bg-gray-50 border-gray-200"
                }`}
              >
                <div className="text-xs">
                  <div className="font-semibold text-gray-950 flex items-center gap-1.5">
                    {manualActive && <CheckCircle2 className="w-4 h-4 text-emerald-700" />}
                    <span>
                      {manualActive
                        ? "Manual / Any Broker Mode is Active"
                        : "Enable Manual / Any Broker Mode"}
                    </span>
                  </div>
                  <p className="text-gray-600 mt-1">
                    Configures Staged Trade Drafts to display clean one-click copy buttons for Symbol, Side, Quantity, Order Type, Limit Price, Stop-Loss, Take-Profit, and Rationale.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={savingEx}
                  onClick={() => handleToggleManualMode(!manualActive)}
                  className={`px-4 py-2 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap ${
                    manualActive
                      ? "border border-gray-300 bg-white text-gray-800 hover:bg-gray-100"
                      : "bg-slate-950 text-white hover:bg-slate-800"
                  }`}
                  data-testid="toggle-manual-broker-btn"
                >
                  {manualActive ? "Disable Manual Copy Layout" : "Use Manual / Any Broker"}
                </button>
              </div>

              <div className="pt-2 border-t border-gray-200">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-2">
                  How Manual Draft &amp; Verify Works
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-xs text-gray-600">
                  <li>Run a Kronos forecast and 3-agent research consensus on any stock, ETF, index, or crypto asset.</li>
                  <li>Inspect the pre-filled Staged Trade Draft and adjust Quantity, Limit Price, Stop-Loss, or Take-Profit if needed.</li>
                  <li>Use the one-click copy button next to each field to paste directly into Schwab, E*TRADE, Fidelity, Edward Jones, or any other broker.</li>
                  <li>Set your price alerts and stop-loss notifications directly inside your brokerage app.</li>
                </ol>
              </div>
            </div>
          ) : (
            currentMeta && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-semibold text-gray-900">{currentMeta.name}</h3>
                    <p className="text-xs text-gray-500">
                      {currentMeta.assets} · Scoped API key only (never brokerage login/password)
                    </p>
                  </div>
                  <a
                    href={currentMeta.docs_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                    data-testid={`exchange-portal-link-${currentMeta.id}`}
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
                        <span>Scoped API key stored on server (masked)</span>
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
                        Test Key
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
                        autoComplete="off"
                        value={creds[f.key] || ""}
                        onChange={(e) => setCreds({ ...creds, [f.key]: e.target.value })}
                        placeholder={`Paste ${f.label} (no account passwords)`}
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
                    {savingEx ? "Saving…" : `Save Scoped ${currentMeta.name} Key`}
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
            )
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
                Deliver research outputs and Daily Signal Digests directly into your Discord channel.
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
