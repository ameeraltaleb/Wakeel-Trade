import {
  DecisionAction,
  ExecutionRoute,
  MarketCategory,
  PortfolioData,
  RiskPolicyData,
  TradeRecord,
} from './types';
import {
  calculateRealisticEntryFill,
  MARKET_FRICTION_PROFILES,
} from './realism-engine';

export interface RiskFirewallInput {
  symbol: string;
  market: MarketCategory;
  exchange: string;
  decimals: number;
  proposedAction: 'BUY' | 'SELL' | 'HOLD';
  consensusScore: number;
  entryPrice: number; // raw market mid price
  atr14?: number;
  feedStatus?: 'live' | 'market_reference';
  strictLiveOnly?: boolean;
  stopLoss: number;
  takeProfit: number;
  portfolio: Pick<
    PortfolioData,
    'cashBalance' | 'startingCapital' | 'dailyRealizedPnl' | 'emergencyStopActive'
  >;
  riskPolicy: RiskPolicyData;
  openTrades: Array<Pick<TradeRecord, 'symbol' | 'notionalValue'>>;
}

export interface RiskFirewallResult {
  passed: boolean;
  reason: string;
  finalAction: DecisionAction;
  quantity: number;
  notionalValue: number;
  riskAmount: number;
  riskRewardRatio: number;
  executionRoute: ExecutionRoute;
  effectiveEntryPrice: number;
  spreadAndSlippagePct: number;
  estimatedRoundTripFee: number;
  liveFeedVerified: boolean;
  sanitizedStopLoss: number;
  sanitizedTakeProfit: number;
}

function roundTo(n: number, decimals: number): number {
  const f = Math.pow(10, decimals);
  return Math.round(n * f) / f;
}

function detectExecutionRoute(market: MarketCategory): ExecutionRoute {
  if (
    market === 'crypto' &&
    process.env.BINANCE_API_KEY &&
    process.env.BINANCE_API_SECRET
  ) {
    return 'exchange_bridge';
  }
  if (
    market === 'stocks' &&
    process.env.ALPACA_API_KEY &&
    process.env.ALPACA_API_SECRET
  ) {
    return 'exchange_bridge';
  }
  return 'autonomous_engine';
}

export function evaluateRiskFirewall(
  input: RiskFirewallInput
): RiskFirewallResult {
  const {
    symbol,
    market,
    decimals,
    proposedAction,
    consensusScore,
    entryPrice,
    atr14 = 0,
    feedStatus = 'live',
    strictLiveOnly = true,
    stopLoss,
    takeProfit,
    portfolio,
    riskPolicy,
    openTrades,
  } = input;

  const executionRoute = detectExecutionRoute(market);
  const liveFeedVerified = feedStatus === 'live';

  const reject = (
    reason: string,
    action: DecisionAction = 'BLOCKED',
    effectivePx = entryPrice,
    slippagePct = 0
  ): RiskFirewallResult => ({
    passed: false,
    reason,
    finalAction: action,
    quantity: 0,
    notionalValue: 0,
    riskAmount: 0,
    riskRewardRatio: 0,
    executionRoute,
    effectiveEntryPrice: roundTo(effectivePx, decimals),
    spreadAndSlippagePct: slippagePct,
    estimatedRoundTripFee: 0,
    liveFeedVerified,
    sanitizedStopLoss: roundTo(stopLoss, decimals),
    sanitizedTakeProfit: roundTo(takeProfit, decimals),
  });

  if (portfolio.emergencyStopActive) {
    return reject('إيقاف الطوارئ الفوري مفعل — جدار المخاطر يمنع فتح أي صفقة جديدة.');
  }

  if (
    (market === 'crypto' && !riskPolicy.allowCrypto) ||
    (market === 'stocks' && !riskPolicy.allowStocks) ||
    (market === 'forex' && !riskPolicy.allowForex)
  ) {
    return reject('هذا السوق معطل حالياً في إعدادات جدار المخاطر الخاص بك.');
  }

  const maxDailyLossDollars =
    portfolio.startingCapital * (riskPolicy.maxDailyLossPct / 100);
  if (portfolio.dailyRealizedPnl <= -maxDailyLossDollars) {
    return reject(
      `تم تفعيل قاطع الدائرة اليومي: تجاوزت الخسارة اليومية الحد الأقصى المسموح (${riskPolicy.maxDailyLossPct}%).`
    );
  }

  if (proposedAction === 'HOLD') {
    return reject(
      'أوصى الفريق بالانتظار والمراقبة لعدم اكتمال شروط الدخول عالية الجودة.',
      'HOLD'
    );
  }

  // Strict Realism Gate: refuse execution on non-live / closed market quotes
  if (strictLiveOnly && !liveFeedVerified) {
    return reject(
      'بوابة الواقعية الصارمة: السوق مغلق حالياً أو لا تتوفر تغذية سعر حية موثّقة 100% — يُحظر التنفيذ على الأسعار التقديرية.'
    );
  }

  if (openTrades.length >= riskPolicy.maxOpenPositions) {
    return reject(
      `تم بلوغ الحد الأقصى للصفقات المفتوحة المتزامنة (${riskPolicy.maxOpenPositions} صفقات).`
    );
  }

  if (openTrades.some((t) => t.symbol === symbol)) {
    return reject(
      `يوجد مركز مفتوح بالفعل على ${symbol} — يمنع جدار المخاطر مضاعفة التعرض لنفس الأصل.`
    );
  }

  if (consensusScore < riskPolicy.minTeamConfidence) {
    return reject(
      `درجة إجماع الفريق (${consensusScore}%) أقل من الحد الأدنى المطلوب (${riskPolicy.minTeamConfidence}%).`
    );
  }

  if (!Number.isFinite(entryPrice) || entryPrice <= 0) {
    return reject('سعر الدخول غير صالح للتنفيذ.');
  }

  // Apply realistic Bid/Ask half-spread + ATR-linked adverse slippage to entry
  const realisticFill = calculateRealisticEntryFill({
    midPrice: entryPrice,
    side: proposedAction,
    market,
    atr14,
    decimals,
  });

  const effectiveEntry = realisticFill.effectiveEntryPrice;
  const frictionProfile = MARKET_FRICTION_PROFILES[market];

  const validBuyGeometry =
    proposedAction === 'BUY' &&
    stopLoss < effectiveEntry &&
    takeProfit > effectiveEntry;
  const validSellGeometry =
    proposedAction === 'SELL' &&
    stopLoss > effectiveEntry &&
    takeProfit < effectiveEntry;

  if (!validBuyGeometry && !validSellGeometry) {
    return reject(
      'مستويات وقف الخسارة وجني الأرباح غير متسقة مع سعر التنفيذ الفعلي بعد احتساب الفارق السعري والانزلاق.',
      'BLOCKED',
      effectiveEntry,
      realisticFill.adverseSlippagePct
    );
  }

  // Account for round-trip taker commissions inside net Reward/Risk ratio!
  const roundTripFeePerUnit = effectiveEntry * (frictionProfile.takerFeeRate * 2);
  const stopDistance = Math.abs(effectiveEntry - stopLoss) + roundTripFeePerUnit;
  const netTargetDistance = Math.abs(takeProfit - effectiveEntry) - roundTripFeePerUnit;

  if (stopDistance <= 0 || netTargetDistance <= 0) {
    return reject(
      'الهدف المقترح لا يغطي تكاليف العمولة والانزلاق السعري — تم رفض الصفقة حفاظاً على الواقعية.',
      'BLOCKED',
      effectiveEntry,
      realisticFill.adverseSlippagePct
    );
  }

  const riskRewardRatio = roundTo(netTargetDistance / stopDistance, 2);
  if (riskRewardRatio < riskPolicy.minRiskRewardRatio) {
    return reject(
      `نسبة العائد للمخاطرة الصافية بعد العمولات والانزلاق (${riskRewardRatio}:1) أقل من الحد الأدنى المعتمد (${riskPolicy.minRiskRewardRatio}:1).`,
      'BLOCKED',
      effectiveEntry,
      realisticFill.adverseSlippagePct
    );
  }

  const deployedNotional = openTrades.reduce((sum, t) => sum + t.notionalValue, 0);
  const totalEquity = Math.max(portfolio.cashBalance + deployedNotional, 1000);
  const maxRiskDollars = totalEquity * (riskPolicy.maxRiskPerTradePct / 100);

  let quantity = maxRiskDollars / stopDistance;
  let notionalValue = quantity * effectiveEntry;

  // Hard concentration cap: no single trade exceeds 28% of equity or 92% of cash
  const maxNotionalCap = Math.min(portfolio.cashBalance * 0.92, totalEquity * 0.28);
  if (notionalValue > maxNotionalCap) {
    notionalValue = maxNotionalCap;
    quantity = notionalValue / effectiveEntry;
  }

  if (notionalValue < 100 || portfolio.cashBalance < notionalValue) {
    return reject(
      'السيولة النقدية المتاحة غير كافية لفتح المركز ضمن حدود المخاطرة.',
      'BLOCKED',
      effectiveEntry,
      realisticFill.adverseSlippagePct
    );
  }

  const qtyDecimals = effectiveEntry > 1000 ? 4 : effectiveEntry > 10 ? 3 : 2;
  const finalQty = roundTo(quantity, qtyDecimals);
  const finalNotional = roundTo(finalQty * effectiveEntry, 2);
  const finalRiskAmount = roundTo(finalQty * stopDistance, 2);
  const estimatedRoundTripFee = roundTo(
    finalNotional * (frictionProfile.takerFeeRate * 2),
    2
  );

  if (finalQty <= 0 || finalNotional < 50) {
    return reject(
      'حجم الصفقة المحسوب أصغر من الحد الأدنى للتنفيذ.',
      'BLOCKED',
      effectiveEntry,
      realisticFill.adverseSlippagePct
    );
  }

  return {
    passed: true,
    reason: `اجتازت الصفقة جدار المخاطر وبوابة الواقعية — سعر تنفيذ فعلي $${effectiveEntry} (انزلاق وفارق ${realisticFill.adverseSlippagePct}%)، عمولة ذهاب وإياب ~$${estimatedRoundTripFee.toFixed(
      2
    )}، عائد صافٍ ${riskRewardRatio}:1.`,
    finalAction: proposedAction,
    quantity: finalQty,
    notionalValue: finalNotional,
    riskAmount: finalRiskAmount,
    riskRewardRatio,
    executionRoute,
    effectiveEntryPrice: effectiveEntry,
    spreadAndSlippagePct: realisticFill.adverseSlippagePct,
    estimatedRoundTripFee,
    liveFeedVerified,
    sanitizedStopLoss: roundTo(stopLoss, decimals),
    sanitizedTakeProfit: roundTo(takeProfit, decimals),
  };
}
