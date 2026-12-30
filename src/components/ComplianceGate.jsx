import React, { useState } from "react";
import { ShieldAlert, CheckSquare } from "lucide-react";

const STORAGE_KEY = "moola_self_directed_ack_v1";

export function hasAcceptedCompliance() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "accepted";
  } catch {
    return false;
  }
}

export function ComplianceGateModal({ open, onAccept }) {
  const [checked, setChecked] = useState(false);

  if (!open) return null;

  const handleConfirm = () => {
    if (!checked) return;
    try {
      localStorage.setItem(STORAGE_KEY, "accepted");
    } catch {
      // ignore storage errors
    }
    onAccept();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compliance-gate-title"
      data-testid="compliance-gate-modal"
    >
      <div className="bg-white border border-gray-300 w-full max-w-xl shadow-xl">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center gap-2.5">
          <ShieldAlert className="w-5 h-5 text-slate-900 shrink-0" />
          <div>
            <h2 id="compliance-gate-title" className="text-base font-semibold text-gray-950">
              Self-Directed Research &amp; Risk Acknowledgment
            </h2>
            <p className="text-xs text-gray-500">
              One-time plain-English confirmation before using MOOLA analytics
            </p>
          </div>
        </div>

        <div className="p-6 space-y-4 text-xs text-gray-700 leading-relaxed">
          <p className="text-gray-900 font-medium">
            Before accessing Kronos research outputs and staged trade drafts, please review and acknowledge the following:
          </p>

          <ul className="space-y-3 border border-gray-200 bg-gray-50/70 p-4">
            <li className="flex items-start gap-2.5">
              <span className="font-mono font-bold text-slate-900">1.</span>
              <span>
                <strong>Software Analytics Tool Only:</strong> MOOLA is a self-directed software analytics and research platform—not a registered broker-dealer, investment advisor, or fiduciary.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-mono font-bold text-slate-900">2.</span>
              <span>
                <strong>Risk of Loss:</strong> No profits, returns, or live performance outcomes are guaranteed. Trading equities, ETFs, and digital assets involves substantial risk of loss of principal.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="font-mono font-bold text-slate-900">3.</span>
              <span>
                <strong>100% User Custody &amp; Discretion:</strong> You retain full custody of your funds in your own brokerage account. All staged trade drafts require your explicit review and user-approved execution.
              </span>
            </li>
          </ul>

          <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 accent-slate-900 w-4 h-4"
              data-testid="compliance-ack-checkbox"
            />
            <span className="text-xs text-gray-900 font-medium">
              I understand that MOOLA provides self-directed research outputs and staged trade drafts only, and that I am solely responsible for my own investment decisions.
            </span>
          </label>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex items-center justify-end">
          <button
            type="button"
            disabled={!checked}
            onClick={handleConfirm}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-950 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 disabled:opacity-40 transition-colors"
            data-testid="compliance-ack-submit"
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>Acknowledge &amp; Enter Platform</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function ComplianceFooter() {
  return (
    <footer
      className="bg-white border-t border-gray-200 px-4 lg:px-6 py-3.5 text-[11px] text-gray-500 leading-relaxed"
      data-testid="compliance-footer"
    >
      <div className="max-w-screen-2xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <p>
          <strong className="text-gray-700 font-semibold">MOOLA Self-Directed Analytics:</strong>{" "}
          This platform is a self-directed software analytics tool, not a registered broker-dealer or investment advisor. No profits or performance are guaranteed; investing involves risk of loss of principal. You retain 100% custody of your funds in your own brokerage account and execute trades solely at your own discretion via staged trade drafts and user-approved execution.
        </p>
        <span className="font-mono text-[10px] text-gray-400 whitespace-nowrap shrink-0">
          Zero-Password Scoped API Key Architecture
        </span>
      </div>
    </footer>
  );
}
