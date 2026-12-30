import React from "react";
import { Play, Loader2, Lock } from "lucide-react";

export default function ForecastControls({
  params,
  onChange,
  models = [],
  onRun,
  loading = false,
}) {
  const update = (key, value) => onChange({ ...params, [key]: value });

  return (
    <div className="border-t border-gray-200 bg-gray-50/60 p-4" data-testid="forecast-controls">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-gray-500">
            Kronos Inference Parameters
          </h3>
        </div>
        <button
          type="button"
          onClick={onRun}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 active:scale-95 disabled:opacity-60 transition-colors whitespace-nowrap"
          data-testid="run-forecast-btn"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Running Forecast…</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" />
              <span>Run Forecast</span>
            </>
          )}
        </button>
      </div>

      {/* Model Selector */}
      {models.length > 0 && (
        <div className="mb-4">
          <div className="text-[11px] font-medium text-gray-600 mb-1.5">Foundation Model</div>
          <div className="grid grid-cols-3 gap-2">
            {models.map((m) => {
              const active = params.model === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  disabled={!m.enabled}
                  title={m.reason || `${m.name} (${m.params})`}
                  onClick={() => update("model", m.key)}
                  className={`flex items-center justify-between px-3 py-2 border text-left rounded-sm transition-colors ${
                    !m.enabled
                      ? "bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed"
                      : active
                        ? "bg-slate-900 border-slate-900 text-white"
                        : "bg-white border-gray-200 text-gray-800 hover:border-slate-400"
                  }`}
                  data-testid={`model-select-${m.key}`}
                >
                  <div>
                    <div className="text-xs font-semibold">{m.name}</div>
                    <div className={`text-[10px] font-mono ${active ? "text-slate-300" : "text-gray-500"}`}>
                      {m.params} · ctx {m.context}
                    </div>
                  </div>
                  {!m.enabled && <Lock className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Quantitative Sliders */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <label className="block">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="text-gray-600">Lookback</span>
            <span className="font-mono font-semibold text-gray-900 tabular-nums">
              {params.lookback} bars
            </span>
          </div>
          <input
            type="range"
            min={60}
            max={400}
            step={20}
            value={params.lookback}
            onChange={(e) => update("lookback", Number(e.target.value))}
            className="w-full accent-slate-900 cursor-pointer"
            data-testid="slider-lookback"
          />
        </label>

        <label className="block">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="text-gray-600">Horizon</span>
            <span className="font-mono font-semibold text-gray-900 tabular-nums">
              {params.pred_len} bars
            </span>
          </div>
          <input
            type="range"
            min={6}
            max={48}
            step={6}
            value={params.pred_len}
            onChange={(e) => update("pred_len", Number(e.target.value))}
            className="w-full accent-slate-900 cursor-pointer"
            data-testid="slider-horizon"
          />
        </label>

        <label className="block">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="text-gray-600">Temperature (T)</span>
            <span className="font-mono font-semibold text-gray-900 tabular-nums">
              T={params.T.toFixed(1)}
            </span>
          </div>
          <input
            type="range"
            min={0.4}
            max={1.6}
            step={0.1}
            value={params.T}
            onChange={(e) => update("T", Number(e.target.value))}
            className="w-full accent-slate-900 cursor-pointer"
            data-testid="slider-temperature"
          />
        </label>

        <label className="block">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="text-gray-600">Nucleus (top_p)</span>
            <span className="font-mono font-semibold text-gray-900 tabular-nums">
              p={params.top_p.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={1.0}
            step={0.05}
            value={params.top_p}
            onChange={(e) => update("top_p", Number(e.target.value))}
            className="w-full accent-slate-900 cursor-pointer"
            data-testid="slider-top-p"
          />
        </label>

        <label className="block">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="text-gray-600">Sample Paths</span>
            <span className="font-mono font-semibold text-gray-900 tabular-nums">
              n={params.sample_count}
            </span>
          </div>
          <input
            type="range"
            min={4}
            max={30}
            step={2}
            value={params.sample_count}
            onChange={(e) => update("sample_count", Number(e.target.value))}
            className="w-full accent-slate-900 cursor-pointer"
            data-testid="slider-samples"
          />
        </label>

        <label className="block">
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="text-gray-600">Signal Threshold</span>
            <span className="font-mono font-semibold text-gray-900 tabular-nums">
              ±{params.threshold_pct.toFixed(1)}%
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={5.0}
            step={0.5}
            value={params.threshold_pct}
            onChange={(e) => update("threshold_pct", Number(e.target.value))}
            className="w-full accent-slate-900 cursor-pointer"
            data-testid="slider-threshold"
          />
        </label>
      </div>
    </div>
  );
}
