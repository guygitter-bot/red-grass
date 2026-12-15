// הסטייליסט: מבקשים לוק (לאן, איזה מזג אוויר) ו-Claude מרכיב סטים רק מהבגדים שבארון.
// anchor = פריט שחייב להיות בכל סט ("לבנות סט סביב הפריט")
import { useState } from 'react';
import Photo from '../components/Photo';
import Icon from '../components/Icon';
import { Wrap, ErrorNote } from '../components/ui';
import { api } from '../lib/api';
import { itemPhoto, newId } from '../lib/closet';

const QUICK = ['לעבודה', 'ערב בחוץ', 'סופ״ש רגוע', 'חם היום', 'קר וגשום', 'אירוע / חתונה', 'דייט', 'משהו שלא לבשתי מזמן'];

// סט כמו "Shop the look": הפריטים בשורה, שם והסבר
export function SetCard({ set, items, outfits, children }) {
  const list = set.itemIds.map((id) => items.find((i) => i.id === id)).filter(Boolean);
  return (
    <article className="border-t border-ink pt-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="display text-[2.5rem] lg:text-[3rem]">{set.title}</h3>
          {set.why && <p className="mt-2 max-w-2xl text-[0.9375rem] leading-relaxed text-muted">{set.why}</p>}
        </div>
        {children}
      </div>
      <div className="no-scrollbar -mx-4 mt-5 flex gap-3 overflow-x-auto px-4 lg:mx-0 lg:grid lg:grid-cols-6 lg:px-0">
        {list.map((i) => {
          const ph = itemPhoto(i, outfits);
          return (
            <a key={i.id} href={`#/item/${i.id}`} className="group block w-32 flex-none lg:w-auto">
              <Photo outfitId={ph?.outfitId} box={ph?.box} alt={i.name} />
              <p className="mt-2 text-[0.875rem] leading-snug group-hover:underline underline-offset-4">{i.name}</p>
            </a>
          );
        })}
      </div>
      {set.missing && (
        <p className="mt-4 inline-block border border-dashed border-line px-3 py-1.5 text-[0.8125rem]">
          <span className="text-muted">חסר רק: </span>{set.missing}
        </p>
      )}
    </article>
  );
}

export default function Stylist({ items, outfits, sets, reload, anchor }) {
  const anchorItem = items.find((i) => i.id === anchor);
  const [request, setRequest] = useState('');
  const [result, setResult] = useState(null);
  const [saved, setSaved] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function ask(text = request) {
    setBusy(true);
    setError(null);
    try {
      const res = await api('suggest', { request: text, anchor: anchorItem ? anchor : '' });
      setResult(res.sets.map((s) => ({ ...s, id: newId() })));
      setSaved({});
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function save(set) {
    try {
      await api('set', { set });
      setSaved((s) => ({ ...s, [set.id]: true }));
      reload();
    } catch (err) {
      setError(err);
    }
  }

  const tooFew = items.length < 2;
  return (
    <>
      <section className="bg-primary text-primary-ink">
        <Wrap className="py-10 lg:py-16">
          <h1 className="display text-[3.75rem] lg:text-[6.5rem]">מה לובשים היום?</h1>
          <p className="mt-3 max-w-xl text-lg font-light opacity-80">
            כמו &quot;מה מבשלים ממה שיש בבית&quot; – רק עם הארון. הסטייליסט מרכיב סטים רק מהבגדים שלך, ולומד ממה שקיבל מחמאות.
          </p>
          {anchorItem && (
            <p className="mt-6 inline-flex items-center gap-2 border border-primary-ink/40 px-3 py-1.5 text-[0.875rem]">
              סביב: <strong className="font-medium">{anchorItem.name}</strong>
              <a href="#/stylist" className="opacity-70 hover:opacity-100" aria-label="בלי פריט קבוע"><Icon name="close" size={16} /></a>
            </p>
          )}
          <form className="mt-8 max-w-3xl" onSubmit={(e) => { e.preventDefault(); ask(); }}>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input className="field flex-1 border-primary-ink/40 text-lg text-primary-ink placeholder:text-primary-ink/60 focus:border-primary-ink" value={request} onChange={(e) => setRequest(e.target.value)}
                placeholder="לאן יוצאים? איזה מזג אוויר?" maxLength={300} aria-label="מה צריך" />
              <button className="btn min-h-12 border-primary-ink bg-primary-ink text-primary hover:opacity-85" disabled={busy || tooFew}>
                <Icon name="sparkle" size={18} />{busy ? 'מרכיבים…' : 'תרכיב לי סטים'}
              </button>
            </div>
            <div className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0">
              {QUICK.map((q) => (
                <button key={q} type="button" disabled={busy || tooFew} className="chip border-primary-ink/30 hover:border-primary-ink" onClick={() => { setRequest(q); ask(q); }}>{q}</button>
              ))}
            </div>
          </form>
        </Wrap>
      </section>

      <Wrap className="mt-10 space-y-14 lg:mt-14">
        {tooFew && (
          <div className="py-10 text-center">
            <p className="text-lg">כדי להרכיב סטים צריך קודם כמה פריטים בארון.</p>
            <a href="#/new" className="btn btn-primary mt-6">להוסיף לוק</a>
          </div>
        )}
        <ErrorNote error={error} />
        {busy && !result && <div className="loading-sheen h-72" />}
        {result?.map((s) => (
          <SetCard key={s.id} set={s} items={items} outfits={outfits}>
            <button type="button" className="btn btn-ghost min-h-10 flex-none px-4 text-[0.875rem]" onClick={() => save(s)} disabled={saved[s.id]}>
              <Icon name={saved[s.id] ? 'check' : 'bookmark'} size={16} />{saved[s.id] ? 'נשמר' : 'לשמור'}
            </button>
          </SetCard>
        ))}
        {!result && !busy && sets.length > 0 && (
          <p className="text-center"><a href="#/sets" className="underline underline-offset-4">לסטים השמורים ({sets.length})</a></p>
        )}
      </Wrap>
    </>
  );
}
