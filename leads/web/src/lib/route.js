// הכתובת אחרי ה-#:  #/f/<טופס>?src=wa  (ציבורי) · #/invite/<קוד> · #/ · #/leads · #/lead/<id> · #/forms · #/form/<id> · #/reports · #/more
import { useEffect, useState } from 'react';

export function parseRoute(hash = window.location.hash) {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?');
  const [head, id = ''] = path.split('/');
  const q = new URLSearchParams(query);
  if (head === 'f') return { screen: 'public', id, src: q.get('src') || '' };
  if (head === 'invite') return { screen: 'invite', id };
  if (['leads', 'lead', 'forms', 'form', 'reports', 'more'].includes(head)) return { screen: head, id, q };
  return { screen: 'today', id: '', q };
}

export const go = (path) => {
  window.location.hash = `#/${path}`;
};

export function useRoute() {
  const [route, setRoute] = useState(() => parseRoute());
  useEffect(() => {
    const on = () => {
      setRoute(parseRoute());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
