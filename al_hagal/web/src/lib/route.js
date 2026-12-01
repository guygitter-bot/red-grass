// נתב לפי הכתובת אחרי # (בלי ספריות). מחזיר { name, id?, key? }
export function parseRoute(hash = '') {
  const path = String(hash).replace(/^#/, '').split('?')[0].replace(/\/+$/, '') || '/';
  const p = path.split('/').filter(Boolean);
  if (!p.length) return { name: 'landing' };
  const [a, b, c] = p;
  if (a === 'login') return { name: 'login' };
  if (a === 'signup') return { name: 'signup' };
  if (a === 'me') return { name: 'me' };
  if (a === 'join') return { name: 'join' };
  if (a === 'admin') return { name: 'admin' };
  if (a === 'song' && b) return { name: 'song', id: b === 'new' ? '' : b };
  if (a === 'm' && b) return c === 'stop' ? { name: 'stop', key: b } : { name: 'room', key: b };
  return { name: 'landing' };
}

export const go = (path) => {
  window.location.hash = path;
};
