import crypto from 'crypto';

export interface BotAccount {
  id: string;
  initial: number;
  cash: number;
  vault: number;
  position: { qty: number; entry: number } | null;
  next_threshold: number;
  target: number;
  status: 'stopped' | 'running' | 'kill_switch' | 'target_reached';
  symbol: string;
  interval: string;
  trading_mode: 'paper' | 'live';
  exchange: string | null;
  kill_switch_enabled: boolean;
  kill_switch_pct: number;
  peak_value: number;
  last_consensus: any | null;
  last_agents: any[] | null;
  last_eval_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BotTrade {
  id: string;
  symbol: string;
  action: 'BUY' | 'SELL' | 'HOLD';
  confidence: number;
  rationale: string;
  price: number;
  cash_after: number;
  vault_after: number;
  equity_after: number;
  traded: boolean;
  trade: { side: 'BUY' | 'SELL'; qty: number; price: number; pnl: number } | null;
  live_order: any | null;
  created_at: string;
}

export interface WatchItem {
  id: string;
  symbol: string;
  name: string;
  type: string;
  added_at: string;
}

export interface DiscordSettings {
  key: string;
  enabled: boolean;
  webhook?: string;
  webhook_masked: string;
  events: { signals: boolean; digest: boolean };
  min_confidence: number;
}

export interface ConnectionRecord {
  exchange: string;
  credentials: Record<string, string>;
  created_at: string;
}

// In-Memory Global Store (Mocked for ephemeral runtime)
const DEFAULT_ACCOUNT: BotAccount = {
  id: 'main',
  initial: 100.0,
  cash: 100.0,
  vault: 0.0,
  position: null,
  next_threshold: 500.0,
  target: 2500.0,
  status: 'stopped',
  symbol: 'BTC',
  interval: '1h',
  trading_mode: 'paper',
  exchange: null,
  kill_switch_enabled: true,
  kill_switch_pct: 20.0,
  peak_value: 100.0,
  last_consensus: null,
  last_agents: null,
  last_eval_at: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

export const store = {
  botAccount: { ...DEFAULT_ACCOUNT },
  botTrades: [] as BotTrade[],
  watchlist: [
    { id: '1', symbol: 'BTC', name: 'Bitcoin', type: 'crypto', added_at: new Date().toISOString() },
    { id: '2', symbol: 'ETH', name: 'Ethereum', type: 'crypto', added_at: new Date().toISOString() },
    { id: '3', symbol: 'SOL', name: 'Solana', type: 'crypto', added_at: new Date().toISOString() },
    { id: '4', symbol: 'NVDA', name: 'NVIDIA', type: 'stock', added_at: new Date().toISOString() },
    { id: '5', symbol: 'SPY', name: 'S&P 500 ETF', type: 'stock', added_at: new Date().toISOString() },
  ] as WatchItem[],
  forecasts: [] as any[],
  digests: [] as any[],
  backtestJobs: new Map<string, any>(),
  backtestHistory: [] as any[],
  connections: new Map<string, ConnectionRecord>(),
  discordSettings: {
    key: 'discord',
    enabled: false,
    webhook_masked: '••••',
    events: { signals: true, digest: true },
    min_confidence: 60,
  } as DiscordSettings,
};

export function resetBotAccount(initial: number = 100.0): BotAccount {
  const now = new Date().toISOString();
  store.botAccount = {
    ...DEFAULT_ACCOUNT,
    initial,
    cash: initial,
    peak_value: initial,
    created_at: now,
    updated_at: now,
  };
  store.botTrades = [];
  return store.botAccount;
}

export function maskSecret(val: string): string {
  if (!val || val.length <= 4) return '••••';
  return '••••' + val.slice(-4);
}

export const EXCHANGES_CONFIG: Record<string, any> = {
  alpaca: {
    id: 'alpaca',
    name: 'Alpaca',
    assets: 'Stocks + Crypto',
    fields: [
      { key: 'api_key', label: 'API Key ID', secret: false },
      { key: 'api_secret', label: 'API Secret Key', secret: true },
    ],
    test_supported: true,
    docs_url: 'https://alpaca.markets/',
    guide: [
      'Sign in at alpaca.markets → Home → API Keys.',
      'Use PAPER keys first (paper-api.alpaca.markets) to test order flow with zero real risk.',
      'For live, generate Live keys; Alpaca keys cannot withdraw funds — only trade.',
      'Paste the Key ID and Secret here. The Secret is shown only once by Alpaca.',
    ],
  },
  coinbase: {
    id: 'coinbase',
    name: 'Coinbase Advanced',
    assets: 'Crypto',
    fields: [
      { key: 'api_key', label: 'API Key', secret: false },
      { key: 'api_secret', label: 'API Secret', secret: true },
    ],
    test_supported: false,
    docs_url: 'https://www.coinbase.com/settings/api',
    guide: [
      'Coinbase → Settings → API → New API Key.',
      'Enable ONLY the "Trade" permission. DO NOT enable "Transfer" / withdrawal.',
      'Restrict the key to your IP address if possible.',
      'Paste the Key and Secret here.',
    ],
  },
  kraken: {
    id: 'kraken',
    name: 'Kraken',
    assets: 'Crypto',
    fields: [
      { key: 'api_key', label: 'API Key', secret: false },
      { key: 'api_secret', label: 'Private Key', secret: true },
    ],
    test_supported: false,
    docs_url: 'https://www.kraken.com/u/security/api',
    guide: [
      'Kraken → Settings → API → Add key.',
      'Enable "Query Funds" and "Create & Modify Orders".',
      'DISABLE "Withdraw Funds" and "Deposit".',
      'Paste the API Key and Private Key here.',
    ],
  },
  binanceus: {
    id: 'binanceus',
    name: 'Binance.US',
    assets: 'Crypto',
    fields: [
      { key: 'api_key', label: 'API Key', secret: false },
      { key: 'api_secret', label: 'Secret Key', secret: true },
    ],
    test_supported: false,
    docs_url: 'https://www.binance.us/usercenter/settings/api-management',
    guide: [
      'Binance.US → API Management → Create API.',
      'Enable "Enable Spot & Margin Trading". DISABLE withdrawals.',
      'Add an IP access restriction for safety.',
      'Paste the API Key and Secret Key here.',
    ],
  },
};
