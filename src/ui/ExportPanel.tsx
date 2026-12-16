// «Word» / «PDF» → файл готовится → «Сохранить на телефон».
// На iPhone сохранение идёт через системное окно, его можно открыть только прямо из нажатия,
// поэтому файл готовится заранее.
import { useEffect, useState } from 'react';
import type { DiaryStore, WeekNote } from '../lib/db';
import { exportBaseName } from '../lib/dates';
import { buildDocx, DOCX_MIME } from '../lib/exportDocx';
import { buildPdfBlob } from '../lib/exportPdf';
import { saveToPhone, savedMessage } from '../lib/share';

type Kind = 'docx' | 'pdf';

export function ExportPanel({ store, weekDate }: { store: DiaryStore; weekDate: string }) {
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState<Kind>();
  const [note, setNote] = useState('');
  const [notes, setNotes] = useState<WeekNote[]>([]);
  const [withNotes, setWithNotes] = useState(false); // каждый раз спрашиваем, по умолчанию — без заметок
  useEffect(() => { store.weekNotes(weekDate).then(setNotes); }, [store, weekDate]);

  const prepare = async (kind: Kind) => {
    setBusy(kind); setNote('');
    try {
      const week = await store.exportWeek(weekDate);
      const base = exportBaseName(weekDate);
      const extra = withNotes ? notes : [];
      const blob = kind === 'docx' ? await buildDocx(week, extra) : await buildPdfBlob(week, base, extra);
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
      {!file && notes.length > 0 && (
        <label className="check" style={{ borderTop: 'none', padding: '4px 0' }}>
          <input type="checkbox" checked={withNotes} onChange={e => setWithNotes(e.target.checked)} />
          <span>Добавить заметки отдельной страницей <span className="muted small">(дней с заметкой: {notes.length})</span></span>
        </label>
      )}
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
          <p className="small">Готово: {file.name}{withNotes ? ' — с заметками' : ''}</p>
          <button className="btn primary" onClick={save}>Сохранить на телефон</button>
          <button className="btn link" onClick={() => { setFile(undefined); setNote(''); }}>Другой формат или заново</button>
        </>
      )}
      {note && <p className="muted small" role="status">{note}</p>}
    </div>
  );
}
