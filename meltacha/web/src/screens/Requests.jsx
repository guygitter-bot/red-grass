// בקשת שינוי באפליקציה: כותבים מה לשנות (ואפשר לצרף צילום מסך), Claude מכין את השינוי,
// ומופיע כאן "מוכן לאישור" עם הסבר – מאשרים בלחיצה והשינוי עולה. השרת: api/requests.js
import { useCallback, useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { PageHead, Wrap, ErrorNote, ConfirmButton } from '../components/ui';
import { api } from '../lib/api';
import { screenshotUrl } from '../lib/image';

// [תווית, צבע הנקודה]
const STATUS = {
  received: ['התקבלה', 'bg-muted'],
  working: ['Claude עובד על זה…', 'bg-sunset'],
  ready: ['מוכן לאישור', 'bg-violet'],
  question: ['Claude שואל', 'bg-magenta'],
  failed: ['לא הצליח', 'bg-bad'],
  done: ['בוצע', 'bg-primary'],
  rejected: ['נסגרה בלי שינוי', 'bg-muted'],
  closed: ['נסגרה', 'bg-muted'],
  unknown: ['לא זמין כרגע', 'bg-muted'],
};

const NOTICES = {
  approve: 'מאושר. השינוי עולה לאפליקציה תוך כמה דקות – אחר כך סוגרים ופותחים את האפליקציה.',
  reject: 'הבקשה נסגרה בלי שינוי.',
  retry: 'Claude מנסה שוב.',
  reply: 'נשלח ל-Claude.',
};

function RequestCard({ req, act, busy }) {
  const [reply, setReply] = useState('');
  const [label, dot] = STATUS[req.status] || STATUS.unknown;
  const open = !['done', 'rejected', 'closed', 'unknown'].includes(req.status);
  const canReply = ['question', 'ready', 'failed'].includes(req.status);
  return (
    <article className="border-t border-line py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-lg font-medium">{req.title || `בקשה ${req.number}`}</h3>
        <span className="label flex items-center gap-2 text-muted">
          <span className={`inline-block h-2 w-2 ${dot} ${req.status === 'working' ? 'animate-pulse' : ''}`} aria-hidden="true" />
          {label}
        </span>
      </div>
      {req.message && open && <p className="mt-3 border-s-2 border-magenta bg-stone px-4 py-3 text-[0.9375rem] whitespace-pre-line">{req.message}</p>}
      {req.status === 'ready' && (
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className="btn bg-spectrum border-0 flex-1 sm:flex-none" disabled={busy} onClick={() => act('approve', req.number)}>
            <Icon name="check" size={18} />לאשר ולהעלות
          </button>
          <ConfirmButton className="btn btn-ghost" confirmText="לסגור בלי שינוי?" onConfirm={() => act('reject', req.number)}>
            לא מתאים
          </ConfirmButton>
        </div>
      )}
      {req.status === 'failed' && (
        <button type="button" className="btn btn-ghost mt-4" disabled={busy} onClick={() => act('retry', req.number)}>
          <Icon name="refresh" size={18} />לנסות שוב
        </button>
      )}
      {canReply && (
        <form className="mt-4 flex items-end gap-3" onSubmit={async (e) => { e.preventDefault(); if (await act('reply', req.number, reply)) setReply(''); }}>
          <input className="field min-w-0 flex-1" value={reply} onChange={(e) => setReply(e.target.value)}
            placeholder={req.status === 'question' ? 'התשובה ל-Claude…' : 'לבקש עוד שינוי…'} aria-label="תשובה ל-Claude" />
          <button type="submit" className="btn btn-ghost min-h-10 px-4" disabled={busy || !reply.trim()}>שליחה</button>
        </form>
      )}
    </article>
  );
}

export default function Requests() {
  const [text, setText] = useState('');
  const [image, setImage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const [state, setState] = useState({ loading: true, enabled: true, requests: [] });

  const refresh = useCallback(() => {
    api('req/list')
      .then((r) => setState({ loading: false, ...r }))
      .catch((err) => { setState((s) => ({ ...s, loading: false })); setError(err); });
  }, []);

  useEffect(() => {
    refresh();
    // כל עוד המסך פתוח – מתעדכנים כל חצי דקה
    const timer = setInterval(refresh, 30000);
    return () => { clearInterval(timer); };
  }, [refresh]);

  const run = async (fn, ok) => {
    setBusy(true);
    setError(null);
    setNotice('');
    try {
      await fn();
      setNotice(ok);
      refresh();
      return true;
    } catch (err) {
      setError(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const send = (e) => {
    e.preventDefault();
    return run(async () => {
      await api('req/send', { text, image, view: window.location.hash.slice(0, 40), device: navigator.userAgent });
      setText('');
      setImage(null);
    }, 'נשלח. Claude מתחיל לעבוד על זה (כמה דקות), והמצב יופיע כאן למטה.');
  };

  const act = (action, number, replyText) => run(() => api(`req/${action}`, { number, text: replyText }), NOTICES[action]);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setImage(await screenshotUrl(file));
    } catch {
      setError(new Error('לא הצלחנו לקרוא את התמונה'));
    }
  };

  return (
    <>
      <PageHead title="בקשת שינוי" sub="מה לתקן או להוסיף באפליקציה? Claude מכין את השינוי, ואת מאשרת." />
      <Wrap className="grid gap-12 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-16">
        <div>
          {!state.loading && !state.enabled ? (
            <p className="border border-line bg-card p-5 text-[0.9375rem]">בקשות שינוי עוד לא הופעלו בשרת.</p>
          ) : (
            <form onSubmit={send} className="space-y-5">
              <label className="block">
                <span className="label text-muted">מה לשנות?</span>
                <textarea className="field" rows={5} maxLength={3000} value={text} onChange={(e) => setText(e.target.value)}
                  placeholder="למשל: בארון, להוסיף מיון לפי צבע" />
              </label>
              {image ? (
                <div className="relative inline-block">
                  <img src={image} alt="צילום המסך שצורף" className="h-28 border border-line" />
                  <button type="button" onClick={() => setImage(null)} className="absolute -top-3 -left-3 grid h-7 w-7 place-items-center border border-line bg-card" aria-label="הסרת צילום המסך">
                    <Icon name="close" size={14} />
                  </button>
                </div>
              ) : (
                <label className="flex w-fit cursor-pointer items-center gap-2 text-[0.9375rem] text-muted hover:text-ink">
                  <input type="file" accept="image/*" onChange={pick} className="hidden" />
                  <Icon name="image" size={20} />צירוף צילום מסך (לא חובה)
                </label>
              )}
              <button type="submit" className="btn bg-spectrum w-full border-0" disabled={!text.trim() || busy}>
                <Icon name="wand" size={18} />{busy ? 'רגע…' : 'שליחה ל-Claude'}
              </button>
              <p className="text-xs leading-relaxed text-muted">
                הטקסט נשמר בבקשה ב-GitHub, שהיא ציבורית – לא לכתוב בו שמות או פרטים אישיים. צילום המסך נשמר רק בשרת של האפליקציה. עד 5 בקשות ביום.
              </p>
            </form>
          )}
          {notice && <p role="status" className="mt-5 border-s-2 border-magenta bg-stone px-4 py-3 text-[0.9375rem]">{notice}</p>}
          <ErrorNote error={error} className="mt-5" />
        </div>

        <section aria-label="הבקשות שלי">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="display text-[2.25rem]">הבקשות שלי</h2>
            <button type="button" onClick={refresh} className="p-2 text-muted hover:text-ink" aria-label="רענון"><Icon name="refresh" size={20} /></button>
          </div>
          {state.requests.map((r) => <RequestCard key={r.number} req={r} act={act} busy={busy} />)}
          {!state.requests.length && (
            <p className="border-t border-line py-10 text-muted">{state.loading ? 'טוען…' : 'עוד לא נשלחו בקשות.'}</p>
          )}
        </section>
      </Wrap>
    </>
  );
}
