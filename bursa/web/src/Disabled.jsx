import { useEffect, useState } from 'react';

// האפליקציה הושבתה לבקשת המשתמש: מבטלים את ההתראות בטלפון הזה ומסירים את ה-service worker.
// הקוד של האפליקציה נשאר במאגר (App.jsx) – כדי להחזיר: main.jsx שוב מציג את App, ו-DISABLED = "false" בשרת.
async function cleanup() {
  if (!('serviceWorker' in navigator)) return;
  const regs = await navigator.serviceWorker.getRegistrations();
  for (const reg of regs) {
    try {
      const sub = await reg.pushManager?.getSubscription();
      if (sub) await sub.unsubscribe();
    } catch {
      // ממשיכים גם אם לא הצליח
    }
    await reg.unregister().catch(() => {});
  }
}

export default function Disabled() {
  const [done, setDone] = useState(false);
  useEffect(() => {
    cleanup().finally(() => setDone(true));
  }, []);
  return (
    <main dir="rtl" className="flex min-h-screen items-center justify-center bg-page p-6 text-center">
      <div className="max-w-sm rounded-2xl bg-card p-8 shadow">
        <div className="text-5xl">📈</div>
        <h1 className="mt-4 text-2xl font-bold">בורסאי הושבתה</h1>
        <p className="mt-3 opacity-80">האפליקציה כבויה: אין יותר סריקה של השוק ואין התראות.</p>
        <p className="mt-2 text-sm opacity-60">{done ? 'ההתראות בטלפון הזה בוטלו. אפשר להסיר את הסמל ממסך הבית.' : 'מבטל התראות…'}</p>
      </div>
    </main>
  );
}
