import { useMemo, useState } from 'react';
import { Empty, Head, stageTint } from '../components/ui';
import { money, sourceName, summary } from '../lib/desk';

const RANGES = [['7', 'שבוע'], ['30', 'חודש'], ['90', 'שלושה חודשים'], ['0', 'מההתחלה']];

function Table({ title, rows, name }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  if (!rows.length) return null;
  return (
    <section className="rounded-[28px] bg-card p-5 sm:p-7">
      <h2 className="mb-3 text-xl">{title}</h2>
      <table className="w-full">
        <thead className="text-sm text-muted"><tr><th className="w-2/5 pb-1 text-start font-normal"><span className="sr-only">{title}</span></th><th className="pb-1 text-start font-normal">לידים</th><th className="w-20 pb-1 text-end font-normal">נסגרו</th></tr></thead>
        <tbody>{rows.slice(0, 10).map((r) => (
          <tr key={r.id} className="border-t border-line"><th scope="row" className="py-2.5 pe-3 text-start font-medium">{name(r.id)}</th>
            <td><span className="flex items-center gap-2"><span className="h-3 rounded-full bg-ink" style={{ width: `${(r.total / max) * 70}%` }} /><span className="num text-base">{r.total}</span></span></td>
            <td className="text-end text-done"><span className="num text-base">{r.won}</span></td></tr>
        ))}</tbody>
      </table>
    </section>
  );
}

export default function Reports({ leads, settings, members, manager }) {
  const [range, setRange] = useState('30');
  const s = useMemo(() => summary(leads, settings, Number(range) ? Date.now() - Number(range) * 864e5 : 0), [leads, settings, range]);
  const closed = s.won + s.lost;
  return (
    <>
      <Head title="סיכום"><div className="seg overflow-x-auto" role="group" aria-label="תקופה">{RANGES.map(([id, name]) => <button key={id} type="button" aria-pressed={range === id} onClick={() => setRange(id)}>{name}</button>)}</div></Head>
      {!s.total ? <Empty title="אין לידים בתקופה הזאת">אפשר לבחור תקופה ארוכה יותר.</Empty> : (
        <div className="grid gap-6">
          <p className="max-w-[46ch] text-2xl leading-relaxed">
            {s.total === 1 ? 'נכנס ליד אחד' : `נכנסו ${s.total} לידים`}, {s.won === 0 ? 'ועוד לא נסגרה עסקה' : s.won === 1 ? 'ועסקה אחת נסגרה' : `ו־${s.won} נסגרו בהצלחה`}{s.wonValue > 0 ? <> בשווי <strong>{money(s.wonValue)}</strong></> : ''}.
            {closed > 0 && ` מתוך ${closed === 1 ? 'ליד אחד שהסתיים' : `${closed} שהסתיימו`}, ${Math.round((s.won / closed) * 100)}% הפכו ללקוחות.`}
            {s.openValue > 0 && <> בטיפול עכשיו: <strong>{money(s.openValue)}</strong>.</>}
          </p>
          <section>
            <h2 className="mb-3 text-xl">איפה הלידים עומדים</h2>
            <div className="rounded-[28px] bg-card p-5 sm:p-7">
              <div aria-hidden="true" className="flex h-16 gap-1 overflow-hidden rounded-md">{s.stages.filter((x) => x.total).map((x) => <span key={x.id} className={`min-w-3 rounded-[8px] ${stageTint(settings, x)}`} style={{ flexGrow: x.total, flexBasis: 0 }} />)}</div>
              <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">{s.stages.map((x) => <li key={x.id}><span className="num text-4xl">{x.total}</span><span className="mt-1.5 flex items-center gap-2"><i className={`h-3 w-3 shrink-0 rounded-full ${stageTint(settings, x)}`} />{x.name}</span></li>)}</ul>
            </div>
          </section>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Table title="מאיפה הגיעו" rows={s.bySource} name={sourceName} />
            <Table title="לפי טופס" rows={s.byForm} name={(x) => x} />
            {manager && members.length > 1 && <Table title="לפי מטפל" rows={s.byAgent} name={(id) => members.find((m) => m.id === id)?.name || 'בלי שיוך'} />}
          </div>
        </div>
      )}
    </>
  );
}
