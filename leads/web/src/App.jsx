import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './components/Icon';
import { ToastProvider, useToast } from './components/ui';
import { allLeads, api, getToken } from './lib/api';
import { buildQueue } from './lib/desk';
import { useRoute } from './lib/route';
import Auth, { Invite } from './screens/Auth';
import FormEditor from './screens/FormEditor';
import Forms from './screens/Forms';
import Lead from './screens/Lead';
import Leads from './screens/Leads';
import More from './screens/More';
import PublicForm from './screens/PublicForm';
import Reports from './screens/Reports';
import Today from './screens/Today';

const NAV = [
  { id: 'today', path: '', name: 'התור', icon: 'queue' },
  { id: 'leads', path: 'leads', name: 'לידים', icon: 'leads' },
  { id: 'forms', path: 'forms', name: 'טפסים', icon: 'forms', manager: true },
  { id: 'reports', path: 'reports', name: 'סיכום', icon: 'reports' },
  { id: 'more', path: 'more', name: 'הגדרות', icon: 'more' },
];
const PARENT = { lead: 'leads', form: 'forms' };

export default function App() {
  const route = useRoute();
  if (route.screen === 'public') return <PublicForm key={route.id} id={route.id} src={route.src} />;
  return <ToastProvider><Team route={route} /></ToastProvider>;
}

function Team({ route }) {
  const [signedIn, setSignedIn] = useState(!!getToken());
  useEffect(() => {
    const out = () => setSignedIn(false);
    window.addEventListener('lf-logout', out);
    return () => window.removeEventListener('lf-logout', out);
  }, []);
  if (route.screen === 'invite') return <Invite code={route.id} onDone={() => { setSignedIn(true); window.location.hash = '#/'; }} />;
  if (!signedIn) return <Auth onDone={() => setSignedIn(true)} />;
  return <Desk route={route} />;
}

// הנתונים של האפליקציה: נטענים בפתיחה, ומתרעננים כשמשהו השתנה בשרת (בדיקה קלה כל 40 שניות וכשחוזרים לאפליקציה)
function useDesk() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const rev = useRef(-1);

  const refresh = useCallback(async () => {
    const [state, leads] = await Promise.all([api('/state'), allLeads()]);
    rev.current = state.rev;
    setData({ ...state, leads });
    setError('');
  }, []);

  useEffect(() => {
    refresh().catch((e) => setError(e.message));
    const check = async () => {
      if (document.hidden) return;
      try {
        if ((await api('/rev')).rev !== rev.current) await refresh();
      } catch {
        // אין רשת כרגע – ננסה שוב בפעם הבאה
      }
    };
    const t = setInterval(check, 40000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', check);
    };
  }, [refresh]);

  // שינוי בליד: מופיע מיד ברשימה, ואם השרת סירב – חוזרים למצב האמיתי
  const update = useCallback(async (id, patch) => {
    try {
      const { lead } = await api('/lead/update', { id, ...patch });
      const { answers, log, ...row } = lead;
      setData((d) => ({ ...d, leads: d.leads.map((l) => (l.id === id ? row : l)) }));
      return lead;
    } catch (e) {
      toast(e.message, { bad: true });
      refresh().catch(() => {});
      return null;
    }
  }, [refresh, toast]);

  return { data, error, refresh, update };
}

function Desk({ route }) {
  const desk = useDesk();
  const { data, error } = desk;
  useEffect(() => {
    document.title = data?.settings.appName || 'לידים וטפסים';
  }, [data?.settings.appName]);

  if (!data) {
    return (
      <main className="mx-auto max-w-xl px-5 pt-24">
        {error ? <><h1 className="text-2xl">האפליקציה לא נטענה</h1><p className="mt-2 text-muted">{error}</p><button type="button" className="btn btn-main mt-5" onClick={() => window.location.reload()}>לנסות שוב</button></>
          : <div aria-label="טוען"><div className="h-9 w-40 rounded-full bg-card" /><div className="mt-8 h-72 rounded-lg bg-card" /></div>}
      </main>
    );
  }
  const manager = data.me.role !== 'agent';
  const nav = NAV.filter((n) => manager || !n.manager);
  const here = PARENT[route.screen] || route.screen;
  const waiting = buildQueue(data.leads, data.settings).queue.length;
  const props = { ...desk, ...data, manager, route };
  const screens = {
    today: <Today {...props} />, leads: <Leads {...props} />, lead: <Lead key={route.id} {...props} />, reports: <Reports {...props} />, more: <More {...props} />,
    ...(manager && { forms: <Forms {...props} />, form: <FormEditor key={route.id} {...props} /> }),
  };
  return (
    <div className="lg:grid lg:grid-cols-[232px_1fr]">
      <nav aria-label="ראשי" className="fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-md rounded-full bg-card p-1.5 shadow-(--lift) lg:sticky lg:inset-x-auto lg:top-3 lg:bottom-auto lg:m-3 lg:h-[calc(100dvh-24px)] lg:max-w-none lg:flex-col lg:gap-1 lg:rounded-lg lg:p-3 lg:shadow-none">
        <p className="hidden px-3 pt-4 pb-7 text-xl leading-tight font-bold lg:block">{data.settings.appName}</p>
        {nav.map((n) => {
          const on = here === n.id;
          return (
            <a key={n.id} href={`#/${n.path}`} aria-current={on ? 'page' : undefined}
              className={`relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[12px] transition-colors font-medium no-underline lg:min-h-12 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-base ${on ? 'bg-ink text-page' : 'text-ink hover:bg-soft'}`}>
              <Icon name={n.icon} />{n.name}
              {n.id === 'today' && waiting > 0 && <span className="num absolute top-1 start-[calc(50%-30px)] grid h-5 min-w-5 place-items-center rounded-full bg-ticket px-1 text-[12px] text-on-ticket lg:static lg:ms-auto lg:h-6 lg:min-w-6 lg:text-sm">{waiting}</span>}
            </a>
          );
        })}
        <p className="mt-auto hidden px-3 pb-2 text-sm text-muted lg:block">{data.me.name}</p>
      </nav>
      <main className="mx-auto w-full max-w-[1240px] min-w-0 overflow-x-clip px-4 pt-7 pb-[calc(116px+env(safe-area-inset-bottom))] sm:px-6 lg:px-9 lg:pt-8 lg:pb-12">
        {screens[route.screen] || screens.today}
      </main>
    </div>
  );
}
