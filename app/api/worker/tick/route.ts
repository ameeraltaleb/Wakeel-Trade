import { NextRequest, NextResponse } from 'next/server';
import {
  closeAlpacaStockPosition,
  isAlpacaConfigured,
  submitAlpacaStockOrder,
} from '@/lib/alpaca-bridge';
import {
  closeBinanceCryptoPosition,
  isBinanceConfigured,
  submitBinanceCryptoOrder,
} from '@/lib/binance-bridge';
import { runTradingCommitteeEvaluation } from '@/lib/committee-engine';
import { getAllMarketSnapshots } from '@/lib/market-engine';
import { computeRealisticClosePnl } from '@/lib/realism-engine';
import { verifyCronOrOwner } from '@/lib/server-auth';
import {
  buildInstantTradeAlertHtml,
  buildPeriodicReportHtml,
  isTelegramConfigured,
  sendTelegramMessage,
} from '@/lib/telegram-service';
import { readWorkerState, writeWorkerState } from '@/lib/worker-store';
import {
  DecisionLogRecord,
  getTodayDateStr,
  SUPPORTED_ASSETS,
  TradeRecord,
} from '@/lib/types';

export const dynamic = 'force-dynamic';

async function executeWorkerTick(req: NextRequest) {
  const auth = await verifyCronOrOwner(req);
  if (!auth.authorized) {
    return NextResponse.json(
      {
        error:
          'غير مصرح — يتطلب هذا المسار مفتاح CRON_SECRET صالحاً أو جلسة المالك الموثّق.',
      },
      { status: 401 }
    );
  }

  const state = readWorkerState();
  const nowIso = new Date().toISOString();
  const nowMs = Date.now();

  if (!state.ownerUid || !state.portfolio || !state.riskPolicy) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      summary:
        'العامل الخادمي بانتظار المزامنة الأولى من لوحة التحكم بعد تسجيل دخولك.',
      tickAt: nowIso,
    });
  }

  const portfolio = { ...state.portfolio };
  const today = getTodayDateStr();
  if (portfolio.dailyResetDate !== today) {
    portfolio.dailyResetDate = today;
    portfolio.dailyRealizedPnl = 0;
  }

  const snapshots = await getAllMarketSnapshots();
  const snapMap = new Map(snapshots.map((s) => [s.symbol, s]));
  const strictLiveOnly = state.workerSettings.strictLiveOnly;

  const actionsLog: string[] = [];
  const nextTrades = [...state.trades];
  const nextLogs = [...state.decisionLogs];
  const nextPendingTrades = [...state.pendingTrades];
  const nextPendingLogs = [...state.pendingLogs];

  // 1) Monitor open positions for realistic Stop-Loss / Take-Profit triggers (Live-Only if enabled)
  for (let i = 0; i < nextTrades.length; i++) {
    const trade = nextTrades[i];
    if (trade.status !== 'open') continue;

    const snap = snapMap.get(trade.symbol);
    if (!snap) continue;
    if (strictLiveOnly && snap.feedStatus !== 'live') {
      continue; // Refuse to trigger SL/TP on closed/reference feeds
    }

    const livePx = snap.price;
    const hitSL =
      trade.side === 'BUY'
        ? livePx <= trade.stopLoss
        : livePx >= trade.stopLoss;
    const hitTP =
      trade.side === 'BUY'
        ? livePx >= trade.takeProfit
        : livePx <= trade.takeProfit;

    if (!hitSL && !hitTP) continue;

    const closeCalc = computeRealisticClosePnl({
      trade,
      rawMarketExitPrice: livePx,
      isStopLoss: hitSL,
      decimals: snap.decimals,
      nowMs,
    });

    const baseReason = hitTP
      ? 'تحقيق هدف جني الأرباح تلقائياً (24/7)'
      : 'تفعيل وقف الخسارة تلقائياً (24/7)';
    const detailedReason = `${baseReason} (عمولات واحتكاك $${closeCalc.totalFrictionCost.toFixed(
      2
    )})`.slice(0, 160);

    const closedTrade: TradeRecord = {
      ...trade,
      status: 'closed',
      currentPrice: closeCalc.effectiveExitPrice,
      exitPrice: closeCalc.effectiveExitPrice,
      realizedPnl: closeCalc.netRealizedPnl,
      closeReason: detailedReason,
      updatedAtMs: nowMs,
    };

    nextTrades[i] = closedTrade;

    const pendingIdx = nextPendingTrades.findIndex((p) => p.id === closedTrade.id);
    if (pendingIdx >= 0) {
      nextPendingTrades[pendingIdx] = closedTrade;
    } else {
      nextPendingTrades.push(closedTrade);
    }

    portfolio.cashBalance =
      Math.round(
        Math.max(
          0,
          portfolio.cashBalance +
            closedTrade.notionalValue +
            closedTrade.realizedPnl
        ) * 100
      ) / 100;
    portfolio.realizedPnl =
      Math.round((portfolio.realizedPnl + closedTrade.realizedPnl) * 100) / 100;
    portfolio.dailyRealizedPnl =
      Math.round((portfolio.dailyRealizedPnl + closedTrade.realizedPnl) * 100) /
      100;

    actionsLog.push(
      `إغلاق ${closedTrade.symbol} (${
        closedTrade.realizedPnl >= 0 ? '+' : '-'
      }$${Math.abs(closedTrade.realizedPnl).toFixed(2)})`
    );

    if (closedTrade.market === 'stocks' && isAlpacaConfigured()) {
      const alpacaClose = await closeAlpacaStockPosition(closedTrade.symbol);
      if (alpacaClose.submitted) {
        actionsLog.push(`إغلاق فوري في Alpaca Paper (${closedTrade.symbol})`);
      }
    } else if (closedTrade.market === 'crypto' && isBinanceConfigured()) {
      const binanceClose = await closeBinanceCryptoPosition({
        symbol: closedTrade.symbol,
        originalSide: closedTrade.side,
        quantity: closedTrade.quantity,
      });
      if (binanceClose.submitted) {
        actionsLog.push(`إغلاق فوري في Binance (${closedTrade.symbol})`);
      }
    }

    if (state.workerSettings.instantTradeAlerts && isTelegramConfigured()) {
      await sendTelegramMessage(
        buildInstantTradeAlertHtml({
          eventType: 'CLOSED',
          trade: closedTrade,
        })
      );
    }
  }

  // 2) If Auto-Pilot is active and Emergency Stop is OFF, evaluate 1 watchlist symbol per tick
  let nextCursor = state.cursorIndex;
  if (portfolio.autoPilotEnabled && !portfolio.emergencyStopActive) {
    const openTradesNow = nextTrades.filter((t) => t.status === 'open');
    const openSymbols = new Set(openTradesNow.map((t) => t.symbol));
    const candidates = portfolio.selectedWatchlist.filter((sym) => {
      if (openSymbols.has(sym)) return false;
      const snap = snapMap.get(sym);
      if (strictLiveOnly && snap && snap.feedStatus !== 'live') return false;
      return true;
    });

    if (candidates.length > 0 && openTradesNow.length < state.riskPolicy.maxOpenPositions) {
      const symbolToEval = candidates[nextCursor % candidates.length];
      nextCursor += 1;
      const asset = SUPPORTED_ASSETS.find((a) => a.symbol === symbolToEval);

      if (asset) {
        try {
          const evaluation = await runTradingCommitteeEvaluation({
            asset,
            employees: state.employees,
            portfolio: {
              cashBalance: portfolio.cashBalance,
              startingCapital: portfolio.startingCapital,
              dailyRealizedPnl: portfolio.dailyRealizedPnl,
              emergencyStopActive: portfolio.emergencyStopActive,
            },
            riskPolicy: state.riskPolicy,
            openTrades: openTradesNow.map((t) => ({
              symbol: t.symbol,
              notionalValue: t.notionalValue,
            })),
            strictLiveOnly,
          });

          const logId = `log_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
          const newLog: DecisionLogRecord = {
            id: logId,
            ownerId: state.ownerUid,
            symbol: evaluation.symbol,
            market: evaluation.market,
            exchange: evaluation.exchange,
            finalAction: evaluation.riskFirewall.finalAction,
            consensusScore: evaluation.executor.consensusScore,
            technicalVerdict: evaluation.technical.verdict,
            technicalSummary: evaluation.technical.summary,
            newsVerdict: evaluation.news.verdict,
            newsSummary: evaluation.news.summary,
            newsSources: evaluation.news.sources,
            executorVerdict: evaluation.executor.proposedAction,
            executorSummary: evaluation.executor.summary,
            riskFirewallPassed: evaluation.riskFirewall.passed,
            riskFirewallReason: evaluation.riskFirewall.reason,
            proposedEntry: evaluation.executor.entryPrice,
            proposedStopLoss: evaluation.executor.stopLoss,
            proposedTakeProfit: evaluation.executor.takeProfit,
            createdAtMs: nowMs,
          };

          nextLogs.unshift(newLog);
          nextPendingLogs.push(newLog);

          if (
            evaluation.riskFirewall.passed &&
            (evaluation.riskFirewall.finalAction === 'BUY' ||
              evaluation.riskFirewall.finalAction === 'SELL')
          ) {
            const tradeId = `trd_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
            const openedTrade: TradeRecord = {
              id: tradeId,
              ownerId: state.ownerUid,
              symbol: evaluation.symbol,
              assetName: evaluation.assetName,
              market: evaluation.market,
              exchange: evaluation.exchange,
              side: evaluation.riskFirewall.finalAction,
              status: 'open',
              entryPrice: evaluation.executor.entryPrice,
              currentPrice: evaluation.executor.entryPrice,
              exitPrice: 0,
              quantity: evaluation.riskFirewall.quantity,
              notionalValue: evaluation.riskFirewall.notionalValue,
              stopLoss: evaluation.executor.stopLoss,
              takeProfit: evaluation.executor.takeProfit,
              riskAmount: evaluation.riskFirewall.riskAmount,
              realizedPnl: 0,
              confidence: evaluation.executor.consensusScore,
              closeReason: '',
              decisionLogId: logId,
              executionRoute: evaluation.riskFirewall.executionRoute,
              createdAtMs: nowMs,
              updatedAtMs: nowMs,
            };

            nextTrades.unshift(openedTrade);
            nextPendingTrades.push(openedTrade);
            portfolio.cashBalance =
              Math.round(
                Math.max(0, portfolio.cashBalance - openedTrade.notionalValue) *
                  100
              ) / 100;

            let bridgeNote = '';
            if (openedTrade.market === 'stocks' && isAlpacaConfigured()) {
              const alpacaOrder = await submitAlpacaStockOrder({
                symbol: openedTrade.symbol,
                side: openedTrade.side,
                quantity: openedTrade.quantity,
                stopLoss: openedTrade.stopLoss,
                takeProfit: openedTrade.takeProfit,
              });
              if (alpacaOrder.submitted) {
                bridgeNote = ` · أُرسل إلى Alpaca Paper (#${alpacaOrder.orderId?.slice(
                  0,
                  8
                )})`;
              }
            } else if (
              openedTrade.market === 'crypto' &&
              isBinanceConfigured()
            ) {
              const binanceOrder = await submitBinanceCryptoOrder({
                symbol: openedTrade.symbol,
                side: openedTrade.side,
                quantity: openedTrade.quantity,
              });
              if (binanceOrder.submitted) {
                bridgeNote = ` · أُرسل إلى Binance (#${binanceOrder.orderId?.slice(
                  0,
                  8
                )})`;
              }
            }

            actionsLog.push(
              `فتح ${openedTrade.side} على ${openedTrade.symbol} بسعر فعلي $${openedTrade.entryPrice}${bridgeNote}`
            );

            if (
              state.workerSettings.instantTradeAlerts &&
              isTelegramConfigured()
            ) {
              await sendTelegramMessage(
                buildInstantTradeAlertHtml({
                  eventType: 'OPENED',
                  trade: openedTrade,
                  note: evaluation.executor.failureScenario
                    ? `سيناريو الفشل: ${evaluation.executor.failureScenario}`
                    : undefined,
                })
              );
            }
          } else {
            actionsLog.push(
              `فحص ${asset.symbol}: ${evaluation.riskFirewall.finalAction}`
            );
          }
        } catch (err) {
          actionsLog.push(
            `تعذر فحص ${asset.symbol}: ${
              err instanceof Error ? err.message.slice(0, 80) : 'خطأ مؤقت'
            }`
          );
        }
      }
    } else if (strictLiveOnly && candidates.length === 0) {
      actionsLog.push('الأسواق المختارة مغلقة حالياً أو مشغولة بصفقات مفتوحة.');
    }
  } else {
    actionsLog.push(
      portfolio.emergencyStopActive
        ? 'إيقاف الطوارئ مفعل — تم تخطي فتح صفقات جديدة.'
        : 'الطيار الآلي متوقف — تم فحص المراكز المفتوحة فقط.'
    );
  }

  // 3) Periodic Telegram Report check
  let lastReportAt = state.lastReportAt;
  const intervalMs = state.workerSettings.reportIntervalHours * 3600 * 1000;
  const lastReportMs = lastReportAt ? Date.parse(lastReportAt) : 0;
  let reportSent = false;

  if (isTelegramConfigured() && (!lastReportMs || nowMs - lastReportMs >= intervalMs)) {
    const html = buildPeriodicReportHtml({
      portfolio,
      trades: nextTrades,
      snapshots,
      strictLiveOnly,
    });
    const res = await sendTelegramMessage(html);
    if (res.ok) {
      lastReportAt = nowIso;
      reportSent = true;
      actionsLog.push('تم إرسال التقرير الدوري إلى تيليجرام.');
    }
  }

  const summary =
    actionsLog.length > 0
      ? actionsLog.join(' · ')
      : 'دورة مراقبة مكتملة دون تغييرات جديدة.';

  writeWorkerState({
    ...state,
    portfolio,
    trades: nextTrades.slice(0, 60),
    decisionLogs: nextLogs.slice(0, 50),
    pendingTrades: nextPendingTrades.slice(-40),
    pendingLogs: nextPendingLogs.slice(-40),
    lastTickAt: nowIso,
    lastReportAt,
    totalTicks: state.totalTicks + 1,
    lastTickSummary: summary,
    cursorIndex: nextCursor,
  });

  return NextResponse.json({
    ok: true,
    source: auth.source,
    tickAt: nowIso,
    summary,
    reportSent,
    pendingTradesCount: nextPendingTrades.length,
    pendingLogsCount: nextPendingLogs.length,
  });
}

export async function GET(req: NextRequest) {
  return executeWorkerTick(req);
}

export async function POST(req: NextRequest) {
  return executeWorkerTick(req);
}
