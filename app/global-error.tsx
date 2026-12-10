'use client';

import React from 'react';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ar" dir="rtl" className="dark">
      <body className="min-h-screen bg-[#090D16] text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#111827] border border-slate-800 rounded-lg p-6 text-center space-y-4">
          <h2 className="text-base font-semibold text-white">
            تنبيه في واجهة المنصة
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            يرجى تحديث الصفحة لاستئناف الاتصال بلوحة التداول.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="px-4 py-2 text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded-md transition-colors cursor-pointer"
          >
            إعادة تحميل اللوحة
          </button>
        </div>
      </body>
    </html>
  );
}
