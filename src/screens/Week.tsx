// «Неделя»: таблица как в бланке. Столбцы Пн…Вс, Пт (день начала) выделен жёлтым.
import { useCallback, useEffect, useState } from 'react';
import type { DiaryStore, WeekData } from '../lib/db';
import { COLUMN_TITLES, WEEK_START_COLUMN, addDays, humanDate, shortDate, weekEnd, weekStart } from '../lib/dates';
import { SECTIONS } from '../lib/skills';
import { ExportPanel } from '../ui/ExportPanel';

type Props = {
  store: DiaryStore; today: string; weekDate: string; learned: string[];
  onOpen: (date: string) => void; onWeek: (date: string) => void;
};

const MODE_KEY = 'week-skill-mode';
const Tick = () => <span className="tick" aria-label="отмечено" />;

export function Week({ store, today, weekDate, learned, onOpen, onWeek }: Props) {
  const [w, setW] = useState<WeekData>();
  const [mode, setMode] = useState<'learned' | 'all'>(() =>
    localStorage.getItem(MODE_KEY) === 'all' ? 'all' : 'learned');

  const load = useCallback(() => store.getWeek(weekDate).then(setW), [store, weekDate]);
  useEffect(() => { load(); }, [load]);

  if (!w) return null;
  const start = weekStart(weekDate);
  const isCurrent = start === weekStart(today);
  const future = (d: string) => d > today;
  const setModeSaved = (m: 'learned' | 'all') => { setMode(m); localStorage.setItem(MODE_KEY, m); };

  const toggleFill = async (i: number) => {
    await store.setFillMark(w.columns[i], !w.marks[i]);
    await load();
  };

  // Ячейка дня: нажатие открывает этот день для правки (будущие — недоступны)
  const dayCell = (i: number, content: React.ReactNode, cls = '', label?: string) => {
    const d = w.columns[i];
    const classes = ['day', cls, i === WEEK_START_COLUMN ? 'start-day' : '', future(d) ? 'future' : ''];
    return (
      <td key={i} className={classes.join(' ')}>
        <button disabled={future(d)} onClick={() => onOpen(d)} aria-label={label}>{content}</button>
      </td>
    );
  };

  const ticked = new Set(w.entries.flatMap(e => e?.skills ?? []));
  const visible = (id: string) => mode === 'all' || learned.includes(id) || ticked.has(id);

  return (
    <>
      <div className="row between">
        <button className="btn link" onClick={() => onWeek(addDays(start, -7))} aria-label="Предыдущая неделя">‹</button>
        <div style={{ textAlign: 'center' }}>
          <h1 style={{ fontSize: 21 }}>{shortDate(start)} – {shortDate(weekEnd(start))}</h1>
          <p className="muted small">{isCurrent ? 'Текущая карточка' : `${start.slice(0, 4)} год`}</p>
        </div>
        <button className="btn link" disabled={isCurrent} onClick={() => onWeek(addDays(start, 7))}
          aria-label="Следующая неделя" style={{ visibility: isCurrent ? 'hidden' : 'visible' }}>›</button>
      </div>

      <div className="row between">
        <div className="seg" role="group" aria-label="Какие навыки показывать">
          <button className={mode === 'learned' ? 'on' : ''} onClick={() => setModeSaved('learned')}>Только изученные</button>
          <button className={mode === 'all' ? 'on' : ''} onClick={() => setModeSaved('all')}>Все навыки</button>
        </div>
      </div>

      <div className="table-wrap" data-testid="week-table">
        <table className="week">
          <thead>
            <tr>
              <th className="name"><span className="muted small">Нажмите на день, чтобы изменить</span></th>
              {w.columns.map((d, i) => (
                <th key={d} className={`day ${i === WEEK_START_COLUMN ? 'start-day' : ''} ${d === today ? 'is-today' : ''}`}>
                  <button disabled={future(d)} onClick={() => onOpen(d)} aria-label={`Открыть ${COLUMN_TITLES[i]} ${shortDate(d)}`}>
                    {COLUMN_TITLES[i]}<small>{shortDate(d)}</small>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="bold-row" data-row="score">
              <th className="name" scope="row">Использованные навыки (0–7)</th>
              {w.entries.map((e, i) => dayCell(i, e ? <span className="score">{e.score}</span> : '', '',
                `${COLUMN_TITLES[i]}: ${e ? `оценка ${e.score}` : 'не заполнено'}`))}
            </tr>
            <tr className="bold-row" data-row="diary">
              <th className="name" scope="row">Дневник заполнен сегодня</th>
              {w.marks.map((on, i) => {
                const d = w.columns[i];
                return (
                  <td key={i} className={`day fill-${on ? 'on' : 'off'} ${i === WEEK_START_COLUMN ? 'start-day' : ''} ${future(d) ? 'future' : ''}`}>
                    <button disabled={future(d)} onClick={() => toggleFill(i)} aria-pressed={on}
                      aria-label={`Дневник заполнен ${COLUMN_TITLES[i]} ${shortDate(d)}`}>
                      {on ? <Tick /> : ''}
                    </button>
                  </td>
                );
              })}
            </tr>
            {SECTIONS.map(sec => {
              const rows = sec.skills.filter(sk => visible(sk.id));
              if (!rows.length) return null;
              return [
                <tr key={sec.id} className="section">
                  <td colSpan={8}><span style={{ background: sec.color }}>{sec.title}</span></td>
                </tr>,
                ...rows.map(sk => (
                  <tr key={sk.id} data-row={sk.id}>
                    <th className="name" scope="row"><b>{sk.bold}</b>{sk.rest}</th>
                    {w.entries.map((e, i) => dayCell(i, e?.skills.includes(sk.id) ? <Tick /> : '', '',
                      `${sk.bold} ${COLUMN_TITLES[i]}`))}
                  </tr>
                )),
              ];
            })}
          </tbody>
        </table>
      </div>

      {(() => {
        const notes = w.entries.map((e, i) => ({ e, i })).filter(x => x.e?.note)
          .sort((a, b) => a.e!.date.localeCompare(b.e!.date));
        if (!notes.length) return null;
        return (
          <div className="card">
            <h2>Заметки недели</h2>
            <div className="list">
              {notes.map(({ e }) => (
                <button key={e!.date} className="list-item note-row" onClick={() => onOpen(e!.date)}>
                  <span className="muted small">{humanDate(e!.date)}</span>
                  <span className="note-text">{e!.note}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })()}

      <p className="muted small">«Дневник заполнен сегодня» ставится сам в день, когда вы заполняли карточку.
        Нажатие на клетку в этой строке ставит или снимает ✓ вручную.</p>

      {/* после любой правки готовый файл сбрасывается, чтобы не выгрузить старые данные */}
      <ExportPanel key={`${start}-${JSON.stringify(w)}`} store={store} weekDate={start} />
    </>
  );
}
