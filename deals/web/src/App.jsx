// האתר: טוען את כל הדילים פעם אחת (/site) ומציג לפי הכתובת. מסך הניהול נטען בנפרד.
import { lazy, Suspense, useEffect, useState } from 'react';
import Shell from './components/Shell.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { Home, Category, Categories, Search, Deal, Coupons, About } from './screens/Public.jsx';
import { call } from './lib/api.js';
import { useRoute } from './lib/route.js';
import { DEFAULT_SETTINGS } from './lib/model.js';

const Admin = lazy(() => import('./screens/Admin.jsx'));
const EMPTY = { settings: DEFAULT_SETTINGS, categories: [], banners: [], coupons: [], deals: [] };

function Loading() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label="טוען">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl bg-card ring-1 ring-line">
          <div className="aspect-square animate-pulse bg-stone" />
          <div className="space-y-2 p-3"><div className="h-3 w-4/5 rounded bg-stone" /><div className="h-5 w-1/3 rounded bg-stone" /></div>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const route = useRoute();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const load = async () => {
    try {
      setData(await call('site'));
      setErr('');
    } catch (e) {
      setErr(e.message);
    }
  };
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (data) document.title = `${data.settings.siteName} – קישורים לאלי אקספרס`;
  }, [data]);

  const d = data || EMPTY;
  let screen;
  if (route.name === 'admin') screen = <Suspense fallback={<p className="p-8 text-center text-muted">טוען…</p>}><Admin onChange={load} /></Suspense>;
  else if (!data) screen = err ? <div className="p-8 text-center"><p className="text-bad">{err}</p><button className="btn btn-main mt-4" onClick={load}>לנסות שוב</button></div> : <Loading />;
  else if (route.name === 'deal') screen = <Deal data={d} id={route.id} />;
  else if (route.name === 'c') screen = <Category data={d} id={route.id} />;
  else if (route.name === 'categories') screen = <Categories data={d} />;
  else if (route.name === 'search') screen = <Search data={d} q={route.q} />;
  else if (route.name === 'coupons') screen = <Coupons data={d} />;
  else if (route.name === 'about') screen = <About data={d} />;
  else screen = <Home data={d} />;

  return (
    <ErrorBoundary>
      <Shell data={d} route={route}>{screen}</Shell>
    </ErrorBoundary>
  );
}
