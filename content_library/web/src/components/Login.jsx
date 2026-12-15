// כניסה עם סיסמה. בפעם הראשונה – קובעים סיסמה (השרת בודק)
import { useEffect, useState } from 'react';
import { call } from '../lib/api';

export default function Login({ onDone }) {
  const [setup, setSetup] = useState(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    call('status')
      .then((r) => setSetup(r.setup))
      .catch((e) => setError(e.message));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await call(setup ? 'setup' : 'login', { password });
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh grid place-items-center p-5">
      <form onSubmit={submit} className="w-full max-w-sm bg-card border border-line rounded-3xl p-6 shadow-sm">
        <div className="w-14 h-14 rounded-2xl bg-red grid place-items-center mb-4" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="w-7 h-7 fill-white"><path d="M8 5v14l11-7z" /></svg>
        </div>
        <h1 className="text-3xl font-extrabold">ספריית תוכן</h1>
        <p className="text-muted mt-1 mb-5">{setup ? 'פעם ראשונה – בוחרים סיסמה לאפליקציה.' : 'הסרטונים, התיאורים והנתונים שלך.'}</p>
        <label className="block text-sm font-semibold mb-1" htmlFor="pw">
          {setup ? 'סיסמה חדשה (4 תווים לפחות)' : 'סיסמה'}
        </label>
        <input id="pw" type="password" autoComplete={setup ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full min-h-12 rounded-xl border border-line bg-page px-3 text-base" />
        {error && <p className="text-red2 text-sm mt-2">{error}</p>}
        <button disabled={busy || setup === null || password.length < 4} className="mt-4 w-full min-h-12 rounded-xl bg-red text-white font-bold disabled:opacity-50">
          {busy ? 'רגע…' : setup ? 'לקבוע ולהיכנס' : 'כניסה'}
        </button>
      </form>
    </div>
  );
}
