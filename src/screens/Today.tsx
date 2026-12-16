// «Сегодня»: кнопка «Заполнить день» или итог дня, ниже — пропущенные дни недели.
import { useEffect, useState } from 'react';
import type { DayEntry, DiaryStore } from '../lib/db';
import { humanDate, shortDate, weekEnd, weekStart } from '../lib/dates';
import { SCORE_TEXT, skillById } from '../lib/skills';

export function DaySummary({ entry }: { entry: DayEntry }) {
  return (
    <div className="stack">
      <p><b style={{ fontSize: 22 }}>{entry.score}</b> — {SCORE_TEXT[entry.score]}</p>
      {entry.skills.length > 0 && (
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          {entry.skills.map(id => { const sk = skillById(id)!; return <li key={id}><b>{sk.bold}</b>{sk.rest}</li>; })}
        </ul>
      )}
      {entry.note && <p className="note-text muted">«{entry.note}»</p>}
    </div>
  );
}

type State = { entry?: DayEntry; hasDraft: boolean; remind: boolean; missing: string[]; drafts: { date: string; edit: boolean }[] };

export function Today({ store, today, onOpen, onBackup }: {
  store: DiaryStore; today: string; onOpen: (date: string) => void; onBackup: () => void;
}) {
  const [s, setS] = useState<State>();

  useEffect(() => {
    let alive = true;
    (async () => {
      const entry = await store.getDay(today);
      const hasDraft = !!(await store.getDraft(today));
      // Начатые дни (кроме сегодняшнего — он на главной кнопке) показываем отдельно
      const drafts = await Promise.all((await store.listDrafts())
        .filter(d => d.date !== today && d.date <= today)
        .map(async d => ({ date: d.date, edit: !!(await store.getDay(d.date)) })));
      const started = new Set(drafts.map(d => d.date));
      const missing = (await store.missingDays(today)).filter(d => d !== today && !started.has(d));
      const remind = await store.needsBackupReminder();
      if (alive) setS({ entry, hasDraft, missing, drafts, remind });
    })();
    return () => { alive = false; };
  }, [store, today]);

  if (!s) return null;
  return (
    <>
      <div>
        <p className="muted small">Карточка {shortDate(weekStart(today))} – {shortDate(weekEnd(today))}</p>
        <h1>Сегодня, {humanDate(today)}</h1>
      </div>

      {s.entry ? (
        <div className="card">
          <DaySummary entry={s.entry} />
          {s.hasDraft && <p className="badge">Есть несохранённая правка</p>}
          <button className="btn" onClick={() => onOpen(today)}>{s.hasDraft ? 'Продолжить правку' : 'Изменить'}</button>
        </div>
      ) : (
        <button className="btn primary big" onClick={() => onOpen(today)}>
          {s.hasDraft ? 'Продолжить заполнение' : 'Заполнить день'}
        </button>
      )}

      {s.drafts.length > 0 && (
        <div className="card">
          <h2>Начато, но не сохранено</h2>
          <div className="list">
            {s.drafts.map(d => (
              <div className="list-item" key={d.date}>
                <span>{d.edit ? 'Правка' : 'Заполнение'}: {humanDate(d.date)}</span>
                <button className="btn link" onClick={() => onOpen(d.date)}>Продолжить</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {s.missing.length > 0 && (
        <div className="card">
          <h2>Можно заполнить позже</h2>
          <div className="list">
            {s.missing.map(date => (
              <div className="list-item" key={date}>
                <span>Не заполнено: {humanDate(date)}</span>
                <button className="btn link" onClick={() => onOpen(date)}>Заполнить</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {s.remind && (
        <div className="card soft">
          <p>Резервной копии не было больше 30 дней. Записи хранятся только на этом телефоне —
            копия поможет их не потерять.</p>
          <button className="btn" onClick={onBackup}>Сделать копию</button>
        </div>
      )}
    </>
  );
}
