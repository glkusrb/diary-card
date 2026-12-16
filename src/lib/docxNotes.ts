// Страница «Заметки» в конце Word. Сам бланк не меняется.
import JSZip from 'jszip';
import type { WeekNote } from './db';
import { humanDate } from './dates';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FONT = '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';
const run = (text: string, bold = false, size = 24) =>
  `<w:r><w:rPr>${FONT}${bold ? '<w:b/>' : ''}<w:sz w:val="${size}"/></w:rPr>${
    text.split(/\r?\n/).map((l, i) => `${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${esc(l)}</w:t>`).join('')}</w:r>`;
const para = (content: string, spaceBefore = 0) =>
  `<w:p><w:pPr><w:spacing w:before="${spaceBefore}" w:after="0"/></w:pPr>${content}</w:p>`;

/** Страница «Заметки» после бланка. Сам бланк не меняется: абзацы вставляются перед параметрами раздела. */
export async function appendNotes(docx: ArrayBuffer, notes: WeekNote[]): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(docx);
  const xml = await zip.file('word/document.xml')!.async('string');
  const at = xml.lastIndexOf('<w:sectPr');
  if (at < 0) throw new Error('Неожиданный бланк');
  const body = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
    + para(run('Заметки', true, 28))
    + notes.map(n => para(run(humanDate(n.date), true), 240) + para(run(n.note))).join('');
  zip.file('word/document.xml', xml.slice(0, at) + body + xml.slice(at));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
