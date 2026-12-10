import {
  CommitteeEvaluationResponse,
  MarketSnapshot,
  PortfolioData,
  TradeRecord,
} from './types';
import { computeTruthPerformanceMetrics } from './realism-engine';

function escapeHtml(text: string): string {
  return (text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function isTelegramConfigured(): boolean {
  return Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim() &&
      process.env.TELEGRAM_CHAT_ID?.trim()
  );
}

export async function sendTelegramMessage(htmlText: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!token || !chatId) {
    return {
      ok: false,
      error:
        'مفاتيح تيليجرام غير مضافة بعد (TELEGRAM_BOT_TOKEN و TELEGRAM_CHAT_ID في لوحة Secrets).',
    };
  }

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: htmlText,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      }
    );

    if (!res.ok) {
      const errBody = await res.text();
      return {
        ok: false,
        error: `فشل الإرسال إلى تيليجرام (${res.status}): ${errBody.slice(0, 160)}`,
      };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'تعذر الاتصال بخوادم تيليجرام حالياً.',
    };
  }
}

function actionLabelAr(action: string): string {
  switch (action) {
    case 'BUY':
      return 'شراء (BUY)';
    case 'SELL':
      return 'بيع (SELL)';
    case 'BLOCKED':
      return 'محظور بجدار المخاطر';
    default:
      return 'انتظار ومراقبة (HOLD)';
  }
}

export function buildCommitteeMinutesHtml(
  evalRes: CommitteeEvaluationResponse,
  sourceLabel = 'اجتماع لجنة الذكاء الاصطناعي'
): string {
  const timestamp = new Date().toLocaleString('ar-SA', {
    timeZone: 'Asia/Riyadh',
    hour12: false,
  });

  const finalAr = actionLabelAr(evalRes.riskFirewall.finalAction);
  const techAr = actionLabelAr(evalRes.technical.verdict);
  const newsAr = actionLabelAr(evalRes.news.verdict);
  const execAr = actionLabelAr(evalRes.executor.proposedAction);

  return [
    `📋 <b>محضر اجتماع الفريق الذكي — ${escapeHtml(evalRes.symbol)}</b>`,
    `الأصل: <b>${escapeHtml(evalRes.assetName)}</b> | المنصة: <b>${escapeHtml(evalRes.exchange)}</b>`,
    `المصدر: ${escapeHtml(sourceLabel)} | الوقت: ${escapeHtml(timestamp)}`,
    `السعر الحالي: <code>$${evalRes.marketSnapshot.price}</code> (${evalRes.marketSnapshot.change24hPct >= 0 ? '+' : ''}${evalRes.marketSnapshot.change24hPct}%)`,
    `────────────────────`,
    `<b>1) طارق المنصور (المحلل الفني):</b>`,
    `• التوصية: <b>${techAr}</b> (ثقة ${evalRes.technical.confidence}%)`,
    `• المستويات: ${escapeHtml(evalRes.technical.keyLevels)}`,
    `• الملخص: ${escapeHtml(evalRes.technical.summary.slice(0, 260))}`,
    ``,
    `<b>2) نورة العتيبي (محللة الأخبار والسيولة):</b>`,
    `• التوصية: <b>${newsAr}</b> (ثقة ${evalRes.news.confidence}% | المشاعر: ${escapeHtml(evalRes.news.sentiment)})`,
    `• الملخص: ${escapeHtml(evalRes.news.summary.slice(0, 260))}`,
    ``,
    `<b>3) فيصل الحربي (منفذ الصفقات ومدير المخاطر):</b>`,
    `• القرار المقترح: <b>${execAr}</b> | الإجماع: <b>${evalRes.executor.consensusScore}%</b>`,
    `• الدخول: <code>$${evalRes.executor.entryPrice}</code> | وقف الخسارة: <code>$${evalRes.executor.stopLoss}</code> | الهدف: <code>$${evalRes.executor.takeProfit}</code>`,
    `• التقرير: ${escapeHtml(evalRes.executor.summary.slice(0, 280))}`,
    `────────────────────`,
    `🛡 <b>قرار جدار المخاطر النهائي: ${finalAr}</b>`,
    `• الحالة: ${evalRes.riskFirewall.passed ? '✅ اجتاز الفحص وتم التنفيذ' : '⏸ لم يُنفذ أمر تداول'}`,
    `• السبب: ${escapeHtml(evalRes.riskFirewall.reason)}`,
  ].join('\n');
}

export function buildInstantTradeAlertHtml(params: {
  eventType: 'OPENED' | 'CLOSED';
  trade: TradeRecord;
  note?: string;
}): string {
  const { eventType, trade, note } = params;
  const sideAr = trade.side === 'BUY' ? 'شراء (BUY)' : 'بيع (SELL)';
  const sym = escapeHtml(trade.symbol);
  const exch = escapeHtml(trade.exchange);

  if (eventType === 'OPENED') {
    return [
      `<b>[وكيل 24/7] فتح صفقة جديدة</b>`,
      `الأصل: <b>${sym}</b> (${escapeHtml(trade.assetName)}) — ${exch}`,
      `الاتجاه: <b>${sideAr}</b> | إجماع الفريق: <b>${trade.confidence}%</b>`,
      `سعر التنفيذ الفعلي (بعد الفارق والانزلاق): <code>$${trade.entryPrice}</code>`,
      `القيمة: <code>$${trade.notionalValue.toFixed(2)}</code> | الكمية: <code>${trade.quantity}</code>`,
      `وقف الخسارة: <code>$${trade.stopLoss}</code> | جني الأرباح: <code>$${trade.takeProfit}</code>`,
      note ? `التفاصيل: ${escapeHtml(note)}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  const pnlSign = trade.realizedPnl >= 0 ? '+' : '-';
  const pnlEmoji = trade.realizedPnl >= 0 ? 'ربح صافٍ' : 'خسارة صافية';
  return [
    `<b>[وكيل 24/7] إغلاق صفقة (${pnlEmoji})</b>`,
    `الأصل: <b>${sym}</b> — ${exch}`,
    `الاتجاه: <b>${sideAr}</b>`,
    `سعر الدخول: <code>$${trade.entryPrice}</code> → سعر الخروج الفعلي: <code>$${trade.exitPrice}</code>`,
    `صافي النتيجة (بعد العمولات والانزلاق): <b>${pnlSign}$${Math.abs(
      trade.realizedPnl
    ).toFixed(2)}</b>`,
    `السبب: ${escapeHtml(trade.closeReason || 'إغلاق تلقائي')}`,
  ].join('\n');
}

export function buildPeriodicReportHtml(params: {
  portfolio: PortfolioData;
  trades: TradeRecord[];
  snapshots: MarketSnapshot[];
  strictLiveOnly: boolean;
}): string {
  const { portfolio, trades, snapshots } = params;
  const snapMap = new Map<string, MarketSnapshot>();
  snapshots.forEach((s) => snapMap.set(s.symbol, s));

  const nowMs = Date.now();
  const halfHourAgoMs = nowMs - 30 * 60 * 1000;

  const openTrades = trades.filter((t) => t.status === 'open');
  const closedTrades = trades
    .filter((t) => t.status === 'closed')
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  const recentlyClosed = closedTrades.filter((t) => t.updatedAtMs >= halfHourAgoMs);
  const closedToShow = recentlyClosed.length > 0 ? recentlyClosed : closedTrades.slice(0, 5);

  let currentOpenProfit = 0;
  let currentOpenLoss = 0;
  let unrealizedNet = 0;
  let deployed = 0;

  const openLines = openTrades.map((t) => {
    const livePx = snapMap.get(t.symbol)?.price ?? t.currentPrice;
    const diff =
      t.side === 'BUY' ? livePx - t.entryPrice : t.entryPrice - livePx;
    const pnl = diff * t.quantity;
    unrealizedNet += pnl;
    deployed += t.notionalValue;
    if (pnl >= 0) {
      currentOpenProfit += pnl;
    } else {
      currentOpenLoss += Math.abs(pnl);
    }
    const sign = pnl >= 0 ? '+' : '-';
    const newTag = t.createdAtMs >= halfHourAgoMs ? ' 🆕' : '';
    return `• <b>${escapeHtml(t.symbol)}</b> (${
      t.side === 'BUY' ? 'شراء' : 'بيع'
    })${newTag}: <b>${sign}$${Math.abs(pnl).toFixed(2)}</b> (دخول: $${t.entryPrice} | الآن: $${livePx})`;
  });

  const closedLines = closedToShow.map((t) => {
    const sign = t.realizedPnl >= 0 ? '+' : '-';
    const icon = t.realizedPnl >= 0 ? '🟢' : '🔴';
    return `${icon} <b>${escapeHtml(t.symbol)}</b> (${
      t.side === 'BUY' ? 'شراء' : 'بيع'
    }): <b>${sign}$${Math.abs(t.realizedPnl).toFixed(2)}</b> ($${t.entryPrice} ← $${t.exitPrice})`;
  });

  const totalEquity = portfolio.cashBalance + deployed + unrealizedNet;
  const overallNetDollars = totalEquity - portfolio.startingCapital;
  const overallNetPct =
    portfolio.startingCapital > 0
      ? (overallNetDollars / portfolio.startingCapital) * 100
      : 0;

  const overallStatusLabel =
    overallNetDollars > 0.01
      ? '🟢 وضعك العام الآن: رابح'
      : overallNetDollars < -0.01
      ? '🔴 وضعك العام الآن: خاسر'
      : '⚪ وضعك العام الآن: متعادل';

  const truth = computeTruthPerformanceMetrics({
    trades,
    startingCapital: portfolio.startingCapital,
  });

  const timestamp = new Date().toLocaleString('ar-SA', {
    timeZone: 'Asia/Riyadh',
    hour12: false,
  });

  return [
    `📊 <b>تقرير «وكيل» الدوري (كل 30 دقيقة)</b>`,
    `الوقت (الرياض): ${escapeHtml(timestamp)}`,
    `────────────────────`,
    `<b>${overallStatusLabel}</b>`,
    `<b>إجمالي صافي الربح / الخسارة (جميع الصفقات):</b> <b>${
      overallNetDollars >= 0 ? '+' : '-'
    }$${Math.abs(overallNetDollars).toFixed(2)} (${
      overallNetPct >= 0 ? '+' : ''
    }${overallNetPct.toFixed(2)}%)</b>`,
    `• حقوق الملكية الحالية: <code>$${totalEquity.toFixed(2)}</code> | السيولة: <code>$${portfolio.cashBalance.toFixed(2)}</code>`,
    `────────────────────`,
    `<b>الربح والخسارة الحالية (المراكز المفتوحة):</b>`,
    `• 🟢 الربح الحالي: <code>+$${currentOpenProfit.toFixed(2)}</code>`,
    `• 🔴 الخسارة الحالية: <code>-$${currentOpenLoss.toFixed(2)}</code>`,
    `• صافي الصفقات المغلقة حتى الآن: <code>${
      truth.netRealizedPnl >= 0 ? '+' : '-'
    }$${Math.abs(truth.netRealizedPnl).toFixed(2)}</code> (${truth.closedCount} صفقة)`,
    `────────────────────`,
    `<b>العمليات المفتوحة (${openTrades.length}):</b>`,
    openLines.length > 0 ? openLines.join('\n') : 'لا توجد عمليات مفتوحة حالياً.',
    `────────────────────`,
    `<b>العمليات المغلقة${recentlyClosed.length > 0 ? ' (آخر 30 دقيقة)' : ' (الأحدث)'} (${closedToShow.length}):</b>`,
    closedLines.length > 0 ? closedLines.join('\n') : 'لم تُغلق أي عمليات بعد.',
    `────────────────────`,
    `حالة الطيار الآلي: ${
      portfolio.emergencyStopActive
        ? '⛔ متوقف (إيقاف الطوارئ)'
        : portfolio.autoPilotEnabled
        ? '✅ يعمل تلقائياً'
        : '⏸ متوقف مؤقتاً'
    }`,
  ].join('\n');
}
