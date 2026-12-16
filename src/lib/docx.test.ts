// Сверка Word: example-week.json → тот же document.xml, что в example-filled.docx.
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { describe, expect, it } from 'vitest';
import { fillDocx } from '../../reference/fill-docx.js';

const ref = (f: string) => readFileSync(new URL(`../../reference/${f}`, import.meta.url));
const docXml = async (bytes: Uint8Array) => (await JSZip.loadAsync(bytes)).file('word/document.xml')!.async('string');

describe('Word по эталону', () => {
  it('example-week.json даёт document.xml как в example-filled.docx', async () => {
    const week = JSON.parse(ref('example-week.json').toString());
    const out = await fillDocx(ref('template.docx'), week, { JSZip, DOMParser, XMLSerializer, outType: 'uint8array' });
    const got = await docXml(out);
    const want = await docXml(ref('example-filled.docx'));
    expect(got).toBe(want);
  });

  it('заметки: бланк тот же, страница «Заметки» добавлена в конец, спецсимволы экранированы', async () => {
    const { appendNotes } = await import('./docxNotes');
    const filled = ref('example-filled.docx');
    const out = await appendNotes(new Uint8Array(filled).buffer, [
      { date: '2026-12-11', note: 'A < B & «C»\nновая строка' },
    ]);
    const got = await docXml(out);
    const want = await docXml(filled);
    const cut = want.lastIndexOf('<w:sectPr');
    expect(got.startsWith(want.slice(0, cut))).toBe(true);
    expect(got.endsWith(want.slice(cut))).toBe(true);
    const doc = new DOMParser().parseFromString(got, 'text/xml');
    const text = Array.from(doc.getElementsByTagName('w:t')).map(t => t.textContent).join('|');
    expect(text.endsWith('Заметки|пт, 11 декабря|A < B & «C»|новая строка')).toBe(true);
    expect(got).toContain('<w:br w:type="page"/>');
  });
});
