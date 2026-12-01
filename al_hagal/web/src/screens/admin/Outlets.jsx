import { useState } from 'react';
import { MEDIA } from '../../lib/model';
import { Field } from '../../components/ui';

const KINDS = [['national', 'ארצי'], ['regional', 'אזורי'], ['online', 'אינטרנטי'], ['tv', 'טלוויזיה'], ['other', 'אחר']];
const EMPTY = { name: '', kind: 'regional', medium: 'radio', region: '', site: '', notes: '', verified: false, hidden: false };

function OutletForm({ init, onSave, onCancel }) {
  const [f, setF] = useState({ ...EMPTY, ...init });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="card border-ink" onSubmit={(e) => { e.preventDefault(); onSave(f); }}>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="שם"><input className="field" value={f.name} onChange={set('name')} required /></Field>
        <Field label="אזור"><input className="field" value={f.region} onChange={set('region')} /></Field>
        <Field label="סוג מדיה"><select className="field" value={f.medium} onChange={set('medium')}>{MEDIA.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></Field>
        <Field label="סוג תחנה"><select className="field" value={f.kind} onChange={set('kind')}>{KINDS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="אתר"><input className="field" dir="ltr" value={f.site} onChange={set('site')} placeholder="https://" /></Field>
        <Field label="הערות"><input className="field" value={f.notes} onChange={set('notes')} /></Field>
      </div>
      <label className="mb-2 flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={f.verified} onChange={(e) => setF({ ...f, verified: e.target.checked })} /> נבדק מול מקור ציבורי</label>
      <label className="mb-4 flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={f.hidden} onChange={(e) => setF({ ...f, hidden: e.target.checked })} /> מוסתר מהרשימה לנרשמים</label>
      <div className="flex gap-2"><button className="btn btn-air">שמירה</button><button type="button" className="btn btn-line" onClick={onCancel}>ביטול</button></div>
    </form>
  );
}

export default function Outlets({ st, run }) {
  const [edit, setEdit] = useState(null);
  const count = (id) => st.contacts.filter((c) => c.outletId === id && c.status === 'active').length;
  const unverified = st.outlets.filter((o) => !o.verified).length;
  const save = async (f) => {
    if (await run('/admin/outlet', { ...f, id: edit === 'new' ? undefined : edit })) setEdit(null);
  };
  const sorted = [...st.outlets].sort((a, b) => a.medium.localeCompare(b.medium) || a.name.localeCompare(b.name, 'he'));
  return (
    <>
      {unverified > 0 && <div className="mb-4 rounded-2xl bg-warn-soft px-4 py-3">רשימת ההתחלה עוד לא נבדקה מול מקורות: {unverified} תחנות לא מסומנות "נבדק". כדאי לעבור, לתקן ולסמן.</div>}
      <button className="btn btn-air mb-4" onClick={() => setEdit('new')}>＋ תחנה</button>
      {edit === 'new' && <div className="mb-4"><OutletForm init={{}} onSave={save} onCancel={() => setEdit(null)} /></div>}
      <ul className="grid gap-3 lg:grid-cols-2">
        {sorted.map((o) => (
          <li key={o.id} className={edit === o.id ? 'lg:col-span-2' : ''}>
            {edit === o.id ? <OutletForm init={o} onSave={save} onCancel={() => setEdit(null)} /> : (
              <div className={`card ${o.hidden ? 'opacity-60' : ''}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <b className="text-lg">{o.name}</b>
                  <span className="chip">{MEDIA.find((m) => m.id === o.medium)?.label}</span>
                  {o.verified ? <span className="chip chip-mint">נבדק</span> : <span className="chip chip-warn">לא נבדק</span>}
                  {o.hidden && <span className="chip">מוסתר</span>}
                </div>
                <p className="text-sm text-muted">{KINDS.find(([k]) => k === o.kind)?.[1]} · {o.region || 'ללא אזור'}{o.site && <> · <a className="underline" dir="ltr" href={o.site} target="_blank" rel="noopener noreferrer">אתר</a></>}</p>
                <p className="mt-1 text-sm"><b>{count(o.id)}</b> אנשי מדיה פעילים</p>
                <button className="btn btn-line btn-sm mt-2" onClick={() => setEdit(o.id)}>עריכה</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
