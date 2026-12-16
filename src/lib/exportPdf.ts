// PDF в браузере: шрифты лежат в самом приложении и сохраняются для работы без интернета.
import regularUrl from '../assets/fonts/LiberationSerif-Regular.ttf?url';
import boldUrl from '../assets/fonts/LiberationSerif-Bold.ttf?url';
import italicUrl from '../assets/fonts/LiberationSerif-Italic.ttf?url';
import type { ExportWeek, WeekNote } from './db';

let fonts: Promise<{ regular: ArrayBuffer; bold: ArrayBuffer; italic: ArrayBuffer }> | undefined;
const get = (u: string) => fetch(u).then(r => {
  if (!r.ok) throw new Error('Не удалось открыть шрифт');
  return r.arrayBuffer();
});

export async function buildPdfBlob(week: ExportWeek, title: string, notes: WeekNote[] = []): Promise<Blob> {
  fonts ??= Promise.all([get(regularUrl), get(boldUrl), get(italicUrl)])
    .then(([regular, bold, italic]) => ({ regular, bold, italic }));
  fonts.catch(() => { fonts = undefined; });
  const { buildPdf } = await import('./pdf'); // pdf-lib грузится только когда нужен PDF
  const bytes = await buildPdf(week, await fonts, title, notes);
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}
