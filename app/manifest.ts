import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'وكيل — التداول بالذكاء الاصطناعي',
    short_name: 'وكيل',
    description:
      'منصة تداول ذكية لإدارة الصفقات تلقائياً عبر Binance وAlpaca بفريق ذكاء اصطناعي متعاون وجدار مخاطر صارم.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    dir: 'rtl',
    lang: 'ar',
    background_color: '#090D16',
    theme_color: '#090D16',
    categories: ['finance', 'business', 'productivity'],
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
