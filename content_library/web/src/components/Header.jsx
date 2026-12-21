// הכותרת האדומה עם המספרים הגדולים
import { fmt } from '../lib/format';
import { PAGES, isPosted, totalViews } from '../lib/model';

// page = united / haifa. הצבע (אדום / ירוק) מגיע ממחלקת page-haifa על html (App.jsx)
export default function Header({ lib, page = 'united', wide = false }) {
  const name = PAGES.find(([p]) => p === page)?.[1] || '';
  const onPlan = location.hash.startsWith(`#/p/${page}/plan`);
  const onPhotos = location.hash.startsWith(`#/p/${page}/photos`);
  const posted = lib.items.filter((i) => isPosted(lib.stats[i.id])).length;
  const views = lib.items.reduce((a, i) => a + totalViews(lib.stats[i.id]), 0);
  const kpi = [
    [lib.items.length, 'סרטונים'],
    [posted, 'עלו לרשתות'],
    [fmt(views), 'צפיות בסך הכול'],
  ];
  return (
    <header className="bg-red text-white" style={{ paddingTop: 'max(18px, env(safe-area-inset-top))' }}>
      <div className={`${wide ? 'max-w-6xl' : 'max-w-5xl'} mx-auto px-4 pb-5`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <a href="#/" className="inline-flex items-center min-h-11 -mt-2 text-sm font-semibold opacity-90">
              → כל העמודים
            </a>
            <h1 className="text-4xl font-extrabold leading-tight">{name}</h1>
            <p className="opacity-85 text-sm mt-1">ספריית תוכן</p>
          </div>
          <a href="#/settings" aria-label="הגדרות" className="shrink-0 w-11 h-11 grid place-items-center rounded-full bg-black/15">
            <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
          </a>
        </div>
        <nav className="flex flex-wrap gap-2 mt-4" aria-label="מסכים">
          {[
            [`#/p/${page}`, 'ספרייה', !onPlan && !onPhotos],
            [`#/p/${page}/plan`, 'לוח תכנון', onPlan],
            [`#/p/${page}/photos`, 'בנק תמונות', onPhotos],
          ].map(([href, label, on]) => (
            <a key={href} href={href} aria-current={on ? 'page' : undefined} className={`min-h-11 px-4 rounded-full inline-flex items-center font-bold ${on ? 'bg-white text-red2' : 'bg-black/15'}`}>
              {label}
            </a>
          ))}
        </nav>
        <div className="grid grid-cols-3 gap-2.5 mt-4">
          {kpi.map(([n, l]) => (
            <div key={l} className="bg-black/20 rounded-xl px-3 py-2.5">
              <b className="block text-2xl leading-tight">{n}</b>
              <span className="text-xs opacity-90">{l}</span>
            </div>
          ))}
        </div>
      </div>
    </header>
  );
}
