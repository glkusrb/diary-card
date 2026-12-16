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
});
