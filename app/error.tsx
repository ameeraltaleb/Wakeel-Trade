'use client';

import React, { useEffect } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Application error:', error);
  }, [error]);

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#090D16] text-slate-100 flex items-center justify-center p-6"
    >
      <div className="max-w-md w-full bg-[#111827] border border-slate-800 rounded-lg p-6 text-center space-y-4">
        <div className="w-11 h-11 rounded-md bg-amber-950/60 border border-amber-800/70 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-5 h-5 text-amber-400" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold text-white">
            حدث خطأ عابر أثناء تحميل الشاشة
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            لم تتأثر بيانات محفظتك أو صفقاتك المحفوظة. اضغط على زر إعادة المحاولة
            أدناه لاستئناف الجلسة فوراً.
          </p>
        </div>
        <button
          type="button"
          onClick={() => reset()}
          className="px-4 py-2 text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded-md transition-colors inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>إعادة المحاولة الآن</span>
        </button>
      </div>
    </div>
  );
}
