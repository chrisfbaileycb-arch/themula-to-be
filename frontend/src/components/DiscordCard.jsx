import { useState, useEffect } from "react";
import { getDiscord, saveDiscord, deleteDiscord, testDiscord } from "@/lib/api";
import { Loader2, MessageSquare, Send, Trash2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export const DiscordCard = () => {
  const [cfg, setCfg] = useState(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  const load = async () => {
    try { setCfg(await getDiscord()); } catch { /* ignore */ }
  };
  useEffect(() => { load(); }, []);

  const save = async (patch = {}) => {
    setBusy(true);
    try {
      const body = {
        webhook_url: url || undefined,
        enabled: patch.enabled ?? cfg?.enabled ?? true,
        events: patch.events ?? cfg?.events ?? { signals: true, digest: true },
        min_confidence: patch.min_confidence ?? cfg?.min_confidence ?? 60,
      };
      if (!cfg?.configured && !url) { toast.error("Paste a webhook URL first"); return; }
      await saveDiscord(body);
      setUrl("");
      toast.success("Discord settings saved");
      await load();
    } catch (e) { toast.error(e?.response?.data?.detail || "Save failed"); }
    finally { setBusy(false); }
  };

  const test = async () => {
    setTesting(true);
    try { await testDiscord(); toast.success("Test alert sent to your channel"); }
    catch (e) { toast.error(e?.response?.data?.detail || "Test failed"); }
    finally { setTesting(false); }
  };

  const remove = async () => { await deleteDiscord(); toast.info("Discord disconnected"); setCfg(null); load(); };

  if (!cfg) return null;
  const events = cfg.events || { signals: true, digest: true };

  return (
    <div data-testid="discord-card" className="border border-gray-200 bg-white mb-5">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#5865F2]" />
          <span className="font-semibold text-[#0F172A]">Discord alerts</span>
          {cfg.configured && cfg.enabled && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
        </div>
        <span className="text-[11px] text-gray-400">Push signals + daily digest to a channel</span>
      </div>

      <div className="p-4">
        {cfg.configured ? (
          <div className="flex items-center justify-between mb-3 text-xs">
            <span className="text-gray-500">Webhook</span>
            <span className="font-mono text-gray-700">{cfg.webhook_masked}</span>
          </div>
        ) : (
          <input
            data-testid="discord-webhook-input"
            type="password"
            placeholder="https://discord.com/api/webhooks/…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="w-full px-3 py-2 mb-3 text-sm bg-white border border-gray-200 rounded-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0F172A]"
          />
        )}

        <div className="flex flex-wrap items-center gap-4 mb-3 text-xs">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input data-testid="discord-enabled" type="checkbox" checked={cfg.enabled} onChange={(e) => save({ enabled: e.target.checked })} />
            Enabled
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={!!events.signals} onChange={(e) => save({ events: { ...events, signals: e.target.checked } })} />
            Signals
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={!!events.digest} onChange={(e) => save({ events: { ...events, digest: e.target.checked } })} />
            Daily digest
          </label>
          <span className="flex items-center gap-1.5">
            Min conf
            <select value={cfg.min_confidence} onChange={(e) => save({ min_confidence: Number(e.target.value) })}
              className="font-mono border border-gray-200 px-1.5 py-0.5 bg-white">
              {[0, 40, 50, 60, 70, 80].map((p) => <option key={p} value={p}>{p}%</option>)}
            </select>
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {!cfg.configured && (
            <button data-testid="discord-save" onClick={() => save()} disabled={busy}
              className="flex items-center gap-1.5 text-xs bg-[#5865F2] text-white px-3 py-1.5 hover:opacity-90 transition disabled:opacity-50">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MessageSquare className="h-3.5 w-3.5" />} Connect
            </button>
          )}
          {cfg.configured && (
            <>
              <button data-testid="discord-test" onClick={test} disabled={testing}
                className="flex items-center gap-1.5 text-xs bg-gray-100 hover:bg-gray-200 px-3 py-1.5 transition disabled:opacity-50">
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} Send test
              </button>
              <button data-testid="discord-remove" onClick={remove}
                className="flex items-center gap-1.5 text-xs text-red-600 hover:bg-red-50 px-3 py-1.5 transition">
                <Trash2 className="h-3.5 w-3.5" /> Disconnect
              </button>
            </>
          )}
        </div>
        <p className="text-[10px] text-gray-400 mt-2">Create a webhook in Discord: Server Settings → Integrations → Webhooks → New Webhook → Copy URL.</p>
      </div>
    </div>
  );
};
