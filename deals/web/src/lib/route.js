// ניתוב לפי # (האתר סטטי): #/deal/<id>, #/c/<id>, #/coupons, #/search?q=, #/about, #/admin
import { useEffect, useState } from 'react';

export function parse(hash) {
  const [path, query = ''] = String(hash || '').replace(/^#\/?/, '').split('?');
  const parts = path.split('/').filter(Boolean).map((p) => decodeURIComponent(p));
  return { name: parts[0] || 'home', id: parts[1] || '', q: new URLSearchParams(query).get('q') || '' };
}

export function useRoute() {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parse(location.hash));
      window.scrollTo(0, 0);
    };
    addEventListener('hashchange', on);
    return () => {
      removeEventListener('hashchange', on);
    };
  }, []);
  return route;
}

export const go = (hash) => {
  location.hash = hash;
};
