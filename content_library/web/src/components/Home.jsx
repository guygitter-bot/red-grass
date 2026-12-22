// מסך הבית: "היום" (מה להעלות עכשיו בכל עמוד), ומתחת שני ריבועים – הספרייה של כל עמוד (יונייטד / חיפה).
import { fmt } from '../lib/format';
import Today from './Today';
import { PAGES, isPosted, totalViews } from '../lib/model';

// צבע וצורה לכל עמוד (בלי סמלי מועדון – רק אות וצבע)
const LOOK = {
  united: { bg: 'bg-red', letter: 'U', ring: 'ring-red2' },
  haifa: { bg: 'bg-green', letter: 'H', ring: 'ring-green2' },
};

export default function Home({ lib, drafts, loading, checking, error, onRetry, onSavePlan }) {
  return (
    <>
      <header className="bg-card border-b border-line" style={{ paddingTop: 'max(18px, env(safe-area-inset-top))' }}>
        <div className="max-w-5xl mx-auto px-4 pb-4 flex items-start justify-between gap-3">
          <div>
            <h1 className="text-4xl font-extrabold leading-tight">ספריית תוכן</h1>
            <p className="text-muted text-sm mt-1">מה להעלות היום, ומה הבא בתור</p>
          </div>
          <a href="#/settings" aria-label="הגדרות" className="shrink-0 w-11 h-11 grid place-items-center rounded-full bg-line">
            <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
          </a>
        </div>
      </header>
      <main className="max-w-5xl mx-auto p-4 pb-16">
        {error && (
          <p className="bg-card border border-line rounded-xl p-3 mb-3 text-sm">
            {error} ·{' '}
            <button onClick={onRetry} className="text-red2 font-semibold min-h-11">
              לנסות שוב
            </button>
          </p>
        )}
        <Today lib={lib} drafts={drafts} checking={checking} onSavePlan={onSavePlan} />
        <h2 className="text-2xl font-extrabold mb-3">כל הסרטונים</h2>
        <div className="grid grid-cols-2 gap-3 lg:gap-5">
          {PAGES.map(([page, name]) => {
            const items = lib.items.filter((i) => i.page === page);
            const posted = items.filter((i) => isPosted(lib.stats[i.id])).length;
            const views = items.reduce((a, i) => a + totalViews(lib.stats[i.id]), 0);
            const look = LOOK[page];
            return (
              <a
                key={page}
                href={`#/p/${page}`}
                className={`${look.bg} text-white min-h-44 gap-6 rounded-3xl p-4 lg:p-6 flex flex-col justify-between relative overflow-hidden shadow-md ring-1 ring-black/10 active:scale-[0.98] transition-transform`}
              >
                <span aria-hidden="true" className="absolute -bottom-6 -start-4 text-[11rem] lg:text-[16rem] font-black leading-none opacity-15 select-none">
                  {look.letter}
                </span>
                <h2 className="relative text-xl sm:text-3xl lg:text-4xl font-extrabold leading-tight">{name}</h2>
                <div className="relative">
                  <b className="block text-4xl lg:text-5xl leading-none">{loading && !items.length ? '…' : items.length}</b>
                  <span className="text-sm opacity-90">סרטונים</span>
                  <p className="text-sm mt-2 opacity-95">
                    {fmt(views)} צפיות
                    {posted ? ` · ${posted} עלו` : ''}
                  </p>
                </div>
              </a>
            );
          })}
        </div>
      </main>
    </>
  );
}
