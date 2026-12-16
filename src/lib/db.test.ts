import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DiaryStore, describeBackup, parseBackup } from './db';
import { SECTIONS, SKILL_IDS } from './skills';
import { SKILL_ROWS } from '../../reference/fill-docx.js';

const at = (y: number, m: number, d: number, h = 20, min = 0) => new Date(y, m - 1, d, h, min);
let n = 0;
let store: DiaryStore;

beforeEach(async () => {
  store = await DiaryStore.open(`test-${n++}`);
  await store.saveSettings({ name: 'Пример', learnedSkills: SKILL_IDS, dayRolloverHour: 4 });
});
afterEach(() => store.close());

describe('навыки', () => {
  it('27 навыков, id совпадают с SKILL_ROWS из fill-docx.js', () => {
    expect(SKILL_IDS).toHaveLength(27);
    expect([...SKILL_IDS].sort()).toEqual(Object.keys(SKILL_ROWS).sort());
    expect(SECTIONS.map(s => s.color)).toEqual(['#FFF2CC', '#D9EAD3', '#D0E0E3', '#EAD1DC']);
  });
});

describe('правило 7: ✓ о заполнении — в день, когда реально заполняли', () => {
  it('вторник, заполненный в среду', async () => {
    await store.saveDay('2026-12-15', 5, ['observe'], at(2026, 12, 16));
    const w = await store.exportWeek('2026-12-15');
    expect(w.days[1]).toEqual({ score: 5, skills: ['observe'], diaryFilled: false }); // Вт
    expect(w.days[2]).toEqual({ score: null, skills: [], diaryFilled: true });        // Ср
  });

  it('исправление уже сохранённого дня новую отметку не ставит', async () => {
    await store.saveDay('2026-12-15', 5, ['observe'], at(2026, 12, 15));
    await store.saveDay('2026-12-15', 6, ['observe', 'stop'], at(2026, 12, 16));
    const w = await store.exportWeek('2026-12-15');
    expect(w.days[1]).toEqual({ score: 6, skills: ['observe', 'stop'], diaryFilled: true });
    expect(w.days[2].diaryFilled).toBe(false);
    const day = await store.getDay('2026-12-15');
    expect(day!.createdAt < day!.updatedAt).toBe(true);
  });

  it('запись в 01:30 ставит ✓ на прошедший день', async () => {
    await store.saveDay('2026-12-15', 3, [], at(2026, 12, 16, 1, 30));
    expect(await store.hasFillMark('2026-12-15')).toBe(true);
    expect(await store.hasFillMark('2026-12-16')).toBe(false);
  });
});

describe('правило 8: четверг, заполненный в пятницу', () => {
  it('✓ о заполнении попадает в новую неделю', async () => {
    await store.saveDay('2026-12-17', 4, ['stop'], at(2026, 12, 18, 10));
    const old = await store.exportWeek('2026-12-17');
    expect(old.days[3]).toEqual({ score: 4, skills: ['stop'], diaryFilled: false }); // Чт старой недели
    expect(old.days.every(d => !d.diaryFilled)).toBe(true);
    const next = await store.exportWeek('2026-12-18');
    expect(next.days[4].diaryFilled).toBe(true); // Пт новой недели
    expect(next.days[4].score).toBeNull();
  });

  it('но в 01:30 ночи на пятницу ✓ остаётся в четверге старой недели', async () => {
    await store.saveDay('2026-12-17', 4, [], at(2026, 12, 18, 1, 30));
    expect((await store.exportWeek('2026-12-17')).days[3].diaryFilled).toBe(true);
  });
});

describe('правила карточки', () => {
  it('при оценке 0–3 навыки не сохраняются', async () => {
    const d = await store.saveDay('2026-12-15', 3, ['observe'], at(2026, 12, 15));
    expect(d.skills).toEqual([]);
  });

  it('одна отметка навыка в день, неизвестные навыки отбрасываются', async () => {
    const d = await store.saveDay('2026-12-15', 5, ['observe', 'observe', 'nope'], at(2026, 12, 15));
    expect(d.skills).toEqual(['observe']);
  });

  it('будущие дни недоступны', async () => {
    await expect(store.saveDay('2026-12-17', 5, [], at(2026, 12, 16))).rejects.toThrow(/Будущие/);
    await expect(store.setFillMark('2026-12-17', true, at(2026, 12, 16))).rejects.toThrow(/Будущие/);
    // в 01:30 «сегодня» — ещё вчера, поэтому сам календарный день тоже будущий
    await expect(store.saveDay('2026-12-16', 5, [], at(2026, 12, 16, 1, 30))).rejects.toThrow(/Будущие/);
  });

  it('оценка только 0–7', async () => {
    await expect(store.saveDay('2026-12-15', 8, [], at(2026, 12, 15))).rejects.toThrow();
    await expect(store.saveDay('2026-12-15', 2.5, [], at(2026, 12, 15))).rejects.toThrow();
  });

  it('ручное переключение «Дневник заполнен сегодня»', async () => {
    await store.setFillMark('2026-12-14', true, at(2026, 12, 16));
    expect(await store.hasFillMark('2026-12-14')).toBe(true);
    await store.setFillMark('2026-12-14', false, at(2026, 12, 16));
    expect(await store.hasFillMark('2026-12-14')).toBe(false);
  });

  it('пропущенные дни текущей недели — только прошедшие и сегодня', async () => {
    await store.saveDay('2026-12-11', 4, [], at(2026, 12, 11));
    await store.saveDay('2026-12-14', 4, [], at(2026, 12, 14));
    expect(await store.missingDays('2026-12-16', at(2026, 12, 16))).toEqual([
      '2026-12-12', '2026-12-13', '2026-12-15', '2026-12-16',
    ]);
  });

  it('сохранение дня удаляет черновик', async () => {
    await store.saveDraft({ date: '2026-12-15', score: 5, answers: { observe: true }, step: 2 });
    expect(await store.getDraft('2026-12-15')).toBeDefined();
    await store.saveDay('2026-12-15', 5, ['observe'], at(2026, 12, 15));
    expect(await store.getDraft('2026-12-15')).toBeUndefined();
  });
});

describe('пример недели из reference', () => {
  it('данные, внесённые по дням, дают ровно example-week.json', async () => {
    const example = (await import('../../reference/example-week.json')).default;
    const cols = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-11', '2026-12-12', '2026-12-13'];
    // Сохраняем каждый день вечером того же дня, кроме Вт: его заполнили в среду
    for (const i of [4, 5, 6, 0, 1, 2, 3]) {
      const d = example.days[i];
      const [y, m, day] = cols[i].split('-').map(Number);
      const when = i === 1 ? at(y, m, day + 1, 9) : at(y, m, day);
      await store.saveDay(cols[i], d.score, d.skills, when);
    }
    expect(await store.exportWeek('2026-12-11')).toEqual(example);
  });
});

describe('резервная копия', () => {
  it('сохраняет и восстанавливает всё', async () => {
    await store.saveDay('2026-12-15', 5, ['observe'], at(2026, 12, 16));
    await store.saveDraft({ date: '2026-12-16', score: 4, answers: {}, step: 1 });
    const copy = JSON.parse(JSON.stringify(await store.backup(at(2026, 12, 16))));
    expect(describeBackup(copy)).toMatchObject({ name: 'Пример', days: 1, weeks: 1 });

    const other = await DiaryStore.open(`test-${n++}`);
    await other.saveDay('2026-11-10', 1, [], at(2026, 11, 10)); // будет заменено
    await other.restore(copy);
    expect(await other.getDay('2026-11-10')).toBeUndefined();
    expect(await other.exportWeek('2026-12-15')).toEqual(await store.exportWeek('2026-12-15'));
    expect(await other.getDraft('2026-12-16')).toMatchObject({ step: 1 });
    expect((await other.getSettings())!.name).toBe('Пример');
    other.close();
  });

  it('чужой файл не принимается', () => {
    expect(() => parseBackup({ foo: 1 })).toThrow(/резервную копию/);
    expect(() => parseBackup({ app: 'diary-card', version: 1, days: [{ date: '15.12.2026', score: 1, skills: [] }], fillMarks: [] }))
      .toThrow(/неверная запись/);
  });

  it('напоминание, если копии не было 30 дней', async () => {
    expect(await store.needsBackupReminder(at(2026, 12, 16))).toBe(false); // записей ещё нет
    await store.saveDay('2026-12-15', 5, [], at(2026, 12, 15));
    expect(await store.needsBackupReminder(at(2026, 12, 16))).toBe(false); // копии не было, но прошёл 1 день
    expect(await store.needsBackupReminder(at(2027, 1, 15))).toBe(true);   // 31 день от первой записи
    await store.backup(at(2026, 12, 16));
    expect(await store.needsBackupReminder(at(2027, 1, 15))).toBe(true);   // копию только подготовили
    await store.markBackupDone(at(2026, 12, 16));
    expect(await store.needsBackupReminder(at(2027, 1, 10))).toBe(false);
    expect(await store.needsBackupReminder(at(2027, 1, 20))).toBe(true);
  });
});

describe('заметка к дню и черновики', () => {
  it('сохраняется, при правке без заметки остаётся, пустая — удаляет', async () => {
    await store.saveDay('2026-12-15', 5, ['observe'], at(2026, 12, 15), '  помогло  ');
    expect((await store.getDay('2026-12-15'))?.note).toBe('помогло');
    await store.saveDay('2026-12-15', 6, ['observe'], at(2026, 12, 15));
    expect((await store.getDay('2026-12-15'))?.note).toBe('помогло');
    await store.saveDay('2026-12-15', 6, ['observe'], at(2026, 12, 15), '   ');
    expect((await store.getDay('2026-12-15'))?.note).toBeUndefined();
  });

  it('заметки недели — в порядке Пт → Чт', async () => {
    await store.saveDay('2026-12-15', 5, [], at(2026, 12, 16), 'вт');
    await store.saveDay('2026-12-11', 5, [], at(2026, 12, 16), 'пт');
    await store.saveDay('2026-12-14', 5, [], at(2026, 12, 16));
    expect(await store.weekNotes('2026-12-16')).toEqual([
      { date: '2026-12-11', note: 'пт' }, { date: '2026-12-15', note: 'вт' },
    ]);
  });

  it('черновики с заметкой хранятся и видны списком, сохранение дня убирает черновик', async () => {
    await store.saveDraft({ date: '2026-12-14', score: 5, answers: {}, step: 1, note: 'начала' });
    await store.saveDraft({ date: '2026-12-15', answers: {}, step: 0 });
    expect((await store.listDrafts()).map(d => d.date)).toEqual(['2026-12-15', '2026-12-14']);
    expect((await store.getDraft('2026-12-14'))?.note).toBe('начала');
    await store.saveDay('2026-12-14', 5, [], at(2026, 12, 16), 'начала');
    expect((await store.listDrafts()).map(d => d.date)).toEqual(['2026-12-15']);
  });

  it('заметки попадают в резервную копию и возвращаются; мусор в поле заметки отбрасывается', async () => {
    await store.saveDay('2026-12-15', 5, [], at(2026, 12, 16), 'текст');
    const b = JSON.parse(JSON.stringify(await store.backup()));
    b.days.push({ date: '2026-12-14', score: 2, skills: [], note: { bad: 1 }, createdAt: '', updatedAt: '' });
    await store.restore(b);
    expect((await store.getDay('2026-12-15'))?.note).toBe('текст');
    expect((await store.getDay('2026-12-14'))?.note).toBeUndefined();
  });
});

