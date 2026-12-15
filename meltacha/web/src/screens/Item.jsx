// עמוד פריט – כמו עמוד מוצר: תמונה גדולה, פרטים, "לבנות סט סביבו", ובאילו לוקים הופיע
import { useState } from 'react';
import Photo from '../components/Photo';
import Icon from '../components/Icon';
import { LookCard, Grid, ComplimentTag, wornText } from '../components/Cards';
import { Wrap, ErrorNote, ConfirmButton, Field } from '../components/ui';
import { api } from '../lib/api';
import { CATEGORIES } from '../lib/model';
import { categoryLabel, itemPhoto, looksWith, statOf, shortDate } from '../lib/closet';

function EditForm({ item, onSaved, onCancel }) {
  const [draft, setDraft] = useState(item);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setDraft({ ...draft, [k]: e.target.value });
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('item', { item: draft });
      await onSaved();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="space-y-6">
      <Field label="שם"><input className="field text-lg" value={draft.name} onChange={set('name')} required maxLength={60} /></Field>
      <div className="grid grid-cols-2 gap-6">
        <Field label="קטגוריה">
          <select className="field" value={draft.category} onChange={set('category')}>
            {CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        <Field label="צבע"><input className="field" value={draft.color} onChange={set('color')} maxLength={30} /></Field>
      </div>
      <Field label="מותג"><input className="field" value={draft.brand} onChange={set('brand')} maxLength={40} /></Field>
      <Field label="הערות"><textarea className="field" value={draft.notes} onChange={set('notes')} maxLength={1000} placeholder="מידה, איפה קניתי, איך לכבס…" /></Field>
      <ErrorNote error={error} />
      <div className="flex gap-3">
        <button className="btn btn-primary flex-1" disabled={busy}>{busy ? 'שומרים…' : 'לשמור'}</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>ביטול</button>
      </div>
    </form>
  );
}

// "זה אותו בגד כמו…" – איחוד שני פריטים שנכנסו פעמיים
function MergeForm({ item, items, onDone, onCancel }) {
  const others = items.filter((i) => i.id !== item.id && i.category === item.category);
  const rest = items.filter((i) => i.id !== item.id && i.category !== item.category);
  const [into, setInto] = useState('');
  const [error, setError] = useState(null);
  async function merge() {
    try {
      await api('merge', { from: item.id, into });
      await onDone(into);
    } catch (err) {
      setError(err);
    }
  }
  return (
    <div className="space-y-5 border border-line p-5">
      <p className="text-[0.9375rem]">אם זה אותו בגד שכבר בארון – מאחדים, וכל הלוקים עוברים אליו.</p>
      <select className="field" value={into} onChange={(e) => setInto(e.target.value)} aria-label="הפריט שזה אותו בגד">
        <option value="">לבחור פריט…</option>
        {[...others, ...rest].map((i) => <option key={i.id} value={i.id}>{i.name}{i.color ? ` · ${i.color}` : ''}</option>)}
      </select>
      <ErrorNote error={error} />
      <div className="flex gap-3">
        <button type="button" className="btn btn-primary flex-1" disabled={!into} onClick={merge}>לאחד</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>ביטול</button>
      </div>
    </div>
  );
}

export default function Item({ id, items, outfits, stats, reload, loaded }) {
  const [mode, setMode] = useState('');
  const [error, setError] = useState(null);
  const item = items.find((i) => i.id === id);
  if (!item) {
    return <Wrap className="py-24 text-center">{loaded ? <><p className="text-lg">הפריט לא נמצא</p><a href="#/closet" className="btn btn-ghost mt-6">לארון</a></> : <p className="text-muted">טוען…</p>}</Wrap>;
  }
  const ph = itemPhoto(item, outfits);
  const s = statOf(stats, id);
  const looks = looksWith(outfits, id);

  async function remove() {
    try {
      await api('item-delete', { id });
      await reload();
      window.location.hash = '#/closet';
    } catch (err) {
      setError(err);
    }
  }

  return (
    <>
      <Wrap className="pt-4 lg:pt-8">
        <nav className="text-[0.8125rem] text-muted" aria-label="מיקום">
          <a href="#/closet" className="hover:text-ink">הארון</a>
          <span className="mx-2">/</span>
          <a href={`#/closet/${item.category}`} className="hover:text-ink">{categoryLabel(item.category)}</a>
        </nav>
      </Wrap>
      <Wrap className="mt-4 grid gap-8 lg:mt-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-14">
        <div className="grid gap-2 sm:grid-cols-2">
          <Photo outfitId={ph?.outfitId} box={ph?.box} alt={item.name} eager className="sm:col-span-1" />
          {ph && <Photo outfitId={ph.outfitId} alt="הלוק המלא" className="hidden sm:block" />}
        </div>
        <div className="min-w-0 lg:sticky lg:top-28 lg:self-start">
          {mode === 'edit' ? (
            <EditForm item={item} onSaved={async () => { await reload(); setMode(''); }} onCancel={() => setMode('')} />
          ) : (
            <>
              <div className="flex items-start justify-between gap-4">
                <h1 className="text-[1.75rem] font-medium leading-tight lg:text-[2.25rem]">{item.name}</h1>
                <ComplimentTag count={s.compliments} className="mt-2 flex-none" />
              </div>
              <p className="mt-2 text-muted">{[item.color, item.brand].filter(Boolean).join(' · ') || categoryLabel(item.category)}</p>
              <dl className="mt-8 grid grid-cols-3 border-y border-line py-5 text-center num">
                <div><dd className="text-xl font-medium">{s.worn}</dd><dt className="text-[0.8125rem] text-muted">פעמים</dt></div>
                <div><dd className="text-xl font-medium">{s.compliments}</dd><dt className="text-[0.8125rem] text-muted">מחמאות</dt></div>
                <div><dd className="text-xl font-medium">{shortDate(s.last) || '—'}</dd><dt className="text-[0.8125rem] text-muted">לאחרונה</dt></div>
              </dl>
              <a href={`#/stylist?anchor=${item.id}`} className="btn btn-primary mt-8 w-full"><Icon name="sparkle" size={18} />לבנות סט סביב הפריט</a>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <button type="button" className="btn btn-ghost" onClick={() => setMode('edit')}><Icon name="edit" size={18} />עריכה</button>
                <button type="button" className="btn btn-ghost" onClick={() => setMode(mode === 'merge' ? '' : 'merge')}><Icon name="merge" size={18} />אותו בגד כמו…</button>
              </div>
              {mode === 'merge' && (
                <div className="mt-4">
                  <MergeForm item={item} items={items} onCancel={() => setMode('')} onDone={async (into) => { await reload(); window.location.hash = `#/item/${into}`; }} />
                </div>
              )}
              {item.notes && (
                <div className="mt-8 border-t border-line pt-5">
                  <p className="label text-muted">הערות</p>
                  <p className="mt-2 whitespace-pre-line leading-relaxed">{item.notes}</p>
                </div>
              )}
              <p className="mt-8 text-[0.8125rem] text-muted">{categoryLabel(item.category)} · {wornText(s.worn)}</p>
              <ErrorNote error={error} className="mt-4" />
              <ConfirmButton onConfirm={remove} className="mt-6 inline-flex items-center gap-2 text-[0.875rem] text-muted hover:text-bad" confirmText="למחוק מהארון? ללחוץ שוב">
                <Icon name="trash" size={16} />למחוק מהארון
              </ConfirmButton>
            </>
          )}
        </div>
      </Wrap>
      {looks.length > 0 && (
        <section className="mt-16 lg:mt-24">
          <Wrap><h2 className="display mb-6 text-[2.75rem] lg:text-[3.75rem]">הופיע בלוקים</h2></Wrap>
          <Wrap><Grid>{looks.map((o) => <LookCard key={o.id} outfit={o} />)}</Grid></Wrap>
        </section>
      )}
    </>
  );
}
