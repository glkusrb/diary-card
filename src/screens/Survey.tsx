// Опрос дня: один вопрос на экран, переход сразу после ответа, черновик после каждого ответа.
import { useEffect, useRef, useState } from 'react';
import { NOTE_MAX, type DayEntry, type DiaryStore } from '../lib/db';
import { humanDate } from '../lib/dates';
import { SCORE_TEXT, scoreAllowsSkills, sectionOf, skillById } from '../lib/skills';
import {
  answerSkill, chooseScore, currentStep, draftFromEntry, editScore, editSkill, goBack,
  needsRemovalConfirm, newDraft, progress, restNo, selectedSkills, steps, walkSkills, type SurveyDraft,
} from '../lib/survey';
import { Confirm } from '../ui/Modal';
import { skillParts } from '../ui/skillParts';

type Props = {
  store: DiaryStore; date: string; today: string; learned: string[]; onExit: () => void;
  /** «Назад» телефона: предыдущий вопрос; false — выйти из опроса. */
  registerBack?: (handler: (() => boolean) | null) => void;
};

export function Survey({ store, date, today, learned, onExit, registerBack }: Props) {
  const [draft, setDraft] = useState<SurveyDraft>();
  const [entry, setEntry] = useState<DayEntry>();
  const [pendingScore, setPendingScore] = useState<number>();
  const [saving, setSaving] = useState(false);
  const writing = useRef(false);

  useEffect(() => {
    (async () => {
      const e = await store.getDay(date);
      const saved = (await store.getDraft(date)) as SurveyDraft | undefined;
      setEntry(e);
      setDraft(saved ?? (e ? draftFromEntry(e, learned) : newDraft(date)));
    })();
  }, [store, date, learned]);

  // Кнопка «Назад» телефона ведёт себя как «‹ Назад» на экране
  useEffect(() => {
    if (!draft || !registerBack) return;
    registerBack(() => {
      if (pendingScore !== undefined) { setPendingScore(undefined); return true; }
      const d = goBack(draft, learned);
      if (!d) return false;
      update(d);
      return true;
    });
  });
  useEffect(() => () => registerBack?.(null), [registerBack]);

  if (!draft) return null;

  // Сначала записываем ответ, потом переключаем экран: если приложение закрыть сразу
  // после нажатия, ответ уже сохранён. Повторные нажатия во время записи игнорируются.
  const update = async (d: SurveyDraft) => {
    if (writing.current) return;
    writing.current = true;
    try {
      await store.saveDraft(d);
      setDraft(d);
      window.scrollTo(0, 0);
    } finally {
      writing.current = false;
    }
  };

  const step = currentStep(draft, learned);
  const back = () => {
    const d = goBack(draft, learned);
    if (d) update(d); else onExit();
  };
  const pickScore = (score: number) => {
    if (needsRemovalConfirm(draft, score)) setPendingScore(score);
    else update(chooseScore(draft, score, learned));
  };
  // Заметку пишем в черновик при каждом изменении, без перехода экрана: можно уйти в любой момент
  const setNote = (note: string) => {
    const d = { ...draft, note };
    setDraft(d);
    store.saveDraft(d).catch(() => {});
  };
  const cancelEdit = async () => {
    await store.deleteDraft(date);
    onExit();
  };
  const save = async () => {
    setSaving(true);
    try {
      await store.saveDay(date, draft.score!, selectedSkills(draft), new Date(), draft.note ?? '');
      onExit();
    } catch (err) {
      alert((err as Error).message);
      setSaving(false);
    }
  };

  const skillSteps = steps(draft, learned).filter(s => s.kind === 'skill');

  return (
    <>
      <div className="topbar">
        <button className="btn link" onClick={back} aria-label="Назад">‹ Назад</button>
        <span className="title">{date === today ? humanDate(date) : `За ${humanDate(date)}`}</span>
        <span style={{ width: 72 }} />
      </div>
      <div className="progress" role="progressbar" aria-valuenow={Math.round(progress(draft, learned) * 100)}>
        <div style={{ width: `${progress(draft, learned) * 100}%` }} />
      </div>

      {step.kind === 'score' && (
        <>
          <h1>Как сегодня было с навыками?</h1>
          <div className="stack">
            {SCORE_TEXT.map((text, n) => (
              <button key={n} className={`option ${draft.score === n ? 'selected' : ''}`} onClick={() => pickScore(n)}>
                <span className="num">{n}</span><span>{text}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {step.kind === 'skill' && (() => {
        const sk = skillById(step.id)!;
        const sec = sectionOf(step.id)!;
        const { name, note } = skillParts(sk);
        const n = skillSteps.findIndex(s => s.kind === 'skill' && s.id === step.id) + 1;
        const answer = draft.answers[step.id];
        return (
          <>
            <p className="muted small">Навык {n} из {skillSteps.length}</p>
            <span className="section-tag" style={{ background: sec.color }}>{sec.title}</span>
            <h1 className="skill-name">{name}</h1>
            {note && <p className="muted">{note}</p>}
            <p>Применяли {date === today ? 'сегодня' : 'в этот день'} этот навык? Даже если он не помог.</p>
            <div className="yesno">
              <button className={`btn ${answer === true ? 'selected' : ''}`}
                onClick={() => update(answerSkill(draft, step.id, true, learned))}>Да</button>
              <button className={`btn ${answer === false ? 'selected' : ''}`}
                onClick={() => update(answerSkill(draft, step.id, false, learned))}>Нет</button>
            </div>
            {!draft.returnToSummary && (
              <button className="btn" onClick={() => update(restNo(draft, step.id, learned))}>Остальные — нет</button>
            )}
          </>
        );
      })()}

      {step.kind === 'summary' && (() => {
        const chosen = selectedSkills(draft);
        const allows = scoreAllowsSkills(draft.score!);
        return (
          <>
            <h1>Итог дня</h1>
            <div className="card">
              <div className="row between">
                <h2>Оценка</h2>
                <button className="btn link" onClick={() => update(editScore(draft))}>Изменить</button>
              </div>
              <p><b style={{ fontSize: 22 }}>{draft.score}</b> — {SCORE_TEXT[draft.score!]}</p>
            </div>

            {allows && (
              <div className="card">
                <div className="row between">
                  <h2>Навыки</h2>
                  {skillSteps.length > 0 && (
                    <button className="btn link" onClick={() => update(walkSkills(draft, learned))}>Пройти заново</button>
                  )}
                </div>
                {chosen.length > 0 ? (
                  <div className="list">
                    {chosen.map(id => {
                      const sk = skillById(id)!;
                      return (
                        <div className="list-item" key={id}>
                          <span><b>{sk.bold}</b>{sk.rest}</span>
                          <button className="btn link" onClick={() => update(editSkill(draft, id, learned))}>Изменить</button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="muted">Навыки не отмечены.</p>
                )}
              </div>
            )}

            {allows && chosen.length === 0 && (
              <div className="card soft">
                <p>При оценке 4–7 обычно отмечают хотя бы один навык, который применяли.
                  Если так и было задумано — можно сохранить.</p>
              </div>
            )}
            {!allows && (
              <p className="muted small">При оценке 0–3 клетки навыков остаются пустыми.</p>
            )}

            <label className="card field">
              <h2>Заметка <span className="muted small" style={{ fontWeight: 400 }}>— по желанию</span></h2>
              <textarea rows={3} maxLength={NOTE_MAX} value={draft.note ?? ''} onChange={e => setNote(e.target.value)}
                placeholder="Что помогло, что было трудно" aria-label="Заметка к дню" />
            </label>

            <button className="btn primary big" disabled={saving} onClick={save}>Сохранить день</button>
            {entry && <button className="btn" onClick={cancelEdit}>Отменить правку</button>}
          </>
        );
      })()}

      {pendingScore !== undefined && (
        <Confirm title="Снять отмеченные навыки?" yes={`Да, оценка ${pendingScore}`} no="Оставить как было"
          onYes={() => { update(chooseScore(draft, pendingScore, learned)); setPendingScore(undefined); }}
          onNo={() => setPendingScore(undefined)}>
          <p>При оценке 0–3 клетки навыков остаются пустыми. Отмеченные навыки
            ({selectedSkills(draft).length}) будут сняты.</p>
        </Confirm>
      )}
    </>
  );
}
