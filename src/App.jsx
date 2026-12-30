import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Toaster, toast } from "sonner";
import {
  AlertTriangle,
  Star,
  CandlestickChart,
  LineChart,
  Play,
  Loader2,
} from "lucide-react";
import {
  getAssets,
  getMovers,
  getModels,
  getCandles,
  postForecast,
  getWatchlist,
  addWatch,
  removeWatch,
} from "@/lib/api";
import { formatCurrency, formatPct } from "@/lib/format";
import MoversStrip from "@/components/MoversStrip";
import AssetSelector from "@/components/AssetSelector";
import WatchlistPanel from "@/components/WatchlistPanel";
import ForecastChart from "@/components/ForecastChart";
import ForecastControls from "@/components/ForecastControls";
import SignalCard from "@/components/SignalCard";
import AgentConsensusCard from "@/components/AgentConsensusCard";
import BacktestPanel from "@/components/BacktestPanel";
import ScanPanel from "@/components/ScanPanel";
import DigestPanel from "@/components/DigestPanel";
import BotPanel from "@/components/BotPanel";
import ConnectPanel from "@/components/ConnectPanel";

const TABS = [
  { key: "chart", label: "Chart" },
  { key: "backtest", label: "Backtest" },
  { key: "scan", label: "Scan" },
  { key: "digest", label: "Digest" },
  { key: "bot", label: "Bot" },
  { key: "connect", label: "Connect" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("chart");
  const [assets, setAssets] = useState([]);
  const [intervals, setIntervals] = useState(["15m", "1h", "4h", "1d"]);
  const [models, setModels] = useState([]);
  const [movers, setMovers] = useState([]);
  const [watchlist, setWatchlist] = useState([]);

  const [selectedSymbol, setSelectedSymbol] = useState("BTC");
  const [interval, setIntervalValue] = useState("1h");
  const [chartMode, setChartMode] = useState("candles");

  const [params, setParams] = useState({
    model: "mini",
    lookback: 200,
    pred_len: 24,
    T: 1.0,
    top_p: 0.9,
    sample_count: 10,
    threshold_pct: 1.0,
  });

  const [candles, setCandles] = useState([]);
  const [candlesLoading, setCandlesLoading] = useState(false);
  const [forecastData, setForecastData] = useState(null);
  const [forecastLoading, setForecastLoading] = useState(false);

  // Bootstrap metadata: assets, models, watchlist, movers
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [assetsRes, modelsRes, watchRes, moversRes] = await Promise.all([
          getAssets(),
          getModels(),
          getWatchlist(),
          getMovers(),
        ]);
        if (!mounted) return;
        setAssets(assetsRes.assets || []);
        if (assetsRes.intervals?.length) setIntervals(assetsRes.intervals);
        setModels(modelsRes.models || []);
        if (modelsRes.default) {
          setParams((p) => ({ ...p, model: modelsRes.default }));
        }
        setWatchlist(watchRes.watchlist || []);
        setMovers(moversRes.movers || []);
      } catch {
        if (mounted) toast.error("Failed to initialize market metadata");
      }
    })();

    const moversTimer = setInterval(async () => {
      try {
        const res = await getMovers();
        if (mounted) setMovers(res.movers || []);
      } catch {
        // silent background refresh
      }
    }, 300_000);

    return () => {
      mounted = false;
      clearInterval(moversTimer);
    };
  }, []);

  const runForecastFor = useCallback(
    async (sym, iv, customParams) => {
      const p = customParams || params;
      setForecastLoading(true);
      try {
        const res = await postForecast({
          symbol: sym,
          interval: iv,
          lookback: p.lookback,
          pred_len: p.pred_len,
          T: p.T,
          top_p: p.top_p,
          sample_count: p.sample_count,
          threshold_pct: p.threshold_pct,
          model: p.model,
        });
        setForecastData(res);
      } catch (err) {
        toast.error(err?.response?.data?.detail || `Forecast failed for ${sym}`);
      } finally {
        setForecastLoading(false);
      }
    },
    [params],
  );

  // Fetch candles and auto-run forecast whenever symbol or interval changes
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setCandlesLoading(true);
      setForecastData(null);
      try {
        const res = await getCandles(selectedSymbol, interval, 300);
        if (!cancelled) {
          setCandles(res.candles || []);
        }
      } catch {
        if (!cancelled) {
          setCandles([]);
          toast.error(`Unable to fetch market data for ${selectedSymbol}`);
        }
      } finally {
        if (!cancelled) setCandlesLoading(false);
      }
      if (!cancelled) {
        runForecastFor(selectedSymbol, interval);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedSymbol, interval]);

  const currentAsset = useMemo(() => {
    return (
      assets.find((a) => a.symbol === selectedSymbol) || {
        symbol: selectedSymbol,
        name: selectedSymbol,
        type: "stock",
      }
    );
  }, [assets, selectedSymbol]);

  const isWatched = useMemo(
    () => watchlist.some((w) => w.symbol === selectedSymbol),
    [watchlist, selectedSymbol],
  );

  const toggleWatchlist = async () => {
    try {
      if (isWatched) {
        await removeWatch(selectedSymbol);
        setWatchlist((prev) => prev.filter((w) => w.symbol !== selectedSymbol));
        toast.success(`Removed ${selectedSymbol} from watchlist`);
      } else {
        const res = await addWatch(selectedSymbol, currentAsset.name);
        if (res.status !== "exists") {
          setWatchlist((prev) => [
            ...prev,
            {
              id: res.id || selectedSymbol,
              symbol: selectedSymbol,
              name: currentAsset.name,
              type: currentAsset.type,
            },
          ]);
        }
        toast.success(`Pinned ${selectedSymbol} to watchlist`);
      }
    } catch {
      toast.error("Failed to update watchlist");
    }
  };

  const handleRemoveWatch = async (sym) => {
    try {
      await removeWatch(sym);
      setWatchlist((prev) => prev.filter((w) => w.symbol !== sym));
    } catch {
      toast.error("Failed to remove symbol");
    }
  };

  const handleSelectSymbol = (sym) => {
    setSelectedSymbol(sym);
  };

  const handleOpenChartFromPanel = (sym) => {
    setSelectedSymbol(sym);
    setActiveTab("chart");
  };

  const latestCandle = candles[candles.length - 1];
  const prevCandle = candles.length > 24 ? candles[candles.length - 25] : candles[0];
  const livePrice = forecastData?.signal?.current_price ?? latestCandle?.close ?? null;
  const priceChange24h =
    livePrice && prevCandle?.close
      ? ((livePrice - prevCandle.close) / prevCandle.close) * 100
      : null;

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      <Toaster position="bottom-right" richColors />

      {/* Prominent Risk Disclaimer Banner */}
      <div
        className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-1.5 text-xs flex items-center justify-center gap-2"
        data-testid="disclaimer-banner"
      >
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-700" />
        <span className="font-medium">
          Not financial advice · Mixed live performance · Research &amp; paper-trading signal terminal
        </span>
      </div>

      {/* Top Navigation Bar (3-Zone Contract) */}
      <header className="bg-white border-b border-gray-200 px-4 lg:px-6 h-14 flex items-center justify-between gap-8 sticky top-0 z-30">
        <button
          type="button"
          onClick={() => setActiveTab("chart")}
          className="text-lg font-extrabold tracking-tight text-slate-950 whitespace-nowrap shrink-0"
          data-testid="brand-logo"
        >
          MOOLA
        </button>

        <nav
          className="flex items-center gap-5 lg:gap-7 overflow-x-auto h-full"
          aria-label="Primary navigation"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`h-full inline-flex items-center text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  active
                    ? "border-slate-950 text-slate-950 font-semibold"
                    : "border-transparent text-gray-500 hover:text-gray-900"
                }`}
                data-testid={`nav-tab-${tab.key}`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab("chart");
              runForecastFor(selectedSymbol, interval);
            }}
            disabled={forecastLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-950 text-white text-xs font-semibold rounded-sm hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            data-testid="header-run-forecast-btn"
          >
            {forecastLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>Run Forecast</span>
          </button>
        </div>
      </header>

      {/* Live 24h Movers Ticker */}
      <MoversStrip
        movers={movers}
        selectedSymbol={selectedSymbol}
        onSelect={(sym) => {
          setSelectedSymbol(sym);
          if (activeTab !== "chart" && activeTab !== "backtest") {
            setActiveTab("chart");
          }
        }}
      />

      {/* Main Content Workspace */}
      <main className="flex-1 bg-gray-50/40 p-4 lg:p-6">
        {activeTab === "chart" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
            {/* Left Sidebar: Instrument Selector & Watchlist */}
            <aside className="col-span-1 lg:col-span-3 border border-gray-200 bg-white flex flex-col">
              <AssetSelector
                assets={assets}
                selectedSymbol={selectedSymbol}
                onSelect={handleSelectSymbol}
              />
              <WatchlistPanel
                watchlist={watchlist}
                assets={assets}
                movers={movers}
                selectedSymbol={selectedSymbol}
                onSelect={handleSelectSymbol}
                onRemove={handleRemoveWatch}
              />
            </aside>

            {/* Center Panel: Instrument Header, Kronos Chart & Controls */}
            <section className="col-span-1 lg:col-span-6 border border-gray-200 bg-white flex flex-col">
              {/* Instrument Toolbar */}
              <div className="px-4 py-3.5 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-baseline gap-3 min-w-0">
                  <div className="flex items-center gap-2">
                    <h1
                      className="font-mono text-xl font-bold tracking-tight text-gray-950"
                      data-testid="active-symbol"
                    >
                      {selectedSymbol}
                    </h1>
                    <button
                      type="button"
                      onClick={toggleWatchlist}
                      className={`p-1 rounded-sm transition-colors ${
                        isWatched
                          ? "text-amber-500 hover:text-amber-600"
                          : "text-gray-400 hover:text-gray-700"
                      }`}
                      title={isWatched ? "Remove from watchlist" : "Add to watchlist"}
                      data-testid="toggle-watchlist-btn"
                    >
                      <Star className="w-4 h-4" fill={isWatched ? "currentColor" : "none"} />
                    </button>
                  </div>
                  <span className="text-xs text-gray-500 truncate">{currentAsset.name}</span>
                  {livePrice !== null && (
                    <div className="flex items-baseline gap-2 font-mono tabular-nums">
                      <span className="text-base font-semibold text-gray-950">
                        {formatCurrency(livePrice)}
                      </span>
                      {priceChange24h !== null && (
                        <span
                          className={`text-xs font-semibold ${
                            priceChange24h >= 0 ? "text-emerald-700" : "text-red-600"
                          }`}
                        >
                          {formatPct(priceChange24h)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Interval & Chart Mode Controls */}
                <div className="flex items-center gap-2">
                  <div className="flex items-center border border-gray-200 bg-gray-50 p-0.5">
                    {intervals.map((iv) => (
                      <button
                        key={iv}
                        type="button"
                        onClick={() => setIntervalValue(iv)}
                        className={`px-2.5 py-1 text-xs font-mono transition-colors ${
                          interval === iv
                            ? "bg-slate-900 text-white font-semibold"
                            : "text-gray-600 hover:text-gray-900"
                        }`}
                        data-testid={`interval-${iv}`}
                      >
                        {iv}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center border border-gray-200 bg-gray-50 p-0.5">
                    <button
                      type="button"
                      onClick={() => setChartMode("candles")}
                      className={`p-1.5 transition-colors ${
                        chartMode === "candles"
                          ? "bg-slate-900 text-white"
                          : "text-gray-500 hover:text-gray-900"
                      }`}
                      title="OHLC Candlesticks"
                      data-testid="chart-mode-candles"
                    >
                      <CandlestickChart className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMode("line")}
                      className={`p-1.5 transition-colors ${
                        chartMode === "line"
                          ? "bg-slate-900 text-white"
                          : "text-gray-500 hover:text-gray-900"
                      }`}
                      title="Close Price Line"
                      data-testid="chart-mode-line"
                    >
                      <LineChart className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Primary Chart */}
              <div className="flex-1">
                <ForecastChart
                  candles={candles}
                  forecastData={forecastData}
                  interval={interval}
                  chartMode={chartMode}
                  loading={candlesLoading}
                />
              </div>

              {/* Kronos Parameter Controls */}
              <ForecastControls
                params={params}
                onChange={setParams}
                models={models}
                loading={forecastLoading}
                onRun={() => runForecastFor(selectedSymbol, interval)}
              />
            </section>

            {/* Right Panel: Kronos Signal & Mixture-of-Agents Consensus */}
            <aside className="col-span-1 lg:col-span-3 border border-gray-200 bg-white flex flex-col">
              <SignalCard
                symbol={selectedSymbol}
                interval={interval}
                forecastData={forecastData}
                loading={forecastLoading}
              />
              <AgentConsensusCard symbol={selectedSymbol} interval={interval} />
            </aside>
          </div>
        )}

        {activeTab === "backtest" && (
          <BacktestPanel symbol={selectedSymbol} interval={interval} params={params} />
        )}

        {activeTab === "scan" && (
          <ScanPanel
            watchlist={watchlist}
            assets={assets}
            interval={interval}
            params={params}
            onOpenChart={handleOpenChartFromPanel}
          />
        )}

        {activeTab === "digest" && (
          <DigestPanel onOpenChart={handleOpenChartFromPanel} />
        )}

        {activeTab === "bot" && <BotPanel />}

        {activeTab === "connect" && <ConnectPanel />}
      </main>
    </div>
  );
}
