import type { ReactNode } from 'react';

/** Спокойное окно подтверждения снизу экрана. */
export function Confirm({ title, children, yes, no, onYes, onNo }: {
  title: string; children?: ReactNode; yes: string; no: string; onYes: () => void; onNo: () => void;
}) {
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label={title} onClick={onNo}>
      <div className="card modal" onClick={e => e.stopPropagation()}>
        <h2>{title}</h2>
        {children}
        <div className="stack">
          <button className="btn primary big" onClick={onYes}>{yes}</button>
          <button className="btn big" onClick={onNo}>{no}</button>
        </div>
      </div>
    </div>
  );
}
