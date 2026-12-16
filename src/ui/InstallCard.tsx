// Android: кнопка «Установить приложение», пока оно открыто во вкладке браузера.
import { useEffect, useState } from 'react';
import { canPromptInstall, onInstallChange, promptInstall } from '../lib/install';

export function InstallCard() {
  const [can, setCan] = useState(canPromptInstall());
  useEffect(() => onInstallChange(() => setCan(canPromptInstall())), []);
  if (!can) return null;
  return (
    <div className="card soft">
      <p>Установите карточку на телефон: она будет открываться с иконки и работать без интернета.</p>
      <button className="btn primary" onClick={promptInstall}>Установить приложение</button>
    </div>
  );
}
