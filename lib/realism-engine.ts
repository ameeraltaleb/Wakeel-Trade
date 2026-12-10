import { MarketCategory, TradeRecord, TradeSide } from './types';

export interface MarketFrictionProfile {
  market: MarketCategory;
  labelAr: string;
  halfSpreadBps: number; // Half of Bid/Ask spread in basis points
  baseSlippageBps: number; // Conservative orderbook slippage in bps
  takerFeeRate: number; // Per-side taker commission rate
  dailyCarryRate: number; // Overnight funding / swap rate per 24h
}

export const MARKET_FRICTION_PROFILES: Record<MarketCategory, MarketFrictionProfile> = {
  crypto: {
    market: 'crypto',
    labelAr: 'العملات الرقمية (Binance)',
    halfSpreadBps: 4, // 0.04% half-spread (0.08% full spread)
    baseSlippageBps: 5, // 0.05% base execution slippage
    takerFeeRate: 0.001, // 0.10% per side (0.20% round-trip)
    dailyCarryRate: 0.0003, // ~0.03% daily funding equivalent
  },
  stocks: {
    market: 'stocks',
    labelAr: 'الأسهم الأمريكية (Alpaca)',
    halfSpreadBps: 3, // 0.03% half-spread
    baseSlippageBps: 3, // 0.03% slippage
    takerFeeRate: 0.0005, // 0.05% per side (SEC/FINRA/routing friction)
    dailyCarryRate: 0.00018, // Margin/overnight carry
  },
  forex: {
    market: 'forex',
    labelAr: 'سجل تاريخي',
    halfSpreadBps: 2.5,
    baseSlippageBps: 2.5,
    takerFeeRate: 0.0003,
    dailyCarryRate: 0.00015,
  },
};

function roundTo(n: number, decimals: number): number {
  const f = Math.pow(10, decimals);
  return Math.round(n * f) / f;
}

export function calculateRealisticEntryFill(params: {
  midPrice: number;
  side: TradeSide;
  market: MarketCategory;
  atr14: number;
  decimals: number;
}): {
  effectiveEntryPrice: number;
  adverseSlippagePct: number;
  perSideFeeRate: number;
} {
  const { midPrice, side, market, atr14, decimals } = params;
  const profile = MARKET_FRICTION_PROFILES[market];

  // Dynamic volatility slippage: 4% of ATR14 / price capped at 0.35%
  const atrPct = midPrice > 0 ? Math.min(0.0035, (atr14 / midPrice) * 0.04) : 0;
  const fixedFriction = (profile.halfSpreadBps + profile.baseSlippageBps) / 10000;
  const totalAdverseFraction = fixedFriction + atrPct;

  const rawEffective =
    side === 'BUY'
      ? midPrice * (1 + totalAdverseFraction)
      : midPrice * (1 - totalAdverseFraction);

  return {
    effectiveEntryPrice: roundTo(rawEffective, decimals),
    adverseSlippagePct: Math.round(totalAdverseFraction * 10000) / 100, // percentage e.g. 0.11%
    perSideFeeRate: profile.takerFeeRate,
  };
}

export function computeRealisticClosePnl(params: {
  trade: Pick<
    TradeRecord,
    'side' | 'market' | 'entryPrice' | 'quantity' | 'notionalValue' | 'createdAtMs'
  >;
  rawMarketExitPrice: number;
  isStopLoss?: boolean;
  decimals?: number;
  nowMs?: number;
}): {
  effectiveExitPrice: number;
  grossPnl: number;
  entryAndExitFees: number;
  overnightCarryFee: number;
  exitSlippageCost: number;
  totalFrictionCost: number;
  netRealizedPnl: number;
} {
  const {
    trade,
    rawMarketExitPrice,
    isStopLoss = false,
    decimals = 4,
    nowMs = Date.now(),
  } = params;

  const profile = MARKET_FRICTION_PROFILES[trade.market];
  // Stop-loss exits suffer 1.5x worse slippage than normal exits in real markets
  const slippageMultiplier = isStopLoss ? 1.5 : 1.0;
  const adverseExitFraction =
    ((profile.halfSpreadBps + profile.baseSlippageBps * slippageMultiplier) / 10000);

  const rawEffectiveExit =
    trade.side === 'BUY'
      ? rawMarketExitPrice * (1 - adverseExitFraction)
      : rawMarketExitPrice * (1 + adverseExitFraction);

  const effectiveExitPrice = roundTo(rawEffectiveExit, decimals);

  const grossDiff =
    trade.side === 'BUY'
      ? rawMarketExitPrice - trade.entryPrice
      : trade.entryPrice - rawMarketExitPrice;
  const grossPnl = grossDiff * trade.quantity;

  const exitSlippageCost = Math.abs(rawMarketExitPrice - effectiveExitPrice) * trade.quantity;

  const exitNotional = effectiveExitPrice * trade.quantity;
  const entryAndExitFees =
    trade.notionalValue * profile.takerFeeRate + exitNotional * profile.takerFeeRate;

  // Overnight funding / carry if held > 6 hours
  const hoursHeld = Math.max(0, (nowMs - (trade.createdAtMs || nowMs)) / 3600000);
  const overnightCarryFee =
    hoursHeld >= 6 ? trade.notionalValue * profile.dailyCarryRate * (hoursHeld / 24) : 0;

  const totalFrictionCost =
    Math.round((exitSlippageCost + entryAndExitFees + overnightCarryFee) * 100) / 100;

  const effectiveDiff =
    trade.side === 'BUY'
      ? effectiveExitPrice - trade.entryPrice
      : trade.entryPrice - effectiveExitPrice;
  const netRealizedPnl =
    Math.round((effectiveDiff * trade.quantity - entryAndExitFees - overnightCarryFee) * 100) /
    100;

  return {
    effectiveExitPrice,
    grossPnl: Math.round(grossPnl * 100) / 100,
    entryAndExitFees: Math.round(entryAndExitFees * 100) / 100,
    overnightCarryFee: Math.round(overnightCarryFee * 100) / 100,
    exitSlippageCost: Math.round(exitSlippageCost * 100) / 100,
    totalFrictionCost,
    netRealizedPnl,
  };
}

export interface TruthPerformanceMetrics {
  closedCount: number;
  winningCount: number;
  losingCount: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  maxDrawdownDollars: number;
  estimatedTotalFrictionPaid: number;
  netRealizedPnl: number;
}

export function computeTruthPerformanceMetrics(params: {
  trades: TradeRecord[];
  startingCapital: number;
}): TruthPerformanceMetrics {
  const { trades, startingCapital } = params;
  const closed = trades
    .filter((t) => t.status === 'closed')
    .sort((a, b) => a.updatedAtMs - b.updatedAtMs);

  let winningCount = 0;
  let losingCount = 0;
  let grossWins = 0;
  let grossLosses = 0;
  let estimatedTotalFrictionPaid = 0;

  let runningEquity = startingCapital;
  let peakEquity = startingCapital;
  let maxDrawdownDollars = 0;
  let maxDrawdownPct = 0;

  for (const t of closed) {
    if (t.realizedPnl > 0) {
      winningCount += 1;
      grossWins += t.realizedPnl;
    } else if (t.realizedPnl < 0) {
      losingCount += 1;
      grossLosses += Math.abs(t.realizedPnl);
    }

    const profile = MARKET_FRICTION_PROFILES[t.market] || MARKET_FRICTION_PROFILES.crypto;
    // Estimate round-trip taker fees + spread/slippage on each closed trade
    const estFriction =
      t.notionalValue * (profile.takerFeeRate * 2 + (profile.halfSpreadBps * 2 + profile.baseSlippageBps * 2) / 10000);
    estimatedTotalFrictionPaid += estFriction;

    runningEquity += t.realizedPnl;
    if (runningEquity > peakEquity) {
      peakEquity = runningEquity;
    }
    const dd = peakEquity - runningEquity;
    if (dd > maxDrawdownDollars) {
      maxDrawdownDollars = dd;
      maxDrawdownPct = peakEquity > 0 ? (dd / peakEquity) * 100 : 0;
    }
  }

  const closedCount = closed.length;
  const winRatePct = closedCount > 0 ? (winningCount / closedCount) * 100 : 0;
  const profitFactor =
    grossLosses > 0 ? grossWins / grossLosses : grossWins > 0 ? 99 : 0;
  const netRealizedPnl = closed.reduce((sum, t) => sum + t.realizedPnl, 0);

  return {
    closedCount,
    winningCount,
    losingCount,
    winRatePct: Math.round(winRatePct * 10) / 10,
    profitFactor: Math.round(profitFactor * 100) / 100,
    maxDrawdownPct: Math.round(maxDrawdownPct * 100) / 100,
    maxDrawdownDollars: Math.round(maxDrawdownDollars * 100) / 100,
    estimatedTotalFrictionPaid: Math.round(estimatedTotalFrictionPaid * 100) / 100,
    netRealizedPnl: Math.round(netRealizedPnl * 100) / 100,
  };
}
