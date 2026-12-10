'use client';

import React, { useMemo } from 'react';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import {
  Loader2,
  ExternalLink,
  AlertTriangle,
  ShieldCheck,
  Zap,
  Settings2,
} from 'lucide-react';
import { AGENT_AVATARS } from '@/lib/agent-avatars';
import { computeTruthPerformanceMetrics } from '@/lib/realism-engine';
import {
  AIEmployeeData,
  CloudWorkerStatusPayload,
  CommitteeEvaluationResponse,
  DecisionLogRecord,
  MarketSnapshot,
  PortfolioData,
  RiskPolicyData,
  Timeframe,
  TradeRecord,
} from '@/lib/types';
import IntegratedTradesLedger from './IntegratedTradesLedger';

const Office3DScene = dynamic(() => import('./Office3DScene'), {
  ssr: false,
  loading: () => (
    <div className="bg-[#111827] border border-slate-800 rounded-lg h-[460px] flex items-center justify-center text-xs text-slate-400">
      جارٍ تهيئة مشهد المكتب ثلاثي الأبعاد...
    </div>
  ),
});

const InteractiveMarketChart = dynamic(
  () => import('./InteractiveMarketChart'),
  {
    ssr: false,
    loading: () => (
      <div className="bg-[#111827] border border-slate-800 rounded-lg h-[420px] flex items-center justify-center text-xs text-slate-400">
        جارٍ تحميل الرسم البياني التفاعلي...
      </div>
    ),
  }
);

interface DashboardViewProps {
  portfolio: PortfolioData;
  riskPolicy: RiskPolicyData;
  employees: AIEmployeeData[];
  snapshots: MarketSnapshot[];
  workerStatus: CloudWorkerStatusPayload | null;
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  timeframe: Timeframe;
  onChangeTimeframe: (tf: Timeframe) => void;
  openTrades: TradeRecord[];
  allTrades: TradeRecord[];
  strictLiveOnly: boolean;
  latestLog: DecisionLogRecord | null;
  recentLogs: DecisionLogRecord[];
  liveEvaluation: CommitteeEvaluationResponse | null;
  evaluatingSymbol: string | null;
  evaluationStage: string;
  committeeError: string | null;
  closingTradeId: string | null;
  startingNow: boolean;
  onStartWorkingNow: () => void;
  onOpenCloudSettings: () => void;
  onRunCommittee: (symbol: string) => void;
  onCloseTrade: (trade: TradeRecord, reason: string) => void;
  onRefreshMarket: () => void;
  refreshingMarket: boolean;
  onInspectLog: (log: DecisionLogRecord) => void;
}

function formatMoney(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : val > 0 ? '+' : '';
  return `${sign}$${abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function verdictAr(v: string): { label: string; color: string } {
  switch (v) {
    case 'BUY':
      return { label: 'شراء', color: 'text-emerald-400' };
    case 'SELL':
      return { label: 'بيع', color: 'text-rose-400' };
    case 'BLOCKED':
      return { label: 'محظور بالمخاطر', color: 'text-amber-400' };
    default:
      return { label: 'انتظار ومراقبة', color: 'text-slate-400' };
  }
}

export default function DashboardView({
  portfolio,
  riskPolicy,
  employees,
  snapshots,
  workerStatus,
  selectedSymbol,
  onSelectSymbol,
  timeframe,
  onChangeTimeframe,
  openTrades,
  allTrades,
  strictLiveOnly,
  latestLog,
  recentLogs,
  liveEvaluation,
  evaluatingSymbol,
  evaluationStage,
  committeeError,
  closingTradeId,
  startingNow,
  onStartWorkingNow,
  onOpenCloudSettings,
  onRunCommittee,
  onCloseTrade,
  onRefreshMarket,
  refreshingMarket,
  onInspectLog,
}: DashboardViewProps) {
  const snapshotMap = useMemo(() => {
    const map = new Map<string, MarketSnapshot>();
    snapshots.forEach((s) => map.set(s.symbol, s));
    return map;
  }, [snapshots]);

  const activeSnapshot =
    snapshotMap.get(selectedSymbol) || snapshots[0] || null;

  const { unrealizedPnl, deployedCapital } = useMemo(() => {
    let pnl = 0;
    let deployed = 0;
    for (const t of openTrades) {
      const snap = snapshotMap.get(t.symbol);
      const livePx = snap?.price ?? t.currentPrice;
      const diff =
        t.side === 'BUY' ? livePx - t.entryPrice : t.entryPrice - livePx;
      pnl += diff * t.quantity;
      deployed += t.notionalValue;
    }
    return {
      unrealizedPnl: Math.round(pnl * 100) / 100,
      deployedCapital: Math.round(deployed * 100) / 100,
    };
  }, [openTrades, snapshotMap]);

  const totalEquity =
    Math.round((portfolio.cashBalance + deployedCapital + unrealizedPnl) * 100) /
    100;
  const totalReturnPct =
    ((totalEquity - portfolio.startingCapital) / portfolio.startingCapital) * 100;

  const maxDailyLossDollars =
    portfolio.startingCapital * (riskPolicy.maxDailyLossPct / 100);
  const dailyLossConsumedPct =
    portfolio.dailyRealizedPnl < 0
      ? Math.min(
          100,
          (Math.abs(portfolio.dailyRealizedPnl) / maxDailyLossDollars) * 100
        )
      : 0;

  const truthMetrics = useMemo(
    () =>
      computeTruthPerformanceMetrics({
        trades: allTrades,
        startingCapital: portfolio.startingCapital,
      }),
    [allTrades, portfolio.startingCapital]
  );

  const displayedDecision = useMemo(() => {
    if (liveEvaluation) {
      return {
        symbol: liveEvaluation.symbol,
        exchange: liveEvaluation.exchange,
        finalAction: liveEvaluation.riskFirewall.finalAction,
        consensusScore: liveEvaluation.executor.consensusScore,
        technicalVerdict: liveEvaluation.technical.verdict,
        technicalSummary: liveEvaluation.technical.summary,
        newsVerdict: liveEvaluation.news.verdict,
        newsSummary: liveEvaluation.news.summary,
        newsSources: liveEvaluation.news.sources,
        executorVerdict: liveEvaluation.executor.proposedAction,
        executorSummary: liveEvaluation.executor.summary,
        riskFirewallPassed: liveEvaluation.riskFirewall.passed,
        riskFirewallReason: liveEvaluation.riskFirewall.reason,
        proposedEntry: liveEvaluation.executor.entryPrice,
        proposedStopLoss: liveEvaluation.executor.stopLoss,
        proposedTakeProfit: liveEvaluation.executor.takeProfit,
      };
    }
    if (latestLog) {
      return latestLog;
    }
    return null;
  }, [liveEvaluation, latestLog]);

  return (
    <div className="space-y-6">
      {/* Emergency Stop Alert Banner */}
      {portfolio.emergencyStopActive && (
        <div className="bg-rose-950/50 border border-rose-800/80 rounded-lg px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-rose-200">
                إيقاف الطوارئ الفوري مفعل حالياً
              </p>
              <p className="text-xs text-rose-300/80 mt-0.5">
                جميع أوامر التنفيذ التلقائي محظورة عبر جدار المخاطر حتى تقوم
                بإلغاء حالة الطوارئ من صفحة جدار المخاطر أو الشريط الجانبي.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Go-Live Readiness & Instant Start Launch Strip (2 Platforms: Binance + Alpaca) */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-white">
              جاهزية التشغيل الفوري — Binance و Alpaca فقط
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {portfolio.emergencyStopActive
                ? 'إيقاف الطوارئ مفعل — ألغِ حالة الطوارئ أولاً لاستئناف التداول التلقائي.'
                : portfolio.autoPilotEnabled
                ? 'الطيار الآلي يعمل الآن على أصول Binance للعملات الرقمية وAlpaca للأسهم الأمريكية ضمن جدار المخاطر الصارم.'
                : 'اضغط «ابدأ العمل الآن» لتفعيل الطيار الآلي 24/7 ومزامنة العامل السحابي وإطلاق أول دورة تحليل وتنفيذ حية فوراً.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenCloudSettings}
              className="px-3 py-2 text-xs font-medium bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5 text-slate-400" />
              <span>إعدادات 24/7 وتيليجرام</span>
            </button>

            <button
              type="button"
              onClick={onStartWorkingNow}
              disabled={
                startingNow ||
                Boolean(evaluatingSymbol) ||
                portfolio.emergencyStopActive
              }
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                portfolio.autoPilotEnabled
                  ? 'bg-sky-600 hover:bg-sky-500 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              {startingNow || Boolean(evaluatingSymbol) ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Zap className="w-3.5 h-3.5" />
              )}
              <span>
                {startingNow
                  ? 'جارٍ التشغيل والمزامنة...'
                  : portfolio.autoPilotEnabled
                  ? 'يعمل الآن · فحص فوري'
                  : 'ابدأ العمل الآن'}
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-800 border-t border-slate-800 bg-[#0D1322] text-xs">
          {/* 1. Binance Bridge */}
          <div className="px-5 py-3">
            <span className="text-slate-500 block">منصة Binance (العملات الرقمية)</span>
            {workerStatus?.binanceBridge?.connected ? (
              <>
                <span className="text-emerald-400 font-semibold mt-1 block">
                  متصل فعلياً ({workerStatus.binanceBridge.mode === 'testnet' ? 'Testnet' : 'Live'})
                </span>
                {workerStatus.binanceBridge.usdtFree !== null && (
                  <span className="text-slate-400 font-mono tabular-nums mt-0.5 block" dir="ltr">
                    USDT: ${workerStatus.binanceBridge.usdtFree.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                  </span>
                )}
              </>
            ) : workerStatus?.binanceBridge?.configured ? (
              <span className="text-rose-400 font-medium mt-1 block truncate" title={workerStatus.binanceBridge.error}>
                {workerStatus.binanceBridge.error || 'تعذر التحقق من مفاتيح Binance'}
              </span>
            ) : (
              <>
                <span className="text-slate-200 font-medium mt-1 block">
                  المحرك الواقعي الداخلي جاهز
                </span>
                <span className="text-slate-500 mt-0.5 block">
                  أسعار Binance حية 24/7
                </span>
              </>
            )}
          </div>

          {/* 2. Alpaca Bridge */}
          <div className="px-5 py-3">
            <span className="text-slate-500 block">منصة Alpaca (الأسهم الأمريكية)</span>
            {workerStatus?.alpacaPaper?.connected ? (
              <>
                <span className="text-emerald-400 font-semibold mt-1 block">
                  متصل فعلياً ({workerStatus.alpacaPaper.mode === 'paper' ? 'Paper' : 'Live'})
                </span>
                {workerStatus.alpacaPaper.equity !== null && (
                  <span className="text-slate-400 font-mono tabular-nums mt-0.5 block" dir="ltr">
                    Equity: ${workerStatus.alpacaPaper.equity.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                  </span>
                )}
              </>
            ) : workerStatus?.alpacaPaper?.configured ? (
              <span className="text-rose-400 font-medium mt-1 block truncate" title={workerStatus.alpacaPaper.error}>
                {workerStatus.alpacaPaper.error || 'تعذر التحقق من مفاتيح Alpaca'}
              </span>
            ) : (
              <>
                <span className="text-slate-200 font-medium mt-1 block">
                  المحرك الواقعي الداخلي جاهز
                </span>
                <span className="text-slate-500 mt-0.5 block">
                  أضف ALPACA_API_KEY للربط المباشر
                </span>
              </>
            )}
          </div>

          {/* 3. Telegram Bot */}
          <div className="px-5 py-3">
            <span className="text-slate-500 block">تنبيهات وتقارير تيليجرام</span>
            {workerStatus?.telegramConfigured ? (
              <>
                <span className="text-emerald-400 font-semibold mt-1 block">
                  متصل وجاهز للإرسال
                </span>
                <span className="text-slate-500 mt-0.5 block">
                  تنبيهات الصفقات والتقارير الدورية
                </span>
              </>
            ) : (
              <>
                <span className="text-amber-400 font-medium mt-1 block">
                  بانتظار مفاتيح تيليجرام
                </span>
                <span className="text-slate-500 mt-0.5 block">
                  تُضاف من Settings &gt; Secrets
                </span>
              </>
            )}
          </div>

          {/* 4. Auto-Pilot & Cloud Worker */}
          <div className="px-5 py-3">
            <span className="text-slate-500 block">الطيار الآلي والعامل السحابي</span>
            <span
              className={`font-semibold mt-1 block ${
                portfolio.emergencyStopActive
                  ? 'text-rose-400'
                  : portfolio.autoPilotEnabled
                  ? 'text-emerald-400'
                  : 'text-slate-200'
              }`}
            >
              {portfolio.emergencyStopActive
                ? 'متوقف للطوارئ'
                : portfolio.autoPilotEnabled
                ? 'نشط ويعمل تلقائياً'
                : 'جاهز للبدء الفوري'}
            </span>
            <span className="text-slate-500 font-mono tabular-nums mt-0.5 block">
              دورات الخادم: {workerStatus?.totalTicks ?? 0} ·{' '}
              {workerStatus?.cronSecretConfigured ? 'Cron مضبوط' : 'تشغيل مباشر'}
            </span>
          </div>
        </div>
      </section>

      {/* 4-Column Flat KPI Strip */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-800">
        <div className="p-5">
          <p className="text-xs text-slate-400">إجمالي حقوق الملكية</p>
          <p
            className="text-2xl font-mono tabular-nums font-semibold text-white mt-2 text-right"
            dir="ltr"
          >
            ${totalEquity.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
          <p className="text-xs text-slate-400 mt-1.5 flex items-center gap-2">
            <span>السيولة المتاحة</span>
            <span className="font-mono tabular-nums text-slate-300" dir="ltr">
              ${portfolio.cashBalance.toLocaleString('en-US', {
                maximumFractionDigits: 0,
              })}
            </span>
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-400">العائد الإجمالي والمحقق</p>
          <p
            className={`text-2xl font-mono tabular-nums font-semibold mt-2 text-right ${
              totalEquity - portfolio.startingCapital >= 0
                ? 'text-emerald-400'
                : 'text-rose-400'
            }`}
            dir="ltr"
          >
            {formatMoney(totalEquity - portfolio.startingCapital)}
          </p>
          <p className="text-xs text-slate-400 mt-1.5 flex items-center gap-2">
            <span>نسبة العائد</span>
            <span
              className={`font-mono tabular-nums ${
                totalReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
              dir="ltr"
            >
              {totalReturnPct >= 0 ? '+' : ''}
              {totalReturnPct.toFixed(2)}%
            </span>
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-400">الربح/الخسارة غير المحققة</p>
          <p
            className={`text-2xl font-mono tabular-nums font-semibold mt-2 text-right ${
              unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
            dir="ltr"
          >
            {formatMoney(unrealizedPnl)}
          </p>
          <p className="text-xs text-slate-400 mt-1.5">
            {openTrades.length} من {riskPolicy.maxOpenPositions} مراكز مفتوحة
            حالياً
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-400">قاطع الخسارة اليومي</p>
          <div className="flex items-baseline justify-between mt-2">
            <span
              className={`text-2xl font-mono tabular-nums font-semibold ${
                dailyLossConsumedPct >= 80
                  ? 'text-rose-400'
                  : dailyLossConsumedPct >= 45
                  ? 'text-amber-400'
                  : 'text-slate-100'
              }`}
              dir="ltr"
            >
              {dailyLossConsumedPct.toFixed(1)}%
            </span>
            <span className="text-xs text-slate-400">
              الحد {riskPolicy.maxDailyLossPct}%
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-sm mt-3 overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                dailyLossConsumedPct >= 80
                  ? 'bg-rose-500'
                  : dailyLossConsumedPct >= 45
                  ? 'bg-amber-500'
                  : 'bg-sky-500'
              }`}
              style={{ width: `${Math.max(dailyLossConsumedPct, 2)}%` }}
            />
          </div>
        </div>
      </section>

      {/* Honest Performance Truth Strip (Anti-Demo-Illusion) */}
      <section className="bg-[#0D1322] border border-slate-800/90 rounded-lg px-5 py-3.5 grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div>
          <span className="text-slate-500 block">أقصى تراجع (Max Drawdown)</span>
          <span
            className={`font-mono tabular-nums font-semibold mt-0.5 block ${
              truthMetrics.maxDrawdownPct >= 5
                ? 'text-rose-400'
                : truthMetrics.maxDrawdownPct > 0
                ? 'text-amber-400'
                : 'text-slate-200'
            }`}
            dir="ltr"
          >
            {truthMetrics.maxDrawdownPct.toFixed(2)}% ($
            {truthMetrics.maxDrawdownDollars.toFixed(2)})
          </span>
        </div>

        <div>
          <span className="text-slate-500 block">إجمالي العمولات والانزلاق المخصوم</span>
          <span
            className="font-mono tabular-nums font-semibold text-rose-300 mt-0.5 block"
            dir="ltr"
          >
            -${truthMetrics.estimatedTotalFrictionPaid.toFixed(2)}
          </span>
        </div>

        <div>
          <span className="text-slate-500 block">الصفقات الرابحة / الخاسرة</span>
          <span className="font-mono tabular-nums font-semibold text-slate-200 mt-0.5 block">
            {truthMetrics.winningCount} رابحة · {truthMetrics.losingCount} خاسرة
            {truthMetrics.closedCount > 0
              ? ` (${truthMetrics.winRatePct}%)`
              : ''}
          </span>
        </div>

        <div>
          <span className="text-slate-500 block">معامل الربح / بوابة السعر الحي</span>
          <span className="font-mono tabular-nums font-semibold text-slate-200 mt-0.5 block">
            PF {truthMetrics.profitFactor.toFixed(2)} ·{' '}
            <span
              className={strictLiveOnly ? 'text-emerald-400' : 'text-amber-400'}
            >
              {strictLiveOnly ? 'سعر حي فقط' : 'وضع مرن'}
            </span>
          </span>
        </div>
      </section>

      {/* Live Interactive 3D AI Office Scene (Team Working & Communicating) */}
      <Office3DScene
        employees={employees}
        activeSnapshot={activeSnapshot}
        openTradesCount={openTrades.length}
        autoPilotActive={Boolean(
          portfolio.autoPilotEnabled && !portfolio.emergencyStopActive
        )}
        latestDecision={displayedDecision}
        evaluatingSymbol={evaluatingSymbol}
        evaluationStage={evaluationStage}
        readOnly={false}
        onRunCommittee={onRunCommittee}
        onInspectLatestLog={
          latestLog ? () => onInspectLog(latestLog) : undefined
        }
      />

      {/* Main 12-Col Terminal Split: Interactive Market Chart (8) + Committee Deliberation (4) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Right 8 Cols: Interactive Candlestick & Area Chart */}
        <div className="lg:col-span-8 flex flex-col">
          <InteractiveMarketChart
            snapshots={snapshots}
            selectedSymbol={selectedSymbol}
            onSelectSymbol={onSelectSymbol}
            timeframe={timeframe}
            onChangeTimeframe={onChangeTimeframe}
            openTrades={openTrades}
            strictLiveOnly={strictLiveOnly}
            evaluatingSymbol={evaluatingSymbol}
            refreshingMarket={refreshingMarket}
            onRefreshMarket={onRefreshMarket}
            onRunCommittee={onRunCommittee}
          />
        </div>

        {/* Left 4 Cols: Live 3-Agent Committee Decision Room */}
        <div className="lg:col-span-4 bg-[#111827] border border-slate-800 rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  غرفة قرار الفريق الذكي
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  تعاون طارق ونورة وفيصل + جدار المخاطر
                </p>
              </div>
              {latestLog && (
                <button
                  type="button"
                  onClick={() => onInspectLog(latestLog)}
                  className="text-xs text-sky-400 hover:text-sky-300 cursor-pointer whitespace-nowrap"
                >
                  عرض المحضر
                </button>
              )}
            </div>

            {committeeError && (
              <div className="mt-4 p-3 rounded-md bg-rose-950/50 border border-rose-800/70 text-xs text-rose-300 leading-relaxed">
                {committeeError}
              </div>
            )}

            {evaluatingSymbol ? (
              <div className="py-10 space-y-5">
                <div className="flex items-center gap-3 text-sky-400">
                  <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-white">
                      اجتماع لجنة التداول حول{' '}
                      <span className="font-mono" dir="ltr">
                        {evaluatingSymbol}
                      </span>
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      {evaluationStage}
                    </p>
                  </div>
                </div>
                <div className="space-y-3 pt-2">
                  {(['technical', 'news', 'executor'] as const).map((role, idx) => (
                    <div
                      key={role}
                      className="flex items-center gap-3 py-2 border-b border-slate-800/70 last:border-0"
                    >
                      <div className="relative w-8 h-8 rounded overflow-hidden border border-slate-700 shrink-0">
                        <Image
                          src={AGENT_AVATARS[role]}
                          alt={role}
                          fill
                          sizes="32px"
                          className="object-cover"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="text-xs text-slate-300">
                        {idx === 0 && 'طارق يقرأ المؤشرات الفنية والزخم...'}
                        {idx === 1 && 'نورة تفحص الأخبار الحية عبر البحث الموثّق...'}
                        {idx === 2 && 'فيصل يصوغ قرار التنفيذ ويمرره لجدار المخاطر...'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : displayedDecision ? (
              <div className="mt-4 space-y-4">
                {/* Summary Header */}
                <div className="flex items-center justify-between">
                  <div className="text-xs text-slate-400">
                    الأصل:{' '}
                    <span className="font-mono text-white font-semibold" dir="ltr">
                      {displayedDecision.symbol}
                    </span>{' '}
                    · {displayedDecision.exchange}
                  </div>
                  <div className="text-xs font-semibold">
                    <span className={verdictAr(displayedDecision.finalAction).color}>
                      {verdictAr(displayedDecision.finalAction).label}
                    </span>
                    <span className="text-slate-500 mx-1.5">·</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      إجماع {displayedDecision.consensusScore}%
                    </span>
                  </div>
                </div>

                {/* 3 Agent Notes */}
                <div className="divide-y divide-slate-800/80">
                  <div className="py-3 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">
                        طارق · المحلل الفني
                      </span>
                      <span
                        className={verdictAr(displayedDecision.technicalVerdict).color}
                      >
                        {verdictAr(displayedDecision.technicalVerdict).label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed line-clamp-3">
                      {displayedDecision.technicalSummary}
                    </p>
                  </div>

                  <div className="py-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">
                        نورة · الأخبار والمشاعر
                      </span>
                      <span
                        className={verdictAr(displayedDecision.newsVerdict).color}
                      >
                        {verdictAr(displayedDecision.newsVerdict).label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed line-clamp-3">
                      {displayedDecision.newsSummary}
                    </p>
                    {displayedDecision.newsSources.length > 0 && (
                      <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
                        {displayedDecision.newsSources.slice(0, 2).map((src, i) => {
                          const parts = src.split(' | ');
                          const title = parts.length > 1 ? parts[0] : 'مصدر إخباري';
                          const url = parts.length > 1 ? parts[1] : src;
                          return (
                            <a
                              key={i}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 max-w-[180px] truncate"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span className="truncate">{title}</span>
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="py-3 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">
                        فيصل · منفذ الصفقات
                      </span>
                      <span
                        className={verdictAr(displayedDecision.executorVerdict).color}
                      >
                        {verdictAr(displayedDecision.executorVerdict).label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed line-clamp-3">
                      {displayedDecision.executorSummary}
                    </p>
                  </div>
                </div>

                {/* Risk Firewall Result */}
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <div className="flex items-center gap-2">
                      <ShieldCheck
                        className={`w-4 h-4 ${
                          displayedDecision.riskFirewallPassed
                            ? 'text-emerald-400'
                            : 'text-amber-400'
                        }`}
                      />
                      <span
                        className={
                          displayedDecision.riskFirewallPassed
                            ? 'text-emerald-400'
                            : 'text-amber-400'
                        }
                      >
                        {displayedDecision.riskFirewallPassed
                          ? 'جدار المخاطر: معتمد ونُفذ تلقائياً'
                          : 'جدار المخاطر: لم يُنفذ أمر'}
                      </span>
                    </div>
                    {latestLog && (
                      <button
                        type="button"
                        onClick={() => onInspectLog(latestLog)}
                        className="text-xs text-sky-400 hover:text-sky-300 font-medium cursor-pointer whitespace-nowrap"
                      >
                        قراءة المحضر الكامل ←
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {displayedDecision.riskFirewallReason}
                  </p>
                </div>
              </div>
            ) : (
              <div className="py-12 text-center space-y-3">
                <p className="text-sm font-medium text-slate-300">
                  لم تُسجّل دورة تحليل بعد
                </p>
                <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                  اضغط على «دراسة وتنفيذ فوري» أو فعّل «الطيار الآلي» في الأعلى
                  ليبدأ طارق ونورة وفيصل فحص السوق وتنفيذ الصفقات تلقائياً.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Recent Committee Meeting Minutes Feed (Every Meeting Logged & Inspectable) */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-white">
              محاضر اجتماعات الفريق الذكي المتتالية
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              تُحفظ هنا للرجوع إليها عند الحاجة فقط (لا تُرسل لتيليجرام — يصلك على تيليجرام تقرير الصفقات والأرباح كل 30 دقيقة)
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {recentLogs.length} محاضر مسجلة
          </span>
        </div>

        {recentLogs.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-500">
            لم تُسجل محاضر اجتماعات بعد — اضغط «ابدأ العمل الآن» أو «دراسة وتنفيذ فوري» لعقد أول اجتماع وإصدار المحضر.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {recentLogs.slice(0, 6).map((log) => {
              const v = verdictAr(log.finalAction);
              const timeStr = new Date(log.createdAtMs).toLocaleTimeString('ar-SA', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              });
              return (
                <div
                  key={log.id}
                  className="px-5 py-3.5 hover:bg-slate-800/30 transition-colors flex flex-wrap items-center justify-between gap-4 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-slate-500 tabular-nums shrink-0">
                      {timeStr}
                    </span>
                    <span className="font-mono font-semibold text-white shrink-0" dir="ltr">
                      {log.symbol}
                    </span>
                    <span className="text-slate-500 shrink-0">({log.exchange})</span>
                    <span className={`font-semibold shrink-0 ${v.color}`}>
                      {v.label} · إجماع {log.consensusScore}%
                    </span>
                  </div>

                  <div className="flex items-center gap-4 text-slate-400">
                    <span className="hidden md:inline truncate max-w-md">
                      طارق: {verdictAr(log.technicalVerdict).label} · نورة:{' '}
                      {verdictAr(log.newsVerdict).label} · فيصل:{' '}
                      {verdictAr(log.executorVerdict).label}
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectLog(log)}
                      className="px-3 py-1.5 bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-sky-400 hover:text-sky-300 rounded font-medium cursor-pointer whitespace-nowrap"
                    >
                      قراءة المحضر الكامل
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Unified Interactive Open + Closed + Blocked Trades Ledger */}
      <IntegratedTradesLedger
        allTrades={allTrades}
        snapshots={snapshots}
        decisionLogs={recentLogs}
        selectedSymbol={selectedSymbol}
        closingTradeId={closingTradeId}
        evaluatingSymbol={evaluatingSymbol}
        onSelectSymbol={onSelectSymbol}
        onCloseTrade={onCloseTrade}
        onInspectLog={onInspectLog}
        onRunCommittee={onRunCommittee}
      />
    </div>
  );
}
