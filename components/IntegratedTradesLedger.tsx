'use client';

import React, { useMemo, useState } from 'react';
import { FileText, Loader2, Search, TrendingUp, XCircle } from 'lucide-react';
import {
  DecisionLogRecord,
  MARKET_LABELS_AR,
  MarketSnapshot,
  TradeRecord,
} from '@/lib/types';

interface IntegratedTradesLedgerProps {
  allTrades: TradeRecord[];
  snapshots: MarketSnapshot[];
  decisionLogs: DecisionLogRecord[];
  selectedSymbol: string;
  closingTradeId: string | null;
  evaluatingSymbol: string | null;
  onSelectSymbol: (symbol: string) => void;
  onCloseTrade: (trade: TradeRecord, reason: string) => void;
  onInspectLog: (log: DecisionLogRecord) => void;
  onRunCommittee: (symbol: string) => void;
}

type StatusTab = 'open' | 'closed' | 'blocked' | 'all';
type PlatformFilter = 'all' | 'Binance' | 'Alpaca';

function formatMoney(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : val > 0 ? '+' : '';
  return `${sign}$${abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatPrice(val: number, decimals = 2): string {
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString('ar-SA', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function IntegratedTradesLedger({
  allTrades,
  snapshots,
  decisionLogs,
  selectedSymbol,
  closingTradeId,
  evaluatingSymbol,
  onSelectSymbol,
  onCloseTrade,
  onInspectLog,
  onRunCommittee,
}: IntegratedTradesLedgerProps) {
  const [statusTab, setStatusTab] = useState<StatusTab>('open');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');
  const [queryText, setQueryText] = useState('');

  const snapshotMap = useMemo(() => {
    const map = new Map<string, MarketSnapshot>();
    snapshots.forEach((s) => map.set(s.symbol, s));
    return map;
  }, [snapshots]);

  const logById = useMemo(() => {
    const map = new Map<string, DecisionLogRecord>();
    decisionLogs.forEach((l) => map.set(l.id, l));
    return map;
  }, [decisionLogs]);

  const counts = useMemo(() => {
    let open = 0;
    let closed = 0;
    let blocked = 0;
    for (const t of allTrades) {
      if (t.status === 'open') open++;
      else if (t.status === 'closed') closed++;
      else if (t.status === 'blocked') blocked++;
    }
    return { open, closed, blocked, all: allTrades.length };
  }, [allTrades]);

  const filteredTrades = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return allTrades.filter((t) => {
      if (statusTab !== 'all' && t.status !== statusTab) return false;
      if (
        platformFilter !== 'all' &&
        !t.exchange.toLowerCase().includes(platformFilter.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        t.symbol.toLowerCase().includes(q) ||
        t.assetName.toLowerCase().includes(q) ||
        t.exchange.toLowerCase().includes(q)
      );
    });
  }, [allTrades, statusTab, platformFilter, queryText]);

  const netSummary = useMemo(() => {
    let openPnl = 0;
    let closedPnl = 0;
    for (const t of allTrades) {
      if (t.status === 'open') {
        const livePx = snapshotMap.get(t.symbol)?.price ?? t.currentPrice;
        const diff =
          t.side === 'BUY' ? livePx - t.entryPrice : t.entryPrice - livePx;
        openPnl += diff * t.quantity;
      } else if (t.status === 'closed') {
        closedPnl += t.realizedPnl;
      }
    }
    return {
      openPnl: Math.round(openPnl * 100) / 100,
      closedPnl: Math.round(closedPnl * 100) / 100,
      totalPnl: Math.round((openPnl + closedPnl) * 100) / 100,
    };
  }, [allTrades, snapshotMap]);

  return (
    <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              سجل الصفقات التفاعلي (المفتوحة والمغلقة)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              اضغط على أي صفقة لعرض شارتها ومستوياتها في الرسم البياني أعلاه
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-md">
            {(
              [
                { id: 'open', label: `المفتوحة (${counts.open})` },
                { id: 'closed', label: `المغلقة (${counts.closed})` },
                { id: 'blocked', label: `المحظورة (${counts.blocked})` },
                { id: 'all', label: `الكل (${counts.all})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  statusTab === tab.id
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-md">
            {(
              [
                { id: 'all', label: 'كل المنصات' },
                { id: 'Binance', label: 'Binance' },
                { id: 'Alpaca', label: 'Alpaca' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlatformFilter(p.id)}
                className={`px-2.5 py-1 text-xs rounded transition-colors cursor-pointer whitespace-nowrap ${
                  platformFilter === p.id
                    ? 'bg-slate-800 text-white font-medium'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="بحث بالرمز أو الأصل..."
              className="bg-[#090D16] border border-slate-800 rounded-md pr-9 pl-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 w-44"
            />
          </div>
        </div>
      </div>

      <div className="px-5 py-2.5 bg-[#0D1322] border-b border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-5">
          <div>
            <span className="text-slate-500">المفتوحة حالياً: </span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                netSummary.openPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
              dir="ltr"
            >
              {formatMoney(netSummary.openPnl)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">المغلقة المحققة: </span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                netSummary.closedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
              dir="ltr"
            >
              {formatMoney(netSummary.closedPnl)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">صافي الإجمالي: </span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                netSummary.totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
              dir="ltr"
            >
              {formatMoney(netSummary.totalPnl)}
            </span>
          </div>
        </div>

        <span className="text-slate-500 font-mono tabular-nums">
          عرض {filteredTrades.length} من {allTrades.length}
        </span>
      </div>

      {filteredTrades.length === 0 ? (
        <div className="px-6 py-12 text-center space-y-3">
          <p className="text-sm text-slate-300 font-medium">
            {statusTab === 'open'
              ? 'لا توجد صفقات مفتوحة حالياً'
              : statusTab === 'closed'
              ? 'لا توجد صفقات مغلقة بعد'
              : 'لا توجد نتائج مطابقة للتصفية الحالية'}
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {statusTab === 'open'
              ? 'عندما يعتمد فريق الذكاء الاصطناعي فرصة صالحة عبر جدار المخاطر، تفتح الصفقة وتظهر هنا مع مستوياتها على الرسم البياني.'
              : 'تُحفظ كل صفقة مغلقة أو محظورة مع السبب والنتيجة الصافية لمراجعتها في أي وقت.'}
          </p>
          {statusTab === 'open' && (
            <button
              type="button"
              onClick={() => onRunCommittee(selectedSymbol)}
              disabled={Boolean(evaluatingSymbol)}
              className="mt-1 px-4 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md transition-colors cursor-pointer"
            >
              فحص {selectedSymbol} الآن عبر الفريق
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400 bg-[#0D1322]">
                <th className="py-3 px-4 font-medium">الأصل / المنصة</th>
                <th className="py-3 px-4 font-medium">الاتجاه والحالة</th>
                <th className="py-3 px-4 font-medium">الكمية / القيمة</th>
                <th className="py-3 px-4 font-medium">الدخول / الحالي أو الإغلاق</th>
                <th className="py-3 px-4 font-medium">الوقف / الهدف</th>
                <th className="py-3 px-4 font-medium">النتيجة</th>
                <th className="py-3 px-4 font-medium text-left">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {filteredTrades.map((trade) => {
                const snap = snapshotMap.get(trade.symbol);
                const dec = snap?.decimals ?? 2;
                const livePx =
                  trade.status === 'open'
                    ? snap?.price ?? trade.currentPrice
                    : trade.exitPrice || trade.currentPrice;
                const unrealized =
                  trade.status === 'open'
                    ? Math.round(
                        (trade.side === 'BUY'
                          ? livePx - trade.entryPrice
                          : trade.entryPrice - livePx) *
                          trade.quantity *
                          100
                      ) / 100
                    : trade.realizedPnl;
                const pnlPct =
                  trade.notionalValue > 0
                    ? (unrealized / trade.notionalValue) * 100
                    : 0;
                const isSelectedChart = trade.symbol === selectedSymbol;
                const linkedLog = logById.get(trade.decisionLogId);

                return (
                  <tr
                    key={trade.id}
                    onClick={() => onSelectSymbol(trade.symbol)}
                    className={`transition-colors cursor-pointer ${
                      isSelectedChart
                        ? 'bg-sky-950/25 hover:bg-sky-950/35'
                        : 'hover:bg-slate-800/30'
                    }`}
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-white" dir="ltr">
                          {trade.symbol}
                        </span>
                        {isSelectedChart && (
                          <TrendingUp
                            className="w-3.5 h-3.5 text-sky-400 shrink-0"
                            aria-label="معروض على الرسم"
                          />
                        )}
                      </div>
                      <div className="text-slate-400 mt-0.5">
                        {trade.exchange} · {MARKET_LABELS_AR[trade.market]} ·{' '}
                        {formatDateTime(trade.createdAtMs)}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-semibold ${
                            trade.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {trade.side === 'BUY' ? 'شراء' : 'بيع'}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span
                          className={
                            trade.status === 'open'
                              ? 'text-sky-400 font-medium'
                              : trade.status === 'closed'
                              ? 'text-slate-300'
                              : 'text-amber-400'
                          }
                        >
                          {trade.status === 'open'
                            ? 'مفتوحة'
                            : trade.status === 'closed'
                            ? 'مغلقة'
                            : 'محظورة'}
                        </span>
                      </div>
                      <div className="text-slate-500 mt-0.5 truncate max-w-[190px]">
                        {trade.closeReason || `إجماع ${trade.confidence}%`}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-mono tabular-nums" dir="ltr">
                      <div className="text-slate-200">{trade.quantity}</div>
                      <div className="text-slate-500 mt-0.5">
                        ${trade.notionalValue.toLocaleString('en-US', {
                          maximumFractionDigits: 0,
                        })}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-mono tabular-nums" dir="ltr">
                      <div className="text-slate-400">
                        {formatPrice(trade.entryPrice, dec)}
                      </div>
                      <div className="text-white font-medium mt-0.5">
                        {formatPrice(livePx, dec)}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-mono tabular-nums" dir="ltr">
                      <div className="text-rose-400">
                        SL {formatPrice(trade.stopLoss, dec)}
                      </div>
                      <div className="text-emerald-400 mt-0.5">
                        TP {formatPrice(trade.takeProfit, dec)}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-mono tabular-nums" dir="ltr">
                      {trade.status === 'blocked' ? (
                        <span className="text-amber-400">—</span>
                      ) : (
                        <>
                          <div
                            className={`font-semibold ${
                              unrealized >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {formatMoney(unrealized)}
                          </div>
                          <div
                            className={`mt-0.5 ${
                              pnlPct >= 0 ? 'text-emerald-400/80' : 'text-rose-400/80'
                            }`}
                          >
                            {pnlPct >= 0 ? '+' : ''}
                            {pnlPct.toFixed(2)}%
                          </div>
                        </>
                      )}
                    </td>

                    <td
                      className="py-3.5 px-4 text-left"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-2">
                        {trade.status === 'open' && (
                          <button
                            type="button"
                            onClick={() =>
                              onCloseTrade(trade, 'إغلاق يدوي فوري بسعر السوق')
                            }
                            disabled={closingTradeId === trade.id}
                            className="px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-rose-950/70 hover:text-rose-300 border border-slate-700 hover:border-rose-800 text-slate-200 rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            {closingTradeId === trade.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5" />
                            )}
                            <span>إغلاق</span>
                          </button>
                        )}
                        {linkedLog && (
                          <button
                            type="button"
                            onClick={() => onInspectLog(linkedLog)}
                            className="px-2.5 py-1.5 text-xs font-medium bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-sky-400 hover:text-sky-300 rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            title="عرض محضر قرار الفريق"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>المحضر</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
