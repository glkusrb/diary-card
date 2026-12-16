// Хранилище на телефоне (IndexedDB). Сервера нет: всё лежит только на этом устройстве.
import { openDB, type IDBPDatabase } from 'idb';
import {
  DEFAULT_ROLLOVER_HOUR, WEEK_START_COLUMN, logicalToday, weekColumns, weekStart, weekDays,
  type DateKey,
} from './dates';
import { SKILL_IDS, scoreAllowsSkills } from './skills';

export type Score = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type DayEntry = { date: DateKey; score: Score; skills: string[]; note?: string; createdAt: string; updatedAt: string };
export type Draft = { date: DateKey; score?: number; answers: Record<string, boolean>; step: number; note?: string };
export type FillMark = { date: DateKey };
export type Settings = { name: string; learnedSkills: string[]; dayRolloverHour: number };

export type Backup = {
  app: 'diary-card';
  version: 1;
  exportedAt: string;
  settings: Settings | null;
  days: DayEntry[];
  fillMarks: FillMark[];
  drafts: Draft[];
};

/** Неделя в виде для fillDocx: индекс 0 = Пн … 6 = Вс. */
export type ExportWeek = {
  name: string;
  startDay: number;
  days: { score: number | null; skills: string[]; diaryFilled: boolean }[];
};

export type WeekNote = { date: DateKey; note: string };

export type WeekData = {
  start: DateKey;
  columns: DateKey[];                 // Пн … Вс
  entries: (DayEntry | undefined)[];  // по столбцам
  marks: boolean[];                   // «Дневник заполнен сегодня» по столбцам
};

const DB_VERSION = 1;
const BACKUP_REMINDER_DAYS = 30;
export const NOTE_MAX = 2000;

/** Заметка без лишних пробелов; пустая — нет заметки. */
export const cleanNote = (n: unknown): string | undefined => {
  if (typeof n !== 'string') return undefined;
  const t = n.trim().slice(0, NOTE_MAX);
  return t || undefined;
};

export const DEFAULT_SETTINGS: Settings = { name: '', learnedSkills: [], dayRolloverHour: DEFAULT_ROLLOVER_HOUR };

export class DiaryStore {
  private constructor(private db: IDBPDatabase) {}

  static async open(name = 'diary-card'): Promise<DiaryStore> {
    const db = await openDB(name, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore('days', { keyPath: 'date' });
        db.createObjectStore('drafts', { keyPath: 'date' });
        db.createObjectStore('fillMarks', { keyPath: 'date' });
        db.createObjectStore('kv');
      },
    });
    return new DiaryStore(db);
  }

  close() { this.db.close(); }

  // ---------- Настройки ----------
  async getSettings(): Promise<Settings | null> {
    return (await this.db.get('kv', 'settings')) ?? null;
  }

  async saveSettings(s: Settings): Promise<void> {
    const hour = Math.min(12, Math.max(0, Math.round(s.dayRolloverHour)));
    const learned = s.learnedSkills.filter(id => SKILL_IDS.includes(id));
    await this.db.put('kv', { ...s, dayRolloverHour: hour, learnedSkills: learned }, 'settings');
  }

  private async rollover(): Promise<number> {
    return (await this.getSettings())?.dayRolloverHour ?? DEFAULT_ROLLOVER_HOUR;
  }

  async today(now = new Date()): Promise<DateKey> {
    return logicalToday(now, await this.rollover());
  }

  // ---------- Дни ----------
  async getDay(date: DateKey): Promise<DayEntry | undefined> {
    return this.db.get('days', date);
  }

  /**
   * Сохраняет день. Первое сохранение любого дня ставит ✓ «Дневник заполнен сегодня»
   * на день, когда реально заполняли (с учётом смены дня в 04:00). Исправление — не ставит.
   * note: строка — заменить заметку (пустая удаляет), не указана — оставить прежнюю.
   */
  async saveDay(date: DateKey, score: number, skills: string[], now = new Date(), note?: string): Promise<DayEntry> {
    if (!Number.isInteger(score) || score < 0 || score > 7) throw new Error('Оценка должна быть от 0 до 7');
    const today = await this.today(now);
    if (date > today) throw new Error('Будущие дни заполнить нельзя');

    const clean = scoreAllowsSkills(score) ? [...new Set(skills)].filter(id => SKILL_IDS.includes(id)) : [];
    const stamp = now.toISOString(); // это момент времени, а не дата дня — UTC здесь уместен
    const tx = this.db.transaction(['days', 'fillMarks', 'drafts'], 'readwrite');
    const existing: DayEntry | undefined = await tx.objectStore('days').get(date);
    const text = note === undefined ? existing?.note : cleanNote(note);
    const entry: DayEntry = {
      date, score: score as Score, skills: clean, ...(text ? { note: text } : {}),
      createdAt: existing?.createdAt ?? stamp, updatedAt: stamp,
    };
    await tx.objectStore('days').put(entry);
    if (!existing) await tx.objectStore('fillMarks').put({ date: today });
    await tx.objectStore('drafts').delete(date);
    await tx.done;
    return entry;
  }

  // ---------- Отметки «Дневник заполнен сегодня» ----------
  async hasFillMark(date: DateKey): Promise<boolean> {
    return (await this.db.get('fillMarks', date)) !== undefined;
  }

  /** Ручное переключение клетки на дашборде. Будущие дни — нельзя. */
  async setFillMark(date: DateKey, on: boolean, now = new Date()): Promise<void> {
    if (on && date > (await this.today(now))) throw new Error('Будущие дни отметить нельзя');
    if (on) await this.db.put('fillMarks', { date });
    else await this.db.delete('fillMarks', date);
  }

  // ---------- Черновик опроса ----------
  async getDraft(date: DateKey): Promise<Draft | undefined> {
    return this.db.get('drafts', date);
  }

  async saveDraft(d: Draft): Promise<void> {
    await this.db.put('drafts', d);
  }

  async deleteDraft(date: DateKey): Promise<void> {
    await this.db.delete('drafts', date);
  }

  /** Все начатые, но не сохранённые дни, от новых к старым. */
  async listDrafts(): Promise<Draft[]> {
    return ((await this.db.getAll('drafts')) as Draft[]).sort((a, b) => b.date.localeCompare(a.date));
  }

  /** Все сохранённые дни (для статистики). */
  async allDays(): Promise<DayEntry[]> {
    return this.db.getAll('days');
  }

  // ---------- Недели ----------
  async getWeek(anyDate: DateKey): Promise<WeekData> {
    const columns = weekColumns(anyDate);
    const entries = await Promise.all(columns.map(d => this.getDay(d)));
    const marks = await Promise.all(columns.map(d => this.hasFillMark(d)));
    return { start: weekStart(anyDate), columns, entries, marks };
  }

  /** Незаполненные прошедшие дни недели (включая сегодня), в порядке Пт → Чт. */
  async missingDays(anyDate: DateKey, now = new Date()): Promise<DateKey[]> {
    const today = await this.today(now);
    const out: DateKey[] = [];
    for (const d of weekDays(anyDate)) {
      if (d <= today && !(await this.getDay(d))) out.push(d);
    }
    return out;
  }

  /** Начала всех недель, где есть хоть одна запись или отметка, от новых к старым. */
  async listWeeks(): Promise<DateKey[]> {
    const keys = [
      ...(await this.db.getAllKeys('days')),
      ...(await this.db.getAllKeys('fillMarks')),
    ] as DateKey[];
    return [...new Set(keys.map(weekStart))].sort().reverse();
  }

  async exportWeek(anyDate: DateKey): Promise<ExportWeek> {
    const w = await this.getWeek(anyDate);
    const name = (await this.getSettings())?.name ?? '';
    return toExportWeek(w, name);
  }

  /** Заметки недели в порядке Пт → Чт (для страницы «Заметки» в выгрузке). */
  async weekNotes(anyDate: DateKey): Promise<WeekNote[]> {
    const out: WeekNote[] = [];
    for (const date of weekDays(anyDate)) {
      const note = (await this.getDay(date))?.note;
      if (note) out.push({ date, note });
    }
    return out;
  }

  // ---------- Резервная копия ----------
  async backup(now = new Date()): Promise<Backup> {
    const data: Backup = {
      app: 'diary-card', version: 1, exportedAt: now.toISOString(),
      settings: await this.getSettings(),
      days: await this.db.getAll('days'),
      fillMarks: await this.db.getAll('fillMarks'),
      drafts: await this.db.getAll('drafts'),
    };
    return data;
  }

  /** Копию сохранили или отправили — напоминание откладывается на 30 дней. */
  async markBackupDone(now = new Date()): Promise<void> {
    await this.db.put('kv', now.toISOString(), 'lastBackupAt');
  }

  async lastBackupAt(): Promise<string | undefined> {
    return this.db.get('kv', 'lastBackupAt');
  }

  /** Полностью заменяет данные содержимым копии. Перед вызовом показать describeBackup и спросить. */
  async restore(raw: unknown): Promise<void> {
    const b = parseBackup(raw);
    const tx = this.db.transaction(['days', 'fillMarks', 'drafts', 'kv'], 'readwrite');
    await Promise.all(['days', 'fillMarks', 'drafts'].map(s => tx.objectStore(s as 'days').clear()));
    for (const d of b.days) await tx.objectStore('days').put(d);
    for (const m of b.fillMarks) await tx.objectStore('fillMarks').put(m);
    for (const d of b.drafts) await tx.objectStore('drafts').put(d);
    if (b.settings) await tx.objectStore('kv').put(b.settings, 'settings');
    await tx.done;
  }

  async counts() {
    return {
      days: await this.db.count('days'),
      weeks: (await this.listWeeks()).length,
    };
  }

  async needsBackupReminder(now = new Date()): Promise<boolean> {
    if ((await this.db.count('days')) === 0) return false;
    // Если копии ещё не было — 30 дней считаем от первой записи
    let since: string | undefined = await this.db.get('kv', 'lastBackupAt');
    if (!since) {
      const created = (await this.db.getAll('days') as DayEntry[])
        .map(d => d.createdAt).filter(c => c && !isNaN(Date.parse(c))).sort();
      since = created[0];
    }
    if (!since) return false;
    return now.getTime() - new Date(since).getTime() > BACKUP_REMINDER_DAYS * 86_400_000;
  }
}

export function toExportWeek(w: WeekData, name: string): ExportWeek {
  return {
    name,
    startDay: WEEK_START_COLUMN,
    days: w.columns.map((_, i) => ({
      score: w.entries[i]?.score ?? null,
      skills: w.entries[i]?.skills ?? [],
      diaryFilled: w.marks[i],
    })),
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Проверяет файл копии и возвращает его в чистом виде. Бросает понятную ошибку. */
export function parseBackup(raw: unknown): Backup {
  const fail = (why: string): never => { throw new Error(`Файл не похож на резервную копию карточки: ${why}`); };
  if (!raw || typeof raw !== 'object') fail('пустой файл');
  const b = raw as Partial<Backup>;
  if (b.app !== 'diary-card') fail('нет подписи приложения');
  if (b.version !== 1) fail('неизвестная версия');
  if (!Array.isArray(b.days) || !Array.isArray(b.fillMarks)) fail('нет списка дней');
  for (const d of b.days!) {
    if (!DATE_RE.test(d?.date) || !Number.isInteger(d.score) || d.score < 0 || d.score > 7 || !Array.isArray(d.skills)) {
      fail(`неверная запись дня ${d?.date ?? ''}`);
    }
  }
  for (const m of b.fillMarks!) if (!DATE_RE.test(m?.date)) fail('неверная отметка заполнения');
  return {
    app: 'diary-card', version: 1, exportedAt: String(b.exportedAt ?? ''),
    settings: b.settings ?? null,
    days: b.days!.map(d => { const { note, ...rest } = d; const n = cleanNote(note); return n ? { ...rest, note: n } : rest; }),
    fillMarks: b.fillMarks!,
    drafts: Array.isArray(b.drafts) ? b.drafts.filter(d => DATE_RE.test(d?.date)) : [],
  };
}

export function describeBackup(raw: unknown) {
  const b = parseBackup(raw);
  return {
    exportedAt: b.exportedAt,
    name: b.settings?.name ?? '',
    days: b.days.length,
    weeks: new Set(b.days.map(d => weekStart(d.date))).size,
  };
}
