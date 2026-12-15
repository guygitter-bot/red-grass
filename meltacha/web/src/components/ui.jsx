// רכיבים קטנים שחוזרים בכל המסכים
import { useState } from 'react';

export function PageHead({ title, sub, children }) {
  return (
    <div className="mx-auto flex max-w-[1400px] flex-wrap items-end justify-between gap-4 px-4 pt-8 pb-5 lg:px-8 lg:pt-12 lg:pb-8">
      <div>
        <h1 className="display text-[3.25rem] lg:text-[5rem]">{title}</h1>
        <span className="rule-spectrum mt-2 block w-16" aria-hidden="true" />
        {sub && <p className="mt-2 text-[0.9375rem] text-muted num">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export const Wrap = ({ children, className = '' }) => <div className={`mx-auto max-w-[1400px] px-4 lg:px-8 ${className}`}>{children}</div>;

export function ErrorNote({ error, className = '' }) {
  if (!error) return null;
  return (
    <div role="alert" className={`border border-bad px-4 py-3 text-[0.9375rem] text-bad ${className}`}>
      {error.message || String(error)}
      {error.detail && <p className="mt-1 text-xs opacity-70 [direction:ltr] text-left">{error.detail}</p>}
    </div>
  );
}

// כפתור שמבקש לחיצה שנייה לפני פעולה שאי אפשר לבטל
export function ConfirmButton({ onConfirm, children, confirmText = 'בטוח? ללחוץ שוב', className = '' }) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={() => (armed ? onConfirm() : setArmed(true))}
      onBlur={() => setArmed(false)}
    >
      {armed ? confirmText : children}
    </button>
  );
}

export function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="label text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
