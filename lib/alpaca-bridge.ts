import { TradeSide } from './types';

export interface AlpacaAccountStatus {
  configured: boolean;
  connected: boolean;
  mode: 'paper' | 'live';
  equity: number | null;
  buyingPower: number | null;
  cash: number | null;
  accountStatus: string | null;
  error?: string;
}

export interface AlpacaOrderResult {
  submitted: boolean;
  orderId?: string;
  status?: string;
  error?: string;
}

function getAlpacaConfig() {
  const apiKey = process.env.ALPACA_API_KEY?.trim() || '';
  const apiSecret = process.env.ALPACA_API_SECRET?.trim() || '';
  const rawBase =
    process.env.ALPACA_BASE_URL?.trim() ||
    'https://paper-api.alpaca.markets/v2';
  const baseUrl = rawBase.replace(/\/+$/, '');
  const mode: 'paper' | 'live' = baseUrl.includes('paper-api') ? 'paper' : 'live';

  return { apiKey, apiSecret, baseUrl, mode };
}

export function isAlpacaConfigured(): boolean {
  const { apiKey, apiSecret } = getAlpacaConfig();
  return Boolean(apiKey && apiSecret);
}

export async function getAlpacaAccountStatus(): Promise<AlpacaAccountStatus> {
  const { apiKey, apiSecret, baseUrl, mode } = getAlpacaConfig();
  if (!apiKey || !apiSecret) {
    return {
      configured: false,
      connected: false,
      mode,
      equity: null,
      buyingPower: null,
      cash: null,
      accountStatus: null,
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${baseUrl}/account`, {
      method: 'GET',
      headers: {
        'APCA-API-KEY-ID': apiKey,
        'APCA-API-SECRET-KEY': apiSecret,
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
        equity: null,
        buyingPower: null,
        cash: null,
        accountStatus: null,
        error: `تعذر الاتصال بـ Alpaca (${res.status}): ${errText.slice(0, 120)}`,
      };
    }

    const data = (await res.json()) as {
      status?: string;
      equity?: string;
      buying_power?: string;
      cash?: string;
    };

    return {
      configured: true,
      connected: true,
      mode,
      equity: data.equity ? Number(data.equity) : null,
      buyingPower: data.buying_power ? Number(data.buying_power) : null,
      cash: data.cash ? Number(data.cash) : null,
      accountStatus: data.status || 'ACTIVE',
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      mode,
      equity: null,
      buyingPower: null,
      cash: null,
      accountStatus: null,
      error:
        err instanceof Error
          ? err.message.slice(0, 120)
          : 'فشل الاتصال بخادم Alpaca Paper.',
    };
  }
}

export async function submitAlpacaStockOrder(params: {
  symbol: string;
  side: TradeSide;
  quantity: number;
  stopLoss: number;
  takeProfit: number;
}): Promise<AlpacaOrderResult> {
  const { apiKey, apiSecret, baseUrl } = getAlpacaConfig();
  if (!apiKey || !apiSecret) {
    return { submitted: false, error: 'مفاتيح Alpaca غير مضبوطة.' };
  }

  const cleanSymbol = params.symbol.trim().toUpperCase();
  if (!/^[A-Z]{1,6}$/.test(cleanSymbol)) {
    return { submitted: false, error: 'رمز السهم غير صالح لتنفيذ Alpaca.' };
  }

  const wholeQty = Math.floor(params.quantity);
  const useBracket = wholeQty >= 1 && params.stopLoss > 0 && params.takeProfit > 0;

  const orderBody = useBracket
    ? {
        symbol: cleanSymbol,
        qty: String(wholeQty),
        side: params.side === 'BUY' ? 'buy' : 'sell',
        type: 'market',
        time_in_force: 'day',
        order_class: 'bracket',
        take_profit: {
          limit_price: String(Math.round(params.takeProfit * 100) / 100),
        },
        stop_loss: {
          stop_price: String(Math.round(params.stopLoss * 100) / 100),
        },
      }
    : {
        symbol: cleanSymbol,
        qty: String(Math.max(0.01, Math.round(params.quantity * 1000) / 1000)),
        side: params.side === 'BUY' ? 'buy' : 'sell',
        type: 'market',
        time_in_force: 'day',
      };

  try {
    const res = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: {
        'APCA-API-KEY-ID': apiKey,
        'APCA-API-SECRET-KEY': apiSecret,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(orderBody),
    });

    if (!res.ok) {
      const errText = await res.text();
      return {
        submitted: false,
        error: `رفض Alpaca الأمر (${res.status}): ${errText.slice(0, 140)}`,
      };
    }

    const order = (await res.json()) as { id?: string; status?: string };
    return {
      submitted: true,
      orderId: order.id,
      status: order.status || 'accepted',
    };
  } catch (err) {
    return {
      submitted: false,
      error:
        err instanceof Error
          ? err.message.slice(0, 120)
          : 'فشل إرسال الأمر إلى Alpaca.',
    };
  }
}

export async function closeAlpacaStockPosition(
  symbol: string
): Promise<AlpacaOrderResult> {
  const { apiKey, apiSecret, baseUrl } = getAlpacaConfig();
  if (!apiKey || !apiSecret) {
    return { submitted: false, error: 'مفاتيح Alpaca غير مضبوطة.' };
  }

  const cleanSymbol = symbol.trim().toUpperCase();
  if (!/^[A-Z]{1,6}$/.test(cleanSymbol)) {
    return { submitted: false, error: 'رمز السهم غير صالح.' };
  }

  try {
    const res = await fetch(
      `${baseUrl}/positions/${encodeURIComponent(cleanSymbol)}`,
      {
        method: 'DELETE',
        headers: {
          'APCA-API-KEY-ID': apiKey,
          'APCA-API-SECRET-KEY': apiSecret,
          Accept: 'application/json',
        },
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return {
        submitted: false,
        error: `Alpaca (${res.status}): ${errText.slice(0, 120)}`,
      };
    }

    const data = (await res.json()) as { id?: string; status?: string };
    return {
      submitted: true,
      orderId: data.id,
      status: data.status || 'closed',
    };
  } catch (err) {
    return {
      submitted: false,
      error:
        err instanceof Error
          ? err.message.slice(0, 120)
          : 'فشل إغلاق المركز في Alpaca.',
    };
  }
}
