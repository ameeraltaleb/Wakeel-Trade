import { NextRequest, NextResponse } from 'next/server';
import { runTradingCommitteeEvaluation } from '@/lib/committee-engine';
import {
  AIEmployeeData,
  PortfolioData,
  RiskPolicyData,
  SUPPORTED_ASSETS,
  TradeRecord,
} from '@/lib/types';

export const dynamic = 'force-dynamic';

interface EvaluateRequestBody {
  symbol: string;
  employees: AIEmployeeData[];
  portfolio: Pick<
    PortfolioData,
    'cashBalance' | 'startingCapital' | 'dailyRealizedPnl' | 'emergencyStopActive'
  >;
  riskPolicy: RiskPolicyData;
  openTrades: Array<Pick<TradeRecord, 'symbol' | 'notionalValue'>>;
  strictLiveOnly?: boolean;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as EvaluateRequestBody;
    const asset = SUPPORTED_ASSETS.find((a) => a.symbol === body?.symbol);

    if (!asset) {
      return NextResponse.json(
        { error: 'الأصل المالي المطلوب غير مدعوم.' },
        { status: 400 }
      );
    }

    if (!body.portfolio || !body.riskPolicy) {
      return NextResponse.json(
        { error: 'بيانات المحفظة أو سياسة المخاطر غير مكتملة.' },
        { status: 400 }
      );
    }

    const evaluation = await runTradingCommitteeEvaluation({
      asset,
      employees: body.employees || [],
      portfolio: body.portfolio,
      riskPolicy: body.riskPolicy,
      openTrades: body.openTrades || [],
      strictLiveOnly: body.strictLiveOnly ?? true,
    });

    return NextResponse.json(evaluation);
  } catch (error) {
    const rawMsg =
      error instanceof Error
        ? error.message
        : 'حدث خطأ غير متوقع أثناء تشغيل لجنة الذكاء الاصطناعي.';
    const isKeyError =
      rawMsg.includes('API_KEY_INVALID') ||
      rawMsg.includes('PERMISSION_DENIED') ||
      rawMsg.includes('403');
    const isQuotaError =
      rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429');

    const friendlyMsg = isKeyError
      ? 'تعذر التحقق من مفتاح Gemini API — يرجى مراجعة الإعدادات في لوحة Secrets.'
      : isQuotaError
      ? 'تم بلوغ حد الاستهلاك المؤقت لنموذج الذكاء الاصطناعي — يرجى المحاولة بعد قليل أو مراجعة خطة المفتاح في Secrets.'
      : rawMsg;

    return NextResponse.json({ error: friendlyMsg }, { status: 500 });
  }
}
