'use client';

import React, { useState } from 'react';
import {
  AlertOctagon,
  Check,
  Loader2,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { PortfolioData, RiskPolicyData } from '@/lib/types';

interface RiskFirewallViewProps {
  policy: RiskPolicyData;
  portfolio: PortfolioData;
  openTradesCount: number;
  onSavePolicy: (policy: Omit<RiskPolicyData, 'ownerId'>) => Promise<void>;
  onToggleEmergencyStop: (active: boolean) => Promise<void>;
  onLiquidateAllOpen: () => Promise<void>;
  liquidating: boolean;
}

export default function RiskFirewallView({
  policy,
  portfolio,
  openTradesCount,
  onSavePolicy,
  onToggleEmergencyStop,
  onLiquidateAllOpen,
  liquidating,
}: RiskFirewallViewProps) {
  const [draft, setDraft] = useState<Omit<RiskPolicyData, 'ownerId'>>({
    maxRiskPerTradePct: policy.maxRiskPerTradePct,
    maxDailyLossPct: policy.maxDailyLossPct,
    maxOpenPositions: policy.maxOpenPositions,
    minRiskRewardRatio: policy.minRiskRewardRatio,
    minTeamConfidence: policy.minTeamConfidence,
    allowCrypto: policy.allowCrypto,
    allowStocks: policy.allowStocks,
    allowForex: false,
    trailingStopEnabled: policy.trailingStopEnabled,
  });
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSavePolicy(draft);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2400);
    } finally {
      setSaving(false);
    }
  };

  const maxRiskDollarExample = Math.round(
    portfolio.startingCapital * (draft.maxRiskPerTradePct / 100)
  );
  const maxDailyLossDollar = Math.round(
    portfolio.startingCapital * (draft.maxDailyLossPct / 100)
  );

  return (
    <div className="space-y-6">
      {/* Emergency Kill Switch & Circuit Breaker Control Panel */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2.5">
              {portfolio.emergencyStopActive ? (
                <ShieldAlert className="w-5 h-5 text-rose-400" />
              ) : (
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
              )}
              <h2 className="text-base font-bold text-white">
                مفتاح إيقاف الطوارئ وقاطع الدائرة اليومي
              </h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              يعمل جدار المخاطر كطبقة رياضية حتمية مستقلة عن نماذج الذكاء
              الاصطناعي. أي صفقة تقترحها اللجنة وتخالف أحد هذه القيود تُحظر
              فوراً وتُوثّق في سجل التدقيق دون استثناء.
            </p>
            <div className="pt-1 text-xs text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                الربح/الخسارة اليومية المحققة:{' '}
                <strong
                  className={`font-mono tabular-nums ${
                    portfolio.dailyRealizedPnl >= 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}
                  dir="ltr"
                >
                  ${portfolio.dailyRealizedPnl.toFixed(2)}
                </strong>
              </span>
              <span>·</span>
              <span>
                سقف قاطع الدائرة اليومي:{' '}
                <strong className="font-mono tabular-nums text-slate-200" dir="ltr">
                  -${maxDailyLossDollar.toLocaleString('en-US')}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {portfolio.emergencyStopActive ? (
              <button
                type="button"
                onClick={() => onToggleEmergencyStop(false)}
                className="px-4 py-2.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-md transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>إلغاء حالة الطوارئ واستئناف الصلاحيات</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onToggleEmergencyStop(true)}
                className="px-4 py-2.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-md transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <AlertOctagon className="w-4 h-4" />
                <span>تفعيل إيقاف الطوارئ الفوري</span>
              </button>
            )}

            {openTradesCount > 0 && (
              <button
                type="button"
                onClick={onLiquidateAllOpen}
                disabled={liquidating}
                className="px-4 py-2.5 text-xs font-semibold bg-[#090D16] hover:bg-rose-950/60 border border-rose-800/80 text-rose-300 rounded-md transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {liquidating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <AlertOctagon className="w-4 h-4" />
                )}
                <span>تصفية جميع المراكز ({openTradesCount})</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Strict Quantitative Rules Form */}
      <form
        onSubmit={handleSave}
        className="bg-[#111827] border border-slate-800 rounded-lg divide-y divide-slate-800"
      >
        <div className="p-5 flex flex-wrap items-center justify-between gap-4 bg-[#0D1322]">
          <div>
            <h3 className="text-sm font-semibold text-white">
              أنماط التشدد والنشاط السريعة
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              اختر مستوى نشاط الفريق بضغطة زر واحدة ثم اضغط «حفظ قواعد جدار المخاطر»
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  maxRiskPerTradePct: 1.0,
                  maxDailyLossPct: 3.0,
                  maxOpenPositions: 3,
                  minRiskRewardRatio: 2.0,
                  minTeamConfidence: 72,
                }))
              }
              className="px-3 py-1.5 text-xs font-medium bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-slate-300 rounded-md cursor-pointer"
            >
              محافظ متشدد (إجماع 72%)
            </button>
            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  maxRiskPerTradePct: 1.5,
                  maxDailyLossPct: 4.5,
                  maxOpenPositions: 5,
                  minRiskRewardRatio: 1.5,
                  minTeamConfidence: 60,
                }))
              }
              className="px-3 py-1.5 text-xs font-semibold bg-sky-600/20 hover:bg-sky-600/30 border border-sky-600/60 text-sky-300 rounded-md cursor-pointer"
            >
              متوازن نشط (إجماع 60% · موصى به)
            </button>
            <button
              type="button"
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  maxRiskPerTradePct: 2.0,
                  maxDailyLossPct: 6.0,
                  maxOpenPositions: 6,
                  minRiskRewardRatio: 1.3,
                  minTeamConfidence: 55,
                }))
              }
              className="px-3 py-1.5 text-xs font-medium bg-[#090D16] hover:bg-emerald-950/60 border border-emerald-800/70 text-emerald-300 rounded-md cursor-pointer"
            >
              جريء سريع (إجماع 55%)
            </button>
          </div>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Max Risk Per Trade */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-white">
                الحد الأقصى للمخاطرة في الصفقة الواحدة
              </label>
              <span
                className="text-sm font-mono tabular-nums font-semibold text-sky-400"
                dir="ltr"
              >
                {draft.maxRiskPerTradePct.toFixed(2)}% (~$
                {maxRiskDollarExample.toLocaleString('en-US')})
              </span>
            </div>
            <input
              type="range"
              min={0.25}
              max={5}
              step={0.25}
              value={draft.maxRiskPerTradePct}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  maxRiskPerTradePct: Number(e.target.value),
                }))
              }
              className="w-full accent-sky-500 cursor-pointer"
            />
            <p className="text-xs text-slate-500">
              يُستخدم لحساب حجم المركز رياضياً بحيث لا تتجاوز خسارة وقف الخسارة
              هذه النسبة أبداً.
            </p>
          </div>

          {/* Max Daily Loss Circuit Breaker */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-white">
                حد الخسارة اليومي الأقصى (قاطع الدائرة)
              </label>
              <span
                className="text-sm font-mono tabular-nums font-semibold text-rose-400"
                dir="ltr"
              >
                {draft.maxDailyLossPct.toFixed(1)}% ($
                {maxDailyLossDollar.toLocaleString('en-US')})
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={15}
              step={0.5}
              value={draft.maxDailyLossPct}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  maxDailyLossPct: Number(e.target.value),
                }))
              }
              className="w-full accent-rose-500 cursor-pointer"
            />
            <p className="text-xs text-slate-500">
              عند بلوغ هذا السقف من الخسائر المحققة خلال اليوم يتم حظر فتح صفقات
              جديدة تلقائياً.
            </p>
          </div>

          {/* Max Open Positions */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-white">
                الحد الأقصى للصفقات المفتوحة المتزامنة
              </label>
              <span className="text-sm font-mono tabular-nums font-semibold text-white">
                {draft.maxOpenPositions} صفقات
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              step={1}
              value={draft.maxOpenPositions}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  maxOpenPositions: Number(e.target.value),
                }))
              }
              className="w-full accent-sky-500 cursor-pointer"
            />
            <p className="text-xs text-slate-500">
              يمنع تشتت السيولة وتداخل المخاطر عبر المراكز المفتوحة في وقت واحد.
            </p>
          </div>

          {/* Min Risk Reward Ratio */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-white">
                الحد الأدنى لنسبة العائد للمخاطرة (R:R)
              </label>
              <span
                className="text-sm font-mono tabular-nums font-semibold text-emerald-400"
                dir="ltr"
              >
                {draft.minRiskRewardRatio.toFixed(1)} : 1
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={5}
              step={0.2}
              value={draft.minRiskRewardRatio}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  minRiskRewardRatio: Number(e.target.value),
                }))
              }
              className="w-full accent-emerald-500 cursor-pointer"
            />
            <p className="text-xs text-slate-500">
              تُرفض أي صفقة يكون هدف الربح فيها أقل من هذا المضاعف لمسافة وقف
              الخسارة.
            </p>
          </div>

          {/* Min Team Consensus */}
          <div className="space-y-2.5 md:col-span-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-white">
                الحد الأدنى لدرجة إجماع الفريق الذكي للتنفيذ التلقائي
              </label>
              <span className="text-sm font-mono tabular-nums font-semibold text-sky-400">
                {draft.minTeamConfidence}%
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={95}
              step={1}
              value={draft.minTeamConfidence}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  minTeamConfidence: Number(e.target.value),
                }))
              }
              className="w-full accent-sky-500 cursor-pointer"
            />
            <p className="text-xs text-slate-500">
              إذا انقسم رأي طارق (التحليل الفني) ونورة (الأخبار) وهبط الإجماع عن
              هذا الرقم يتم إلغاء التنفيذ تلقائياً.
            </p>
          </div>
        </div>

        {/* Market Permissions & Trailing Stop */}
        <div className="p-6">
          <h3 className="text-sm font-semibold text-white mb-4">
            صلاحيات الأسواق وإدارة الوقف
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {(
              [
                {
                  key: 'allowCrypto',
                  label: 'السماح بالعملات الرقمية',
                  sub: 'Binance (BTC · ETH · SOL · XRP)',
                },
                {
                  key: 'allowStocks',
                  label: 'السماح بالأسهم الأمريكية',
                  sub: 'Alpaca Markets (NVDA · AAPL · MSFT · TSLA)',
                },
                {
                  key: 'trailingStopEnabled',
                  label: 'تفعيل الوقف المتحرك',
                  sub: 'تأمين الأرباح عند تحرك السعر',
                },
              ] as const
            ).map((opt) => {
              const checked = draft[opt.key];
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, [opt.key]: !prev[opt.key] }))
                  }
                  className={`p-4 rounded-md border text-right transition-colors cursor-pointer ${
                    checked
                      ? 'bg-[#152033] border-sky-700/70'
                      : 'bg-[#090D16] border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">
                      {opt.label}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        checked ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {checked ? 'مفعل' : 'معطل'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1.5">{opt.sub}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Submit Footer */}
        <div className="px-6 py-4 flex items-center justify-between gap-4 bg-[#0D1322]">
          <span className="text-xs text-slate-400">
            {savedNotice
              ? 'تم حفظ قواعد جدار المخاطر وتطبيقها فوراً على جميع الدورات القادمة.'
              : 'تُطبّق هذه القيود بشكل حتمي على الخادم قبل أي تنفيذ تلقائي.'}
          </span>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white rounded-md transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : savedNotice ? (
              <Check className="w-4 h-4 text-emerald-300" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>حفظ سياسة المخاطر</span>
          </button>
        </div>
      </form>
    </div>
  );
}
