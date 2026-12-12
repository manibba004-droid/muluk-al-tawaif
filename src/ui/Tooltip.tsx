import { useState, type ReactNode } from 'react';

export interface BreakdownRow { label: string; value: string; tone?: 'positive' | 'negative' }

/** Hover-triggered nested breakdown tooltip with itemized math. */
export default function BreakdownTooltip({ title, rows, total, children }: {
  title: string; rows: BreakdownRow[]; total?: string; children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <span className="breakdownWrap"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      tabIndex={0}>
      {children}
      {open && (
        <span className="breakdownTip" role="tooltip">
          <strong>{title}</strong>
          {rows.map((row) => (
            <span key={row.label} className="breakdownRow">
              <span>{row.label}</span>
              <b className={row.tone ?? ''}>{row.value}</b>
            </span>
          ))}
          {total && (
            <span className="breakdownRow total">
              <span>=</span><b>{total}</b>
            </span>
          )}
        </span>
      )}
    </span>
  );
}
