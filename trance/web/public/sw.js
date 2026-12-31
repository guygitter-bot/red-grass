// עובד בלי אינטרנט: הדף מהרשת כשיש (כדי לקבל עדכונים), אחרת מהשמור; קבצים עם שם ייחודי תמיד מהשמור
const CACHE = 'sunstomp-1';
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch('./', { cache: 'no-store' });
    const html = await page.clone().text();
    await cache.put('./', page);
    const files = [...html.matchAll(/(?:src|href)="(\.?\/?assets\/[^"]+)"/g)].map((m) => m[1]);
    await cache.addAll([...files, 'manifest.webmanifest', 'icon.svg', 'icon-192.png']);
    // הגופנים, ומקודד ה-MP3 שנטען רק כשצריך
    const more = await Promise.all(files.map(async (f) => {
      const text = await (await cache.match(f, { ignoreVary: true })).text();
      return [...text.matchAll(/[\w./-]*?([\w-]+\.(?:woff2|js))\b/g)].map((m) => m[1]);
    }));
    await Promise.all([...new Set(more.flat())].filter((f) => /-[\w-]{8}\.(woff2|js)$/.test(f)).map((f) => cache.add(`assets/${f}`).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(e.request);
        if (res.ok) cache.put('./', res.clone());
        return res;
      } catch {
        return (await cache.match('./', { ignoreVary: true })) || Response.error();
      }
    })());
    return;
  }
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request, { ignoreVary: true });
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok && res.status === 200 && url.pathname.includes('/assets/')) cache.put(e.request, res.clone());
    return res;
  })());
});
