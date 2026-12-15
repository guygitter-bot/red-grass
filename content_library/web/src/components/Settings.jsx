// הגדרות: מצב לילה, "המפתח ל-Claude" (כדי ש-Claude יוכל להוסיף סרטונים לבד), יציאה
import { useEffect, useState } from 'react';
import { call, forget } from '../lib/api';
import { getTheme, setTheme } from '../lib/theme';
import { heDate } from '../lib/format';

export default function Settings({ onLogout }) {
  const [theme, setT] = useState(getTheme());
  const [info, setInfo] = useState(null);
  const [key, setKey] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    call('claude-key-info')
      .then(setInfo)
      .catch((e) => setError(e.message));
  }, []);

  const make = async () => {
    setError('');
    try {
      const r = await call('claude-key');
      setKey(r.key);
      setInfo({ has: true, at: Date.now() });
    } catch (e) {
      setError(e.message);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const logout = async () => {
    try {
      await call('logout');
    } catch {
      forget();
    }
    onLogout();
  };
  const at = info?.at ? heDate(new Date(info.at).toISOString().slice(0, 10)) : '';

  return (
    <main className="max-w-xl mx-auto p-4" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
      <a href="#/" className="inline-flex items-center min-h-11 text-red2 font-semibold">
        → חזרה
      </a>
      <h1 className="text-3xl font-extrabold mt-1 mb-5">הגדרות</h1>

      <section className="bg-card border border-line rounded-2xl p-4 mb-4">
        <h2 className="font-bold mb-2">מראה</h2>
        <div className="flex gap-2">
          {[
            ['auto', 'לפי הטלפון'],
            ['light', 'בהיר'],
            ['dark', 'כהה'],
          ].map(([v, l]) => (
            <button key={v} aria-pressed={theme === v} onClick={() => (setTheme(v), setT(v))} className={`min-h-11 px-4 rounded-full border ${theme === v ? 'bg-ink text-page border-ink' : 'border-line'}`}>
              {l}
            </button>
          ))}
        </div>
      </section>

      <section className="bg-card border border-line rounded-2xl p-4 mb-4">
        <h2 className="font-bold">המפתח ל-Claude</h2>
        <p className="text-sm text-muted mt-1 leading-relaxed">
          בעזרת המפתח Claude מוסיף לכאן לבד כל סרטון שהוא מכין, וקורא את המספרים כדי ללמוד מה עובד. כש-Claude מבקש אותו – יוצרים מפתח, מעתיקים, ומדביקים בחלון המאובטח ש-Claude פותח (לא בצ'אט).
        </p>
        <p className="text-sm mt-2">{info ? (info.has ? `יש מפתח פעיל (נוצר ב-${at}).` : 'עוד אין מפתח.') : ''}</p>
        {key ? (
          <div className="mt-3">
            <code dir="ltr" className="block break-all bg-page border border-line rounded-xl p-2.5 text-sm">
              {key}
            </code>
            <button onClick={copy} className="mt-2 min-h-11 px-4 rounded-xl bg-red text-white font-semibold">
              {copied ? 'הועתק ✓' : 'העתקה'}
            </button>
            <p className="text-xs text-muted mt-2">המפתח מוצג רק עכשיו. מפתח חדש מבטל את הקודם.</p>
          </div>
        ) : (
          <button onClick={make} className="mt-3 min-h-11 px-4 rounded-xl bg-line font-semibold">
            {info?.has ? 'ליצור מפתח חדש' : 'ליצור מפתח'}
          </button>
        )}
        {error && <p className="text-red2 text-sm mt-2">{error}</p>}
      </section>

      <button onClick={logout} className="min-h-11 px-4 rounded-xl border border-line">
        יציאה מהמכשיר הזה
      </button>
    </main>
  );
}
