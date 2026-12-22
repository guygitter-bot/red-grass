// "היום": לכל עמוד – מה להעלות, לאן ובאיזו שעה, עם הסרטון להורדה והטקסטים להעתקה.
// מה שעלה לטיק-טוק / יוטיוב מסומן לבד (השרת בודק מול הרשתות); אפשר גם לסמן ביד או לדלג.
import { useState } from 'react';
import { downloadUrl, fileUrl } from '../lib/api';
import { today } from '../lib/format';
import { PAGES } from '../lib/model';
import { PLATFORM_NAME, dayLabel, newKey } from '../lib/plan';
import { resolvePlatform, textsFor, todayTasks, videoOf } from '../lib/today';

const COLOR = { tiktok: '#25f4ee', instagram: '#d62976', youtube: '#ff0000', facebook: '#1877f2' };
const TSEVET = 'https://tsevet-ai.pages.dev';

function Copy({ label, text }) {
  const [msg, setMsg] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setMsg('הועתק ✓');
    } catch {
      setMsg('לא הועתק – לפתוח את הסרטון');
    }
    setTimeout(() => setMsg(''), 2000);
  };
  return (
    <button onClick={copy} className="min-h-11 px-3 rounded-xl bg-line font-semibold text-sm">
      {msg || `להעתיק ${label}`}
    </button>
  );
}

function Task({ t, late, draft, onResolve }) {
  const { item, entry, p, manual } = t;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const video = videoOf(item, entry);
  const run = async (how) => {
    if (how === 'skip' && !confirm(`לא להעלות את "${item.title}" ל${PLATFORM_NAME[p]}? הסרטון נשאר בספרייה.`)) return;
    setBusy(true);
    setErr('');
    try {
      await onResolve(t, how);
    } catch (e) {
      setErr(e.message || 'לא נשמר');
      setBusy(false);
    }
  };
  return (
    <li className="border border-line rounded-2xl p-3 bg-page">
      <div className="flex gap-3">
        {item.thumb ? <img src={fileUrl(item.thumb)} alt="" loading="lazy" className="w-14 h-20 rounded-lg object-cover bg-black shrink-0" /> : <span className="w-14 h-20 rounded-lg bg-black/80 shrink-0" />}
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <i className="w-3 h-3 rounded-full inline-block ring-1 ring-black/20" style={{ background: COLOR[p] }} />
            <b>{PLATFORM_NAME[p]}</b>
            <span className={late ? 'text-red2 font-semibold' : 'font-semibold'}>
              {late && `${dayLabel(entry.date)} `}
              {entry.time}
            </span>
          </p>
          <a href={`#/v/${encodeURIComponent(item.id)}`} className="block font-bold leading-snug mt-1">
            {item.title}
          </a>
          {entry.video && item.videos.length > 1 && <p className="text-sm text-muted">{entry.video}</p>}
        </div>
      </div>
      {manual ? (
        <>
          {draft && p === 'tiktok' && <p className="text-sm mt-2 font-semibold">הסרטון כבר מחכה בטיק-טוק, בתיבת ההתראות.</p>}
          <div className="flex flex-wrap gap-2 mt-3">
            {video?.key && (
              <a href={downloadUrl(video.key, video.file)} download={video.file} className="min-h-11 px-4 rounded-xl bg-red text-white font-bold inline-flex items-center">
                להוריד סרטון
              </a>
            )}
            {textsFor(item, entry, p).map((x) => (
              <Copy key={x.label + x.text.slice(0, 20)} {...x} />
            ))}
          </div>
          <div className="flex gap-2 mt-2">
            <button disabled={busy} onClick={() => run('done')} className="flex-1 min-h-11 rounded-xl border border-ink font-bold disabled:opacity-50">
              {busy ? 'שומר…' : 'העליתי ✓'}
            </button>
            <button disabled={busy} onClick={() => run('skip')} className="min-h-11 px-4 rounded-xl text-muted font-semibold disabled:opacity-50">
              לדלג
            </button>
          </div>
        </>
      ) : (
        <p className="text-sm mt-2">
          עולה לבד, אחרי שאישרת ב"צוות".{' '}
          <a href={TSEVET} target="_blank" rel="noreferrer" className="text-red2 font-semibold inline-flex items-center min-h-11">
            לפתוח את צוות
          </a>
        </p>
      )}
      {err && <p className="text-sm text-red2 mt-1">{err}</p>}
    </li>
  );
}

function PageToday({ page, name, lib, drafts, onSavePlan }) {
  const now = today();
  const items = lib.items.filter((i) => i.page === page);
  const { today: list, late, next } = todayTasks(items, lib.plans, lib.stats, now);
  const open = list.filter((t) => !t.done);
  const done = list.filter((t) => t.done);
  const onResolve = (t, how) => onSavePlan(t.item.id, resolvePlatform(lib.plans[t.item.id] || [], t.entry.key, t.p, how, newKey()));
  const row = (t, isLate) => (
    <Task key={t.item.id + t.entry.key + t.p} t={t} late={isLate} draft={drafts.some((d) => d.id === t.item.id && (t.item.videos.length < 2 || d.label === t.entry.video))} onResolve={onResolve} />
  );
  return (
    <section className={`${page === 'haifa' ? 'page-haifa ' : ''}bg-card border border-line border-t-4 border-t-red rounded-2xl p-3.5`} aria-label={name}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xl font-extrabold">{name}</h3>
        <a href={`#/p/${page}/plan`} className="min-h-11 inline-flex items-center text-red2 font-semibold text-sm">
          לוח תכנון
        </a>
      </div>
      {open.length ? <ul className="grid gap-2.5 mt-1">{open.map((t) => row(t, false))}</ul> : <p className="font-semibold mt-1">{done.length ? 'הכול עלה להיום ✓' : 'אין מה להעלות היום.'}</p>}
      {!!done.length && (
        <p className="text-sm text-muted mt-3">
          כבר עלה היום: {done.map((t) => `${t.item.title} (${PLATFORM_NAME[t.p].replace(' שורטס', '')})`).join(' · ')}
        </p>
      )}
      {!!late.length && (
        <details className="mt-3">
          <summary className="min-h-11 flex items-center cursor-pointer font-semibold text-red2">לא עלו בזמן: {late.length}</summary>
          <ul className="grid gap-2.5">{late.map((t) => row(t, true))}</ul>
        </details>
      )}
      <p className="text-sm mt-3 pt-3 border-t border-line">
        {next ? (
          <>
            <b>הבא בתור:</b> {dayLabel(next.entry.date)}
            {next.entry.time && `, ${next.entry.time}`} · {next.item.title}
          </>
        ) : (
          <b>אין עדיין שום סרטון מתוכנן להמשך.</b>
        )}
      </p>
    </section>
  );
}

export default function Today({ lib, drafts, checking, onSavePlan }) {
  return (
    <section aria-labelledby="today" className="mb-8">
      <div className="flex items-baseline justify-between gap-2 mb-3">
        <h2 id="today" className="text-2xl font-extrabold">
          היום, {dayLabel(today())}
        </h2>
        <span className="text-sm text-muted" role="status">
          {checking ? 'בודק מה כבר עלה…' : ''}
        </span>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 items-start">
        {PAGES.map(([page, name]) => (
          <PageToday key={page} page={page} name={name} lib={lib} drafts={drafts} onSavePlan={onSavePlan} />
        ))}
      </div>
    </section>
  );
}
