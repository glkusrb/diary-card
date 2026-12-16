// Тесты идут в часовом поясе Europe/Belgrade (см. package.json), где есть летнее время.
import { describe, expect, it } from 'vitest';
import {
  addDays, columnIndex, exportBaseName, humanDate, localDateKey, logicalToday,
  weekColumns, weekDays, weekStart, weekEnd,
} from './dates';

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

describe('часовой пояс тестов', () => {
  it('Белград: зимой UTC+1, летом UTC+2', () => {
    expect(at(2026, 1, 15).getTimezoneOffset()).toBe(-60);
    expect(at(2026, 7, 15).getTimezoneOffset()).toBe(-120);
  });
});

describe('неделя с пятницы по четверг', () => {
  it('пример из ТЗ: карточка 11–17.12.2026, «Пт» = 11.12, «Пн» = 14.12', () => {
    const cols = weekColumns('2026-12-16');
    expect(cols[4]).toBe('2026-12-11'); // Пт
    expect(cols[0]).toBe('2026-12-14'); // Пн
    expect(cols).toEqual([
      '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', // Пн–Чт
      '2026-12-11', '2026-12-12', '2026-12-13',               // Пт–Вс — более ранние даты
    ]);
  });

  it('четверг → пятница: новая карточка', () => {
    expect(weekStart('2026-12-17')).toBe('2026-12-11'); // чт — ещё старая
    expect(weekStart('2026-12-18')).toBe('2026-12-18'); // пт — новая
    expect(weekEnd('2026-12-18')).toBe('2026-12-24');
  });

  it('каждый день недели попадает в свою пятницу', () => {
    for (let i = 0; i < 7; i++) expect(weekStart(addDays('2026-12-11', i))).toBe('2026-12-11');
    expect(weekStart('2026-12-10')).toBe('2026-12-04');
  });

  it('порядок заполнения: Пт, Сб, Вс, Пн, Вт, Ср, Чт', () => {
    expect(weekDays('2026-12-13').map(columnIndex)).toEqual([4, 5, 6, 0, 1, 2, 3]);
  });

  it('смена года: неделя 01.01.2027 (пт) и 31.12.2026 (чт)', () => {
    expect(weekStart('2026-12-31')).toBe('2026-12-25');
    expect(weekEnd('2026-12-31')).toBe('2026-12-31');
    expect(weekStart('2027-01-01')).toBe('2027-01-01');
    expect(weekStart('2027-01-03')).toBe('2027-01-01');
    // Неделя, которая сама переходит через год
    expect(weekColumns('2025-12-31')).toEqual([
      '2025-12-29', '2025-12-30', '2025-12-31', '2026-01-01', '2025-12-26', '2025-12-27', '2025-12-28',
    ]);
  });

  it('имя файла выгрузки', () => {
    expect(exportBaseName('2026-12-15')).toBe('Дневниковая карточка 2026-12-11 - 2026-12-17');
  });

  it('подпись пропущенного дня', () => {
    expect(humanDate('2026-12-15')).toBe('вт, 15 декабря');
  });
});

describe('смена дня в 04:00', () => {
  it('запись в 01:30 попадает в прошедший день', () => {
    expect(logicalToday(at(2026, 12, 16, 1, 30))).toBe('2026-12-15');
    expect(logicalToday(at(2026, 12, 16, 3, 59))).toBe('2026-12-15');
    expect(logicalToday(at(2026, 12, 16, 4, 0))).toBe('2026-12-16');
    expect(logicalToday(at(2026, 12, 16, 23, 59))).toBe('2026-12-16');
  });

  it('час смены настраивается', () => {
    expect(logicalToday(at(2026, 12, 16, 1, 30), 0)).toBe('2026-12-16');
    expect(logicalToday(at(2026, 12, 16, 5, 30), 6)).toBe('2026-12-15');
  });

  it('ночь с четверга на пятницу в 01:30 — ещё четверг и старая неделя', () => {
    const d = logicalToday(at(2026, 12, 18, 1, 30));
    expect(d).toBe('2026-12-17');
    expect(weekStart(d)).toBe('2026-12-11');
  });

  it('01:30 в новогоднюю ночь — ещё 31 декабря', () => {
    expect(logicalToday(at(2027, 1, 1, 1, 30))).toBe('2026-12-31');
  });

  it('не используем toISOString: в 00:30 по Белграду в UTC ещё вчера, но дата верная', () => {
    const d = at(2026, 12, 16, 0, 30);
    expect(d.toISOString().slice(0, 10)).toBe('2026-12-15'); // вот почему toISOString опасен
    expect(localDateKey(d)).toBe('2026-12-16');
  });
});

describe('переход на летнее время', () => {
  // 29.03.2026: в 02:00 часы переводят на 03:00. 25.10.2026: в 03:00 — обратно на 02:00.
  it('весной: ночь сокращается, но дни считаются верно', () => {
    expect(logicalToday(at(2026, 3, 29, 1, 30))).toBe('2026-03-28');
    expect(logicalToday(at(2026, 3, 29, 3, 30))).toBe('2026-03-28');
    expect(logicalToday(at(2026, 3, 29, 4, 0))).toBe('2026-03-29');
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
  });

  it('осенью: час повторяется, но дни считаются верно', () => {
    expect(logicalToday(at(2026, 10, 25, 2, 30))).toBe('2026-10-24');
    expect(logicalToday(at(2026, 10, 25, 4, 0))).toBe('2026-10-25');
    expect(addDays('2026-10-24', 1)).toBe('2026-10-25');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
  });

  it('недели вокруг перевода часов', () => {
    expect(weekColumns('2026-03-29')).toEqual([
      '2026-03-30', '2026-03-31', '2026-04-01', '2026-04-02', '2026-03-27', '2026-03-28', '2026-03-29',
    ]);
    expect(weekStart('2026-10-25')).toBe('2026-10-23');
    expect(weekStart('2026-10-29')).toBe('2026-10-23');
    expect(weekStart('2026-10-30')).toBe('2026-10-30');
  });
});
