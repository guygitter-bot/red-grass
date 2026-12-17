// ספריית תוכן: רשימה לפי נושאים (#/), לוח תכנון (#/plan), סרטון אחד (#/v/<id>), הגדרות (#/settings). בלי כניסה – מסך סיסמה.
import { useCallback, useEffect, useState } from 'react';
import { AuthError, cached, call, hasToken, safeLibrary } from './lib/api';
import Login from './components/Login';
import Library from './components/Library';
import Detail from './components/Detail';
import Settings from './components/Settings';
import Plan from './components/Plan';

const route = () => {
  const h = location.hash.replace(/^#\/?/, '');
  if (h.startsWith('v/')) return { view: 'detail', id: decodeURIComponent(h.slice(2)) };
  if (h === 'settings') return { view: 'settings' };
  if (h === 'plan') return { view: 'plan' };
  return { view: 'list' };
};

export default function App() {
  const [authed, setAuthed] = useState(hasToken());
  const [lib, setLib] = useState(cached);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [where, setWhere] = useState(route);

  useEffect(() => {
    const on = () => {
      setWhere(route());
      window.scrollTo(0, 0);
    };
    addEventListener('hashchange', on);
    return () => {
      removeEventListener('hashchange', on);
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setLib(safeLibrary(await call('get')));
      setError('');
    } catch (e) {
      if (e instanceof AuthError) setAuthed(false);
      else setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authed) load();
  }, [authed, load]);

  // חזרה לאפליקציה (למשל אחרי שClaude הוסיף סרטון) – רענון
  useEffect(() => {
    const on = () => {
      if (document.visibilityState === 'visible' && authed) load();
    };
    document.addEventListener('visibilitychange', on);
    return () => {
      document.removeEventListener('visibilitychange', on);
    };
  }, [authed, load]);

  if (!authed) return <Login onDone={() => setAuthed(true)} />;

  const saveStats = async (id, stats) => {
    const r = await call('stats', { id, stats });
    setLib((l) => ({ ...l, stats: { ...l.stats, [id]: safeLibrary({ stats: { [id]: r.stats } }).stats[id] } }));
  };
  const savePlan = async (id, plan) => {
    const r = await call('plan', { id, plan });
    setLib((l) => ({ ...l, plans: { ...l.plans, [id]: safeLibrary({ plans: { [id]: r.plan } }).plans[id] } }));
  };
  const remove = async (id) => {
    await call('delete', { id });
    setLib((l) => ({ ...l, items: l.items.filter((i) => i.id !== id), stats: { ...l.stats, [id]: undefined }, plans: { ...l.plans, [id]: undefined } }));
    location.hash = '';
  };

  if (where.view === 'settings') return <Settings onLogout={() => setAuthed(false)} />;
  if (where.view === 'detail') {
    const item = lib.items.find((i) => i.id === where.id);
    return <Detail item={item} stats={lib.stats[where.id]} loading={loading} onSave={saveStats} onDelete={remove} />;
  }
  if (where.view === 'plan') return <Plan lib={lib} error={error} onRetry={load} onSavePlan={savePlan} />;
  return <Library lib={lib} loading={loading} error={error} onRetry={load} />;
}
