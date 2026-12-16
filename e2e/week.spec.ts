import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { expect, test, type Page } from '@playwright/test';

// Сегодня — среда 16.12.2026. Неделя 11–17.12: столбцы Пн 14, Вт 15, Ср 16, Чт 17, Пт 11, Сб 12, Вс 13.
const NOW = new Date('2026-12-16T20:00:00+01:00');
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
const row = (page: Page, r: string) => page.locator(`tr[data-row="${r}"] td`);
const COL = { Пн: 0, Вт: 1, Ср: 2, Чт: 3, Пт: 4, Сб: 5, Вс: 6 };

async function setup(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.goto('./');
  await page.getByPlaceholder('ФИО, инициалы или ник').fill('Пример');
  for (const s of ['Наблюдение: замечать', 'СТОП – остановись']) await page.getByRole('checkbox', { name: s }).check();
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByRole('heading', { name: 'Сегодня, ср, 16 декабря' })).toBeVisible();
}

async function fillDay(page: Page, score: number, yes: string[] = []) {
  await page.locator('.option').nth(score).click();
  if (score >= 4) {
    for (const name of ['Наблюдение', 'СТОП – остановись']) {
      await expect(page.getByRole('heading', { name })).toBeVisible();
      await page.getByRole('button', { name: yes.includes(name) ? 'Да' : 'Нет', exact: true }).click();
    }
  }
  await page.getByRole('button', { name: 'Сохранить день' }).click();
}

test('таблица недели: сохранённый день виден, правится, правка попадает в выгрузку', async ({ page }) => {
  await setup(page);
  // Вторник заполняем в среду
  await page.getByText('Не заполнено: вт, 15 декабря').locator('..').getByRole('button').click();
  await fillDay(page, 5, ['Наблюдение']);
  await expect(page.getByRole('heading', { name: /Сегодня/ })).toBeVisible();

  await tab(page, 'Неделя');
  await expect(page.getByRole('heading', { name: '11.12 – 17.12' })).toBeVisible();
  await expect(row(page, 'score').nth(COL.Вт)).toHaveText('5');
  await expect(row(page, 'observe').nth(COL.Вт).locator('.tick')).toHaveCount(1);
  // Правило 7: ✓ о заполнении — в среду, во вторнике пусто
  await expect(row(page, 'diary').nth(COL.Ср).locator('.tick')).toHaveCount(1);
  await expect(row(page, 'diary').nth(COL.Вт).locator('.tick')).toHaveCount(0);
  // Пт выделен жёлтым; четверг — будущий и недоступен
  await expect(page.locator('thead th').nth(1 + COL.Пт)).toHaveClass(/start-day/);
  await expect(page.getByRole('button', { name: 'Открыть Чт 17.12' })).toBeDisabled();

  // Ручное переключение «Дневник заполнен сегодня»
  await page.getByRole('button', { name: 'Дневник заполнен Пт 11.12' }).click();
  await expect(row(page, 'diary').nth(COL.Пт).locator('.tick')).toHaveCount(1);
  await page.getByRole('button', { name: 'Дневник заполнен Пт 11.12' }).click();
  await expect(row(page, 'diary').nth(COL.Пт).locator('.tick')).toHaveCount(0);

  // Только изученные / все навыки
  await expect(page.locator('tr[data-row="tipp"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Все навыки' }).click();
  await expect(page.locator('tr[data-row="tipp"]')).toHaveCount(1);
  await expect(page.locator('tbody tr[data-row]')).toHaveCount(2 + 27);
  await page.getByRole('button', { name: 'Только изученные' }).click();

  // Нажатие на столбец открывает день; после правки — обратно в таблицу с новым значением
  await page.getByRole('button', { name: 'Открыть Вт 15.12' }).click();
  await expect(page.getByRole('heading', { name: 'Итог дня' })).toBeVisible();
  await page.locator('.card', { hasText: 'Оценка' }).getByRole('button', { name: 'Изменить' }).click();
  await page.locator('.option').nth(7).click();
  await page.getByRole('button', { name: 'Сохранить день' }).click();
  await expect(page.getByRole('heading', { name: '11.12 – 17.12' })).toBeVisible();
  await expect(row(page, 'score').nth(COL.Вт)).toHaveText('7');
  await expect(row(page, 'diary').nth(COL.Ср).locator('.tick')).toHaveCount(1); // правка новую ✓ не ставит

  // Выгрузка уже с правкой
  await page.getByRole('button', { name: 'Word' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Сохранить на телефон' }).click()]);
  const xml = await (await JSZip.loadAsync(readFileSync(await download.path()))).file('word/document.xml')!.async('string');
  const doc = new DOMParserShim(xml);
  expect(doc.scoreRow()).toEqual(['', '7', '', '', '', '', '']);
});

test('на 360 px страница не едет вбок, прокручивается только таблица', async ({ page }) => {
  await setup(page);
  await tab(page, 'Неделя');
  await page.getByRole('button', { name: 'Все навыки' }).click();
  const sizes = await page.evaluate(() => {
    const t = document.querySelector('[data-testid="week-table"]')!;
    return { page: document.documentElement.scrollWidth, win: window.innerWidth, table: t.scrollWidth, box: t.clientWidth };
  });
  expect(sizes.page).toBeLessThanOrEqual(sizes.win);
  expect(sizes.table).toBeGreaterThan(sizes.box);
  // Первый столбец закреплён: после прокрутки вправо он на месте
  const name = page.locator('tr[data-row="observe"] th');
  const x0 = (await name.boundingBox())!.x;
  await page.getByTestId('week-table').evaluate(el => { el.scrollLeft = 200; el.scrollTop = 300; });
  expect((await name.boundingBox())!.x).toBeCloseTo(x0, 0);
  await expect(page.locator('thead th').first()).toBeInViewport();
});

test('все недели: список, переход к прошлой неделе', async ({ page }) => {
  await setup(page);
  // День прошлой недели (09.12) — через таблицу прошлой недели
  await tab(page, 'Неделя');
  await page.getByRole('button', { name: 'Предыдущая неделя' }).click();
  await expect(page.getByRole('heading', { name: '04.12 – 10.12' })).toBeVisible();
  await page.getByRole('button', { name: 'Открыть Ср 09.12' }).click();
  await fillDay(page, 2);
  await expect(page.getByRole('heading', { name: '04.12 – 10.12' })).toBeVisible();
  await expect(row(page, 'score').nth(COL.Ср)).toHaveText('2');
  // ✓ о заполнении стоит в сегодняшнем дне — в текущей неделе
  await expect(row(page, 'diary').locator('.tick')).toHaveCount(0);

  await tab(page, 'Недели');
  await expect(page.locator('main .card')).toHaveCount(2);
  const current = page.getByRole('button', { name: 'Неделя 11.12 – 17.12' });
  await expect(current).toContainText('Заполнено дней: 0 из 7');
  const past = page.getByRole('button', { name: 'Неделя 04.12 – 10.12' });
  await expect(past).toContainText('Заполнено дней: 1 из 7');
  await past.click();
  await expect(page.getByRole('heading', { name: '04.12 – 10.12' })).toBeVisible();
  await page.getByRole('button', { name: 'Следующая неделя' }).click();
  await expect(row(page, 'diary').nth(COL.Ср).locator('.tick')).toHaveCount(1);
});

/** Достаёт текст клеток строки оценок из document.xml (без браузера). */
class DOMParserShim {
  constructor(private xml: string) {}
  scoreRow(): string[] {
    const tbl = this.xml.split('<w:tbl>')[1];
    const firstRow = tbl.split('</w:tr>')[0];
    const cells = firstRow.split('<w:tc>').slice(2);
    return cells.map(c => (c.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) ?? []).map(t => t.replace(/<[^>]+>/g, '')).join(''));
  }
}

test('галочки навыков ставятся прямо в таблице недели', async ({ page }) => {
  await setup(page);
  await tab(page, 'Неделя');
  const cell = (day: keyof typeof COL, date: string) =>
    page.getByRole('button', { name: `Наблюдение: ${day} ${date}` });

  // Пустой день: спрашиваем оценку 4–7, потом галочка стоит
  await cell('Пн', '14.12').click();
  await expect(page.getByRole('heading', { name: 'Какая оценка за пн, 14 декабря?' })).toBeVisible();
  await page.getByRole('button', { name: 'Оценка 6' }).click();
  await expect(row(page, 'score').nth(COL.Пн)).toHaveText('6');
  await expect(row(page, 'observe').nth(COL.Пн).locator('.tick')).toHaveCount(1);

  // День с оценкой 4–7: ставится и снимается сразу, без вопросов
  await page.getByRole('button', { name: 'СТОП Пн 14.12' }).click();
  await expect(row(page, 'stop').nth(COL.Пн).locator('.tick')).toHaveCount(1);
  await cell('Пн', '14.12').click();
  await expect(row(page, 'observe').nth(COL.Пн).locator('.tick')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Отмена ничего не сохраняет; будущий день недоступен
  await cell('Вт', '15.12').click();
  await page.getByRole('button', { name: 'Отмена' }).click();
  await expect(row(page, 'score').nth(COL.Вт)).toHaveText('');
  await expect(cell('Чт', '17.12')).toBeDisabled();

  // После перезапуска всё на месте
  await page.evaluate(() => history.replaceState(null, ''));
  await page.reload();
  await tab(page, 'Неделя');
  await expect(row(page, 'stop').nth(COL.Пн).locator('.tick')).toHaveCount(1);
});
