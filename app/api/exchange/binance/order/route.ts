import { NextRequest, NextResponse } from 'next/server';
import {
  closeBinanceCryptoPosition,
  isBinanceConfigured,
  submitBinanceCryptoOrder,
} from '@/lib/binance-bridge';
import { verifyOwnerFirebaseToken } from '@/lib/server-auth';
import { SUPPORTED_ASSETS, TradeSide } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface BinanceOrderBody {
  action: 'open' | 'close';
  symbol: string;
  side?: TradeSide;
  quantity?: number;
}

export async function POST(req: NextRequest) {
  const auth = await verifyOwnerFirebaseToken(req);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: 'غير مصرح — تنفيذ أوامر Binance محصور بالمالك الموثّق.' },
      { status: 401 }
    );
  }

  if (!isBinanceConfigured()) {
    return NextResponse.json({
      submitted: false,
      skipped: true,
      reason: 'مفاتيح Binance غير مضبوطة في Settings > Secrets.',
    });
  }

  try {
    const body = (await req.json()) as BinanceOrderBody;
    const asset = SUPPORTED_ASSETS.find(
      (a) => a.market === 'crypto' && a.symbol === body?.symbol
    );

    if (!asset) {
      return NextResponse.json(
        { error: 'هذا الأصل ليس ضمن أزواج الكريبتو المدعومة عبر Binance.' },
        { status: 400 }
      );
    }

    if (
      (body.side !== 'BUY' && body.side !== 'SELL') ||
      !body.quantity ||
      !Number.isFinite(body.quantity) ||
      body.quantity <= 0
    ) {
      return NextResponse.json(
        { error: 'بيانات أمر Binance غير مكتملة أو غير صالحة.' },
        { status: 400 }
      );
    }

    if (body.action === 'close') {
      const result = await closeBinanceCryptoPosition({
        symbol: asset.symbol,
        originalSide: body.side,
        quantity: Number(body.quantity),
      });
      return NextResponse.json(result);
    }

    const result = await submitBinanceCryptoOrder({
      symbol: asset.symbol,
      side: body.side,
      quantity: Number(body.quantity),
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        submitted: false,
        error:
          err instanceof Error
            ? err.message
            : 'حدث خطأ أثناء توجيه الأمر إلى Binance.',
      },
      { status: 500 }
    );
  }
}
