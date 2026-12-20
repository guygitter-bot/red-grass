// סרטון אחד: הסרטונים, הטקסטים להעתקה, סימון AI, והמספרים בכל רשת
import { useEffect, useState } from 'react';
import { call, downloadUrl, fileUrl } from '../lib/api';
import { heDate, today } from '../lib/format';
import { COUNTS, PLATFORMS, safeStats } from '../lib/model';

const LABELS = { views: 'צפיות', likes: 'לייקים', comments: 'תגובות', shares: 'שיתופים' };

function Back({ page }) {
  return (
    <a href={page ? `#/p/${page}` : '#/'} className="inline-flex items-center min-h-11 text-red2 font-semibold">
      → חזרה לרשימה
    </a>
  );
}

function CopyBox({ label, text }) {
  const [done, setDone] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone('הועתק ✓');
    } catch {
      setDone('לסמן ולהעתיק ידנית');
    }
    setTimeout(() => setDone(''), 2000);
  };
  return (
    <div className="bg-card border border-line rounded-2xl p-3 mb-2.5">
      <div className="flex items-center justify-between gap-2">
        <b>{label}</b>
        <button onClick={copy} className="min-h-11 px-4 rounded-xl bg-line font-semibold">
          {done || 'העתקה'}
        </button>
      </div>
      <pre dir="ltr" className="whitespace-pre-wrap break-words mt-2 text-[15px] leading-relaxed text-left font-[inherit]" style={{ unicodeBidi: 'plaintext' }}>
        {text}
      </pre>
    </div>
  );
}

// טופס המספרים: ערכים כטקסט (שדה ריק = לא נרשם)
const platformForm = (s) => {
  const f = { posted: s.posted, time: s.time, link: s.link, day1: {} };
  for (const c of COUNTS) {
    f[c] = s[c] ?? '';
    f.day1[c] = s.day1[c] ?? '';
  }
  return f;
};
const platformsForm = (s, out = {}) => {
  for (const [p] of PLATFORMS) out[p] = platformForm(s[p]);
  return out;
};
const EMPTY = safeStats({ parts: [{ label: '-' }] }).parts[0];
const partBase = (base, label) => base.parts.find((x) => x.label === label) || EMPTY;
const toForm = (s, labels) => platformsForm(s, { notes: s.notes, parts: labels.map((label) => platformsForm(partBase(s, label), { label })) });

// לשמירה: תאריך "עודכן" רק לרשת שמשהו בה השתנה
const withUpdated = (f, b) => {
  const changed =
    ['posted', 'time', 'link', ...COUNTS].some((c) => String(f[c] ?? '') !== String(b[c] ?? '')) ||
    COUNTS.some((c) => String(f.day1[c] ?? '') !== String(b.day1[c] ?? ''));
  return { ...f, updated: changed ? today() : b.updated };
};

const inputCls = 'w-full min-w-0 min-h-11 rounded-xl border border-line bg-page px-2.5 text-base';

// 📤 שליחה לטיק-טוק כטיוטה: הסרטון נכנס לתיבת ההתראות בטיק-טוק של העמוד, ומפרסמים משם בטלפון
function TiktokDraft({ itemId, index }) {
  const [step, setStep] = useState('idle');
  const [msg, setMsg] = useState('');
  const send = async () => {
    setStep('sending');
    setMsg('');
    try {
      await call('tiktok-draft', { id: itemId, video: index });
      setStep('done');
    } catch (e) {
      setStep('idle');
      setMsg(e.message);
    }
  };
  if (step === 'done') return <p className="text-sm mt-2 font-semibold">נשלח לטיק-טוק ✓ – בטיק-טוק: תיבת ההתראות ← לפתוח את הטיוטה ← להדביק את התיאור לטיק-טוק מהדף הזה ← לפרסם</p>;
  return (
    <div className="mt-2">
      {step === 'confirm' ? (
        <div className="flex gap-2 flex-wrap items-center">
          <span className="text-sm">לשלוח כטיוטה לטיק-טוק? (לא מתפרסם עד שתאשר שם)</span>
          <button onClick={send} className="min-h-11 px-4 rounded-xl bg-red text-white font-semibold">לשלוח</button>
          <button onClick={() => setStep('idle')} className="min-h-11 px-4 rounded-xl border border-line">ביטול</button>
        </div>
      ) : (
        <button disabled={step === 'sending'} onClick={() => setStep('confirm')} className="min-h-11 px-4 rounded-xl border border-line font-semibold disabled:opacity-50">
          {step === 'sending' ? 'שולח לטיק-טוק…' : 'לשלוח לטיק-טוק כטיוטה'}
        </button>
      )}
      {msg && <p className="text-sm text-red mt-1">{msg}</p>}
    </div>
  );
}

// השדות של רשת אחת: תאריך, שעה, ומספרים אחרי יום / אחרי שבוע
function PlatformFields({ platform, value, base, label, onSet, onDay }) {
  // לפני שעבר שבוע מהעלייה – המספרים הם "עד עכשיו", לא "אחרי שבוע"
  const posted = value.posted ? Date.parse(`${value.posted}T00:00:00Z`) : NaN;
  const early = Number.isFinite(posted) && Date.now() + 2 * 3600e3 - posted < 7 * 24 * 3600e3;
  const weekLabel = early ? 'עד עכשיו' : 'אחרי שבוע';
  return (
    <>
      {(platform === 'youtube' || platform === 'tiktok') && (
        <label className="block mb-2">
          <span className="text-sm">{platform === 'tiktok' ? 'קישור לסרטון בטיק-טוק' : 'קישור לסרטון ביוטיוב'}</span>
          <input type="url" dir="ltr" inputMode="url" placeholder={platform === 'tiktok' ? 'https://www.tiktok.com/@…/video/…' : 'https://youtube.com/shorts/…'} aria-label={`קישור ל${platform === 'tiktok' ? 'טיק-טוק' : 'יוטיוב'} ${label}`} value={value.link ?? ''} onChange={(e) => onSet('link', e.target.value.trim())} className={`${inputCls} mt-1`} />
          <span className="block text-xs text-muted mt-1">{base.link ? 'המספרים מתמלאים לבד כל 3 שעות ✓' : 'מתחבר לבד לפי הכותרת / הכיתוב, או מדביקים כאן פעם אחת'}</span>
        </label>
      )}
      <label className="grid grid-cols-[5.5em_1fr] gap-2 items-center mb-2">
        <span className="text-sm">תאריך עלייה</span>
        <input type="date" aria-label={`תאריך עלייה ${label}`} value={value.posted ?? ''} onChange={(e) => onSet('posted', e.target.value)} className={inputCls} />
      </label>
      <label className="grid grid-cols-[5.5em_1fr] gap-2 items-center mb-2">
        <span className="text-sm">שעת עלייה</span>
        <input type="time" aria-label={`שעת עלייה ${label}`} value={value.time ?? ''} onChange={(e) => onSet('time', e.target.value)} className={inputCls} />
      </label>
      <div className="grid grid-cols-[5.5em_1fr_1fr] gap-2 items-center text-xs text-muted font-semibold">
        <span />
        <span>אחרי יום</span>
        <span>{weekLabel}</span>
      </div>
      {COUNTS.map((f) => (
        <div key={f} className="grid grid-cols-[5.5em_1fr_1fr] gap-2 items-center my-1.5">
          <span className="text-sm">{LABELS[f]}</span>
          <input type="number" inputMode="numeric" min="0" aria-label={`${LABELS[f]} אחרי יום ${label}`} value={value.day1[f] ?? ''} onChange={(e) => onDay(f, e.target.value)} className={inputCls} />
          <input type="number" inputMode="numeric" min="0" aria-label={`${LABELS[f]} ${weekLabel} ${label}`} value={value[f] ?? ''} onChange={(e) => onSet(f, e.target.value)} className={inputCls} />
        </div>
      ))}
      <p className="text-xs text-muted mt-1">{base.updated ? `עודכן ב-${heDate(base.updated)}` : 'עוד לא נרשם'}{early ? ' · עוד לא עבר שבוע' : ''}</p>
    </>
  );
}

// חלק אחד בסדרה: בוחרים רשת (בדרך כלל טיקטוק) וממלאים
function PartCard({ value, base, onSet, onDay }) {
  const [p, setP] = useState(() => PLATFORMS.find(([q]) => base[q].posted)?.[0] || 'tiktok');
  return (
    <div className="bg-card border border-line rounded-2xl p-3.5">
      <h3 className="text-lg font-bold mb-2">{value.label}</h3>
      <div className="flex gap-1.5 flex-wrap mb-3" role="group" aria-label={`רשת – ${value.label}`}>
        {PLATFORMS.map(([q, name]) => (
          <button key={q} type="button" aria-pressed={p === q} onClick={() => setP(q)} className={`min-h-9 px-3 rounded-full text-sm font-semibold ${p === q ? 'bg-red text-white' : 'bg-line'}`}>
            {name.replace(' שורטס', '')}
            {value[q].posted ? ' ✓' : ''}
          </button>
        ))}
      </div>
      <PlatformFields platform={p} value={value[p]} base={base[p]} label={value.label} onSet={(f, v) => onSet(p, f, v)} onDay={(f, v) => onDay(p, f, v)} />
    </div>
  );
}

export default function Detail({ item, stats, loading, onSave, onDelete }) {
  const base = safeStats(stats);
  // סדרה בהמשכים: חלק לכל סרטון בפריט
  const labels = [...new Set((item?.videos || []).map((v, i) => v.label || `חלק ${i + 1}`))];
  const [manual, setManual] = useState(false);
  const series = labels.length >= 2 && (manual || base.parts.length > 0 || /סדרה|series|part/i.test(`${item?.kind} ${item?.title}`));
  const [form, setForm] = useState(() => toForm(base, labels));
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const key = JSON.stringify([base, labels]);

  // נתונים חדשים מהשרת – לטופס (רק אם לא באמצע עריכה)
  useEffect(() => {
    if (!busy) setForm(toForm(...JSON.parse(key)));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!item)
    return (
      <main className="max-w-5xl mx-auto p-4">
        <Back />
        <p className="text-muted py-6">{loading ? 'טוען…' : 'הסרטון לא נמצא.'}</p>
      </main>
    );

  const set = (p, f, v) => setForm((x) => ({ ...x, [p]: { ...x[p], [f]: v } }));
  const setDay = (p, f, v) => setForm((x) => ({ ...x, [p]: { ...x[p], day1: { ...x[p].day1, [f]: v } } }));
  const editPart = (i, p, fn) => setForm((x) => ({ ...x, parts: x.parts.map((part, j) => (j === i ? { ...part, [p]: fn(part[p]) } : part)) }));

  const save = async () => {
    setBusy(true);
    setMsg('שומר…');
    const next = { notes: form.notes };
    for (const [p] of PLATFORMS) next[p] = withUpdated(form[p], base[p]);
    if (series)
      next.parts = form.parts.map((part) => {
        const b = partBase(base, part.label);
        const out = { label: part.label };
        for (const [p] of PLATFORMS) out[p] = withUpdated(part[p], b[p]);
        return out;
      });
    try {
      await onSave(item.id, next);
      setMsg('נשמר ✓');
    } catch (e) {
      setMsg(`לא נשמר: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  const whole = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {PLATFORMS.map(([p, name]) => (
        <div key={p} className="bg-card border border-line rounded-2xl p-3.5">
          <h3 className="text-lg font-bold mb-2">{name}</h3>
          <PlatformFields platform={p} value={form[p]} base={base[p]} label={name} onSet={(f, v) => set(p, f, v)} onDay={(f, v) => setDay(p, f, v)} />
        </div>
      ))}
    </div>
  );

  return (
    <main className="max-w-5xl mx-auto p-4 pb-28" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
      <Back page={item.page} />
      <h1 className="text-3xl font-extrabold leading-tight mt-1">{item.title}</h1>
      <p className="text-sm text-muted mt-1.5 flex gap-2 items-center flex-wrap">
        <span className="px-2 py-0.5 rounded-full bg-line text-ink">{item.topic}</span>
        {item.kind && <span>{item.kind}</span>}
        <span>{heDate(item.created)}</span>
      </p>
      {item.summary && <p className="mt-3 leading-relaxed">{item.summary}</p>}

      <h2 className="text-xl font-bold mt-6 mb-2.5">הסרטונים</h2>
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {item.videos.map((v, i) => (
          <div key={v.key} className="bg-card border border-line rounded-2xl p-2.5">
            <video src={fileUrl(v.key)} poster={item.thumb ? fileUrl(item.thumb) : undefined} controls playsInline preload="metadata" className="w-full max-h-[70vh] rounded-xl bg-black" />
            <div className="flex items-center justify-between gap-2 mt-2 flex-wrap">
              <b className="text-sm">{v.label}</b>
              <a href={downloadUrl(v.key, v.file)} download={v.file} className="min-h-11 px-4 rounded-xl bg-red text-white font-semibold inline-flex items-center">
                שמירה לטלפון
              </a>
            </div>
            <TiktokDraft itemId={item.id} index={i} />
          </div>
        ))}
        {!item.videos.length && <p className="text-muted">אין קובץ סרטון.</p>}
      </div>

      {!!item.texts.length && <h2 className="text-xl font-bold mt-7 mb-2.5">טקסטים להעתקה</h2>}
      {item.texts.map((t, k) => (
        <CopyBox key={k} label={t.label} text={t.text} />
      ))}
      {item.ai && (
        <div className="bg-card border border-line rounded-2xl p-3">
          <b>סימון AI</b>
          <p className="text-sm text-muted mt-1">{item.ai}</p>
        </div>
      )}

      <h2 className="text-xl font-bold mt-7 mb-1">איך זה הלך</h2>
      <p className="text-sm text-muted mb-2.5">לרשום פעמיים: 24 שעות אחרי שעלה, ושוב אחרי שבוע (אז רוב הסרטונים כבר מפסיקים לגדול). שעת העלייה – לפי שעון ישראל.</p>
      {series ? (
        <>
          <p className="text-sm text-muted mb-2.5">סדרה בהמשכים: לכל חלק רושמים בנפרד מתי עלה ואיך הלך.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {form.parts.map((part, i) => (
              <PartCard
                key={part.label}
                value={part}
                base={partBase(base, part.label)}
                onSet={(p, f, v) => editPart(i, p, (x) => ({ ...x, [f]: v }))}
                onDay={(p, f, v) => editPart(i, p, (x) => ({ ...x, day1: { ...x.day1, [f]: v } }))}
              />
            ))}
          </div>
          <details className="mt-4">
            <summary className="min-h-11 inline-flex items-center cursor-pointer text-sm text-muted underline">רישום כללי לכל הסרטון (לא חובה)</summary>
            <div className="mt-2">{whole}</div>
          </details>
        </>
      ) : (
        <>
          {whole}
          {labels.length >= 2 && (
            <button type="button" onClick={() => setManual(true)} className="min-h-11 mt-2 text-sm text-red2 font-semibold underline">
              לרשום לכל חלק בנפרד (סדרה בהמשכים)
            </button>
          )}
        </>
      )}

      <h2 className="text-xl font-bold mt-7 mb-2.5">הערות</h2>
      <textarea value={form.notes} onChange={(e) => setForm((x) => ({ ...x, notes: e.target.value }))} placeholder="מה כתבו בתגובות, מה כדאי לשנות…" className="w-full min-h-24 rounded-2xl border border-line bg-card p-3 text-base" />

      <div className="mt-8 pt-4 border-t border-line">
        {confirm ? (
          <div className="flex gap-2 items-center flex-wrap">
            <span className="text-sm">למחוק את הסרטון והנתונים שלו?</span>
            <button onClick={() => onDelete(item.id)} className="min-h-11 px-4 rounded-xl bg-red text-white font-semibold">
              כן, למחוק
            </button>
            <button onClick={() => setConfirm(false)} className="min-h-11 px-4 rounded-xl bg-line font-semibold">
              ביטול
            </button>
          </div>
        ) : (
          <button onClick={() => setConfirm(true)} className="min-h-11 text-sm text-muted underline">
            מחיקת הסרטון
          </button>
        )}
      </div>

      <div className="fixed bottom-0 inset-x-0 bg-page/95 border-t border-line" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={save} disabled={busy} className="min-h-12 px-6 rounded-xl bg-red text-white font-bold disabled:opacity-60">
            שמירת הנתונים
          </button>
          <span className="text-sm text-muted" aria-live="polite">
            {msg}
          </span>
        </div>
      </div>
    </main>
  );
}
