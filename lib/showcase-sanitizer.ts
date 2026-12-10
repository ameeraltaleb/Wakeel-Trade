import { computeTruthPerformanceMetrics } from './realism-engine';
import {
  AIEmployeeData,
  DecisionLogRecord,
  MarketSnapshot,
  PublicDecisionSummary,
  PublicEmployeeSummary,
  PublicShowcasePayload,
  PublicTradeSummary,
  TradeRecord,
  createDefaultEmployees,
} from './types';

export function computeTradeReturnPct(
  trade: Pick<
    TradeRecord,
    'side' | 'status' | 'entryPrice' | 'currentPrice' | 'exitPrice'
  >,
  livePrice?: number
): number {
  if (trade.status === 'blocked' || trade.entryPrice <= 0) return 0;
  const activePx =
    trade.status === 'closed'
      ? trade.exitPrice > 0
        ? trade.exitPrice
        : trade.currentPrice
      : livePrice ?? trade.currentPrice ?? trade.entryPrice;
  const diff =
    trade.side === 'BUY'
      ? activePx - trade.entryPrice
      : trade.entryPrice - activePx;
  return Math.round((diff / trade.entryPrice) * 10000) / 100;
}

export function buildPublicShowcasePayload(params: {
  employees: AIEmployeeData[];
  trades: TradeRecord[];
  decisionLogs: DecisionLogRecord[];
  snapshots?: MarketSnapshot[];
  startingCapital?: number;
  autoPilotEnabled?: boolean;
}): PublicShowcasePayload {
  const {
    employees,
    trades,
    decisionLogs,
    snapshots = [],
    startingCapital = 100000,
    autoPilotEnabled = false,
  } = params;

  const snapMap = new Map<string, MarketSnapshot>();
  for (const s of snapshots) {
    snapMap.set(s.symbol, s);
  }

  const truth = computeTruthPerformanceMetrics({
    trades,
    startingCapital,
  });

  // Compute aggregate percentage return including open unrealized mark-to-market return
  let unrealizedDelta = 0;
  let openTradesCount = 0;
  let closedTradesCount = 0;
  let blockedTradesCount = 0;

  for (const t of trades) {
    if (t.status === 'open') {
      openTradesCount++;
      const livePx = snapMap.get(t.symbol)?.price ?? t.currentPrice;
      const diff = t.side === 'BUY' ? livePx - t.entryPrice : t.entryPrice - livePx;
      unrealizedDelta += diff * t.quantity;
    } else if (t.status === 'closed') {
      closedTradesCount++;
    } else if (t.status === 'blocked') {
      blockedTradesCount++;
    }
  }

  const totalReturnPct =
    startingCapital > 0
      ? Math.round(
          ((truth.netRealizedPnl + unrealizedDelta) / startingCapital) * 10000
        ) / 100
      : 0;

  const sourceEmployees =
    employees.length > 0 ? employees : createDefaultEmployees('public');

  const publicEmployees: PublicEmployeeSummary[] = sourceEmployees.map((e) => ({
    role: e.role,
    name: e.name,
    title: e.title,
    active: e.active && e.hired,
    style: e.style,
    timeframe: e.timeframe,
    decisionsCount: e.decisionsCount,
  }));

  const publicTrades: PublicTradeSummary[] = trades.slice(0, 30).map((t) => {
    const livePx = snapMap.get(t.symbol)?.price ?? t.currentPrice;
    return {
      id: t.id,
      symbol: t.symbol,
      assetName: t.assetName,
      market: t.market,
      exchange: t.exchange,
      side: t.side,
      status: t.status,
      entryPrice: t.entryPrice,
      currentPrice: livePx,
      exitPrice: t.exitPrice,
      stopLoss: t.stopLoss,
      takeProfit: t.takeProfit,
      returnPct: computeTradeReturnPct(t, livePx),
      confidence: t.confidence,
      closeReason: t.closeReason,
      decisionLogId: t.decisionLogId,
      createdAtMs: t.createdAtMs,
    };
  });

  const publicDecisions: PublicDecisionSummary[] = decisionLogs
    .slice(0, 15)
    .map((d) => ({
      id: d.id,
      symbol: d.symbol,
      market: d.market,
      exchange: d.exchange,
      finalAction: d.finalAction,
      consensusScore: d.consensusScore,
      technicalVerdict: d.technicalVerdict,
      technicalSummary: d.technicalSummary,
      newsVerdict: d.newsVerdict,
      newsSummary: d.newsSummary,
      newsSources: d.newsSources.slice(0, 8),
      executorVerdict: d.executorVerdict,
      executorSummary: d.executorSummary,
      riskFirewallPassed: d.riskFirewallPassed,
      riskFirewallReason: d.riskFirewallReason,
      proposedEntry: d.proposedEntry,
      proposedStopLoss: d.proposedStopLoss,
      proposedTakeProfit: d.proposedTakeProfit,
      createdAtMs: d.createdAtMs,
    }));

  return {
    totalReturnPct,
    winRatePct: truth.winRatePct,
    profitFactor: truth.profitFactor,
    openTradesCount,
    closedTradesCount,
    blockedTradesCount,
    autoPilotActive: autoPilotEnabled,
    updatedAtMs: Date.now(),
    employees: publicEmployees,
    trades: publicTrades,
    decisions: publicDecisions,
  };
}
