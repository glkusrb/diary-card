import { describe, expect, it } from 'vitest';
import {
  answerSkill, chooseScore, currentStep, draftFromEntry, editScore, editSkill, goBack,
  needsRemovalConfirm, newDraft, progress, restNo, selectedSkills, steps, walkSkills,
} from './survey';

const learned = ['observe', 'stop', 'tipp'];
const D = '2026-12-16';

describe('опрос дня', () => {
  it('оценка 0–3: сразу итог, навыков нет', () => {
    const d = chooseScore(newDraft(D), 2, learned);
    expect(currentStep(d, learned)).toEqual({ kind: 'summary' });
    expect(steps(d, learned)).toHaveLength(2);
    expect(progress(d, learned)).toBe(1);
  });

  it('оценка 4–7: по экрану на каждый изученный навык, потом итог', () => {
    let d = chooseScore(newDraft(D), 5, learned);
    expect(currentStep(d, learned)).toEqual({ kind: 'skill', id: 'observe' });
    d = answerSkill(d, 'observe', true, learned);
    expect(currentStep(d, learned)).toEqual({ kind: 'skill', id: 'stop' });
    d = answerSkill(d, 'stop', false, learned);
    d = answerSkill(d, 'tipp', true, learned);
    expect(currentStep(d, learned)).toEqual({ kind: 'summary' });
    expect(selectedSkills(d)).toEqual(['observe', 'tipp']);
  });

  it('навыки идут в порядке бланка, а не в порядке отметки в настройках', () => {
    const d = chooseScore(newDraft(D), 5, ['tipp', 'stop', 'observe']);
    expect(steps(d, ['tipp', 'stop', 'observe']).map(s => s.kind === 'skill' && s.id).slice(1, 4))
      .toEqual(['observe', 'stop', 'tipp']);
  });

  it('«Остальные — нет» завершает список', () => {
    let d = chooseScore(newDraft(D), 6, learned);
    d = answerSkill(d, 'observe', true, learned);
    d = restNo(d, 'stop', learned);
    expect(currentStep(d, learned)).toEqual({ kind: 'summary' });
    expect(d.answers).toEqual({ observe: true, stop: false, tipp: false });
  });

  it('«Назад» по шагам и выход с первого экрана', () => {
    let d = chooseScore(newDraft(D), 5, learned);
    d = answerSkill(d, 'observe', true, learned);
    d = goBack(d, learned)!;
    expect(currentStep(d, learned)).toEqual({ kind: 'skill', id: 'observe' });
    d = goBack(d, learned)!;
    expect(currentStep(d, learned)).toEqual({ kind: 'score' });
    expect(goBack(d, learned)).toBeNull();
    expect(d.score).toBe(5); // ответ не теряется
  });

  it('без изученных навыков при 4–7 — сразу итог', () => {
    const d = chooseScore(newDraft(D), 5, []);
    expect(currentStep(d, [])).toEqual({ kind: 'summary' });
  });
});

describe('«Изменить» из итога', () => {
  const filled = () => {
    let d = chooseScore(newDraft(D), 5, learned);
    d = answerSkill(d, 'observe', true, learned);
    return restNo(d, 'stop', learned);
  };

  it('правка навыка возвращает к итогу', () => {
    let d = editSkill(filled(), 'stop', learned);
    expect(currentStep(d, learned)).toEqual({ kind: 'skill', id: 'stop' });
    d = answerSkill(d, 'stop', true, learned);
    expect(currentStep(d, learned)).toEqual({ kind: 'summary' });
    expect(selectedSkills(d)).toEqual(['observe', 'stop']);
  });

  it('оценка 5 → 7: навыки сохраняются, возврат к итогу', () => {
    const d = chooseScore(editScore(filled()), 7, learned);
    expect(currentStep(d, learned)).toEqual({ kind: 'summary' });
    expect(selectedSkills(d)).toEqual(['observe']);
  });

  it('оценка 5 → 2 с отмеченными навыками: нужно подтверждение, потом навыки сняты', () => {
    const d = editScore(filled());
    expect(needsRemovalConfirm(d, 2)).toBe(true);
    expect(needsRemovalConfirm(d, 6)).toBe(false);
    const after = chooseScore(d, 2, learned);
    expect(selectedSkills(after)).toEqual([]);
    expect(currentStep(after, learned)).toEqual({ kind: 'summary' });
  });

  it('без отмеченных навыков подтверждение не нужно', () => {
    const d = restNo(chooseScore(newDraft(D), 5, learned), 'observe', learned);
    expect(needsRemovalConfirm(d, 1)).toBe(false);
  });

  it('оценка 2 → 5: открывается опрос навыков', () => {
    const d = chooseScore(editScore(chooseScore(newDraft(D), 2, learned)), 5, learned);
    expect(currentStep(d, learned)).toEqual({ kind: 'skill', id: 'observe' });
  });

  it('«Назад» с экрана правки — к итогу', () => {
    const d = goBack(editScore(filled()), learned)!;
    expect(currentStep(d, learned)).toEqual({ kind: 'summary' });
  });

  it('пройти навыки заново', () => {
    expect(currentStep(walkSkills(filled(), learned), learned)).toEqual({ kind: 'skill', id: 'observe' });
  });
});

describe('правка сохранённого дня', () => {
  const entry = { date: D, score: 5 as const, skills: ['observe', 'fast'], createdAt: '', updatedAt: '' };

  it('начинается с итога, отметки на месте', () => {
    const d = draftFromEntry(entry, learned);
    expect(currentStep(d, learned)).toEqual({ kind: 'summary' });
    expect(selectedSkills(d)).toEqual(['observe', 'fast']);
  });

  it('навык, который сняли из изученных, остаётся в опросе и его можно снять', () => {
    let d = editSkill(draftFromEntry(entry, learned), 'fast', learned);
    expect(currentStep(d, learned)).toEqual({ kind: 'skill', id: 'fast' });
    d = answerSkill(d, 'fast', false, learned);
    expect(selectedSkills(d)).toEqual(['observe']);
  });
});
