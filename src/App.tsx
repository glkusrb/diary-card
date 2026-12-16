import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, DiaryStore, type Settings } from './lib/db';
import { logicalToday } from './lib/dates';
import { InstallIos } from './screens/InstallIos';
import { Setup } from './screens/Setup';
import { mustInstallFirst } from './lib/install';
import { InstallCard } from './ui/InstallCard';
import { Survey } from './screens/Survey';
import { Today } from './screens/Today';
import { Week } from './screens/Week';
import { Weeks } from './screens/Weeks';
import { weekStart } from './lib/dates';

type Tab = 'today' | 'week' | 'weeks';
/** Опрос открывается поверх вкладки и возвращает на неё. */
type Screen = { tab: Tab; weekDate?: string; survey?: string };

const TABS: { id: Tab; title: string }[] = [
  { id: 'today', title: 'Сегодня' },
  { id: 'week', title: 'Неделя' },
  { id: 'weeks', title: 'Все недели' },
];

export function App() {
  const [store, setStore] = useState<DiaryStore>();
  const [settings, setSettings] = useState<Settings | null>();
  const [today, setToday] = useState<string>();
  const [screen, setScreen] = useState<Screen>({ tab: 'today' });

  useEffect(() => {
    // Просим браузер не удалять данные при нехватке места
    navigator.storage?.persist?.().catch(() => {});
    DiaryStore.open().then(async s => {
      setStore(s);
      setSettings(await s.getSettings());
    });
  }, []);

  // «Сегодня» пересчитываем при возврате в приложение и раз в минуту: день сменяется в 04:00
  const hour = settings?.dayRolloverHour;
  const refreshToday = useCallback(() => {
    if (hour !== undefined) setToday(logicalToday(new Date(), hour));
  }, [hour]);
  useEffect(() => {
    refreshToday();
    const t = setInterval(refreshToday, 60_000);
    document.addEventListener('visibilitychange', refreshToday);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', refreshToday); };
  }, [refreshToday]);

  useEffect(() => { window.scrollTo(0, 0); }, [screen, settings === null]);

  if (mustInstallFirst()) return <main className="app"><InstallIos /></main>;
  if (!store || settings === undefined) return null;

  if (settings === null) {
    return (
      <main className="app">
        <Setup initial={DEFAULT_SETTINGS} onSave={async s => { await store.saveSettings(s); setSettings(await store.getSettings()); }} />
      </main>
    );
  }
  if (!today) return null;

  const open = (date: string) => { if (date <= today) setScreen(s => ({ ...s, survey: date })); };
  const weekDate = screen.weekDate ?? today;

  if (screen.survey) {
    return (
      <main className="app">
        <Survey key={screen.survey} store={store} date={screen.survey} today={today}
          learned={settings.learnedSkills} onExit={() => setScreen(s => ({ ...s, survey: undefined }))} />
      </main>
    );
  }

  return (
    <>
      <main className="app with-tabs">
        {screen.tab === 'today' && (
          <>
            <InstallCard />
            <Today store={store} today={today} onOpen={open} />
          </>
        )}
        {screen.tab === 'week' && (
          <Week store={store} today={today} weekDate={weekDate} learned={settings.learnedSkills}
            onOpen={open} onWeek={d => setScreen({ tab: 'week', weekDate: d })} />
        )}
        {screen.tab === 'weeks' && (
          <Weeks store={store} today={today} onOpenWeek={d => setScreen({ tab: 'week', weekDate: d })} />
        )}
      </main>
      <nav className="tabbar" aria-label="Разделы">
        {TABS.map(t => (
          <button key={t.id} className={screen.tab === t.id ? 'active' : ''} aria-current={screen.tab === t.id ? 'page' : undefined}
            onClick={() => setScreen({ tab: t.id, weekDate: t.id === 'week' ? weekStart(today) : undefined })}>
            {t.title}
          </button>
        ))}
      </nav>
    </>
  );
}
