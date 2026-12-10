export type MarketCategory = 'crypto' | 'stocks' | 'forex';
export type AgentRole = 'technical' | 'news' | 'executor';
export type AgentStyle = 'conservative' | 'balanced' | 'aggressive';
export type Timeframe = '15m' | '1h' | '4h' | '1d';
export type TradeSide = 'BUY' | 'SELL';
export type TradeStatus = 'open' | 'closed' | 'blocked';
export type DecisionAction = 'BUY' | 'SELL' | 'HOLD' | 'BLOCKED';
export type ExecutionRoute = 'autonomous_engine' | 'exchange_bridge';

export interface AssetDefinition {
  symbol: string;
  nameAr: string;
  market: MarketCategory;
  exchange: string;
  binanceSymbol?: string;
  yahooSymbol?: string;
  basePrice: number;
  volatility: number;
  decimals: number;
}

export interface CandlePoint {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface TechnicalIndicators {
  ema20: number;
  ema50: number;
  rsi14: number;
  macd: number;
  macdSignal: number;
  atr14: number;
  support: number;
  resistance: number;
  trend: 'صاعد' | 'هابط' | 'عرضي';
}

export interface MarketSnapshot {
  symbol: string;
  nameAr: string;
  market: MarketCategory;
  exchange: string;
  price: number;
  change24hPct: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  decimals: number;
  feedStatus: 'live' | 'market_reference';
  feedSource: string;
  updatedAt: string;
  candles: CandlePoint[];
  indicators: TechnicalIndicators;
}

export interface ExchangeConnectorStatus {
  id: string;
  name: string;
  market: MarketCategory;
  marketLabelAr: string;
  roleAr: string;
  feedMode: 'تغذية أسعار حية' | 'تغذية سوقية مرجعية';
  bridgeConfigured: boolean;
  envHint: string;
  supportedPairs: string[];
}

export interface PortfolioData {
  ownerId: string;
  cashBalance: number;
  startingCapital: number;
  realizedPnl: number;
  dailyRealizedPnl: number;
  dailyResetDate: string;
  autoPilotEnabled: boolean;
  emergencyStopActive: boolean;
  selectedWatchlist: string[];
}

export interface RiskPolicyData {
  ownerId: string;
  maxRiskPerTradePct: number;
  maxDailyLossPct: number;
  maxOpenPositions: number;
  minRiskRewardRatio: number;
  minTeamConfidence: number;
  allowCrypto: boolean;
  allowStocks: boolean;
  allowForex: boolean;
  trailingStopEnabled: boolean;
}

export interface AIEmployeeData {
  id: string;
  ownerId: string;
  role: AgentRole;
  name: string;
  title: string;
  hired: boolean;
  active: boolean;
  style: AgentStyle;
  timeframe: Timeframe;
  voteWeight: number;
  customMandate: string;
  decisionsCount: number;
}

export interface TradeRecord {
  id: string;
  ownerId: string;
  symbol: string;
  assetName: string;
  market: MarketCategory;
  exchange: string;
  side: TradeSide;
  status: TradeStatus;
  entryPrice: number;
  currentPrice: number;
  exitPrice: number;
  quantity: number;
  notionalValue: number;
  stopLoss: number;
  takeProfit: number;
  riskAmount: number;
  realizedPnl: number;
  confidence: number;
  closeReason: string;
  decisionLogId: string;
  executionRoute: ExecutionRoute;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DecisionLogRecord {
  id: string;
  ownerId: string;
  symbol: string;
  market: MarketCategory;
  exchange: string;
  finalAction: DecisionAction;
  consensusScore: number;
  technicalVerdict: string;
  technicalSummary: string;
  newsVerdict: string;
  newsSummary: string;
  newsSources: string[];
  executorVerdict: string;
  executorSummary: string;
  riskFirewallPassed: boolean;
  riskFirewallReason: string;
  proposedEntry: number;
  proposedStopLoss: number;
  proposedTakeProfit: number;
  createdAtMs: number;
}

export const PRIVATE_OWNER_EMAIL = 'ameeraltaleb@gmail.com';

export interface CommitteeEvaluationResponse {
  symbol: string;
  assetName: string;
  market: MarketCategory;
  exchange: string;
  marketSnapshot: MarketSnapshot;
  technical: {
    verdict: 'BUY' | 'SELL' | 'HOLD';
    confidence: number;
    summary: string;
    keyLevels: string;
  };
  news: {
    verdict: 'BUY' | 'SELL' | 'HOLD';
    confidence: number;
    sentiment: 'إيجابي' | 'سلبي' | 'محايد';
    summary: string;
    sources: string[];
  };
  executor: {
    proposedAction: 'BUY' | 'SELL' | 'HOLD';
    consensusScore: number;
    entryPrice: number;
    midPrice: number;
    stopLoss: number;
    takeProfit: number;
    summary: string;
    failureScenario: string;
  };
  riskFirewall: {
    passed: boolean;
    reason: string;
    finalAction: DecisionAction;
    quantity: number;
    notionalValue: number;
    riskAmount: number;
    riskRewardRatio: number;
    executionRoute: ExecutionRoute;
    spreadAndSlippagePct: number;
    estimatedRoundTripFee: number;
    liveFeedVerified: boolean;
  };
}

export interface CloudWorkerConfig {
  reportIntervalHours: 0.5 | 1 | 4 | 12 | 24;
  instantTradeAlerts: boolean;
  strictLiveOnly: boolean;
}

export interface CloudWorkerStatusPayload {
  telegramConfigured: boolean;
  cronSecretConfigured: boolean;
  ownerEmail: string;
  lastTickAt: string | null;
  lastReportAt: string | null;
  totalTicks: number;
  lastTickSummary: string;
  configSyncedAt: string | null;
  pendingTradesCount: number;
  pendingLogsCount: number;
  pendingTrades: TradeRecord[];
  pendingLogs: DecisionLogRecord[];
  workerPortfolio: PortfolioData | null;
  workerSettings: CloudWorkerConfig;
  alpacaPaper?: {
    configured: boolean;
    connected: boolean;
    mode: 'paper' | 'live';
    equity: number | null;
    buyingPower: number | null;
    cash: number | null;
    accountStatus: string | null;
    error?: string;
  };
  binanceBridge?: {
    configured: boolean;
    connected: boolean;
    mode: 'testnet' | 'live';
    usdtFree: number | null;
    canTrade: boolean;
    activeBalancesCount: number;
    error?: string;
  };
}

export const SUPPORTED_ASSETS: AssetDefinition[] = [
  // Crypto (Binance)
  {
    symbol: 'BTC/USDT',
    nameAr: 'بيتكوين',
    market: 'crypto',
    exchange: 'Binance',
    binanceSymbol: 'BTCUSDT',
    basePrice: 94250,
    volatility: 0.018,
    decimals: 2,
  },
  {
    symbol: 'ETH/USDT',
    nameAr: 'إيثيريوم',
    market: 'crypto',
    exchange: 'Binance',
    binanceSymbol: 'ETHUSDT',
    basePrice: 3420,
    volatility: 0.022,
    decimals: 2,
  },
  {
    symbol: 'SOL/USDT',
    nameAr: 'سولانا',
    market: 'crypto',
    exchange: 'Binance',
    binanceSymbol: 'SOLUSDT',
    basePrice: 218.5,
    volatility: 0.032,
    decimals: 2,
  },
  {
    symbol: 'XRP/USDT',
    nameAr: 'ريبل',
    market: 'crypto',
    exchange: 'Binance',
    binanceSymbol: 'XRPUSDT',
    basePrice: 2.34,
    volatility: 0.028,
    decimals: 4,
  },
  // US Stocks (Alpaca)
  {
    symbol: 'NVDA',
    nameAr: 'إنفيديا',
    market: 'stocks',
    exchange: 'Alpaca',
    yahooSymbol: 'NVDA',
    basePrice: 142.8,
    volatility: 0.021,
    decimals: 2,
  },
  {
    symbol: 'AAPL',
    nameAr: 'آبل',
    market: 'stocks',
    exchange: 'Alpaca',
    yahooSymbol: 'AAPL',
    basePrice: 238.4,
    volatility: 0.012,
    decimals: 2,
  },
  {
    symbol: 'MSFT',
    nameAr: 'مايكروسوفت',
    market: 'stocks',
    exchange: 'Alpaca',
    yahooSymbol: 'MSFT',
    basePrice: 446.2,
    volatility: 0.013,
    decimals: 2,
  },
  {
    symbol: 'TSLA',
    nameAr: 'تسلا',
    market: 'stocks',
    exchange: 'Alpaca',
    yahooSymbol: 'TSLA',
    basePrice: 368.5,
    volatility: 0.031,
    decimals: 2,
  },
];

export const DEFAULT_WATCHLIST = [
  'BTC/USDT',
  'ETH/USDT',
  'SOL/USDT',
  'NVDA',
  'AAPL',
  'MSFT',
];

export function getTodayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createDefaultPortfolio(ownerId: string): PortfolioData {
  return {
    ownerId,
    cashBalance: 100000,
    startingCapital: 100000,
    realizedPnl: 0,
    dailyRealizedPnl: 0,
    dailyResetDate: getTodayDateStr(),
    autoPilotEnabled: false,
    emergencyStopActive: false,
    selectedWatchlist: [...DEFAULT_WATCHLIST],
  };
}

export function createDefaultRiskPolicy(ownerId: string): RiskPolicyData {
  return {
    ownerId,
    maxRiskPerTradePct: 1.5,
    maxDailyLossPct: 4.0,
    maxOpenPositions: 5,
    minRiskRewardRatio: 1.5,
    minTeamConfidence: 60,
    allowCrypto: true,
    allowStocks: true,
    allowForex: false,
    trailingStopEnabled: true,
  };
}

export function createDefaultEmployees(ownerId: string): AIEmployeeData[] {
  return [
    {
      id: `${ownerId}_technical`,
      ownerId,
      role: 'technical',
      name: 'طارق المنصور',
      title: 'المحلل الفني والكمي',
      hired: true,
      active: true,
      style: 'balanced',
      timeframe: '1h',
      voteWeight: 35,
      customMandate:
        'التركيز على تقاطعات المتوسطات المتحركة EMA20/EMA50، مؤشر القوة النسبية RSI، واختراقات الدعم والمقاومة لاقتناص الفرص الواضحة.',
      decisionsCount: 0,
    },
    {
      id: `${ownerId}_news`,
      ownerId,
      role: 'news',
      name: 'نورة العتيبي',
      title: 'محللة الأخبار والمشاعر الكلية',
      hired: true,
      active: true,
      style: 'balanced',
      timeframe: '4h',
      voteWeight: 30,
      customMandate:
        'رصد الأخبار العاجلة، نتائج أرباح الشركات، وتدفقات السيولة المؤسسية لدعم الصفقات المتوافقة مع الزخم السوقي.',
      decisionsCount: 0,
    },
    {
      id: `${ownerId}_executor`,
      ownerId,
      role: 'executor',
      name: 'فيصل الحربي',
      title: 'منفذ الصفقات ومدير المخاطر',
      hired: true,
      active: true,
      style: 'balanced',
      timeframe: '1h',
      voteWeight: 35,
      customMandate:
        'تحويل فرص الفريق المدروسة إلى صفقات منظمة بوقف خسارة وجني أرباح محسوب بدقة مع حماية رأس المال.',
      decisionsCount: 0,
    },
  ];
}

export const MARKET_LABELS_AR: Record<MarketCategory, string> = {
  crypto: 'العملات الرقمية',
  stocks: 'الأسهم الأمريكية',
  forex: 'سجل تاريخي',
};

export const STYLE_LABELS_AR: Record<AgentStyle, string> = {
  conservative: 'محافظ',
  balanced: 'متوازن',
  aggressive: 'هجومي',
};

export interface PublicEmployeeSummary {
  role: AgentRole;
  name: string;
  title: string;
  active: boolean;
  style: AgentStyle;
  timeframe: Timeframe;
  decisionsCount: number;
}

export interface PublicTradeSummary {
  id: string;
  symbol: string;
  assetName: string;
  market: MarketCategory;
  exchange: string;
  side: TradeSide;
  status: TradeStatus;
  entryPrice: number;
  currentPrice: number;
  exitPrice: number;
  stopLoss: number;
  takeProfit: number;
  returnPct: number;
  confidence: number;
  closeReason: string;
  decisionLogId: string;
  createdAtMs: number;
}

export interface PublicDecisionSummary {
  id: string;
  symbol: string;
  market: MarketCategory;
  exchange: string;
  finalAction: DecisionAction;
  consensusScore: number;
  technicalVerdict: string;
  technicalSummary: string;
  newsVerdict: string;
  newsSummary: string;
  newsSources: string[];
  executorVerdict: string;
  executorSummary: string;
  riskFirewallPassed: boolean;
  riskFirewallReason: string;
  proposedEntry: number;
  proposedStopLoss: number;
  proposedTakeProfit: number;
  createdAtMs: number;
}

export interface PublicShowcasePayload {
  totalReturnPct: number;
  winRatePct: number;
  profitFactor: number;
  openTradesCount: number;
  closedTradesCount: number;
  blockedTradesCount: number;
  autoPilotActive: boolean;
  updatedAtMs: number;
  employees: PublicEmployeeSummary[];
  trades: PublicTradeSummary[];
  decisions: PublicDecisionSummary[];
}
