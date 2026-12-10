'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickChart,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import {
  CandlePoint,
  MarketSnapshot,
  Timeframe,
  TradeRecord,
} from '@/lib/types';

interface InteractiveMarketChartProps {
  snapshots: MarketSnapshot[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  timeframe: Timeframe;
  onChangeTimeframe: (tf: Timeframe) => void;
  openTrades: TradeRecord[];
  strictLiveOnly: boolean;
  evaluatingSymbol: string | null;
  refreshingMarket: boolean;
  readOnly?: boolean;
  onRefreshMarket: () => void;
  onRunCommittee?: (symbol: string) => void;
}

type ChartMode = 'candles' | 'area';
type MarketFilter = 'all' | 'crypto' | 'stocks';

const TIMEFRAMES: Array<{ id: Timeframe; label: string }> = [
  { id: '15m', label: '15د' },
  { id: '1h', label: '1س' },
  { id: '4h', label: '4س' },
  { id: '1d', label: '1ي' },
];

function formatPrice(val: number, decimals = 2): string {
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatCompactVolume(vol: number): string {
  if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(2)}M`;
  if (vol >= 1_000) return `${(vol / 1_000).toFixed(1)}K`;
  return String(Math.round(vol));
}

function computeEmaSeries(candles: CandlePoint[], period = 20): number[] {
  if (candles.length === 0) return [];
  const k = 2 / (period + 1);
  const out: number[] = [candles[0].close];
  for (let i = 1; i < candles.length; i++) {
    out.push(candles[i].close * k + out[i - 1] * (1 - k));
  }
  return out;
}

export default function InteractiveMarketChart({
  snapshots,
  selectedSymbol,
  onSelectSymbol,
  timeframe,
  onChangeTimeframe,
  openTrades,
  strictLiveOnly,
  evaluatingSymbol,
  refreshingMarket,
  readOnly = false,
  onRefreshMarket,
  onRunCommittee,
}: InteractiveMarketChartProps) {
  const [marketFilter, setMarketFilter] = useState<MarketFilter>('all');
  const [chartMode, setChartMode] = useState<ChartMode>('candles');
  const [showEma, setShowEma] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [showTradeLevels, setShowTradeLevels] = useState(true);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [chartWidth, setChartWidth] = useState<number>(740);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 240) {
        setChartWidth(Math.floor(w));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const filteredSnapshots = useMemo(() => {
    if (marketFilter === 'all') return snapshots;
    return snapshots.filter((s) => s.market === marketFilter);
  }, [snapshots, marketFilter]);

  const activeSnapshot = useMemo(() => {
    return (
      snapshots.find((s) => s.symbol === selectedSymbol) ||
      filteredSnapshots[0] ||
      snapshots[0] ||
      null
    );
  }, [snapshots, filteredSnapshots, selectedSymbol]);

  const openSymbolSet = useMemo(() => {
    const set = new Set<string>();
    openTrades.forEach((t) => set.add(t.symbol));
    return set;
  }, [openTrades]);

  const activeOpenTrade = useMemo(() => {
    if (!activeSnapshot) return null;
    return openTrades.find((t) => t.symbol === activeSnapshot.symbol) || null;
  }, [openTrades, activeSnapshot]);

  const chartGeometry = useMemo(() => {
    const candles = activeSnapshot?.candles ?? [];
    if (candles.length === 0) return null;

    const height = 310;
    const padTop = 14;
    const padRight = 72;
    const padLeft = 10;
    const padBottom = 26;
    const plotWidth = Math.max(200, chartWidth - padLeft - padRight);
    const totalPlotHeight = height - padTop - padBottom;
    const priceHeight = showVolume ? totalPlotHeight * 0.78 : totalPlotHeight;
    const volumeTop = padTop + priceHeight + 8;
    const volumeHeight = showVolume ? totalPlotHeight * 0.18 : 0;

    let minP = Math.min(...candles.map((c) => c.low));
    let maxP = Math.max(...candles.map((c) => c.high));

    if (showTradeLevels && activeOpenTrade) {
      minP = Math.min(
        minP,
        activeOpenTrade.stopLoss,
        activeOpenTrade.entryPrice,
        activeOpenTrade.takeProfit
      );
      maxP = Math.max(
        maxP,
        activeOpenTrade.stopLoss,
        activeOpenTrade.entryPrice,
        activeOpenTrade.takeProfit
      );
    }

    const range = Math.max(maxP - minP, maxP * 0.002, 0.0001);
    const paddedMin = minP - range * 0.08;
    const paddedMax = maxP + range * 0.08;
    const paddedSpan = paddedMax - paddedMin;

    const maxVol = Math.max(...candles.map((c) => c.volume), 1);
    const emaSeries = computeEmaSeries(candles, 20);

    const stepX = plotWidth / Math.max(candles.length, 1);
    const candleWidth = Math.max(3, Math.min(12, stepX * 0.64));

    const yForPrice = (price: number) =>
      padTop + ((paddedMax - price) / paddedSpan) * priceHeight;
    const xForIndex = (i: number) => padLeft + (i + 0.5) * stepX;

    const emaPoints = emaSeries
      .map((v, i) => `${xForIndex(i).toFixed(1)},${yForPrice(v).toFixed(1)}`)
      .join(' ');

    const areaLinePoints = candles
      .map((c, i) => `${xForIndex(i).toFixed(1)},${yForPrice(c.close).toFixed(1)}`)
      .join(' ');

    const areaPolygonPoints = `${xForIndex(0).toFixed(1)},${(
      padTop + priceHeight
    ).toFixed(1)} ${areaLinePoints} ${xForIndex(candles.length - 1).toFixed(
      1
    )},${(padTop + priceHeight).toFixed(1)}`;

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => {
      const price = paddedMax - frac * paddedSpan;
      return { price, y: yForPrice(price) };
    });

    const xTickStep = Math.max(1, Math.floor(candles.length / 6));
    const xTicks = candles
      .map((c, i) => ({ index: i, label: c.time, x: xForIndex(i) }))
      .filter((t) => t.index % xTickStep === 0 || t.index === candles.length - 1);

    return {
      candles,
      emaSeries,
      height,
      padTop,
      padLeft,
      padRight,
      plotWidth,
      priceHeight,
      volumeTop,
      volumeHeight,
      maxVol,
      stepX,
      candleWidth,
      yForPrice,
      xForIndex,
      emaPoints,
      areaLinePoints,
      areaPolygonPoints,
      yTicks,
      xTicks,
    };
  }, [activeSnapshot, chartWidth, showVolume, showTradeLevels, activeOpenTrade]);

  const inspectedIndex =
    chartGeometry && hoverIndex !== null
      ? Math.min(Math.max(hoverIndex, 0), chartGeometry.candles.length - 1)
      : chartGeometry
      ? chartGeometry.candles.length - 1
      : null;

  const inspectedCandle =
    chartGeometry && inspectedIndex !== null
      ? chartGeometry.candles[inspectedIndex]
      : null;

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!chartGeometry) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const rel = x - chartGeometry.padLeft;
    if (rel < 0 || rel > chartGeometry.plotWidth) {
      setHoverIndex(null);
      return;
    }
    const idx = Math.floor(rel / chartGeometry.stepX);
    setHoverIndex(Math.min(Math.max(idx, 0), chartGeometry.candles.length - 1));
  };

  return (
    <div className="bg-[#111827] border border-slate-800 rounded-lg flex flex-col">
      {/* Top Asset Filter & Watchlist Switcher */}
      <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-slate-800 rounded-md shrink-0">
          {(
            [
              { id: 'all', label: 'الكل' },
              { id: 'crypto', label: 'عملات Binance' },
              { id: 'stocks', label: 'أسهم Alpaca' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setMarketFilter(f.id)}
              className={`px-2.5 py-1 text-xs rounded transition-colors cursor-pointer whitespace-nowrap ${
                marketFilter === f.id
                  ? 'bg-slate-800 text-white font-medium'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto flex-1 min-w-[200px]">
          {filteredSnapshots.map((item) => {
            const active = item.symbol === activeSnapshot?.symbol;
            const up = item.change24hPct >= 0;
            const hasOpen = openSymbolSet.has(item.symbol);
            return (
              <button
                key={item.symbol}
                type="button"
                onClick={() => onSelectSymbol(item.symbol)}
                className={`px-2.5 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 border ${
                  active
                    ? 'bg-slate-800 border-sky-600/60 text-white font-semibold'
                    : 'bg-[#090D16]/60 border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                }`}
              >
                <span className="font-mono" dir="ltr">
                  {item.symbol}
                </span>
                <span
                  className={`font-mono tabular-nums ${
                    up ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                  dir="ltr"
                >
                  {up ? '+' : ''}
                  {item.change24hPct.toFixed(1)}%
                </span>
                {hasOpen && (
                  <span className="text-[10px] text-sky-400 font-semibold">
                    · مفتوحة
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onRefreshMarket}
          disabled={refreshingMarket}
          className="text-xs text-slate-400 hover:text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          title="تحديث الأسعار الحية"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshingMarket ? 'animate-spin' : ''}`}
          />
          <span>تحديث حي</span>
        </button>
      </div>

      {activeSnapshot && chartGeometry ? (
        <div className="p-5 flex-1 flex flex-col justify-between gap-4">
          {/* Asset Header & Interactive Chart Toolbar */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-bold text-white">
                  {activeSnapshot.nameAr}
                </h2>
                <span className="text-sm font-mono text-slate-400" dir="ltr">
                  {activeSnapshot.symbol}
                </span>
                <span className="text-xs text-slate-500">
                  · {activeSnapshot.exchange}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                <span
                  className={
                    activeSnapshot.feedStatus === 'live'
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                  }
                >
                  {activeSnapshot.feedStatus === 'live'
                    ? 'سعر حي موثّق — قابل للتنفيذ'
                    : strictLiveOnly
                    ? 'السوق مغلق / مرجعي — التنفيذ التلقائي محظور'
                    : 'سعر مرجعي للسوق'}
                </span>{' '}
                · الاتجاه:{' '}
                <span
                  className={
                    activeSnapshot.indicators.trend === 'صاعد'
                      ? 'text-emerald-400'
                      : activeSnapshot.indicators.trend === 'هابط'
                      ? 'text-rose-400'
                      : 'text-slate-300'
                  }
                >
                  {activeSnapshot.indicators.trend}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-left" dir="ltr">
                <div className="text-2xl font-mono tabular-nums font-semibold text-white">
                  ${formatPrice(activeSnapshot.price, activeSnapshot.decimals)}
                </div>
                <div
                  className={`text-xs font-mono tabular-nums ${
                    activeSnapshot.change24hPct >= 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}
                >
                  {activeSnapshot.change24hPct >= 0 ? '+' : ''}
                  {activeSnapshot.change24hPct.toFixed(2)}% (24h)
                </div>
              </div>

              {!readOnly && onRunCommittee && (
                <button
                  type="button"
                  onClick={() => onRunCommittee(activeSnapshot.symbol)}
                  disabled={Boolean(evaluatingSymbol)}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white rounded-md transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {evaluatingSymbol ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {evaluatingSymbol === activeSnapshot.symbol
                      ? 'جارٍ اجتماع الفريق...'
                      : 'دراسة وتنفيذ فوري'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Chart Mode + Timeframe + Overlay Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-y border-slate-800/80 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-0.5 bg-[#090D16] border border-slate-800 rounded-md">
                <button
                  type="button"
                  onClick={() => setChartMode('candles')}
                  className={`px-2.5 py-1 rounded inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    chartMode === 'candles'
                      ? 'bg-slate-800 text-white font-medium'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <CandlestickChart className="w-3.5 h-3.5" />
                  <span>شموع يابانية</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('area')}
                  className={`px-2.5 py-1 rounded inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    chartMode === 'area'
                      ? 'bg-slate-800 text-white font-medium'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>خطي مساحي</span>
                </button>
              </div>

              <div className="flex items-center gap-1 p-0.5 bg-[#090D16] border border-slate-800 rounded-md">
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf.id}
                    type="button"
                    onClick={() => onChangeTimeframe(tf.id)}
                    className={`px-2.5 py-1 rounded font-mono cursor-pointer whitespace-nowrap ${
                      timeframe === tf.id
                        ? 'bg-sky-600/20 text-sky-300 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowEma((v) => !v)}
                className={`px-2.5 py-1 rounded border text-xs cursor-pointer inline-flex items-center gap-1 whitespace-nowrap ${
                  showEma
                    ? 'bg-amber-950/30 border-amber-700/60 text-amber-300'
                    : 'bg-[#090D16] border-slate-800 text-slate-500'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>EMA 20</span>
              </button>
              <button
                type="button"
                onClick={() => setShowVolume((v) => !v)}
                className={`px-2.5 py-1 rounded border text-xs cursor-pointer whitespace-nowrap ${
                  showVolume
                    ? 'bg-slate-800 border-slate-700 text-slate-200'
                    : 'bg-[#090D16] border-slate-800 text-slate-500'
                }`}
              >
                الحجم
              </button>
              {activeOpenTrade && (
                <button
                  type="button"
                  onClick={() => setShowTradeLevels((v) => !v)}
                  className={`px-2.5 py-1 rounded border text-xs cursor-pointer whitespace-nowrap ${
                    showTradeLevels
                      ? 'bg-emerald-950/30 border-emerald-700/60 text-emerald-300'
                      : 'bg-[#090D16] border-slate-800 text-slate-500'
                  }`}
                >
                  مستويات الصفقة المفتوحة
                </button>
              )}
            </div>
          </div>

          {/* OHLCV Live Readout Bar */}
          {inspectedCandle && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono tabular-nums text-slate-400 px-1"
              dir="ltr"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-slate-300">{inspectedCandle.time}</span>
                <span>
                  O:{' '}
                  <strong className="text-slate-200">
                    {formatPrice(inspectedCandle.open, activeSnapshot.decimals)}
                  </strong>
                </span>
                <span>
                  H:{' '}
                  <strong className="text-emerald-400">
                    {formatPrice(inspectedCandle.high, activeSnapshot.decimals)}
                  </strong>
                </span>
                <span>
                  L:{' '}
                  <strong className="text-rose-400">
                    {formatPrice(inspectedCandle.low, activeSnapshot.decimals)}
                  </strong>
                </span>
                <span>
                  C:{' '}
                  <strong className="text-white">
                    {formatPrice(inspectedCandle.close, activeSnapshot.decimals)}
                  </strong>
                </span>
                <span>
                  Vol:{' '}
                  <strong className="text-slate-300">
                    {formatCompactVolume(inspectedCandle.volume)}
                  </strong>
                </span>
              </div>

              {activeOpenTrade && showTradeLevels && (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-sky-400">
                    Entry {formatPrice(activeOpenTrade.entryPrice, activeSnapshot.decimals)}
                  </span>
                  <span className="text-rose-400">
                    SL {formatPrice(activeOpenTrade.stopLoss, activeSnapshot.decimals)}
                  </span>
                  <span className="text-emerald-400">
                    TP {formatPrice(activeOpenTrade.takeProfit, activeSnapshot.decimals)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Responsive Interactive Candlestick & Area SVG Canvas */}
          <div ref={containerRef} className="w-full relative select-none" dir="ltr">
            <svg
              width="100%"
              height={chartGeometry.height}
              viewBox={`0 0 ${chartWidth} ${chartGeometry.height}`}
              onPointerMove={handlePointerMove}
              onPointerLeave={() => setHoverIndex(null)}
              className="overflow-visible touch-pan-y cursor-crosshair"
            >
              <defs>
                <linearGradient id="wakeelAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0EA5E9" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#0EA5E9" stopOpacity={0.0} />
                </linearGradient>
              </defs>

              {chartGeometry.yTicks.map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={chartGeometry.padLeft}
                    y1={tick.y}
                    x2={chartGeometry.padLeft + chartGeometry.plotWidth}
                    y2={tick.y}
                    stroke="#1E293B"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={chartGeometry.padLeft + chartGeometry.plotWidth + 8}
                    y={tick.y + 4}
                    fill="#94A3B8"
                    fontSize="11"
                    fontFamily="var(--font-jetbrains-mono), monospace"
                  >
                    {formatPrice(
                      tick.price,
                      activeSnapshot.decimals > 2 ? 4 : 2
                    )}
                  </text>
                </g>
              ))}

              {showTradeLevels && activeOpenTrade && (
                <>
                  {[
                    {
                      price: activeOpenTrade.entryPrice,
                      color: '#0EA5E9',
                      label: 'ENTRY',
                    },
                    {
                      price: activeOpenTrade.stopLoss,
                      color: '#F43F5E',
                      label: 'SL',
                    },
                    {
                      price: activeOpenTrade.takeProfit,
                      color: '#10B981',
                      label: 'TP',
                    },
                  ].map((lvl) => {
                    const y = chartGeometry.yForPrice(lvl.price);
                    return (
                      <g key={lvl.label}>
                        <line
                          x1={chartGeometry.padLeft}
                          y1={y}
                          x2={chartGeometry.padLeft + chartGeometry.plotWidth}
                          y2={y}
                          stroke={lvl.color}
                          strokeWidth="1.2"
                          strokeDasharray="5 4"
                          strokeOpacity={0.9}
                        />
                        <rect
                          x={chartGeometry.padLeft + chartGeometry.plotWidth + 4}
                          y={y - 8}
                          width="64"
                          height="16"
                          rx="3"
                          fill={lvl.color}
                          fillOpacity={0.18}
                        />
                        <text
                          x={chartGeometry.padLeft + chartGeometry.plotWidth + 8}
                          y={y + 3}
                          fill={lvl.color}
                          fontSize="10"
                          fontWeight="600"
                          fontFamily="var(--font-jetbrains-mono), monospace"
                        >
                          {lvl.label}
                        </text>
                      </g>
                    );
                  })}
                </>
              )}

              {showVolume &&
                chartGeometry.candles.map((c, i) => {
                  const bullish = c.close >= c.open;
                  const x = chartGeometry.xForIndex(i);
                  const barH = Math.max(
                    2,
                    (c.volume / chartGeometry.maxVol) * chartGeometry.volumeHeight
                  );
                  const barY =
                    chartGeometry.volumeTop +
                    chartGeometry.volumeHeight -
                    barH;
                  return (
                    <rect
                      key={`vol-${i}`}
                      x={x - chartGeometry.candleWidth / 2}
                      y={barY}
                      width={chartGeometry.candleWidth}
                      height={barH}
                      fill={bullish ? '#10B981' : '#F43F5E'}
                      fillOpacity={0.28}
                      rx="1"
                    />
                  );
                })}

              {chartMode === 'candles' ? (
                chartGeometry.candles.map((c, i) => {
                  const x = chartGeometry.xForIndex(i);
                  const yHigh = chartGeometry.yForPrice(c.high);
                  const yLow = chartGeometry.yForPrice(c.low);
                  const yOpen = chartGeometry.yForPrice(c.open);
                  const yClose = chartGeometry.yForPrice(c.close);
                  const bullish = c.close >= c.open;
                  const color = bullish ? '#10B981' : '#F43F5E';
                  const bodyTop = Math.min(yOpen, yClose);
                  const bodyHeight = Math.max(2, Math.abs(yClose - yOpen));
                  const isHovered = inspectedIndex === i && hoverIndex !== null;

                  return (
                    <g key={`c-${i}`}>
                      <line
                        x1={x}
                        y1={yHigh}
                        x2={x}
                        y2={yLow}
                        stroke={color}
                        strokeWidth={isHovered ? 2 : 1.3}
                      />
                      <rect
                        x={x - chartGeometry.candleWidth / 2}
                        y={bodyTop}
                        width={chartGeometry.candleWidth}
                        height={bodyHeight}
                        fill={color}
                        fillOpacity={isHovered ? 1 : 0.9}
                        rx="1"
                      />
                    </g>
                  );
                })
              ) : (
                <>
                  <polygon
                    points={chartGeometry.areaPolygonPoints}
                    fill="url(#wakeelAreaGrad)"
                  />
                  <polyline
                    fill="none"
                    stroke="#0EA5E9"
                    strokeWidth="2"
                    points={chartGeometry.areaLinePoints}
                  />
                </>
              )}

              {showEma && (
                <polyline
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                  strokeOpacity={0.9}
                  points={chartGeometry.emaPoints}
                />
              )}

              {hoverIndex !== null && inspectedIndex !== null && inspectedCandle && (
                <g pointerEvents="none">
                  <line
                    x1={chartGeometry.xForIndex(inspectedIndex)}
                    y1={chartGeometry.padTop}
                    x2={chartGeometry.xForIndex(inspectedIndex)}
                    y2={chartGeometry.padTop + chartGeometry.priceHeight}
                    stroke="#64748B"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={chartGeometry.padLeft}
                    y1={chartGeometry.yForPrice(inspectedCandle.close)}
                    x2={chartGeometry.padLeft + chartGeometry.plotWidth}
                    y2={chartGeometry.yForPrice(inspectedCandle.close)}
                    stroke="#64748B"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={chartGeometry.xForIndex(inspectedIndex)}
                    cy={chartGeometry.yForPrice(inspectedCandle.close)}
                    r="3.5"
                    fill="#0EA5E9"
                    stroke="#090D16"
                    strokeWidth="1.5"
                  />
                </g>
              )}

              {chartGeometry.xTicks.map((t) => (
                <text
                  key={`x-${t.index}`}
                  x={t.x}
                  y={chartGeometry.height - 6}
                  textAnchor="middle"
                  fill="#64748B"
                  fontSize="10"
                  fontFamily="var(--font-jetbrains-mono), monospace"
                >
                  {t.label}
                </text>
              ))}
            </svg>
          </div>

          {/* 6-Metric Technical Indicators Strip */}
          <div className="pt-4 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
            <div>
              <span className="text-slate-500 block">EMA 20</span>
              <span
                className="font-mono tabular-nums text-amber-400 font-medium mt-0.5 block"
                dir="ltr"
              >
                {formatPrice(activeSnapshot.indicators.ema20, activeSnapshot.decimals)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">EMA 50</span>
              <span
                className="font-mono tabular-nums text-slate-200 font-medium mt-0.5 block"
                dir="ltr"
              >
                {formatPrice(activeSnapshot.indicators.ema50, activeSnapshot.decimals)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">RSI (14)</span>
              <span
                className={`font-mono tabular-nums font-medium mt-0.5 block ${
                  activeSnapshot.indicators.rsi14 >= 70
                    ? 'text-rose-400'
                    : activeSnapshot.indicators.rsi14 <= 30
                    ? 'text-emerald-400'
                    : 'text-slate-200'
                }`}
                dir="ltr"
              >
                {activeSnapshot.indicators.rsi14}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">MACD</span>
              <span
                className={`font-mono tabular-nums font-medium mt-0.5 block ${
                  activeSnapshot.indicators.macd >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
                dir="ltr"
              >
                {activeSnapshot.indicators.macd}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">الدعم</span>
              <span
                className="font-mono tabular-nums text-emerald-400 font-medium mt-0.5 block"
                dir="ltr"
              >
                {formatPrice(activeSnapshot.indicators.support, activeSnapshot.decimals)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">المقاومة</span>
              <span
                className="font-mono tabular-nums text-rose-400 font-medium mt-0.5 block"
                dir="ltr"
              >
                {formatPrice(
                  activeSnapshot.indicators.resistance,
                  activeSnapshot.decimals
                )}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-10 text-center text-sm text-slate-500">
          جارٍ تحميل بيانات السوق...
        </div>
      )}
    </div>
  );
}
