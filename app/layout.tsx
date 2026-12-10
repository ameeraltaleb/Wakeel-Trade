import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans_Arabic, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ibm-arabic',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#090D16',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: 'وكيل — منصة التداول بالذكاء الاصطناعي',
  description:
    'منصة عربية لتوظيف فريق ذكاء اصطناعي متعاون (محلل فني، محلل أخبار، ومنفذ صفقات) لإدارة وتنفيذ الصفقات تلقائياً عبر العملات الرقمية (Binance) والأسهم الأمريكية (Alpaca) ضمن قواعد صارمة لإدارة المخاطر.',
  applicationName: 'وكيل',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'وكيل',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  openGraph: {
    title: 'وكيل — منصة التداول بالذكاء الاصطناعي',
    description:
      'منصة عربية لتوظيف فريق ذكاء اصطناعي متعاون لإدارة وتنفيذ الصفقات تلقائياً عبر العملات الرقمية (Binance) والأسهم الأمريكية (Alpaca) ضمن قواعد صارمة لإدارة المخاطر.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'وكيل — منصة التداول بالذكاء الاصطناعي',
    description:
      'وظّف فريق ذكاء اصطناعي متعاون لدراسة الصفقات والتداول التلقائي عبر العملات الرقمية (Binance) والأسهم الأمريكية (Alpaca).',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${ibmPlexArabic.variable} ${jetbrainsMono.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#090D16] text-slate-100 antialiased selection:bg-sky-500/30 selection:text-sky-100"
      >
        {children}
      </body>
    </html>
  );
}
