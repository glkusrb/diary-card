// Каркас (этап 1). Экраны опроса, недели и настроек появятся на этапах 2–5.
import { useEffect, useState } from 'react';
import { DiaryStore } from './lib/db';
import { humanDate, shortDate, weekEnd, weekStart } from './lib/dates';

export function App() {
  const [today, setToday] = useState<string>();

  useEffect(() => {
    // Просим браузер не удалять данные при нехватке места
    navigator.storage?.persist?.().catch(() => {});
    DiaryStore.open().then(s => s.today()).then(setToday);
  }, []);

  if (!today) return null;
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: 'max(16px, env(safe-area-inset-top)) 16px', fontSize: 16 }}>
      <h1 style={{ fontSize: 22 }}>Дневниковая карточка</h1>
      <p>Сегодня: {humanDate(today)}</p>
      <p>Неделя: {shortDate(weekStart(today))} – {shortDate(weekEnd(today))}</p>
    </main>
  );
}
