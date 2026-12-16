import { expect, test } from '@playwright/test';

const APP = 'http://localhost:5198/diary-card/';

test('после первого открытия всё работает без интернета', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2026-12-16T20:00:00+01:00'));
  await page.goto(APP);
  // Ждём, пока приложение сохранится на устройстве
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  const manifest = await (await page.request.get(APP + 'manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ start_url: '/diary-card/', scope: '/diary-card/', display: 'standalone', lang: 'ru' });

  await context.setOffline(true);
  await page.reload();
  await page.getByPlaceholder('ФИО, инициалы или ник').fill('Пример');
  await page.getByRole('button', { name: 'Готово' }).click();
  await page.getByRole('button', { name: 'Заполнить день' }).click();
  await page.locator('.option').nth(2).click();
  await page.getByRole('button', { name: 'Сохранить день' }).click();
  await expect(page.getByRole('heading', { name: 'Сегодня, ср, 16 декабря' })).toBeVisible();

  await page.getByRole('navigation').getByRole('button', { name: 'Неделя' }).click();
  await page.getByRole('button', { name: 'Word' }).click();
  await expect(page.getByText('Готово: Дневниковая карточка 2026-12-11 - 2026-12-17.docx')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Сохранить на телефон' }).click()]);
  expect(download.suggestedFilename()).toMatch(/\.docx$/);

  await page.getByRole('button', { name: 'Другой формат или заново' }).click();
  await page.getByRole('button', { name: 'PDF' }).click();
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Сохранить на телефон' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);

  // Записи на месте после перезапуска без сети
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Сегодня' }).click();
  await expect(page.getByText('думал(а) о навыках, хотел(а) применить, но не использовал(а)')).toBeVisible();
});
