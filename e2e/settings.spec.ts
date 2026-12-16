import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();

async function setup(page: Page, at = '2026-12-16T20:00:00+01:00') {
  await page.clock.setFixedTime(new Date(at));
  await page.goto('./');
  await page.getByPlaceholder('ФИО, инициалы или ник').fill('Пример');
  await page.getByRole('checkbox', { name: 'Наблюдение: замечать' }).check();
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByRole('heading', { name: /Сегодня/ })).toBeVisible();
}

test('настройки: имя, навыки, час смены дня', async ({ page }) => {
  await setup(page, '2026-12-17T05:30:00+01:00'); // чт, 05:30
  await expect(page.getByRole('heading', { name: 'Сегодня, чт, 17 декабря' })).toBeVisible();
  await tab(page, 'Настройки');
  await expect(page.getByText('Записи хранятся только на этом телефоне.')).toBeVisible();
  await expect(page.getByText('записи удалятся', { exact: false })).toBeVisible();

  await page.getByPlaceholder('ФИО, инициалы или ник').fill('А. К.');
  await page.getByRole('checkbox', { name: 'СТОП – остановись' }).check();
  await page.getByRole('combobox').selectOption('6');
  await page.getByRole('button', { name: 'Сохранить изменения' }).click();
  await expect(page.getByRole('button', { name: 'Сохранено' })).toBeDisabled();

  // В 05:30 при смене в 06:00 ещё среда
  await tab(page, 'Сегодня');
  await expect(page.getByRole('heading', { name: 'Сегодня, ср, 16 декабря' })).toBeVisible();
  // В опросе теперь 2 навыка
  await page.getByRole('button', { name: 'Заполнить день' }).click();
  await page.locator('.option').nth(5).click();
  await expect(page.getByText('Навык 1 из 2')).toBeVisible();
  await page.getByRole('button', { name: 'Назад' }).click();
  await page.getByRole('button', { name: 'Назад' }).click();

  // После перезапуска всё на месте
  await page.reload();
  await tab(page, 'Настройки');
  await expect(page.getByPlaceholder('ФИО, инициалы или ник')).toHaveValue('А. К.');
  await expect(page.getByRole('combobox')).toHaveValue('6');
});

test('снятие навыка из изученных не удаляет старые отметки', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Заполнить день' }).click();
  await page.locator('.option').nth(5).click();
  await page.getByRole('button', { name: 'Да', exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить день' }).click();
  await expect(page.getByRole('heading', { name: /Сегодня/ })).toBeVisible();
  await tab(page, 'Настройки');
  await page.getByRole('checkbox', { name: 'Наблюдение: замечать' }).uncheck();
  await page.getByRole('button', { name: 'Сохранить изменения' }).click();
  await tab(page, 'Неделя');
  await expect(page.locator('tr[data-row="observe"] td').nth(2).locator('.tick')).toHaveCount(1);
});

test('резервная копия: сохранить, восстановить с подтверждением; напоминание через 30 дней', async ({ page, browser }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Заполнить день' }).click();
  await page.locator('.option').nth(6).click();
  await page.getByRole('button', { name: 'Да', exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить день' }).click();
  await expect(page.getByRole('heading', { name: /Сегодня/ })).toBeVisible();
  await expect(page.getByText('Резервной копии не было')).toHaveCount(0);

  await tab(page, 'Настройки');
  await expect(page.getByText('Копию ещё не делали.')).toBeVisible();
  await page.getByRole('button', { name: 'Сделать копию' }).click();
  await expect(page.getByText('Готово: Резервная копия карточки 2026-12-16.json')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Сохранить', exact: true }).click()]);
  await expect(page.getByText('Последняя копия: 16 декабря 2026', { exact: false })).toBeVisible();
  const backupPath = await download.path();
  const backup = JSON.parse(readFileSync(backupPath, 'utf8'));
  expect(backup).toMatchObject({ app: 'diary-card', version: 1, settings: { name: 'Пример' } });
  expect(backup.days).toHaveLength(1);

  // «Другой телефон»: чистое хранилище, своя запись, затем восстановление
  const ctx = await browser.newContext({ timezoneId: 'Europe/Belgrade', viewport: { width: 360, height: 800 } });
  const other = await ctx.newPage();
  await setup(other, '2027-01-20T20:00:00+01:00');
  await other.getByRole('button', { name: 'Заполнить день' }).click();
  await other.locator('.option').nth(1).click();
  await other.getByRole('button', { name: 'Сохранить день' }).click();
  await expect(other.getByRole('heading', { name: /Сегодня/ })).toBeVisible();
  await tab(other, 'Настройки');

  // Чужой файл не принимается
  await other.getByTestId('restore-input').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await expect(other.getByText('не похож на резервную копию', { exact: false })).toBeVisible();

  await other.getByTestId('restore-input').setInputFiles(backupPath);
  const dialog = other.getByRole('dialog', { name: 'Заменить записи копией?' });
  await expect(dialog).toContainText('Сейчас на телефоне записей: 1');
  await expect(dialog).toContainText('(Пример) записей: 1');
  await dialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(dialog).toHaveCount(0);

  await other.getByTestId('restore-input').setInputFiles(backupPath);
  await other.getByRole('button', { name: 'Заменить' }).click();
  await expect(other.getByRole('heading', { name: /Сегодня/ })).toBeVisible();
  await tab(other, 'Недели');
  await expect(other.getByRole('button', { name: 'Неделя 11.12 – 17.12' })).toContainText('Заполнено дней: 1 из 7');
  await expect(other.getByRole('button', { name: 'Неделя 15.01 – 21.01' })).toContainText('Заполнено дней: 0 из 7');
  // На «новом телефоне» копию не делали, а первой записи больше 30 дней — напоминание
  await tab(other, 'Сегодня');
  await expect(other.getByText('Резервной копии не было больше 30 дней')).toBeVisible();
  await other.getByRole('button', { name: 'Сделать копию' }).click();
  await expect(other.getByRole('heading', { name: 'Настройки' })).toBeVisible();
  await ctx.close();
});
