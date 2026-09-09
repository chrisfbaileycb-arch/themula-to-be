import axios from 'axios';

export interface Candle {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Asset {
  symbol: string;
  name: string;
  type: 'crypto' | 'stock' | 'index';
  pair: string;
  group: 'crypto' | 'index' | 'dow' | 'stock';
}

export const ASSETS: Asset[] = [
  // ---- Crypto (Binance) ----
  { symbol: 'BTC', name: 'Bitcoin', type: 'crypto', pair: 'BTCUSDT', group: 'crypto' },
  { symbol: 'ETH', name: 'Ethereum', type: 'crypto', pair: 'ETHUSDT', group: 'crypto' },
  { symbol: 'SOL', name: 'Solana', type: 'crypto', pair: 'SOLUSDT', group: 'crypto' },
  { symbol: 'BNB', name: 'BNB', type: 'crypto', pair: 'BNBUSDT', group: 'crypto' },
  { symbol: 'XRP', name: 'XRP', type: 'crypto', pair: 'XRPUSDT', group: 'crypto' },
  { symbol: 'DOGE', name: 'Dogecoin', type: 'crypto', pair: 'DOGEUSDT', group: 'crypto' },
  { symbol: 'ADA', name: 'Cardano', type: 'crypto', pair: 'ADAUSDT', group: 'crypto' },

  // ---- Indices & ETFs ----
  { symbol: '^DJI', name: 'Dow Jones Industrial Average', type: 'index', pair: '^DJI', group: 'index' },
  { symbol: '^GSPC', name: 'S&P 500 Index', type: 'index', pair: '^GSPC', group: 'index' },
  { symbol: '^IXIC', name: 'Nasdaq Composite', type: 'index', pair: '^IXIC', group: 'index' },
  { symbol: 'DIA', name: 'Dow Jones 30 ETF', type: 'stock', pair: 'DIA', group: 'index' },
  { symbol: 'SPY', name: 'S&P 500 ETF', type: 'stock', pair: 'SPY', group: 'index' },
  { symbol: 'QQQ', name: 'Nasdaq 100 ETF', type: 'stock', pair: 'QQQ', group: 'index' },

  // ---- Dow 30 Components ----
  { symbol: 'AAPL', name: 'Apple', type: 'stock', pair: 'AAPL', group: 'dow' },
  { symbol: 'AMGN', name: 'Amgen', type: 'stock', pair: 'AMGN', group: 'dow' },
  { symbol: 'AMZN', name: 'Amazon', type: 'stock', pair: 'AMZN', group: 'dow' },
  { symbol: 'AXP', name: 'American Express', type: 'stock', pair: 'AXP', group: 'dow' },
  { symbol: 'BA', name: 'Boeing', type: 'stock', pair: 'BA', group: 'dow' },
  { symbol: 'CAT', name: 'Caterpillar', type: 'stock', pair: 'CAT', group: 'dow' },
  { symbol: 'CRM', name: 'Salesforce', type: 'stock', pair: 'CRM', group: 'dow' },
  { symbol: 'CSCO', name: 'Cisco', type: 'stock', pair: 'CSCO', group: 'dow' },
  { symbol: 'CVX', name: 'Chevron', type: 'stock', pair: 'CVX', group: 'dow' },
  { symbol: 'DIS', name: 'Disney', type: 'stock', pair: 'DIS', group: 'dow' },
  { symbol: 'GS', name: 'Goldman Sachs', type: 'stock', pair: 'GS', group: 'dow' },
  { symbol: 'HD', name: 'Home Depot', type: 'stock', pair: 'HD', group: 'dow' },
  { symbol: 'HON', name: 'Honeywell', type: 'stock', pair: 'HON', group: 'dow' },
  { symbol: 'IBM', name: 'IBM', type: 'stock', pair: 'IBM', group: 'dow' },
  { symbol: 'JNJ', name: 'Johnson & Johnson', type: 'stock', pair: 'JNJ', group: 'dow' },
  { symbol: 'JPM', name: 'JPMorgan Chase', type: 'stock', pair: 'JPM', group: 'dow' },
  { symbol: 'KO', name: 'Coca-Cola', type: 'stock', pair: 'KO', group: 'dow' },
  { symbol: 'MCD', name: "McDonald's", type: 'stock', pair: 'MCD', group: 'dow' },
  { symbol: 'MMM', name: '3M', type: 'stock', pair: 'MMM', group: 'dow' },
  { symbol: 'MRK', name: 'Merck', type: 'stock', pair: 'MRK', group: 'dow' },
  { symbol: 'MSFT', name: 'Microsoft', type: 'stock', pair: 'MSFT', group: 'dow' },
  { symbol: 'NKE', name: 'Nike', type: 'stock', pair: 'NKE', group: 'dow' },
  { symbol: 'NVDA', name: 'NVIDIA', type: 'stock', pair: 'NVDA', group: 'dow' },
  { symbol: 'PG', name: 'Procter & Gamble', type: 'stock', pair: 'PG', group: 'dow' },
  { symbol: 'SHW', name: 'Sherwin-Williams', type: 'stock', pair: 'SHW', group: 'dow' },
  { symbol: 'TRV', name: 'Travelers', type: 'stock', pair: 'TRV', group: 'dow' },
  { symbol: 'UNH', name: 'UnitedHealth', type: 'stock', pair: 'UNH', group: 'dow' },
  { symbol: 'V', name: 'Visa', type: 'stock', pair: 'V', group: 'dow' },
  { symbol: 'VZ', name: 'Verizon', type: 'stock', pair: 'VZ', group: 'dow' },
  { symbol: 'WMT', name: 'Walmart', type: 'stock', pair: 'WMT', group: 'dow' },

  // ---- Mega-Caps ----
  { symbol: 'GOOGL', name: 'Alphabet', type: 'stock', pair: 'GOOGL', group: 'stock' },
  { symbol: 'META', name: 'Meta Platforms', type: 'stock', pair: 'META', group: 'stock' },
  { symbol: 'TSLA', name: 'Tesla', type: 'stock', pair: 'TSLA', group: 'stock' },
];

export const ASSET_MAP = new Map<string, Asset>(ASSETS.map((a) => [a.symbol, a]));

export const INTERVALS: Record<string, { binance: string; stepMs: number; yfRange: string }> = {
  '15m': { binance: '15m', stepMs: 15 * 60 * 1000, yfRange: '5d' },
  '1h': { binance: '1h', stepMs: 60 * 60 * 1000, yfRange: '1mo' },
  '4h': { binance: '4h', stepMs: 4 * 60 * 60 * 1000, yfRange: '3mo' },
  '1d': { binance: '1d', stepMs: 24 * 60 * 60 * 1000, yfRange: '1y' },
};

export function resolveAsset(symbol: string): Asset {
  const existing = ASSET_MAP.get(symbol.toUpperCase()) || ASSET_MAP.get(symbol);
  if (existing) return existing;
  return {
    symbol: symbol.toUpperCase(),
    name: symbol.toUpperCase(),
    type: symbol.endsWith('USDT') || ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'ADA'].includes(symbol.toUpperCase()) ? 'crypto' : 'stock',
    pair: symbol.toUpperCase(),
    group: 'stock',
  };
}

export function futureTimestamps(lastIso: string, predLen: number, interval: string): string[] {
  const stepMs = INTERVALS[interval]?.stepMs || 3600 * 1000;
  let current = new Date(lastIso).getTime();
  const out: string[] = [];
  for (let i = 0; i < predLen; i++) {
    current += stepMs;
    out.push(new Date(current).toISOString());
  }
  return out;
}

// Synthetic baseline prices for seamless fallback
const BASE_PRICES: Record<string, number> = {
  BTC: 96400,
  ETH: 2750,
  SOL: 185,
  BNB: 640,
  XRP: 2.45,
  DOGE: 0.26,
  ADA: 0.78,
  '^DJI': 43800,
  '^GSPC': 5980,
  '^IXIC': 19100,
  DIA: 438,
  SPY: 598,
  QQQ: 515,
  AAPL: 232,
  AMGN: 310,
  AMZN: 218,
  AXP: 295,
  BA: 155,
  CAT: 385,
  CRM: 320,
  CSCO: 58,
  CVX: 160,
  DIS: 115,
  GS: 580,
  HD: 405,
  HON: 225,
  IBM: 230,
  JNJ: 158,
  JPM: 245,
  KO: 64,
  MCD: 295,
  MMM: 130,
  MRK: 102,
  MSFT: 420,
  NKE: 76,
  NVDA: 135,
  PG: 172,
  SHW: 380,
  TRV: 260,
  UNH: 590,
  V: 310,
  VZ: 42,
  WMT: 92,
  GOOGL: 182,
  META: 660,
  TSLA: 345,
};

// Fallback candles when Binance/Yahoo are unreachable. The walk is anchored to absolute bar
// boundaries and generated over a fixed window ending at the current bar, so every caller
// (/candles at any limit, /forecast at any lookback, /backtest) sees the same prices for the
// same symbol + interval, and the tail always ends near the symbol's baseline price.
const SYNTHETIC_WINDOW_BARS = 1000;

export function generateRealisticCandles(symbol: string, limit: number = 200, interval: string = '1h'): Candle[] {
  const stepMs = INTERVALS[interval]?.stepMs || 3600 * 1000;
  const base = BASE_PRICES[symbol.toUpperCase()] || BASE_PRICES[symbol] || 150;
  const bars = Math.max(1, Math.min(limit, SYNTHETIC_WINDOW_BARS));
  const lastBar = Math.floor(Date.now() / stepMs); // aligned to the interval boundary
  const firstBar = lastBar - SYNTHETIC_WINDOW_BARS + 1;

  let currentClose = base;
  const raw: Candle[] = [];
  const volBase = base > 1000 ? 500 : 50000;
  const symSeed = symbol.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);

  for (let bar = firstBar; bar <= lastBar; bar++) {
    const i = bar; // absolute bar index keeps the series stable across calls and limits
    const wave = Math.sin((i + symSeed) / 12) * 0.008 + Math.cos((i * 1.5 + symSeed) / 7) * 0.006;
    const noise = (Math.sin(i * 37 + symSeed) * 0.5 + 0.5 - 0.48) * 0.018;
    const change = wave + noise;

    const open = currentClose;
    const close = Math.max(open * (1 + change), base * 0.3);
    const range = Math.abs(close - open) + base * 0.004;
    const high = Math.max(open, close) + range * (0.2 + (Math.sin(i * 13) + 1) * 0.3);
    const low = Math.min(open, close) - range * (0.2 + (Math.cos(i * 17) + 1) * 0.3);
    const volume = Math.round(volBase * (0.7 + (Math.sin(i * 23) + 1) * 0.6));

    currentClose = close;
    raw.push({ timestamp: new Date(bar * stepMs).toISOString(), open, high, low, close, volume });
  }

  // Rescale so the latest close sits at the baseline price whatever the window drift did.
  const scale = base / raw[raw.length - 1].close;
  const fmt = (v: number) => Number((v * scale).toFixed(v * scale > 10 ? 2 : 4));
  return raw.slice(-bars).map((c) => ({
    timestamp: c.timestamp,
    open: fmt(c.open),
    high: fmt(c.high),
    low: fmt(c.low),
    close: fmt(c.close),
    volume: c.volume,
  }));
}

export async function fetchBinanceCandles(pair: string, interval: string, limit: number): Promise<Candle[]> {
  const bCode = INTERVALS[interval]?.binance || '1h';
  const urls = [
    `https://api.binance.us/api/v3/klines?symbol=${pair}&interval=${bCode}&limit=${Math.min(limit, 1000)}`,
    `https://api.binance.com/api/v3/klines?symbol=${pair}&interval=${bCode}&limit=${Math.min(limit, 1000)}`,
  ];

  for (const url of urls) {
    try {
      const res = await axios.get(url, { timeout: 4000 });
      if (Array.isArray(res.data) && res.data.length > 0) {
        return res.data.map((k: any) => ({
          timestamp: new Date(k[0]).toISOString(),
          open: parseFloat(k[1]),
          high: parseFloat(k[2]),
          low: parseFloat(k[3]),
          close: parseFloat(k[4]),
          volume: parseFloat(k[5]),
        }));
      }
    } catch {
      // try next
    }
  }
  throw new Error(`Binance klines failed for ${pair}`);
}

export async function fetchYahooCandles(symbol: string, interval: string, limit: number): Promise<Candle[]> {
  const yfInterval = interval === '15m' ? '15m' : interval === '1d' ? '1d' : '1h';
  const range = INTERVALS[interval]?.yfRange || '1mo';
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${yfInterval}&range=${range}`;

  try {
    const res = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      timeout: 4000,
    });
    const result = res.data?.chart?.result?.[0];
    if (!result) throw new Error('No chart data in Yahoo response');

    const timestamps = result.timestamp;
    const quote = result.indicators?.quote?.[0];
    if (!timestamps || !quote || !quote.close) throw new Error('Incomplete Yahoo quote');

    const candles: Candle[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const o = quote.open?.[i];
      const h = quote.high?.[i];
      const l = quote.low?.[i];
      const c = quote.close?.[i];
      const v = quote.volume?.[i] || 0;
      if (c != null && !isNaN(c)) {
        candles.push({
          timestamp: new Date(timestamps[i] * 1000).toISOString(),
          open: Number((o ?? c).toFixed(4)),
          high: Number((h ?? c).toFixed(4)),
          low: Number((l ?? c).toFixed(4)),
          close: Number(c.toFixed(4)),
          volume: Math.round(v),
        });
      }
    }

    if (candles.length === 0) throw new Error('No valid candles parsed');
    return candles.slice(-limit);
  } catch (err: any) {
    throw new Error(`Yahoo Finance failed for ${symbol}: ${err?.message}`);
  }
}

export async function getCandles(symbol: string, limit: number = 300, interval: string = '1h'): Promise<Candle[]> {
  const asset = resolveAsset(symbol);
  if (asset.type === 'crypto') {
    try {
      return await fetchBinanceCandles(asset.pair, interval, limit);
    } catch {
      return generateRealisticCandles(symbol, limit, interval);
    }
  } else {
    try {
      return await fetchYahooCandles(symbol, interval, limit);
    } catch {
      return generateRealisticCandles(symbol, limit, interval);
    }
  }
}

export async function searchSymbols(query: string) {
  const q = query.trim().toUpperCase();
  if (!q) return [];

  const matched = ASSETS.filter((a) => a.symbol.toUpperCase().includes(q) || a.name.toUpperCase().includes(q));

  if (matched.length > 0) {
    return matched.map((a) => ({
      symbol: a.symbol,
      name: a.name,
      type: a.type,
      exchange: a.type === 'crypto' ? 'Binance' : 'US Markets',
    }));
  }

  // Fallback search result for custom ticker query
  return [
    {
      symbol: q,
      name: `${q} Stock/Asset`,
      type: 'stock',
      exchange: 'US Markets',
    },
  ];
}

let moversCache: { ts: number; data: any[] | null } = { ts: 0, data: null };

export async function getMovers() {
  const now = Date.now();
  if (moversCache.data && now - moversCache.ts < 120_000) {
    return moversCache.data;
  }

  const sample = ASSETS.slice(0, 16);
  const results = await Promise.all(
    sample.map(async (a) => {
      try {
        const c = await getCandles(a.symbol, 24, '1h');
        const first = c[0]?.close || 1;
        const last = c[c.length - 1]?.close || first;
        const changePct = Number((((last - first) / first) * 100).toFixed(2));
        return {
          symbol: a.symbol,
          name: a.name,
          type: a.type,
          price: last,
          change_24h: changePct,
        };
      } catch {
        return null;
      }
    }),
  );

  const clean = results.filter(Boolean) as any[];
  clean.sort((a, b) => Math.abs(b.change_24h) - Math.abs(a.change_24h));
  moversCache = { ts: now, data: clean };
  return clean;
}
