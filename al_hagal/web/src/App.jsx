import { useEffect, useState } from 'react';
import { parseRoute } from './lib/route';
import Landing from './screens/Landing';
import { Login, Signup } from './screens/Auth';
import Dashboard from './screens/Dashboard';
import SongEditor from './screens/SongEditor';
import Join from './screens/Join';
import MediaRoom, { MediaStop } from './screens/MediaRoom';
import Admin from './screens/Admin';

export default function App() {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parseRoute(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => {
      window.removeEventListener('hashchange', on);
    };
  }, []);

  switch (route.name) {
    case 'login': return <Login />;
    case 'signup': return <Signup />;
    case 'me': return <Dashboard />;
    case 'song': return <SongEditor key={route.id || 'new'} id={route.id} />;
    case 'join': return <Join />;
    case 'room': return <MediaRoom k={route.key} />;
    case 'stop': return <MediaStop k={route.key} />;
    case 'admin': return <Admin />;
    default: return <Landing />;
  }
}
