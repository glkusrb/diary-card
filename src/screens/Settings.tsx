// «Настройки»: имя, изученные навыки, час смены дня, резервная копия и восстановление.
import { useEffect, useRef, useState } from 'react';
import { describeBackup, type DiaryStore, type Settings as S } from '../lib/db';
import { canShareFile, saveFile, shareFile } from '../lib/share';
import { localDateKey } from '../lib/dates';
import { isIos } from '../lib/install';
import { Confirm } from '../ui/Modal';
import { HOME } from '../lib/nav';
import { SkillPicker } from './Setup';

type Props = { store: DiaryStore; settings: S; onSaved: (s: S) => void };
type Pending = { raw: unknown; info: ReturnType<typeof describeBackup>; now: { days: number; weeks: number } };

const fmtDate = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
};

export function Settings({ store, settings, onSaved }: Props) {
  const [name, setName] = useState(settings.name);
  const [learned, setLearned] = useState(settings.learnedSkills);
  const [hour, setHour] = useState(settings.dayRolloverHour);
  const [savedNote, setSavedNote] = useState('');
  const [last, setLast] = useState<string>();
  const [file, setFile] = useState<File>();
  const [note, setNote] = useState('');
  const [pending, setPending] = useState<Pending>();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { store.lastBackupAt().then(setLast); }, [store]);

  const dirty = name.trim() !== settings.name || hour !== settings.dayRolloverHour
    || learned.length !== settings.learnedSkills.length || learned.some(id => !settings.learnedSkills.includes(id));

  const save = async () => {
    const next = { ...settings, name: name.trim(), learnedSkills: learned, dayRolloverHour: hour };
    await store.saveSettings(next);
    onSaved((await store.getSettings())!);
    setSavedNote('Сохранено');
  };

  // Копия: сначала готовим файл, потом «Поделиться» / «Сохранить» прямо из нажатия
  const prepareBackup = async () => {
    const data = await store.backup();
    const text = JSON.stringify(data, null, 1);
    setFile(new File([text], `Резервная копия карточки ${localDateKey(new Date())}.json`, { type: 'application/json' }));
    setNote('');
  };
  const done = async (msg: string) => {
    await store.markBackupDone();
    setLast(await store.lastBackupAt());
    setNote(msg);
  };
  const shareBackup = async () => {
    if (!file) return;
    try {
      if (await shareFile(file)) await done('Копия отправлена. Сохраните её там, где она не потеряется: в «Избранное» Telegram, в облако или себе на почту.');
      else { saveFile(file); await done('Копия сохранена в «Загрузки».'); }
    } catch (e) {
      setNote(`Не удалось поделиться: ${(e as Error).message}`);
    }
  };
  const saveBackup = async () => {
    if (!file) return;
    saveFile(file);
    await done(`Копия сохранена в «Загрузки»${isIos() ? ' (на iPhone — в приложении «Файлы»)' : ''}.`);
  };

  const pickFile = async (f?: File) => {
    if (!f) return;
    setNote('');
    try {
      const raw = JSON.parse(await f.text());
      setPending({ raw, info: describeBackup(raw), now: await store.counts() });
    } catch (e) {
      setNote(e instanceof SyntaxError ? 'Это не файл резервной копии.' : (e as Error).message);
    } finally {
      if (input.current) input.current.value = '';
    }
  };
  const restore = async () => {
    if (!pending) return;
    await store.restore(pending.raw);
    history.replaceState({ s: HOME }, ''); // после восстановления — на «Сегодня»
    location.reload();
  };

  return (
    <>
      <h1>Настройки</h1>

      <div className="card">
        <label className="field">
          <span>Как подписать карточку</span>
          <input type="text" value={name} onChange={e => { setName(e.target.value); setSavedNote(''); }}
            placeholder="ФИО, инициалы или ник" autoComplete="off" />
        </label>
        <label className="field">
          <span>Когда начинается новый день</span>
          <select value={hour} onChange={e => { setHour(Number(e.target.value)); setSavedNote(''); }}
            style={{ minHeight: 48, fontSize: 16, padding: '8px 10px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--text)' }}>
            {Array.from({ length: 13 }, (_, h) => (
              <option key={h} value={h}>{String(h).padStart(2, '0')}:00{h === 0 ? ' (в полночь)' : ''}{h === 4 ? ' (обычно)' : ''}</option>
            ))}
          </select>
          <span className="muted small">До этого часа запись идёт в прошедший день — удобно после вечерней смены.
            Отметка «Дневник заполнен сегодня» считается так же.</span>
        </label>
      </div>

      <h2>Изученные навыки</h2>
      <p className="muted small">В опросе будут только они. Если снять навык, старые отметки в карточках останутся.</p>
      <SkillPicker value={learned} onChange={v => { setLearned(v); setSavedNote(''); }} />
      <button className="btn primary big" disabled={!dirty || !name.trim()} onClick={save}>
        {savedNote && !dirty ? savedNote : 'Сохранить изменения'}
      </button>

      <div className="card" id="backup">
        <h2>Резервная копия</h2>
        <p>Записи хранятся только на этом телефоне. <b>Если удалить приложение или очистить данные браузера,
          записи удалятся.</b> Копия — один файл со всеми записями: с ним можно восстановить данные
          или перенести их на другой телефон.</p>
        <p className="muted small">{last ? `Последняя копия: ${fmtDate(last)}.` : 'Копию ещё не делали.'}</p>
        {!file ? (
          <button className="btn primary" onClick={prepareBackup}>Сделать копию</button>
        ) : (
          <>
            <p className="small">Готово: {file.name}</p>
            <div className="row">
              {canShareFile(file) && <button className="btn primary" style={{ flex: 1 }} onClick={shareBackup}>Поделиться</button>}
              <button className={`btn ${canShareFile(file) ? '' : 'primary'}`} style={{ flex: 1 }} onClick={saveBackup}>Сохранить</button>
            </div>
          </>
        )}
        <button className="btn" onClick={() => input.current?.click()}>Восстановить из копии</button>
        <input ref={input} type="file" accept=".json,application/json" hidden data-testid="restore-input"
          onChange={e => pickFile(e.target.files?.[0])} />
        {note && <p className="muted small" role="status">{note}</p>}
      </div>

      {pending && (
        <Confirm title="Заменить записи копией?" yes="Заменить" no="Отмена"
          onYes={restore} onNo={() => setPending(undefined)}>
          <p>Сейчас на телефоне записей: {pending.now.days} (недель: {pending.now.weeks}).
            {pending.now.days > 0 && ' Они будут удалены и заменены копией.'}</p>
          <p>В копии{pending.info.exportedAt ? ` от ${fmtDate(pending.info.exportedAt)}` : ''}
            {pending.info.name ? ` (${pending.info.name})` : ''} записей: {pending.info.days} (недель: {pending.info.weeks}).
            Настройки тоже возьмутся из копии.</p>
        </Confirm>
      )}
    </>
  );
}
