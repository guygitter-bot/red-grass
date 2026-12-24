// המסגרת: כותרת עם חיפוש ולשוניות, ותחתית עם גילוי נאות
import { useState } from 'react';
import { go } from '../lib/route.js';
import Icon from './Icon.jsx';

function Logo({ name }) {
  return (
    <a href="#/" className="flex items-center gap-2">
      <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="var(--color-forest)" /><path d="M14 30 31 13h18v18L32 48a3 3 0 0 1-4 0L14 34a3 3 0 0 1 0-4z" fill="var(--color-marker)" /><circle cx="42" cy="20" r="3.5" fill="var(--color-forest)" /></svg>
      <span className="font-display text-2xl leading-none">{name}</span>
    </a>
  );
}

function Tab({ href, icon, active, children }) {
  return (
    <a href={href} className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${active ? 'bg-forest text-forest-ink' : 'bg-card ring-1 ring-line hover:bg-stone'}`}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </a>
  );
}

export default function Shell({ data, route, children }) {
  const { settings, categories } = data;
  const [q, setQ] = useState(route.name === 'search' ? route.q : '');
  const submit = (e) => {
    e.preventDefault();
    if (q.trim()) go(`#/search?q=${encodeURIComponent(q.trim())}`);
  };
  return (
    <div className="flex min-h-dvh flex-col">
      {settings.notice && <div className="bg-forest px-4 py-2 text-center text-sm text-forest-ink">{settings.notice}</div>}
      <header className="sticky top-0 z-20 border-b border-line bg-page/95 backdrop-blur-sm">
        <div className="mx-auto max-w-6xl px-4 pt-3 lg:px-6">
          <div className="flex items-center gap-3">
            <Logo name={settings.siteName} />
            <form onSubmit={submit} className="relative hidden flex-1 lg:block lg:max-w-md lg:ms-6">
              <input value={q} onChange={(e) => setQ(e.target.value)} className="field rounded-full! ps-10" placeholder="מה מחפשים? למשל: אוזניות" aria-label="חיפוש" type="search" />
              <Icon name="search" className="pointer-events-none absolute top-1/2 start-3.5 -translate-y-1/2 text-muted" />
            </form>
            {settings.telegram && (
              <a href={settings.telegram} target="_blank" rel="noopener" className="btn btn-main ms-auto py-2! text-sm">
                <Icon name="send" size={16} /> טלגרם
              </a>
            )}
          </div>
          <form onSubmit={submit} className="relative mt-3 lg:hidden">
            <input value={q} onChange={(e) => setQ(e.target.value)} className="field rounded-full! ps-10" placeholder="מה מחפשים? למשל: אוזניות" aria-label="חיפוש" type="search" />
            <Icon name="search" className="pointer-events-none absolute top-1/2 start-3.5 -translate-y-1/2 text-muted" />
          </form>
          <nav className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-3 lg:mx-0 lg:px-0">
            <Tab href="#/" icon="flame" active={route.name === 'home'}>חמים</Tab>
            <Tab href="#/coupons" icon="ticket" active={route.name === 'coupons'}>קופונים</Tab>
            <Tab href="#/categories" icon="grid" active={route.name === 'categories'}>כל הקטגוריות</Tab>
            {categories.map((c) => (
              <Tab key={c.id} href={`#/c/${c.id}`} active={route.name === 'c' && route.id === c.id}>
                {c.emoji && <span aria-hidden="true">{c.emoji}</span>}
                {c.name}
              </Tab>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 lg:px-6 lg:py-8">{children}</main>
      <footer className="border-t border-line bg-card">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-sm lg:grid-cols-[2fr_1fr] lg:px-6">
          <div className="space-y-2 text-muted">
            <p className="font-display text-lg text-ink">{settings.siteName}</p>
            <p>אנחנו לא חנות: אנחנו מוצאים מוצרים במחיר טוב ומקשרים אליהם. הקנייה, התשלום והמשלוח – רק בחנות עצמה. אצלנו לא משלמים ולא מזינים פרטי אשראי.</p>
            <p>חלק מהקישורים הם קישורי שותפים: אם קונים דרכם, ייתכן שנקבל עמלה קטנה מהחנות. המחיר שלכם לא משתנה.</p>
            <p>מחירים בחנויות זזים כל הזמן – כדאי להציץ במחיר בחנות לפני שקונים.</p>
          </div>
          <ul className="space-y-2 font-semibold">
            <li><a href="#/about" className="hover:underline underline-offset-4">עלינו ואיך בוחרים דילים</a></li>
            <li><a href="#/coupons" className="hover:underline underline-offset-4">קופונים</a></li>
            {settings.telegram && <li><a href={settings.telegram} target="_blank" rel="noopener" className="hover:underline underline-offset-4">ערוץ הטלגרם</a></li>}
            {settings.whatsapp && <li><a href={settings.whatsapp} target="_blank" rel="noopener" className="hover:underline underline-offset-4">קבוצת הוואטסאפ</a></li>}
          </ul>
        </div>
      </footer>
    </div>
  );
}
