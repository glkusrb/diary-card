// PDF недели: настоящий текст шрифтом Liberation Serif, вёрстка как в reference/example-filled.pdf.
// Неизменная часть бланка (рамки, заливки, заголовки, названия навыков) берётся из pdfLayout.json,
// который снят с эталона скриптом scripts/extract-pdf-layout.mjs. Имя, оценки и ✓ ставятся по клеткам.
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import layout from './pdfLayout.json';
import type { ExportWeek, WeekNote } from './db';
import { humanDate } from './dates';

export type FontBytes = { regular: ArrayBuffer | Uint8Array; bold: ArrayBuffer | Uint8Array; italic: ArrayBuffer | Uint8Array };
type FontName = 'regular' | 'bold' | 'italic';

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const BLACK = rgb(0, 0, 0);

/** ✓ линиями (не зависит от шрифта). x — середина клетки, y — базовая линия. */
function drawTick(page: PDFPage, cx: number, y: number) {
  const w = layout.tick.width;
  const x0 = cx - w / 2;
  const a = { x: x0 + 0.9, y: y + 3.3 };
  const b = { x: x0 + 3.5, y: y + 0.6 };
  const c = { x: x0 + 8.9, y: y + 7.2 };
  page.drawLine({ start: a, end: b, thickness: 0.8, color: BLACK, lineCap: 1 });
  page.drawLine({ start: b, end: c, thickness: 0.8, color: BLACK, lineCap: 1 });
}

export async function buildPdf(
  week: ExportWeek, fontBytes: FontBytes, title = 'Дневниковая карточка', notes: WeekNote[] = [],
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(title);
  pdf.setLanguage('ru-RU');
  pdf.setCreator('Дневниковая карточка');
  pdf.setProducer('Дневниковая карточка');
  const fonts: Record<FontName, PDFFont> = {
    regular: await pdf.embedFont(fontBytes.regular, { subset: true }),
    bold: await pdf.embedFont(fontBytes.bold, { subset: true }),
    italic: await pdf.embedFont(fontBytes.italic, { subset: true }),
  };
  const [W, H] = layout.pageSize;

  const pages = layout.pages.map(src => {
    const page = pdf.addPage([W, H]);
    for (const f of src.fills) {
      const xs = f.pts.map(p => p[0]), ys = f.pts.map(p => p[1]);
      const x = Math.min(...xs), y = Math.min(...ys);
      page.drawRectangle({ x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y, color: hex(f.color) });
    }
    for (const s of src.strokes) {
      for (let i = 1; i < s.pts.length; i++) {
        page.drawLine({
          start: { x: s.pts[i - 1][0], y: s.pts[i - 1][1] }, end: { x: s.pts[i][0], y: s.pts[i][1] },
          thickness: s.lw, color: BLACK,
        });
      }
    }
    for (const t of src.texts) {
      page.drawText(t.str, { x: t.x, y: t.y, size: t.size, font: fonts[t.font as FontName], color: BLACK });
    }
    return page;
  });

  // ФИО: длинное имя уменьшаем, чтобы влезло в строку
  const name = week.name.trim();
  if (name) {
    const nf = fonts[layout.name.font as FontName];
    const maxW = 552.75 - layout.name.x;
    let size = layout.name.size;
    while (size > 7 && nf.widthOfTextAtSize(name, size) > maxW) size -= 0.5;
    pages[0].drawText(name, { x: layout.name.x, y: layout.name.y, size, font: nf, color: BLACK });
  }

  const sf = fonts[layout.score.font as FontName];
  const rows = layout.rows as Record<string, { page: number; y: number }>;
  week.days.forEach((d, i) => {
    if (d.score !== null && d.score !== undefined) {
      const s = String(d.score);
      const w = sf.widthOfTextAtSize(s, layout.score.size);
      pages[0].drawText(s, { x: layout.score.centers[i] - w / 2, y: layout.score.y, size: layout.score.size, font: sf, color: BLACK });
    }
    const tick = (id: string) => {
      const r = rows[id];
      if (r) drawTick(pages[r.page], layout.tick.cols[i], r.y + layout.tick.dy);
    };
    if (d.diaryFilled) tick('diary');
    for (const id of d.skills) tick(id);
  });

  if (notes.length) drawNotes(pdf, fonts, notes, W, H);
  return pdf.save();
}

/** Разбивает текст на строки по ширине (переносы по словам, длинные слова режутся). */
export function wrapText(text: string, font: PDFFont, size: number, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const tryLine = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(tryLine, size) <= maxW) { line = tryLine; continue; }
      if (line) out.push(line);
      let w = word;
      while (font.widthOfTextAtSize(w, size) > maxW) {
        let n = w.length - 1;
        while (n > 1 && font.widthOfTextAtSize(w.slice(0, n), size) > maxW) n--;
        out.push(w.slice(0, n));
        w = w.slice(n);
      }
      line = w;
    }
    out.push(line);
  }
  return out;
}

/** Страница «Заметки» после бланка: дата жирным, ниже текст. Поля как у бланка. */
function drawNotes(pdf: PDFDocument, fonts: Record<FontName, PDFFont>, notes: WeekNote[], W: number, H: number) {
  const mm = 72 / 25.4;
  const left = 30 * mm, right = W - 15 * mm, top = H - 20 * mm, bottom = 20 * mm;
  const size = 12, lead = 15;
  let page = pdf.addPage([W, H]);
  let y = top;
  const line = (text: string, font: PDFFont, sz = size, gap = lead) => {
    if (y - gap < bottom) { page = pdf.addPage([W, H]); y = top; }
    y -= gap;
    if (text) page.drawText(text, { x: left, y, size: sz, font, color: BLACK });
  };
  line('Заметки', fonts.bold, 14, 14);
  y -= 6;
  for (const n of notes) {
    y -= 8;
    line(humanDate(n.date), fonts.bold);
    for (const l of wrapText(n.note, fonts.regular, size, right - left)) line(l, fonts.regular);
  }
}
