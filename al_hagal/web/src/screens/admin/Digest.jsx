import { useState } from 'react';
import { copyText } from '../../components/ui';
import { fmtStamp } from '../../lib/stats';
import { niceDate } from '../../lib/model';

// שורה של נמען במייל – שליחה ידנית דרך המייל של המנהל
function Row({ d, rec, manual, run, setErr, setMsg }) {
  const [composed, setComposed] = useState(null);
  async function compose() {
    const r = await run('/admin/digest-mark', { id: d.id, cid: rec.cid, compose: true });
    if (!r) return;
    setComposed(r);
    window.location.href = r.mailto;
  }
  async function copy() {
    if (await copyText(composed.text)) setMsg('הטקסט הועתק');
    else setErr('אי אפשר להעתיק');
  }
  return (
    <li className="rounded-xl bg-soft p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-[12rem] flex-1 break-words">
          <b>{rec.name || 'איש מדיה'}</b> <span className="text-sm text-muted">· {rec.outletName}</span>
          <div className="break-all text-xs text-muted" dir="ltr" style={{ textAlign: "right" }}>{rec.email}</div>
        </div>
        {rec.sentAt ? <span className="chip chip-mint">נשלח {fmtStamp(rec.sentAt)}</span> : <span className="chip chip-warn">לא נשלח</span>}
        {manual && !rec.sentAt && <button className="btn btn-air btn-sm" onClick={compose}>לשלוח מהמייל שלי</button>}
      </div>
      {rec.error && <p className="mt-1 text-sm font-medium text-air">שגיאה: {rec.error}</p>}
      {composed && !rec.sentAt && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button className="btn btn-mint btn-sm" onClick={() => run('/admin/digest-mark', { id: d.id, cid: rec.cid })}>סמן כנשלח</button>
          <button className="btn btn-line btn-sm" onClick={copy}>להעתיק טקסט</button>
          <a className="btn btn-line btn-sm" href={composed.mailto}>לפתוח שוב את המייל</a>
        </div>
      )}
    </li>
  );
}

export default function Digest({ st, run, setErr, setMsg }) {
  const [busy, setBusy] = useState(false);
  const manual = st.mailMode === 'manual';
  const title = (id) => st.releases.find((r) => r.id === id)?.title || '—';
  const upcoming = st.upcoming.map((id) => st.releases.find((r) => r.id === id)).filter(Boolean);

  async function build() {
    setBusy(true);
    await run('/admin/digest-build');
    setBusy(false);
  }

  return (
    <>
      <div className={`mb-4 rounded-2xl px-4 py-3 ${manual ? 'bg-warn-soft' : 'bg-mint-soft'}`}>
        {manual
          ? 'שליחה אוטומטית תופעל כשיהיה דומיין למערכת. עד אז שולחים ידנית: לכל איש מדיה לוחצים "לשלוח מהמייל שלי", המייל נפתח מוכן, ואחרי השליחה מסמנים "נשלח".'
          : 'שליחה אוטומטית פעילה. המייל נבנה ויוצא לבד ביום ראשון בבוקר.'}
      </div>
      <section className="card mb-6">
        <h2 className="display mb-2 text-2xl">מה יוצא במייל הבא</h2>
        {upcoming.length === 0 ? <p className="text-muted">אין שירים מאושרים שמחכים.</p> : (
          <ul className="mb-3 grid gap-1">{upcoming.map((r) => <li key={r.id}>🎵 <b>{r.title}</b> – {r.artistName} <span className="text-sm text-muted">(הפצה {niceDate(r.releaseDate)})</span></li>)}</ul>
        )}
        <button className="btn btn-air" disabled={busy || upcoming.length === 0} onClick={build}>{busy ? 'בונה…' : 'לבנות את המייל עכשיו'}</button>
      </section>

      <h2 className="display mb-3 text-2xl">מיילים קודמים</h2>
      {st.digests.length === 0 && <p className="text-muted">עדיין לא נבנה מייל.</p>}
      <div className="grid gap-4">
        {st.digests.map((d) => {
          const sent = d.recipients.filter((x) => x.sentAt).length;
          const failed = d.recipients.some((x) => x.error && !x.sentAt);
          return (
            <details key={d.id} className="card" open={st.digests[0].id === d.id}>
              <summary className="flex-wrap gap-2">
                <span>{niceDate(d.date)}</span>
                <span className="chip">{d.releaseIds.length} שירים</span>
                <span className="chip chip-mint">{sent} / {d.recipients.length} נשלחו</span>
              </summary>
              <p className="my-2 text-sm text-muted">{d.releaseIds.map(title).join(' · ')}</p>
              {!manual && failed && <button className="btn btn-air btn-sm mb-3" onClick={() => run('/admin/digest-send', { id: d.id })}>לשלוח שוב למי שנכשל</button>}
              <ul className="grid gap-2 lg:grid-cols-2">
                {d.recipients.map((rec) => <Row key={rec.cid} d={d} rec={rec} manual={manual} run={run} setErr={setErr} setMsg={setMsg} />)}
              </ul>
            </details>
          );
        })}
      </div>
    </>
  );
}
