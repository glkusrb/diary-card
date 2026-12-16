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
import { Settings as SettingsScreen } from './screens/Settings';
import { weekStart } from './lib/dates';
import { useNav, type Tab } from './lib/nav';

const TABS: { id: Tab; title: string }[] = [
  { id: 'today', title: 'Сегодня' },
  { id: 'week', title: 'Неделя' },
  { id: 'weeks', title: 'Недели' },
  { id: 'settings', title: 'Настройки' },
];

export function App() {
  const [store, setStore] = useState<DiaryStore>();
  const [settings, setSettings] = useState<Settings | null>();
  const [today, setToday] = useState<string>();
  const nav = useNav();
  const { screen } = nav;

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

  // Опрос открывается поверх экрана и по «Назад» возвращает на него
  const open = (date: string) => { if (date <= today) nav.go({ tab: screen.tab, weekDate: screen.weekDate, survey: date }); };
  const exitSurvey = nav.leave;
  const weekDate = screen.weekDate ?? today;

  if (screen.survey) {
    return (
      <main className="app">
        <Survey key={screen.survey} store={store} date={screen.survey} today={today}
          learned={settings.learnedSkills} onExit={exitSurvey}
          registerBack={h => { nav.backHandler.current = h; }} />
        {nav.toast && <div className="toast" role="status">{nav.toast}</div>}
      </main>
    );
  }

  return (
    <>
      <main className="app with-tabs">
        {screen.tab === 'today' && (
          <>
            <InstallCard />
            <Today store={store} today={today} onOpen={open} onBackup={() => nav.tab('settings')} />
          </>
        )}
        {screen.tab === 'week' && (
          <Week store={store} today={today} weekDate={weekDate} learned={settings.learnedSkills}
            onOpen={open} onWeek={d => nav.replace({ tab: 'week', weekDate: d })} />
        )}
        {screen.tab === 'settings' && (
          <SettingsScreen store={store} settings={settings} onSaved={setSettings} />
        )}
        {screen.tab === 'weeks' && (
          <Weeks store={store} today={today} onOpenWeek={d => nav.go({ tab: 'week', weekDate: d })} />
        )}
      </main>
      <nav className="tabbar" aria-label="Разделы">
        {TABS.map(t => (
          <button key={t.id} className={screen.tab === t.id ? 'active' : ''} aria-current={screen.tab === t.id ? 'page' : undefined}
            onClick={() => nav.tab(t.id, t.id === 'week' ? weekStart(today) : undefined)}>
            {t.title}
          </button>
        ))}
      </nav>
      {nav.toast && <div className="toast" role="status">{nav.toast}</div>}
    </>
  );
}
