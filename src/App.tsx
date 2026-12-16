import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_SETTINGS, DiaryStore, type Settings } from './lib/db';
import { logicalToday } from './lib/dates';
import { InstallIos } from './screens/InstallIos';
import { Setup } from './screens/Setup';
import { mustInstallFirst } from './lib/install';
import { InstallCard } from './ui/InstallCard';
import { Survey } from './screens/Survey';
import { Today } from './screens/Today';

type Screen = { name: 'today' } | { name: 'survey'; date: string };

export function App() {
  const [store, setStore] = useState<DiaryStore>();
  const [settings, setSettings] = useState<Settings | null>();
  const [today, setToday] = useState<string>();
  const [screen, setScreen] = useState<Screen>({ name: 'today' });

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

  const open = (date: string) => { if (date <= today) setScreen({ name: 'survey', date }); };
  return (
    <main className="app">
      {screen.name === 'survey' ? (
        <Survey key={screen.date} store={store} date={screen.date} today={today}
          learned={settings.learnedSkills} onExit={() => setScreen({ name: 'today' })} />
      ) : (
        <>
          <InstallCard />
          <Today store={store} today={today} onOpen={open} />
        </>
      )}
    </main>
  );
}
