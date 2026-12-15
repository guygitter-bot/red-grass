// המסגרת של האפליקציה: פס הודעות עליון, כותרת עם הלוגו, תפריט במחשב ופס לשוניות בטלפון
import { useEffect, useState } from 'react';
import Icon from './Icon';

const NAV = [
  ['#/', 'בית', 'home'],
  ['#/closet', 'הארון', 'hanger'],
  ['#/looks', 'לוקים', 'looks'],
  ['#/stylist', 'סטייליסט', 'sparkle'],
];

// פס ההודעות: המחמאות האחרונות מתחלפות, כמו "משלוח חינם" בחנות
function Announce({ compliments }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (compliments.length < 2) return undefined;
    const t = setInterval(() => setI((n) => (n + 1) % compliments.length), 5000);
    return () => { clearInterval(t); };
  }, [compliments.length]);
  const c = compliments[i % Math.max(1, compliments.length)];
  return (
    <div className="bg-spectrum">
      <div className="mx-auto flex h-9 max-w-[1400px] items-center justify-center overflow-hidden px-4 text-[0.8125rem]">
        {c ? (
          <a key={i} href={`#/look/${c.outfitId}`} className="ticker-in truncate hover:underline underline-offset-4">
            <span className="label me-2 opacity-70">מחמאה אחרונה</span>
            ״{c.text}״{c.from ? ` – ${c.from}` : ''}
          </a>
        ) : (
          <span className="label">כל מה שלבשת. במקום אחד.</span>
        )}
      </div>
    </div>
  );
}

export function isActive(href, route) {
  if (href === '#/') return route === '' || route === '/';
  const base = href.slice(1);
  return route === base || route.startsWith(`${base}/`) || (base === '/closet' && route.startsWith('/item/')) || (base === '/looks' && route.startsWith('/look/')) || (base === '/stylist' && route.startsWith('/sets'));
}

export default function Shell({ route, compliments, children }) {
  return (
    <div className="min-h-dvh bg-page text-ink">
      <Announce compliments={compliments} />
      <header className="sticky top-0 z-30 border-b border-line bg-page/95 backdrop-blur-sm">
        <div className="mx-auto grid h-14 max-w-[1400px] grid-cols-[1fr_auto_1fr] items-center px-4 lg:h-[4.5rem] lg:px-8">
          <nav className="hidden items-center gap-7 lg:flex" aria-label="ראשי">
            {NAV.map(([href, label]) => (
              <a key={href} href={href} aria-current={isActive(href, route) ? 'page' : undefined}
                className="py-2 text-[0.9375rem] underline-offset-[6px] decoration-1 hover:underline aria-[current=page]:underline aria-[current=page]:font-medium decoration-primary decoration-2">
                {label}
              </a>
            ))}
          </nav>
          <span className="lg:hidden" />
          <a href="#/" className="display text-[2.4rem] lg:text-[3rem]" aria-label="מלתחה – לדף הבית">מלתחה</a>
          <div className="flex items-center justify-end gap-1">
            <a href="#/requests" className="hidden p-2 hover:opacity-70 lg:block" title="בקשת שינוי באפליקציה" aria-label="בקשת שינוי באפליקציה"><Icon name="wand" /></a>
            <a href="#/sets" className="hidden p-2 hover:opacity-70 lg:block" title="סטים שמורים" aria-label="סטים שמורים"><Icon name="bookmark" /></a>
            <a href="#/new" className="btn bg-spectrum ms-3 hidden min-h-10 border-0 px-5 text-sm hover:opacity-90 lg:inline-flex"><Icon name="plus" size={18} />לוק חדש</a>
            <a href="#/requests" className="p-2 lg:hidden" aria-label="בקשת שינוי באפליקציה"><Icon name="wand" /></a>
            <a href="#/sets" className="p-2 lg:hidden" aria-label="סטים שמורים"><Icon name="bookmark" /></a>
          </div>
        </div>
      </header>

      <main className="pb-28 lg:pb-20">{children}</main>

      <footer className="hidden border-t border-line lg:block">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between px-8 py-6 text-[0.8125rem] text-muted">
          <span>מלתחה – הארון שלך.</span>
          <a href="#/requests" className="hover:text-ink">רוצה לשנות משהו באפליקציה? בקשת שינוי</a>
        </div>
      </footer>

      {/* פס לשוניות בטלפון */}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-page lg:hidden" aria-label="ראשי">
        <div className="grid h-16 grid-cols-5 items-stretch">
          {NAV.slice(0, 2).map(([href, label, icon]) => <Tab key={href} href={href} label={label} icon={icon} route={route} />)}
          <a href="#/new" className="grid place-items-center" aria-label="לוק חדש">
            <span className="bg-spectrum grid h-11 w-11 place-items-center"><Icon name="plus" /></span>
          </a>
          {NAV.slice(2).map(([href, label, icon]) => <Tab key={href} href={href} label={label} icon={icon} route={route} />)}
        </div>
      </nav>
    </div>
  );
}

function Tab({ href, label, icon, route }) {
  const on = isActive(href, route);
  return (
    <a href={href} aria-current={on ? 'page' : undefined} className={`flex flex-col items-center justify-center gap-1 text-[0.6875rem] ${on ? 'text-primary font-medium' : 'text-muted'}`}>
      <Icon name={icon} filled={false} size={22} />
      {label}
    </a>
  );
}
