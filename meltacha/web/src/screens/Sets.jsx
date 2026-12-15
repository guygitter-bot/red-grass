// סטים שמורים – "הרשימה שלי" של הארון
import { useState } from 'react';
import Icon from '../components/Icon';
import { PageHead, Wrap, ErrorNote } from '../components/ui';
import { SetCard } from './Stylist';
import { api } from '../lib/api';

export default function Sets({ sets, items, outfits, reload, loaded }) {
  const [error, setError] = useState(null);
  const list = [...sets].sort((a, b) => b.createdAt - a.createdAt);
  async function remove(id) {
    try {
      await api('set-delete', { id });
      await reload();
    } catch (err) {
      setError(err);
    }
  }
  return (
    <>
      <PageHead title="סטים שמורים" sub={`${list.length} סטים`}>
        <a href="#/stylist" className="btn btn-primary"><Icon name="sparkle" size={18} />סט חדש</a>
      </PageHead>
      <Wrap className="space-y-14">
        <ErrorNote error={error} />
        {list.map((s) => (
          <SetCard key={s.id} set={s} items={items} outfits={outfits}>
            <button type="button" className="flex-none p-2 text-muted hover:text-ink" onClick={() => remove(s.id)} aria-label={`להסיר את ${s.title}`}><Icon name="trash" size={18} /></button>
          </SetCard>
        ))}
        {!list.length && (
          <div className="border-t border-line py-20 text-center">
            <p className="text-lg">{loaded ? 'עוד אין סטים שמורים' : 'טוען…'}</p>
            <p className="mt-2 text-muted">מבקשים מהסטייליסט, ושומרים את מה שאוהבים.</p>
          </div>
        )}
      </Wrap>
    </>
  );
}
