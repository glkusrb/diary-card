// Первый запуск: имя и изученные навыки. Этот же блок используется в настройках.
import { useState } from 'react';
import type { Settings } from '../lib/db';
import { SECTIONS } from '../lib/skills';

export function SkillPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter(x => x !== id) : [...value, id]);
  return (
    <div className="stack">
      {SECTIONS.map(sec => {
        const ids = sec.skills.map(s => s.id);
        const on = ids.filter(id => value.includes(id)).length;
        const allOn = on === ids.length;
        return (
          <div className="card" key={sec.id}>
            <div className="picker-head">
              <span className="section-tag" style={{ background: sec.color }}>{sec.short}</span>
              <label className="all">
                <input type="checkbox" checked={allOn} aria-label={`Все: ${sec.title}`}
                  ref={el => { if (el) el.indeterminate = on > 0 && !allOn; }}
                  onChange={() => onChange(allOn ? value.filter(id => !ids.includes(id)) : [...new Set([...value, ...ids])])} />
                все
              </label>
            </div>
            <div>
              {sec.skills.map(sk => (
                <label className="check" key={sk.id}>
                  <input type="checkbox" checked={value.includes(sk.id)} onChange={() => toggle(sk.id)} />
                  <span><b>{sk.bold}</b>{sk.rest}</span>
                </label>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Setup({ initial, onSave }: { initial: Settings; onSave: (s: Settings) => void }) {
  const [name, setName] = useState(initial.name);
  const [learned, setLearned] = useState(initial.learnedSkills);
  return (
    <>
      <h1>Дневниковая карточка</h1>
      <p className="muted">Карточка заполняется каждый день: оценка 0–7 и навыки, которые вы применили.
        Записи хранятся только на этом телефоне.</p>
      <div className="card">
        <label className="field">
          <span>Как подписать карточку</span>
          <input type="text" value={name} onChange={e => setName(e.target.value)}
            placeholder="ФИО, инициалы или ник" autoComplete="off" />
        </label>
      </div>
      <h2>Какие навыки вы уже изучили?</h2>
      <p className="muted small">В опросе будут только они. Список можно поменять в настройках.</p>
      <SkillPicker value={learned} onChange={setLearned} />
      <button className="btn primary big" disabled={!name.trim()}
        onClick={() => onSave({ ...initial, name: name.trim(), learnedSkills: learned })}>
        Готово
      </button>
    </>
  );
}
