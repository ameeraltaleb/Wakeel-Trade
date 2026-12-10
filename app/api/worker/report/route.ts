import { NextRequest, NextResponse } from 'next/server';
import { getAllMarketSnapshots } from '@/lib/market-engine';
import { verifyCronOrOwner } from '@/lib/server-auth';
import {
  buildPeriodicReportHtml,
  isTelegramConfigured,
  sendTelegramMessage,
} from '@/lib/telegram-service';
import { readWorkerState, writeWorkerState } from '@/lib/worker-store';
import { PortfolioData, TradeRecord } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface ReportRequestBody {
  portfolio?: PortfolioData;
  trades?: TradeRecord[];
  strictLiveOnly?: boolean;
}

export async function POST(req: NextRequest) {
  const auth = await verifyCronOrOwner(req);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: 'غير مصرح — إرسال تقارير تيليجرام محصور بالمالك الموثّق أو المجدول.' },
      { status: 401 }
    );
  }

  if (!isTelegramConfigured()) {
    return NextResponse.json(
      {
        error:
          'لم يتم ضبط TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID بعد في Settings > Secrets.',
      },
      { status: 400 }
    );
  }

  try {
    let body: ReportRequestBody = {};
    try {
      body = (await req.json()) as ReportRequestBody;
    } catch {
      body = {};
    }

    const state = readWorkerState();
    const portfolio = body.portfolio || state.portfolio;
    const trades = body.trades || state.trades;
    const strictLiveOnly =
      typeof body.strictLiveOnly === 'boolean'
        ? body.strictLiveOnly
        : state.workerSettings.strictLiveOnly;

    if (!portfolio) {
      return NextResponse.json(
        { error: 'لا توجد بيانات محفظة جاهزة لإعداد التقرير بعد.' },
        { status: 400 }
      );
    }

    const snapshots = await getAllMarketSnapshots();
    const html = buildPeriodicReportHtml({
      portfolio,
      trades,
      snapshots,
      strictLiveOnly,
    });

    const result = await sendTelegramMessage(html);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 502 });
    }

    const nowIso = new Date().toISOString();
    writeWorkerState({
      ...state,
      lastReportAt: nowIso,
    });

    return NextResponse.json({
      ok: true,
      sentAt: nowIso,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'حدث خطأ أثناء إرسال التقرير إلى تيليجرام.',
      },
      { status: 500 }
    );
  }
}
