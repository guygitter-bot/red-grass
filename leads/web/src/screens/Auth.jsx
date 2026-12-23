import { useEffect, useState } from 'react';
import { TextField } from '../components/ui';
import { api, setToken } from '../lib/api';

function Shell({ title, intro, children }) {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-[430px]">
        <div className="ticket-wrap"><div className="ticket ticket-form px-6! py-10! sm:px-9!">
          <h1 className="text-3xl">{title}</h1>
          {intro && <p className="mt-2 text-muted">{intro}</p>}
          <div className="mt-6">{children}</div>
        </div></div>
      </div>
    </main>
  );
}

function PassForm({ fields, button, run, children }) {
  const [v, setV] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await run(v);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="grid gap-5">
      {fields.map(({ key, ...f }) => <TextField key={key} {...f} value={v[key] || ''} onChange={(x) => setV({ ...v, [key]: x })} />)}
      {error && <p role="alert" className="font-medium text-late">{error}</p>}
      <button type="submit" className="btn btn-main" disabled={busy}>{busy ? 'רגע…' : button}</button>
      {children}
    </form>
  );
}

const EMAIL = { key: 'email', label: 'מייל', type: 'email', dir: 'ltr', autoComplete: 'username', inputMode: 'email' };
const NEW_PASS = { key: 'password', label: 'סיסמה', type: 'password', dir: 'ltr', autoComplete: 'new-password', hint: 'לפחות 8 תווים' };

function Recovery({ code, onDone }) {
  const [saved, setSaved] = useState(false);
  return (
    <Shell title="לשמור את הקוד הזה" intro="אם הסיסמה תישכח, זו הדרך היחידה להיכנס בלעדיה. הקוד מוצג פעם אחת. כדאי לצלם אותו או לכתוב במקום בטוח.">
      <p dir="ltr" className="rounded-md bg-ticket px-2 py-5 text-center text-[1.35rem] font-bold tracking-wide text-on-ticket select-all">{code}</p>
      <label className="mt-5 flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" className="mark" checked={saved} onChange={(e) => setSaved(e.target.checked)} />שמרתי את הקוד</label>
      <button type="button" className="btn btn-main mt-4 w-full" disabled={!saved} onClick={onDone}>להיכנס</button>
    </Shell>
  );
}

export default function Auth({ onDone }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('login');
  const [code, setCode] = useState('');
  const load = () => {
    setError('');
    api('/public').then(setInfo, (e) => setError(e.message));
  };
  useEffect(() => {
    load();
  }, []);

  if (code) return <Recovery code={code} onDone={onDone} />;
  if (error) return <Shell title="אין חיבור לשרת" intro={error}><button type="button" className="btn btn-main" onClick={load}>לנסות שוב</button></Shell>;
  if (!info) return null;
  const enter = (r) => {
    setToken(r.token);
    if (r.recovery) setCode(r.recovery);
    else onDone();
  };
  if (!info.ready) {
    return (
      <Shell title="מקימים את המערכת" intro="מי שממלא את הדף הזה הוא המנהל הראשי. אחר כך אפשר לצרף את הצוות.">
        <PassForm button="להקים את המערכת" run={async (v) => enter(await api('/setup', v))} fields={[
          { key: 'name', label: 'השם שלך', autoComplete: 'name' }, { key: 'business', label: 'שם העסק', hint: 'מופיע ללקוחות בראש כל טופס. אפשר לשנות אחר כך' }, EMAIL, NEW_PASS]} />
      </Shell>
    );
  }
  if (mode === 'recover') {
    return (
      <Shell title="סיסמה חדשה למנהל הראשי" intro="אנשי צוות ששכחו סיסמה מקבלים קישור חדש מהמנהל.">
        <PassForm button="לקבוע סיסמה" run={async (v) => enter(await api('/recover', v))} fields={[{ key: 'code', label: 'קוד השחזור', dir: 'ltr', autoComplete: 'off' }, { ...NEW_PASS, label: 'סיסמה חדשה' }]}>
          <button type="button" className="min-h-11 underline" onClick={() => setMode('login')}>חזרה לכניסה</button>
        </PassForm>
      </Shell>
    );
  }
  return (
    <Shell title={info.appName}>
      <PassForm key="login" button="כניסה" run={async (v) => enter(await api('/login', v))} fields={[EMAIL, { key: 'password', label: 'סיסמה', type: 'password', dir: 'ltr', autoComplete: 'current-password' }]}>
        <button type="button" className="min-h-11 underline" onClick={() => setMode('recover')}>שכחתי את הסיסמה</button>
      </PassForm>
    </Shell>
  );
}

export function Invite({ code, onDone }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/invite', { code }).then(setInfo, (e) => setError(e.message));
  }, [code]);
  if (error) return <Shell title="הקישור לא עובד" intro={error} />;
  if (!info) return null;
  return (
    <Shell title={`היי ${info.name}`} intro={`בוחרים סיסמה ונכנסים. שם המשתמש הוא המייל ${info.email}`}>
      <PassForm button="לשמור ולהיכנס" fields={[NEW_PASS]} run={async (v) => { setToken((await api('/invite/accept', { code, ...v })).token); onDone(); }} />
    </Shell>
  );
}
