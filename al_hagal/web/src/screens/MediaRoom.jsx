import { useEffect, useRef, useState } from 'react';
import { call, coverUrl, mediaAudioUrl } from '../lib/api';
import { VERDICTS, genreLabel, niceDate } from '../lib/model';
import { fmtDuration } from '../lib/stats';
import { Blob, Cover, Cta, Spinner, Stars, ThemeToggle, Wave } from '../components/ui';

// כל שיר בחדר האישי: נגן, הורדה, ותגובה בלחיצה אחת
function Song({ r, k, n }) {
  const [mine, setMine] = useState(r.mine || { verdict: '', rating: 0, note: '' });
  const [note, setNote] = useState(r.mine?.note || '');
  const [state, setState] = useState('');
  const [more, setMore] = useState(false);
  const played = useRef(false);
  const seen = useRef(false);
  const ref = useRef(null);

  // "ביקור" נרשם פעם אחת, כשהשיר מופיע על המסך
  useEffect(() => {
    if (seen.current) return undefined;
    seen.current = true;
    call('/media/event', { k, releaseId: r.id, type: 'visit' }).catch(() => {});
    return undefined;
  }, [k, r.id]);

  const event = (type) => call('/media/event', { k, releaseId: r.id, type }).catch(() => {});

  async function react(patch) {
    const next = { ...mine, ...patch };
    setMine(next);
    setState('שומר…');
    try {
      await call('/media/react', { k, releaseId: r.id, verdict: next.verdict, rating: next.rating, note: patch.note !== undefined ? patch.note : note });
      setState('נשלח לאמן ✓');
    } catch (e) {
      setState(e.message);
    }
  }

  const src = mediaAudioUrl(r.id, k);
  return (
    <article className="relative">
      <span className="num-outline pointer-events-none absolute -top-[5rem] end-0 z-0 text-[6rem] lg:-top-[8.4rem] lg:text-[10rem]" aria-hidden="true">{String(n).padStart(2, '0')}</span>
      <div className="relative z-[1] bg-card backdrop-blur-md border border-line lg:grid lg:grid-cols-[22rem_1fr]">
        <div className="relative p-5 pb-0 lg:p-6 lg:pe-0">
          <div className="relative">
            <div className="absolute -bottom-3 -end-3 h-2/3 w-2/3 bg-peach" aria-hidden="true" />
            {r.coverKey ? <img src={coverUrl(r.coverKey)} alt={`עטיפה: ${r.title}`} className="relative aspect-square w-full object-cover" /> : <Cover size="relative aspect-square w-full" className="rounded-none" />}
          </div>
        </div>
        <div className="p-5 pt-7 lg:p-8">
          <div className="mb-4 flex flex-wrap gap-2">
            <span className="chip chip-mint">{genreLabel(r.genre)}</span>
            {r.releaseDate && <span className="chip">יוצא ב-{niceDate(r.releaseDate)}</span>}
            {r.durationSec > 0 && <span className="chip">{fmtDuration(r.durationSec)}</span>}
          </div>
          <h2 className="h-lg mb-1 !text-[clamp(3rem,13vw,4.6rem)] leading-[.95]">{r.title}</h2>
          <p className="t-peri mb-5 text-xl font-light tracking-[.08em]">{r.artistName}</p>

          <div className="mb-3 border border-line bg-soft p-2">
            <audio ref={ref} controls preload="none" src={src}
              onPlay={() => {
                if (!played.current) {
                  played.current = true;
                  event('play');
                }
              }} />
          </div>
          <Cta href={mediaAudioUrl(r.id, k, true)} className="w-full sm:w-auto" download onClick={() => event('download')}>⬇ הורדה באיכות שידור</Cta>

          <div className="mt-7 border-t border-line pt-5">
            <h3 className="mb-4 text-[2rem]">מה דעתך?</h3>
            <div className="grid gap-2 sm:grid-cols-3">
              {VERDICTS.map((v) => (
                <button key={v.id} type="button" aria-pressed={mine.verdict === v.id}
                  className={`btn min-h-14 border-line text-lg ${mine.verdict === v.id ? '!bg-air !text-air-ink !border-air' : 'bg-soft'}`}
                  onClick={() => react({ verdict: v.id })}>
                  <span className="text-2xl">{v.emoji}</span> {v.label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <Stars value={mine.rating} onChange={(n) => react({ rating: n })} />
              <span className="text-sm font-medium text-muted" role="status">{state}</span>
            </div>
            <textarea className="field mt-2" style={{ minHeight: '4.5rem' }} placeholder="הערה לאמן (לא חובה)" value={note} maxLength={600}
              onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (mine.note || '') && (mine.verdict || mine.rating || note) && react({ note })} />
          </div>

          <div className="mt-5">
            <button type="button" className="btn btn-line btn-sm" onClick={() => setMore(!more)} aria-expanded={more}>{more ? 'להסתיר פרטים' : 'קרדיטים, מילים והודעה לעיתונות'}</button>
            {more && (
              <div className="mt-3 grid gap-3">
                {r.credits && <section><h4 className="font-bold">קרדיטים</h4><p className="whitespace-pre-wrap font-light">{r.credits}</p></section>}
                {r.press && <section><h4 className="font-bold">הודעה לעיתונות</h4><p className="whitespace-pre-wrap font-light">{r.press}</p></section>}
                {r.lyrics && <section><h4 className="font-bold">מילים</h4><p className="whitespace-pre-wrap font-light">{r.lyrics}</p></section>}
                {!r.credits && !r.press && !r.lyrics && <p className="text-muted">אין פרטים נוספים.</p>}
              </div>
            )}
            {r.links?.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {r.links.map((l) => <li key={l}><a href={l} target="_blank" rel="noopener noreferrer" className="chip underline" dir="ltr">{l.replace(/^https?:\/\/(www\.)?/, '').slice(0, 32)}</a></li>)}
              </ul>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export default function MediaRoom({ k }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    call('/media/room', { k }).then(setData).catch((e) => setErr(e.message));
  }, [k]);

  return (
    <div className="min-h-screen">
      <header className="relative overflow-hidden">
        <Blob id="room" className="light-blob left-[-30%] top-[-1rem] w-[150%] sm:left-[-8%] sm:w-[90%] lg:left-[-4%] lg:top-[-3rem] lg:w-[64%]" />
        <div className="relative z-[2] mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4 lg:px-8">
          <a href="#/" className="display text-[1.9rem] tracking-[.14em]">על הגל</a>
          <ThemeToggle />
        </div>
        <div className="relative z-[2] mx-auto max-w-5xl px-4 pb-12 pt-8 lg:px-8 lg:pb-16 lg:pt-14">
          <div className="mb-4 flex items-center gap-2.5 text-sm font-light tracking-[.12em]"><span className="onair-dot" /> החדר האישי שלך</div>
          <h1 className="h-xl max-w-[12ch] !text-[clamp(3.6rem,17vw,6.4rem)]">
            {data ? (<><span className="t-peri block">שלום</span><span className="block">{data.contact.name}</span></>) : 'שירים חדשים'}
          </h1>
          <Wave bars={44} className="mt-6 h-10 text-air/90" />
        </div>
        <div className="rail-dots mx-4 text-ink/50 lg:mx-8" aria-hidden="true" />
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-10 pt-16 lg:px-8 lg:pt-20">
        {!data && !err && <Spinner label="מביאים את השירים…" />}
        {err && <div role="alert" className="card text-center"><p className="display mb-2 text-2xl">הקישור לא עובד</p><p className="text-muted">{err}</p></div>}
        {data && data.contact.status === 'paused' && <div className="mb-4 rounded-[2px] bg-warn-soft px-4 py-3">הפסקת לקבל שירים במייל. אפשר עדיין לראות את מה שנשלח קודם.</div>}
        {data && data.releases.length === 0 && <div className="card py-10 text-center"><p className="display text-2xl">עוד לא נשלחו שירים</p><p className="text-muted">השירים החדשים יופיעו כאן אחרי המייל השבועי.</p></div>}
        <div className="grid gap-20 lg:gap-28">
          {data?.releases.map((r, i) => <Song key={r.id} r={r} k={k} n={i + 1} />)}
        </div>
        {data && <p className="mt-8 text-center text-sm text-muted">ההחלטה מה לשדר – רק שלך. · <a className="underline" href={`#/m/${k}/stop`}>להפסיק לקבל שירים</a></p>}
      </main>
    </div>
  );
}

export function MediaStop({ k }) {
  const [state, setState] = useState('ask');
  const [err, setErr] = useState('');
  async function stop() {
    try {
      await call('/media/unsubscribe', { k });
      setState('done');
    } catch (e) {
      setErr(e.message);
    }
  }
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-md text-center">
        {state === 'ask' ? (
          <>
            <h1 className="display mb-2 h-lg">להפסיק לקבל שירים?</h1>
            <p className="mb-5 text-muted">לא נשלח לך עוד מיילים. אפשר להצטרף שוב בכל רגע.</p>
            {err && <p className="mb-3 font-medium text-air" role="alert">{err}</p>}
            <button className="btn btn-air w-full" onClick={stop}>כן, להפסיק</button>
            <a href={`#/m/${k}`} className="btn btn-line mt-2 w-full">חזרה לשירים</a>
          </>
        ) : (
          <>
            <div className="mb-2 text-5xl">👋</div>
            <h1 className="display mb-2 h-lg">הופסק</h1>
            <p className="text-muted">לא תקבל/י יותר מיילים מ"על הגל". תודה על הזמן!</p>
          </>
        )}
      </div>
    </div>
  );
}
