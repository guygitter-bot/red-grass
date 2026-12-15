// כניסה: בפעם הראשונה קובעים סיסמה, ואחר כך נכנסים איתה מכל מכשיר
import { useEffect, useState } from 'react';
import { api, setToken } from '../lib/api';
import { ErrorNote } from '../components/ui';

export default function Login({ onDone }) {
  const [ready, setReady] = useState(null); // null = בודקים, false = עוד אין סיסמה
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api('status').then((d) => setReady(d.ready), (e) => { setError(e); setReady(true); });
  }, []);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    if (ready === false && password !== again) {
      setError(new Error('הסיסמאות לא זהות'));
      return;
    }
    setBusy(true);
    try {
      const { token } = await api(ready === false ? 'setup' : 'login', { password });
      setToken(token);
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh bg-page text-ink lg:grid-cols-2">
      <div className="hidden bg-primary text-primary-ink lg:flex lg:flex-col lg:justify-end lg:p-14">
        <p className="display text-[9rem]">מלתחה</p>
        <p className="mt-4 max-w-sm text-lg font-light opacity-80">כל מה שלבשת, כמו קטלוג של חנות – והסטייליסט מרכיב ממנו את הלוק הבא.</p>
      </div>
      <form onSubmit={submit} className="flex flex-col justify-center px-6 py-16 sm:px-16">
        <div className="mx-auto w-full max-w-sm">
          <p className="display text-[4.5rem] lg:hidden">מלתחה</p>
          <h1 className="mt-6 text-xl font-medium lg:mt-0 lg:text-2xl">
            {ready === false ? 'ברוכים הבאים. קודם קובעים סיסמה' : 'כניסה לארון'}
          </h1>
          <p className="mt-2 text-[0.9375rem] text-muted">
            {ready === false
              ? 'הסיסמה שומרת על התמונות שלך. עם אותה סיסמה נכנסים גם מהטלפון וגם מהמחשב.'
              : 'אותה סיסמה בכל מכשיר.'}
          </p>
          <div className="mt-10 space-y-6">
            <input className="field" type="password" autoComplete={ready === false ? 'new-password' : 'current-password'} placeholder="סיסמה"
              value={password} onChange={(e) => setPassword(e.target.value)} aria-label="סיסמה" required minLength={ready === false ? 6 : 1} />
            {ready === false && (
              <input className="field" type="password" autoComplete="new-password" placeholder="שוב, ליתר ביטחון"
                value={again} onChange={(e) => setAgain(e.target.value)} aria-label="אימות סיסמה" required />
            )}
          </div>
          <ErrorNote error={error} className="mt-6" />
          <button className="btn btn-primary mt-8 w-full" disabled={busy || ready === null || !password}>
            {busy ? 'רגע…' : ready === false ? 'לקבוע סיסמה ולהיכנס' : 'כניסה'}
          </button>
        </div>
      </form>
    </div>
  );
}
