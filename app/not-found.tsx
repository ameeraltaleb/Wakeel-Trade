import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-[#111827] border border-slate-800 rounded-lg p-6 text-center space-y-4">
        <p className="text-3xl font-mono font-bold text-sky-400" dir="ltr">
          404
        </p>
        <h1 className="text-lg font-semibold text-white">الصفحة غير موجودة</h1>
        <p className="text-xs text-slate-400">
          الرابط المطلوب غير متاح داخل منصة وكيل للتداول التلقائي.
        </p>
        <Link
          href="/"
          className="inline-block px-4 py-2 text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded-md transition-colors"
        >
          العودة إلى لوحة القيادة
        </Link>
      </div>
    </div>
  );
}
