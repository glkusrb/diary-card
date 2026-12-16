import { defineConfig } from '@playwright/test';

// Тесты в браузере. Используется установленный Google Chrome (channel: 'chrome').
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  use: {
    baseURL: 'http://localhost:5199/diary-card/',
    channel: 'chrome',
    locale: 'ru-RU',
    timezoneId: 'Europe/Belgrade',
  },
  projects: [
    { name: '360x800', use: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true } },
    { name: '390x844', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: [
    { command: 'npx vite --port 5199 --strictPort', url: 'http://localhost:5199/diary-card/', reuseExistingServer: true },
    // Собранная версия — для проверки установки и работы без интернета
    { command: 'npx vite build && npx vite preview --port 5198 --strictPort', url: 'http://localhost:5198/diary-card/', reuseExistingServer: false, timeout: 120_000 },
  ],
});
