// Выгрузка недели в Word: исходный бланк + проверенная функция fillDocx из reference.
import JSZip from 'jszip';
import templateUrl from '../../reference/template.docx?url';
import { fillDocx } from '../../reference/fill-docx.js';
import type { ExportWeek, WeekNote } from './db';
import { appendNotes } from './docxNotes';

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** Первая строка <?xml ...?> — ровно как в исходном бланке (браузеры пишут её по-разному или не пишут). */
class SerializerWithDecl extends XMLSerializer {
  serializeToString(node: Node): string {
    return XML_DECL + super.serializeToString(node).replace(/^<\?xml[^>]*\?>\s*/, '');
  }
}

let template: Promise<ArrayBuffer> | undefined;
const loadTemplate = () => (template ??= fetch(templateUrl).then(r => {
  if (!r.ok) throw new Error('Не удалось открыть бланк');
  return r.arrayBuffer();
}));

export async function buildDocx(week: ExportWeek, notes: WeekNote[] = []): Promise<Blob> {
  const bytes = await loadTemplate();
  const blob: Blob = await fillDocx(bytes, week, { JSZip, DOMParser, XMLSerializer: SerializerWithDecl });
  if (!notes.length) return new Blob([blob], { type: DOCX_MIME });
  return new Blob([(await appendNotes(await blob.arrayBuffer(), notes)) as BlobPart], { type: DOCX_MIME });
}
