// הארון – קטלוג כמו עמוד קטגוריה בחנות: סינון לפי קטגוריה, מיון, ורשת מוצרים
import { useState } from 'react';
import { ProductCard, Grid } from '../components/Cards';
import { PageHead, Wrap, ErrorNote } from '../components/ui';
import { categoryCounts, sortItems, SORTS, categoryLabel } from '../lib/closet';

export default function Closet({ items, outfits, stats, category, loaded, loadError }) {
  const initialSort = new URLSearchParams(window.location.hash.split('?')[1] || '').get('sort') || 'worn';
  const [sort, setSort] = useState(SORTS.some(([k]) => k === initialSort) ? initialSort : 'worn');
  const [q, setQ] = useState('');
  const cats = categoryCounts(items);
  const term = q.trim();
  const shown = sortItems(
    items.filter((i) => (!category || i.category === category) && (!term || `${i.name} ${i.color} ${i.brand}`.includes(term))),
    stats,
    sort,
  );

  return (
    <>
      <PageHead title={category ? categoryLabel(category) : 'הארון'} sub={`${shown.length} פריטים`} />
      <ErrorNote error={loadError} className="mx-4 mb-4" />
      <div className="sticky top-14 z-20 border-y border-line bg-page lg:top-[4.5rem]">
        <Wrap className="flex items-center gap-4 py-3">
          <div className="no-scrollbar -mx-4 flex flex-1 gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
            <a href="#/closet" className="chip" aria-pressed={!category}>הכול</a>
            {cats.map((c) => (
              <a key={c.key} href={`#/closet/${c.key}`} className="chip num" aria-pressed={category === c.key}>{c.label} <span className="opacity-60">{c.count}</span></a>
            ))}
          </div>
          <label className="hidden flex-none items-center gap-2 text-[0.875rem] sm:flex">
            <span className="text-muted">מיון</span>
            <select className="field w-36 py-1.5" value={sort} onChange={(e) => setSort(e.target.value)}>
              {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
        </Wrap>
      </div>
      <Wrap className="mt-4 flex items-center gap-4 sm:hidden">
        <select className="field flex-1 py-1.5 text-[0.875rem]" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="מיון">
          {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </Wrap>
      <Wrap className="mt-6">
        {items.length > 8 && (
          <input className="field mb-8 max-w-sm" type="search" placeholder="חיפוש: שם, צבע, מותג" value={q} onChange={(e) => setQ(e.target.value)} aria-label="חיפוש בארון" />
        )}
        {shown.length ? (
          <Grid>{shown.map((i, n) => <ProductCard key={i.id} item={i} outfits={outfits} stats={stats} eager={n < 4} />)}</Grid>
        ) : (
          <div className="border-t border-line py-20 text-center">
            {!loaded ? <p className="text-muted">טוען…</p> : (
              <>
                <p className="text-lg">{items.length ? 'אין כאן פריטים שמתאימים' : 'הארון עוד ריק'}</p>
                <p className="mt-2 text-muted">הפריטים נכנסים לכאן מכל לוק שמעלים.</p>
                <a href="#/new" className="btn btn-primary mt-8">להוסיף לוק</a>
              </>
            )}
          </div>
        )}
      </Wrap>
    </>
  );
}
