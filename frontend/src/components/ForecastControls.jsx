import { Slider } from "@/components/ui/slider";

const Row = ({ label, value, children }) => (
  <div className="mb-4">
    <div className="flex items-center justify-between mb-2">
      <span className="text-xs font-semibold uppercase tracking-[0.15em] text-gray-500">{label}</span>
      <span className="font-mono text-sm font-semibold text-[#0F172A]">{value}</span>
    </div>
    {children}
  </div>
);

export const ForecastControls = ({ params, setParams, intervals }) => {
  const upd = (k, v) => setParams((p) => ({ ...p, [k]: v }));

  return (
    <div data-testid="forecast-controls" className="mt-2">
      <div className="mb-4">
        <span className="text-xs font-semibold uppercase tracking-[0.15em] text-gray-500 block mb-2">
          Interval
        </span>
        <div className="grid grid-cols-4 gap-1">
          {intervals.map((iv) => (
            <button
              key={iv}
              data-testid={`interval-${iv}`}
              onClick={() => upd("interval", iv)}
              className={`py-1.5 text-xs font-mono border transition-colors duration-200 ${
                params.interval === iv
                  ? "bg-[#0F172A] text-white border-[#0F172A]"
                  : "bg-white text-gray-600 border-gray-200 hover:bg-gray-100"
              }`}
            >
              {iv}
            </button>
          ))}
        </div>
      </div>

      <Row label="Lookback" value={`${params.lookback} bars`}>
        <Slider min={50} max={400} step={10} value={[params.lookback]} onValueChange={([v]) => upd("lookback", v)} data-testid="slider-lookback" />
      </Row>
      <Row label="Horizon" value={`${params.pred_len} bars`}>
        <Slider min={6} max={64} step={2} value={[params.pred_len]} onValueChange={([v]) => upd("pred_len", v)} data-testid="slider-horizon" />
      </Row>
      <Row label="Temperature T" value={params.T.toFixed(2)}>
        <Slider min={0.1} max={1.5} step={0.05} value={[params.T]} onValueChange={([v]) => upd("T", v)} data-testid="slider-temp" />
      </Row>
      <Row label="Top-p" value={params.top_p.toFixed(2)}>
        <Slider min={0.5} max={1.0} step={0.05} value={[params.top_p]} onValueChange={([v]) => upd("top_p", v)} data-testid="slider-topp" />
      </Row>
      <Row label="Sample paths" value={`n=${params.sample_count}`}>
        <Slider min={4} max={30} step={1} value={[params.sample_count]} onValueChange={([v]) => upd("sample_count", v)} data-testid="slider-samples" />
      </Row>
      <Row label="Signal threshold" value={`±${params.threshold_pct.toFixed(1)}%`}>
        <Slider min={0.2} max={5} step={0.1} value={[params.threshold_pct]} onValueChange={([v]) => upd("threshold_pct", v)} data-testid="slider-threshold" />
      </Row>
    </div>
  );
};
