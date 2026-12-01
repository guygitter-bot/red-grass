import { useEffect, useState } from 'react';
import { coverUrl } from '../lib/api';
import { STATUS_LABEL } from '../lib/model';
import { getTheme, isDark, setTheme } from '../lib/theme';

// גל קול – עמודות בגבהים שונים (CSS בלבד)
export function Wave({ bars = 24, still = false, className = '' }) {
  return (
    <div className={`wave ${still ? 'wave-still' : ''} ${className}`} aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => (
        <i key={i} style={{ height: `${25 + ((i * 37) % 70)}%`, animationDuration: `${1.1 + ((i * 13) % 9) / 10}s` }} />
      ))}
    </div>
  );
}

export function Logo({ light = false }) {
  return (
    <a href="#/" className={`flex items-center gap-2 ${light ? 'text-white' : 'text-ink'}`} aria-label="על הגל – דף הבית">
      <span className="flex h-8 items-center gap-[3px]" dir="ltr" aria-hidden="true">
        {[40, 70, 100, 60, 35].map((h, i) => (
          <i key={i} className={`block w-[5px] rounded ${i === 2 ? 'bg-air' : 'bg-current'}`} style={{ height: `${h}%` }} />
        ))}
      </span>
      <span className="display text-2xl leading-none">על הגל</span>
    </a>
  );
}

export function ThemeToggle({ className = '' }) {
  const [dark, setDark] = useState(isDark());
  useEffect(() => {
    setDark(isDark(getTheme()));
  }, []);
  return (
    <button
      type="button"
      className={`btn btn-line btn-sm ${className}`}
      onClick={() => {
        const next = dark ? 'light' : 'dark';
        setTheme(next);
        setDark(next === 'dark');
      }}
      aria-label={dark ? 'מעבר למצב יום' : 'מעבר למצב לילה'}
    >
      {dark ? '☀️' : '🌙'}
    </button>
  );
}

export function Header({ right }) {
  return (
    <header className="border-b-[1.5px] border-line">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <Logo />
        <div className="flex items-center gap-2">
          {right}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

export function Page({ children, narrow = false, className = '' }) {
  return <main className={`mx-auto w-full px-4 pb-8 pt-6 ${narrow ? 'max-w-xl' : 'max-w-6xl'} ${className}`}>{children}</main>;
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return (
    <div role="alert" className="mb-3 rounded-2xl border-[1.5px] border-air bg-bad-soft px-4 py-3 font-medium">
      {error}
    </div>
  );
}

export function Notice({ children, tone = 'mint' }) {
  const bg = { mint: 'bg-mint-soft', warn: 'bg-warn-soft', bad: 'bg-bad-soft' }[tone];
  return <div className={`mb-3 rounded-2xl px-4 py-3 ${bg}`}>{children}</div>;
}

export function Spinner({ label = 'טוען…' }) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-muted" role="status">
      <Wave bars={12} className="text-air" />
      <span>{label}</span>
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="mb-4 block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="hint block">{hint}</span>}
    </label>
  );
}

export function Cover({ k, size = 'w-24 h-24', className = '', alt = '' }) {
  if (!k)
    return (
      <div className={`${size} flex flex-none items-center justify-center rounded-2xl bg-deep text-white/80 ${className}`} aria-hidden="true">
        <Wave bars={7} still className="h-8 text-white/70" />
      </div>
    );
  return <img src={coverUrl(k)} alt={alt} loading="lazy" className={`${size} flex-none rounded-2xl bg-soft object-cover ${className}`} />;
}

const STATUS_TONE = { draft: '', pending: 'chip-warn', approved: 'chip-mint', rejected: 'chip-bad', sent: 'chip-mint' };
export const StatusChip = ({ status }) => <span className={`chip ${STATUS_TONE[status] || ''}`}>{STATUS_LABEL[status] || status}</span>;

export function Stars({ value, onChange, label = 'דירוג' }) {
  return (
    <div className="stars flex" role="group" aria-label={label} dir="ltr">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" aria-pressed={value >= n} aria-label={`${n} כוכבים`} onClick={() => onChange(value === n ? 0 : n)}>
          ★
        </button>
      ))}
    </div>
  );
}

// ביטול / אישור לפני פעולה שאי אפשר לבטל
export function Confirm({ text, onYes, onNo, yes = 'כן, למחוק' }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" role="dialog" aria-modal="true">
      <div className="card w-full max-w-sm">
        <p className="mb-4 text-lg font-semibold">{text}</p>
        <div className="flex gap-2">
          <button type="button" className="btn btn-air flex-1" onClick={onYes}>{yes}</button>
          <button type="button" className="btn btn-line flex-1" onClick={onNo}>ביטול</button>
        </div>
      </div>
    </div>
  );
}

export const copyText = async (t) => {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    return false;
  }
};
