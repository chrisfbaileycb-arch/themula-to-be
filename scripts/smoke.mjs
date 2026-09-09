// End-to-end smoke test against a running Moola API.
// Usage: MOOLA_BASE_URL=http://localhost:3000/api MOOLA_API_KEY=... node scripts/smoke.mjs
const base = (process.env.MOOLA_BASE_URL || 'http://localhost:3000/api').replace(/\/+$/, '');
const key = process.env.MOOLA_API_KEY || '';

let failures = 0;
async function call(method, path, body, { auth = true, expect = 200 } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (auth && key) headers['x-api-key'] = key;
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => null);
  const ok = res.status === expect;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${method} ${path} -> ${res.status}${ok ? '' : ` (expected ${expect}) ${JSON.stringify(data)}`}`);
  return data;
}

const health = await call('GET', '/health', null, { auth: false });
if (health?.auth_required) {
  await call('GET', '/bot', null, { auth: false, expect: 401 });
  if (!key) {
    console.log('API requires a key but MOOLA_API_KEY is not set; stopping.');
    process.exit(1);
  }
}
await call('GET', '/openapi.json', null, { auth: false });
await call('GET', '/assets');
await call('GET', '/search?q=nvda');
await call('GET', '/candles?symbol=BTC&interval=1h&limit=50');
const fc = await call('POST', '/forecast', { symbol: 'BTC', interval: '1h', lookback: 120, pred_len: 12, sample_count: 6 });
if (!fc?.signal?.action) { failures++; console.log('FAIL forecast has no signal'); }
await call('POST', '/agents/analyze', { symbol: 'ETH', interval: '1h', lookback: 120, pred_len: 12, sample_count: 6 });
const job = await call('POST', '/backtest', { symbol: 'BTC', interval: '1h', lookback: 100, pred_len: 12, sample_count: 4, eval_points: 3 });
let status = null;
for (let i = 0; i < 30 && job?.job_id; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  status = await call('GET', `/backtest/${job.job_id}`);
  if (status?.status === 'done' || status?.status === 'error') break;
}
if (status?.status !== 'done') { failures++; console.log('FAIL backtest did not finish:', status?.status, status?.error); }
await call('GET', '/mobile/overview');
await call('GET', '/bot');
await call('GET', '/bot/trades');
await call('POST', '/watchlist', { symbol: 'AAPL' });
await call('GET', '/watchlist');
await call('DELETE', '/watchlist/AAPL');
await call('GET', '/exchanges');
await call('GET', '/connections');
await call('GET', '/discord');
await call('GET', '/does-not-exist', null, { expect: 404 });

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
