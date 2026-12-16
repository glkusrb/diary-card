// Заполняет исходный бланк template.docx данными недели. Вёрстка бланка не меняется.
// JSZip, DOMParser, XMLSerializer передаются снаружи: в браузере нативные, в тестах @xmldom/xmldom.
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

// Номера строк второй таблицы (считая с 0). Строки 2, 10, 20, 29 — заголовки разделов.
export const DIARY_ROW = 1;
export const SKILL_ROWS = {
  wise_mind: 3, observe: 4, describe: 5, participate: 6, nonjudgmental: 7, one_mindful: 8, effective: 9,
  stop: 11, pros_cons: 12, tipp: 13, distract: 14, self_soothe: 15, improve: 16, radical_acceptance: 17,
  turning_mind: 18, mindful_thoughts: 19,
  check_facts: 21, opposite_action: 22, problem_solving: 23, accumulate: 24, build_mastery: 25, cope_ahead: 26,
  please: 27, mindful_emotions: 28,
  dear_man: 30, give: 31, fast: 32,
};

const kids = (el, name) => Array.from(el.childNodes).filter(n => n.namespaceURI === W && n.localName === name);
const all = (el, name) => Array.from(el.getElementsByTagNameNS(W, name));

function addRun(doc, p, text, { font, size = 20, bold = false } = {}) {
  const mk = (n, attrs = {}) => {
    const e = doc.createElementNS(W, 'w:' + n);
    for (const [k, v] of Object.entries(attrs)) e.setAttributeNS(W, 'w:' + k, v);
    return e;
  };
  const r = mk('r'), pr = mk('rPr');
  if (font) pr.appendChild(mk('rFonts', { ascii: font, hAnsi: font, eastAsia: font, cs: font }));
  if (bold) pr.appendChild(mk('b'));
  pr.appendChild(mk('sz', { val: String(size) }));
  r.appendChild(pr);
  const t = mk('t');
  t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
  t.appendChild(doc.createTextNode(text));
  r.appendChild(t);
  p.appendChild(r);
}

function setCell(doc, cell, text, opts) {
  const p = kids(cell, 'p')[0];
  let pPr = kids(p, 'pPr')[0];
  if (!pPr) { pPr = doc.createElementNS(W, 'w:pPr'); p.insertBefore(pPr, p.firstChild); }
  kids(pPr, 'jc').forEach(n => pPr.removeChild(n));
  const jc = doc.createElementNS(W, 'w:jc');
  jc.setAttributeNS(W, 'w:val', 'center');
  // По схеме OOXML jc стоит раньше этих элементов
  const after = Array.from(pPr.childNodes).find(n =>
    ['textDirection', 'textAlignment', 'textboxTightWrap', 'outlineLvl', 'divId', 'cnfStyle', 'rPr', 'sectPr', 'pPrChange'].includes(n.localName));
  pPr.insertBefore(jc, after || null);
  addRun(doc, p, text, opts);
}

/**
 * week = { name: string, startDay: 0..6, days: [Пн..Вс] }
 * days[i] = { score: 0..7 | null, skills: string[], diaryFilled: boolean }
 * Индекс всегда 0 = Пн ... 6 = Вс (порядок столбцов бланка), даже если неделя начинается с пятницы.
 */
export async function fillDocx(templateBytes, week, { JSZip, DOMParser, XMLSerializer, outType = 'blob' }) {
  const zip = await JSZip.loadAsync(templateBytes);
  const path = 'word/document.xml';
  const doc = new DOMParser().parseFromString(await zip.file(path).async('string'), 'application/xml');
  const [scoreTable, skillTable] = all(doc, 'tbl');
  const cells = (table, row) => kids(kids(table, 'tr')[row], 'tc');
  const tick = cell => setCell(doc, cell, '✓', { font: 'Segoe UI Symbol', size: 22 });

  const nameP = all(doc, 'p').find(p => all(p, 't').map(t => t.textContent).join('').startsWith('ФИО'));
  addRun(doc, nameP, week.name, { size: 24 });

  // Жёлтым в образце выделен «Чт»: переносим выделение на день начала недели.
  const head = cells(skillTable, 0);
  head.forEach(c => all(c, 'highlight').forEach(h => h.parentNode.removeChild(h)));
  all(head[week.startDay + 1], 'r').forEach(r => {
    let pr = kids(r, 'rPr')[0];
    if (!pr) { pr = doc.createElementNS(W, 'w:rPr'); r.insertBefore(pr, r.firstChild); }
    const h = doc.createElementNS(W, 'w:highlight');
    h.setAttributeNS(W, 'w:val', 'yellow');
    const after = Array.from(pr.childNodes).find(n =>
      ['u', 'effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout', 'specVanish', 'oMath'].includes(n.localName));
    pr.insertBefore(h, after || null);
  });

  week.days.forEach((d, i) => {
    if (d.score !== null && d.score !== undefined) setCell(doc, cells(scoreTable, 0)[i + 1], String(d.score), { size: 24, bold: true });
    if (d.diaryFilled) tick(cells(skillTable, DIARY_ROW)[i + 1]);
    for (const id of d.skills) tick(cells(skillTable, SKILL_ROWS[id])[i + 1]);
  });

  zip.file(path, new XMLSerializer().serializeToString(doc));
  return zip.generateAsync({ type: outType, compression: 'DEFLATE',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
