import crypto from 'crypto';
import { SUPPORTED_ASSETS, TradeSide } from './types';

export interface BinanceAccountStatus {
  configured: boolean;
  connected: boolean;
  mode: 'testnet' | 'live';
  usdtFree: number | null;
  canTrade: boolean;
  activeBalancesCount: number;
  error?: string;
}

export interface BinanceOrderResult {
  submitted: boolean;
  orderId?: string;
  status?: string;
  executedQty?: number;
  error?: string;
}

const ALLOWED_BINANCE_HOSTS = new Set([
  'testnet.binance.vision',
  'api.binance.com',
  'api.binance.us',
]);

// Conservative LOT_SIZE step decimals per Binance symbol
const SYMBOL_QTY_DECIMALS: Record<string, number> = {
  BTCUSDT: 5,
  ETHUSDT: 4,
  SOLUSDT: 2,
  XRPUSDT: 0,
};

function getBinanceConfig() {
  const apiKey = process.env.BINANCE_API_KEY?.trim() || '';
  const apiSecret = process.env.BINANCE_API_SECRET?.trim() || '';
  const rawBase =
    process.env.BINANCE_BASE_URL?.trim() || 'https://testnet.binance.vision';

  let baseUrl = 'https://testnet.binance.vision';
  try {
    const parsed = new URL(rawBase);
    if (
      parsed.protocol === 'https:' &&
      ALLOWED_BINANCE_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      baseUrl = `${parsed.protocol}//${parsed.hostname}`;
    }
  } catch {
    baseUrl = 'https://testnet.binance.vision';
  }

  const mode: 'testnet' | 'live' = baseUrl.includes('testnet')
    ? 'testnet'
    : 'live';

  return { apiKey, apiSecret, baseUrl, mode };
}

function signQuery(params: Record<string, string>, apiSecret: string): string {
  const queryString = new URLSearchParams(params).toString();
  const signature = crypto
    .createHmac('sha256', apiSecret)
    .update(queryString)
    .digest('hex');
  return `${queryString}&signature=${signature}`;
}

export function isBinanceConfigured(): boolean {
  const { apiKey, apiSecret } = getBinanceConfig();
  return Boolean(apiKey && apiSecret);
}

export function resolveBinanceSymbol(appSymbol: string): string | null {
  const asset = SUPPORTED_ASSETS.find(
    (a) => a.market === 'crypto' && a.symbol === appSymbol
  );
  if (!asset?.binanceSymbol) return null;
  if (!/^[A-Z0-9]{5,15}$/.test(asset.binanceSymbol)) return null;
  return asset.binanceSymbol;
}

function formatBinanceQty(binanceSymbol: string, quantity: number): string {
  const decimals = SYMBOL_QTY_DECIMALS[binanceSymbol] ?? 4;
  const factor = Math.pow(10, decimals);
  const floored = Math.floor(quantity * factor) / factor;
  return floored.toFixed(decimals);
}

export async function getBinanceAccountStatus(): Promise<BinanceAccountStatus> {
  const { apiKey, apiSecret, baseUrl, mode } = getBinanceConfig();

  if (!apiKey || !apiSecret) {
    return {
      configured: false,
      connected: false,
      mode,
      usdtFree: null,
      canTrade: false,
      activeBalancesCount: 0,
    };
  }

  try {
    const signed = signQuery(
      {
        timestamp: String(Date.now()),
        recvWindow: '5000',
      },
      apiSecret
    );

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${baseUrl}/api/v3/account?${signed}`, {
      method: 'GET',
      headers: {
        'X-MBX-APIKEY': apiKey,
        Accept: 'application/json',
      },
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);

    if (!res.ok) {
      const errText = await res.text();
      return {
        configured: true,
        connected: false,
        mode,
        usdtFree: null,
        canTrade: false,
        activeBalancesCount: 0,
        error: `تعذر الاتصال بـ Binance (${res.status}): ${errText.slice(0, 120)}`,
      };
    }

    const data = (await res.json()) as {
      canTrade?: boolean;
      balances?: Array<{ asset: string; free: string; locked: string }>;
    };

    const balances = Array.isArray(data.balances) ? data.balances : [];
    const usdt = balances.find((b) => b.asset === 'USDT');
    const activeBalancesCount = balances.filter(
      (b) => Number(b.free) > 0 || Number(b.locked) > 0
    ).length;

    return {
      configured: true,
      connected: true,
      mode,
      usdtFree: usdt ? Math.round(Number(usdt.free) * 100) / 100 : 0,
      canTrade: Boolean(data.canTrade),
      activeBalancesCount,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      mode,
      usdtFree: null,
      canTrade: false,
      activeBalancesCount: 0,
      error:
        err instanceof Error
          ? err.message.slice(0, 120)
          : 'فشل الاتصال بخادم Binance.',
    };
  }
}

export async function submitBinanceCryptoOrder(params: {
  symbol: string;
  side: TradeSide;
  quantity: number;
}): Promise<BinanceOrderResult> {
  const { apiKey, apiSecret, baseUrl } = getBinanceConfig();
  if (!apiKey || !apiSecret) {
    return { submitted: false, error: 'مفاتيح Binance غير مضبوطة في Secrets.' };
  }

  const binanceSymbol = resolveBinanceSymbol(params.symbol);
  if (!binanceSymbol) {
    return {
      submitted: false,
      error: 'هذا الأصل غير مدعوم لتنفيذ Binance المباشر.',
    };
  }

  if (!Number.isFinite(params.quantity) || params.quantity <= 0) {
    return { submitted: false, error: 'كمية الأمر غير صالحة.' };
  }

  const formattedQty = formatBinanceQty(binanceSymbol, params.quantity);
  if (Number(formattedQty) <= 0) {
    return {
      submitted: false,
      error: 'الكمية المحسوبة أصغر من الحد الأدنى لوحدة التداول في Binance.',
    };
  }

  try {
    const signedBody = signQuery(
      {
        symbol: binanceSymbol,
        side: params.side,
        type: 'MARKET',
        quantity: formattedQty,
        timestamp: String(Date.now()),
        recvWindow: '5000',
      },
      apiSecret
    );

    const res = await fetch(`${baseUrl}/api/v3/order`, {
      method: 'POST',
      headers: {
        'X-MBX-APIKEY': apiKey,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: signedBody,
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        submitted: false,
        error: `رفض Binance الأمر (${res.status}): ${errText.slice(0, 140)}`,
      };
    }

    const order = (await res.json()) as {
      orderId?: number | string;
      status?: string;
      executedQty?: string;
    };

    return {
      submitted: true,
      orderId: order.orderId ? String(order.orderId) : undefined,
      status: order.status || 'FILLED',
      executedQty: order.executedQty ? Number(order.executedQty) : undefined,
    };
  } catch (err) {
    return {
      submitted: false,
      error:
        err instanceof Error
          ? err.message.slice(0, 120)
          : 'فشل إرسال الأمر إلى Binance.',
    };
  }
}

export async function closeBinanceCryptoPosition(params: {
  symbol: string;
  originalSide: TradeSide;
  quantity: number;
}): Promise<BinanceOrderResult> {
  const closingSide: TradeSide = params.originalSide === 'BUY' ? 'SELL' : 'BUY';
  return submitBinanceCryptoOrder({
    symbol: params.symbol,
    side: closingSide,
    quantity: params.quantity,
  });
}
