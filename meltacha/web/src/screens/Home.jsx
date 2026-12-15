// דף הבית – כמו עמוד ראשי של חנות: הלוק האחרון בגדול, קטגוריות, "הכי מחמיאים" ולוקים אחרונים
import Photo from '../components/Photo';
import Icon from '../components/Icon';
import { ProductCard, LookCard, Grid } from '../components/Cards';
import { Wrap, ErrorNote } from '../components/ui';
import { categoryCounts, sortOutfits, sortItems, shortDate, itemPhoto, statOf } from '../lib/closet';

function Empty() {
  return (
    <section className="grid min-h-[70dvh] lg:grid-cols-2">
      <div className="bg-spectrum flex flex-col justify-center px-6 py-16 lg:px-16">
        <h1 className="display text-[4.5rem] sm:text-[6rem]">הארון מתחיל בתמונה אחת</h1>
        <p className="mt-5 max-w-md text-lg font-light opacity-80">
          מצלמים את מה שלבשת היום, כותבים מה זה, והאפליקציה מורידה את הטלפון מהיד, מזהה כל פריט ומכניסה אותו לקטלוג.
        </p>
        <a href="#/new" className="btn mt-10 self-start border-snow bg-snow text-violet hover:opacity-90">
          <Icon name="camera" size={20} />להוסיף את הלוק הראשון
        </a>
      </div>
      <ol className="flex flex-col justify-center gap-8 px-6 py-14 lg:px-16">
        {[
          ['תמונה', 'צילום מראה, כמו תמיד.'],
          ['עריכה קצרה', 'הטלפון יורד, הידיים בכיסים או לצידי הגוף.'],
          ['קטלוג', 'כל בגד נכנס לארון כמו מוצר בחנות.'],
          ['סטים', 'מבקשים לוק לערב, לעבודה או לגשם – והסטייליסט מרכיב מהארון.'],
        ].map(([t, d]) => (
          <li key={t} className="border-t-2 border-line pt-4 first:border-magenta">
            <p className="text-lg font-medium">{t}</p>
            <p className="mt-1 text-muted">{d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Rail({ title, href, linkText, children }) {
  return (
    <section className="mt-16 lg:mt-24">
      <Wrap className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h2 className="display text-[2.75rem] lg:text-[3.75rem]">{title}</h2>
          <span className="rule-spectrum mt-1 block w-12" aria-hidden="true" />
        </div>
        {href && <a href={href} className="pb-2 text-[0.9375rem] underline underline-offset-[6px] decoration-1 hover:opacity-70">{linkText}</a>}
      </Wrap>
      <Wrap>{children}</Wrap>
    </section>
  );
}

export default function Home({ items, outfits, stats, loaded, loadError }) {
  if (!outfits.length) {
    if (!loaded) return <div className="loading-sheen h-[70dvh]" />;
    return (
      <>
        <ErrorNote error={loadError} className="m-4" />
        <Empty />
      </>
    );
  }
  const looks = sortOutfits(outfits);
  const latest = looks.find((o) => o.photo) || looks[0];
  const cats = categoryCounts(items);
  const loved = sortItems(items, stats, 'compliments').filter((i) => statOf(stats, i.id).compliments > 0).slice(0, 5);
  const forgotten = sortItems(items, stats, 'forgotten').slice(0, 5);

  return (
    <>
      <ErrorNote error={loadError} className="m-4" />
      {/* הלוק האחרון – כמו קמפיין בראש העמוד */}
      <section className="lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:border-b lg:border-line">
        <a href={`#/look/${latest.id}`} className="block lg:order-2">
          <Photo outfitId={latest.photo ? latest.id : ''} eager alt="הלוק האחרון" className="lg:h-[calc(100dvh-7.5rem)] lg:min-h-[520px] lg:w-auto" frame={3 / 4} />
        </a>
        <div className="flex flex-col justify-end px-4 py-8 lg:px-14 lg:py-16">
          <h1 className="display text-[4.25rem] lg:text-[7rem]">הלוק האחרון</h1>
          <span className="rule-spectrum mt-3 block w-24" aria-hidden="true" />
          <p className="mt-3 text-muted num">{shortDate(latest.date)}{latest.occasion ? ` · ${latest.occasion}` : ''}</p>
          {latest.compliments[0]?.text && (
            <p className="mt-4 max-w-md text-xl font-light">״{latest.compliments[0].text}״</p>
          )}
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#/stylist" className="btn btn-primary"><Icon name="sparkle" size={18} />לבנות לי סט</a>
            <a href={`#/look/${latest.id}`} className="btn btn-ghost">לפרטי הלוק</a>
          </div>
          <dl className="mt-12 grid grid-cols-3 border-t border-line pt-5 text-center num">
            {[[items.length, 'פריטים'], [outfits.length, 'לוקים'], [outfits.reduce((n, o) => n + o.compliments.length, 0), 'מחמאות']].map(([n, l]) => (
              <div key={l}>
                <dt className="sr-only">{l}</dt>
                <dd className="text-2xl font-medium">{n}</dd>
                <dd className="text-[0.8125rem] text-muted">{l}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* קטגוריות – שורת קיצורים כמו בחנות */}
      {cats.length > 0 && (
        <Rail title="לפי קטגוריה">
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 lg:mx-0 lg:grid lg:grid-cols-6 lg:px-0">
            {cats.map((c) => {
              const first = sortItems(items.filter((i) => i.category === c.key), stats, 'worn').find((i) => itemPhoto(i, outfits));
              const ph = first ? itemPhoto(first, outfits) : null;
              return (
                <a key={c.key} href={`#/closet/${c.key}`} className="group block w-36 flex-none lg:w-auto">
                  <Photo outfitId={ph?.outfitId} box={ph?.box} alt="" frame={4 / 5} />
                  <p className="mt-2 text-[0.9375rem] font-medium group-hover:underline underline-offset-4">{c.label}</p>
                  <p className="text-[0.8125rem] text-muted num">{c.count} פריטים</p>
                </a>
              );
            })}
          </div>
        </Rail>
      )}

      {loved.length > 0 && (
        <Rail title="הכי מחמיאים" href="#/closet?sort=compliments" linkText="לכל הארון">
          <Grid>{loved.map((i) => <ProductCard key={i.id} item={i} outfits={outfits} stats={stats} />)}</Grid>
        </Rail>
      )}

      <Rail title="לוקים אחרונים" href="#/looks" linkText="לכל הלוקים">
        <Grid>{looks.slice(0, 5).map((o) => <LookCard key={o.id} outfit={o} />)}</Grid>
      </Rail>

      {items.length > 6 && (
        <Rail title="מזמן לא יצאו מהארון" href="#/closet?sort=forgotten" linkText="עוד">
          <Grid>{forgotten.map((i) => <ProductCard key={i.id} item={i} outfits={outfits} stats={stats} />)}</Grid>
        </Rail>
      )}
    </>
  );
}
