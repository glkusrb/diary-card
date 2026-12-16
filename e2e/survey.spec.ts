import { expect, test, type Page } from '@playwright/test';

// Сегодня в тестах — среда 16.12.2026, 20:00 по Белграду.
const NOW = new Date('2026-12-16T20:00:00+01:00');

async function start(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.goto('./');
}

async function setup(page: Page, skills: string[]) {
  await page.getByPlaceholder('ФИО, инициалы или ник').fill('Пример');
  for (const s of skills) await page.getByRole('checkbox', { name: s }).check();
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByRole('heading', { name: 'Сегодня, ср, 16 декабря' })).toBeVisible();
}

const noSideScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('первый запуск, опрос, итог, сохранение и правка', async ({ page }) => {
  await start(page);
  await setup(page, ['Наблюдение: замечать', 'СТОП – остановись', 'Радикальное принятие']);
  expect(await noSideScroll(page)).toBe(true);

  // Пропущенные дни недели 11–17.12 до сегодняшнего
  await expect(page.getByText('Не заполнено: пт, 11 декабря')).toBeVisible();
  await expect(page.getByText('Не заполнено: вт, 15 декабря')).toBeVisible();
  await expect(page.getByText('Не заполнено: чт, 17 декабря')).toHaveCount(0); // будущий день

  await page.getByRole('button', { name: 'Заполнить день' }).click();
  await expect(page.getByRole('heading', { name: 'Как сегодня было с навыками?' })).toBeVisible();
  await expect(page.locator('.option')).toHaveCount(8);
  await expect(page.getByText('5 – ', { exact: false })).toHaveCount(0); // цифра отдельно от текста
  expect(await noSideScroll(page)).toBe(true);
  await page.locator('.option', { hasText: 'смог(ла) применить навыки, они помогли' }).first().click();

  await expect(page.getByText('Навык 1 из 3')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Наблюдение' })).toBeVisible();
  await expect(page.getByText('замечать', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Да', exact: true }).click();
  await expect(page.getByText('Навык 2 из 3')).toBeVisible();
  await page.getByRole('button', { name: 'Остальные — нет' }).click();

  await expect(page.getByRole('heading', { name: 'Итог дня' })).toBeVisible();
  await expect(page.getByText('старался(ась), смог(ла) применить навыки, они помогли')).toBeVisible();
  await page.getByRole('button', { name: 'Сохранить день' }).click();

  await expect(page.getByRole('heading', { name: 'Сегодня, ср, 16 декабря' })).toBeVisible();
  await expect(page.getByText('Наблюдение: замечать')).toBeVisible();

  // Правка: 5 → 2 снимает навыки только после подтверждения
  await page.getByRole('button', { name: 'Изменить' }).click();
  await page.locator('.card', { hasText: 'Оценка' }).getByRole('button', { name: 'Изменить' }).click();
  await page.locator('.option').nth(2).click();
  await expect(page.getByRole('dialog', { name: 'Снять отмеченные навыки?' })).toBeVisible();
  await page.getByRole('button', { name: 'Оставить как было' }).click();
  await expect(page.locator('.option.selected .num')).toHaveText('5');
  await page.locator('.option').nth(2).click();
  await page.getByRole('button', { name: 'Да, оценка 2' }).click();
  await expect(page.getByText('При оценке 0–3 клетки навыков остаются пустыми.')).toBeVisible();
  await page.getByRole('button', { name: 'Сохранить день' }).click();
  await expect(page.getByRole('heading', { name: 'Сегодня, ср, 16 декабря' })).toBeVisible(); // запись закончена
  await expect(page.getByText('Наблюдение: замечать')).toHaveCount(0);
  await expect(page.getByText('думал(а) о навыках, хотел(а) применить, но не использовал(а)')).toBeVisible();

  // Запись остаётся после перезагрузки
  await page.reload();
  await expect(page.getByText('думал(а) о навыках, хотел(а) применить, но не использовал(а)')).toBeVisible();
});

test('опрос продолжается с того же вопроса после закрытия', async ({ page }) => {
  await start(page);
  await setup(page, ['Наблюдение: замечать', 'СТОП – остановись']);
  await page.getByText('Не заполнено: вт, 15 декабря').locator('..').getByRole('button').click();
  await expect(page.getByText('За вт, 15 декабря')).toBeVisible();
  await page.locator('.option').nth(6).click();
  await page.getByRole('button', { name: 'Да', exact: true }).click();
  await expect(page.getByText('Навык 2 из 2')).toBeVisible();

  await page.reload(); // обновление страницы — остаёмся на том же вопросе
  await expect(page.getByText('Навык 2 из 2')).toBeVisible();

  // «Закрыли приложение» и открыли заново с иконки — на главном экране, черновик ждёт
  await page.goto('./');
  await page.evaluate(() => history.replaceState(null, ''));
  await page.reload();
  await expect(page.getByText('Не заполнено: вт, 15 декабря')).toBeVisible();
  await page.getByText('Не заполнено: вт, 15 декабря').locator('..').getByRole('button', { name: 'Продолжить' }).click();
  await expect(page.getByText('Навык 2 из 2')).toBeVisible();
  await expect(page.getByRole('heading', { name: /СТОП/ })).toBeVisible();

  // «Назад» возвращает к предыдущему ответу, он подсвечен
  await page.getByRole('button', { name: 'Назад' }).click();
  await expect(page.locator('.yesno .selected')).toHaveText('Да');
});

test('оценка 4–7 без навыков: мягкое предупреждение, но сохранить можно', async ({ page }) => {
  await start(page);
  await setup(page, ['Наблюдение: замечать']);
  await page.getByRole('button', { name: 'Заполнить день' }).click();
  await page.locator('.option').nth(4).click();
  await page.getByRole('button', { name: 'Нет', exact: true }).click();
  await expect(page.getByText('обычно отмечают хотя бы один навык')).toBeVisible();
  await page.getByRole('button', { name: 'Сохранить день' }).click();
  await expect(page.getByRole('heading', { name: 'Сегодня, ср, 16 декабря' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Изменить' })).toBeVisible();
});

test('в 01:30 ночи заполняется прошедший день', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T01:30:00+01:00'));
  await page.goto('./');
  await page.getByPlaceholder('ФИО, инициалы или ник').fill('Пример');
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByRole('heading', { name: 'Сегодня, ср, 16 декабря' })).toBeVisible();
});
