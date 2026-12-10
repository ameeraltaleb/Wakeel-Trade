'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  computeTruthPerformanceMetrics,
  MARKET_FRICTION_PROFILES,
} from '@/lib/realism-engine';
import {
  CloudWorkerConfig,
  CloudWorkerStatusPayload,
  PortfolioData,
  TradeRecord,
} from '@/lib/types';

interface CloudAutomationViewProps {
  status: CloudWorkerStatusPayload | null;
  portfolio: PortfolioData;
  trades: TradeRecord[];
  workerSettings: CloudWorkerConfig;
  loadingStatus: boolean;
  runningTick: boolean;
  sendingReport: boolean;
  syncingPending: boolean;
  onRefreshStatus: () => void;
  onRunTickNow: () => void;
  onSendTelegramReport: () => void;
  onSyncPendingToFirebase: () => void;
  onUpdateWorkerSettings: (next: Partial<CloudWorkerConfig>) => void;
}

const INTERVAL_OPTIONS: Array<{ value: 0.5 | 1 | 4 | 12 | 24; label: string }> = [
  { value: 0.5, label: 'كل نصف ساعة (30 دقيقة)' },
  { value: 1, label: 'كل ساعة' },
  { value: 4, label: 'كل 4 ساعات' },
  { value: 12, label: 'كل 12 ساعة' },
  { value: 24, label: 'تقرير يومي (24 ساعة)' },
];

function formatDateAr(iso: string | null): string {
  if (!iso) return 'لم يُسجل بعد';
  try {
    return new Date(iso).toLocaleString('ar-SA', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export default function CloudAutomationView({
  status,
  portfolio,
  trades,
  workerSettings,
  loadingStatus,
  runningTick,
  sendingReport,
  syncingPending,
  onRefreshStatus,
  onRunTickNow,
  onSendTelegramReport,
  onSyncPendingToFirebase,
  onUpdateWorkerSettings,
}: CloudAutomationViewProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);

  const workerEndpointUrl = useMemo(() => {
    if (typeof window !== 'undefined') {
      return `${window.location.origin}/api/worker/tick`;
    }
    return '/api/worker/tick';
  }, []);

  const truth = useMemo(
    () =>
      computeTruthPerformanceMetrics({
        trades,
        startingCapital: portfolio.startingCapital,
      }),
    [trades, portfolio.startingCapital]
  );

  const openTradesCount = useMemo(
    () => trades.filter((t) => t.status === 'open').length,
    [trades]
  );

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(workerEndpointUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // clipboard permission fallback
    }
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Private Lockdown & 24/7 Cloud Worker Status */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-white">
              <Lock className="w-4 h-4 text-sky-400 shrink-0" />
              <h2 className="text-base font-semibold">
                التشغيل السحابي 24/7 (واللابتوب مطفأ)
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              مكتبك الشخصي مقفل حصراً لحساب{' '}
              <span className="font-mono text-slate-200" dir="ltr">
                {status?.ownerEmail || 'ameeraltaleb@gmail.com'}
              </span>{' '}
              في الواجهة والخادم وقواعد Firebase.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onRefreshStatus}
              disabled={loadingStatus}
              className="px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`}
              />
              <span>تحديث الحالة</span>
            </button>

            <button
              type="button"
              onClick={onRunTickNow}
              disabled={runningTick}
              className="px-4 py-2 text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              {runningTick ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              <span>تشغيل دورة خادمية الآن</span>
            </button>
          </div>
        </div>

        {/* Flat 4-Col Worker Telemetry Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-800 border border-slate-800 rounded-md bg-[#0C1220]">
          <div className="p-4">
            <p className="text-xs text-slate-400">آخر دورة خادمية (24/7)</p>
            <p className="text-sm font-medium text-white mt-1.5">
              {formatDateAr(status?.lastTickAt ?? null)}
            </p>
            <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
              إجمالي الدورات: {status?.totalTicks ?? 0}
            </p>
          </div>

          <div className="p-4">
            <p className="text-xs text-slate-400">بوت تيليجرام للتقارير</p>
            <p
              className={`text-sm font-semibold mt-1.5 ${
                status?.telegramConfigured
                  ? 'text-emerald-400'
                  : 'text-amber-400'
              }`}
            >
              {status?.telegramConfigured
                ? 'متصل وجاهز للإرسال'
                : 'بانتظار مفاتيح Secrets'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              آخر تقرير: {formatDateAr(status?.lastReportAt ?? null)}
            </p>
          </div>

          <div className="p-4">
            <p className="text-xs text-slate-400">مفتاح المجدول السحابي</p>
            <p
              className={`text-sm font-semibold mt-1.5 ${
                status?.cronSecretConfigured
                  ? 'text-emerald-400'
                  : 'text-amber-400'
              }`}
            >
              {status?.cronSecretConfigured
                ? 'CRON_SECRET مضبوط'
                : 'لم يُضبط CRON_SECRET بعد'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              للتشغيل الخارجي كل 5 دقائق
            </p>
          </div>

          <div className="p-4">
            <p className="text-xs text-slate-400">عمليات الخلفية بانتظار المزامنة</p>
            <p className="text-sm font-mono tabular-nums font-semibold text-white mt-1.5">
              {status?.pendingTradesCount ?? 0} صفقات ·{' '}
              {status?.pendingLogsCount ?? 0} قرارات
            </p>
            <button
              type="button"
              onClick={onSyncPendingToFirebase}
              disabled={
                syncingPending ||
                ((status?.pendingTradesCount ?? 0) === 0 &&
                  (status?.pendingLogsCount ?? 0) === 0)
              }
              className="mt-1.5 text-xs text-sky-400 hover:text-sky-300 disabled:text-slate-600 cursor-pointer"
            >
              {syncingPending
                ? 'جارٍ المزامنة مع Firebase...'
                : 'مزامنة نتائج الخلفية مع Firebase'}
            </button>
          </div>
        </div>

        {status?.alpacaPaper && (
          <div className="px-4 py-3 rounded-md bg-[#090D16] border border-slate-800 text-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck
                className={`w-4 h-4 shrink-0 ${
                  status.alpacaPaper.connected
                    ? 'text-emerald-400'
                    : status.alpacaPaper.configured
                    ? 'text-rose-400'
                    : 'text-slate-500'
                }`}
              />
              <div>
                <span className="font-semibold text-white">
                  جسر Alpaca Paper للأسهم الأمريكية:{' '}
                </span>
                <span
                  className={
                    status.alpacaPaper.connected
                      ? 'text-emerald-400 font-medium'
                      : status.alpacaPaper.configured
                      ? 'text-rose-400'
                      : 'text-slate-400'
                  }
                >
                  {status.alpacaPaper.connected
                    ? `متصل فعلياً (${
                        status.alpacaPaper.mode === 'paper' ? 'Paper Trading' : 'Live'
                      })`
                    : status.alpacaPaper.configured
                    ? status.alpacaPaper.error || 'تعذر التحقق من المفاتيح'
                    : 'غير مربوط بعد (أضف ALPACA_API_KEY و ALPACA_API_SECRET في Secrets)'}
                </span>
              </div>
            </div>

            {status.alpacaPaper.connected &&
              status.alpacaPaper.equity !== null && (
                <div
                  className="flex items-center gap-4 font-mono tabular-nums text-slate-300"
                  dir="ltr"
                >
                  <span>
                    Equity: $
                    {status.alpacaPaper.equity.toLocaleString('en-US', {
                      maximumFractionDigits: 2,
                    })}
                  </span>
                  {status.alpacaPaper.buyingPower !== null && (
                    <span className="text-sky-400">
                      Buying Power: $
                      {status.alpacaPaper.buyingPower.toLocaleString('en-US', {
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  )}
                </div>
              )}
          </div>
        )}

        {status?.binanceBridge && (
          <div className="px-4 py-3 rounded-md bg-[#090D16] border border-slate-800 text-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck
                className={`w-4 h-4 shrink-0 ${
                  status.binanceBridge.connected
                    ? 'text-emerald-400'
                    : status.binanceBridge.configured
                    ? 'text-rose-400'
                    : 'text-slate-500'
                }`}
              />
              <div>
                <span className="font-semibold text-white">
                  جسر Binance للعملات الرقمية:{' '}
                </span>
                <span
                  className={
                    status.binanceBridge.connected
                      ? 'text-emerald-400 font-medium'
                      : status.binanceBridge.configured
                      ? 'text-rose-400'
                      : 'text-slate-400'
                  }
                >
                  {status.binanceBridge.connected
                    ? `متصل فعلياً (${
                        status.binanceBridge.mode === 'testnet'
                          ? 'Spot Testnet'
                          : 'Live Spot'
                      })`
                    : status.binanceBridge.configured
                    ? status.binanceBridge.error || 'تعذر التحقق من مفاتيح Binance'
                    : 'غير مربوط بعد (أضف BINANCE_API_KEY و BINANCE_API_SECRET في Secrets)'}
                </span>
              </div>
            </div>

            {status.binanceBridge.connected &&
              status.binanceBridge.usdtFree !== null && (
                <div
                  className="flex items-center gap-4 font-mono tabular-nums text-slate-300"
                  dir="ltr"
                >
                  <span>
                    USDT Free: $
                    {status.binanceBridge.usdtFree.toLocaleString('en-US', {
                      maximumFractionDigits: 2,
                    })}
                  </span>
                  <span
                    className={
                      status.binanceBridge.canTrade
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }
                  >
                    {status.binanceBridge.canTrade ? 'Trading Active' : 'Read-Only'}
                  </span>
                </div>
              )}
          </div>
        )}

        {status?.lastTickSummary && (
          <div className="px-4 py-3 rounded-md bg-[#090D16] border border-slate-800 text-xs text-slate-300 flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-sky-400 shrink-0" />
            <span>
              <strong className="text-slate-100">ملخص آخر دورة: </strong>
              {status.lastTickSummary}
            </span>
          </div>
        )}
      </section>

      {/* Section 2: Strict Trading Realism Protocol (Anti-Demo-Illusion) */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-white">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <h2 className="text-base font-semibold">
                بروتوكول الواقعية التداولية الصارم (لا أرباح تجريبية وهمية)
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
              تُحسب كل صفقة بنموذج احتكاك محافظ (أقسى قليلاً من المتوسط الفعلي):
              فارق سعري Bid/Ask، انزلاق ديناميكي مرتبط بالتقلب ATR (مضاعف 1.5×
              عند وقف الخسارة)، عمولة منفذ السوق لكل طرف، ورسوم تبييت للمراكز
              الطويلة.
            </p>
          </div>

          <label className="flex items-center gap-3 cursor-pointer select-none bg-[#090D16] border border-slate-800 px-4 py-2.5 rounded-md">
            <input
              type="checkbox"
              checked={workerSettings.strictLiveOnly}
              onChange={(e) =>
                onUpdateWorkerSettings({ strictLiveOnly: e.target.checked })
              }
              className="w-4 h-4 accent-sky-500 cursor-pointer"
            />
            <div>
              <span className="text-xs font-semibold text-white block">
                حظر التنفيذ عند عدم توفر سعر حي 100%
              </span>
              <span className="text-[11px] text-slate-400">
                يمنع فتح أو إغلاق أي صفقة أثناء إغلاق السوق أو البيانات التقديرية
              </span>
            </div>
          </label>
        </div>

        {/* Friction Schedule Table */}
        <div className="overflow-x-auto border border-slate-800 rounded-md">
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-[#0C1220] border-b border-slate-800 text-slate-400">
                <th className="py-3 px-4 font-medium">السوق / المنصات</th>
                <th className="py-3 px-4 font-medium">نصف الفارق السعري (Spread)</th>
                <th className="py-3 px-4 font-medium">الانزلاق الأساسي (Slippage)</th>
                <th className="py-3 px-4 font-medium">عمولة الطرف (Taker Fee)</th>
                <th className="py-3 px-4 font-medium">رسوم التبييت اليومية</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {Object.values(MARKET_FRICTION_PROFILES)
                .filter((p) => p.market === 'crypto' || p.market === 'stocks')
                .map((p) => (
                <tr key={p.market} className="hover:bg-slate-800/20">
                  <td className="py-3 px-4 text-slate-200 font-medium">
                    {p.labelAr}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-300" dir="ltr">
                    {(p.halfSpreadBps / 100).toFixed(3)}%
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-amber-300" dir="ltr">
                    {(p.baseSlippageBps / 100).toFixed(3)}% + ATR
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-rose-300" dir="ltr">
                    {(p.takerFeeRate * 100).toFixed(2)}% × 2
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-400" dir="ltr">
                    {(p.dailyCarryRate * 100).toFixed(3)}% / 24h
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Telegram Periodic & Instant Reports + Live Message Preview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-6 bg-[#111827] border border-slate-800 rounded-lg p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-800">
              <h2 className="text-base font-semibold text-white">
                إعدادات تقارير وتنبيهات تيليجرام
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                استلم كشفاً صادقاً بالأرباح والخسائر والعمولات وأقصى تراجع مباشرة
                على هاتفك أثناء غيابك.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-300 block">
                فترة إرسال التقرير الدوري التلقائي
              </label>
              <div className="grid grid-cols-2 gap-2">
                {INTERVAL_OPTIONS.map((opt) => {
                  const active = workerSettings.reportIntervalHours === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        onUpdateWorkerSettings({ reportIntervalHours: opt.value })
                      }
                      className={`px-3 py-2 text-xs rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-600/20 border-sky-500 text-sky-300 font-semibold'
                          : 'bg-[#090D16] border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center justify-between gap-4 p-3.5 rounded-md bg-[#090D16] border border-slate-800 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-white">
                  تنبيه فوري عند فتح أو إغلاق أي صفقة
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  يرسل السعر الفعلي بعد الانزلاق وسبب الإغلاق وصافي النتيجة
                </p>
              </div>
              <input
                type="checkbox"
                checked={workerSettings.instantTradeAlerts}
                onChange={(e) =>
                  onUpdateWorkerSettings({
                    instantTradeAlerts: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-sky-500 cursor-pointer shrink-0"
              />
            </label>
          </div>

          <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-400">
              تُحفظ مفاتيح البوت حصراً في الخادم عبر Settings &gt; Secrets
            </span>
            <button
              type="button"
              onClick={onSendTelegramReport}
              disabled={sendingReport || !status?.telegramConfigured}
              className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors inline-flex items-center gap-2 cursor-pointer"
            >
              {sendingReport ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>إرسال تقرير تجريبي إلى تيليجرام الآن</span>
            </button>
          </div>
        </div>

        {/* Live Realistic Telegram Report Preview */}
        <div className="lg:col-span-6 bg-[#111827] border border-slate-800 rounded-lg p-6 flex flex-col justify-between">
          <div>
            <div className="pb-3 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                معاينة حية لتقرير تيليجرام
              </h3>
              <span className="text-xs text-slate-400">
                أرقام صافية بعد التكاليف
              </span>
            </div>

            <div className="mt-4 p-4 rounded-md bg-[#090D16] border border-slate-800 text-xs text-slate-200 leading-relaxed space-y-2 font-sans">
              <p className="font-bold text-white">
                تقرير «وكيل» الدوري — الأداء الواقعي الصافي
              </p>
              <div className="border-t border-slate-800 pt-2 space-y-1">
                <p>
                  السيولة المتاحة:{' '}
                  <span className="font-mono tabular-nums" dir="ltr">
                    ${portfolio.cashBalance.toFixed(2)}
                  </span>
                </p>
                <p>
                  صافي الربح المحقق بعد العمولات:{' '}
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      portfolio.realizedPnl >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                    dir="ltr"
                  >
                    {portfolio.realizedPnl >= 0 ? '+' : '-'}$
                    {Math.abs(portfolio.realizedPnl).toFixed(2)}
                  </span>
                </p>
                <p>
                  أقصى تراجع (Max Drawdown):{' '}
                  <span className="font-mono tabular-nums text-amber-400" dir="ltr">
                    {truth.maxDrawdownPct.toFixed(2)}% ($
                    {truth.maxDrawdownDollars.toFixed(2)})
                  </span>
                </p>
                <p>
                  إجمالي العمولات والاحتكاك المقدر:{' '}
                  <span className="font-mono tabular-nums text-rose-300" dir="ltr">
                    ${truth.estimatedTotalFrictionPaid.toFixed(2)}
                  </span>
                </p>
                <p>
                  الصفقات المغلقة: {truth.closedCount} (رابحة: {truth.winningCount}{' '}
                  / خاسرة: {truth.losingCount} · دقة {truth.winRatePct}%) · معامل
                  الربح: {truth.profitFactor.toFixed(2)}
                </p>
                <p className="text-slate-400">
                  المراكز المفتوحة الآن: {openTradesCount} · بوابة السعر الحي:{' '}
                  {workerSettings.strictLiveOnly ? 'مفعّلة 100%' : 'مرنة'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: 3-Step Arabic Setup Guide for 24/7 Cloud Cron & Telegram */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg p-6 space-y-4">
        <div className="pb-3 border-b border-slate-800 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-sky-400 shrink-0" />
          <h2 className="text-base font-semibold text-white">
            دليل التفعيل الدائم 24/7 (في 3 خطوات فقط)
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
          <div className="p-4 rounded-md bg-[#090D16] border border-slate-800 space-y-2">
            <p className="font-semibold text-sky-400">01. إنشاء بوت تيليجرام خاص بك</p>
            <p className="text-slate-400 leading-relaxed">
              افتح <span className="font-mono text-slate-200" dir="ltr">@BotFather</span> في
              تيليجرام وأرسل <span className="font-mono text-slate-200" dir="ltr">/newbot</span>{' '}
              لتحصل على التوكن، ثم افتح البوت واضغط Start واحصل على رقم محادثتك من{' '}
              <span className="font-mono text-slate-200" dir="ltr">@userinfobot</span>.
            </p>
          </div>

          <div className="p-4 rounded-md bg-[#090D16] border border-slate-800 space-y-2">
            <p className="font-semibold text-sky-400">
              02. إضافة الأسرار في Settings &gt; Secrets
            </p>
            <p className="text-slate-400 leading-relaxed">
              أضف المتغيرات الثلاثة التالية في لوحة الأسرار بالمشروع دون كتابتها
              في الكود:
            </p>
            <div className="font-mono text-[11px] text-slate-200 space-y-1 pt-1" dir="ltr">
              <div>TELEGRAM_BOT_TOKEN</div>
              <div>TELEGRAM_CHAT_ID</div>
              <div>CRON_SECRET (أي كلمة سر طويلة عشوائية)</div>
            </div>
          </div>

          <div className="p-4 rounded-md bg-[#090D16] border border-slate-800 space-y-2">
            <p className="font-semibold text-sky-400">
              03. ربط المجدول السحابي (يعمل واللابتوب مطفأ)
            </p>
            <p className="text-slate-400 leading-relaxed">
              أنشئ مهمة مجانية كل 5 دقائق في Google Cloud Scheduler أو{' '}
              <span className="font-mono text-slate-200" dir="ltr">cron-job.org</span>{' '}
              تستدعي الرابط التالي مع ترويسة{' '}
              <span className="font-mono text-slate-200" dir="ltr">
                Authorization: Bearer YOUR_CRON_SECRET
              </span>
              :
            </p>
            <div className="flex items-center gap-2 pt-1" dir="ltr">
              <code className="flex-1 bg-slate-900 border border-slate-800 px-2.5 py-1.5 rounded text-[11px] text-sky-300 truncate">
                {workerEndpointUrl}
              </code>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer shrink-0"
                title="نسخ الرابط"
              >
                {copiedUrl ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
