import { AlertTriangle } from "lucide-react";

export const DisclaimerBanner = () => (
  <div
    data-testid="disclaimer-banner"
    className="w-full bg-[#FEF3C7] border-b border-yellow-300 px-4 py-2 flex items-center gap-2 text-[#92400E]"
  >
    <AlertTriangle className="h-4 w-4 shrink-0" />
    <p className="text-xs sm:text-sm font-medium leading-tight">
      <span className="font-bold uppercase tracking-wide">Prediction engine — not financial advice.</span>{" "}
      Signals are model forecasts with known mixed live performance. Backtest before deploying. Copy signals into your own broker at your own risk.
    </p>
  </div>
);
