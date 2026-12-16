// Передача готового файла. navigator.share() вызывается прямо из нажатия на «Поделиться»,
// поэтому файл готовится заранее, отдельной кнопкой.

export function canShareFile(file: File): boolean {
  try {
    return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [file] });
  } catch {
    return false;
  }
}

/** true — отправлено или отменено пользователем; false — телефон не умеет делиться таким файлом. */
export async function shareFile(file: File): Promise<boolean> {
  if (!canShareFile(file)) return false;
  try {
    await navigator.share({ files: [file], title: file.name });
  } catch (err) {
    if ((err as Error).name === 'AbortError') return true; // пользователь закрыл меню — это не ошибка
    throw err;
  }
  return true;
}

export function saveFile(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
