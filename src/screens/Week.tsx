// «Неделя»: таблица как в бланке. Столбцы Пн…Вс, Пт (день начала) выделен жёлтым.
import { useCallback, useEffect, useState } from 'react';
import type { DiaryStore, WeekData } from '../lib/db';
import { COLUMN_TITLES, WEEK_START_COLUMN, addDays, humanDate, shortDate, weekEnd, weekStart } from '../lib/dates';
import { SCORE_TEXT, SECTIONS, scoreAllowsSkills } from '../lib/skills';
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

  // Навык отмечают в день без оценки 4–7: сначала спрашиваем оценку
  const [ask, setAsk] = useState<{ date: string; skill: string; title: string }>();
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

  // Галочка навыка прямо в таблице. Навыки бывают только при оценке 4–7.
  const toggleSkill = async (i: number, skill: string, title: string) => {
    const d = w.columns[i];
    const e = w.entries[i];
    if (!e || !scoreAllowsSkills(e.score)) { setAsk({ date: d, skill, title }); return; }
    const skills = e.skills.includes(skill) ? e.skills.filter(s => s !== skill) : [...e.skills, skill];
    await store.saveDay(d, e.score, skills);
    await load();
  };
  const answerScore = async (score: number) => {
    if (!ask) return;
    const e = await store.getDay(ask.date);
    await store.saveDay(ask.date, score, [...(e?.skills ?? []), ask.skill]);
    setAsk(undefined);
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
              <th className="name"><span className="muted small">Галочки ставятся нажатием, день — по дате</span></th>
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
                    {w.entries.map((e, i) => {
                      const d = w.columns[i];
                      const on = !!e?.skills.includes(sk.id);
                      return (
                        <td key={i} className={`day skill-cell ${i === WEEK_START_COLUMN ? 'start-day' : ''} ${future(d) ? 'future' : ''}`}>
                          <button disabled={future(d)} aria-pressed={on}
                            aria-label={`${sk.bold} ${COLUMN_TITLES[i]} ${shortDate(d)}`}
                            onClick={() => toggleSkill(i, sk.id, `${sk.bold}${sk.rest}`)}>
                            {on ? <Tick /> : ''}
                          </button>
                        </td>
                      );
                    })}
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
        Нажатие на клетку в этой строке ставит или снимает ✓ вручную.
        Галочку навыка тоже можно поставить или снять прямо в таблице.</p>

      {ask && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Оценка за день" onClick={() => setAsk(undefined)}>
          <div className="card modal" onClick={e => e.stopPropagation()}>
            <h2>Какая оценка за {humanDate(ask.date)}?</h2>
            <p className="small">Навыки отмечаются при оценке от 4 до 7. Выберите оценку — и навык
              «{ask.title}» будет отмечен.</p>
            <div className="stack">
              {[4, 5, 6, 7].map(n => (
                <button key={n} className="btn score-pick" onClick={() => answerScore(n)} aria-label={`Оценка ${n}`}>
                  <b>{n}</b> <span className="small">{SCORE_TEXT[n]}</span>
                </button>
              ))}
              <button className="btn link" onClick={() => setAsk(undefined)}>Отмена</button>
            </div>
          </div>
        </div>
      )}

      {/* после любой правки готовый файл сбрасывается, чтобы не выгрузить старые данные */}
      <ExportPanel key={`${start}-${JSON.stringify(w)}`} store={store} weekDate={start} />
    </>
  );
}
