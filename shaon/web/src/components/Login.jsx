// כניסה / קביעת סיסמה בפעם הראשונה (כמו ב"הסדרה"): הכול סגור בלי הסיסמה
import { useState } from 'react';
import { call } from '../lib/api';

export default function Login({ locked, month, onDone }) {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!locked && password !== again) return setError('שתי הסיסמאות צריכות להיות זהות');
    setBusy(true);
    setError('');
    try {
      onDone(await call(locked ? 'login' : 'setup', { password, month }));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-5">
      <div className="text-center">
        <img src="icon.svg" alt="" className="mx-auto mb-3 h-16 w-16 rounded-2xl" />
        <h1 className="text-3xl font-extrabold">שעון נוכחות</h1>
        <p className="mt-1 text-muted">{locked ? 'כניסה עם הסיסמה שלך' : 'פעם ראשונה – קובעים סיסמה'}</p>
      </div>
      <form onSubmit={submit} className="punch">
        <div className="punch-body flex flex-col gap-3 p-5">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            סיסמה
            <input type="password" autoFocus autoComplete={locked ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} className="field text-base" />
          </label>
          {!locked && (
            <label className="flex flex-col gap-1 text-sm font-semibold">
              הסיסמה שוב
              <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className="field text-base" />
            </label>
          )}
          {!locked && <p className="text-sm text-muted">לפחות 4 תווים. את הסיסמה הזאת תצטרכי בכל מכשיר חדש.</p>}
          {error && (
            <p role="alert" className="text-sm font-semibold text-bad">
              {error}
            </p>
          )}
          <button disabled={busy || password.length < 4} className="rounded-xl bg-stamp px-4 py-3 font-bold text-white disabled:opacity-50 dark:text-[#12121c]">
            {locked ? 'כניסה' : 'קביעת סיסמה וכניסה'}
          </button>
        </div>
      </form>
    </main>
  );
}
