// Переходы между экранами через историю браузера, чтобы «Назад» на Android и свайп назад на iPhone
// возвращали на предыдущий экран, а не закрывали приложение.
// Под главным экраном лежит запись-«страж»: «Назад» на главном экране попадает на неё,
// и мы решаем сами — показать подсказку или выйти.
import { useCallback, useEffect, useRef, useState } from 'react';
import { isIos } from './install';

export type Tab = 'today' | 'week' | 'weeks' | 'stats' | 'settings';
/** depth — сколько шагов назад до главного экрана. */
export type Screen = { tab: Tab; weekDate?: string; survey?: string; depth: number };

export const HOME: Screen = { tab: 'today', depth: 0 };
const EXIT_WINDOW_MS = 2000;

export function useNav() {
  const [screen, setScreen] = useState<Screen>(() => (history.state?.s as Screen | undefined) ?? HOME);
  const [toast, setToast] = useState('');
  const current = useRef(screen);
  current.current = screen;
  const lastExitTap = useRef(-Infinity); // performance.now() не зависит от часов телефона
  /** Обработчик «Назад» текущего экрана (опрос: предыдущий вопрос). true — обработал сам. */
  const backHandler = useRef<(() => boolean) | null>(null);
  /** Выход из экрана кнопкой приложения: этот «Назад» экран не перехватывает. */
  const leaving = useRef(false);

  useEffect(() => {
    if (!history.state?.s) {
      history.replaceState({ guard: true }, '');
      history.pushState({ s: HOME }, '');
    }
    let toastTimer: ReturnType<typeof setTimeout> | undefined;
    const onPop = (e: PopStateEvent) => {
      const own = leaving.current;
      leaving.current = false;
      if (!own && backHandler.current?.()) {
        history.pushState({ s: current.current }, ''); // остались на том же экране
        return;
      }
      const s = e.state?.s as Screen | undefined;
      if (s) { setScreen(s); return; }

      // Дошли до «стража»: «Назад» на главном экране
      if (!isIos() && performance.now() - lastExitTap.current < EXIT_WINDOW_MS) {
        history.back(); // второе нажатие — выходим
        return;
      }
      lastExitTap.current = performance.now();
      history.pushState({ s: HOME }, '');
      setScreen(HOME);
      if (!isIos()) {
        setToast('Нажмите «Назад» ещё раз, чтобы выйти');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => setToast(''), EXIT_WINDOW_MS);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => { window.removeEventListener('popstate', onPop); clearTimeout(toastTimer); };
  }, []);

  /** Новый экран поверх текущего: «Назад» вернёт сюда. */
  const go = useCallback((next: Omit<Screen, 'depth'>) => {
    const s = { ...next, depth: current.current.depth + 1 };
    history.pushState({ s }, '');
    setScreen(s);
  }, []);

  /** Заменить текущий экран (листание недель, переход между вкладками). */
  const replace = useCallback((next: Omit<Screen, 'depth'>) => {
    const s = { ...next, depth: current.current.depth };
    history.replaceState({ s }, '');
    setScreen(s);
  }, []);

  const back = useCallback(() => history.back(), []);

  /** Закрыть текущий экран (опрос сохранён или вышли из него кнопкой). */
  const leave = useCallback(() => {
    leaving.current = true;
    backHandler.current = null;
    history.back();
  }, []);

  /** Вкладка нижнего меню: «Сегодня» — возврат на главный, остальные — один шаг от главного. */
  const tab = useCallback((t: Tab, weekDate?: string) => {
    const d = current.current.depth;
    if (t === 'today') { if (d > 0) history.go(-d); return; }
    if (d === 0) go({ tab: t, weekDate });
    else replace({ tab: t, weekDate });
  }, [go, replace]);

  return { screen, go, replace, back, leave, tab, toast, backHandler };
}
