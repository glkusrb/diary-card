// Статистика за период: только факты (сколько дней, какие оценки, какие навыки), без оценок «успешности».
import type { DayEntry } from './db';
import { addDays, weekStart, type DateKey } from './dates';
import { SECTIONS, SKILL_IDS, sectionOf } from './skills';

export type Period = 'weeks4' | 'months3' | 'all';
export const PERIODS: { id: Period; title: string }[] = [
  { id: 'weeks4', title: '4 недели' },
  { id: 'months3', title: '3 месяца' },
  { id: 'all', title: 'Всё время' },
];

/** Начало периода: целые карточки (с пятницы). 4 недели — текущая и 3 прошлые, 3 месяца — 13 карточек. */
export function periodStart(period: Period, today: DateKey, days: DayEntry[]): DateKey | undefined {
  if (period === 'all') {
    const first = days.map(d => d.date).filter(d => d <= today).sort()[0];
    return first ? weekStart(first) : undefined;
  }
  return addDays(weekStart(today), -7 * ((period === 'weeks4' ? 4 : 13) - 1));
}

export type Stats = {
  from: DateKey; to: DateKey;
  filled: number;               // заполненных дней
  total: number;                // дней в периоде по сегодня
  average: number | null;       // средняя оценка
  scores: number[];             // сколько дней была каждая оценка 0–7
  sections: { id: string; title: string; short: string; color: string; count: number }[]; // отметок навыков по разделам
  skills: { id: string; count: number }[];   // дней с навыком, от частых к редким
};

const daysBetween = (a: DateKey, b: DateKey) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000) + 1;

export function computeStats(all: DayEntry[], from: DateKey, to: DateKey): Stats {
  const days = all.filter(d => d.date >= from && d.date <= to);
  const scores = Array(8).fill(0);
  const perSkill = new Map<string, number>();
  for (const d of days) {
    scores[d.score]++;
    for (const id of new Set(d.skills)) perSkill.set(id, (perSkill.get(id) ?? 0) + 1);
  }
  const sections = SECTIONS.map(sec => ({
    id: sec.id, title: sec.title, short: sec.short, color: sec.color,
    count: [...perSkill].filter(([id]) => sectionOf(id)?.id === sec.id).reduce((n, [, c]) => n + c, 0),
  }));
  const skills = [...perSkill]
    .filter(([id]) => SKILL_IDS.includes(id))
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count || SKILL_IDS.indexOf(a.id) - SKILL_IDS.indexOf(b.id));
  return {
    from, to,
    filled: days.length,
    total: daysBetween(from, to),
    average: days.length ? days.reduce((n, d) => n + d.score, 0) / days.length : null,
    scores, sections, skills,
  };
}
