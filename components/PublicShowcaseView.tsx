'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  FileText,
  Lock,
  Newspaper,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { fetchPublicShowcaseFromFirestore } from '@/lib/firestore-service';
import { buildPublicShowcasePayload } from '@/lib/showcase-sanitizer';
import {
  MarketSnapshot,
  PublicDecisionSummary,
  PublicShowcasePayload,
  Timeframe,
  TradeRecord,
} from '@/lib/types';
import PublicTradesLedger from './PublicTradesLedger';
import PWAInstallButton from './PWAInstallButton';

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

function verdictAr(v: string): { label: string; color: string } {
  switch (v) {
    case 'BUY':
      return { label: 'شراء', color: 'text-emerald-400' };
    case 'SELL':
      return { label: 'بيع', color: 'text-rose-400' };
    case 'BLOCKED':
      return { label: 'محظور بالمخاطر', color: 'text-amber-400' };
    default:
      return { label: 'مراقبة وانتظار', color: 'text-slate-400' };
  }
}

export default function PublicShowcaseView() {
  const [snapshots, setSnapshots] = useState<MarketSnapshot[]>([]);
  const [chartTimeframe, setChartTimeframe] = useState<Timeframe>('1h');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTC/USDT');
  const [refreshingMarket, setRefreshingMarket] = useState(false);

  const [showcase, setShowcase] = useState<PublicShowcasePayload>(() =>
    buildPublicShowcasePayload({
      employees: [],
      trades: [],
      decisionLogs: [],
    })
  );
  const [selectedDecision, setSelectedDecision] =
    useState<PublicDecisionSummary | null>(null);

  const fetchMarket = useCallback(
    async (tf: Timeframe, showSpinner = false) => {
      if (showSpinner) setRefreshingMarket(true);
      try {
        const res = await fetch(`/api/market?interval=${encodeURIComponent(tf)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = (await res.json()) as { snapshots?: MarketSnapshot[] };
        if (Array.isArray(data.snapshots)) {
          setSnapshots(data.snapshots);
        }
      } catch {
        // silent retry on next poll
      } finally {
        if (showSpinner) setRefreshingMarket(false);
      }
    },
    []
  );

  const fetchShowcase = useCallback(async () => {
    try {
      const [fsPayload, apiRes] = await Promise.all([
        fetchPublicShowcaseFromFirestore(),
        fetch('/api/showcase', { cache: 'no-store' })
          .then((r) => (r.ok ? (r.json() as Promise<PublicShowcasePayload>) : null))
          .catch(() => null),
      ]);

      if (fsPayload && apiRes) {
        setShowcase(fsPayload.updatedAtMs >= apiRes.updatedAtMs ? fsPayload : apiRes);
      } else if (fsPayload) {
        setShowcase(fsPayload);
      } else if (apiRes) {
        setShowcase(apiRes);
      }
    } catch {
      // preserve last known public showcase state
    }
  }, []);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      void fetchMarket(chartTimeframe, true);
    }, 0);
    const timer = setInterval(() => {
      void fetchMarket(chartTimeframe, false);
    }, 12000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(timer);
    };
  }, [chartTimeframe, fetchMarket]);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      void fetchShowcase();
    }, 0);
    const timer = setInterval(() => {
      void fetchShowcase();
    }, 20000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(timer);
    };
  }, [fetchShowcase]);

  const activeSnapshot = useMemo(
    () => snapshots.find((s) => s.symbol === selectedSymbol) || snapshots[0] || null,
    [snapshots, selectedSymbol]
  );

  // Convert sanitized public open trades into price-level reference objects ONLY (no dollar sizes)
  const chartOpenTradeLevels = useMemo<TradeRecord[]>(
    () =>
      showcase.trades
        .filter((t) => t.status === 'open')
        .map((t) => ({
          id: t.id,
          ownerId: 'public',
          symbol: t.symbol,
          assetName: t.assetName,
          market: t.market,
          exchange: t.exchange,
          side: t.side,
          status: t.status,
          entryPrice: t.entryPrice,
          currentPrice: t.currentPrice,
          exitPrice: t.exitPrice,
          quantity: 0,
          notionalValue: 0,
          stopLoss: t.stopLoss,
          takeProfit: t.takeProfit,
          riskAmount: 0,
          realizedPnl: 0,
          confidence: t.confidence,
          closeReason: t.closeReason,
          decisionLogId: t.decisionLogId,
          executionRoute: 'autonomous_engine',
          createdAtMs: t.createdAtMs,
          updatedAtMs: t.createdAtMs,
        })),
    [showcase.trades]
  );

  const latestDecision = showcase.decisions[0] || null;

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Public Header Contract */}
      <header className="w-full border-b border-slate-800/80 bg-[#090D16]/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link
            href="/"
            className="text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            وكيل
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm text-slate-400">
            <a
              href="#office"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              المكتب ثلاثي الأبعاد
            </a>
            <a
              href="#charts"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              الرسوم البيانية
            </a>
            <a
              href="#ledger"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              سجل الصفقات
            </a>
            <a
              href="#methodology"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              منهجية العمل
            </a>
          </nav>

          <div className="shrink-0">
            <Link
              href="/admin"
              className="px-4 py-2 text-xs font-medium bg-[#111827] hover:bg-slate-800 border border-slate-700 text-slate-100 rounded-md transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5 text-sky-400" />
              <span>دخول الإدارة</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 space-y-8">
        {/* Hero Headline + Percentage-Only Public Performance Strip */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-medium text-sky-400">
                منصة عرض عامة للقراءة فقط · العملات الرقمية (Binance) والأسهم الأمريكية (Alpaca)
              </p>
              <h1
                className="text-2xl sm:text-3xl font-bold text-white leading-tight"
                style={{ textWrap: 'balance' }}
              >
                غرفة عمليات التداول الذكية — شاهد فريق «وكيل» يعمل ويتداول لحظياً
              </h1>
              <p className="text-sm text-slate-400 leading-relaxed">
                بث مباشر لبيئة العمل الثلاثية الأبعاد وقرارات اللجنة الفنية والإخبارية مع سجل الصفقات بنسب العائد المئوية لحفظ خصوصية رأس المال.
              </p>
            </div>

            <PWAInstallButton />
          </div>

          <div className="bg-[#111827] border border-slate-800 rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-800">
            <div className="p-5">
              <p className="text-xs text-slate-400">العائد التراكمي المحقق والمفتوح</p>
              <p
                className={`text-2xl font-mono tabular-nums font-semibold mt-2 text-right ${
                  showcase.totalReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
                dir="ltr"
              >
                {showcase.totalReturnPct >= 0 ? '+' : ''}
                {showcase.totalReturnPct.toFixed(2)}%
              </p>
              <p className="text-xs text-slate-500 mt-1">
                نسبة صافية دون كشف قيمة رأس المال
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs text-slate-400">نسبة نجاح الصفقات المغلقة</p>
              <p className="text-2xl font-mono tabular-nums font-semibold text-white mt-2 text-right" dir="ltr">
                {showcase.winRatePct.toFixed(1)}%
              </p>
              <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                {showcase.closedTradesCount} صفقة مغلقة موثّقة
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs text-slate-400">معامل الربحية (Profit Factor)</p>
              <p className="text-2xl font-mono tabular-nums font-semibold text-sky-400 mt-2 text-right" dir="ltr">
                {showcase.profitFactor.toFixed(2)}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                نسبة الأرباح إلى الخسائر
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs text-slate-400">نشاط المكتب والصفقات</p>
              <p className="text-2xl font-mono tabular-nums font-semibold text-white mt-2 text-right">
                {showcase.openTradesCount} مفتوحة
              </p>
              <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                {showcase.blockedTradesCount} محظورة بجدار المخاطر
              </p>
            </div>
          </div>
        </section>

        {/* 1. 3D Oblique Corner-Camera Office Scene */}
        <div id="office">
          <Office3DScene
            employees={showcase.employees}
            activeSnapshot={activeSnapshot}
            openTradesCount={showcase.openTradesCount}
            autoPilotActive={showcase.autoPilotActive}
            latestDecision={latestDecision}
            readOnly={true}
            onInspectLatestLog={
              latestDecision ? () => setSelectedDecision(latestDecision) : undefined
            }
          />
        </div>

        {/* 2. Interactive Multi-Timeframe Candlestick Chart */}
        <div id="charts">
          <InteractiveMarketChart
            snapshots={snapshots}
            selectedSymbol={selectedSymbol}
            onSelectSymbol={setSelectedSymbol}
            timeframe={chartTimeframe}
            onChangeTimeframe={setChartTimeframe}
            openTrades={chartOpenTradeLevels}
            strictLiveOnly={true}
            evaluatingSymbol={null}
            refreshingMarket={refreshingMarket}
            readOnly={true}
            onRefreshMarket={() => fetchMarket(chartTimeframe, true)}
          />
        </div>

        {/* 3. Public Percentage-Only Trades Ledger */}
        <div id="ledger">
          <PublicTradesLedger
            trades={showcase.trades}
            snapshots={snapshots}
            decisions={showcase.decisions}
            selectedSymbol={selectedSymbol}
            onSelectSymbol={setSelectedSymbol}
            onInspectDecision={(d) => setSelectedDecision(d)}
          />
        </div>

        {/* 4. Read-Only Committee Minutes + Company Methodology */}
        <section id="methodology" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">
                أحدث محاضر وقرارات اللجنة
              </h2>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {showcase.decisions.length} سجل عرض
              </span>
            </div>

            {showcase.decisions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                لم تُنشر محاضر اجتماعات عامة بعد — تظهر فور اعتماد أول دورة فحص من لوحة الإدارة.
              </div>
            ) : (
              <div className="divide-y divide-slate-800">
                {showcase.decisions.slice(0, 5).map((d) => {
                  const v = verdictAr(d.finalAction);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setSelectedDecision(d)}
                      className="w-full px-5 py-3.5 text-right hover:bg-[#131C2E] transition-colors flex items-center justify-between gap-4 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-white" dir="ltr">
                            {d.symbol}
                          </span>
                          <span className="text-slate-600">·</span>
                          <span className={`font-semibold ${v.color}`}>{v.label}</span>
                          <span className="text-slate-600">·</span>
                          <span className="text-slate-400 font-mono tabular-nums">
                            إجماع {d.consensusScore}%
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 truncate mt-1">
                          {d.riskFirewallReason}
                        </p>
                      </div>
                      <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-[#111827] border border-slate-800 rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white">
              منهجية عمل الشركة وجدار المخاطر
            </h2>
            <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
              <div className="flex items-start gap-3">
                <TrendingUp className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <p>
                  <strong className="text-white">التحليل الفني الكمي (طارق):</strong>{' '}
                  يفحص الزخم والمتوسطات وتقاطعات الدعوم والمقاومات على الأطر الزمنية الحية.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <Newspaper className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <p>
                  <strong className="text-white">الأخبار والمشاعر (نورة):</strong>{' '}
                  تتحقق عبر البحث الحي من الأخبار المؤثرة وتدفقات السيولة قبل تأكيد الإشارة.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p>
                  <strong className="text-white">التنفيذ وجدار المخاطر (فيصل):</strong>{' '}
                  يمنع أي صفقة تتجاوز حدود الخسارة اليومية أو تقل نسبة عائدها عن المطلوب، مع وقف خسارة وهدف محدَّدين مسبقاً.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-6 mt-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>منصة وكيل — بوابة العرض المؤسسي لأداء فريق التداول الذكي</span>
          <Link href="/admin" className="text-slate-400 hover:text-white transition-colors">
            بوابة إدارة المنصة
          </Link>
        </div>
      </footer>

      {/* Read-Only Committee Minutes Modal */}
      {selectedDecision && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#111827] border border-slate-800 rounded-lg max-w-2xl w-full max-h-[85vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  محضر اجتماع الفريق حول {selectedDecision.symbol}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {selectedDecision.exchange} · إجماع {selectedDecision.consensusScore}% ·{' '}
                  {verdictAr(selectedDecision.finalAction).label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDecision(null)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs leading-relaxed">
              <div className="p-3.5 rounded bg-[#090D16] border border-slate-800 space-y-1">
                <p className="font-semibold text-sky-400">
                  طارق المنصور — التحليل الفني ({verdictAr(selectedDecision.technicalVerdict).label})
                </p>
                <p className="text-slate-200">{selectedDecision.technicalSummary}</p>
              </div>

              <div className="p-3.5 rounded bg-[#090D16] border border-slate-800 space-y-1.5">
                <p className="font-semibold text-amber-400">
                  نورة العتيبي — الأخبار والمشاعر ({verdictAr(selectedDecision.newsVerdict).label})
                </p>
                <p className="text-slate-200">{selectedDecision.newsSummary}</p>
                {selectedDecision.newsSources.length > 0 && (
                  <ul className="pt-1 space-y-1 text-[11px] text-slate-400 list-disc list-inside">
                    {selectedDecision.newsSources.map((src, i) => (
                      <li key={i}>{src}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-3.5 rounded bg-[#090D16] border border-slate-800 space-y-1">
                <p className="font-semibold text-emerald-400">
                  فيصل الحربي — التنفيذ وجدار المخاطر
                </p>
                <p className="text-slate-200">{selectedDecision.executorSummary}</p>
                <p className="text-slate-400 pt-1">
                  حكم جدار المخاطر: {selectedDecision.riskFirewallReason}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
