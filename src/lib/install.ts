// Установка на экран «Домой».

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let deferred: InstallPrompt | null = null;
const listeners = new Set<() => void>();

// Chrome на Android присылает это событие, когда приложение можно установить
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferred = e as InstallPrompt;
  listeners.forEach(f => f());
});
window.addEventListener('appinstalled', () => {
  deferred = null;
  listeners.forEach(f => f());
});

export const canPromptInstall = () => deferred !== null;
export function onInstallChange(f: () => void) {
  listeners.add(f);
  return () => { listeners.delete(f); };
}
export async function promptInstall() {
  if (!deferred) return;
  await deferred.prompt();
  await deferred.userChoice;
  deferred = null;
  listeners.forEach(f => f());
}

export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** iPhone/iPad (в том числе iPad, который притворяется Mac). */
export function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

/** На iPhone у Safari и у иконки на экране «Домой» разные хранилища: в Safari не заполняем. */
export const mustInstallFirst = () => isIos() && !isStandalone();
