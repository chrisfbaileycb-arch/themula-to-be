import { useEffect, useState, useCallback } from "react";
import "@/App.css";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { Activity, Cpu, Zap, LineChart, FlaskConical, Loader2, Radar, Newspaper, Bot, Plug } from "lucide-react";
import {
  getAssets, getModels, getCandles, postForecast, getWatchlist, addWatch, removeWatch,
} from "@/lib/api";
import { DisclaimerBanner } from "@/components/DisclaimerBanner";
import { AssetSelector } from "@/components/AssetSelector";
import { MoversStrip } from "@/components/MoversStrip";
import { AgentConsensusCard } from "@/components/AgentConsensusCard";
import { ForecastControls } from "@/components/ForecastControls";
import { Watchlist } from "@/components/Watchlist";
import { ForecastChart } from "@/components/ForecastChart";
import { SignalCard } from "@/components/SignalCard";
import { BacktestPanel } from "@/components/BacktestPanel";
import { ScanPanel } from "@/components/ScanPanel";
import { DigestPanel } from "@/components/DigestPanel";
import { BotPanel } from "@/components/BotPanel";
import { ConnectPanel } from "@/components/ConnectPanel";

const DEFAULT_PARAMS = {
  interval: "1h",
  lookback: 200,
  pred_len: 24,
  T: 1.0,
  top_p: 0.9,
  sample_count: 10,
  threshold_pct: 1.0,
  model: "mini",
};

function App() {
  const [assets, setAssets] = useState([]);
  const [intervals, setIntervals] = useState(["15m", "1h", "4h", "1d"]);
  const [symbol, setSymbol] = useState("BTC");
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [candles, setCandles] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [signal, setSignal] = useState(null);
  const [loadingCandles, setLoadingCandles] = useState(false);
  const [loadingForecast, setLoadingForecast] = useState(false);
  const [watch, setWatch] = useState([]);
  const [quotes, setQuotes] = useState({});
  const [extraAssets, setExtraAssets] = useState({});
  const [tab, setTab] = useState("chart");
  const [models, setModels] = useState([]);
  const [device, setDevice] = useState("cpu");

  const asset = assets.find((a) => a.symbol === symbol) || extraAssets[symbol];
  const activeModel = models.find((m) => m.key === params.model);

  useEffect(() => {
    getAssets().then((d) => {
      setAssets(d.assets);
      setIntervals(d.intervals);
    }).catch(() => toast.error("Failed to load assets"));
    getWatchlist().then((d) => setWatch(d.watchlist)).catch(() => {});
    getModels().then((d) => {
      setModels(d.models);
      setDevice(d.device);
      setParams((p) => ({ ...p, model: d.default }));
    }).catch(() => {});
  }, []);

  const loadCandles = useCallback(async () => {
    setLoadingCandles(true);
    setForecast(null);
    setSignal(null);
    try {
      const d = await getCandles(symbol, params.interval, Math.max(params.lookback, 200));
      setCandles(d.candles);
      const last = d.candles[d.candles.length - 1]?.close;
      setQuotes((q) => ({ ...q, [symbol]: last }));
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Failed to load candles");
      setCandles([]);
    } finally {
      setLoadingCandles(false);
    }
  }, [symbol, params.interval, params.lookback]);

  useEffect(() => { loadCandles(); }, [symbol, params.interval]); // eslint-disable-line

  const runForecast = async () => {
    setLoadingForecast(true);
    try {
      const d = await postForecast({ symbol, ...params });
      setForecast(d.forecast);
      setSignal(d.signal);
      setCandles(d.history);
      toast.success(`Kronos signal: ${d.signal.action} (${d.signal.confidence}% agreement)`);
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Forecast failed");
    } finally {
      setLoadingForecast(false);
    }
  };

  const onAddWatch = async () => {
    try {
      await addWatch(symbol, asset?.name);
      const d = await getWatchlist();
      setWatch(d.watchlist);
    } catch { toast.error("Could not add to watchlist"); }
  };
  const onRemoveWatch = async (s) => {
    await removeWatch(s);
    setWatch((w) => w.filter((i) => i.symbol !== s));
  };

  const onSelect = (s, meta) => {
    setSymbol(s);
    if (meta) setExtraAssets((m) => ({ ...m, [s]: meta }));
    setTab("chart");
  };
  const inWatch = watch.some((w) => w.symbol === symbol);

  return (
    <div className="App font-sans text-[#111827]">
      <Toaster position="top-right" />
      <DisclaimerBanner />

      {/* Header */}
      <header className="border-b border-gray-200 bg-white px-4 lg:px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 bg-[#0F172A] flex items-center justify-center">
            <Activity className="h-5 w-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight leading-none">MOOLA<span className="text-[#2563EB]">.</span></h1>
            <p className="text-[10px] uppercase tracking-[0.2em] text-gray-400 mt-0.5">The AI Trading Platform</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span className="hidden sm:flex items-center gap-1.5 text-xs font-mono text-gray-500">
            <Cpu className="h-3.5 w-3.5" /> {activeModel?.name || "Kronos-mini"} · {activeModel?.params || "4.1M"} · {device.toUpperCase()}
          </span>
          {asset && (
            <span className="flex items-center gap-2 border border-gray-200 px-3 py-1.5">
              <span className="font-mono text-sm font-semibold">{symbol}</span>
              <span className="font-mono text-sm text-gray-600">{quotes[symbol] != null ? (quotes[symbol] >= 1000 ? quotes[symbol].toLocaleString(undefined, { maximumFractionDigits: 0 }) : quotes[symbol].toFixed(2)) : "—"}</span>
            </span>
          )}
        </div>
      </header>

      <MoversStrip onSelect={onSelect} />

      {/* Body grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-px bg-gray-200">
        {/* Sidebar */}
        <aside className="lg:col-span-3 bg-[#FAFAFA] p-4 lg:p-5">
          <div className="text-xs font-semibold uppercase tracking-[0.15em] text-gray-500 mb-3">Instrument</div>
          <AssetSelector assets={assets} selected={symbol} onSelect={onSelect} />
          <ForecastControls params={params} setParams={setParams} intervals={intervals} models={models} />
          <button
            data-testid="run-forecast-btn"
            onClick={runForecast}
            disabled={loadingForecast || !candles.length}
            className="w-full mt-2 flex items-center justify-center gap-2 bg-[#2563EB] text-white py-3 text-sm font-semibold hover:bg-blue-700 active:scale-[0.98] transition-all duration-200 disabled:opacity-50"
          >
            {loadingForecast ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
            Run Kronos forecast
          </button>
          <Watchlist
            items={watch}
            quotes={quotes}
            selected={symbol}
            onSelect={onSelect}
            onRemove={onRemoveWatch}
            onAdd={onAddWatch}
            canAdd={!inWatch}
            assets={assets}
          />
        </aside>

        {/* Center */}
        <main className="lg:col-span-6 bg-white flex flex-col">
          <div className="flex border-b border-gray-200">
            <button
              data-testid="tab-chart"
              onClick={() => setTab("chart")}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 -mb-px transition-colors duration-200 ${tab === "chart" ? "border-[#0F172A] text-[#0F172A]" : "border-transparent text-gray-400 hover:text-gray-600"}`}
            >
              <LineChart className="h-4 w-4" /> Forecast
            </button>
            <button
              data-testid="tab-backtest"
              onClick={() => setTab("backtest")}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 -mb-px transition-colors duration-200 ${tab === "backtest" ? "border-[#0F172A] text-[#0F172A]" : "border-transparent text-gray-400 hover:text-gray-600"}`}
            >
              <FlaskConical className="h-4 w-4" /> Backtest
            </button>
            <button
              data-testid="tab-scan"
              onClick={() => setTab("scan")}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 -mb-px transition-colors duration-200 ${tab === "scan" ? "border-[#0F172A] text-[#0F172A]" : "border-transparent text-gray-400 hover:text-gray-600"}`}
            >
              <Radar className="h-4 w-4" /> Scan
            </button>
            <button
              data-testid="tab-digest"
              onClick={() => setTab("digest")}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 -mb-px transition-colors duration-200 ${tab === "digest" ? "border-[#0F172A] text-[#0F172A]" : "border-transparent text-gray-400 hover:text-gray-600"}`}
            >
              <Newspaper className="h-4 w-4" /> Digest
            </button>
            <button
              data-testid="tab-bot"
              onClick={() => setTab("bot")}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 -mb-px transition-colors duration-200 ${tab === "bot" ? "border-[#0F172A] text-[#0F172A]" : "border-transparent text-gray-400 hover:text-gray-600"}`}
            >
              <Bot className="h-4 w-4" /> Bot
            </button>
            <button
              data-testid="tab-connect"
              onClick={() => setTab("connect")}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 -mb-px transition-colors duration-200 ${tab === "connect" ? "border-[#0F172A] text-[#0F172A]" : "border-transparent text-gray-400 hover:text-gray-600"}`}
            >
              <Plug className="h-4 w-4" /> Connect
            </button>
          </div>

          {tab === "chart" ? (
            <div className="p-4 lg:p-5">
              <div className="flex items-baseline justify-between mb-3">
                <h2 className="text-xl font-medium tracking-tight">{asset?.name || symbol} <span className="font-mono text-sm text-gray-400">{symbol} · {params.interval}</span></h2>
              </div>
              <ForecastChart
                history={candles}
                forecast={forecast}
                signal={signal}
                interval={params.interval}
                loading={loadingCandles || loadingForecast}
                symbol={symbol}
              />
            </div>
          ) : tab === "backtest" ? (
            <BacktestPanel symbol={symbol} interval={params.interval} params={params} />
          ) : tab === "scan" ? (
            <ScanPanel watch={watch} assets={assets} params={params} onSelect={onSelect} />
          ) : tab === "digest" ? (
            <DigestPanel onSelect={onSelect} />
          ) : tab === "bot" ? (
            <BotPanel />
          ) : (
            <ConnectPanel />
          )}
        </main>

        {/* Signal panel */}
        <section className="lg:col-span-3 bg-white flex flex-col">
          <SignalCard symbol={symbol} interval={params.interval} signal={signal} params={params} />
          <AgentConsensusCard
            symbol={symbol}
            interval={params.interval}
            params={params}
            isIndex={asset?.type === "index" || asset?.group === "index"}
            assetName={asset?.name}
          />
        </section>
      </div>
    </div>
  );
}

export default App;
