// ספריית תוכן: בית עם שני עמודים (#/), רשימה לפי נושאים (#/p/<עמוד>), לוח תכנון (#/p/<עמוד>/plan), בנק תמונות (#/p/<עמוד>/photos), סרטון אחד (#/v/<id>), הגדרות (#/settings). בלי כניסה – מסך סיסמה.
import { useCallback, useEffect, useState } from 'react';
import { AuthError, cached, call, hasToken, safeLibrary } from './lib/api';
import Login from './components/Login';
import Library from './components/Library';
import Detail from './components/Detail';
import Settings from './components/Settings';
import Plan from './components/Plan';
import Photos from './components/Photos';
import Home from './components/Home';
import { PAGES } from './lib/model';

const route = () => {
  const h = location.hash.replace(/^#\/?/, '');
  if (h.startsWith('v/')) return { view: 'detail', id: decodeURIComponent(h.slice(2)) };
  if (h === 'settings') return { view: 'settings' };
  // קישור ישן #/plan = הלוח של יונייטד
  if (h === 'plan') return { view: 'plan', page: 'united' };
  const m = h.match(/^p\/([a-z]+)(\/plan|\/photos)?\/?$/);
  if (m && PAGES.some(([p]) => p === m[1])) return { view: m[2] === '/plan' ? 'plan' : m[2] === '/photos' ? 'photos' : 'list', page: m[1] };
  return { view: 'home' };
};

export default function App() {
  const [authed, setAuthed] = useState(hasToken());
  const [lib, setLib] = useState(cached);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [drafts, setDrafts] = useState([]);
  const [checking, setChecking] = useState(false);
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
      return;
    } finally {
      setLoading(false);
    }
    // ואז בודקים מול טיק-טוק ויוטיוב מה כבר עלה (לוקח כמה שניות; אם נכשל – נשאר מה שיש)
    setChecking(true);
    try {
      const r = await call('refresh');
      setLib(safeLibrary(r));
      setDrafts(Array.isArray(r.drafts) ? r.drafts : []);
    } catch (e) {
      if (e instanceof AuthError) setAuthed(false);
    } finally {
      setChecking(false);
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

  // צבע העמוד (חיפה = ירוק): מחלקה על html, כך שגם הרקעים והכפתורים מתחלפים
  const pageNow = where.view === 'detail' ? lib.items.find((i) => i.id === where.id)?.page : where.page;
  useEffect(() => {
    document.documentElement.classList.toggle('page-haifa', pageNow === 'haifa');
  }, [pageNow]);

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
    const page = lib.items.find((i) => i.id === id)?.page;
    await call('delete', { id });
    setLib((l) => ({ ...l, items: l.items.filter((i) => i.id !== id), stats: { ...l.stats, [id]: undefined }, plans: { ...l.plans, [id]: undefined } }));
    location.hash = page ? `#/p/${page}` : '';
  };

  if (where.view === 'settings') return <Settings items={lib.items} onLogout={() => setAuthed(false)} onChanged={load} />;
  if (where.view === 'detail') {
    const item = lib.items.find((i) => i.id === where.id);
    return <Detail item={item} stats={lib.stats[where.id]} loading={loading} onSave={saveStats} onDelete={remove} />;
  }
  if (where.view === 'home') return <Home lib={lib} drafts={drafts} loading={loading} checking={checking} error={error} onRetry={load} onSavePlan={savePlan} />;
  // לכל עמוד ספרייה מסוננת: הספירות, הממוצעים ו"מה עובד" רק של העמוד
  const pageLib = { ...lib, items: lib.items.filter((i) => i.page === where.page) };
  if (where.view === 'photos') return <Photos lib={pageLib} page={where.page} onLogout={() => setAuthed(false)} />;
  if (where.view === 'plan') return <Plan lib={pageLib} page={where.page} error={error} onRetry={load} onSavePlan={savePlan} />;
  return <Library lib={pageLib} page={where.page} loading={loading} error={error} onRetry={load} />;
}
