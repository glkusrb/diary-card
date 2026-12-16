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
});
