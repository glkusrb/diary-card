import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Адрес на GitHub Pages: https://<аккаунт>.github.io/diary-card/
export default defineConfig({
  base: '/diary-card/',
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
