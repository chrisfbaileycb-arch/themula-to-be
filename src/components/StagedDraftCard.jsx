import React, { useState, useEffect } from "react";
import { FileCheck2, Copy, Check, Code2, XCircle, Send, Info } from "lucide-react";
import { toast } from "sonner";
import { confirmDraft, dismissDraft } from "@/lib/api";
import { formatCurrency, signalColorClass } from "@/lib/format";

export default function StagedDraftCard({
  draft,
  connections = [],
  manualBrokerMode = false,
  onUpdated,
  compact = false,
}) {
  const [qty, setQty] = useState(draft?.qty ?? 1);
  const [orderType, setOrderType] = useState(draft?.orderType || "LIMIT");
  const [limitPrice, setLimitPrice] = useState(draft?.limitPrice ?? 0);
  const [stopLoss, setStopLoss] = useState(draft?.stopLoss ?? 0);
  const [takeProfit, setTakeProfit] = useState(draft?.takeProfit ?? 0);
  const [selectedBroker, setSelectedBroker] = useState(
    draft?.brokerExchange || connections[0]?.exchange || "",
  );
  const [confirmedCheck, setConfirmedCheck] = useState(false);
  const [showJson, setShowJson] = useState(false);
  const [copiedField, setCopiedField] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!draft) return;
    setQty(draft.qty);
    setOrderType(draft.orderType || "LIMIT");
    setLimitPrice(draft.limitPrice);
    setStopLoss(draft.stopLoss);
    setTakeProfit(draft.takeProfit);
    setConfirmedCheck(false);
    if (!selectedBroker && connections.length > 0) {
      setSelectedBroker(connections[0].exchange);
    }
  }, [draft?.id, connections]);

  if (!draft) return null;

  const ticketJson = {
    symbol: draft.symbol,
    side: draft.side,
    qty: Number(qty),
    orderType,
    limitPrice: Number(limitPrice),
    stopLoss: Number(stopLoss),
    takeProfit: Number(takeProfit),
    rationale: draft.rationale,
  };

  const copyValue = async (fieldKey, label, value) => {
    try {
      await navigator.clipboard.writeText(String(value));
      setCopiedField(fieldKey);
      toast.success(`Copied ${label}`);
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      toast.error("Unable to access clipboard");
    }
  };

  const handleApprove = async (mode) => {
    if (!confirmedCheck) {
      toast.error("Please check the confirmation box before approving execution");
      return;
    }
    setBusy(true);
    try {
      const res = await confirmDraft(draft.id, {
        confirmed: true,
        mode,
        exchange: mode === "broker" ? selectedBroker : undefined,
        qty: Number(qty),
        orderType,
        limitPrice: Number(limitPrice),
        stopLoss: Number(stopLoss),
        takeProfit: Number(takeProfit),
      });
      toast.success(res.message || "Staged trade draft confirmed");
      if (onUpdated) onUpdated(res.draft);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Could not confirm staged trade draft");
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = async () => {
    setBusy(true);
    try {
      const res = await dismissDraft(draft.id);
      toast.success("Draft dismissed");
      if (onUpdated) onUpdated(res.draft);
    } catch {
      toast.error("Failed to dismiss draft");
    } finally {
      setBusy(false);
    }
  };

  const isClosed = draft.status !== "staged";
  const hasBroker = connections.length > 0 && !manualBrokerMode;

  const manualFields = [
    { key: "symbol", label: "Symbol", value: draft.symbol },
    { key: "side", label: "Side", value: draft.side },
    { key: "qty", label: "Quantity", value: String(qty) },
    { key: "orderType", label: "Order Type", value: orderType },
    { key: "limitPrice", label: "Limit Price", value: String(limitPrice) },
    { key: "stopLoss", label: "Stop-Loss", value: String(stopLoss) },
    { key: "takeProfit", label: "Take-Profit", value: String(takeProfit) },
    { key: "rationale", label: "Rationale", value: draft.rationale },
  ];

  return (
    <div
      className={`border border-slate-300 bg-white ${compact ? "p-4" : "p-5"}`}
      data-testid={`staged-draft-card-${draft.symbol}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <FileCheck2 className="w-4 h-4 text-slate-900 shrink-0" />
          <div>
            <h3 className="text-xs font-semibold text-gray-950">
              Staged Trade Draft — Ready for Your Review
            </h3>
            <p className="text-[11px] text-gray-500">
              {manualBrokerMode
                ? "Manual / Any Broker · Copy each field into your brokerage app"
                : "Mode 1: Draft & Verify — User Executes (no auto-execution)"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowJson((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 border border-gray-200 text-[11px] font-mono text-gray-700 hover:bg-gray-100 rounded-sm transition-colors"
            data-testid="toggle-draft-json-btn"
          >
            <Code2 className="w-3 h-3" />
            <span>{showJson ? "Hide JSON" : "JSON"}</span>
          </button>
          <button
            type="button"
            onClick={() => copyValue("json", "Order Ticket JSON", JSON.stringify(ticketJson, null, 2))}
            className="inline-flex items-center gap-1 px-2 py-1 border border-gray-200 text-[11px] font-mono text-gray-700 hover:bg-gray-100 rounded-sm transition-colors"
            data-testid="copy-draft-json-btn"
          >
            {copiedField === "json" ? (
              <Check className="w-3 h-3 text-emerald-700" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span>{copiedField === "json" ? "Copied" : "Copy JSON"}</span>
          </button>
        </div>
      </div>

      {/* Ticket Summary */}
      <div className="mt-3 flex items-baseline justify-between font-mono tabular-nums">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-bold text-gray-950">{draft.symbol}</span>
          <span className={`text-sm font-bold ${signalColorClass(draft.side)}`}>{draft.side}</span>
        </div>
        <span className="text-[11px] text-gray-500">
          Status:{" "}
          <strong className="text-gray-900 uppercase">
            {draft.status.replace("_", " ")}
          </strong>
        </span>
      </div>

      {/* Editable Order Parameters */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-3 text-xs">
        <label className="block">
          <span className="text-[11px] text-gray-500">Quantity</span>
          <input
            type="number"
            step="any"
            disabled={isClosed}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="mt-0.5 w-full px-2.5 py-1.5 font-mono text-xs border border-gray-300 rounded-sm bg-white disabled:bg-gray-50"
          />
        </label>

        <label className="block">
          <span className="text-[11px] text-gray-500">Order Type</span>
          <select
            disabled={isClosed}
            value={orderType}
            onChange={(e) => setOrderType(e.target.value)}
            className="mt-0.5 w-full px-2.5 py-1.5 font-mono text-xs border border-gray-300 rounded-sm bg-white disabled:bg-gray-50"
          >
            <option value="LIMIT">LIMIT</option>
            <option value="MARKET">MARKET</option>
          </select>
        </label>

        <label className="block">
          <span className="text-[11px] text-gray-500">Limit Price</span>
          <input
            type="number"
            step="any"
            disabled={isClosed || orderType === "MARKET"}
            value={limitPrice}
            onChange={(e) => setLimitPrice(e.target.value)}
            className="mt-0.5 w-full px-2.5 py-1.5 font-mono text-xs border border-gray-300 rounded-sm bg-white disabled:bg-gray-50"
          />
        </label>

        <label className="block">
          <span className="text-[11px] text-gray-500">Stop-Loss</span>
          <input
            type="number"
            step="any"
            disabled={isClosed}
            value={stopLoss}
            onChange={(e) => setStopLoss(e.target.value)}
            className="mt-0.5 w-full px-2.5 py-1.5 font-mono text-xs border border-gray-300 rounded-sm bg-white disabled:bg-gray-50"
          />
        </label>

        <label className="block">
          <span className="text-[11px] text-gray-500">Take-Profit</span>
          <input
            type="number"
            step="any"
            disabled={isClosed}
            value={takeProfit}
            onChange={(e) => setTakeProfit(e.target.value)}
            className="mt-0.5 w-full px-2.5 py-1.5 font-mono text-xs border border-gray-300 rounded-sm bg-white disabled:bg-gray-50"
          />
        </label>

        <div className="flex flex-col justify-end">
          <span className="text-[11px] text-gray-500">Est. Notional</span>
          <div className="py-1.5 font-mono text-xs font-semibold text-gray-900 tabular-nums">
            {formatCurrency(Number(qty || 0) * Number(limitPrice || 0))}
          </div>
        </div>
      </div>

      {/* One-Click Field Copy Strip (Highlighted in Manual / Any Broker Mode) */}
      {manualBrokerMode ? (
        <div
          className="mt-3.5 border border-gray-200 bg-gray-50/70 divide-y divide-gray-200"
          data-testid="manual-broker-copy-fields"
        >
          <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-gray-500 bg-white">
            One-Click Copy Fields (Schwab, E*TRADE, Fidelity, Edward Jones)
          </div>
          {manualFields.map((field) => {
            const isCopied = copiedField === field.key;
            return (
              <div
                key={field.key}
                className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="text-[11px] text-gray-500 mr-2">{field.label}:</span>
                  <span
                    className={
                      field.key === "rationale"
                        ? "text-gray-800 break-words"
                        : "font-mono font-semibold text-gray-950"
                    }
                  >
                    {field.value}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => copyValue(field.key, field.label, field.value)}
                  className="inline-flex items-center gap-1 px-2 py-1 border border-gray-300 bg-white text-[11px] font-medium text-gray-800 hover:bg-slate-900 hover:text-white hover:border-slate-900 rounded-sm transition-colors shrink-0"
                  data-testid={`copy-field-${field.key}`}
                >
                  {isCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{isCopied ? "Copied" : "Copy"}</span>
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-3 text-xs text-gray-600 leading-relaxed bg-gray-50 border border-gray-100 p-2.5">
          <strong className="text-gray-800">Research rationale:</strong> {draft.rationale}
        </p>
      )}

      {/* Brokerage Alert Helper Note */}
      <div
        className="mt-3 flex items-start gap-2 text-[11px] text-gray-600 bg-gray-50 border border-gray-200 px-2.5 py-2"
        data-testid="brokerage-alert-note"
      >
        <Info className="w-3.5 h-3.5 text-gray-500 shrink-0 mt-0.5" />
        <span>Set your price alerts and stop-loss notifications directly inside your brokerage app.</span>
      </div>

      {/* Structured Order Ticket JSON preview */}
      {showJson && (
        <pre
          className="mt-3 p-3 bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto"
          data-testid="draft-json-preview"
        >
          {JSON.stringify(ticketJson, null, 2)}
        </pre>
      )}

      {/* Explicit User Confirmation Gate */}
      {!isClosed ? (
        <div className="mt-3.5 pt-3.5 border-t border-gray-200 space-y-3">
          {hasBroker && (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-gray-600">Scoped Brokerage API Key:</span>
              <select
                value={selectedBroker}
                onChange={(e) => setSelectedBroker(e.target.value)}
                className="px-2.5 py-1 font-mono text-xs border border-gray-300 bg-white rounded-sm"
              >
                {connections.map((c) => (
                  <option key={c.exchange} value={c.exchange}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <label className="flex items-start gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={confirmedCheck}
              onChange={(e) => setConfirmedCheck(e.target.checked)}
              className="mt-0.5 accent-slate-900"
              data-testid="draft-confirm-checkbox"
            />
            <span className="text-[11px] text-gray-700 leading-snug">
              I have reviewed this staged trade draft and approve submitting/recording this order at my own discretion.
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            {hasBroker ? (
              <button
                type="button"
                disabled={busy || !confirmedCheck}
                onClick={() => handleApprove("broker")}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-slate-950 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
                data-testid="submit-broker-draft-btn"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit via {selectedBroker} API Key</span>
              </button>
            ) : null}

            <button
              type="button"
              disabled={busy || !confirmedCheck}
              onClick={() => handleApprove("paper")}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-sm transition-colors disabled:opacity-40 whitespace-nowrap ${
                hasBroker
                  ? "border border-gray-300 bg-white text-gray-800 hover:bg-gray-100"
                  : "bg-slate-950 text-white hover:bg-slate-800"
              }`}
              data-testid="approve-paper-draft-btn"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{manualBrokerMode ? "Mark Manual Ticket Reviewed" : "Approve in Paper Mode"}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleDismiss}
              className="p-2 border border-gray-200 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-sm transition-colors"
              title="Dismiss draft"
              aria-label="Dismiss staged trade draft"
            >
              <XCircle className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 pt-3 border-t border-gray-100 text-[11px] font-mono text-gray-600">
          {draft.status === "submitted_broker"
            ? `User-approved execution sent via scoped ${draft.brokerExchange} key.`
            : draft.status === "approved_paper"
              ? "Approved for Paper / manual brokerage entry."
              : "Draft dismissed by user."}
        </div>
      )}
    </div>
  );
}
