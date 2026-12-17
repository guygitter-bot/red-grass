// לוק אחד: התמונה, מה לבשתי (הפריטים כמוצרים), הערות ומחמאות
import { useState } from 'react';
import Photo from '../components/Photo';
import Icon from '../components/Icon';
import { ProductCard } from '../components/Cards';
import { Wrap, ErrorNote, ConfirmButton } from '../components/ui';
import { api } from '../lib/api';
import { SEASONS } from '../lib/model';
import { shortDate } from '../lib/closet';

export default function Look({ id, items, outfits, stats, reload, loaded }) {
  const [error, setError] = useState(null);
  const look = outfits.find((o) => o.id === id);
  if (!look) {
    return <Wrap className="py-24 text-center">{loaded ? <><p className="text-lg">הלוק לא נמצא</p><a href="#/looks" className="btn btn-ghost mt-6">ללוקים</a></> : <p className="text-muted">טוען…</p>}</Wrap>;
  }
  const worn = look.itemIds.map((x) => items.find((i) => i.id === x)).filter(Boolean);

  async function remove() {
    try {
      await api('outfit-delete', { id });
      await reload();
      window.location.hash = '#/looks';
    } catch (err) {
      setError(err);
    }
  }

  return (
    <Wrap className="grid gap-8 pt-4 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] lg:gap-14 lg:pt-10">
      <div className="-mx-4 lg:mx-0">
        <Photo outfitId={look.photo ? look.id : ''} eager alt="הלוק" className="lg:sticky lg:top-28" />
      </div>
      <div className="min-w-0">
        <h1 className="display text-[3.5rem] lg:text-[5rem]">{look.occasion || 'הלוק'}</h1>
        <p className="mt-2 text-muted num">{shortDate(look.date)}{look.season ? ` · ${SEASONS.find(([k]) => k === look.season)?.[1] || ''}` : ''}</p>
        {look.wore && <p className="mt-4 whitespace-pre-line text-lg font-light leading-relaxed">{look.wore}</p>}

        {look.compliments.length > 0 && (
          <section className="mt-10">
            <h2 className="flex items-center gap-2 text-[0.9375rem] font-medium"><Icon name="heart" size={18} filled className="text-tag" />{look.compliments.length === 1 ? 'מחמאה אחת' : `${look.compliments.length} מחמאות`}</h2>
            <ul className="mt-4 space-y-4">
              {look.compliments.map((c, i) => (
                <li key={i} className="border-t border-line pt-4">
                  {c.text && <p className="text-xl font-light">״{c.text}״</p>}
                  {c.from && <p className="mt-1 text-[0.875rem] text-muted">– {c.from}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {look.notes && (
          <section className="mt-10 border-t border-line pt-5">
            <p className="label text-muted">הערות</p>
            <p className="mt-2 whitespace-pre-line leading-relaxed">{look.notes}</p>
          </section>
        )}

        <section className="mt-12">
          <h2 className="display text-[2.5rem]">מה לבשתי</h2>
          {worn.length ? (
            <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3">
              {worn.map((i) => <ProductCard key={i.id} item={i} outfits={outfits} stats={stats} />)}
            </div>
          ) : (
            <p className="mt-3 text-muted">אין פריטים ברשימה. אפשר להוסיף בעריכה.</p>
          )}
        </section>

        <div className="mt-12 flex flex-wrap gap-3 border-t border-line pt-6">
          <a href={`#/look/${id}/edit`} className="btn btn-primary"><Icon name="edit" size={18} />עריכה</a>
          <ConfirmButton onConfirm={remove} className="btn btn-ghost" confirmText="למחוק את הלוק? ללחוץ שוב">
            <Icon name="trash" size={18} />למחוק
          </ConfirmButton>
        </div>
        <ErrorNote error={error} className="mt-4" />
      </div>
    </Wrap>
  );
}
