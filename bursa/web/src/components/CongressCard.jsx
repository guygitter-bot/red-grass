// עסקאות חברי קונגרס (דיווחי PTR ציבוריים לפי חוק STOCK): כרטיס בבית, ושורה בדף מניה.
// הדיווחים מגיעים ימים עד שבועות אחרי העסקה והסכומים הם טווחים – לא מידע פנימי ולא ייעוץ השקעות.
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { CONGRESS_EMPTY, CONGRESS_NOTE, delayText, fmtDay, isLate, memberChips, ownerLabel, typeInfo } from '../lib/congress';
import { stockLink } from '../lib/route';
import { Card, ErrorBox, Num, SectionTitle, Spinner } from './ui';

const PILL = { buy: 'bg-up-soft text-up', sell: 'bg-down-soft text-down', other: 'bg-soft text-muted' };

function Row({ r, showTicker = true }) {
  const t = typeInfo(r.type);
  const owner = ownerLabel(r.owner);
  const Wrap = showTicker ? 'a' : 'div';
  return (
    <Wrap {...(showTicker ? { href: stockLink(r.ticker) } : {})} className="block px-4 py-3 hover:bg-soft">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate font-medium"><bdi>{r.member}</bdi>{r.district ? <>{" "}<Num className="ms-1.5 text-xs text-muted">({r.district})</Num></> : null}</span>
        <span className={`shrink-0 rounded-lg px-2 py-0.5 text-sm font-bold ${PILL[t.side]}`}>{t.label}</span>
      </div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm">
        {showTicker && <Num className="font-bold text-accent-ink">{r.ticker}</Num>}
        {r.asset && <span className="min-w-0 max-w-full truncate text-xs text-muted"><bdi>{r.asset}</bdi></span>}
        {r.amount && <Num className="text-xs">{r.amount}</Num>}
      </div>
      <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
        <span>עסקה <Num>{fmtDay(r.date)}</Num></span>
        <span>דווח <Num>{fmtDay(r.filed)}</Num></span>
        <span className={isLate(r.lateDays) ? 'font-medium text-warn' : ''}>{delayText(r.lateDays)}{isLate(r.lateDays) ? ' (באיחור)' : ''}</span>
        {owner && <span>על שם: {owner}</span>}
        {r.url && <a href={r.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="underline">הדיווח המקורי</a>}
      </div>
    </Wrap>
  );
}

// הבית: 8 האחרונים, "עוד" מציג יותר, ואפשר לסנן לפי חבר קונגרס
export default function CongressCard() {
  const [member, setMember] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [chips, setChips] = useState([]);
  const [shown, setShown] = useState(8);

  useEffect(() => {
    let live = true;
    api('/congress', member ? { member } : {})
      .then((d) => {
        if (!live) return;
        setData(d);
        setError('');
        if (!member) setChips(memberChips(d.members));
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [member]);

  const rows = data?.rows || [];
  return (
    <div>
      <SectionTitle>🏛️ עסקאות חברי קונגרס</SectionTitle>
      <Card className="p-0">
        {chips.length > 0 && (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 py-2.5">
            <button type="button" onClick={() => { setMember(''); setShown(8); }} className={`min-h-8 shrink-0 rounded-full px-3 text-xs font-medium ${!member ? 'bg-accent text-on-accent' : 'bg-soft text-muted'}`}>הכול</button>
            {chips.map((c) => (
              <button key={c.name} type="button" onClick={() => { setMember(c.name); setShown(8); }} className={`min-h-8 shrink-0 rounded-full px-3 text-xs font-medium ${member === c.name ? 'bg-accent text-on-accent' : 'bg-soft text-muted'}`}><bdi>{c.label}</bdi></button>
            ))}
          </div>
        )}
        <div className="divide-y divide-line border-t border-line">
          {!data && !error && <Spinner />}
          {error && <div className="p-3"><ErrorBox>{error}</ErrorBox></div>}
          {data && !rows.length && <p className="p-4 text-center text-sm text-muted">{data.updated ? 'אין דיווחים תואמים' : CONGRESS_EMPTY}</p>}
          {rows.slice(0, shown).map((r) => <Row key={r.id} r={r} />)}
        </div>
        {rows.length > shown && (
          <button type="button" onClick={() => setShown((n) => n + 20)} className="w-full border-t border-line py-2.5 text-sm font-medium text-accent-ink hover:bg-soft">הצג עוד</button>
        )}
      </Card>
      <p className="mt-1 text-center text-xs text-muted">{CONGRESS_NOTE}</p>
    </div>
  );
}

// דף מניה: מי מחברי הקונגרס דיווח על המניה הזאת (לא מוצג כשאין דיווחים)
export function CongressForStock({ symbol }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let live = true;
    setData(null);
    api('/congress', { symbol })
      .then((d) => {
        if (live) setData(d);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [symbol]);
  const rows = data?.rows || [];
  if (!rows.length) return null;
  return (
    <div>
      <SectionTitle>🏛️ חברי קונגרס שדיווחו על המניה</SectionTitle>
      <Card className="divide-y divide-line p-0">
        {rows.slice(0, 6).map((r) => <Row key={r.id} r={r} showTicker={false} />)}
      </Card>
      <p className="mt-1 text-xs text-muted">{CONGRESS_NOTE}</p>
    </div>
  );
}
