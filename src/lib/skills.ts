// Тексты навыков — из ТЗ, раздел 5. id совпадают с SKILL_ROWS в reference/fill-docx.js.
// `bold` — жирная часть названия, как в бланке; `rest` — обычный текст после неё.

export type Skill = { id: string; bold: string; rest: string };
export type SkillSection = { id: string; title: string; short: string; color: string; skills: Skill[] };

const s = (id: string, bold: string, rest = ''): Skill => ({ id, bold, rest });

export const SECTIONS: SkillSection[] = [
  {
    id: 'mindfulness', title: 'Навыки осознанности', short: 'Осознанность', color: '#FFF2CC', skills: [
      s('wise_mind', 'Мудрый разум'),
      s('observe', 'Наблюдение:', ' замечать'),
      s('describe', 'Описание:', ' добавить слова, только факты'),
      s('participate', 'Участие:', ' погрузиться в происходящее'),
      s('nonjudgmental', 'Безоценочно'),
      s('one_mindful', 'Однонаправленно:', ' здесь-и-сейчас'),
      s('effective', 'Эффективно:', ' фокусировка на том, что работает'),
    ],
  },
  {
    id: 'distress', title: 'Навыки стрессоустойчивости', short: 'Стрессоустойчивость', color: '#D9EAD3', skills: [
      s('stop', 'СТОП', ' – остановись'),
      s('pros_cons', '«За» и «против»'),
      s('tipp', 'Физиологические методы (ТРУД):', ' холодная вода, интенсивная физнагрузка, медленное дыхание, сканирование и расслабление тела'),
      s('distract', 'Отвлечение с помощью мудрого разума (ПЕРЕЖИТь)'),
      s('self_soothe', '5 органов чувств', ' – забота о себе'),
      s('improve', 'Улучшить момент (ПОПРАВьте_Момент)'),
      s('radical_acceptance', 'Радикальное принятие'),
      s('turning_mind', 'Поворот сознания, готовность, полуулыбка и ладони готовности'),
      s('mindful_thoughts', 'Осознанность к текущим мыслям'),
    ],
  },
  {
    id: 'emotion', title: 'Навыки эмоциональной регуляции', short: 'Эмоциональная регуляция', color: '#D0E0E3', skills: [
      s('check_facts', 'Проверка фактов'),
      s('opposite_action', 'Противоположное действие'),
      s('problem_solving', 'Решение проблемы'),
      s('accumulate', 'А', ' – аккумулировать положительные эмоции'),
      s('build_mastery', 'В', ' – вырабатывать мастерство'),
      s('cope_ahead', 'С', ' – справляться заранее'),
      s('please', 'Навыки ЗАБОТА', ' – снижение уязвимости. Еда, сон, лекарства, физ. нагрузка'),
      s('mindful_emotions', 'Осознанность к текущим эмоциям'),
    ],
  },
  {
    id: 'interpersonal', title: 'Навыки межличностной эффективности', short: 'Межличностная эффективность', color: '#EAD1DC', skills: [
      s('dear_man', 'ПОПРОСИ', ' – эффективность достижения целей'),
      s('give', 'ДРУГ', ' – эффективность взаимоотношений'),
      s('fast', 'ЧЕСТь', ' – эффективность самоуважения'),
    ],
  },
];

export const ALL_SKILLS: Skill[] = SECTIONS.flatMap(sec => sec.skills);
export const SKILL_IDS: string[] = ALL_SKILLS.map(x => x.id);
export const skillById = (id: string) => ALL_SKILLS.find(x => x.id === id);
export const skillText = (sk: Skill) => sk.bold + sk.rest;
export const sectionOf = (id: string) => SECTIONS.find(sec => sec.skills.some(x => x.id === id));

/** Расшифровка оценок 0–7 — слово в слово как в инструкции и бланке. */
export const SCORE_TEXT = [
  'не думал(а) о навыках и не использовал(а)',
  'думал(а) о навыках, не хотел(а) применять, не использовал(а)',
  'думал(а) о навыках, хотел(а) применить, но не использовал(а)',
  'старался(ась), но не смог(ла) применить навыки',
  'старался(ась), смог(ла) применить навыки, но они не помогли',
  'старался(ась), смог(ла) применить навыки, они помогли',
  'использовал(а) навыки, не стараясь (автоматически), они не помогли',
  'использовал(а) навыки, не стараясь (автоматически), они помогли',
];

/** Навыки отмечаются только при оценке 4–7. */
export const scoreAllowsSkills = (score: number) => score >= 4;
