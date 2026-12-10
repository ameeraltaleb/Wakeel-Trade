'use client';

import React, { useMemo, useState } from 'react';
import { FileText, Search } from 'lucide-react';
import { computeTradeReturnPct } from '@/lib/showcase-sanitizer';
import {
  MarketSnapshot,
  PublicDecisionSummary,
  PublicTradeSummary,
} from '@/lib/types';

interface PublicTradesLedgerProps {
  trades: PublicTradeSummary[];
  snapshots: MarketSnapshot[];
  decisions: PublicDecisionSummary[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  onInspectDecision: (decision: PublicDecisionSummary) => void;
}

type StatusTab = 'open' | 'closed' | 'blocked' | 'all';
type PlatformFilter = 'all' | 'Binance' | 'Alpaca';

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

export default function PublicTradesLedger({
  trades,
  snapshots,
  decisions,
  selectedSymbol,
  onSelectSymbol,
  onInspectDecision,
}: PublicTradesLedgerProps) {
  const [statusTab, setStatusTab] = useState<StatusTab>('all');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');
  const [queryText, setQueryText] = useState('');

  const snapshotMap = useMemo(() => {
    const map = new Map<string, MarketSnapshot>();
    snapshots.forEach((s) => map.set(s.symbol, s));
    return map;
  }, [snapshots]);

  const decisionById = useMemo(() => {
    const map = new Map<string, PublicDecisionSummary>();
    decisions.forEach((d) => map.set(d.id, d));
    return map;
  }, [decisions]);

  const counts = useMemo(() => {
    let open = 0;
    let closed = 0;
    let blocked = 0;
    for (const t of trades) {
      if (t.status === 'open') open++;
      else if (t.status === 'closed') closed++;
      else if (t.status === 'blocked') blocked++;
    }
    return { open, closed, blocked, all: trades.length };
  }, [trades]);

  const filteredTrades = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return trades.filter((t) => {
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
  }, [trades, statusTab, platformFilter, queryText]);

  return (
    <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              سجل الصفقات العام (نسب مئوية وأسعار)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              سجل عرض للزوار فقط — اضغط على أي صفقة لعرض مستوياتها على الشارت أعلاه
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-md">
            {(
              [
                { id: 'all', label: `الكل (${counts.all})` },
                { id: 'open', label: `المفتوحة (${counts.open})` },
                { id: 'closed', label: `المغلقة (${counts.closed})` },
                { id: 'blocked', label: `المحظورة (${counts.blocked})` },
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
              placeholder="بحث بالرمز..."
              className="bg-[#090D16] border border-slate-800 rounded-md pr-8 pl-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-600 w-40"
            />
          </div>
        </div>
      </div>

      {filteredTrades.length === 0 ? (
        <div className="p-10 text-center space-y-2">
          <p className="text-sm text-slate-300">
            لا توجد صفقات مطابقة للفلتر المحدد حالياً.
          </p>
          <p className="text-xs text-slate-500">
            بمجرد اعتماد اللجنة لصفقات أو إغلاق صفقات من لوحة الإدارة، تظهر هنا تلقائياً بنسب العائد فقط.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0D1322]">
                <th className="py-3 px-4">الأصل والمنصة</th>
                <th className="py-3 px-4">الاتجاه</th>
                <th className="py-3 px-4">سعر الدخول</th>
                <th className="py-3 px-4">السعر الحالي / الإغلاق</th>
                <th className="py-3 px-4">الوقف / الهدف</th>
                <th className="py-3 px-4">العائد (%)</th>
                <th className="py-3 px-4">الحالة والمحضر</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {filteredTrades.map((trade) => {
                const snap = snapshotMap.get(trade.symbol);
                const decimals = snap?.decimals ?? (trade.entryPrice < 10 ? 4 : 2);
                const livePx = snap?.price ?? trade.currentPrice;
                const displayPx =
                  trade.status === 'closed'
                    ? trade.exitPrice > 0
                      ? trade.exitPrice
                      : trade.currentPrice
                    : livePx;
                const pct =
                  trade.status === 'open'
                    ? computeTradeReturnPct(trade, livePx)
                    : trade.returnPct;
                const linkedDecision = decisionById.get(trade.decisionLogId);
                const isSelected = selectedSymbol === trade.symbol;

                return (
                  <tr
                    key={trade.id}
                    onClick={() => onSelectSymbol(trade.symbol)}
                    className={`transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#152038]/80' : 'hover:bg-[#131C2E]/60'
                    }`}
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-white" dir="ltr">
                          {trade.symbol}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-400">{trade.assetName}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {trade.exchange} · {formatDateTime(trade.createdAtMs)}
                      </div>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          trade.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {trade.side === 'BUY' ? 'شراء (LONG)' : 'بيع (SHORT)'}
                      </span>
                      <span className="text-[11px] text-slate-500 block font-mono tabular-nums">
                        إجماع {trade.confidence}%
                      </span>
                    </td>

                    <td className="py-3 px-4 font-mono tabular-nums text-slate-300 whitespace-nowrap" dir="ltr">
                      ${formatPrice(trade.entryPrice, decimals)}
                    </td>

                    <td className="py-3 px-4 font-mono tabular-nums text-white whitespace-nowrap" dir="ltr">
                      ${formatPrice(displayPx, decimals)}
                    </td>

                    <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap" dir="ltr">
                      <div className="text-rose-400">
                        SL ${formatPrice(trade.stopLoss, decimals)}
                      </div>
                      <div className="text-emerald-400">
                        TP ${formatPrice(trade.takeProfit, decimals)}
                      </div>
                    </td>

                    <td
                      className={`py-3 px-4 font-mono tabular-nums font-semibold whitespace-nowrap ${
                        trade.status === 'blocked'
                          ? 'text-amber-400'
                          : pct >= 0
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                      dir="ltr"
                    >
                      {trade.status === 'blocked'
                        ? 'محظورة'
                        : `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-medium ${
                            trade.status === 'open'
                              ? 'text-sky-400'
                              : trade.status === 'closed'
                              ? 'text-slate-300'
                              : 'text-amber-400'
                          }`}
                        >
                          {trade.status === 'open'
                            ? 'مفتوحة'
                            : trade.status === 'closed'
                            ? 'مغلقة'
                            : 'محظورة بالمخاطر'}
                        </span>
                        {linkedDecision && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspectDecision(linkedDecision);
                            }}
                            className="px-2 py-1 text-[11px] bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-slate-300 rounded inline-flex items-center gap-1 cursor-pointer"
                          >
                            <FileText className="w-3 h-3 text-sky-400" />
                            <span>المحضر</span>
                          </button>
                        )}
                      </div>
                      {trade.closeReason && (
                        <span className="text-[11px] text-slate-500 block mt-0.5 max-w-[180px] truncate">
                          {trade.closeReason}
                        </span>
                      )}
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
