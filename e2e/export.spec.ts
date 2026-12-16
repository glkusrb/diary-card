import { readFileSync } from "node:fs";
import JSZip from 'jszip';
import { expect, test } from '@playwright/test';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const ref_ = (f: string) => readFileSync(new URL(`../reference/${f}`, import.meta.url));
const ref = (f: string) => readFileSync(new URL(`../reference/${f}`, import.meta.url));
const example = JSON.parse(ref('example-week.json').toString());
// Столбцы Пн…Вс недели 11–17.12.2026
const COLS = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-11', '2026-12-12', '2026-12-13'];

test('Word: неделя из примера скачивается и совпадает с эталоном', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T20:00:00+01:00'));
  await page.goto('./');
  await page.getByPlaceholder('ФИО, инициалы или ник').fill('Пример');
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByRole('heading', { name: /Сегодня/ })).toBeVisible();

  // Кладём неделю из example-week.json прямо в хранилище
  await page.evaluate(({ example, COLS }) => new Promise<void>((res, rej) => {
    const r = indexedDB.open('diary-card');
    r.onsuccess = () => {
      const tx = r.result.transaction(['days', 'fillMarks'], 'readwrite');
      example.days.forEach((d: any, i: number) => {
        tx.objectStore('days').put({ date: COLS[i], score: d.score, skills: d.skills, createdAt: '', updatedAt: '' });
        if (d.diaryFilled) tx.objectStore('fillMarks').put({ date: COLS[i] });
      });
      tx.oncomplete = () => { r.result.close(); res(); };
      tx.onerror = () => rej(tx.error);
    };
  }), { example, COLS });
  await page.reload();

  await page.getByRole('navigation').getByRole('button', { name: 'Неделя' }).click();
  await page.getByRole('button', { name: 'Word' }).click();
  await expect(page.getByText('Готово: Дневниковая карточка 2026-12-11 - 2026-12-17.docx')).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Сохранить на телефон' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('Дневниковая карточка 2026-12-11 - 2026-12-17.docx');
  await expect(page.getByText('Файл сохранён в «Загрузки»', { exact: false })).toBeVisible();

  const got = await (await JSZip.loadAsync(readFileSync(await download.path()))).file('word/document.xml')!.async('string');
  const want = await (await JSZip.loadAsync(ref('example-filled.docx'))).file('word/document.xml')!.async('string');
  expect(got).toBe(want);
});

async function pdfTexts(bytes: Uint8Array) {
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const pages: string[][] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    pages.push(tc.items.filter((i: any) => i.str.trim() && i.str !== '✓')
      .map((i: any) => `${i.str}@${Math.round(i.transform[4])},${Math.round(i.transform[5])}`).sort());
  }
  return pages;
}

test('PDF: неделя из примера скачивается, 2 страницы, текст там же, где в эталоне', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T20:00:00+01:00'));
  await page.goto('./');
  await page.getByPlaceholder('ФИО, инициалы или ник').fill('Пример');
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByRole('heading', { name: /Сегодня/ })).toBeVisible();
  await page.evaluate(({ example, COLS }) => new Promise<void>((res, rej) => {
    const r = indexedDB.open('diary-card');
    r.onsuccess = () => {
      const tx = r.result.transaction(['days', 'fillMarks'], 'readwrite');
      example.days.forEach((d: any, i: number) => {
        tx.objectStore('days').put({ date: COLS[i], score: d.score, skills: d.skills, createdAt: '', updatedAt: '' });
        if (d.diaryFilled) tx.objectStore('fillMarks').put({ date: COLS[i] });
      });
      tx.oncomplete = () => { r.result.close(); res(); };
      tx.onerror = () => rej(tx.error);
    };
  }), { example, COLS });
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Неделя' }).click();
  await page.getByRole('button', { name: 'PDF' }).click();
  await expect(page.getByText('Готово: Дневниковая карточка 2026-12-11 - 2026-12-17.pdf')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Сохранить на телефон' }).click()]);
  expect(download.suggestedFilename()).toBe('Дневниковая карточка 2026-12-11 - 2026-12-17.pdf');
  const mine = await pdfTexts(new Uint8Array(readFileSync(await download.path())));
  const ref = await pdfTexts(new Uint8Array(ref_('example-filled.pdf')));
  expect(mine.length).toBe(2);
  expect(mine).toEqual(ref);
});
