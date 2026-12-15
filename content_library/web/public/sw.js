// ספריית תוכן – service worker: התקנה במסך הבית ופתיחה גם בלי אינטרנט.
// רק קובצי האפליקציה עצמה (קודם מהרשת, ובלי רשת – מהעותק השמור). סרטונים ונתונים לא נשמרים כאן.
const CACHE = 'st-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.endsWith('.mp4')) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('./'))),
  );
});
