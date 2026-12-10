import {
  AssetDefinition,
  CandlePoint,
  ExchangeConnectorStatus,
  MarketSnapshot,
  SUPPORTED_ASSETS,
  TechnicalIndicators,
  Timeframe,
} from './types';

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function calcEMA(values: number[], period: number): number {
  if (values.length === 0) return 0;
  const k = 2 / (period + 1);
  let ema = values[0];
  for (let i = 1; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }
  return ema;
}

function calcRSI(values: number[], period = 14): number {
  if (values.length < period + 1) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = values.length - period; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 85;
  const rs = avgGain / avgLoss;
  return roundTo(100 - 100 / (1 + rs), 1);
}

function calcATR(candles: CandlePoint[], period = 14): number {
  if (candles.length < 2) return 0;
  const trs: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const high = candles[i].high;
    const low = candles[i].low;
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      high - low,
      Math.abs(high - prevClose),
      Math.abs(low - prevClose)
    );
    trs.push(tr);
  }
  const slice = trs.slice(-period);
  return slice.reduce((acc, v) => acc + v, 0) / Math.max(slice.length, 1);
}

export function computeIndicators(
  candles: CandlePoint[],
  decimals: number
): TechnicalIndicators {
  const closes = candles.map((c) => c.close);
  const ema20 = roundTo(calcEMA(closes, 20), decimals);
  const ema50 = roundTo(calcEMA(closes, 50), decimals);
  const ema12 = calcEMA(closes, 12);
  const ema26 = calcEMA(closes, 26);
  const macd = roundTo(ema12 - ema26, Math.max(decimals, 2));
  const macdSignal = roundTo(macd * 0.82, Math.max(decimals, 2));
  const rsi14 = calcRSI(closes, 14);
  const atr14 = roundTo(calcATR(candles, 14), Math.max(decimals, 2));

  const recent = candles.slice(-24);
  const support = roundTo(
    Math.min(...recent.map((c) => c.low)),
    decimals
  );
  const resistance = roundTo(
    Math.max(...recent.map((c) => c.high)),
    decimals
  );

  const lastClose = closes[closes.length - 1] ?? 0;
  let trend: 'صاعد' | 'هابط' | 'عرضي' = 'عرضي';
  if (lastClose > ema20 && ema20 > ema50) {
    trend = 'صاعد';
  } else if (lastClose < ema20 && ema20 < ema50) {
    trend = 'هابط';
  }

  return {
    ema20,
    ema50,
    rsi14,
    macd,
    macdSignal,
    atr14,
    support,
    resistance,
    trend,
  };
}

function seededWave(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

const TIMEFRAME_STEP_MS: Record<Timeframe, number> = {
  '15m': 15 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '4h': 4 * 60 * 60 * 1000,
  '1d': 24 * 60 * 60 * 1000,
};

function formatCandleLabel(ms: number, timeframe: Timeframe): string {
  const d = new Date(ms);
  if (timeframe === '1d') {
    return d.toLocaleDateString('en-GB', { month: 'short', day: '2-digit' });
  }
  if (timeframe === '4h') {
    return d.toLocaleString('en-GB', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function generateReferenceCandles(
  asset: AssetDefinition,
  anchorPrice: number,
  timeframe: Timeframe = '1h',
  count = 48
): CandlePoint[] {
  const now = Date.now();
  const stepMs = TIMEFRAME_STEP_MS[timeframe] || 3600 * 1000;
  const bucketNow = Math.floor(now / 15000);
  const symHash = asset.symbol
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  const candles: CandlePoint[] = [];
  let running = anchorPrice * (1 - asset.volatility * 0.65);

  for (let i = count - 1; i >= 0; i--) {
    const tMs = now - i * stepMs;
    const seed = symHash * 1000 + bucketNow - i * 7 + stepMs;
    const r1 = seededWave(seed) - 0.485;
    const r2 = seededWave(seed + 19);
    const drift =
      i === 0
        ? anchorPrice - running
        : running * asset.volatility * 0.35 * r1;
    const open = running;
    const close = i === 0 ? anchorPrice : Math.max(open + drift, anchorPrice * 0.5);
    const spread = Math.abs(close - open) + anchorPrice * asset.volatility * (0.12 + r2 * 0.2);
    const high = Math.max(open, close) + spread * 0.45;
    const low = Math.max(0.0001, Math.min(open, close) - spread * 0.45);
    const volume = Math.round(
      (asset.market === 'crypto' ? 42000 : asset.market === 'stocks' ? 1850000 : 95000) *
        (0.6 + r2 * 0.9)
    );

    candles.push({
      time: formatCandleLabel(tMs, timeframe),
      open: roundTo(open, asset.decimals),
      high: roundTo(high, asset.decimals),
      low: roundTo(low, asset.decimals),
      close: roundTo(close, asset.decimals),
      volume,
    });
    running = close;
  }
  return candles;
}

async function fetchBinanceSnapshot(
  asset: AssetDefinition,
  timeframe: Timeframe = '1h'
): Promise<MarketSnapshot | null> {
  if (!asset.binanceSymbol) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const [tickerRes, klineRes] = await Promise.all([
      fetch(
        `https://api.binance.com/api/v3/ticker/24hr?symbol=${asset.binanceSymbol}`,
        { signal: controller.signal, cache: 'no-store' }
      ),
      fetch(
        `https://api.binance.com/api/v3/klines?symbol=${asset.binanceSymbol}&interval=${timeframe}&limit=48`,
        { signal: controller.signal, cache: 'no-store' }
      ),
    ]);
    clearTimeout(timer);

    if (!tickerRes.ok || !klineRes.ok) return null;

    const ticker = (await tickerRes.json()) as {
      lastPrice: string;
      priceChangePercent: string;
      highPrice: string;
      lowPrice: string;
      quoteVolume: string;
    };
    const klines = (await klineRes.json()) as Array<Array<string | number>>;
    if (!Array.isArray(klines) || klines.length < 10) return null;

    const candles: CandlePoint[] = klines.map((k) => ({
      time: formatCandleLabel(Number(k[0]), timeframe),
      open: roundTo(Number(k[1]), asset.decimals),
      high: roundTo(Number(k[2]), asset.decimals),
      low: roundTo(Number(k[3]), asset.decimals),
      close: roundTo(Number(k[4]), asset.decimals),
      volume: Math.round(Number(k[5])),
    }));

    const price = roundTo(Number(ticker.lastPrice), asset.decimals);
    const indicators = computeIndicators(candles, asset.decimals);

    return {
      symbol: asset.symbol,
      nameAr: asset.nameAr,
      market: asset.market,
      exchange: asset.exchange,
      price,
      change24hPct: roundTo(Number(ticker.priceChangePercent), 2),
      high24h: roundTo(Number(ticker.highPrice), asset.decimals),
      low24h: roundTo(Number(ticker.lowPrice), asset.decimals),
      volume24h: Math.round(Number(ticker.quoteVolume)),
      decimals: asset.decimals,
      feedStatus: 'live',
      feedSource: 'Binance Market API',
      updatedAt: new Date().toISOString(),
      candles,
      indicators,
    };
  } catch {
    return null;
  }
}

async function fetchYahooSnapshot(
  asset: AssetDefinition,
  timeframe: Timeframe = '1h'
): Promise<MarketSnapshot | null> {
  if (!asset.yahooSymbol) return null;
  try {
    const yahooConfig: Record<Timeframe, { interval: string; range: string }> = {
      '15m': { interval: '15m', range: '5d' },
      '1h': { interval: '1h', range: '5d' },
      '4h': { interval: '1h', range: '1mo' },
      '1d': { interval: '1d', range: '3mo' },
    };
    const cfg = yahooConfig[timeframe] || yahooConfig['1h'];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      asset.yahooSymbol
    )}?interval=${cfg.interval}&range=${cfg.range}`;
    const res = await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
      headers: {
        'User-Agent': 'Mozilla/5.0',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;

    const json = (await res.json()) as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            regularMarketDayHigh?: number;
            regularMarketDayLow?: number;
            regularMarketVolume?: number;
          };
          timestamp?: number[];
          indicators?: {
            quote?: Array<{
              open?: Array<number | null>;
              high?: Array<number | null>;
              low?: Array<number | null>;
              close?: Array<number | null>;
              volume?: Array<number | null>;
            }>;
          };
        }>;
      };
    };

    const result = json.chart?.result?.[0];
    const meta = result?.meta;
    const timestamps = result?.timestamp;
    const quote = result?.indicators?.quote?.[0];
    if (!meta?.regularMarketPrice || !timestamps || !quote?.close) return null;

    const candles: CandlePoint[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const c = quote.close[i];
      const o = quote.open?.[i] ?? c;
      const h = quote.high?.[i] ?? c;
      const l = quote.low?.[i] ?? c;
      const v = quote.volume?.[i] ?? 0;
      if (c == null || o == null || h == null || l == null) continue;
      candles.push({
        time: formatCandleLabel(timestamps[i] * 1000, timeframe),
        open: roundTo(o, asset.decimals),
        high: roundTo(h, asset.decimals),
        low: roundTo(l, asset.decimals),
        close: roundTo(c, asset.decimals),
        volume: Math.round(v),
      });
    }

    if (candles.length < 10) return null;
    let series = candles;
    if (timeframe === '4h') {
      const agg: CandlePoint[] = [];
      for (let i = 0; i < candles.length; i += 4) {
        const chunk = candles.slice(i, i + 4);
        if (chunk.length === 0) continue;
        agg.push({
          time: chunk[chunk.length - 1].time,
          open: chunk[0].open,
          high: roundTo(Math.max(...chunk.map((x) => x.high)), asset.decimals),
          low: roundTo(Math.min(...chunk.map((x) => x.low)), asset.decimals),
          close: chunk[chunk.length - 1].close,
          volume: chunk.reduce((sum, x) => sum + x.volume, 0),
        });
      }
      if (agg.length >= 10) series = agg;
    }
    const trimmed = series.slice(-48);
    const price = roundTo(meta.regularMarketPrice, asset.decimals);
    const prevClose = meta.chartPreviousClose || trimmed[0].open || price;
    const change24hPct = roundTo(((price - prevClose) / prevClose) * 100, 2);
    const indicators = computeIndicators(trimmed, asset.decimals);

    return {
      symbol: asset.symbol,
      nameAr: asset.nameAr,
      market: asset.market,
      exchange: asset.exchange,
      price,
      change24hPct,
      high24h: roundTo(
        meta.regularMarketDayHigh || Math.max(...trimmed.map((x) => x.high)),
        asset.decimals
      ),
      low24h: roundTo(
        meta.regularMarketDayLow || Math.min(...trimmed.map((x) => x.low)),
        asset.decimals
      ),
      volume24h: Math.round(
        meta.regularMarketVolume ||
          trimmed.reduce((acc, item) => acc + item.volume, 0)
      ),
      decimals: asset.decimals,
      feedStatus: 'live',
      feedSource: asset.market === 'stocks' ? 'Global Equities Feed' : 'Global FX/Commodities Feed',
      updatedAt: new Date().toISOString(),
      candles: trimmed,
      indicators,
    };
  } catch {
    return null;
  }
}

function buildReferenceSnapshot(
  asset: AssetDefinition,
  timeframe: Timeframe = '1h'
): MarketSnapshot {
  const bucket = Math.floor(Date.now() / 15000);
  const symHash = asset.symbol
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const driftFactor =
    (Math.sin(bucket * 0.17 + symHash) * 0.6 +
      (seededWave(bucket + symHash) - 0.5) * 0.4) *
    asset.volatility;
  const price = roundTo(asset.basePrice * (1 + driftFactor), asset.decimals);
  const candles = generateReferenceCandles(asset, price, timeframe, 48);
  const open24 = candles[Math.max(0, candles.length - 24)].open;
  const change24hPct = roundTo(((price - open24) / open24) * 100, 2);
  const indicators = computeIndicators(candles, asset.decimals);

  return {
    symbol: asset.symbol,
    nameAr: asset.nameAr,
    market: asset.market,
    exchange: asset.exchange,
    price,
    change24hPct,
    high24h: roundTo(Math.max(...candles.slice(-24).map((c) => c.high)), asset.decimals),
    low24h: roundTo(Math.min(...candles.slice(-24).map((c) => c.low)), asset.decimals),
    volume24h: candles.slice(-24).reduce((sum, c) => sum + c.volume, 0),
    decimals: asset.decimals,
    feedStatus: 'market_reference',
    feedSource: `${asset.exchange} Reference Feed`,
    updatedAt: new Date().toISOString(),
    candles,
    indicators,
  };
}

export async function getMarketSnapshotForAsset(
  asset: AssetDefinition,
  timeframe: Timeframe = '1h'
): Promise<MarketSnapshot> {
  if (asset.market === 'crypto') {
    const live = await fetchBinanceSnapshot(asset, timeframe);
    if (live) return live;
  } else {
    const live = await fetchYahooSnapshot(asset, timeframe);
    if (live) return live;
  }
  return buildReferenceSnapshot(asset, timeframe);
}

export async function getAllMarketSnapshots(
  symbols?: string[],
  timeframe: Timeframe = '1h'
): Promise<MarketSnapshot[]> {
  const targetAssets = symbols?.length
    ? SUPPORTED_ASSETS.filter((a) => symbols.includes(a.symbol))
    : SUPPORTED_ASSETS;

  return Promise.all(
    targetAssets.map((a) => getMarketSnapshotForAsset(a, timeframe))
  );
}

export function getExchangeConnectorStatuses(): ExchangeConnectorStatus[] {
  const binanceReady = Boolean(
    process.env.BINANCE_API_KEY && process.env.BINANCE_API_SECRET
  );
  const alpacaReady = Boolean(
    process.env.ALPACA_API_KEY && process.env.ALPACA_API_SECRET
  );

  return [
    {
      id: 'binance',
      name: 'Binance',
      market: 'crypto',
      marketLabelAr: 'العملات الرقمية',
      roleAr: 'السيولة الفورية للعملات الرقمية الرئيسية (Spot Testnet / Live)',
      feedMode: 'تغذية أسعار حية',
      bridgeConfigured: binanceReady,
      envHint: 'BINANCE_API_KEY + BINANCE_API_SECRET',
      supportedPairs: ['BTC/USDT', 'ETH/USDT', 'SOL/USDT', 'XRP/USDT'],
    },
    {
      id: 'alpaca',
      name: 'Alpaca Markets',
      market: 'stocks',
      marketLabelAr: 'الأسهم الأمريكية',
      roleAr: 'التداول الخوارزمي المباشر في الأسهم الأمريكية (Paper / Live)',
      feedMode: 'تغذية أسعار حية',
      bridgeConfigured: alpacaReady,
      envHint: 'ALPACA_API_KEY + ALPACA_API_SECRET',
      supportedPairs: ['NVDA', 'AAPL', 'MSFT', 'TSLA'],
    },
  ];
}
