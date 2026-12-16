import { describe, expect, it } from 'vitest';
import type { DayEntry } from './db';
import { computeStats, periodStart } from './stats';

const day = (date: string, score: number, skills: string[] = []): DayEntry =>
  ({ date, score: score as DayEntry['score'], skills, createdAt: '', updatedAt: '' });

describe('статистика', () => {
  it('период — целые карточки с пятницы', () => {
    expect(periodStart('weeks4', '2026-12-16', [])).toBe('2026-11-20');   // 4 карточки: 20.11 … 17.12
    expect(periodStart('months3', '2026-12-16', [])).toBe('2026-09-18');  // 13 карточек
    expect(periodStart('all', '2026-12-16', [day('2026-10-07', 3)])).toBe('2026-10-02');
    expect(periodStart('all', '2026-12-16', [])).toBeUndefined();
  });

  it('считает дни, оценки, разделы и навыки только внутри периода', () => {
    const days = [
      day('2026-11-19', 7, ['observe']),             // до периода
      day('2026-12-11', 5, ['observe', 'wise_mind']),
      day('2026-12-12', 0),
      day('2026-12-15', 6, ['observe', 'stop']),
    ];
    const s = computeStats(days, '2026-11-20', '2026-12-16');
    expect(s.filled).toBe(3);
    expect(s.total).toBe(27);
    expect(s.average).toBeCloseTo(11 / 3);
    expect(s.scores).toEqual([1, 0, 0, 0, 0, 1, 1, 0]);
    expect(s.skills).toEqual([{ id: 'observe', count: 2 }, { id: 'wise_mind', count: 1 }, { id: 'stop', count: 1 }]);
    expect(s.sections.map(x => x.count)).toEqual([3, 1, 0, 0]);
  });

  it('пустой период', () => {
    const s = computeStats([], '2026-12-11', '2026-12-16');
    expect(s.filled).toBe(0);
    expect(s.average).toBeNull();
    expect(s.skills).toEqual([]);
  });
});
