'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  Check,
  Loader2,
  Play,
  Power,
  Save,
  UserCheck,
  UserMinus,
} from 'lucide-react';
import { AGENT_AVATARS } from '@/lib/agent-avatars';
import {
  AgentStyle,
  AIEmployeeData,
  MarketSnapshot,
  STYLE_LABELS_AR,
  Timeframe,
} from '@/lib/types';

interface AITeamViewProps {
  employees: AIEmployeeData[];
  snapshots: MarketSnapshot[];
  evaluatingSymbol: string | null;
  onSaveEmployee: (employee: AIEmployeeData) => Promise<void>;
  onRunCommittee: (symbol: string) => void;
}

const ROLE_DESCRIPTIONS = {
  technical:
    'يفحص الشموع اليابانية، تقاطعات EMA20/50، مؤشر القوة النسبية RSI، الزخم MACD، ويحدد مناطق الدعم والمقاومة بدقة كمية.',
  news:
    'يستخدم بحث الويب الحي لقراءة الأخبار الاقتصادية العاجلة، نتائج الشركات، قرارات البنوك المركزية، وقياس مشاعر السوق اللحظية.',
  executor:
    'يجمع تقارير الفريق ويحسب الإجماع، ثم يحدد نقاط الدخول ووقف الخسارة وجني الأرباح ويمرر الصفقة عبر جدار المخاطر للتنفيذ التلقائي.',
};

export default function AITeamView({
  employees,
  snapshots,
  evaluatingSymbol,
  onSaveEmployee,
  onRunCommittee,
}: AITeamViewProps) {
  const [drafts, setDrafts] = useState<Record<string, AIEmployeeData>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [testSymbol, setTestSymbol] = useState<string>(
    snapshots[0]?.symbol || 'BTC/USDT'
  );

  const getDraft = (emp: AIEmployeeData): AIEmployeeData =>
    drafts[emp.id] || emp;

  const updateDraft = (emp: AIEmployeeData, patch: Partial<AIEmployeeData>) => {
    setDrafts((prev) => ({
      ...prev,
      [emp.id]: { ...getDraft(emp), ...patch },
    }));
  };

  const handleSave = async (emp: AIEmployeeData) => {
    const payload = getDraft(emp);
    setSavingId(emp.id);
    try {
      await onSaveEmployee(payload);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[emp.id];
        return next;
      });
      setSavedId(emp.id);
      setTimeout(() => setSavedId(null), 2000);
    } finally {
      setSavingId(null);
    }
  };

  const totalActiveWeight = employees.reduce(
    (sum, emp) => sum + (getDraft(emp).hired && getDraft(emp).active ? getDraft(emp).voteWeight : 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Header Action Bar */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">
            مكتب توظيف وإدارة فريق الذكاء الاصطناعي
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            تحكم بصلاحيات وتوجيهات الموظفين الثلاثة المتعاونين · مجموع أوزان
            التصويت النشطة:{' '}
            <span className="font-mono tabular-nums text-sky-400 font-semibold">
              {totalActiveWeight}%
            </span>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={testSymbol}
            onChange={(e) => setTestSymbol(e.target.value)}
            className="bg-[#090D16] border border-slate-700 text-slate-200 text-xs rounded-md px-3 py-2 font-mono focus:outline-none focus:border-sky-500"
            dir="ltr"
          >
            {snapshots.map((s) => (
              <option key={s.symbol} value={s.symbol}>
                {s.symbol} ({s.exchange})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onRunCommittee(testSymbol)}
            disabled={Boolean(evaluatingSymbol)}
            className="px-4 py-2 text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white rounded-md transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {evaluatingSymbol ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>عقد اجتماع فوري للفريق</span>
          </button>
        </div>
      </section>

      {/* 3 Employee Cards */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {employees.map((emp) => {
          const current = getDraft(emp);
          const isDirty = Boolean(drafts[emp.id]);
          const isSaving = savingId === emp.id;
          const isSaved = savedId === emp.id;

          return (
            <div
              key={emp.id}
              className="bg-[#111827] border border-slate-800 rounded-lg p-6 flex flex-col justify-between gap-6"
            >
              <div className="space-y-5">
                {/* Identity Row */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="relative w-14 h-14 rounded-md overflow-hidden border border-slate-700 bg-slate-900 shrink-0">
                      <Image
                        src={AGENT_AVATARS[emp.role]}
                        alt={emp.name}
                        fill
                        sizes="56px"
                        className="object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white">
                        {emp.name}
                      </h3>
                      <p className="text-xs text-sky-400 mt-0.5">{emp.title}</p>
                      <p className="text-xs text-slate-500 mt-1">
                        {current.hired
                          ? current.active
                            ? 'موظف نشط في اللجنة'
                            : 'موظف في إيقاف مؤقت'
                          : 'غير موظف حالياً'}{' '}
                        ·{' '}
                        <span className="font-mono tabular-nums">
                          {emp.decisionsCount}
                        </span>{' '}
                        قرار
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">
                  {ROLE_DESCRIPTIONS[emp.role]}
                </p>

                {/* Hire & Active Controls */}
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft(emp, {
                        hired: !current.hired,
                        active: !current.hired ? true : false,
                      })
                    }
                    className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      current.hired
                        ? 'bg-emerald-950/40 border-emerald-800/70 text-emerald-300'
                        : 'bg-[#090D16] border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {current.hired ? (
                      <UserCheck className="w-3.5 h-3.5" />
                    ) : (
                      <UserMinus className="w-3.5 h-3.5" />
                    )}
                    <span>{current.hired ? 'موظف حالياً' : 'توظيف الآن'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!current.hired}
                    onClick={() =>
                      updateDraft(emp, { active: !current.active })
                    }
                    className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                      current.active && current.hired
                        ? 'bg-sky-950/40 border-sky-800/70 text-sky-300'
                        : 'bg-[#090D16] border-slate-700 text-slate-400'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{current.active ? 'نشط' : 'إيقاف مؤقت'}</span>
                  </button>
                </div>

                {/* Style & Timeframe */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-400 block">
                      أسلوب التداول
                    </label>
                    <select
                      value={current.style}
                      onChange={(e) =>
                        updateDraft(emp, {
                          style: e.target.value as AgentStyle,
                        })
                      }
                      className="w-full bg-[#090D16] border border-slate-700 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                    >
                      {(['conservative', 'balanced', 'aggressive'] as AgentStyle[]).map(
                        (st) => (
                          <option key={st} value={st}>
                            {STYLE_LABELS_AR[st]}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-400 block">
                      الإطار الزمني
                    </label>
                    <select
                      value={current.timeframe}
                      onChange={(e) =>
                        updateDraft(emp, {
                          timeframe: e.target.value as Timeframe,
                        })
                      }
                      className="w-full bg-[#090D16] border border-slate-700 rounded-md px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
                      dir="ltr"
                    >
                      {(['15m', '1h', '4h', '1d'] as Timeframe[]).map((tf) => (
                        <option key={tf} value={tf}>
                          {tf}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Vote Weight */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">وزن التصويت في اللجنة</span>
                    <span className="font-mono tabular-nums text-white font-semibold">
                      {current.voteWeight}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={60}
                    step={5}
                    value={current.voteWeight}
                    onChange={(e) =>
                      updateDraft(emp, { voteWeight: Number(e.target.value) })
                    }
                    className="w-full accent-sky-500 cursor-pointer"
                  />
                </div>

                {/* Custom Mandate */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label className="text-slate-400">
                      التوجيهات والتعليمات الخاصة
                    </label>
                    <span className="font-mono tabular-nums text-slate-500">
                      {current.customMandate.length}/500
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={current.customMandate}
                    onChange={(e) =>
                      updateDraft(emp, { customMandate: e.target.value })
                    }
                    className="w-full bg-[#090D16] border border-slate-700 rounded-md p-3 text-xs text-slate-200 leading-relaxed focus:outline-none focus:border-sky-500 resize-none"
                    placeholder="اكتب توجيهات محددة لهذا الموظف الذكي..."
                  />
                </div>
              </div>

              {/* Save Footer */}
              <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  {isSaved
                    ? 'تم حفظ التعديلات في السحابة'
                    : isDirty
                    ? 'توجد تعديلات غير محفوظة'
                    : 'الإعدادات متزامنة'}
                </span>
                <button
                  type="button"
                  onClick={() => handleSave(emp)}
                  disabled={!isDirty || isSaving}
                  className="px-4 py-2 text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {isSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isSaved ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>حفظ التوجيهات</span>
                </button>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
