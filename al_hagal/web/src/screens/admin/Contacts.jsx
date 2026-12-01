import { useMemo, useState } from 'react';
import { call } from '../../lib/api';
import { GENRES, MEDIA, ROLES, roleLabel } from '../../lib/model';
import { parseContactTable } from '../../lib/paste';
import { Field, copyText } from '../../components/ui';

const EMPTY = { name: '', role: 'host', outletId: '', outletName: '', show: '', email: '', medium: 'radio', genres: [], source: 'public', sourceUrl: '', notes: '', status: 'active' };
const STATUS = { pending: 'מחכה לאישור', active: 'פעיל', paused: 'מושהה' };

function ContactForm({ init, outlets, onSave, onCancel }) {
  const [f, setF] = useState({ ...EMPTY, ...init });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (g) => setF({ ...f, genres: f.genres.includes(g) ? f.genres.filter((x) => x !== g) : [...f.genres, g] });
  const submit = async (e) => {
    e.preventDefault();
    if (f.source === 'public' && !f.sourceUrl) return setErr('לכתובת ציבורית צריך קישור למקור');
    setErr('');
    await onSave(f);
  };
  return (
    <form onSubmit={submit} className="card border-ink">
      {err && <p className="mb-3 font-medium text-air" role="alert">{err}</p>}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="שם"><input className="field" value={f.name} onChange={set('name')} /></Field>
        <Field label="מייל"><input className="field" type="email" dir="ltr" value={f.email} onChange={set('email')} required /></Field>
        <Field label="תפקיד"><select className="field" value={f.role} onChange={set('role')}>{ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></Field>
        <Field label="תוכנית"><input className="field" value={f.show} onChange={set('show')} /></Field>
        <Field label="תחנה / ערוץ">
          <select className="field" value={f.outletId} onChange={(e) => {
            const o = outlets.find((x) => x.id === e.target.value);
            setF({ ...f, outletId: e.target.value, outletName: o ? o.name : f.outletName, medium: o ? o.medium : f.medium });
          }}>
            <option value="">— לא ברשימה —</option>
            {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </Field>
        {!f.outletId && <Field label="שם התחנה (חופשי)"><input className="field" value={f.outletName} onChange={set('outletName')} /></Field>}
        <Field label="סוג"><select className="field" value={f.medium} onChange={set('medium')}>{MEDIA.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></Field>
        <Field label="סטטוס"><select className="field" value={f.status} onChange={set('status')}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="איך הגיע אלינו"><select className="field" value={f.source} onChange={set('source')}><option value="public">כתובת ציבורית של התחנה</option><option value="signup">נרשם בעצמו / הסכים</option></select></Field>
        <Field label="קישור למקור" hint={f.source === 'public' ? 'חובה: הדף שבו התחנה מפרסמת את הכתובת' : ''}>
          <input className="field" dir="ltr" value={f.sourceUrl} onChange={set('sourceUrl')} placeholder="https://" />
        </Field>
      </div>
      <div className="mb-4">
        <span className="label">סגנונות (ריק = הכול)</span>
        <div className="flex flex-wrap gap-2">{GENRES.map((g) => <button key={g.id} type="button" className="pick" aria-pressed={f.genres.includes(g.id)} onClick={() => toggle(g.id)}>{g.label}</button>)}</div>
      </div>
      <Field label="הערות"><textarea className="field" style={{ minHeight: '4rem' }} value={f.notes} onChange={set('notes')} /></Field>
      <div className="flex gap-2"><button className="btn btn-air">שמירה</button><button type="button" className="btn btn-line" onClick={onCancel}>ביטול</button></div>
    </form>
  );
}

function Import({ run, setMsg, setErr }) {
  const [raw, setRaw] = useState('');
  const [res, setRes] = useState(null);
  const parsed = useMemo(() => parseContactTable(raw), [raw]);
  async function send() {
    const d = await run('/admin/contact-import', { rows: parsed.rows });
    if (d) {
      setRes(d);
      setMsg(`נוספו ${d.added}`);
      setRaw('');
    }
  }
  return (
    <details className="card mb-4">
      <summary>ייבוא מטבלה (הדבקה מאקסל)</summary>
      <p className="mb-2 text-sm text-muted">רק כתובות שהתחנה מפרסמת בעצמה (עם קישור למקור) או אנשים שהסכימו. שורה ראשונה: כותרות כמו שם, מייל, תחנה, תפקיד, מקור.</p>
      <textarea className="field" dir="auto" style={{ minHeight: '8rem' }} value={raw} onChange={(e) => { setRaw(e.target.value); setRes(null); }} placeholder={'שם\tמייל\tתחנה\tתפקיד\tמקור\nדנה\tdana@example.co.il\tכאן 88\tעורך/ת מוזיקלי/ת\thttps://...'} />
      {parsed.rows.length > 0 && (
        <>
          <div className="my-3 overflow-x-auto">
            <table className="tbl"><thead><tr><th>שם</th><th>מייל</th><th>תחנה</th><th>תפקיד</th><th>מקור</th></tr></thead>
              <tbody>{parsed.rows.slice(0, 50).map((r, i) => (
                <tr key={i}><td>{r.name}</td><td dir="ltr">{r.email}</td><td>{r.outletName}</td><td>{roleLabel(r.role)}</td><td dir="ltr">{r.sourceUrl ? '✓' : <b className="text-air">חסר</b>}</td></tr>
              ))}</tbody></table>
          </div>
          <button className="btn btn-air" onClick={send}>לייבא {parsed.rows.length} שורות</button>
        </>
      )}
      {res && (
        <div className="mt-3 rounded-xl bg-soft p-3">
          <b>נוספו {res.added}</b>
          {res.skipped.length > 0 && <><p className="mt-1">דולגו {res.skipped.length}:</p><ul className="list-disc ps-5 text-sm">{res.skipped.map((s, i) => <li key={i}>{s}</li>)}</ul></>}
        </div>
      )}
    </details>
  );
}

export default function Contacts({ st, run, load, setMsg, setErr }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [medium, setMedium] = useState('');
  const [outlet, setOutlet] = useState('');
  const [edit, setEdit] = useState(null); // null / 'new' / id
  const [limit, setLimit] = useState(60);
  const outlets = st.outlets;

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return st.contacts
      .filter((c) => (!status || c.status === status) && (!medium || c.medium === medium) && (!outlet || c.outletId === outlet))
      .filter((c) => !t || [c.name, c.email, c.outletName, c.show].some((x) => String(x || '').toLowerCase().includes(t)))
      .sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0) || b.createdAt - a.createdAt);
  }, [st.contacts, q, status, medium, outlet]);

  const save = async (f) => {
    const d = await run('/admin/contact', { ...f, id: edit === 'new' ? undefined : edit });
    if (d) setEdit(null);
  };
  const copyLink = async (c) => {
    if (c.link && (await copyText(c.link))) setMsg('הקישור האישי הועתק');
    else setErr('אין קישור (איש מדיה שלא אושר עדיין)');
  };
  const newLink = async (c) => {
    if (!window.confirm('קישור חדש מבטל את הישן. להמשיך?')) return;
    try {
      const d = await call('/admin/contact-link', { id: c.id });
      await copyText(d.link);
      setMsg('נוצר קישור חדש והועתק');
      load();
    } catch (e) {
      setErr(e.message);
    }
  };
  const del = (c) => {
    if (window.confirm(`למחוק את ${c.name || c.email}?`)) run('/admin/contact-delete', { id: c.id });
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input className="field w-auto min-w-0 flex-1" placeholder="חיפוש: שם, מייל, תחנה…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="field w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="סטטוס"><option value="">כל הסטטוסים</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className="field w-auto" value={medium} onChange={(e) => setMedium(e.target.value)} aria-label="סוג"><option value="">רדיו + טלוויזיה</option>{MEDIA.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
        <select className="field w-auto" value={outlet} onChange={(e) => setOutlet(e.target.value)} aria-label="תחנה"><option value="">כל התחנות</option>{outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        <button className="btn btn-air" onClick={() => setEdit('new')}>＋ איש מדיה</button>
      </div>
      <p className="mb-3 text-sm text-muted">רק כתובות שהתחנה מפרסמת בעצמה (עם קישור למקור) או אנשים שהסכימו.</p>
      <Import run={run} setMsg={setMsg} setErr={setErr} />
      {edit === 'new' && <div className="mb-4"><ContactForm init={{}} outlets={outlets} onSave={save} onCancel={() => setEdit(null)} /></div>}
      <p className="mb-2 text-sm text-muted">{list.length} אנשי מדיה</p>
      <ul className="grid gap-3 lg:grid-cols-2">
        {list.slice(0, limit).map((c) => (
          <li key={c.id} className={edit === c.id ? 'lg:col-span-2' : ''}>
            {edit === c.id ? (
              <ContactForm init={c} outlets={outlets} onSave={save} onCancel={() => setEdit(null)} />
            ) : (
              <div className="card">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="text-lg">{c.name || '(בלי שם)'}</b>
                  <span className={`chip ${c.status === 'active' ? 'chip-mint' : c.status === 'pending' ? 'chip-warn' : ''}`}>{STATUS[c.status]}</span>
                  {c.unsubscribed && <span className="chip chip-bad">ביקש להפסיק</span>}
                </div>
                <p className="text-sm">{c.outletName || 'ללא תחנה'}{c.show ? ` · ${c.show}` : ''} · {roleLabel(c.role)}</p>
                <p className="text-sm text-muted" dir="ltr" style={{ textAlign: 'right' }}>{c.email}</p>
                <p className="text-xs text-muted">{c.source === 'signup' ? 'נרשם בעצמו' : 'כתובת ציבורית'}{c.sourceUrl ? <> · <a className="underline" dir="ltr" href={c.sourceUrl} target="_blank" rel="noopener noreferrer">מקור</a></> : ''} · {c.genres.length ? `${c.genres.length} סגנונות` : 'כל הסגנונות'}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {c.status === 'pending' && <button className="btn btn-air btn-sm" onClick={() => run('/admin/contact', { ...c, status: 'active' })}>לאשר</button>}
                  <button className="btn btn-line btn-sm" onClick={() => setEdit(c.id)}>עריכה</button>
                  <button className="btn btn-line btn-sm" onClick={() => copyLink(c)}>להעתיק קישור אישי</button>
                  <button className="btn btn-line btn-sm" onClick={() => newLink(c)}>קישור חדש</button>
                  <button className="btn btn-line btn-sm" onClick={() => del(c)}>מחיקה</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {list.length > limit && <button className="btn btn-line mt-4 w-full" onClick={() => setLimit(limit + 60)}>להציג עוד</button>}
    </>
  );
}
