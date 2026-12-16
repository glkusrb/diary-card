import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

// Просим телефон не удалять записи при нехватке памяти (ТЗ, раздел 7).
// Android решает сам, установленному приложению обычно разрешает; ответ ни на что не влияет.
navigator.storage?.persist?.().catch(() => {});

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
