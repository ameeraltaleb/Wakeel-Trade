'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ShieldCheck,
  TrendingUp,
  Newspaper,
  SlidersHorizontal,
  Loader2,
} from 'lucide-react';
import { AGENT_AVATARS } from '@/lib/agent-avatars';
import { MarketSnapshot } from '@/lib/types';
import PWAInstallButton from './PWAInstallButton';
import OfflineIndicator from './OfflineIndicator';

interface AuthLandingProps {
  snapshots: MarketSnapshot[];
  signingIn: boolean;
  authError: string | null;
  onSignIn: () => void;
}

const TEAM_PREVIEW = [
  {
    role: 'technical' as const,
    name: 'طارق المنصور',
    title: 'المحلل الفني والكمي',
    focus: 'قراءة بنية السعر، المتوسطات المتحركة EMA20/50، الزخم RSI وMACD، ومناطق السيولة.',
    icon: TrendingUp,
  },
  {
    role: 'news' as const,
    name: 'نورة العتيبي',
    title: 'محللة الأخبار والمشاعر الكلية',
    focus: 'مسح حي للأخبار الاقتصادية، نتائج الشركات، وتدفقات السوق عبر البحث الموثّق.',
    icon: Newspaper,
  },
  {
    role: 'executor' as const,
    name: 'فيصل الحربي',
    title: 'منفذ الصفقات ومدير المخاطر',
    focus: 'حساب حجم المركز الدقيق، فرض وقف الخسارة وجني الأرباح، والتنفيذ التلقائي المنضبط.',
    icon: ShieldCheck,
  },
];

export default function AuthLanding({
  snapshots,
  signingIn,
  authError,
  onSignIn,
}: AuthLandingProps) {
  const previewAssets = snapshots.slice(0, 6);

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="w-full border-b border-slate-800/80 bg-[#090D16]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            وكيل
          </span>

          <nav className="hidden md:flex items-center gap-8 text-sm text-slate-400">
            <Link
              href="/"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              الواجهة العامة
            </Link>
            <a
              href="#team"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              الفريق الذكي
            </a>
            <a
              href="#markets"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              الأسواق المغطاة
            </a>
            <a
              href="#firewall"
              className="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              جدار المخاطر
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="px-4 py-2 text-sm font-medium bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white rounded-md transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {signingIn ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowLeft className="w-4 h-4" />
              )}
              <span>دخول بحساب Google</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-6 pt-16 pb-14 lg:pt-24 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="lg:col-span-7 flex flex-col justify-center space-y-6"
            >
              <p className="text-xs font-medium text-sky-400">
                العملات الرقمية (Binance) · الأسهم الأمريكية (Alpaca)
              </p>

              <h1
                className="text-3xl sm:text-5xl font-bold text-white leading-[1.2] max-w-2xl"
                style={{ textWrap: 'balance' }}
              >
                وظّف فريق ذكاء اصطناعي يدير تداولك بالكامل بانضباط مؤسسي
              </h1>

              <p className="text-base text-slate-400 leading-relaxed max-w-xl">
                ثلاثة موظفين متخصصين يعملون معاً على مدار الساعة — محلل فني،
                محللة أخبار حية، ومنفذ صفقات — لدراسة الفرص وتنفيذ أوامر الشراء
                والبيع تلقائياً عبر منصتي Binance وAlpaca ضمن جدار مخاطر صارم لا
                يمكن تجاوزه.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="min-h-[44px] px-6 py-3 text-sm font-semibold bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white rounded-md transition-colors inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {signingIn ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowLeft className="w-4 h-4" />
                  )}
                  <span>دخول إلى مكتبك الخاص</span>
                </button>
                <PWAInstallButton variant="inline" />
                <Link
                  href="/"
                  className="min-h-[44px] px-4 py-3 text-sm font-medium bg-[#111827] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-md transition-colors inline-flex items-center whitespace-nowrap shrink-0"
                >
                  عرض الواجهة العامة
                </Link>
                <span className="text-xs text-slate-500 w-full">
                  مقفل حصراً لحسابك الشخصي · تشغيل 24/7 وتقارير تيليجرام · واقعية
                  صارمة بالعمولات والانزلاق
                </span>
              </div>

              {authError && (
                <div className="p-3 rounded-md bg-rose-950/50 border border-rose-800/70 text-xs text-rose-300">
                  {authError}
                </div>
              )}
            </motion.div>

            {/* Right Visual Anchor: Live Institutional Market Desk Snapshot */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.05 }}
              id="markets"
              className="lg:col-span-5 bg-[#111827] border border-slate-800 rounded-lg p-6 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      أسعار الأسواق المغطاة الآن
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      تغذية متعددة المنصات تخضع لمسح الفريق التلقائي
                    </p>
                  </div>
                  <span className="text-xs text-emerald-400 font-medium">
                    تحديث حي
                  </span>
                </div>

                <div className="divide-y divide-slate-800/80 mt-2">
                  {previewAssets.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      جارٍ جلب بيانات الأسواق الحية...
                    </div>
                  ) : (
                    previewAssets.map((item) => {
                      const up = item.change24hPct >= 0;
                      return (
                        <div
                          key={item.symbol}
                          className="py-3 flex items-center justify-between gap-4"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className="text-sm font-semibold font-mono text-white"
                                dir="ltr"
                              >
                                {item.symbol}
                              </span>
                              <span className="text-xs text-slate-400 truncate">
                                {item.nameAr}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {item.exchange} · RSI {item.indicators.rsi14}
                            </p>
                          </div>

                          <div className="text-left shrink-0" dir="ltr">
                            <div className="text-sm font-mono tabular-nums font-medium text-slate-100">
                              ${item.price.toLocaleString('en-US', {
                                minimumFractionDigits: item.decimals,
                                maximumFractionDigits: item.decimals,
                              })}
                            </div>
                            <div
                              className={`text-xs font-mono tabular-nums ${
                                up ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {up ? '+' : ''}
                              {item.change24hPct.toFixed(2)}%
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span>Binance (العملات الرقمية) · Alpaca Markets (الأسهم الأمريكية)</span>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Three Collaborating AI Employees Section */}
        <section
          id="team"
          className="border-t border-slate-800/80 bg-[#0C1220] py-16"
        >
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl font-bold text-white">
                ثلاثة أدوار متعاونة تصنع قرار كل صفقة
              </h2>
              <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                لا تعتمد «وكيل» على إشارة واحدة عشوائية؛ كل فرصة تمر باجتماع
                مشترك موثّق بين المحلل الفني ومحللة الأخبار الحية قبل أن يعتمدها
                منفذ الصفقات.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {TEAM_PREVIEW.map((member, index) => (
                <div
                  key={member.role}
                  className="bg-[#111827] border border-slate-800 rounded-lg p-6 flex flex-col gap-5"
                >
                  <div className="flex items-center gap-4">
                    <div className="relative w-14 h-14 rounded-md overflow-hidden border border-slate-700 bg-slate-900 shrink-0">
                      <Image
                        src={AGENT_AVATARS[member.role]}
                        alt={member.name}
                        fill
                        sizes="56px"
                        className="object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs text-sky-400">
                        0{index + 1}. {member.title}
                      </p>
                      <h3 className="text-base font-semibold text-white mt-0.5 truncate">
                        {member.name}
                      </h3>
                    </div>
                  </div>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    {member.focus}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Risk Firewall Proof Strip */}
        <section id="firewall" className="border-t border-slate-800/80 py-14">
          <div className="max-w-7xl mx-auto px-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
              <div>
                <div className="flex items-center gap-2 text-slate-200 font-semibold text-sm">
                  <ShieldCheck className="w-4 h-4 text-sky-400" />
                  <span>قاطع الدائرة اليومي</span>
                </div>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                  يوقف التداول التلقائي فوراً لبقية اليوم عند بلوغ سقف الخسارة
                  اليومي المحدد.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-slate-200 font-semibold text-sm">
                  <SlidersHorizontal className="w-4 h-4 text-sky-400" />
                  <span>حساب حجم المركز الرياضي</span>
                </div>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                  يُحسب حجم كل صفقة تلقائياً بناءً على مسافة وقف الخسارة ونسبة
                  المخاطرة المعتمدة.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-slate-200 font-semibold text-sm">
                  <TrendingUp className="w-4 h-4 text-sky-400" />
                  <span>إلزامية العائد للمخاطرة</span>
                </div>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                  يُرفض أي أمر تلقائياً إذا كانت نسبة العائد للمخاطرة أو إجماع
                  الفريق دون الحد الأدنى.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-slate-200 font-semibold text-sm">
                  <Newspaper className="w-4 h-4 text-sky-400" />
                  <span>سجل تدقيق كامل وموثّق</span>
                </div>
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                  كل صفقة مفتوحة أو مغلقة أو محظورة ترتبط بمحضر نقاش الفريق
                  ومصادر الأخبار الحية.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-6">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <span>منصة وكيل لإدارة التداول التلقائي بالذكاء الاصطناعي</span>
          <span>البيانات محفوظة بشكل خاص ومشفر لكل مستخدم</span>
        </div>
      </footer>
      <OfflineIndicator />
    </div>
  );
}
