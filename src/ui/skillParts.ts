import type { Skill } from '../lib/skills';

/**
 * Название и пояснение навыка для экрана опроса.
 * «Наблюдение:» + «замечать» → название «Наблюдение», пояснение «замечать».
 * «СТОП – остановись» и «А – аккумулировать…» показываем целиком как название.
 */
export function skillParts(sk: Skill) {
  if (sk.bold.endsWith(':')) return { name: sk.bold.slice(0, -1), note: sk.rest.trim() };
  return { name: (sk.bold + sk.rest).trim(), note: '' };
}
