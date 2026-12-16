// «Статистика»: что было за период. Только факты, без оценок и «серий».
import { useEffect, useState } from 'react';
import type { DayEntry, DiaryStore } from '../lib/db';
import { humanDate } from '../lib/dates';
import { SCORE_TEXT, skillById } from '../lib/skills';
import { PERIODS, computeStats, periodStart, type Period } from '../lib/stats';

const KEY = 'stats-period';

/** 1 день, 2 дня, 5 дней, 21 день */
export function plural(n: number, one: string, few: string, many: string) {
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
  return many;
}

export function Stats({ store, today }: { store: DiaryStore; today: string }) {
  const [days, setDays] = useState<DayEntry[]>();
  const [period, setPeriod] = useState<Period>(() => (localStorage.getItem(KEY) as Period) || 'weeks4');
  useEffect(() => { store.allDays().then(setDays); }, [store]);
  if (!days) return null;

  const choose = (p: Period) => { setPeriod(p); localStorage.setItem(KEY, p); };
  const from = periodStart(period, today, days);
  const s = from ? computeStats(days, from, today) : undefined;
  const maxScore = Math.max(1, ...(s?.scores ?? []));
  const maxSection = Math.max(1, ...(s?.sections.map(x => x.count) ?? []));

  return (
    <>
      <h1>Статистика</h1>
      <div className="seg" role="group" aria-label="Период" style={{ alignSelf: 'flex-start' }}>
        {PERIODS.map(p => (
          <button key={p.id} className={period === p.id ? 'on' : ''} aria-pressed={period === p.id}
            onClick={() => choose(p.id)}>{p.title}</button>
        ))}
      </div>

      {!s || s.filled === 0 ? (
        <div className="card"><p className="muted">За этот период записей пока нет.</p></div>
      ) : (
        <>
          <div className="card">
            <p className="muted small">С {humanDate(s.from)} по {humanDate(s.to)}</p>
            <div className="stat-pair">
              <div><b>{s.filled}</b><span>{plural(s.filled, 'день заполнен', 'дня заполнено', 'дней заполнено')} из {s.total}</span></div>
              <div><b>{s.average!.toFixed(1).replace('.', ',')}</b><span>средняя оценка</span></div>
            </div>
          </div>

          <div className="card">
            <h2>Оценки</h2>
            <div className="bars">
              {s.scores.map((n, score) => (
                <div className="bar-row" key={score} title={SCORE_TEXT[score]} aria-label={`Оценка ${score}: ${n} дн.`}>
                  <span className="bar-label num">{score}</span>
                  <span className="bar"><span style={{ width: `${(n / maxScore) * 100}%` }} /></span>
                  <span className="bar-count">{n}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h2>Разделы</h2>
            <p className="muted small">Сколько раз отмечали навыки каждого раздела</p>
            <div className="bars">
              {s.sections.map(sec => (
                <div className="sec-row" key={sec.id} aria-label={`${sec.title}: ${sec.count}`}>
                  <div className="row between">
                    <span className="section-tag" style={{ background: sec.color, fontSize: 13 }}>{sec.short}</span>
                    <span className="bar-count">{sec.count}</span>
                  </div>
                  <span className="bar"><span style={{ width: `${(sec.count / maxSection) * 100}%` }} /></span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h2>Навыки</h2>
            {s.skills.length ? (
              <div className="list">
                {s.skills.map(({ id, count }) => {
                  const sk = skillById(id)!;
                  return (
                    <div className="list-item" key={id} style={{ alignItems: 'flex-start', padding: '8px 0' }}>
                      <span><b>{sk.bold}</b>{sk.rest}</span>
                      <span className="bar-count" style={{ whiteSpace: 'nowrap' }}>{count} {plural(count, 'день', 'дня', 'дней')}</span>
                    </div>
                  );
                })}
              </div>
            ) : <p className="muted">Навыки за этот период не отмечены.</p>}
          </div>
        </>
      )}
    </>
  );
}
