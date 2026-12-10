import { NextRequest, NextResponse } from 'next/server';
import {
  closeAlpacaStockPosition,
  isAlpacaConfigured,
  submitAlpacaStockOrder,
} from '@/lib/alpaca-bridge';
import { verifyOwnerFirebaseToken } from '@/lib/server-auth';
import { SUPPORTED_ASSETS, TradeSide } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface AlpacaOrderBody {
  action: 'open' | 'close';
  symbol: string;
  side?: TradeSide;
  quantity?: number;
  stopLoss?: number;
  takeProfit?: number;
}

export async function POST(req: NextRequest) {
  const auth = await verifyOwnerFirebaseToken(req);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: 'غير مصرح — تنفيذ أوامر Alpaca محصور بالمالك الموثّق.' },
      { status: 401 }
    );
  }

  if (!isAlpacaConfigured()) {
    return NextResponse.json({
      submitted: false,
      skipped: true,
      reason: 'مفاتيح Alpaca Paper غير مضبوطة في Settings > Secrets.',
    });
  }

  try {
    const body = (await req.json()) as AlpacaOrderBody;
    const asset = SUPPORTED_ASSETS.find(
      (a) => a.market === 'stocks' && a.symbol === body?.symbol
    );

    if (!asset) {
      return NextResponse.json(
        { error: 'هذا الأصل ليس ضمن أسهم Alpaca المدعومة.' },
        { status: 400 }
      );
    }

    if (body.action === 'close') {
      const result = await closeAlpacaStockPosition(asset.symbol);
      return NextResponse.json(result);
    }

    if (
      (body.side !== 'BUY' && body.side !== 'SELL') ||
      !body.quantity ||
      body.quantity <= 0
    ) {
      return NextResponse.json(
        { error: 'بيانات أمر Alpaca غير مكتملة.' },
        { status: 400 }
      );
    }

    const result = await submitAlpacaStockOrder({
      symbol: asset.symbol,
      side: body.side,
      quantity: Number(body.quantity),
      stopLoss: Number(body.stopLoss || 0),
      takeProfit: Number(body.takeProfit || 0),
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        submitted: false,
        error:
          err instanceof Error
            ? err.message
            : 'حدث خطأ أثناء توجيه الأمر إلى Alpaca.',
      },
      { status: 500 }
    );
  }
}
