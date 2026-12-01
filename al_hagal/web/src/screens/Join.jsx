import { useEffect, useState } from 'react';
import { call } from '../lib/api';
import { GENRES, MEDIA, ROLES } from '../lib/model';
import { ErrorBox, Field, Header, Page, Spinner } from '../components/ui';

const OTHER = '__other';

export default function Join() {
  const [pub, setPub] = useState(null);
  const [f, setF] = useState({ name: '', role: 'host', outletId: '', outletName: '', show: '', email: '', medium: 'radio', genres: [], consent: false });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    call('/public').then(setPub).catch((e) => setErr(e.message));
  }, []);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (g) => setF({ ...f, genres: f.genres.includes(g) ? f.genres.filter((x) => x !== g) : [...f.genres, g] });

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const other = f.outletId === OTHER;
      await call('/media/join', { ...f, outletId: other ? '' : f.outletId, outletName: other ? f.outletName : '' });
      setDone(true);
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }

  const outlets = pub?.outlets || [];
  const groups = MEDIA.map((m) => ({ ...m, list: outlets.filter((o) => o.medium === m.id) })).filter((g) => g.list.length);

  return (
    <div className="min-h-screen bg-page">
      <Header />
      <Page narrow>
        {!pub && !err && <Spinner />}
        {done ? (
          <div className="card mt-6 text-center">
            <div className="mb-2 text-5xl">📻</div>
            <h1 className="display mb-2 text-3xl">תודה!</h1>
            <p className="text-lg">אחרי אישור קצר תקבל/י קישור אישי במייל.</p>
            <a href="#/" className="btn btn-line mt-5">לדף הבית</a>
          </div>
        ) : (
          pub && (
            <>
              <h1 className="display mb-1 text-4xl">שירים חדשים, פעם בשבוע</h1>
              <p className="mb-6 text-muted">מייל אחד מסודר עם שירי השבוע – אפשר להקשיב, להוריד באיכות שידור ולהגיב בלחיצה.</p>
              <ErrorBox error={err} />
              {!pub.mediaJoinOpen ? (
                <div className="card">ההרשמה סגורה כרגע. נסו שוב בקרוב.</div>
              ) : (
                <form onSubmit={submit} className="card">
                  <Field label="שם"><input className="field" value={f.name} onChange={set('name')} autoComplete="name" required /></Field>
                  <Field label="תפקיד">
                    <select className="field" value={f.role} onChange={set('role')}>
                      {ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                    </select>
                  </Field>
                  <Field label="תחנה / ערוץ">
                    <select className="field" value={f.outletId} onChange={(e) => {
                      const o = outlets.find((x) => x.id === e.target.value);
                      setF({ ...f, outletId: e.target.value, medium: o ? o.medium : f.medium });
                    }} required>
                      <option value="">בחרו…</option>
                      {groups.map((g) => (
                        <optgroup key={g.id} label={g.label}>
                          {g.list.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                        </optgroup>
                      ))}
                      <option value={OTHER}>אחר (לכתוב)</option>
                    </select>
                  </Field>
                  {f.outletId === OTHER && (
                    <>
                      <Field label="שם התחנה / הערוץ"><input className="field" value={f.outletName} onChange={set('outletName')} required /></Field>
                      <Field label="סוג">
                        <select className="field" value={f.medium} onChange={set('medium')}>
                          {MEDIA.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                        </select>
                      </Field>
                    </>
                  )}
                  <Field label="תוכנית (אם יש)"><input className="field" value={f.show} onChange={set('show')} /></Field>
                  <Field label="מייל"><input className="field" type="email" dir="ltr" value={f.email} onChange={set('email')} autoComplete="email" required /></Field>
                  <div className="mb-4">
                    <span className="label">איזה סגנונות מתאימים לך?</span>
                    <div className="flex flex-wrap gap-2">
                      {GENRES.map((g) => (
                        <button key={g.id} type="button" className="pick" aria-pressed={f.genres.includes(g.id)} onClick={() => toggle(g.id)}>{g.label}</button>
                      ))}
                    </div>
                    <p className="hint">לא בחרתם? תקבלו הכול.</p>
                  </div>
                  <label className="mb-5 flex cursor-pointer items-start gap-3 rounded-2xl bg-soft p-3">
                    <input type="checkbox" className="mt-1 h-6 w-6 flex-none accent-[#d7263d]" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} required />
                    <span>אני מאשר/ת לקבל שירים חדשים במייל (בערך פעם בשבוע). אפשר להפסיק בכל רגע בלחיצה.</span>
                  </label>
                  <button className="btn btn-air btn-lg w-full" disabled={busy || !f.consent}>{busy ? 'שולח…' : 'להצטרף'}</button>
                </form>
              )}
            </>
          )
        )}
      </Page>
    </div>
  );
}
