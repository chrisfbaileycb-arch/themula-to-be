import crypto from 'crypto';
import { StagedOrderDraft } from './stateStore';

/**
 * Generates a structured, pre-filled Order Ticket JSON ("Staged Trade Draft")
 * from Kronos forecast + 3-agent consensus. Never auto-executes.
 */
export function buildStagedOrderDraft(params: {
  symbol: string;
  signal: {
    current_price: number;
    target_price: number;
    horizon_low: number;
    horizon_high: number;
    expected_change_pct: number;
  };
  consensus: {
    action: 'BUY' | 'SELL' | 'HOLD';
    confidence: number;
    rationale: string;
  };
  brokerExchange?: string | null;
  referenceNotionalUsd?: number;
}): StagedOrderDraft {
  const { symbol, signal, consensus, brokerExchange = null, referenceNotionalUsd = 500 } = params;
  const price = signal.current_price || 1;
  const precision = price >= 10 ? 2 : 4;

  const side = consensus.action;
  const rawQty = referenceNotionalUsd / price;
  const qty = Number(rawQty >= 1 ? rawQty.toFixed(2) : rawQty.toFixed(5));

  const limitPrice = Number(price.toFixed(precision));
  let stopLoss: number;
  let takeProfit: number;

  if (side === 'SELL') {
    stopLoss = Number(Math.max(signal.horizon_high, price * 1.03).toFixed(precision));
    takeProfit = Number(Math.min(signal.target_price, price * 0.97).toFixed(precision));
  } else {
    stopLoss = Number(Math.min(signal.horizon_low, price * 0.96).toFixed(precision));
    takeProfit = Number(Math.max(signal.target_price, price * 1.04).toFixed(precision));
  }

  return {
    id: crypto.randomUUID(),
    symbol,
    side,
    qty,
    orderType: 'LIMIT',
    limitPrice,
    stopLoss,
    takeProfit,
    rationale: consensus.rationale,
    confidence: consensus.confidence,
    status: 'staged',
    brokerExchange,
    executionMode: 'draft_and_verify',
    createdAt: new Date().toISOString(),
  };
}
