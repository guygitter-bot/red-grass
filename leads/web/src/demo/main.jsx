// המערכת לדוגמה: אותם מסכים בדיוק, עם פס למעלה ועם נתונים מומצאים שנשמרים רק במכשיר
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from '../App';
import { Sheet } from '../components/ui';
import { getToken, setToken, useDemoServer } from '../lib/api';
import { useRoute } from '../lib/route';
import { applyTheme } from '../lib/theme';
import { open, restart, send } from './server';
import '@fontsource-variable/google-sans/wght.css';
import '@fontsource-variable/rubik/wght.css';
import '../index.css';

function Demo({ first }) {
  const route = useRoute();
  const [tokens, setTokens] = useState(first);
  const [round, setRound] = useState(0);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const agent = getToken() === tokens.agent;

  // המספרים מומצאים, אבל ייתכן שהם שייכים למישהו – אז לא באמת מתקשרים או כותבים
  useEffect(() => {
    const stop = (e) => {
      const href = e.target.closest?.('a')?.getAttribute('href') || '';
      const what = href.startsWith('tel:') ? 'נפתחת כאן שיחה ללקוח' : href.startsWith('mailto:') ? 'נפתח כאן מייל ללקוח' : /^https:\/\/wa\.me\/\d/.test(href) ? 'נפתח כאן וואטסאפ עם ההודעה' : '';
      if (!what) return;
      e.preventDefault();
      setNotice(`במערכת האמיתית ${what}`);
    };
    const out = () => window.location.reload();
    document.addEventListener('click', stop, true);
    window.addEventListener('lf-logout', out);
    return () => {
      document.removeEventListener('click', stop, true);
      window.removeEventListener('lf-logout', out);
    };
  }, []);
  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const enter = (token) => {
    setToken(token);
    window.location.hash = '#/';
    setRound((n) => n + 1);
  };
  const again = async () => {
    setBusy(true);
    const t = await restart();
    setTokens(t);
    enter(t.owner);
    setBusy(false);
    setAsking(false);
  };

  const isPublic = route.screen === 'public';
  return (
    <>
      <aside aria-label="מערכת לדוגמה" className="flex flex-wrap items-center gap-x-5 bg-[#06142e] px-4 text-sm text-[#fff] sm:px-6 sm:py-1">
        <p className="grow pt-2 sm:pb-2">{isPublic ? 'טופס לדוגמה. מה שממלאים כאן לא נשלח לאף אחד.' : <>מערכת לדוגמה, הלקוחות מומצאים.<span className="hidden sm:inline"> השינויים נשמרים רק במכשיר הזה.</span></>}</p>
        {isPublic ? <a className="flex min-h-11 items-center font-medium underline" href="#/">למערכת לדוגמה</a> : (
          <div className="flex gap-5">
            <button type="button" className="min-h-11 font-medium underline" onClick={() => enter(agent ? tokens.owner : tokens.agent)}>{agent ? 'לחזור למנהלת' : 'לראות כמו סוכן'}</button>
            <button type="button" className="min-h-11 font-medium underline" onClick={() => setAsking(true)}>להתחיל מחדש</button>
          </div>
        )}
      </aside>
      <App key={round} />
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(12px+var(--bar,0px)+env(safe-area-inset-top))] lg:top-auto z-50 lg:bottom-6 flex justify-center px-4">{notice && <p className="rounded-full bg-[#06142e] text-[#fff] ring-1 ring-[#fff]/25 px-5 py-3 font-medium text-page shadow-(--lift)">{notice}</p>}</div>
      {asking && (
        <Sheet title="להתחיל את הדוגמה מחדש?" onClose={() => setAsking(false)}>
          <p>הטפסים והלקוחות לדוגמה יחזרו למצב ההתחלתי, וכל מה ששינית כאן יימחק.</p>
          <div className="mt-5 flex gap-2"><button type="button" className="btn btn-main" disabled={busy} onClick={again}>{busy ? 'רגע…' : 'להתחיל מחדש'}</button><button type="button" className="btn" onClick={() => setAsking(false)}>להשאיר</button></div>
        </Sheet>
      )}
    </>
  );
}

applyTheme();
open().then((tokens) => {
  useDemoServer(send, tokens.owner);
  document.documentElement.style.setProperty('--bar', '72px'); // הודעות קופצות – מתחת לפס של הדוגמה
  createRoot(document.getElementById('root')).render(<StrictMode><Demo first={tokens} /></StrictMode>);
});
