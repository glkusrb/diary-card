// Кнопка «Назад» телефона (в тестах — history.back(), как делает Android и свайп на iPhone).
import { expect, test, type Page } from '@playwright/test';

const back = (page: Page) => page.evaluate(() => history.back());
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
const todayH = (page: Page) => page.getByRole('heading', { name: 'Сегодня, ср, 16 декабря' });

async function setup(page: Page) {
  await page.goto('about:blank');
  await page.clock.setFixedTime(new Date('2026-12-16T20:00:00+01:00'));
  await page.goto('./');
  await page.getByPlaceholder('ФИО, инициалы или ник').fill('Пример');
  await page.getByRole('checkbox', { name: 'Наблюдение: замечать' }).check();
  await page.getByRole('checkbox', { name: 'СТОП – остановись' }).check();
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(todayH(page)).toBeVisible();
}

test('«Назад» возвращает по экранам, а не закрывает приложение', async ({ page }) => {
  await setup(page);
  await tab(page, 'Неделя');
  await tab(page, 'Настройки');
  await expect(page.getByRole('heading', { name: 'Настройки' })).toBeVisible();
  await back(page); // вкладки не копятся: сразу на «Сегодня»
  await expect(todayH(page)).toBeVisible();

  await tab(page, 'Недели');
  await page.getByRole('button', { name: 'Неделя 11.12 – 17.12' }).click();
  await page.getByRole('button', { name: 'Предыдущая неделя' }).click();
  await expect(page.getByRole('heading', { name: '04.12 – 10.12' })).toBeVisible();
  await back(page);
  await expect(page.getByRole('heading', { name: 'Все недели' })).toBeVisible();
  await back(page);
  await expect(todayH(page)).toBeVisible();

  // Из таблицы недели в день и обратно в таблицу
  await tab(page, 'Неделя');
  await page.getByRole('button', { name: 'Открыть Пн 14.12' }).click();
  await expect(page.getByRole('heading', { name: 'Как сегодня было с навыками?' })).toBeVisible();
  await back(page);
  await expect(page.getByRole('heading', { name: '11.12 – 17.12' })).toBeVisible();
  await tab(page, 'Сегодня');
  await expect(todayH(page)).toBeVisible();
});

test('в опросе «Назад» — предыдущий вопрос; на главном — подсказка, второй раз — выход', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Заполнить день' }).click();
  await page.locator('.option').nth(5).click();
  await page.getByRole('button', { name: 'Да', exact: true }).click();
  await expect(page.getByText('Навык 2 из 2')).toBeVisible();
  await back(page);
  await expect(page.getByText('Навык 1 из 2')).toBeVisible();
  await back(page);
  await expect(page.getByRole('heading', { name: 'Как сегодня было с навыками?' })).toBeVisible();
  await back(page);
  await expect(page.getByRole('button', { name: 'Продолжить заполнение' })).toBeVisible();

  // Сохранение дня возвращает на главный, лишних шагов «Назад» не остаётся
  await page.getByRole('button', { name: 'Продолжить заполнение' }).click();
  await expect(page.locator('.option.selected .num')).toHaveText('5'); // продолжили с того же вопроса
  await page.locator('.option').nth(5).click();
  await page.getByRole('button', { name: 'Нет', exact: true }).click();
  await page.getByRole('button', { name: 'Нет', exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить день' }).click();
  await expect(todayH(page)).toBeVisible();
  await back(page);

  await expect(page.getByText('Нажмите «Назад» ещё раз, чтобы выйти')).toBeVisible();
  await expect(todayH(page)).toBeVisible();
  await page.clock.fastForward(2300); // прошло 2,3 с: подсказка ушла — снова нужно два нажатия
  await expect(page.getByText('Нажмите «Назад» ещё раз')).toHaveCount(0);
  await back(page);
  await expect(page.getByText('Нажмите «Назад» ещё раз, чтобы выйти')).toBeVisible();
  await back(page);
  await expect.poll(() => page.url()).toBe('about:blank');
});

test('после перезапуска «Назад» по-прежнему не выкидывает', async ({ page }) => {
  await setup(page);
  await tab(page, 'Неделя');
  await page.reload();
  await expect(page.getByRole('heading', { name: '11.12 – 17.12' })).toBeVisible();
  await back(page);
  await expect(todayH(page)).toBeVisible();
  await back(page);
  await expect(page.getByText('Нажмите «Назад» ещё раз, чтобы выйти')).toBeVisible();
});
