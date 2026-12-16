import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Адрес на GitHub Pages: https://<аккаунт>.github.io/diary-card/
const BASE = '/diary-card/';

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Всё приложение, бланк Word и шрифты сохраняются на телефоне при первом открытии
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,docx,ttf,woff2}'],
        navigateFallback: `${BASE}index.html`,
        cleanupOutdatedCaches: true,
      },
      manifest: {
        id: BASE,
        name: 'Дневниковая карточка',
        short_name: 'Карточка',
        description: 'Ежедневная дневниковая карточка навыков с выгрузкой в Word и PDF',
        lang: 'ru',
        start_url: BASE,
        scope: BASE,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f3fbfa',
        theme_color: '#f3fbfa',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
