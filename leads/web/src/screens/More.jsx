import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { Head, SelectField, Sheet, TextField, copyText, useBusy, useToast } from '../components/ui';
import { api, isDemo, setToken } from '../lib/api';
import { ROLES } from '../lib/model';
import { currentEndpoint, enableNotifications, isSubscribed, notifyState, testNotification } from '../lib/push';
import { getTheme, setTheme } from '../lib/theme';

const roleName = (r) => (r === 'owner' ? 'מנהל ראשי' : ROLES.find((x) => x.id === r)?.name);
const inviteLink = (code) => `${window.location.href.split('#')[0]}#/invite/${code}`;

function Section({ title, note, children }) {
  return <section className="grid gap-4 border-t-2 border-ink pt-5 pb-9 lg:grid-cols-[230px_1fr] lg:gap-10"><div><h2 className="text-xl">{title}</h2>{note && <p className="mt-1 text-muted">{note}</p>}</div><div className="min-w-0 max-w-2xl">{children}</div></section>;
}

function Notifications() {
  const toast = useToast();
  const [on, setOn] = useState(null);
  const [busy, run] = useBusy();
  const state = notifyState();
  useEffect(() => {
    isSubscribed().then(setOn);
  }, []);
  if (isDemo()) return <p>במערכת לדוגמה אין התראות. במערכת האמיתית מפעילים כאן, וכל ליד חדש קופץ בטלפון.</p>;
  if (state === 'ios-install') return <p>באייפון צריך קודם להוסיף את האפליקציה למסך הבית: כפתור השיתוף, ואז "הוספה למסך הבית". אחר כך פותחים אותה משם ומפעילים כאן.</p>;
  if (state === 'unsupported') return <p>הדפדפן הזה לא תומך בהתראות.</p>;
  if (state === 'denied') return <p>ההתראות חסומות. אפשר לאשר אותן בהגדרות הדפדפן, תחת ההרשאות של האתר.</p>;
  return on
    ? <div className="flex flex-wrap items-center gap-4"><p className="font-medium text-done">ההתראות פועלות במכשיר הזה</p><button type="button" className="btn btn-sm" disabled={busy} onClick={() => run(async () => { const { sent } = await testNotification(); toast(sent ? 'נשלחה התראה לדוגמה' : 'ההתראה לא נשלחה. כדאי להפעיל מחדש', { bad: !sent }); })}>לשלוח לי דוגמה</button></div>
    : <button type="button" className="btn btn-main" disabled={busy} onClick={() => run(async () => { await enableNotifications(); setOn(true); toast('ההתראות פועלות'); })}><Icon name="bell" />להפעיל התראות במכשיר הזה</button>;
}

function Team({ members, me, refresh }) {
  const toast = useToast();
  const [edit, setEdit] = useState(null);
  const [link, setLink] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [busy, run] = useBusy();
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const r = await api('/member/save', edit);
      await refresh();
      setLink(r.code ? { name: edit.name, url: inviteLink(r.code) } : null);
      setEdit(null);
    });
  };
  const again = (m) => run(async () => setLink({ name: m.name, url: inviteLink((await api('/member/invite', { id: m.id })).code) }));
  return (
    <>
      <ul className="rounded-md bg-card px-4">
        {members.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-3 last:border-0">
            <div className="min-w-0 grow"><p className="font-medium">{m.name}{m.id === me.id ? ' (אני)' : ''}</p><p className="text-sm text-muted">{roleName(m.role)}{m.pending ? ', עוד לא נכנס' : ''}</p></div>
            {m.role !== 'owner' && me.role === 'owner' && <div className="flex"><button type="button" className="btn-icon" onClick={() => again(m)} aria-label={`קישור כניסה חדש ל${m.name}`}><Icon name="link" /></button><button type="button" className="btn-icon" onClick={() => setEdit(m)} aria-label={`עריכת ${m.name}`}><Icon name="edit" /></button><button type="button" className="btn-icon text-late" onClick={() => setRemoving(m)} aria-label={`הסרת ${m.name}`}><Icon name="trash" /></button></div>}
          </li>
        ))}
      </ul>
      {me.role === 'owner' && <button type="button" className="btn mt-3" onClick={() => setEdit({ name: '', email: '', role: 'agent' })}><Icon name="plus" />לצרף איש צוות</button>}
      {edit && (
        <Sheet title={edit.id ? 'עריכת איש צוות' : 'לצרף איש צוות'} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="grid gap-4">
            <TextField label="שם" value={edit.name} onChange={(name) => setEdit({ ...edit, name })} autoFocus />
            <TextField label="מייל" type="email" dir="ltr" value={edit.email} onChange={(email) => setEdit({ ...edit, email })} hint="משמש ככניסה למערכת" />
            <SelectField label="תפקיד" value={edit.role} onChange={(role) => setEdit({ ...edit, role })} options={ROLES.map((r) => [r.id, r.name])} hint={ROLES.find((r) => r.id === edit.role)?.note} />
            <button type="submit" className="btn btn-main" disabled={busy}>{edit.id ? 'לשמור' : 'להמשיך לקישור ההזמנה'}</button>
          </form>
        </Sheet>
      )}
      {link && (
        <Sheet title={`קישור הכניסה של ${link.name}`} onClose={() => setLink(null)}>
          <p>שולחים את הקישור רק ל{link.name}. הוא עובד פעם אחת, במשך שבוע, ושם בוחרים סיסמה.</p>
          <div className="mt-5 flex flex-wrap gap-2"><a className="btn btn-main" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`היי ${link.name}, זה הקישור האישי שלך לכניסה למערכת הלידים:\n${link.url}`)}`}><Icon name="chat" />לשלוח בוואטסאפ</a><button type="button" className="btn" onClick={async () => { await copyText(link.url); toast('הקישור הועתק'); }}><Icon name="copy" />להעתיק</button></div>
        </Sheet>
      )}
      {removing && (
        <Sheet title={`להסיר את ${removing.name}?`} onClose={() => setRemoving(null)}>
          <p>הכניסה תיחסם מיד. הלידים של {removing.name} יישארו במערכת, בלי שיוך.</p>
          <div className="mt-5 flex gap-2"><button type="button" className="btn btn-danger" disabled={busy} onClick={() => run(async () => { const { freed } = await api('/member/remove', { id: removing.id }); setRemoving(null); await refresh(); toast(freed ? `הוסר. ${freed} לידים מחכים לשיוך` : 'הוסר מהצוות'); })}>להסיר מהצוות</button><button type="button" className="btn" onClick={() => setRemoving(null)}>להשאיר</button></div>
        </Sheet>
      )}
    </>
  );
}

function Lines({ rows, setRows, render, add, addLabel, fixed = 0 }) {
  return (
    <div className="grid gap-3">
      {rows.map((r, i) => (
        <div key={r.id} className="flex items-start gap-1">
          <div className="grid min-w-0 grow gap-2 sm:grid-cols-[1fr_auto]">{render(r, (p) => setRows(rows.map((x, j) => (j === i ? { ...x, ...p } : x))))}</div>
          <button type="button" className="btn-icon" disabled={i < fixed} onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`למחוק את "${r.name}"`}><Icon name="trash" size={20} /></button>
        </div>
      ))}
      <button type="button" className="btn btn-sm justify-self-start" onClick={() => setRows([...rows, add()])}><Icon name="plus" size={18} />{addLabel}</button>
    </div>
  );
}

const rid = (p) => p + crypto.randomUUID().slice(0, 8);

export default function More({ settings, members, me, manager, refresh }) {
  const toast = useToast();
  const [s, setS] = useState(settings);
  const [theme, setT] = useState(getTheme());
  const [pass, setPass] = useState({ current: '', password: '' });
  const [busy, run] = useBusy();
  const save = (patch) => run(async () => { setS({ ...s, ...(await api('/settings', patch)) }); await refresh(); toast('נשמר'); });
  const changed = (k) => JSON.stringify(s[k]) !== JSON.stringify(settings[k]);
  return (
    <>
      <Head title="הגדרות" />
      <Section title="התראות" note="ליד חדש ותזכורות, ישר לטלפון"><Notifications /></Section>
      {manager && (
        <>
          <Section title="העסק">
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save({ business: s.business, appName: s.appName }); }}>
              <TextField label="שם העסק" hint="מופיע ללקוחות בראש כל טופס" value={s.business} onChange={(business) => setS({ ...s, business })} />
              <TextField label="שם המערכת" hint="רק אתם רואים אותו" value={s.appName} onChange={(appName) => setS({ ...s, appName })} />
              <button type="submit" className="btn btn-main justify-self-start" disabled={busy || (!changed('business') && !changed('appName'))}>לשמור</button>
            </form>
          </Section>
          <Section title="הצוות" note="סוכן רואה רק לידים ששויכו אליו"><Team members={members} me={me} refresh={refresh} /></Section>
          <Section title="שלבי הטיפול" note="המסלול שכל ליד עובר, מהראשון עד הסגירה">
            <Lines rows={s.stages} fixed={1} setRows={(stages) => setS({ ...s, stages })} addLabel="שלב נוסף" add={() => ({ id: rid('s'), name: '', kind: 'open' })} render={(r, up) => (
              <><input className="input" aria-label="שם השלב" value={r.name} onChange={(e) => up({ name: e.target.value })} /><select className="input" aria-label={`סוג השלב ${r.name}`} disabled={r.id === 'new'} value={r.kind} onChange={(e) => up({ kind: e.target.value })}><option value="open">בטיפול</option><option value="won">סגירה בהצלחה</option><option value="lost">סגירה בלי עסקה</option></select></>
            )} />
            <button type="button" className="btn btn-main mt-4" disabled={busy || !changed('stages')} onClick={() => save({ stages: s.stages })}>לשמור שלבים</button>
          </Section>
          <Section title="הודעות וואטסאפ מוכנות" note="{שם} מתחלף בשם הפרטי של הלקוח, ו־{אני} בשם שלך">
            <Lines rows={s.templates} setRows={(templates) => setS({ ...s, templates })} addLabel="נוסח נוסף" add={() => ({ id: rid('t'), name: '', text: '' })} render={(r, up) => (
              <div className="grid gap-2 sm:col-span-2"><input className="input" aria-label="שם הנוסח" placeholder="שם הנוסח" value={r.name} onChange={(e) => up({ name: e.target.value })} /><textarea className="input min-h-20!" aria-label={`הטקסט של ${r.name}`} value={r.text} onChange={(e) => up({ text: e.target.value })} /></div>
            )} />
            <button type="button" className="btn btn-main mt-4" disabled={busy || !changed('templates')} onClick={() => save({ templates: s.templates })}>לשמור נוסחים</button>
          </Section>
        </>
      )}
      <Section title="תצוגה"><div className="flex flex-wrap gap-2" role="group" aria-label="מצב תצוגה">{[['auto', 'לפי המכשיר'], ['light', 'יום'], ['dark', 'לילה']].map(([id, name]) => <button key={id} type="button" aria-pressed={theme === id} className={`btn btn-sm ${theme === id ? 'btn-main' : ''}`} onClick={() => { setTheme(id); setT(id); }}>{name}</button>)}</div></Section>
      {!isDemo() && <Section title="החשבון שלי" note={me.email}>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); run(async () => { setToken((await api('/password', pass)).token); setPass({ current: '', password: '' }); toast('הסיסמה הוחלפה. במכשירים אחרים צריך להיכנס מחדש'); }); }}>
          <TextField label="הסיסמה הנוכחית" type="password" dir="ltr" autoComplete="current-password" value={pass.current} onChange={(current) => setPass({ ...pass, current })} />
          <TextField label="סיסמה חדשה" type="password" dir="ltr" autoComplete="new-password" hint="לפחות 8 תווים" value={pass.password} onChange={(password) => setPass({ ...pass, password })} />
          <button type="submit" className="btn justify-self-start" disabled={busy || !pass.current || pass.password.length < 8}>להחליף סיסמה</button>
        </form>
        <button type="button" className="btn mt-6" onClick={() => run(async () => { await api('/logout', { endpoint: await currentEndpoint() }).catch(() => {}); setToken(''); window.dispatchEvent(new Event('lf-logout')); })}><Icon name="out" />לצאת מהחשבון</button>
      </Section>}
    </>
  );
}
