import { useMemo, useState } from 'react';
import { Empty, Head, stageTint } from '../components/ui';
import { money, sourceName, summary } from '../lib/desk';

const RANGES = [['7', 'שבוע'], ['30', 'חודש'], ['90', 'שלושה חודשים'], ['0', 'מההתחלה']];

function Table({ title, rows, name }) {
  const max = Math.max(1, ...rows.map((r) => r.total));
  if (!rows.length) return null;
  return (
    <section>
      <h2 className="mb-2 text-xl">{title}</h2>
      <table className="w-full">
        <thead className="text-sm text-muted"><tr><th className="w-2/5 pb-1 text-start font-normal"><span className="sr-only">{title}</span></th><th className="pb-1 text-start font-normal">לידים</th><th className="w-20 pb-1 text-end font-normal">נסגרו</th></tr></thead>
        <tbody>{rows.slice(0, 10).map((r) => (
          <tr key={r.id} className="border-t border-line"><th scope="row" className="py-2.5 pe-3 text-start font-medium">{name(r.id)}</th>
            <td><span className="flex items-center gap-2"><span className="h-4 rounded-[2px] bg-ink" style={{ width: `${(r.total / max) * 70}%` }} /><span className="dots text-2xl">{r.total}</span></span></td>
            <td className="text-end text-done"><span className="dots text-2xl">{r.won}</span></td></tr>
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
      <Head title="סיכום"><div className="flex flex-wrap rounded-md bg-card p-1" role="group" aria-label="תקופה">{RANGES.map(([id, name]) => <button key={id} type="button" aria-pressed={range === id} onClick={() => setRange(id)} className={`min-h-10 rounded-sm px-3 font-medium ${range === id ? 'bg-ink text-page' : ''}`}>{name}</button>)}</div></Head>
      {!s.total ? <Empty title="אין לידים בתקופה הזאת">אפשר לבחור תקופה ארוכה יותר.</Empty> : (
        <div className="grid gap-10">
          <p className="max-w-[46ch] text-2xl leading-relaxed">
            {s.total === 1 ? 'נכנס ליד אחד' : `נכנסו ${s.total} לידים`}, {s.won === 0 ? 'ועוד לא נסגרה עסקה' : s.won === 1 ? 'ועסקה אחת נסגרה' : `ו־${s.won} נסגרו בהצלחה`}{s.wonValue > 0 ? <> בשווי <strong>{money(s.wonValue)}</strong></> : ''}.
            {closed > 0 && ` מתוך ${closed === 1 ? 'ליד אחד שהסתיים' : `${closed} שהסתיימו`}, ${Math.round((s.won / closed) * 100)}% הפכו ללקוחות.`}
            {s.openValue > 0 && <> בטיפול עכשיו: <strong>{money(s.openValue)}</strong>.</>}
          </p>
          <section>
            <h2 className="mb-3 text-xl">איפה הלידים עומדים</h2>
            <ul className="flex flex-wrap gap-1.5">{settings.stages.map((x) => { const st = s.stages.find((y) => y.id === x.id); return <li key={x.id} className={`flex min-w-[126px] flex-1 flex-col justify-between gap-5 rounded-sm p-3 ${stageTint(settings, x)}`}><span className="font-medium">{x.name}</span><span className="dots text-5xl">{st.total}</span></li>; })}</ul>
          </section>
          <div className="grid gap-10 lg:grid-cols-2">
            <Table title="מאיפה הגיעו" rows={s.bySource} name={sourceName} />
            <Table title="לפי טופס" rows={s.byForm} name={(x) => x} />
            {manager && members.length > 1 && <Table title="לפי מטפל" rows={s.byAgent} name={(id) => members.find((m) => m.id === id)?.name || 'בלי שיוך'} />}
          </div>
        </div>
      )}
    </>
  );
}
