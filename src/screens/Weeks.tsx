// «Все недели»: карточки от новых к старым — даты, сколько дней заполнено, оценки по дням.
import { useEffect, useState } from 'react';
import type { DiaryStore, WeekData } from '../lib/db';
import { SHORT_DAY, columnIndex, shortDate, weekDays, weekEnd, weekStart } from '../lib/dates';

export function Weeks({ store, today, onOpenWeek }: {
  store: DiaryStore; today: string; onOpenWeek: (date: string) => void;
}) {
  const [weeks, setWeeks] = useState<WeekData[]>();

  useEffect(() => {
    (async () => {
      const starts = [...new Set([weekStart(today), ...(await store.listWeeks())])].sort().reverse();
      setWeeks(await Promise.all(starts.map(s => store.getWeek(s))));
    })();
  }, [store, today]);

  if (!weeks) return null;
  return (
    <>
      <h1>Все недели</h1>
      <div className="stack">
        {weeks.map(w => {
          const filled = w.entries.filter(Boolean).length;
          return (
            <button key={w.start} className="card" style={{ textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit' }}
              onClick={() => onOpenWeek(w.start)} aria-label={`Неделя ${shortDate(w.start)} – ${shortDate(weekEnd(w.start))}`}>
              <div className="row between">
                <h2>{shortDate(w.start)} – {shortDate(weekEnd(w.start))}.{w.start.slice(0, 4)}</h2>
                <span className="muted small">{w.start === weekStart(today) ? 'текущая' : ''}</span>
              </div>
              <p className="muted small">Заполнено дней: {filled} из 7</p>
              {/* по порядку заполнения: пт → чт */}
              <div className="mini-scores">
                {weekDays(w.start).map(d => {
                  const e = w.entries[columnIndex(d)];
                  return (
                    <div key={d}>
                      <small>{SHORT_DAY[columnIndex(d)]}</small>
                      <b>{e ? e.score : '·'}</b>
                    </div>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>
      <p className="muted small">Нажмите на неделю, чтобы открыть таблицу, исправить или выгрузить её.</p>
    </>
  );
}
