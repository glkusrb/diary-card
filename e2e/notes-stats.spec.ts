import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { expect, test, type Page } from '@playwright/test';

// Сегодня — среда 16.12.2026
const NOW = new Date('2026-12-16T20:00:00+01:00');
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
/** «Закрыли приложение» и открыли с иконки: экран — главный */
async function reopen(page: Page) {
  await page.evaluate(() => history.replaceState(null, ''));
  await page.reload();
}
const todayH = (page: Page) => page.getByRole('heading', { name: 'Сегодня, ср, 16 декабря' });

async function setup(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.goto('./');
  await page.getByPlaceholder('ФИО, инициалы или ник').fill('Пример');
  await page.getByRole('checkbox', { name: 'Наблюдение: замечать' }).check();
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(todayH(page)).toBeVisible();
}

test('заметка: пишется в итоге, не теряется при закрытии, видна на «Сегодня» и в неделе, по выбору — в Word', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Заполнить день' }).click();
  await page.locator('.option').nth(5).click();
  await page.getByRole('button', { name: 'Да', exact: true }).click();
  await page.getByLabel('Заметка к дню').fill('Помогло дыхание & прогулка');

  // Ушли, не сохранив: черновик вместе с заметкой на месте
  await reopen(page);
  await page.getByRole('button', { name: 'Продолжить заполнение' }).click();
  await expect(page.getByLabel('Заметка к дню')).toHaveValue('Помогло дыхание & прогулка');
  await page.getByRole('button', { name: 'Сохранить день' }).click();
  await expect(todayH(page)).toBeVisible();
  await expect(page.getByText('«Помогло дыхание & прогулка»')).toBeVisible();

  await tab(page, 'Неделя');
  await expect(page.getByRole('heading', { name: 'Заметки недели' })).toBeVisible();
  await expect(page.locator('.note-row')).toContainText('Помогло дыхание & прогулка');

  // По умолчанию заметки не добавляются — бланк как был
  const notesBox = page.getByRole('checkbox', { name: /Добавить заметки отдельной страницей/ });
  await expect(notesBox).not.toBeChecked();
  await notesBox.check();
  await page.getByRole('button', { name: 'Word' }).click();
  await expect(page.getByText(/с заметками/)).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Сохранить на телефон' }).click(),
  ]);
  const xml = await (await JSZip.loadAsync(readFileSync(await download.path()))).file('word/document.xml')!.async('string');
  expect(xml).toContain('Заметки');
  expect(xml).toContain('Помогло дыхание &amp; прогулка');
});

test('незаконченные дни: список «Начато, но не сохранено», правка сохранённого дня тоже видна', async ({ page }) => {
  await setup(page);
  // Вчера: начали и бросили
  await page.getByRole('button', { name: 'Заполнить' }).last().click(); // вт, 15 декабря
  await page.locator('.option').nth(2).click();
  await reopen(page);
  const started = page.locator('.card', { has: page.getByRole('heading', { name: 'Начато, но не сохранено' }) });
  await expect(started).toContainText('Заполнение: вт, 15 декабря');
  await expect(page.getByText('Не заполнено: вт, 15 декабря')).toHaveCount(0);

  // Сегодня: сохранили, потом начали править и ушли
  await page.getByRole('button', { name: 'Заполнить день' }).click();
  await page.locator('.option').nth(1).click();
  await page.getByRole('button', { name: 'Сохранить день' }).click();
  await page.getByRole('button', { name: 'Изменить' }).click();
  await page.getByLabel('Заметка к дню').fill('допишу позже');
  await reopen(page);
  await expect(page.getByText('Есть несохранённая правка')).toBeVisible();
  await page.getByRole('button', { name: 'Продолжить правку' }).click();
  await expect(page.getByLabel('Заметка к дню')).toHaveValue('допишу позже');
});

test('статистика: дни, оценки, разделы и навыки; переключение периода', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => new Promise<void>(res => {
    const r = indexedDB.open('diary-card');
    r.onsuccess = () => {
      const tx = r.result.transaction(['days'], 'readwrite');
      const put = (date: string, score: number, skills: string[]) =>
        tx.objectStore('days').put({ date, score, skills, createdAt: '', updatedAt: '' });
      put('2026-12-14', 5, ['observe', 'stop']);
      put('2026-12-15', 6, ['observe']);
      put('2026-12-16', 2, []);
      put('2026-10-02', 7, ['wise_mind']); // давно — только во «Всё время»
      tx.oncomplete = () => { r.result.close(); res(); };
    };
  }));
  await tab(page, 'Статистика');
  await expect(page.getByRole('heading', { name: 'Статистика' })).toBeVisible();
  await expect(page.locator('.stat-pair')).toContainText('3дня заполнено из 27');
  await expect(page.locator('.stat-pair')).toContainText('4,3средняя оценка');
  await expect(page.getByLabel('Оценка 5: 1 дн.')).toBeVisible();
  await expect(page.getByLabel('Навыки осознанности: 2')).toBeVisible();
  await expect(page.locator('.list-item').first()).toContainText('Наблюдение');
  await expect(page.locator('.list-item').first()).toContainText('2 дня');

  await page.getByRole('button', { name: 'Всё время' }).click();
  await expect(page.locator('.stat-pair')).toContainText('4дня заполнено');
  await expect(page.getByText('Мудрый разум')).toBeVisible();
  // выбор периода запоминается
  await page.reload();
  await expect(page.getByRole('button', { name: 'Всё время' })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
