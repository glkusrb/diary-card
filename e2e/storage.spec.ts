import { test, expect } from '@playwright/test';

test('при запуске приложение просит не удалять записи (storage.persist)', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__persistAsked = false;
    const orig = navigator.storage.persist.bind(navigator.storage);
    navigator.storage.persist = () => { (window as any).__persistAsked = true; return orig(); };
  });
  await page.goto('./');
  await expect.poll(() => page.evaluate(() => (window as any).__persistAsked)).toBe(true);
});
