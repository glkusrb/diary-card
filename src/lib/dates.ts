// Даты хранятся строкой локальной даты 'YYYY-MM-DD'.
// Арифметика по дням идёт в UTC над «голой» датой: так переход на летнее время
// и часовой пояс не сдвигают день. toISOString() от локального времени не используем.

export type DateKey = string;

export const DEFAULT_ROLLOVER_HOUR = 4;
/** Пятница: неделя карточки идёт с пятницы по четверг. */
export const WEEK_START_DOW = 5;
/** Индекс пятницы в столбцах бланка (0 = Пн … 6 = Вс). */
export const WEEK_START_COLUMN = 4;

const pad = (n: number) => String(n).padStart(2, '0');

/** Календарная дата по местному времени устройства. */
export function localDateKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * «Сегодня» для карточки: до часа смены дня (по умолчанию 04:00) ещё идёт вчерашний день.
 * Запись в 01:30 после вечерней смены попадает в прошедший день.
 */
export function logicalToday(now: Date, rolloverHour = DEFAULT_ROLLOVER_HOUR): DateKey {
  if (now.getHours() < rolloverHour) {
    // new Date(y, m, d - 1) сам переносит месяц и год
    return localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  }
  return localDateKey(now);
}

function parse(key: DateKey): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) throw new Error(`Неверная дата: ${key}`);
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
}

function format(d: Date): DateKey {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(key: DateKey, days: number): DateKey {
  const d = parse(key);
  d.setUTCDate(d.getUTCDate() + days);
  return format(d);
}

/** День недели: 0 = Вс … 6 = Сб (как у Date). */
export function dayOfWeek(key: DateKey): number {
  return parse(key).getUTCDay();
}

/** Столбец бланка: 0 = Пн … 6 = Вс. */
export function columnIndex(key: DateKey): number {
  return (dayOfWeek(key) + 6) % 7;
}

/** Начало недели карточки: ближайшая пятница, не позже этого дня. */
export function weekStart(key: DateKey): DateKey {
  return addDays(key, -((dayOfWeek(key) - WEEK_START_DOW + 7) % 7));
}

export function weekEnd(key: DateKey): DateKey {
  return addDays(weekStart(key), 6);
}

/** 7 дней недели в порядке заполнения: Пт, Сб, Вс, Пн, Вт, Ср, Чт. */
export function weekDays(key: DateKey): DateKey[] {
  const start = weekStart(key);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** 7 дней недели в порядке столбцов бланка: Пн … Вс. Пт, Сб, Вс — более ранние даты. */
export function weekColumns(key: DateKey): DateKey[] {
  const cols = new Array<DateKey>(7);
  for (const d of weekDays(key)) cols[columnIndex(d)] = d;
  return cols;
}

export function isSameWeek(a: DateKey, b: DateKey): boolean {
  return weekStart(a) === weekStart(b);
}

export const SHORT_DAY = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
export const COLUMN_TITLES = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля',
  'августа', 'сентября', 'октября', 'ноября', 'декабря'];

/** «вт, 15 декабря» */
export function humanDate(key: DateKey): string {
  const d = parse(key);
  return `${SHORT_DAY[columnIndex(key)]}, ${d.getUTCDate()} ${MONTHS_GEN[d.getUTCMonth()]}`;
}

/** «11.12» */
export function shortDate(key: DateKey): string {
  const d = parse(key);
  return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}`;
}

/** Имя файла: «Дневниковая карточка 2026-12-11 - 2026-12-17» */
export function exportBaseName(key: DateKey): string {
  return `Дневниковая карточка ${weekStart(key)} - ${weekEnd(key)}`;
}
