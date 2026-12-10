'use client';

import React, { useSyncExternalStore } from 'react';
import { WifiOff } from 'lucide-react';

function subscribeOnlineStatus(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getOnlineSnapshot(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

export default function OfflineIndicator() {
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    () => true
  );

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:max-w-md z-50 flex items-center gap-3 rounded-lg bg-[#111827] border border-amber-700/80 px-4 py-3 text-xs text-amber-200 shadow-2xl"
    >
      <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
      <span>
        الاتصال بالإنترنت متوقف مؤقتاً — يتم عرض آخر بيانات متاحة حتى عودة الشبكة.
      </span>
    </div>
  );
}
