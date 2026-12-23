// בורסאי הושבתה: ה-service worker הזה מבטל את המינוי להתראות ומסיר את עצמו.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  try {
    const sub = await self.registration.pushManager.getSubscription();
    if (sub) await sub.unsubscribe();
  } catch {
    // ממשיכים
  }
  await self.registration.unregister();
})()));
