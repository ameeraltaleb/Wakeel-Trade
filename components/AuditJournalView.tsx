'use client';

import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  FileText,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  DecisionLogRecord,
  MARKET_LABELS_AR,
  TradeRecord,
} from '@/lib/types';

interface AuditJournalViewProps {
  trades: TradeRecord[];
  decisionLogs: DecisionLogRecord[];
  selectedLog: DecisionLogRecord | null;
  onSelectLog: (log: DecisionLogRecord | null) => void;
}

function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString('ar-SA', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function actionStyle(action: string): { label: string; color: string } {
  switch (action) {
    case 'BUY':
      return { label: 'شراء', color: 'text-emerald-400' };
    case 'SELL':
      return { label: 'بيع', color: 'text-rose-400' };
    case 'BLOCKED':
      return { label: 'محظور بالمخاطر', color: 'text-amber-400' };
    default:
      return { label: 'انتظار', color: 'text-slate-400' };
  }
}

export default function AuditJournalView({
  trades,
  decisionLogs,
  selectedLog,
  onSelectLog,
}: AuditJournalViewProps) {
  const [subTab, setSubTab] = useState<'trades' | 'decisions'>(
    selectedLog ? 'decisions' : 'decisions'
  );
  const [statusFilter, setStatusFilter] = useState<'all' | 'closed' | 'blocked' | 'open'>('all');
  const [queryText, setQueryText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const logById = useMemo(() => {
    const m = new Map<string, DecisionLogRecord>();
    decisionLogs.forEach((l) => m.set(l.id, l));
    return m;
  }, [decisionLogs]);

  const filteredTrades = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return trades.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.symbol.toLowerCase().includes(q) ||
        t.assetName.toLowerCase().includes(q) ||
        t.exchange.toLowerCase().includes(q)
      );
    });
  }, [trades, statusFilter, queryText]);

  const filteredLogs = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return decisionLogs.filter((l) => {
      if (!q) return true;
      return (
        l.symbol.toLowerCase().includes(q) ||
        l.exchange.toLowerCase().includes(q) ||
        l.finalAction.toLowerCase().includes(q)
      );
    });
  }, [decisionLogs, queryText]);

  return (
    <div className="space-y-6">
      <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
        <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setSubTab('trades')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                subTab === 'trades'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              سجل الصفقات ({trades.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('decisions')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                subTab === 'decisions'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              محاضر اجتماعات الفريق ({decisionLogs.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {subTab === 'trades' && (
              <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-md">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'open', label: 'مفتوحة' },
                    { id: 'closed', label: 'مغلقة' },
                    { id: 'blocked', label: 'محظورة' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`px-2.5 py-1 text-xs rounded transition-colors cursor-pointer ${
                      statusFilter === f.id
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="بحث بالرمز أو المنصة..."
                className="bg-[#090D16] border border-slate-800 rounded-md pr-9 pl-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 w-48"
              />
            </div>
          </div>
        </div>

        {subTab === 'trades' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0D1322] text-xs text-slate-400">
                  <th className="py-3 px-4 font-medium">التوقيت</th>
                  <th className="py-3 px-4 font-medium">الأصل / المنصة</th>
                  <th className="py-3 px-4 font-medium">الاتجاه / الحالة</th>
                  <th className="py-3 px-4 font-medium">الدخول / الخروج</th>
                  <th className="py-3 px-4 font-medium">النتيجة الصافية</th>
                  <th className="py-3 px-4 font-medium">السبب</th>
                  <th className="py-3 px-4 font-medium text-left">المحضر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-xs">
                {filteredTrades.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-12 text-center text-slate-500 text-sm"
                    >
                      لا توجد صفقات مسجلة في هذا التصنيف بعد.
                    </td>
                  </tr>
                ) : (
                  filteredTrades.map((t) => {
                    const linkedLog = logById.get(t.decisionLogId);
                    return (
                      <tr
                        key={t.id}
                        className="hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">
                          {formatDateTime(t.createdAtMs)}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-mono font-semibold text-white" dir="ltr">
                            {t.symbol}
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            {t.exchange} · {MARKET_LABELS_AR[t.market]}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`font-semibold ${
                              t.side === 'BUY'
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {t.side === 'BUY' ? 'شراء' : 'بيع'}
                          </span>
                          <span className="text-slate-600 mx-1.5">·</span>
                          <span
                            className={
                              t.status === 'open'
                                ? 'text-sky-400'
                                : t.status === 'closed'
                                ? 'text-slate-300'
                                : 'text-amber-400'
                            }
                          >
                            {t.status === 'open'
                              ? 'مفتوحة'
                              : t.status === 'closed'
                              ? 'مغلقة'
                              : 'محظورة'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums" dir="ltr">
                          <div className="text-slate-200">{t.entryPrice}</div>
                          <div className="text-slate-500 mt-0.5">
                            {t.exitPrice > 0 ? t.exitPrice : '—'}
                          </div>
                        </td>
                        <td
                          className={`py-3.5 px-4 font-mono tabular-nums font-semibold ${
                            t.status === 'blocked'
                              ? 'text-slate-500'
                              : t.realizedPnl > 0
                              ? 'text-emerald-400'
                              : t.realizedPnl < 0
                              ? 'text-rose-400'
                              : 'text-slate-400'
                          }`}
                          dir="ltr"
                        >
                          {t.status === 'closed'
                            ? `${t.realizedPnl >= 0 ? '+' : '-'}$${Math.abs(
                                t.realizedPnl
                              ).toFixed(2)}`
                            : '—'}
                        </td>
                        <td className="py-3.5 px-4 text-slate-400 max-w-[240px] truncate">
                          {t.closeReason || 'صفقة نشطة'}
                        </td>
                        <td className="py-3.5 px-4 text-left">
                          {linkedLog ? (
                            <button
                              type="button"
                              onClick={() => onSelectLog(linkedLog)}
                              className="text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>تدقيق</span>
                            </button>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-[#0D1322] text-xs text-slate-400">
                  <th className="py-3 px-4 font-medium">التوقيت</th>
                  <th className="py-3 px-4 font-medium">الأصل / المنصة</th>
                  <th className="py-3 px-4 font-medium">القرار النهائي</th>
                  <th className="py-3 px-4 font-medium">الإجماع</th>
                  <th className="py-3 px-4 font-medium">الأصوات (فني / أخبار / منفذ)</th>
                  <th className="py-3 px-4 font-medium">جدار المخاطر</th>
                  <th className="py-3 px-4 font-medium text-left">التفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-xs">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-12 text-center text-slate-500 text-sm"
                    >
                      لم تُعقد اجتماعات للفريق الذكي بعد.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => {
                    const st = actionStyle(log.finalAction);
                    return (
                      <tr
                        key={log.id}
                        className="hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">
                          {formatDateTime(log.createdAtMs)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-mono font-semibold text-white" dir="ltr">
                            {log.symbol}
                          </span>
                          <span className="text-slate-500 mr-2">
                            {log.exchange}
                          </span>
                        </td>
                        <td className={`py-3.5 px-4 font-semibold ${st.color}`}>
                          {st.label}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-200">
                          {log.consensusScore}%
                        </td>
                        <td className="py-3.5 px-4 text-slate-300">
                          {actionStyle(log.technicalVerdict).label} /{' '}
                          {actionStyle(log.newsVerdict).label} /{' '}
                          {actionStyle(log.executorVerdict).label}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={
                              log.riskFirewallPassed
                                ? 'text-emerald-400'
                                : 'text-amber-400'
                            }
                          >
                            {log.riskFirewallPassed ? 'اجتاز الفحص' : 'لم يُنفذ'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-left">
                          <button
                            type="button"
                            onClick={() => onSelectLog(log)}
                            className="text-sky-400 hover:text-sky-300 cursor-pointer whitespace-nowrap"
                          >
                            فتح المحضر
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Audit Transcript Modal */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => onSelectLog(null)}
        >
          <div
            className="bg-[#111827] border border-slate-700 rounded-lg max-w-2xl w-full max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4 sticky top-0 bg-[#111827]">
              <div>
                <h3 className="text-base font-bold text-white">
                  محضر اجتماع الفريق الذكي —{' '}
                  <span className="font-mono" dir="ltr">
                    {selectedLog.symbol}
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {selectedLog.exchange} · {formatDateTime(selectedLog.createdAtMs)} ·
                  الإجماع {selectedLog.consensusScore}%
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectLog(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 divide-y divide-slate-800 text-sm">
              {/* Pricing Strip */}
              <div className="grid grid-cols-3 gap-4 text-xs pb-2">
                <div>
                  <span className="text-slate-500 block">سعر الدخول المقترح</span>
                  <span className="font-mono tabular-nums text-white font-semibold mt-1 block" dir="ltr">
                    ${selectedLog.proposedEntry}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">وقف الخسارة (SL)</span>
                  <span className="font-mono tabular-nums text-rose-400 font-semibold mt-1 block" dir="ltr">
                    ${selectedLog.proposedStopLoss}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">جني الأرباح (TP)</span>
                  <span className="font-mono tabular-nums text-emerald-400 font-semibold mt-1 block" dir="ltr">
                    ${selectedLog.proposedTakeProfit}
                  </span>
                </div>
              </div>

              <div className="pt-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    01. طارق المنصور — المحلل الفني
                  </span>
                  <span className={actionStyle(selectedLog.technicalVerdict).color}>
                    توصية: {actionStyle(selectedLog.technicalVerdict).label}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {selectedLog.technicalSummary}
                </p>
              </div>

              <div className="pt-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    02. نورة العتيبي — محللة الأخبار والمشاعر
                  </span>
                  <span className={actionStyle(selectedLog.newsVerdict).color}>
                    توصية: {actionStyle(selectedLog.newsVerdict).label}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {selectedLog.newsSummary}
                </p>
                {selectedLog.newsSources.length > 0 && (
                  <div className="pt-1 space-y-1">
                    <span className="text-[11px] text-slate-500 block">
                      المصادر الإخبارية الموثّقة:
                    </span>
                    <div className="flex flex-col gap-1">
                      {selectedLog.newsSources.map((src, i) => {
                        const parts = src.split(' | ');
                        const title = parts.length > 1 ? parts[0] : src;
                        const url = parts.length > 1 ? parts[1] : src;
                        return (
                          <a
                            key={i}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-sky-400 hover:text-sky-300 inline-flex items-center gap-1.5 truncate"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{title}</span>
                          </a>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    03. فيصل الحربي — منفذ الصفقات
                  </span>
                  <span className={actionStyle(selectedLog.executorVerdict).color}>
                    قرار: {actionStyle(selectedLog.executorVerdict).label}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {selectedLog.executorSummary}
                </p>
              </div>

              <div className="pt-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <ShieldCheck
                    className={`w-4 h-4 ${
                      selectedLog.riskFirewallPassed
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }`}
                  />
                  <span
                    className={
                      selectedLog.riskFirewallPassed
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }
                  >
                    نتيجة جدار المخاطر الحتمي:{' '}
                    {actionStyle(selectedLog.finalAction).label}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {selectedLog.riskFirewallReason}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
