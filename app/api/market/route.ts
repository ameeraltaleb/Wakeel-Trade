import { NextRequest, NextResponse } from 'next/server';
import {
  getAllMarketSnapshots,
  getExchangeConnectorStatuses,
} from '@/lib/market-engine';
import type { Timeframe } from '@/lib/types';

export const dynamic = 'force-dynamic';

const ALLOWED_TIMEFRAMES: Timeframe[] = ['15m', '1h', '4h', '1d'];

export async function GET(req: NextRequest) {
  try {
    const symbolParam = req.nextUrl.searchParams.get('symbols');
    const intervalParam = req.nextUrl.searchParams.get('interval') as Timeframe | null;
    const timeframe: Timeframe =
      intervalParam && ALLOWED_TIMEFRAMES.includes(intervalParam)
        ? intervalParam
        : '1h';

    const symbols = symbolParam
      ? symbolParam
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;

    const [snapshots, connectors] = await Promise.all([
      getAllMarketSnapshots(symbols, timeframe),
      Promise.resolve(getExchangeConnectorStatuses()),
    ]);

    return NextResponse.json({
      snapshots,
      connectors,
      timeframe,
      serverTime: new Date().toISOString(),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'تعذر جلب بيانات السوق الحية.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
