// «Word» → файл готовится → «Поделиться» / «Сохранить».
import { useState } from 'react';
import type { DiaryStore } from '../lib/db';
import { exportBaseName } from '../lib/dates';
import { buildDocx, DOCX_MIME } from '../lib/exportDocx';
import { canShareFile, saveFile, shareFile } from '../lib/share';

export function ExportPanel({ store, weekDate }: { store: DiaryStore; weekDate: string }) {
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const prepareWord = async () => {
    setBusy(true); setNote('');
    try {
      const blob = await buildDocx(await store.exportWeek(weekDate));
      setFile(new File([blob], `${exportBaseName(weekDate)}.docx`, { type: DOCX_MIME }));
    } catch (e) {
      setNote(`Не получилось подготовить файл: ${(e as Error).message}`);
    } finally {
      setBusy(false);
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

  return (
    <div className="card">
      <h2>Выгрузить неделю</h2>
      {!file ? (
        <div className="row">
          <button className="btn primary" style={{ flex: 1 }} disabled={busy} onClick={prepareWord}>
            {busy ? 'Готовлю…' : 'Word'}
          </button>
          <button className="btn" style={{ flex: 1 }} disabled title="Скоро">PDF — скоро</button>
        </div>
      ) : (
        <>
          <p className="small">Готово: {file.name}</p>
          <div className="row">
            {canShareFile(file) && <button className="btn primary" style={{ flex: 1 }} onClick={share}>Поделиться</button>}
            <button className={`btn ${canShareFile(file) ? '' : 'primary'}`} style={{ flex: 1 }} onClick={save}>Сохранить</button>
          </div>
          <button className="btn link" onClick={() => { setFile(undefined); setNote(''); }}>Подготовить заново</button>
        </>
      )}
      {note && <p className="muted small" role="status">{note}</p>}
    </div>
  );
}
