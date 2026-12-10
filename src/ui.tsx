import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { useDesign } from './design';
import { monthLabel } from './lib/format';
import { Ransom } from './royal/Ransom';

export function Modal({
  title,
  onClose,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} title="Schließen" aria-label="Schließen">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-foot">{footer}</div>
      </div>
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Badge({ tone, children, title }: { tone: string; children: ReactNode; title?: string }) {
  return (
    <span className={`badge badge-${tone}`} title={title}>
      {children}
    </span>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'pos' | 'neg' | 'accent';
}) {
  return (
    <div className="card stat">
      <div className="stat-label">{label}</div>
      <div className={`stat-value${tone ? ` tone-${tone}` : ''}`}>{value}</div>
      {sub ? <div className="stat-sub">{sub}</div> : null}
    </div>
  );
}

export function Progress({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={`progress-bar${max > 0 && value >= max ? ' done' : ''}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function MonthNav({
  year,
  month,
  onChange,
  onToday,
}: {
  year: number;
  month: number;
  onChange: (year: number, month: number) => void;
  onToday: () => void;
}) {
  const step = (delta: number) => {
    const total = year * 12 + (month - 1) + delta;
    onChange(Math.floor(total / 12), (total % 12) + 1);
  };
  return (
    <div className="month-nav">
      <button className="icon-btn" onClick={() => step(-1)} title="Voriger Monat" aria-label="Voriger Monat">
        <ChevronLeft size={18} />
      </button>
      <span className="month-nav-label" key={`${year}-${month}`}>
        {monthLabel(year, month)}
      </span>
      <button className="icon-btn" onClick={() => step(1)} title="Nächster Monat" aria-label="Nächster Monat">
        <ChevronRight size={18} />
      </button>
      <button className="btn btn-sm" onClick={onToday}>
        Heute
      </button>
    </div>
  );
}

export function ProjectDot({ color }: { color: string }) {
  return <span className="dot" style={{ background: color }} />;
}

export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  const { design } = useDesign();
  return (
    <header className="page-head">
      <div>
        {design === 'royal' ? (
          <h1 aria-label={title}>
            <Ransom text={title} />
          </h1>
        ) : (
          <h1>{title}</h1>
        )}
        {sub ? <p className="muted">{sub}</p> : null}
      </div>
      {children ? <div className="page-actions">{children}</div> : null}
    </header>
  );
}
