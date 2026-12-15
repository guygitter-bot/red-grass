// כל הלוקים – כמו לוקבוק של חנות
import { useState } from 'react';
import { LookCard, Grid } from '../components/Cards';
import { PageHead, Wrap, ErrorNote } from '../components/ui';
import { sortOutfits } from '../lib/closet';

export default function Looks({ outfits, loaded, loadError }) {
  const [onlyLoved, setOnlyLoved] = useState(false);
  const all = sortOutfits(outfits);
  const shown = onlyLoved ? all.filter((o) => o.compliments.length) : all;
  return (
    <>
      <PageHead title="לוקים" sub={`${shown.length} לוקים`}>
        <div className="flex gap-2">
          <button type="button" className="chip" aria-pressed={!onlyLoved} onClick={() => setOnlyLoved(false)}>הכול</button>
          <button type="button" className="chip" aria-pressed={onlyLoved} onClick={() => setOnlyLoved(true)}>עם מחמאות</button>
        </div>
      </PageHead>
      <ErrorNote error={loadError} className="mx-4 mb-4" />
      <Wrap>
        {shown.length ? (
          <Grid>{shown.map((o, n) => <LookCard key={o.id} outfit={o} eager={n < 4} />)}</Grid>
        ) : (
          <div className="border-t border-line py-20 text-center">
            <p className="text-lg">{!loaded ? 'טוען…' : onlyLoved ? 'עוד אין לוק עם מחמאות' : 'עוד אין לוקים'}</p>
            {loaded && !onlyLoved && <a href="#/new" className="btn btn-primary mt-8">להוסיף לוק</a>}
          </div>
        )}
      </Wrap>
    </>
  );
}
