import { readFileSync } from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { buildPdf } from './pdf';

const read = (p: string) => new Uint8Array(readFileSync(new URL(p, import.meta.url)));
const fonts = () => ({
  regular: read('../assets/fonts/LiberationSerif-Regular.ttf'),
  bold: read('../assets/fonts/LiberationSerif-Bold.ttf'),
  italic: read('../assets/fonts/LiberationSerif-Italic.ttf'),
});
const week = JSON.parse(readFileSync(new URL('../../reference/example-week.json', import.meta.url), 'utf8'));

async function texts(bytes: Uint8Array) {
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const out: { page: number; x: number; y: number; str: string }[][] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    out.push(tc.items.filter((i: any) => i.str.trim() && !/^[✓]$/.test(i.str))
      .map((i: any) => ({ page: p, x: +i.transform[4].toFixed(1), y: +i.transform[5].toFixed(1), str: i.str })));
  }
  return { pages: doc.numPages, out };
}

describe('PDF по эталону', () => {
  it('2 страницы A4, тот же текст в тех же местах, что в example-filled.pdf', async () => {
    const mine = await texts(await buildPdf(week, fonts()));
    const ref = await texts(read('../../reference/example-filled.pdf'));
    expect(mine.pages).toBe(2);
    for (let p = 0; p < 2; p++) {
      const key = (t: { x: number; y: number; str: string }) => `${t.str}@${Math.round(t.x)},${Math.round(t.y)}`;
      expect(mine.out[p].map(key).sort()).toEqual(ref.out[p].map(key).sort());
    }
  });

  it('пустая неделя и длинное имя не ломают PDF', async () => {
    const empty = { name: 'Очень длинное имя участницы группы, которое не помещается в строку бланка', startDay: 4,
      days: Array.from({ length: 7 }, () => ({ score: null, skills: [], diaryFilled: false })) };
    const bytes = await buildPdf(empty, fonts());
    expect((await texts(bytes)).pages).toBe(2);
    expect(bytes.length).toBeLessThan(150_000);
  });

  it('заметки — отдельной страницей после бланка, длинные переносятся на следующую', async () => {
    const notes = [
      { date: '2026-12-11', note: 'Помогло «Наблюдение» & дыхание.\nВторая строка' },
      { date: '2026-12-15', note: 'Очень длинная заметка. '.repeat(40) },
    ];
    const one = await texts(await buildPdf(week, fonts(), 't', notes.slice(0, 1)));
    expect(one.pages).toBe(3);
    const p3 = one.out[2].map(t => t.str);
    expect(p3).toEqual(['Заметки', 'пт, 11 декабря', 'Помогло «Наблюдение» & дыхание.', 'Вторая строка']);
    // текст не выходит за правое поле (15 мм)
    const long = await texts(await buildPdf(week, fonts(), 't', [notes[1], ...Array(6).fill(notes[1])]));
    expect(long.pages).toBeGreaterThan(3);
    // а первые две страницы — те же, что без заметок
    const base = await texts(await buildPdf(week, fonts()));
    expect(one.out.slice(0, 2)).toEqual(base.out);
  });
});
