import { useCallback, useEffect, useState } from 'react';
import { authCall, call, getToken, logout } from '../lib/api';
import { Header, Page, Spinner, ErrorBox } from '../components/ui';
import { Field } from '../components/ui';
import Review from './admin/Review';
import Digest from './admin/Digest';
import Contacts from './admin/Contacts';
import Outlets from './admin/Outlets';
import { Releases, Artists, Settings } from './admin/More';

const TABS = [
  ['review', 'לאישור'],
  ['digest', 'המייל השבועי'],
  ['contacts', 'אנשי מדיה'],
  ['outlets', 'תחנות'],
  ['releases', 'שירים'],
  ['artists', 'אמנים'],
  ['settings', 'הגדרות'],
];

// כניסת בעלים: בפעם הראשונה קובעים סיסמה, אחר כך נכנסים
function OwnerLogin({ hasOwner, onIn }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await authCall(hasOwner ? '/login' : '/setup', { password: pw });
      onIn();
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page narrow>
      <h1 className="display mb-1 text-4xl">{hasOwner ? 'כניסת מנהל' : 'קובעים סיסמת מנהל'}</h1>
      <p className="mb-6 text-muted">{hasOwner ? 'רק לבעלי המערכת.' : 'זו הפעם הראשונה. הסיסמה שתכתבו עכשיו תהיה הסיסמה של המערכת (לפחות 8 תווים).'}</p>
      <form onSubmit={submit} className="card">
        <ErrorBox error={err} />
        <Field label="סיסמה"><input className="field" type="password" dir="ltr" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={hasOwner ? 'current-password' : 'new-password'} required /></Field>
        <button className="btn btn-air btn-lg w-full" disabled={busy}>{busy ? 'רגע…' : hasOwner ? 'כניסה' : 'לקבוע סיסמה'}</button>
      </form>
    </Page>
  );
}

export default function Admin() {
  const [st, setSt] = useState(null);
  const [pub, setPub] = useState(null);
  const [tab, setTab] = useState('review');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    if (!getToken()) {
      setPub(await call('/public').catch((e) => (setErr(e.message), null)));
      return;
    }
    try {
      setSt(await call('/admin/state'));
    } catch (e) {
      if (e.status === 401 || e.status === 403) {
        setSt(null);
        setPub(await call('/public').catch(() => null));
      } else setErr(e.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // מריץ פעולה של ניהול; רוב הפעולות מחזירות את המצב המלא
  const run = useCallback(async (path, body = {}) => {
    setErr('');
    setMsg('');
    try {
      const d = await call(path, body);
      if (d.role === 'owner' && d.contacts) setSt(d);
      else if (d.state) setSt(d.state);
      return d;
    } catch (e) {
      setErr(e.message);
      if (e.status === 401) setSt(null);
      return null;
    }
  }, []);

  const out = async () => {
    await logout();
    setSt(null);
    load();
  };

  const props = { st, run, load, setErr, setMsg };
  const pendingN = st ? st.releases.filter((r) => r.status === 'pending').length : 0;
  const contactsPending = st ? st.contacts.filter((c) => c.status === 'pending').length : 0;

  return (
    <div className="min-h-screen bg-page">
      <Header right={st && <button className="btn btn-line btn-sm" onClick={out}>יציאה</button>} />
      {!st && !pub && !err && <Spinner />}
      {!st && pub && <OwnerLogin hasOwner={pub.hasOwner} onIn={load} />}
      {st && (
        <Page>
          <h1 className="display mb-4 text-4xl">ניהול</h1>
          <div className="tabs mb-5" role="tablist">
            {TABS.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} className="tab" onClick={() => setTab(id)}>
                {label}
                {id === 'review' && pendingN > 0 && <span className="chip chip-air me-2 ms-1">{pendingN}</span>}
                {id === 'contacts' && contactsPending > 0 && <span className="chip chip-air me-2 ms-1">{contactsPending}</span>}
              </button>
            ))}
          </div>
          <ErrorBox error={err} />
          {msg && <div className="mb-3 rounded-2xl bg-mint-soft px-4 py-3" role="status">{msg}</div>}
          {tab === 'review' && <Review {...props} />}
          {tab === 'digest' && <Digest {...props} />}
          {tab === 'contacts' && <Contacts {...props} />}
          {tab === 'outlets' && <Outlets {...props} />}
          {tab === 'releases' && <Releases {...props} />}
          {tab === 'artists' && <Artists {...props} />}
          {tab === 'settings' && <Settings {...props} />}
        </Page>
      )}
      {!st && err && <Page narrow><ErrorBox error={err} /></Page>}
    </div>
  );
}
