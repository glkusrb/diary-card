// Снимает геометрию бланка с эталонного reference/example-filled.pdf и пишет src/lib/pdfLayout.json.
// Неизменные части (рамки, заливки, заголовки, названия навыков с переносами) копируются как есть,
// для изменяемых (имя, оценки, ✓) запоминаются позиции клеток. Запуск: npm run pdf-layout
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { SKILL_ROWS } from '../reference/fill-docx.js';

const r2 = v => Math.round(v * 100) / 100;
const FONTS = { g_d0_f1: 'bold', g_d0_f2: 'regular', g_d0_f3: 'italic', g_d0_f4: 'symbol' };
const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync('reference/example-filled.pdf')) }).promise;
const OPS = Object.fromEntries(Object.entries(pdfjs.OPS).map(([k, v]) => [v, k]));

const pages = [];
const ticks = [];   // ✓ в эталоне: {page, x, y}
const scores = [];  // цифры оценок: {x, y}
let name = null;

for (let p = 1; p <= doc.numPages; p++) {
  const page = await doc.getPage(p);
  const ol = await page.getOperatorList();
  const out = { fills: [], strokes: [], texts: [] };
  let fill = '#000000', lw = 1;
  ol.fnArray.forEach((f, i) => {
    const n = OPS[f], a = ol.argsArray[i];
    if (n === 'setFillRGBColor') fill = a[0];
    if (n === 'setLineWidth') lw = a[0];
    if (n !== 'constructPath') return;
    const kind = OPS[a[0]];
    const raw = Array.from(a[1][0]);
    const subpaths = [];
    for (let k = 0; k < raw.length;) {
      const code = raw[k];
      if (code === 0) { subpaths.push([[r2(raw[k + 1]), r2(raw[k + 2])]]); k += 3; }
      else if (code === 1) { subpaths.at(-1).push([r2(raw[k + 1]), r2(raw[k + 2])]); k += 3; }
      else if (code === 4) { k += 1; }
      else throw new Error('Неожиданная кривая в пути: ' + code);
    }
    if (kind === 'eoFill' && fill !== '#ffffff') out.fills.push({ color: fill, pts: subpaths[0] });
    if (kind === 'stroke') for (const sp of subpaths) out.strokes.push({ lw: r2(lw), pts: sp });
  });

  const tc = await page.getTextContent();
  for (const it of tc.items) {
    const [size, , , , x, y] = it.transform.map(r2);
    const font = FONTS[it.fontName];
    if (!font) throw new Error('Неизвестный шрифт ' + it.fontName);
    if (!it.str.trim()) continue;
    if (font === 'symbol') { ticks.push({ page: p - 1, x, y }); continue; }
    if (p === 1 && it.str === 'Пример') { name = { x, y, size, font }; continue; }
    if (p === 1 && size === 12 && font === 'bold' && /^\d$/.test(it.str) && Math.abs(y - 760.79) < 1) {
      scores.push({ x: r2(x + it.width / 2), y }); continue;
    }
    out.texts.push({ x, y, size, font, str: it.str });
  }
  pages.push(out);
}

// Строки нижней таблицы: базовая линия первой строки названия. Ищем по порядку, чтобы «А», «В», «С» не перепутались.
const ORDER = ['diary', ...Object.keys(SKILL_ROWS).sort((a, b) => SKILL_ROWS[a] - SKILL_ROWS[b])];
const { SECTIONS } = await import('../src/lib/skills.ts'); // Node 22.6+ читает TypeScript сам
const fullText = {
  diary: 'Дневник заполнен сегодня',
  ...Object.fromEntries(SECTIONS.flatMap(s => s.skills).map(sk => [sk.id, sk.bold + sk.rest])),
};
const rows = {};
const flat = pages.flatMap((pg, pi) => pg.texts.map(t => ({ ...t, page: pi })));
let from = flat.findIndex(t => t.str === 'Дневник заполнен сегодня');
for (const id of ORDER) {
  const want = fullText[id].replace(/\s+/g, ' ');
  const at = flat.findIndex((t, i) => i >= from && Math.abs(t.x - 53.65) < 0.5 && want.startsWith(t.str.trim()));
  if (at < 0) throw new Error('Не нашёл строку ' + id);
  rows[id] = { page: flat[at].page, y: flat[at].y };
  from = at + 1;
}

// Столбцы ✓: середина отметки в эталоне (во всех 7 столбцах есть хотя бы одна)
const TICK_W = 9.72;
const tickCols = [];
for (const t of ticks) {
  const cx = r2(t.x + TICK_W / 2);
  if (!tickCols.some(c => Math.abs(c - cx) < 1)) tickCols.push(cx);
}
tickCols.sort((a, b) => a - b);
if (tickCols.length !== 7 || scores.length !== 7 || !name) throw new Error('Не все клетки найдены');
// Отметка стоит на 0.4 pt ниже базовой линии текста строки
const tickDy = r2(ticks[0].y - Object.values(rows).find(r => r.page === ticks[0].page && Math.abs(r.y - ticks[0].y) < 1).y);

const layout = {
  source: 'reference/example-filled.pdf',
  pageSize: [595.3, 841.89],
  pages, name, score: { size: 12, font: 'bold', y: scores[0].y, centers: scores.map(s => s.x) },
  tick: { cols: tickCols, dy: tickDy, size: 11, width: TICK_W }, rows,
};
writeFileSync('src/lib/pdfLayout.json', JSON.stringify(layout));
console.log('pages', pages.map(p => `${p.fills.length} fills, ${p.strokes.length} strokes, ${p.texts.length} texts`), 'rows', Object.keys(rows).length, 'tickDy', tickDy);
