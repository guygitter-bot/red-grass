// המסכים לגולשים: בית, קטגוריה, כל הקטגוריות, חיפוש, דף דיל, קופונים, עלינו
import { useState } from 'react';
import DealCard, { DealGrid, Empty, Price } from '../components/DealCard.jsx';
import Icon from '../components/Icon.jsx';
import { goUrl, imageUrl, shareUrl } from '../lib/api.js';
import { hottest, search, similar, until, money } from '../lib/format.js';

function Heading({ children, href, more = 'לכל הדילים' }) {
  return (
    <div className="mb-3 mt-10 flex items-end justify-between gap-3">
      <h2 className="font-display text-2xl lg:text-3xl">{children}</h2>
      {href && <a href={href} className="shrink-0 text-sm font-semibold underline underline-offset-4">{more}</a>}
    </div>
  );
}

function Row({ deals }) {
  return <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:px-0">{deals.map((d) => <DealCard key={d.id} deal={d} wide />)}</div>;
}

function Banner({ b, categories }) {
  const cat = categories.find((c) => c.id === b.category);
  const href = cat ? `#/c/${cat.id}` : b.search ? `#/search?q=${encodeURIComponent(b.search)}` : '';
  const Tag = href ? 'a' : 'div';
  return (
    <Tag href={href || undefined} className="flex min-h-28 flex-col justify-between gap-3 rounded-2xl bg-forest p-5 text-forest-ink">
      <div>
        <p className="font-display text-xl leading-snug lg:text-2xl">{b.title}</p>
        {b.sub && <p className="mt-1 text-sm opacity-80">{b.sub}</p>}
      </div>
      {href && <span className="inline-flex items-center gap-1 self-start rounded-full bg-marker px-3 py-1 text-sm font-bold text-marker-ink">לכל הדילים <Icon name="next" size={14} /></span>}
    </Tag>
  );
}

export function Home({ data }) {
  const { deals, categories, banners, settings } = data;
  if (!deals.length) {
    return (
      <Empty title="הדילים הראשונים בדרך">
        {settings.telegram ? <>בינתיים אפשר להצטרף <a className="underline" href={settings.telegram} target="_blank" rel="noopener">לערוץ הטלגרם</a> ולקבל אותם ראשונים.</> : 'עוד מעט יעלו לכאן הדילים הראשונים.'}
      </Empty>
    );
  }
  const hot = hottest(deals).slice(0, 12);
  const byCat = categories.map((c) => [c, deals.filter((d) => d.category === c.id)]).filter(([, list]) => list.length >= 3);
  return (
    <>
      <div className="mb-6">
        <h1 className="font-display text-3xl leading-tight lg:text-5xl">{settings.tagline}</h1>
      </div>
      {banners.length > 0 && <div className="mb-2 grid gap-3 lg:grid-cols-2">{banners.map((b) => <Banner key={b.id} b={b} categories={categories} />)}</div>}
      <Heading>הכי שווים עכשיו</Heading>
      <DealGrid deals={hot} />
      {byCat.map(([c, list]) => (
        <section key={c.id}>
          <Heading href={`#/c/${c.id}`}>{c.emoji} {c.name}</Heading>
          <Row deals={list.slice(0, 10)} />
        </section>
      ))}
      <Heading>הכי חדשים</Heading>
      <DealGrid deals={deals.slice(0, 24)} />
    </>
  );
}

export function Category({ data, id }) {
  const c = data.categories.find((x) => x.id === id);
  if (!c) return <Empty title="הקטגוריה לא נמצאה"><a className="underline" href="#/">לדף הבית</a></Empty>;
  const list = hottest(data.deals.filter((d) => d.category === id));
  return (
    <>
      <h1 className="mb-4 font-display text-3xl lg:text-4xl">{c.emoji} {c.name}</h1>
      {list.length ? <DealGrid deals={list} /> : <Empty title="עוד אין כאן דילים">בקרוב.</Empty>}
    </>
  );
}

export function Categories({ data }) {
  return (
    <>
      <h1 className="mb-4 font-display text-3xl lg:text-4xl">כל הקטגוריות</h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {data.categories.map((c) => {
          const n = data.deals.filter((d) => d.category === c.id).length;
          return (
            <a key={c.id} href={`#/c/${c.id}`} className="flex items-center gap-3 rounded-2xl bg-card p-4 ring-1 ring-line hover:bg-stone">
              <span className="text-2xl" aria-hidden="true">{c.emoji}</span>
              <span>
                <span className="block font-semibold">{c.name}</span>
                <span className="text-sm text-muted">{n ? `${n} דילים` : 'בקרוב'}</span>
              </span>
            </a>
          );
        })}
      </div>
    </>
  );
}

export function Search({ data, q }) {
  const list = search(data.deals, q, data.categories);
  return (
    <>
      <h1 className="mb-4 font-display text-2xl lg:text-3xl">תוצאות עבור „{q}”</h1>
      {list.length ? <DealGrid deals={list} /> : <Empty title="לא מצאנו דיל כזה">נסו מילה אחרת, או חפשו לפי קטגוריה.</Empty>}
    </>
  );
}

function ShareButtons({ deal }) {
  const [copied, setCopied] = useState(false);
  const link = shareUrl(deal.id);
  const text = `${deal.title}${deal.price ? ` – ${money(deal.price)}` : ''}\n${link}`;
  const native = async () => {
    try {
      await navigator.share({ title: deal.title, url: link });
    } catch {
      /* המשתמש סגר את חלון השיתוף */
    }
  };
  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted">לשלוח לחבר:</span>
      <a className="btn btn-soft py-1.5! text-sm" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener">וואטסאפ</a>
      <a className="btn btn-soft py-1.5! text-sm" href={`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(deal.title)}`} target="_blank" rel="noopener">טלגרם</a>
      {typeof navigator !== 'undefined' && navigator.share ? (
        <button className="btn btn-soft py-1.5! text-sm" onClick={native}><Icon name="share" size={16} /> עוד</button>
      ) : (
        <button className="btn btn-soft py-1.5! text-sm" onClick={copy}><Icon name={copied ? 'check' : 'copy'} size={16} /> {copied ? 'הועתק' : 'העתקת קישור'}</button>
      )}
    </div>
  );
}

export function CouponCode({ code }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* אין הרשאה להעתיק – הקוד גלוי על המסך */
    }
  };
  return (
    <button onClick={copy} className="inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-ink/40 bg-page px-3 py-1.5 font-mono text-base font-bold tracking-wider" dir="ltr" aria-label={`העתקת הקוד ${code}`}>
      {code}
      <span className="font-sans text-xs font-semibold tracking-normal text-muted" dir="rtl">{copied ? 'הועתק ✓' : 'להעתיק'}</span>
    </button>
  );
}

export function Deal({ data, id }) {
  const deal = data.deals.find((d) => d.id === id);
  if (!deal) return <Empty title="הדיל הזה כבר לא זמין">אולי הוא נגמר. <a className="underline" href="#/">לדילים החדשים</a></Empty>;
  const cat = data.categories.find((c) => c.id === deal.category);
  const more = similar(data.deals, deal);
  return (
    <>
      <nav className="mb-4 flex items-center gap-1 text-sm text-muted">
        <a href="#/" className="hover:underline">ראשי</a>
        {cat && <><Icon name="next" size={14} /><a href={`#/c/${cat.id}`} className="hover:underline">{cat.name}</a></>}
      </nav>
      <article className="grid gap-6 lg:grid-cols-2 lg:gap-10">
        <div className="overflow-hidden rounded-2xl bg-stone ring-1 ring-line">
          {deal.image ? <img src={imageUrl(deal.image)} alt="" className="aspect-square w-full object-cover" /> : <div className="grid aspect-square place-items-center text-muted"><Icon name="image" size={48} /></div>}
        </div>
        <div className="flex flex-col gap-4">
          <h1 className="font-display text-2xl leading-snug text-balance lg:text-4xl">{deal.title}</h1>
          <Price deal={deal} big />
          {deal.text && <p className="max-w-prose leading-relaxed whitespace-pre-line">{deal.text}</p>}
          {deal.coupon && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted">קוד קופון לדיל:</span>
              <CouponCode code={deal.coupon} />
            </div>
          )}
          <a href={goUrl(deal.id)} target="_blank" rel="noopener" className="btn btn-main py-3.5! text-lg lg:self-start lg:px-10">
            לצפייה ב-{deal.store} <Icon name="out" size={18} />
          </a>
          <p className="text-xs text-muted">בדקנו את המחיר כשהעלינו את הדיל, ובחנות הוא יכול לזוז. במוצר עם כמה דגמים או צבעים – המחיר כאן הוא בדרך כלל של האפשרות הזולה.</p>
          <ShareButtons deal={deal} />
          {data.settings.telegram && (
            <a href={data.settings.telegram} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-2xl bg-marker p-4 text-marker-ink">
              <Icon name="send" size={22} />
              <span><b>דילים חדשים מגיעים קודם לטלגרם.</b> להצטרפות לערוץ</span>
            </a>
          )}
        </div>
      </article>
      {more.length > 0 && (
        <section>
          <Heading>עוד דילים שאולי תאהבו</Heading>
          <DealGrid deals={more} />
        </section>
      )}
    </>
  );
}

export function Coupons({ data }) {
  const { coupons, settings } = data;
  const month = new Intl.DateTimeFormat('he-IL', { month: 'long', year: 'numeric' }).format(new Date());
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl lg:text-4xl">קופונים – {month}</h1>
      <p className="mt-2 text-muted">לוחצים על הקוד כדי להעתיק, ומדביקים אותו בתשלום בחנות.</p>
      <div className="mt-6 space-y-3">
        {coupons.length ? (
          coupons.map((c) => (
            <div key={c.id} className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-line sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold">{c.title || `קופון ל-${c.store}`}</p>
                <p className="text-sm text-muted">{c.store}{c.expires ? ` · ${until(c.expires)}` : ''}</p>
                {c.terms && <p className="mt-1 text-sm text-muted">{c.terms}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <CouponCode code={c.code} />
                {c.url && <a href={c.url} target="_blank" rel="noopener" className="btn btn-soft py-1.5! text-sm">לחנות</a>}
              </div>
            </div>
          ))
        ) : (
          <Empty title="אין כרגע קופונים פעילים">{settings.telegram ? 'קופונים חדשים מתפרסמים קודם בערוץ הטלגרם.' : 'בדקו שוב בקרוב.'}</Empty>
        )}
      </div>
      <ul className="mt-8 list-disc space-y-1 ps-5 text-sm text-muted">
        <li>קופון עובד רק על מוצרים שהחנות קבעה, ובדרך כלל מעל סכום מינימלי.</li>
        <li>בכל הזמנה נכנס בדרך כלל רק קוד אחד.</li>
        <li>את הקודים מנפיקות החנויות, לא אנחנו. קוד שלא עובד – כנראה שכבר נוצל עד הסוף.</li>
      </ul>
    </div>
  );
}

export function About({ data }) {
  const { settings } = data;
  return (
    <div className="mx-auto max-w-2xl space-y-4 leading-relaxed">
      <h1 className="font-display text-3xl lg:text-4xl">עלינו ואיך בוחרים דילים</h1>
      {settings.about ? <p className="whitespace-pre-line">{settings.about}</p> : (
        <>
          <p>כל דיל כאן נבחר ונבדק ביד: מוצר שיש לו ביקורות טובות, מחיר שבאמת נמוך מהרגיל, וחנות שאפשר לסמוך עליה.</p>
          <p>ליד כל דיל כתוב המחיר שראינו בחנות בשעת הפרסום, ואם יש – גם המחיר הקודם ואחוז ההנחה. מחירים בחנויות משתנים מהר, אז תמיד כדאי לבדוק לפני קנייה.</p>
        </>
      )}
      <p className="text-muted">אנחנו לא חנות ולא מוכרים כלום. חלק מהקישורים הם קישורי שותפים – אם קונים דרכם ייתכן שנקבל עמלה קטנה, בלי שהמחיר שלכם משתנה.</p>
    </div>
  );
}
