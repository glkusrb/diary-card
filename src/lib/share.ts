// Сохранение готового файла на телефон.
// Android и компьютер: обычное скачивание в «Загрузки».
// iPhone: из приложения на экране «Домой» скачивание работает ненадёжно, поэтому открываем
// системное окно, где есть «Сохранить в Файлы». Вызывается прямо из нажатия.
import { isIos } from './install';

export type SaveResult = 'downloaded' | 'sheet' | 'cancelled';

function canShareFile(file: File): boolean {
  try {
    return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [file] });
  } catch {
    return false;
  }
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function saveToPhone(file: File): Promise<SaveResult> {
  if (isIos() && canShareFile(file)) {
    try {
      await navigator.share({ files: [file] });
      return 'sheet';
    } catch (err) {
      if ((err as Error).name === 'AbortError') return 'cancelled'; // закрыли окно — это не ошибка
      // если окно не открылось — пробуем обычное скачивание
    }
  }
  download(file);
  return 'downloaded';
}

export const savedMessage = (r: SaveResult) =>
  r === 'downloaded' ? `Файл сохранён в «Загрузки»${isIos() ? ' (приложение «Файлы»)' : ''}.`
    : r === 'sheet' ? 'Если выбрали «Сохранить в Файлы» — файл в приложении «Файлы».'
      : '';
