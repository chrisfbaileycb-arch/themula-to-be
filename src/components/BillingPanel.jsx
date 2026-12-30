import React, { useState } from "react";
import { CreditCard, ArrowUpRight, ShieldCheck, Calendar } from "lucide-react";
import { toast } from "sonner";
import { upgradePlan, simulateBillingState } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

export default function BillingPanel({ billing, onBillingUpdated, onOpenTopUpNudge }) {
  const [busy, setBusy] = useState(false);

  if (!billing) {
    return (
      <div className="border border-gray-200 bg-white p-10 text-center text-xs font-mono text-gray-500">
        Loading subscription and API usage meter…
      </div>
    );
  }

  const totalPool = billing.includedCreditUsd + (billing.topUpCreditsAddedUsd || 0);
  const pctRemaining = totalPool > 0 ? Math.min(100, (billing.creditRemainingUsd / totalPool) * 100) : 0;
  const hardStopped = billing.creditRemainingUsd <= 0;

  const handlePlanChange = async (tier) => {
    setBusy(true);
    try {
      const res = await upgradePlan(tier, "now");
      onBillingUpdated(res.billing);
      toast.success(`Switched active plan to ${tier === "pro" ? "Pro ($99.99/mo)" : "Starter ($49.99/mo)"}`);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Plan update failed");
    } finally {
      setBusy(false);
    }
  };

  const handleCycleTest = async (payload, label) => {
    setBusy(true);
    try {
      const res = await simulateBillingState(payload);
      onBillingUpdated(res.billing);
      toast.success(label);
    } catch {
      toast.error("Could not update billing preview");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="billing-panel">
      {/* Active Subscription & API Usage Meter */}
      <div className="border border-gray-200 bg-white">
        <div className="p-6 border-b border-gray-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-gray-500">
              {billing.plan === "pro" ? "PRO PLAN · $99.99/MO" : "STARTER PLAN · $49.99/MO"} · Renews in {billing.daysUntilRenewal} days
            </div>
            <h2 className="text-lg font-semibold text-gray-950 mt-1">
              Metered AI API Usage &amp; Subscription
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Hard stop enforced at $0.00 remaining credit to prevent unexpected API bills. Local Kronos forecasts and backtests do not consume AI consensus credit.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenTopUpNudge}
              className="inline-flex items-center gap-2 px-4 py-2 bg-slate-950 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 transition-colors whitespace-nowrap"
              data-testid="billing-buy-topup-btn"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Buy $10.00 Top-Up Pack</span>
            </button>
          </div>
        </div>

        {/* Meter Bar & Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-gray-200 font-mono tabular-nums">
          <div className="p-5">
            <div className="text-xs font-sans text-gray-500">Remaining AI Credit</div>
            <div
              className={`text-2xl font-bold mt-1 ${
                hardStopped ? "text-red-600" : "text-gray-950"
              }`}
              data-testid="billing-credit-remaining"
            >
              ${billing.creditRemainingUsd.toFixed(2)}
            </div>
            <div className="text-[11px] font-sans text-gray-500 mt-1">
              {hardStopped ? "Hard stop active — top up or upgrade" : `of $${totalPool.toFixed(2)} available this cycle`}
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-sans text-gray-500">AI Spend Used</div>
            <div className="text-2xl font-bold text-gray-950 mt-1">
              ${billing.creditUsedUsd.toFixed(2)}
            </div>
            <div className="text-[11px] font-sans text-gray-500 mt-1">
              $0.50 per 3-agent research consensus call
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-sans text-gray-500">Days Until Renewal</div>
            <div className="text-2xl font-bold text-gray-950 mt-1" data-testid="billing-days-renewal">
              {billing.daysUntilRenewal}d
            </div>
            <div className="text-[11px] font-sans text-gray-500 mt-1">
              {billing.scheduledNextPlan === "pro"
                ? "Scheduled switch → Pro ($99.99/mo)"
                : `Renews ${new Date(billing.renewsAt).toLocaleDateString()}`}
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs font-sans text-gray-500">Top-Up Packs Added</div>
            <div className="text-2xl font-bold text-gray-950 mt-1">
              {billing.topUpCountThisCycle}
            </div>
            <div className="text-[11px] font-sans text-gray-500 mt-1">
              +${(billing.topUpCreditsAddedUsd || 0).toFixed(2)} added this cycle
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 bg-gray-50/70">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1.5">
            <span className="text-gray-600">Cycle AI Credit Meter</span>
            <span className={hardStopped ? "text-red-600 font-semibold" : "text-gray-800"}>
              {pctRemaining.toFixed(0)}% remaining
            </span>
          </div>
          <div className="h-2.5 bg-gray-200 w-full overflow-hidden">
            <div
              className={`h-full transition-all ${hardStopped ? "bg-red-600" : "bg-slate-900"}`}
              style={{ width: `${pctRemaining}%` }}
            />
          </div>
        </div>
      </div>

      {/* Two-Tier Plan Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div
          className={`border p-6 bg-white flex flex-col justify-between ${
            billing.plan === "starter" ? "border-slate-900" : "border-gray-200"
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-950">Starter Plan</h3>
              {billing.plan === "starter" && (
                <span className="text-xs font-mono font-semibold text-slate-900">Current Plan</span>
              )}
            </div>
            <div className="font-mono text-3xl font-bold text-gray-950 mt-2 tabular-nums">
              $49.99 <span className="text-xs font-sans font-normal text-gray-500">/ month</span>
            </div>
            <p className="text-xs text-gray-600 mt-2">
              For self-directed researchers running periodic Kronos forecasts and selective 3-agent trade drafts.
            </p>
            <div className="mt-4 pt-4 border-t border-gray-100 space-y-2 text-xs text-gray-700">
              <div>· $20.00/mo included AI API usage credit</div>
              <div>· Hard stop enforced at $0.00 (no surprise bills)</div>
              <div>· $10.00 Top-Up Packs available on demand</div>
              <div>· Full Kronos forecasting, backtesting, and Manual / Any Broker drafts</div>
            </div>
          </div>
          {billing.plan !== "starter" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handlePlanChange("starter")}
              className="mt-6 w-full py-2.5 px-4 border border-gray-300 text-xs font-semibold text-gray-800 rounded-sm hover:bg-gray-100 transition-colors"
            >
              Switch to Starter ($49.99/mo)
            </button>
          )}
        </div>

        <div
          className={`border p-6 bg-white flex flex-col justify-between ${
            billing.plan === "pro" ? "border-slate-900" : "border-gray-200"
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-950">Pro Plan</h3>
              {billing.plan === "pro" ? (
                <span className="text-xs font-mono font-semibold text-emerald-700">Current Plan</span>
              ) : billing.scheduledNextPlan === "pro" ? (
                <span className="text-xs font-mono text-blue-700">Scheduled Next Renewal</span>
              ) : null}
            </div>
            <div className="font-mono text-3xl font-bold text-gray-950 mt-2 tabular-nums">
              $99.99 <span className="text-xs font-sans font-normal text-gray-500">/ month</span>
            </div>
            <p className="text-xs text-gray-600 mt-2">
              For active multi-asset researchers running frequent Mixture-of-Agents reviews and staged trade drafts.
            </p>
            <div className="mt-4 pt-4 border-t border-gray-100 space-y-2 text-xs text-gray-700">
              <div>· $40.00/mo included AI API usage credit (2× Starter)</div>
              <div>· Hard stop protection with optional $10.00 Top-Up Packs</div>
              <div>· Priority access to upcoming Daily Scheduled Mode (1x/day)</div>
              <div>· Full Kronos forecasting, backtesting, and Manual / Any Broker drafts</div>
            </div>
          </div>
          {billing.plan !== "pro" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handlePlanChange("pro")}
              className="mt-6 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-950 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 transition-colors"
              data-testid="billing-upgrade-pro-btn"
            >
              <span>Upgrade to Pro ($99.99/mo)</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Billing Scenario Controls (for testing hard stop & renewal-aware nudge cleanly) */}
      <div className="border border-gray-200 bg-gray-50/70 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-gray-700">
          <Calendar className="w-4 h-4 text-gray-500 shrink-0" />
          <span>
            <strong>Renewal &amp; Hard-Stop Preview:</strong> Verify how the Smart Upgrade Nudge adapts to billing cycle timing and $0.00 credit limits.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleCycleTest({ daysUntilRenewal: 22 }, "Renewal window set to 22 days (≥ 15d)")}
            className="px-3 py-1.5 border border-gray-300 bg-white text-xs font-mono text-gray-800 rounded-sm hover:bg-gray-100 transition-colors"
            data-testid="preview-days-22"
          >
            Set 22d left
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleCycleTest({ daysUntilRenewal: 6 }, "Renewal window set to 6 days (< 15d)")}
            className="px-3 py-1.5 border border-gray-300 bg-white text-xs font-mono text-gray-800 rounded-sm hover:bg-gray-100 transition-colors"
            data-testid="preview-days-6"
          >
            Set 6d left
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleCycleTest({ creditRemainingUsd: 0 }, "Credit set to $0.00 — hard stop active")}
            className="px-3 py-1.5 border border-red-300 bg-white text-xs font-mono text-red-700 rounded-sm hover:bg-red-50 transition-colors"
            data-testid="preview-hard-stop"
          >
            Test $0.00 Hard Stop
          </button>
        </div>
      </div>

      {/* Metered AI Usage Ledger */}
      <div className="border border-gray-200 bg-white">
        <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-slate-800" />
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500">
              Metered AI Usage Ledger
            </h3>
          </div>
          <span className="text-xs font-mono text-gray-400">
            {(billing.usageLedger || []).length} events
          </span>
        </div>

        {(billing.usageLedger || []).length === 0 ? (
          <div className="p-6 text-xs text-gray-500">
            No metered LLM calls recorded yet. Running 3-agent consensus logs exact API usage here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                  <th className="py-2.5 px-4 font-semibold">Operation</th>
                  <th className="py-2.5 px-4 font-semibold">Symbol</th>
                  <th className="py-2.5 px-4 font-semibold text-right">API Spend</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-mono tabular-nums">
                {billing.usageLedger.map((entry) => (
                  <tr key={entry.id} className="hover:bg-gray-50">
                    <td className="py-2.5 px-4 text-gray-500">{formatDateTime(entry.createdAt)}</td>
                    <td className="py-2.5 px-4 font-sans text-gray-900">{entry.action}</td>
                    <td className="py-2.5 px-4 font-semibold text-gray-900">{entry.symbol}</td>
                    <td className="py-2.5 px-4 text-right text-red-600">-${entry.costUsd.toFixed(2)}</td>
                    <td className="py-2.5 px-4 text-right text-gray-900">
                      ${entry.balanceAfterUsd.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
