import React, { useState } from "react";
import { X, ArrowUpRight, Check, CreditCard, CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { buyTopUpPack, upgradePlan } from "@/lib/api";

export default function UpgradeNudgeModal({ open, billing, onClose, onBillingUpdated }) {
  const [busy, setBusy] = useState(false);

  if (!open || !billing) return null;

  const isStarter = billing.plan === "starter";
  const daysUntilRenewal =
    typeof billing.daysUntilRenewal === "number"
      ? billing.daysUntilRenewal
      : Math.max(0, Math.ceil((new Date(billing.renewsAt).getTime() - Date.now()) / 86400000));

  const recommendUpgradeNow = isStarter && daysUntilRenewal >= 15;
  const hardStopActive = billing.creditRemainingUsd <= 0;

  // Cost math: Starter + 2 top-ups ($49.99 + $20 = $69.99 for $40 credit) vs repeated top-ups ($49.99 + $50 = $99.99)
  const projectedStarterTwoTopUps = (49.99 + 20).toFixed(2);
  const projectedStarterFiveTopUps = (49.99 + 50).toFixed(2);

  const handleBuyTopUp = async () => {
    setBusy(true);
    try {
      const res = await buyTopUpPack();
      onBillingUpdated(res.billing);
      toast.success("Added $10.00 AI API Top-Up Pack to your balance");
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Could not process top-up pack");
    } finally {
      setBusy(false);
    }
  };

  const handleUpgradeNow = async () => {
    setBusy(true);
    try {
      const res = await upgradePlan("pro", "now");
      onBillingUpdated(res.billing);
      toast.success("Upgraded to Pro Plan ($99.99/mo · $40.00 included AI credit)");
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Could not upgrade plan");
    } finally {
      setBusy(false);
    }
  };

  const handleScheduleNextRenewal = async () => {
    setBusy(true);
    try {
      const res = await upgradePlan("pro", "next_renewal");
      onBillingUpdated(res.billing);
      toast.success("Scheduled next renewal to Pro Plan ($99.99/mo)");
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Could not schedule plan switch");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-nudge-title"
      data-testid="upgrade-nudge-modal"
    >
      <div className="bg-white border border-gray-300 w-full max-w-2xl shadow-lg">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-gray-500">
              <CalendarClock className="w-3.5 h-3.5 text-slate-900" />
              <span>
                {daysUntilRenewal} day{daysUntilRenewal === 1 ? "" : "s"} until cycle renewal · Balance ${billing.creditRemainingUsd.toFixed(2)}
              </span>
            </div>
            <h2 id="upgrade-nudge-title" className="text-lg font-semibold text-gray-950 mt-1">
              {hardStopActive
                ? "AI API Credit Hard Stop Reached ($0.00)"
                : "Top-Up Pack vs. Pro Plan Comparison"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-800 transition-colors"
            aria-label="Close modal"
            data-testid="close-upgrade-nudge-btn"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Context Banner */}
        <div className="px-6 py-3 bg-gray-50 border-b border-gray-200 text-xs text-gray-700 leading-relaxed">
          {!isStarter ? (
            <span>
              You are currently on the <strong>Pro Plan ($99.99/mo · $40.00 included credit)</strong>. Add a $10.00 Top-Up Pack below if you need additional AI consensus calls this cycle.
            </span>
          ) : recommendUpgradeNow ? (
            <span>
              You still have <strong className="font-mono">{daysUntilRenewal} days</strong> left in your Starter billing cycle (≥ 15 days). Upgrading to Pro now doubles your included monthly AI credit to <strong>$40.00/mo</strong> and avoids repeated $10 top-ups.
            </span>
          ) : (
            <span>
              Your renewal is only <strong className="font-mono">{daysUntilRenewal} days</strong> away (&lt; 15 days). Grab a <strong>$10.00 Top-Up Pack</strong> now to finish this cycle, and optionally switch your next renewal to Pro ($99.99/mo).
            </span>
          )}
        </div>

        {/* Side-by-Side Comparison */}
        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Option A: Repeated $10 Top-Ups */}
          <div
            className={`p-4 border flex flex-col justify-between ${
              !recommendUpgradeNow
                ? "border-slate-900 bg-white"
                : "border-gray-200 bg-gray-50/60"
            }`}
            data-testid="nudge-option-topup"
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Pay-As-You-Go Top-Up
                </span>
                {!recommendUpgradeNow && isStarter && (
                  <span className="text-[11px] font-mono font-semibold text-slate-900">
                    Best for &lt;15d left
                  </span>
                )}
              </div>
              <div className="font-mono text-2xl font-bold text-gray-950 tabular-nums mt-1">
                $10.00 <span className="text-xs font-sans font-normal text-gray-500">per pack</span>
              </div>
              <ul className="mt-3 space-y-2 text-xs text-gray-600">
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-slate-700 shrink-0 mt-0.5" />
                  <span>Adds $10.00 AI API usage credit immediately</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-slate-700 shrink-0 mt-0.5" />
                  <span>Starter ($49.99) + 2 top-ups = ${projectedStarterTwoTopUps} ($40 credit)</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-slate-700 shrink-0 mt-0.5" />
                  <span>Hard stop still protects against surprise overages (${projectedStarterFiveTopUps} at 5 packs)</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleBuyTopUp}
              className={`mt-5 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-sm transition-colors disabled:opacity-60 ${
                !recommendUpgradeNow
                  ? "bg-slate-950 text-white hover:bg-slate-800"
                  : "border border-gray-300 bg-white text-gray-800 hover:bg-gray-100"
              }`}
              data-testid="confirm-topup-btn"
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>Buy $10.00 Top-Up Pack Now</span>
            </button>
          </div>

          {/* Option B: Pro Plan */}
          <div
            className={`p-4 border flex flex-col justify-between ${
              recommendUpgradeNow
                ? "border-slate-900 bg-white"
                : "border-gray-200 bg-gray-50/60"
            }`}
            data-testid="nudge-option-pro"
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                  Pro Plan
                </span>
                {recommendUpgradeNow && (
                  <span className="text-[11px] font-mono font-semibold text-emerald-700">
                    Recommended
                  </span>
                )}
              </div>
              <div className="font-mono text-2xl font-bold text-gray-950 tabular-nums mt-1">
                $99.99 <span className="text-xs font-sans font-normal text-gray-500">/ month</span>
              </div>
              <ul className="mt-3 space-y-2 text-xs text-gray-600">
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span><strong>$40.00/mo</strong> in included AI API usage credit (2× Starter)</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>Immediate +$20.00 credit headroom when upgrading mid-cycle</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  <span>Predictable monthly spend without repeated manual top-ups</span>
                </li>
              </ul>
            </div>

            {isStarter ? (
              <div className="mt-5 space-y-2">
                {recommendUpgradeNow ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleUpgradeNow}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-slate-950 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 transition-colors disabled:opacity-60"
                    data-testid="upgrade-pro-now-btn"
                  >
                    <span>Upgrade to Pro Now</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleScheduleNextRenewal}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 border border-slate-900 bg-white text-slate-950 text-xs font-semibold rounded-sm hover:bg-slate-50 transition-colors disabled:opacity-60"
                      data-testid="schedule-pro-renewal-btn"
                    >
                      <span>Switch my next renewal to Pro ($99.99/mo)</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleUpgradeNow}
                      className="w-full py-1.5 text-[11px] text-gray-500 hover:text-gray-900 transition-colors"
                    >
                      Or upgrade immediately instead
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="mt-5 py-2.5 px-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium text-center">
                Active Plan
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
