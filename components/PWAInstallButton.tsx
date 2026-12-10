'use client';

import React, { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'inline';
  className?: string;
}

export default function PWAInstallButton({
  variant = 'sidebar',
  className = '',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        await install();
      } finally {
        setInstalling(false);
      }
      return;
    }

    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  if (!isInstallable && !isIOS) {
    return null;
  }

  const baseClasses =
    variant === 'sidebar'
      ? 'w-full min-h-[44px] px-3.5 py-2.5 rounded-md text-xs font-semibold bg-[#111827] hover:bg-[#162033] border border-sky-800/70 text-sky-300 flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60'
      : 'min-h-[44px] px-4 py-2.5 rounded-md text-xs font-semibold bg-[#111827] hover:bg-[#162033] border border-slate-700 text-slate-100 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60';

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        disabled={installing}
        className={`${baseClasses} ${className}`.trim()}
      >
        {isIOS && !isInstallable ? (
          <Smartphone className="w-4 h-4 text-sky-400 shrink-0" />
        ) : (
          <Download className="w-4 h-4 text-sky-400 shrink-0" />
        )}
        <span>تثبيت التطبيق على الموبايل</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setShowIOSGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#111827] border border-slate-800 p-6 text-right shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3
                  id="ios-install-title"
                  className="text-base font-bold text-white"
                >
                  تثبيت «وكيل» على آيفون وآيباد
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  لفتح المنصة من الشاشة الرئيسية بوضع تطبيق كامل بدون شريط المتصفح
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[44px] min-w-[44px] -mt-2 -ml-2 flex items-center justify-center text-slate-400 hover:text-white rounded-md cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ol className="space-y-4 text-sm text-slate-200">
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-md bg-slate-800/90 border border-slate-700 text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Share className="w-4 h-4" />
                </span>
                <p className="leading-relaxed">
                  اضغط على زر <strong className="text-white">المشاركة</strong> في
                  أسفل شريط متصفح Safari.
                </p>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-md bg-slate-800/90 border border-slate-700 text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                  <PlusSquare className="w-4 h-4" />
                </span>
                <p className="leading-relaxed">
                  مرّر للأسفل واختر{' '}
                  <strong className="text-white">إضافة إلى الشاشة الرئيسية</strong>{' '}
                  ثم اضغط <strong className="text-white">إضافة</strong>.
                </p>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-md bg-sky-600 hover:bg-sky-500 text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              فهمت، إغلاق
            </button>
          </div>
        </div>
      )}
    </>
  );
}
