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

// הכתם הנוזלי: SVG מוטמע (בלי תמונות ובלי מסנני טשטוש), תנועה איטית ב-CSS בלבד
export function Blob({ className = '', id = 'bl' }) {
  return (
    <div className={`blob ${className}`} aria-hidden="true">
      <div className="blob-a">
        <svg viewBox="0 0 900 620" preserveAspectRatio="xMidYMid meet">
          <defs>
            <radialGradient id={`${id}-a`} cx="55%" cy="42%" r="62%">
              <stop offset="0" stopColor="#f8b58a" />
              <stop offset=".34" stopColor="#f0787a" />
              <stop offset=".62" stopColor="#b05a9a" />
              <stop offset="1" stopColor="#2b4aa8" />
            </radialGradient>
            <linearGradient id={`${id}-b`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#2b4aa8" stopOpacity=".95" />
              <stop offset=".55" stopColor="#1e3a8a" stopOpacity=".7" />
              <stop offset="1" stopColor="#1e3a8a" stopOpacity="0" />
            </linearGradient>
            <radialGradient id={`${id}-c`} cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="#ffd2b0" stopOpacity=".95" />
              <stop offset="1" stopColor="#f5a27d" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path fill={`url(#${id}-a)`} d="M30 330C40 205 215 80 372 138C505 188 560 52 705 66C835 80 890 205 842 305C796 402 660 380 604 462C540 560 335 596 205 524C95 464 20 440 30 330Z" />
          <path fill={`url(#${id}-b)`} d="M30 330C40 205 215 80 372 138C430 160 455 190 440 250C418 330 300 360 250 450C215 512 150 530 100 480C50 432 24 392 30 330Z" />
          <ellipse cx="560" cy="250" rx="190" ry="120" fill={`url(#${id}-c)`} />
        </svg>
      </div>
    </div>
  );
}

// פס צד אנכי (קישוט): תוויות מסובבות וקווים קצרים
export function VRail({ labels = ['על הגל', 'שידור', 'פעם בשבוע', 'רדיו'] }) {
  return (
    <div className="vrail" aria-hidden="true">
      {labels.map((l, i) => (
        <div key={l} className="flex flex-col items-center gap-3">
          {i > 0 && <b />}
          <span>{l}</span>
        </div>
      ))}
    </div>
  );
}

// כפתור קורל עם ריבוע בהיר קטן בקצה
export function Cta({ href, children, className = '', ...rest }) {
  return (
    <span className={`cta ${className}`}>
      <a href={href} className="btn btn-air btn-lg" {...rest}>{children}</a>
      <span className="sq" aria-hidden="true" />
    </span>
  );
}

// חץ דק בתוך כפתור עגול (dir=start: לצד תחילת השורה, כלומר ימינה בעברית)
export function Arrow({ dir = 'end' }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: dir === 'end' ? 'none' : 'scaleX(-1)' }}>
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

export function Logo({ light = false }) {
  return (
    <a href="#/" className={`flex items-center gap-2.5 ${light ? 'text-white' : 'text-ink'}`} aria-label="על הגל – דף הבית">
      <span className="flex h-6 items-center gap-[3px]" dir="ltr" aria-hidden="true">
        {[40, 70, 100, 60, 35].map((h, i) => (
          <i key={i} className={`block w-[3px] rounded-sm ${i === 2 ? 'bg-air' : 'bg-current'}`} style={{ height: `${h}%` }} />
        ))}
      </span>
      <span className="display text-[1.9rem] leading-none tracking-[.14em]">על הגל</span>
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
      className={`circ circ-peri !h-9 !w-9 !text-ink !border-line ${className}`}
      onClick={() => {
        const next = dark ? 'light' : 'dark';
        setTheme(next);
        setDark(next === 'dark');
      }}
      aria-label={dark ? 'מעבר למצב יום' : 'מעבר למצב לילה'}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
          </>
        ) : (
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
        )}
      </svg>
    </button>
  );
}

export function Header({ right, nav }) {
  return (
    <header className="relative z-10">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 lg:px-8">
        <Logo />
        {nav && <nav className="hidden items-center gap-9 lg:flex">{nav}</nav>}
        <div className="flex items-center gap-2">
          {right}
          <ThemeToggle />
        </div>
      </div>
      <div className="rail-dots mx-4 text-ink/50 lg:mx-8" aria-hidden="true" />
    </header>
  );
}

export function Page({ children, narrow = false, className = '' }) {
  return <main className={`mx-auto w-full px-4 pb-8 pt-6 ${narrow ? 'max-w-xl' : 'max-w-6xl lg:px-8'} ${className}`}>{children}</main>;
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return (
    <div role="alert" className="mb-3 rounded-[2px] border border-air bg-bad-soft px-4 py-3 font-medium">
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
      <div className={`${size} flex flex-none items-center justify-center rounded-[2px] cover-ph ${className}`} aria-hidden="true">
        <Wave bars={7} still className="h-8 text-white/85" />
      </div>
    );
  return <img src={coverUrl(k)} alt={alt} loading="lazy" className={`${size} flex-none rounded-[2px] bg-soft object-cover ${className}`} />;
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
