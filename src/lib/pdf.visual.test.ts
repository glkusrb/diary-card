// Сверка наложением: обе PDF рисуются в картинки и сравниваются попиксельно.
// DIFF_DIR=/путь npm test — сохранит картинки: красное — только в эталоне, синее — только у нас.
import { readFileSync, writeFileSync } from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { buildPdf } from './pdf';

const read = (p: string) => new Uint8Array(readFileSync(new URL(p, import.meta.url)));
const SCALE = 2;

async function render(bytes: Uint8Array) {
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: SCALE });
    const canvas = createCanvas(Math.round(vp.width), Math.round(vp.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx as any, canvas: canvas as any, viewport: vp }).promise;
    pages.push({ w: canvas.width, h: canvas.height, data: ctx.getImageData(0, 0, canvas.width, canvas.height).data });
  }
  return pages;
}

describe('PDF: наложение на example-filled.pdf', () => {
  it('2 страницы, совпадение почти до пикселя', async () => {
    const week = JSON.parse(readFileSync(new URL('../../reference/example-week.json', import.meta.url), 'utf8'));
    const mine = await render(await buildPdf(week, {
      regular: read('../assets/fonts/LiberationSerif-Regular.ttf'),
      bold: read('../assets/fonts/LiberationSerif-Bold.ttf'),
      italic: read('../assets/fonts/LiberationSerif-Italic.ttf'),
    }));
    const ref = await render(read('../../reference/example-filled.pdf'));
    expect(mine.length).toBe(2);
    expect(ref.length).toBe(2);

    for (let p = 0; p < 2; p++) {
      const a = ref[p], b = mine[p];
      expect([b.w, b.h]).toEqual([a.w, a.h]);
      const out = createCanvas(a.w, a.h);
      const octx = out.getContext('2d');
      const img = octx.createImageData(a.w, a.h);
      let ink = 0, diff = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        const da = 255 - (a.data[i] + a.data[i + 1] + a.data[i + 2]) / 3;
        const db = 255 - (b.data[i] + b.data[i + 1] + b.data[i + 2]) / 3;
        if (da > 60 || db > 60) ink++;
        const off = Math.abs(da - db) > 110;
        if (off) diff++;
        img.data[i] = off && da > db ? 230 : 255 - Math.max(da, db) * 0.3;
        img.data[i + 1] = off ? 60 : 255 - Math.max(da, db) * 0.3;
        img.data[i + 2] = off && db > da ? 230 : 255 - Math.max(da, db) * 0.3;
        img.data[i + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
      if (process.env.DIFF_DIR) writeFileSync(`${process.env.DIFF_DIR}/diff-page${p + 1}.png`, out.toBuffer('image/png'));
      console.log(`страница ${p + 1}: отличается ${(100 * diff / ink).toFixed(2)}% закрашенных пикселей`);
      expect(diff / ink).toBeLessThan(0.015);
    }
  });
});
