'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Loader2,
  Play,
  Search,
  Server,
  Square,
} from 'lucide-react';
import {
  ExchangeConnectorStatus,
  MARKET_LABELS_AR,
  MarketSnapshot,
} from '@/lib/types';

interface MarketsViewProps {
  snapshots: MarketSnapshot[];
  connectors: ExchangeConnectorStatus[];
  watchlist: string[];
  evaluatingSymbol: string | null;
  onToggleWatchlist: (symbol: string) => void;
  onRunCommittee: (symbol: string) => void;
  onSelectSymbolAndView: (symbol: string) => void;
}

export default function MarketsView({
  snapshots,
  connectors,
  watchlist,
  evaluatingSymbol,
  onToggleWatchlist,
  onRunCommittee,
  onSelectSymbolAndView,
}: MarketsViewProps) {
  const [filterMarket, setFilterMarket] = useState<'all' | 'crypto' | 'stocks'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredSnapshots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshots.filter((item) => {
      if (filterMarket !== 'all' && item.market !== filterMarket) return false;
      if (!q) return true;
      return (
        item.symbol.toLowerCase().includes(q) ||
        item.nameAr.toLowerCase().includes(q) ||
        item.exchange.toLowerCase().includes(q)
      );
    });
  }, [snapshots, filterMarket, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Multi-Market Watchlist & Live Scanner */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
        <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              أسواق Binance و Alpaca وقائمة المراقبة التلقائية
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              حدّد الأصول التي يمسحها الطيار الآلي تلقائياً عبر منصتي Binance
              للعملات الرقمية وAlpaca للأسهم الأمريكية ({watchlist.length} أصول
              مراقبة حالياً)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Segmented Filter Control */}
            <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-md">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'crypto', label: 'العملات الرقمية (Binance)' },
                  { id: 'stocks', label: 'الأسهم الأمريكية (Alpaca)' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMarket(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    filterMarket === tab.id
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بالرمز أو المنصة..."
                className="bg-[#090D16] border border-slate-800 rounded-md pr-9 pl-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-sky-500 w-52"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0D1322] text-xs text-slate-400">
                <th className="py-3 px-4 font-medium">الطيار الآلي</th>
                <th className="py-3 px-4 font-medium">الأصل</th>
                <th className="py-3 px-4 font-medium">السوق / المنصة</th>
                <th className="py-3 px-4 font-medium">السعر الحي</th>
                <th className="py-3 px-4 font-medium">التغير 24س</th>
                <th className="py-3 px-4 font-medium">RSI / الاتجاه</th>
                <th className="py-3 px-4 font-medium text-left">إجراء فوري</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {filteredSnapshots.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-slate-500 text-sm"
                  >
                    لا توجد أصول مطابقة للبحث الحالي.
                  </td>
                </tr>
              ) : (
                filteredSnapshots.map((item) => {
                  const watched = watchlist.includes(item.symbol);
                  const up = item.change24hPct >= 0;
                  return (
                    <tr
                      key={item.symbol}
                      className="hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onToggleWatchlist(item.symbol)}
                          className={`inline-flex items-center gap-1.5 text-xs cursor-pointer ${
                            watched
                              ? 'text-sky-400 font-medium'
                              : 'text-slate-500 hover:text-slate-300'
                          }`}
                        >
                          {watched ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                          <span>{watched ? 'مراقب' : 'إضافة'}</span>
                        </button>
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => onSelectSymbolAndView(item.symbol)}
                          className="text-right hover:text-sky-400 transition-colors cursor-pointer"
                        >
                          <div className="font-mono font-semibold text-white" dir="ltr">
                            {item.symbol}
                          </div>
                          <div className="text-slate-400 mt-0.5">
                            {item.nameAr}
                          </div>
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-slate-300">
                        <div>{item.exchange}</div>
                        <div className="text-slate-500 mt-0.5">
                          {MARKET_LABELS_AR[item.market]}
                        </div>
                      </td>
                      <td
                        className="py-3.5 px-4 font-mono tabular-nums font-medium text-white"
                        dir="ltr"
                      >
                        $
                        {item.price.toLocaleString('en-US', {
                          minimumFractionDigits: item.decimals,
                          maximumFractionDigits: item.decimals,
                        })}
                      </td>
                      <td
                        className={`py-3.5 px-4 font-mono tabular-nums font-medium ${
                          up ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                        dir="ltr"
                      >
                        {up ? '+' : ''}
                        {item.change24hPct.toFixed(2)}%
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-mono tabular-nums text-slate-200">
                          RSI {item.indicators.rsi14}
                        </span>
                        <span className="text-slate-600 mx-1.5">·</span>
                        <span
                          className={
                            item.indicators.trend === 'صاعد'
                              ? 'text-emerald-400'
                              : item.indicators.trend === 'هابط'
                              ? 'text-rose-400'
                              : 'text-slate-400'
                          }
                        >
                          {item.indicators.trend}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-left">
                        <button
                          type="button"
                          onClick={() => onRunCommittee(item.symbol)}
                          disabled={Boolean(evaluatingSymbol)}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-sky-600 text-slate-100 rounded transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          {evaluatingSymbol === item.symbol ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Play className="w-3 h-3" />
                          )}
                          <span>تحليل وتنفيذ</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Supported Trading Platforms & Server-Side Execution Bridges */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
        <div className="p-5 border-b border-slate-800 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              جسرا منصتي التداول الخادميين (Binance و Alpaca)
            </h2>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed max-w-3xl">
              حمايةً لأموالك، لا تُخزّن مفاتيح التداول السرية في المتصفح مطلقاً.
              يعمل محرك التنفيذ التلقائي المدمج فوراً على الأسعار الحية، وعند
              إضافة مفاتيح الوسيط في متغيرات الخادم الآمنة (Secrets) ينتقل
              التوجيه تلقائياً إلى جسر المنصة الخارجي.
            </p>
          </div>
          <Server className="w-5 h-5 text-slate-500 shrink-0" />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0D1322] text-xs text-slate-400">
                <th className="py-3 px-4 font-medium">المنصة</th>
                <th className="py-3 px-4 font-medium">السوق</th>
                <th className="py-3 px-4 font-medium">الأصول المربوطة</th>
                <th className="py-3 px-4 font-medium">تغذية البيانات</th>
                <th className="py-3 px-4 font-medium">مسار التنفيذ الحالي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-xs">
              {connectors.map((c) => (
                <tr key={c.id} className="hover:bg-slate-800/20">
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-white">{c.name}</div>
                    <div className="text-slate-500 mt-0.5">{c.roleAr}</div>
                  </td>
                  <td className="py-3.5 px-4 text-slate-300">
                    {c.marketLabelAr}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-slate-300" dir="ltr">
                    {c.supportedPairs.join(' · ')}
                  </td>
                  <td className="py-3.5 px-4 text-emerald-400 font-medium">
                    {c.feedMode}
                  </td>
                  <td className="py-3.5 px-4">
                    {c.bridgeConfigured ? (
                      <span className="text-emerald-400 font-medium">
                        جسر الوسيط الخادمي جاهز ومفعل
                      </span>
                    ) : (
                      <span className="text-slate-300">
                        محرك التنفيذ التلقائي المدمج · متغير الخادم:{' '}
                        <span className="font-mono text-slate-500" dir="ltr">
                          {c.envHint}
                        </span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
