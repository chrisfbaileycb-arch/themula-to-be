// Moola API client for Draftbit custom code.
//
// Install: Draftbit → Custom Code → Files → New file "moolaApi.js" → paste this.
// Then in any custom code block / custom action:
//
//   import { createMoolaClient } from '../custom-files/moolaApi';
//   const moola = createMoolaClient({ baseUrl: Constants.MOOLA_BASE_URL, apiKey: Constants.MOOLA_API_KEY });
//   const { signal } = await moola.forecast({ symbol: 'BTC', interval: '1h' });
//
// Plain fetch, no dependencies, safe in React Native and in the Draftbit web preview.

const DEFAULT_TIMEOUT_MS = 60000;

function withTimeout(ms) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), ms) : null;
  return { signal: controller ? controller.signal : undefined, clear: () => timer && clearTimeout(timer) };
}

export function createMoolaClient({ baseUrl, apiKey, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  if (!baseUrl) throw new Error('createMoolaClient: baseUrl is required (e.g. https://your-host/api)');
  const root = baseUrl.replace(/\/+$/, '');

  async function request(method, path, { query, body } = {}) {
    const qs = query
      ? '?' +
        Object.entries(query)
          .filter(([, v]) => v !== undefined && v !== null && v !== '')
          .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
          .join('&')
      : '';
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (apiKey) headers['x-api-key'] = apiKey;

    const t = withTimeout(timeoutMs);
    let res;
    try {
      res = await fetch(`${root}${path}${qs}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: t.signal,
      });
    } finally {
      t.clear();
    }
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { detail: text };
    }
    if (!res.ok) {
      const err = new Error((data && data.detail) || `Moola API ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  const get = (path, query) => request('GET', path, { query });
  const post = (path, body) => request('POST', path, { body: body || {} });
  const del = (path) => request('DELETE', path);

  const client = {
    // system
    health: () => get('/health'),
    overview: () => get('/mobile/overview'),
    models: () => get('/models'),
    // market
    assets: () => get('/assets'),
    search: (q) => get('/search', { q }),
    movers: () => get('/movers'),
    candles: (symbol, interval = '1h', limit = 300) => get('/candles', { symbol, interval, limit }),
    // forecast + agents
    forecast: (params) => post('/forecast', params),
    forecasts: (limit = 20) => get('/forecasts', { limit }),
    scan: (symbols, opts = {}) => post('/scan', { symbols, ...opts }),
    analyzeAgents: (params) => post('/agents/analyze', params),
    latestDigest: () => get('/digest/latest'),
    runDigest: () => post('/digest/run'),
    // backtest
    startBacktest: (params) => post('/backtest', params),
    backtestStatus: (jobId) => get(`/backtest/${encodeURIComponent(jobId)}`),
    backtestHistory: (symbol) => get('/backtest/history', { symbol }),
    // bot
    bot: () => get('/bot'),
    botStart: () => post('/bot/start'),
    botStop: () => post('/bot/stop'),
    botStep: () => post('/bot/step'),
    botReset: (initial = 100) => post('/bot/reset', { initial }),
    botTrades: (limit = 50) => get('/bot/trades', { limit }),
    setBotMode: (mode, exchange) => post('/bot/mode', { mode, exchange }),
    setKillSwitch: (enabled, pct) => post('/bot/killswitch', { enabled, pct }),
    // watchlist
    watchlist: () => get('/watchlist'),
    addToWatchlist: (symbol, name) => post('/watchlist', { symbol, name }),
    removeFromWatchlist: (symbol) => del(`/watchlist/${encodeURIComponent(symbol)}`),
    // settings
    exchanges: () => get('/exchanges'),
    connections: () => get('/connections'),
    saveConnection: (exchange, credentials) => post('/connections', { exchange, credentials }),
    deleteConnection: (exchange) => del(`/connections/${encodeURIComponent(exchange)}`),
    testConnection: (exchange) => post(`/connections/${encodeURIComponent(exchange)}/test`),
    discord: () => get('/discord'),
    saveDiscord: (settings) => post('/discord', settings),
    deleteDiscord: () => del('/discord'),
    testDiscord: () => post('/discord/test'),
  };

  // Starts a backtest and resolves with the finished job. onProgress(done, total) is optional.
  client.runBacktestAndWait = async (params, { onProgress, intervalMs = 2000, maxWaitMs = 300000 } = {}) => {
    const { job_id } = await client.startBacktest(params);
    const started = Date.now();
    for (;;) {
      const job = await client.backtestStatus(job_id);
      if (onProgress) onProgress(job.progress, job.total);
      if (job.status === 'done') return job;
      if (job.status === 'error') throw new Error(job.error || 'Backtest failed');
      if (Date.now() - started > maxWaitMs) throw new Error('Backtest timed out');
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  };

  return client;
}

// Flattens a forecast response into rows a Draftbit List / chart component can bind to:
// [{ t, close, kind: 'history' | 'forecast', p10, p90 }]
export function forecastToSeries(fc) {
  const history = (fc.history || []).map((c) => ({ t: c.timestamp, close: c.close, kind: 'history', p10: null, p90: null }));
  const f = fc.forecast || {};
  const future = (f.timestamps || []).map((t, i) => ({
    t,
    close: f.median && f.median.close ? f.median.close[i] : null,
    kind: 'forecast',
    p10: f.close_p10 ? f.close_p10[i] : null,
    p90: f.close_p90 ? f.close_p90[i] : null,
  }));
  return history.concat(future);
}

// Text the "Copy signal" button puts on the clipboard for the user's broker.
export function signalToClipboard(symbol, interval, s) {
  return [
    `${s.action} ${symbol} (${interval})`,
    `Confidence ${s.confidence}% · Expected ${s.expected_change_pct}%`,
    `Now $${s.current_price} → Target $${s.target_price}`,
    `Range $${s.horizon_low} – $${s.horizon_high}`,
    'Source: MOOLA · Kronos + MoA · Not financial advice',
  ].join('\n');
}
