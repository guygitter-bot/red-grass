// הגדרות: מצב לילה, מפתח יוטיוב (מספרים אוטומטיים), "המפתח ל-Claude" (כדי ש-Claude יוכל להוסיף סרטונים לבד), יציאה
import { useEffect, useState } from 'react';
import { call, forget } from '../lib/api';
import { getTheme, setTheme } from '../lib/theme';
import { heDate } from '../lib/format';
import { PAGES } from '../lib/model';

// יוטיוב: המפתח של גוגל נשמר בשרת ולא חוזר לכאן. "לבדוק עכשיו" מראה מה נמצא
function YoutubeKey({ items, onChanged }) {
  const [info, setInfo] = useState(null);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    call('youtube-info')
      .then(setInfo)
      .catch((e) => setError(e.message));
  }, []);

  const [handles, setHandles] = useState({});
  const run = async (path, body) => {
    setBusy(true);
    setError('');
    try {
      const r = await call(path, body);
      setInfo((x) => ({ ...x, ...r }));
      setKey('');
      if (path === 'youtube-link' || path === 'youtube-sync') onChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const last = info?.last;
  const channels = info?.channels || {};
  const saveChannel = async (page) => {
    await run('youtube-channel', { page, handle: handles[page] ?? channels[page] ?? '' });
    setHandles((h) => ({ ...h, [page]: undefined }));
  };
  // אפשרויות לחיבור ידני: כל סרטון בעמוד, ולסדרה – כל חלק
  const targets = (page) =>
    items
      .filter((it) => it.page === page)
      .flatMap((it) => (it.videos.length >= 2 && /סדרה|series|part/i.test(`${it.kind} ${it.title}`) ? it.videos.map((v) => ({ value: `${it.id}|${v.label}`, label: `${it.title} – ${v.label}` })) : [{ value: `${it.id}|`, label: it.title }]));
  const when = last?.at ? new Date(last.at).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

  return (
    <section className="bg-card border border-line rounded-2xl p-4 mb-4">
      <h2 className="font-bold">מספרים מיוטיוב (אוטומטי)</h2>
      <p className="text-sm text-muted mt-1 leading-relaxed">
        מדביקים כאן פעם אחת את המפתח של גוגל ליוטיוב ואת שם הערוץ. סרטון חדש בערוץ מתחבר לבד לסרטון בספרייה לפי הכותרת (אפשר גם להדביק קישור בדף הסרטון), והצפיות, הלייקים והתגובות מתמלאים לבד כל 3 שעות. את מספר השיתופים יוטיוב לא מוסר.
      </p>
      <p className="text-sm mt-2">{info ? (info.has ? 'יש מפתח שמור ✓' : 'עוד אין מפתח.') : ''}</p>
      <div className="flex gap-2 mt-2 flex-wrap">
        <input type="password" dir="ltr" autoComplete="off" placeholder="AIza…" aria-label="מפתח יוטיוב" value={key} onChange={(e) => setKey(e.target.value.trim())} className="flex-1 min-w-0 min-h-11 rounded-xl border border-line bg-page px-2.5 text-base" />
        <button disabled={busy || !key} onClick={() => run('youtube-key', { key })} className="min-h-11 px-4 rounded-xl bg-red text-white font-semibold disabled:opacity-50">
          {info?.has ? 'להחליף' : 'לשמור'}
        </button>
      </div>
      {info?.has && (
        <div className="flex gap-2 mt-2 flex-wrap">
          <button disabled={busy} onClick={() => run('youtube-sync')} className="min-h-11 px-4 rounded-xl bg-line font-semibold disabled:opacity-50">
            {busy ? 'בודק…' : 'לבדוק עכשיו'}
          </button>
          <button disabled={busy} onClick={() => run('youtube-key', { key: '' })} className="min-h-11 px-4 rounded-xl border border-line disabled:opacity-50">
            למחוק את המפתח
          </button>
        </div>
      )}
      {info?.has && (
        <div className="mt-3 border-t border-line pt-3">
          <h3 className="font-semibold text-sm">ערוץ לכל עמוד – סרטון חדש מתחבר לבד לפי הכותרת</h3>
          {PAGES.map(([page, name]) => (
            <div key={page} className="flex gap-2 mt-2 items-center flex-wrap">
              <span className="text-sm w-full">{name}</span>
              <input dir="ltr" placeholder="@channel" aria-label={`ערוץ יוטיוב ${name}`} value={handles[page] ?? channels[page] ?? ''} onChange={(e) => setHandles((h) => ({ ...h, [page]: e.target.value.trim() }))} className="flex-1 min-w-0 min-h-11 rounded-xl border border-line bg-page px-2.5 text-base" />
              <button disabled={busy || handles[page] === undefined} onClick={() => saveChannel(page)} className="min-h-11 px-4 rounded-xl bg-line font-semibold disabled:opacity-50">
                לשמור
              </button>
            </div>
          ))}
        </div>
      )}
      {!!info?.unmatched?.length && (
        <div className="mt-3 border-t border-line pt-3">
          <h3 className="font-semibold text-sm">סרטונים חדשים ביוטיוב שלא זוהו – לאיזה סרטון בספרייה הם שייכים?</h3>
          {info.unmatched.map((u) => (
            <label key={u.vid} className="block mt-2">
              <span dir="auto" className="block text-sm">{u.title}</span>
              <select defaultValue="" disabled={busy} aria-label={`לחבר: ${u.title}`} onChange={(e) => {
                const [id, part] = e.target.value.split('|');
                if (id) run('youtube-link', { vid: u.vid, id, part });
              }} className="w-full min-h-11 rounded-xl border border-line bg-page px-2.5 text-base mt-1">
                <option value="">לבחור…</option>
                {targets(u.page).map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
      {last && (
        <p className={`text-sm mt-2 ${last.error ? 'text-red2' : ''}`}>
          {when && <span className="text-muted">בדיקה אחרונה {when}: </span>}
          {last.error || last.note}
        </p>
      )}
      {error && <p className="text-red2 text-sm mt-2">{error}</p>}
    </section>
  );
}

// טיק-טוק: Client secret (רק בשרת) + "לחבר" לכל עמוד. המספרים מתמלאים לבד כל 3 שעות
function TiktokConnect({ items, onChanged }) {
  const [info, setInfo] = useState(null);
  const [secret, setSecret] = useState('');
  const [clientKey, setClientKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    call('tiktok-info')
      .then(setInfo)
      .catch((e) => setError(e.message));
  }, []);

  const run = async (path, body) => {
    setBusy(true);
    setError('');
    try {
      const r = await call(path, body);
      if (r.url) {
        location.href = r.url;
        return;
      }
      setInfo((x) => ({ ...x, ...r }));
      setSecret('');
      if (path === 'tiktok-disconnect') setInfo(await call('tiktok-info'));
      if (path === 'tiktok-link' || path === 'tiktok-sync') onChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const last = info?.last;
  const accounts = info?.accounts || {};
  const when = last?.at ? new Date(last.at).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  const targets = (page) =>
    items
      .filter((it) => it.page === page)
      .flatMap((it) => (it.videos.length >= 2 && /סדרה|series|part/i.test(`${it.kind} ${it.title}`) ? it.videos.map((v) => ({ value: `${it.id}|${v.label}`, label: `${it.title} – ${v.label}` })) : [{ value: `${it.id}|`, label: it.title }]));

  return (
    <section className="bg-card border border-line rounded-2xl p-4 mb-4">
      <h2 className="font-bold">מספרים מטיק-טוק (אוטומטי)</h2>
      <p className="text-sm text-muted mt-1 leading-relaxed">
        מדביקים פעם אחת את ה-Client key ואת ה-Client secret מאתר המפתחים של טיק-טוק (של ה-Sandbox), ואז "לחבר" לכל עמוד ומאשרים בטיק-טוק. כל 3 שעות הצפיות, הלייקים, התגובות והשיתופים מתמלאים לבד, וכל סרטון מזוהה לפי הכיתוב.
      </p>
      <p className="text-sm mt-2">{info ? (info.app ? 'ה-Client secret שמור ✓' : 'עוד אין Client secret.') : ''}</p>
      <input dir="ltr" autoComplete="off" placeholder={info?.key || 'Client key'} aria-label="Client key של טיק-טוק" value={clientKey} onChange={(e) => setClientKey(e.target.value.trim())} className="w-full min-h-11 rounded-xl border border-line bg-page px-2.5 text-base mt-2" />
      <div className="flex gap-2 mt-2 flex-wrap">
        <input type="password" dir="ltr" autoComplete="off" placeholder="Client secret" aria-label="Client secret של טיק-טוק" value={secret} onChange={(e) => setSecret(e.target.value.trim())} className="flex-1 min-w-0 min-h-11 rounded-xl border border-line bg-page px-2.5 text-base" />
        <button disabled={busy || !secret} onClick={() => run('tiktok-app', { secret, key: clientKey || info?.key || '' })} className="min-h-11 px-4 rounded-xl bg-red text-white font-semibold disabled:opacity-50">
          {info?.app ? 'להחליף' : 'לשמור'}
        </button>
      </div>
      {info?.app && (
        <div className="mt-3 border-t border-line pt-3">
          {PAGES.map(([page, name]) => (
            <div key={page} className="flex gap-2 mt-2 items-center flex-wrap">
              <span className="text-sm flex-1 min-w-0">
                {name}: {accounts[page] ? <b>מחובר ✓ {accounts[page].name}</b> : <span className="text-muted">לא מחובר</span>}
                {accounts[page] && !accounts[page].upload && <span className="block text-xs text-muted">כדי לשלוח סרטונים כטיוטה – "לחבר מחדש" ולאשר בטיק-טוק</span>}
              </span>
              {accounts[page] && !accounts[page].upload && (
                <button disabled={busy} onClick={() => run('tiktok-connect', { page })} className="min-h-11 px-4 rounded-xl bg-red text-white font-semibold disabled:opacity-50">
                  לחבר מחדש
                </button>
              )}
              {accounts[page] ? (
                <button disabled={busy} onClick={() => run('tiktok-disconnect', { page })} className="min-h-11 px-4 rounded-xl border border-line disabled:opacity-50">
                  לנתק
                </button>
              ) : (
                <button disabled={busy} onClick={() => run('tiktok-connect', { page })} className="min-h-11 px-4 rounded-xl bg-red text-white font-semibold disabled:opacity-50">
                  לחבר טיק-טוק
                </button>
              )}
            </div>
          ))}
          {Object.keys(accounts).length > 0 && (
            <button disabled={busy} onClick={() => run('tiktok-sync')} className="mt-3 min-h-11 px-4 rounded-xl bg-line font-semibold disabled:opacity-50">
              {busy ? 'בודק…' : 'לבדוק עכשיו'}
            </button>
          )}
        </div>
      )}
      {!!info?.unmatched?.length && (
        <div className="mt-3 border-t border-line pt-3">
          <h3 className="font-semibold text-sm">סרטונים בטיק-טוק שלא זוהו – לאיזה סרטון בספרייה הם שייכים?</h3>
          {info.unmatched.map((u) => (
            <label key={u.vid} className="block mt-2">
              <span dir="auto" className="block text-sm">{u.title || '(בלי כיתוב)'}</span>
              <select defaultValue="" disabled={busy} aria-label={`לחבר: ${u.title}`} onChange={(e) => {
                const [id, part] = e.target.value.split('|');
                if (id) run('tiktok-link', { vid: u.vid, id, part });
              }} className="w-full min-h-11 rounded-xl border border-line bg-page px-2.5 text-base mt-1">
                <option value="">לבחור…</option>
                {targets(u.page).map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
      {last && (
        <p className={`text-sm mt-2 ${last.error ? 'text-red2' : ''}`}>
          {when && <span className="text-muted">בדיקה אחרונה {when}: </span>}
          {last.error || last.note}
        </p>
      )}
      {error && <p className="text-red2 text-sm mt-2">{error}</p>}
    </section>
  );
}

export default function Settings({ items = [], onLogout, onChanged }) {
  const [theme, setT] = useState(getTheme());
  const [info, setInfo] = useState(null);
  const [key, setKey] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    call('claude-key-info')
      .then(setInfo)
      .catch((e) => setError(e.message));
  }, []);

  const make = async () => {
    setError('');
    try {
      const r = await call('claude-key');
      setKey(r.key);
      setInfo({ has: true, at: Date.now() });
    } catch (e) {
      setError(e.message);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(key);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const logout = async () => {
    try {
      await call('logout');
    } catch {
      forget();
    }
    onLogout();
  };
  const at = info?.at ? heDate(new Date(info.at).toISOString().slice(0, 10)) : '';

  return (
    <main className="max-w-xl mx-auto p-4" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
      <a href="#/" className="inline-flex items-center min-h-11 text-red2 font-semibold">
        → חזרה
      </a>
      <h1 className="text-3xl font-extrabold mt-1 mb-5">הגדרות</h1>

      <section className="bg-card border border-line rounded-2xl p-4 mb-4">
        <h2 className="font-bold mb-2">מראה</h2>
        <div className="flex gap-2">
          {[
            ['auto', 'לפי הטלפון'],
            ['light', 'בהיר'],
            ['dark', 'כהה'],
          ].map(([v, l]) => (
            <button key={v} aria-pressed={theme === v} onClick={() => (setTheme(v), setT(v))} className={`min-h-11 px-4 rounded-full border ${theme === v ? 'bg-ink text-page border-ink' : 'border-line'}`}>
              {l}
            </button>
          ))}
        </div>
      </section>

      <TiktokConnect items={items} onChanged={onChanged} />
      <YoutubeKey items={items} onChanged={onChanged} />

      <section className="bg-card border border-line rounded-2xl p-4 mb-4">
        <h2 className="font-bold">המפתח ל-Claude</h2>
        <p className="text-sm text-muted mt-1 leading-relaxed">
          בעזרת המפתח Claude מוסיף לכאן לבד כל סרטון שהוא מכין, וקורא את המספרים כדי ללמוד מה עובד. כש-Claude מבקש אותו – יוצרים מפתח, מעתיקים, ומדביקים בחלון המאובטח ש-Claude פותח (לא בצ'אט).
        </p>
        <p className="text-sm mt-2">{info ? (info.has ? `יש מפתח פעיל (נוצר ב-${at}).` : 'עוד אין מפתח.') : ''}</p>
        {key ? (
          <div className="mt-3">
            <code dir="ltr" className="block break-all bg-page border border-line rounded-xl p-2.5 text-sm">
              {key}
            </code>
            <button onClick={copy} className="mt-2 min-h-11 px-4 rounded-xl bg-red text-white font-semibold">
              {copied ? 'הועתק ✓' : 'העתקה'}
            </button>
            <p className="text-xs text-muted mt-2">המפתח מוצג רק עכשיו. מפתח חדש מבטל את הקודם.</p>
          </div>
        ) : (
          <button onClick={make} className="mt-3 min-h-11 px-4 rounded-xl bg-line font-semibold">
            {info?.has ? 'ליצור מפתח חדש' : 'ליצור מפתח'}
          </button>
        )}
        {error && <p className="text-red2 text-sm mt-2">{error}</p>}
      </section>

      <button onClick={logout} className="min-h-11 px-4 rounded-xl border border-line">
        יציאה מהמכשיר הזה
      </button>
    </main>
  );
}
