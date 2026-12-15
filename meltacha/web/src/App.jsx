// מלתחה: הארון שלי. כניסה עם סיסמה, ואז כל הנתונים מהשרת (אותו ארון בטלפון ובמחשב).
// ניווט לפי # בכתובת: #/ · #/closet · #/item/:id · #/looks · #/look/:id · #/look/:id/edit · #/new · #/stylist · #/sets
import { useCallback, useEffect, useMemo, useState } from 'react';
import Shell from './components/Shell';
import Login from './screens/Login';
import Home from './screens/Home';
import Closet from './screens/Closet';
import Item from './screens/Item';
import Looks from './screens/Looks';
import Look from './screens/Look';
import NewLook from './screens/NewLook';
import Stylist from './screens/Stylist';
import Sets from './screens/Sets';
import { api, getToken, setToken, setAuthLost } from './lib/api';
import { itemStats, latestCompliments } from './lib/closet';
import { safeItem, safeOutfit, safeSet } from './lib/model';

const CACHE = 'meltacha_cache';
const EMPTY = { items: [], outfits: [], sets: [] };

// n = מונה מעברים: כל כניסה ל"לוק חדש" מתחילה נקי, גם כשהמעבר מהיר מדי לרינדור באמצע
let navs = 0;
function readHash() {
  navs++;
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [path, query = ''] = raw.split('?');
  return { path, query: new URLSearchParams(query), n: navs };
}

// נתונים ישנים / חסרים ממשיכים לעבוד
function clean(d) {
  return {
    items: (d?.items || []).map(safeItem).filter((i) => i.id),
    outfits: (d?.outfits || []).map(safeOutfit).filter((o) => o.id),
    sets: (d?.sets || []).map(safeSet).filter((s) => s.id),
  };
}

function readCache() {
  try {
    return clean(JSON.parse(localStorage.getItem(CACHE) || 'null'));
  } catch {
    return EMPTY;
  }
}

export default function App() {
  const [authed, setAuthed] = useState(() => !!getToken());
  const [data, setData] = useState(readCache);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [{ path, query, n }, setRoute] = useState(readHash);

  useEffect(() => {
    const on = () => {
      setRoute(readHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => { window.removeEventListener('hashchange', on); };
  }, []);

  const logout = useCallback(() => {
    setToken('');
    localStorage.removeItem(CACHE);
    setData(EMPTY);
    setAuthed(false);
  }, []);

  useEffect(() => {
    setAuthLost(logout);
  }, [logout]);

  const reload = useCallback(async () => {
    try {
      const d = clean(await api('get'));
      setData(d);
      localStorage.setItem(CACHE, JSON.stringify(d));
      setLoadError(null);
    } catch (e) {
      setLoadError(e);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (authed) reload();
  }, [authed, reload]);

  const stats = useMemo(() => itemStats(data.outfits), [data.outfits]);
  const compliments = useMemo(() => latestCompliments(data.outfits), [data.outfits]);

  if (!authed) return <Login onDone={() => setAuthed(true)} />;

  const ctx = { ...data, stats, reload, loaded: loaded || data.items.length > 0 || data.outfits.length > 0, loadError };
  const [, screen, id, sub] = path.split('/');
  let page;
  if (screen === 'closet') page = <Closet {...ctx} category={id || ''} />;
  else if (screen === 'item') page = <Item {...ctx} id={id} />;
  else if (screen === 'looks') page = <Looks {...ctx} />;
  else if (screen === 'look' && sub === 'edit') {
    // העורך נפתח רק אחרי שהלוק נטען (אחרת הוא היה מתחיל ריק ושומר לוק ריק)
    page = data.outfits.some((o) => o.id === id)
      ? <NewLook {...ctx} editId={id} key={`edit-${id}`} />
      : <p className="py-24 text-center text-muted">{ctx.loaded ? 'הלוק לא נמצא' : 'טוען…'}</p>;
  }
  else if (screen === 'look') page = <Look {...ctx} id={id} />;
  else if (screen === 'new') page = <NewLook {...ctx} key={`new-${n}`} />;
  else if (screen === 'stylist') page = <Stylist {...ctx} anchor={query.get('anchor') || ''} key={query.get('anchor') || 'stylist'} />;
  else if (screen === 'sets') page = <Sets {...ctx} />;
  else page = <Home {...ctx} />;

  return (
    <Shell route={path} compliments={compliments} onLogout={logout}>
      {page}
    </Shell>
  );
}
