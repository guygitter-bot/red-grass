// "התור": מי מחכה עכשיו. הכרטיס = הבא בתור; אחרי שמטפלים בו הוא יוצא והבא עולה. אפשר גם לדפדף בלי לעדכן כלום
import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon';
import { Empty, Head, useToast } from '../components/ui';
import { WhatsApp } from '../components/WhatsApp';
import { ago, buildQueue, prettyPhone, retryTime, sourceName, stageOf, when } from '../lib/desk';
import { go } from '../lib/route';

const why = (l, now) => (l.followUp ? { late: true, text: `הבטחנו לחזור ${when(l.followUp.at, now)}` } : { text: now - l.createdAt < 60000 ? 'הגיע ממש עכשיו' : `מחכה כבר ${ago(l.createdAt, now)}` });

// דפדוף בהחלקה: הכרטיס זז עם האצבע. ימינה = הבא (כמו דפים בעברית), שמאלה = הקודם
function useSwipe(turn, canNext, canPrev) {
  const start = useRef(null);
  const [dx, setDx] = useState(0);
  const end = () => {
    if (start.current?.side && Math.abs(dx) > 60) turn(dx > 0 ? 1 : -1);
    start.current = null;
    setDx(0);
  };
  return {
    style: dx ? { translate: `${dx}px`, rotate: `${dx / 60}deg` } : undefined,
    onTouchStart: (e) => { start.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; },
    onTouchMove: (e) => {
      const s = start.current;
      if (!s || s.scroll) return;
      const x = e.touches[0].clientX - s.x;
      const y = e.touches[0].clientY - s.y;
      if (!s.side && Math.max(Math.abs(x), Math.abs(y)) < 10) return;
      if (!s.side && Math.abs(y) > Math.abs(x)) { s.scroll = true; return; }
      s.side = true;
      // בקצה התור הכרטיס זז רק מעט, כדי שירגישו שאין עוד
      setDx((x > 0 ? canNext : canPrev) ? x : Math.max(-24, Math.min(24, x / 5)));
    },
    onTouchEnd: end,
    onTouchCancel: () => { start.current = null; setDx(0); },
  };
}

function Ticket({ lead, desk, now, more, from, turn, canPrev }) {
  const swipe = useSwipe(turn, more > 0, canPrev);
  const toast = useToast();
  const [torn, setTorn] = useState(false);
  const [wa, setWa] = useState(false);
  const { settings, update } = desk;
  const lost = settings.stages.find((s) => s.kind === 'lost');
  const second = settings.stages.find((s) => s.kind === 'open' && s.id !== 'new');

  const finish = async (patch, message) => {
    if (torn) return;
    setTorn(true);
    await new Promise((r) => setTimeout(r, 380));
    if (await update(lead.id, patch)) toast(message, { action: { label: 'לפתוח את הליד', run: () => go(`lead/${lead.id}`) } });
    setTorn(false);
  };
  const talked = () => finish({ kind: 'call', note: 'דיברנו', followUp: null, ...(lead.status === 'new' && second ? { status: second.id } : {}) }, `נרשמה שיחה עם ${lead.name || 'הלקוח'}`);
  const noAnswer = () => {
    const at = retryTime();
    finish({ kind: 'call', note: 'לא ענו', followUp: { at, text: lead.followUp?.text || 'לא ענו, לנסות שוב' } }, `חוזרים לתור ${when(at)}`);
  };
  const reason = why(lead, now);

  return (
    <div className="deck" data-more={more ? Math.min(more, 2) : undefined}>
      <article className={`pass touch-pan-y ${torn ? 'torn' : from}`} {...swipe}>
        <div className="pass-a"><div className="grid gap-x-8 gap-y-6 sm:grid-cols-[auto_1fr] sm:items-end">
          <p className="num num-big w-fit text-[8.2rem] sm:text-[11rem]" aria-label={`מספר ${lead.no}`}>{lead.no}</p>
          <div className="min-w-0 sm:pb-1">
            <h2 className="text-3xl break-words">{lead.name || prettyPhone(lead.phone) || lead.email}</h2>
            <p className={`mt-2 font-medium ${reason.late ? 'late-chip' : ''}`}>{reason.text}</p>
            {lead.followUp?.text && <p>{lead.followUp.text}</p>}
            <p className="mt-1">{lead.formTitle || 'נוסף ידנית'}{lead.source && lead.formTitle ? `, דרך ${sourceName(lead.source)}` : ''}</p>
            {lead.earlier > 0 && <p className="mt-1 font-medium">כבר פנה בעבר</p>}
          </div>
        </div>
        <div className="mt-7 grid grid-cols-2 gap-2 sm:flex">
          {lead.phone && <a className="btn btn-main" href={`tel:${lead.phone}`}><Icon name="phone" /><span dir="ltr">{prettyPhone(lead.phone)}</span></a>}
          {lead.phone && <button type="button" className="btn" onClick={() => setWa(true)}><Icon name="chat" />וואטסאפ</button>}
          {!lead.phone && lead.email && <a className="btn btn-main" href={`mailto:${lead.email}`}><Icon name="mail" />לכתוב מייל</a>}
          <a className="btn col-span-2" href={`#/lead/${lead.id}`}>לכל הפרטים</a>
        </div>
        </div>
        <div className="pass-b"><div className="flex flex-wrap items-center gap-2.5" role="group" aria-label="מה קרה?">
          <span className="w-full font-medium sm:me-2 sm:w-auto">מה קרה?</span>
          <button type="button" className="btn btn-sm grow sm:grow-0" onClick={talked}>דיברנו</button>
          <button type="button" className="btn btn-sm grow sm:grow-0" onClick={noAnswer}>לא ענו</button>
          {lost && <button type="button" className="btn btn-sm grow sm:grow-0" onClick={() => finish({ status: lost.id, followUp: null }, `הועבר ל"${lost.name}"`)}>{lost.name}</button>}
        </div></div>
      </article>
      {wa && <WhatsApp lead={lead} settings={settings} me={desk.me} update={update} onClose={() => setWa(false)} />}
    </div>
  );
}

export function QueueRow({ lead, now, later }) {
  const r = later ? { text: when(lead.followUp.at, now) } : why(lead, now);
  return (
    <li>
      <a href={`#/lead/${lead.id}`} className="grid min-h-[72px] grid-cols-[auto_1fr_auto] items-center gap-3 rounded-md px-3 py-2 no-underline transition-colors hover:bg-soft">
        <span className="num num-chip">{lead.no}</span>
        <span className="min-w-0"><span className="block truncate font-medium">{lead.name || prettyPhone(lead.phone)}</span><span className="block truncate text-sm text-muted">{lead.followUp?.text || lead.formTitle}</span></span>
        <span className={`text-end text-sm ${r.late ? 'font-medium text-late' : 'text-muted'}`}>{r.late ? when(lead.followUp.at, now) : later ? r.text : ago(lead.createdAt, now)}</span>
      </a>
    </li>
  );
}

export default function Today(desk) {
  const { leads, settings, forms, manager } = desk;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const { queue, later } = buildQueue(leads, settings, now);
  // איזה כרטיס רואים. בלי דפדוף = הראשון; אחרי דפדוף נשארים על אותו ליד גם אם התור משתנה
  const [seen, setSeen] = useState(null);
  const [from, setFrom] = useState('printed');
  const found = seen ? queue.findIndex((l) => l.id === seen.id) : 0;
  const at = Math.max(0, found >= 0 ? found : Math.min(seen.at, queue.length - 1));
  const next = queue[at];
  const rest = queue.slice(at + 1);
  const turnTo = (i) => {
    if (!queue[i] || i === at) return;
    setFrom(i > at ? 'turn-next' : 'turn-prev');
    setSeen(i ? { id: queue[i].id, at: i } : null);
  };
  // טיפלו בליד שדפדפו אליו: ממשיכים מאותו מקום בתור
  const gone = found < 0;
  const nextId = next?.id;
  useEffect(() => {
    if (!gone) return;
    setFrom('printed');
    setSeen(at && nextId ? { id: nextId, at } : null);
  }, [gone, at, nextId]);
  const week = leads.filter((l) => l.createdAt > now - 7 * 864e5);
  const won = week.filter((l) => stageOf(settings, l.status).kind === 'won').length;

  return (
    <>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,1fr)] lg:gap-10">
        <div>
          <Head title={!next ? 'התור ריק' : at ? 'בהמשך התור' : 'הבא בתור'}>
            {queue.length > 1 && (
              <div className="flex items-center gap-1" role="group" aria-label="דפדוף בתור">
                <button type="button" className="btn btn-sm w-11 px-0!" disabled={!at} onClick={() => turnTo(at - 1)} aria-label="הקודם בתור"><Icon name="back" /></button>
                <span aria-live="polite" className="min-w-[4.2rem] text-center font-medium">{at + 1} מתוך {queue.length}</span>
                <button type="button" className="btn btn-sm w-11 px-0!" disabled={!rest.length} onClick={() => turnTo(at + 1)} aria-label="הבא אחריו"><Icon name="back" className="rotate-180" /></button>
              </div>
            )}
          </Head>
          {next && <Ticket key={next.id} lead={next} desk={desk} now={now} more={rest.length} from={from} canPrev={at > 0} turn={(d) => turnTo(at + d)} />}
          {at > 0 && <button type="button" className="btn btn-sm mt-3" onClick={() => turnTo(0)}>לחזור לראש התור</button>}
          {!next && leads.length > 0 && <Empty title="אף אחד לא מחכה">כשתגיע פנייה חדשה, או כשיגיע הזמן לחזור למישהו, היא תופיע כאן.</Empty>}
          {!leads.length && (
            manager
              ? <Empty title={forms.length ? 'הטופס מוכן. עכשיו שולחים אותו' : 'מתחילים מטופס'} action={<a className="btn btn-main" href="#/forms">{forms.length ? 'לקישור של הטופס' : 'לבנות טופס ראשון'}</a>}>כל מי שימלא אותו יקבל מספר ויופיע כאן, לפי הסדר.</Empty>
              : <Empty title="עוד לא שויכו אליך לידים">כשהמנהל ישייך אליך פנייה, היא תופיע כאן.</Empty>
          )}
        </div>
        <div className="grid content-start gap-8 pt-2 lg:pt-17">
          {rest.length > 0 && <section><h2 className="mb-3 text-xl">אחריו</h2><ul className="rounded-[28px] bg-card p-2">{rest.slice(0, 8).map((l) => <QueueRow key={l.id} lead={l} now={now} />)}</ul>{rest.length > 8 && <p className="pt-3 text-muted">ועוד {rest.length - 8} בתור</p>}</section>}
          {later.length > 0 && <section><h2 className="mb-3 text-xl">לחזור בהמשך</h2><ul className="rounded-[28px] bg-card p-2">{later.slice(0, 6).map((l) => <QueueRow key={l.id} lead={l} now={now} later />)}</ul></section>}
          {week.length > 0 && <p className="text-muted">בשבוע האחרון {week.length === 1 ? 'נכנס ליד אחד' : `נכנסו ${week.length} לידים`}{won ? `, ומהם ${won === 1 ? 'אחד כבר נסגר' : `${won} כבר נסגרו`} בהצלחה` : ''}. <a href="#/reports">לסיכום המלא</a></p>}
        </div>
      </div>
    </>
  );
}
