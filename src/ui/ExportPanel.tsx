// «Word» / «PDF» → файл готовится → «Сохранить на телефон».
// На iPhone сохранение идёт через системное окно, его можно открыть только прямо из нажатия,
// поэтому файл готовится заранее.
import { useState } from 'react';
import type { DiaryStore } from '../lib/db';
import { exportBaseName } from '../lib/dates';
import { buildDocx, DOCX_MIME } from '../lib/exportDocx';
import { buildPdfBlob } from '../lib/exportPdf';
import { saveToPhone, savedMessage } from '../lib/share';

type Kind = 'docx' | 'pdf';

export function ExportPanel({ store, weekDate }: { store: DiaryStore; weekDate: string }) {
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState<Kind>();
  const [note, setNote] = useState('');

  const prepare = async (kind: Kind) => {
    setBusy(kind); setNote('');
    try {
      const week = await store.exportWeek(weekDate);
      const base = exportBaseName(weekDate);
      const blob = kind === 'docx' ? await buildDocx(week) : await buildPdfBlob(week, base);
      setFile(new File([blob], `${base}.${kind}`, { type: kind === 'docx' ? DOCX_MIME : 'application/pdf' }));
    } catch (e) {
      setNote(`Не получилось подготовить файл: ${(e as Error).message}`);
    } finally {
      setBusy(undefined);
    }
  };

  const save = async () => {
    if (!file) return;
    try {
      setNote(savedMessage(await saveToPhone(file)));
    } catch (e) {
      setNote(`Не удалось сохранить: ${(e as Error).message}`);
    }
  };

  return (
    <div className="card">
      <h2>Выгрузить неделю</h2>
      {!file ? (
        <div className="row">
          <button className="btn primary" style={{ flex: 1 }} disabled={!!busy} onClick={() => prepare('docx')}>
            {busy === 'docx' ? 'Готовлю…' : 'Word'}
          </button>
          <button className="btn primary" style={{ flex: 1 }} disabled={!!busy} onClick={() => prepare('pdf')}>
            {busy === 'pdf' ? 'Готовлю…' : 'PDF'}
          </button>
        </div>
      ) : (
        <>
          <p className="small">Готово: {file.name}</p>
          <button className="btn primary" onClick={save}>Сохранить на телефон</button>
          <button className="btn link" onClick={() => { setFile(undefined); setNote(''); }}>Другой формат или заново</button>
        </>
      )}
      {note && <p className="muted small" role="status">{note}</p>}
    </div>
  );
}
