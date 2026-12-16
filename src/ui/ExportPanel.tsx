// «Word» / «PDF» → файл готовится → «Поделиться» / «Сохранить».
// navigator.share() вызывается прямо из нажатия, поэтому файл готовится заранее.
import { useState } from 'react';
import type { DiaryStore } from '../lib/db';
import { exportBaseName } from '../lib/dates';
import { buildDocx, DOCX_MIME } from '../lib/exportDocx';
import { buildPdfBlob } from '../lib/exportPdf';
import { canShareFile, saveFile, shareFile } from '../lib/share';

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

  const share = async () => {
    if (!file) return;
    try {
      if (!(await shareFile(file))) {
        saveFile(file);
        setNote('Этот телефон не может отправить такой файл напрямую. Файл сохранён в «Загрузки» — отправьте его оттуда.');
      }
    } catch (e) {
      setNote(`Не удалось поделиться: ${(e as Error).message}`);
    }
  };

  const save = () => {
    if (!file) return;
    saveFile(file);
    setNote('Файл сохранён в «Загрузки» (на iPhone — в приложении «Файлы»).');
  };

  const shareable = file ? canShareFile(file) : false;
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
          <div className="row">
            {shareable && <button className="btn primary" style={{ flex: 1 }} onClick={share}>Поделиться</button>}
            <button className={`btn ${shareable ? '' : 'primary'}`} style={{ flex: 1 }} onClick={save}>Сохранить</button>
          </div>
          <button className="btn link" onClick={() => { setFile(undefined); setNote(''); }}>Другой формат или заново</button>
        </>
      )}
      {note && <p className="muted small" role="status">{note}</p>}
    </div>
  );
}
