import crypto from 'crypto';

export type PlanTier = 'starter' | 'pro';

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  monthlyPriceUsd: number;
  includedCreditUsd: number;
  hardStop: boolean;
  topUpPackUsd: number;
}

export const PLANS: Record<PlanTier, PlanDefinition> = {
  starter: {
    id: 'starter',
    name: 'Starter Plan',
    monthlyPriceUsd: 49.99,
    includedCreditUsd: 20.0,
    hardStop: true,
    topUpPackUsd: 10.0,
  },
  pro: {
    id: 'pro',
    name: 'Pro Plan',
    monthlyPriceUsd: 99.99,
    includedCreditUsd: 40.0,
    hardStop: true,
    topUpPackUsd: 10.0,
  },
};

export interface UsageLedgerEntry {
  id: string;
  action: string;
  symbol: string;
  costUsd: number;
  balanceAfterUsd: number;
  createdAt: string;
}

export interface SubscriptionState {
  plan: PlanTier;
  monthlyPriceUsd: number;
  includedCreditUsd: number;
  creditRemainingUsd: number;
  creditUsedUsd: number;
  topUpCreditsAddedUsd: number;
  topUpCountThisCycle: number;
  renewsAt: string; // ISO date
  scheduledNextPlan: PlanTier | null;
  hardStopEnforced: boolean;
  usageLedger: UsageLedgerEntry[];
}

export interface StagedOrderDraft {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL' | 'HOLD';
  qty: number;
  orderType: 'LIMIT' | 'MARKET';
  limitPrice: number;
  stopLoss: number;
  takeProfit: number;
  rationale: string;
  confidence: number;
  status: 'staged' | 'approved_paper' | 'submitted_broker' | 'dismissed';
  brokerExchange: string | null;
  executionMode: 'draft_and_verify';
  createdAt: string;
  approvedAt?: string;
}

export interface DailyScheduleConfig {
  enabled: false;
  featureFlag: 'FUTURE_ROADMAP';
  label: string;
  frequency: 'DAILY_1X';
  runAtUtc: string;
  maxDailyApiSpendUsd: number;
  symbols: string[];
  lastRunAt: string | null;
  nextScheduledAt: string | null;
}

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
  execution_mode: 'draft_and_verify' | 'daily_scheduled';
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

function defaultRenewalIso(daysFromNow = 21): string {
  const d = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  return d.toISOString();
}

export function calculateDaysUntilRenewal(renewsAtIso: string): number {
  const diffMs = new Date(renewsAtIso).getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
}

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
  execution_mode: 'draft_and_verify',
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
  subscription: {
    plan: 'starter' as PlanTier,
    monthlyPriceUsd: PLANS.starter.monthlyPriceUsd,
    includedCreditUsd: PLANS.starter.includedCreditUsd,
    creditRemainingUsd: PLANS.starter.includedCreditUsd,
    creditUsedUsd: 0.0,
    topUpCreditsAddedUsd: 0.0,
    topUpCountThisCycle: 0,
    renewsAt: defaultRenewalIso(21),
    scheduledNextPlan: null as PlanTier | null,
    hardStopEnforced: true,
    usageLedger: [] as UsageLedgerEntry[],
  } as SubscriptionState,
  stagedDrafts: [] as StagedOrderDraft[],
  dailySchedule: {
    enabled: false as const,
    featureFlag: 'FUTURE_ROADMAP' as const,
    label: 'Daily Scheduled Mode (1x/day evaluation to minimize API cost)',
    frequency: 'DAILY_1X' as const,
    runAtUtc: '14:30',
    maxDailyApiSpendUsd: 1.5,
    symbols: [],
    lastRunAt: null,
    nextScheduledAt: null,
  } as DailyScheduleConfig,
  manualBrokerMode: false,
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

export interface ChargeResult {
  ok: boolean;
  balanceAfterUsd?: number;
  detail?: string;
  code?: 'CREDIT_EXHAUSTED';
}

export function chargeAiUsage(
  action: string,
  symbol: string,
  costUsd: number,
): ChargeResult {
  const sub = store.subscription;
  if (sub.creditRemainingUsd <= 0 || sub.creditRemainingUsd < costUsd) {
    sub.creditRemainingUsd = Math.max(0, Number(sub.creditRemainingUsd.toFixed(2)));
    return {
      ok: false,
      code: 'CREDIT_EXHAUSTED',
      detail: `AI API credit hard stop reached ($${sub.creditRemainingUsd.toFixed(2)} remaining). Add a $10.00 Top-Up Pack or upgrade to Pro ($99.99/mo for $40/mo credit) to continue.`,
    };
  }

  sub.creditRemainingUsd = Number(Math.max(0, sub.creditRemainingUsd - costUsd).toFixed(2));
  sub.creditUsedUsd = Number((sub.creditUsedUsd + costUsd).toFixed(2));
  sub.usageLedger.unshift({
    id: crypto.randomUUID(),
    action,
    symbol,
    costUsd: Number(costUsd.toFixed(2)),
    balanceAfterUsd: sub.creditRemainingUsd,
    createdAt: new Date().toISOString(),
  });
  if (sub.usageLedger.length > 50) sub.usageLedger.pop();

  return { ok: true, balanceAfterUsd: sub.creditRemainingUsd };
}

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

export const FORBIDDEN_CREDENTIAL_KEYS = new Set([
  'password',
  'passwd',
  'pass',
  'username',
  'user',
  'email',
  'login',
  'pin',
  'passcode',
]);

export const EXCHANGES_CONFIG: Record<string, any> = {
  alpaca: {
    id: 'alpaca',
    name: 'Alpaca',
    assets: 'Stocks + Crypto',
    fields: [
      { key: 'api_key', label: 'Scoped API Key ID', secret: false },
      { key: 'api_secret', label: 'Scoped API Secret Key', secret: true },
    ],
    test_supported: true,
    docs_url: 'https://alpaca.markets/',
    guide: [
      'Sign in directly at alpaca.markets → Home → API Keys (never share your Alpaca password here).',
      'Use PAPER keys first (paper-api.alpaca.markets) to verify staged draft submission with zero real risk.',
      'For live brokerage routing, generate trade-only keys; Alpaca API keys cannot withdraw funds.',
      'Paste only the scoped Key ID and Secret here. You retain 100% custody of funds in Alpaca.',
    ],
  },
  coinbase: {
    id: 'coinbase',
    name: 'Coinbase Advanced',
    assets: 'Crypto',
    fields: [
      { key: 'api_key', label: 'Scoped API Key', secret: false },
      { key: 'api_secret', label: 'Scoped API Secret', secret: true },
    ],
    test_supported: false,
    docs_url: 'https://www.coinbase.com/settings/api',
    guide: [
      'Open Coinbase → Settings → API → New API Key (never enter your Coinbase login or password).',
      'Enable ONLY the "Trade" scope. Leave "Transfer" / withdrawal permissions DISABLED.',
      'Restrict the key to your IP address where available.',
      'Paste only the scoped API Key and Secret here.',
    ],
  },
  kraken: {
    id: 'kraken',
    name: 'Kraken',
    assets: 'Crypto',
    fields: [
      { key: 'api_key', label: 'Scoped API Key', secret: false },
      { key: 'api_secret', label: 'Scoped Private Key', secret: true },
    ],
    test_supported: false,
    docs_url: 'https://www.kraken.com/u/security/api',
    guide: [
      'Open Kraken → Settings → API → Add key (never enter your Kraken password).',
      'Enable "Query Funds" and "Create & Modify Orders" only.',
      'Keep "Withdraw Funds" and "Deposit" strictly DISABLED.',
      'Paste the scoped API Key and Private Key here.',
    ],
  },
  binanceus: {
    id: 'binanceus',
    name: 'Binance.US',
    assets: 'Crypto',
    fields: [
      { key: 'api_key', label: 'Scoped API Key', secret: false },
      { key: 'api_secret', label: 'Scoped Secret Key', secret: true },
    ],
    test_supported: false,
    docs_url: 'https://docs.binance.us/',
    guide: [
      'Log in to Binance.US on a web browser (not mobile).',
      'Hover over your profile/email icon in the upper-right corner and select API Management -> Create API.',
      'Enable Spot & Margin Trading ONLY (disable withdrawals).',
      'Add an IP access restriction if desired, then paste your API Key and Secret Key below.',
    ],
  },
};
