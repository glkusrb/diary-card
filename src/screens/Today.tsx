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
    </div>
  );
}

type State = { entry?: DayEntry; hasDraft: boolean; remind: boolean; missing: { date: string; hasDraft: boolean }[] };

export function Today({ store, today, onOpen, onBackup }: {
  store: DiaryStore; today: string; onOpen: (date: string) => void; onBackup: () => void;
}) {
  const [s, setS] = useState<State>();

  useEffect(() => {
    let alive = true;
    (async () => {
      const entry = await store.getDay(today);
      const hasDraft = !!(await store.getDraft(today));
      const missing = await Promise.all((await store.missingDays(today))
        .filter(d => d !== today)
        .map(async date => ({ date, hasDraft: !!(await store.getDraft(date)) })));
      const remind = await store.needsBackupReminder();
      if (alive) setS({ entry, hasDraft, missing, remind });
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
          <button className="btn" onClick={() => onOpen(today)}>Изменить</button>
        </div>
      ) : (
        <button className="btn primary big" onClick={() => onOpen(today)}>
          {s.hasDraft ? 'Продолжить заполнение' : 'Заполнить день'}
        </button>
      )}

      {s.missing.length > 0 && (
        <div className="card">
          <h2>Можно заполнить позже</h2>
          <div className="list">
            {s.missing.map(m => (
              <div className="list-item" key={m.date}>
                <span>Не заполнено: {humanDate(m.date)}</span>
                <button className="btn link" onClick={() => onOpen(m.date)}>
                  {m.hasDraft ? 'Продолжить' : 'Заполнить'}
                </button>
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
