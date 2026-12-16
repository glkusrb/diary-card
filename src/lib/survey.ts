// Логика опроса дня без интерфейса: какие экраны идут по порядку и куда переходить после ответа.
// Черновик (Draft) сохраняется после каждого ответа, поэтому опрос продолжается с того же места.
import type { DayEntry, Draft } from './db';
import { SKILL_IDS, scoreAllowsSkills } from './skills';

export type SurveyDraft = Draft & {
  /** Экран открыт из итога кнопкой «Изменить»: после ответа вернуться к итогу. */
  returnToSummary?: boolean;
};

export type Step = { kind: 'score' } | { kind: 'skill'; id: string } | { kind: 'summary' };

/** Навыки для опроса: изученные плюс уже отмеченные (если навык потом сняли из изученных). */
export function surveySkills(d: Pick<Draft, 'answers'>, learned: string[]): string[] {
  return SKILL_IDS.filter(id => learned.includes(id) || d.answers[id] === true);
}

export function steps(d: SurveyDraft, learned: string[]): Step[] {
  const skills = d.score !== undefined && scoreAllowsSkills(d.score)
    ? surveySkills(d, learned).map(id => ({ kind: 'skill' as const, id }))
    : [];
  return [{ kind: 'score' }, ...skills, { kind: 'summary' }];
}

export function currentStep(d: SurveyDraft, learned: string[]): Step {
  const list = steps(d, learned);
  if (d.score === undefined) return list[0];
  return list[Math.min(Math.max(d.step, 0), list.length - 1)];
}

/** Доля пройденного для полосы прогресса, 0…1. */
export function progress(d: SurveyDraft, learned: string[]): number {
  const n = steps(d, learned).length - 1;
  return n <= 0 ? 1 : Math.min(d.step, n) / n;
}

const summaryIndex = (d: SurveyDraft, learned: string[]) => steps(d, learned).length - 1;

export function newDraft(date: string): SurveyDraft {
  return { date, answers: {}, step: 0 };
}

/** Правка сохранённого дня начинается с итога. */
export function draftFromEntry(e: DayEntry, learned: string[]): SurveyDraft {
  const d: SurveyDraft = { date: e.date, score: e.score, answers: {}, step: 0, ...(e.note ? { note: e.note } : {}) };
  for (const id of e.skills) d.answers[id] = true;
  return { ...d, step: summaryIndex(d, learned) };
}

export function selectedSkills(d: Pick<Draft, 'score' | 'answers'>): string[] {
  if (d.score === undefined || !scoreAllowsSkills(d.score)) return [];
  return SKILL_IDS.filter(id => d.answers[id] === true);
}

/** Смена 4–7 → 0–3 снимет уже отмеченные навыки: перед этим нужно спросить. */
export function needsRemovalConfirm(d: SurveyDraft, newScore: number): boolean {
  return d.score !== undefined && scoreAllowsSkills(d.score) && !scoreAllowsSkills(newScore)
    && selectedSkills(d).length > 0;
}

export function chooseScore(d: SurveyDraft, score: number, learned: string[]): SurveyDraft {
  const wasAllowing = d.score !== undefined && scoreAllowsSkills(d.score);
  const next: SurveyDraft = { ...d, score, answers: scoreAllowsSkills(score) ? d.answers : {} };
  // В опрос навыков идём, если оценка 4–7 и навыки ещё не проходили
  const goToSkills = scoreAllowsSkills(score) && !(d.returnToSummary && wasAllowing)
    && surveySkills(next, learned).length > 0;
  return goToSkills
    ? { ...next, step: 1, returnToSummary: false }
    : { ...next, step: summaryIndex(next, learned), returnToSummary: false };
}

export function answerSkill(d: SurveyDraft, id: string, yes: boolean, learned: string[]): SurveyDraft {
  const next: SurveyDraft = { ...d, answers: { ...d.answers, [id]: yes } };
  const list = steps(next, learned);
  if (d.returnToSummary) return { ...next, step: list.length - 1, returnToSummary: false };
  const at = list.findIndex(s => s.kind === 'skill' && s.id === id);
  return { ...next, step: Math.min(at + 1, list.length - 1) };
}

/** «Остальные — нет»: все навыки после текущего — «нет», переход к итогу. */
export function restNo(d: SurveyDraft, currentId: string, learned: string[]): SurveyDraft {
  const ids = surveySkills(d, learned);
  const answers = { ...d.answers };
  for (const id of ids.slice(ids.indexOf(currentId))) answers[id] = false;
  const next: SurveyDraft = { ...d, answers, returnToSummary: false };
  return { ...next, step: summaryIndex(next, learned) };
}

/** «Назад». Возвращает null, если назад некуда — выйти из опроса (черновик сохранён). */
export function goBack(d: SurveyDraft, learned: string[]): SurveyDraft | null {
  if (d.returnToSummary) return { ...d, step: summaryIndex(d, learned), returnToSummary: false };
  if (d.step <= 0) return null;
  return { ...d, step: Math.min(d.step, summaryIndex(d, learned)) - 1 };
}

export function editScore(d: SurveyDraft): SurveyDraft {
  return { ...d, step: 0, returnToSummary: true };
}

export function editSkill(d: SurveyDraft, id: string, learned: string[]): SurveyDraft {
  const at = steps(d, learned).findIndex(s => s.kind === 'skill' && s.id === id);
  return at < 0 ? d : { ...d, step: at, returnToSummary: true };
}

/** Пройти навыки по порядку ещё раз (ответы сохраняются и подсвечены). */
export function walkSkills(d: SurveyDraft, learned: string[]): SurveyDraft {
  return steps(d, learned).length > 2 ? { ...d, step: 1, returnToSummary: false } : d;
}
