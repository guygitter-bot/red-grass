// סרטון אחד: הסרטונים, הטקסטים להעתקה, סימון AI, והמספרים בכל רשת
import { useEffect, useState } from 'react';
import { downloadUrl, fileUrl } from '../lib/api';
import { heDate, today } from '../lib/format';
import { COUNTS, PLATFORMS, safeStats } from '../lib/model';

const LABELS = { views: 'צפיות', likes: 'לייקים', comments: 'תגובות', shares: 'שיתופים' };

function Back() {
  return (
    <a href="#/" className="inline-flex items-center min-h-11 text-red2 font-semibold">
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
const toForm = (s) => {
  const f = { notes: s.notes };
  for (const [p] of PLATFORMS) {
    f[p] = { posted: s[p].posted, time: s[p].time, day1: {} };
    for (const c of COUNTS) {
      f[p][c] = s[p][c] ?? '';
      f[p].day1[c] = s[p].day1[c] ?? '';
    }
  }
  return f;
};

export default function Detail({ item, stats, loading, onSave, onDelete }) {
  const base = safeStats(stats);
  const [form, setForm] = useState(() => toForm(base));
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const key = JSON.stringify(base);

  // נתונים חדשים מהשרת – לטופס (רק אם לא באמצע עריכה)
  useEffect(() => {
    if (!busy) setForm(toForm(JSON.parse(key)));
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

  const save = async () => {
    setBusy(true);
    setMsg('שומר…');
    const next = { notes: form.notes };
    for (const [p] of PLATFORMS) {
      next[p] = { ...form[p] };
      const changed =
        ['posted', 'time', ...COUNTS].some((c) => String(form[p][c] ?? '') !== String(base[p][c] ?? '')) ||
        COUNTS.some((c) => String(form[p].day1[c] ?? '') !== String(base[p].day1[c] ?? ''));
      next[p].updated = changed ? today() : base[p].updated;
    }
    try {
      await onSave(item.id, next);
      setMsg('נשמר ✓');
    } catch (e) {
      setMsg(`לא נשמר: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="max-w-5xl mx-auto p-4 pb-28" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
      <Back />
      <h1 className="text-3xl font-extrabold leading-tight mt-1">{item.title}</h1>
      <p className="text-sm text-muted mt-1.5 flex gap-2 items-center flex-wrap">
        <span className="px-2 py-0.5 rounded-full bg-line text-ink">{item.topic}</span>
        {item.kind && <span>{item.kind}</span>}
        <span>{heDate(item.created)}</span>
      </p>
      {item.summary && <p className="mt-3 leading-relaxed">{item.summary}</p>}

      <h2 className="text-xl font-bold mt-6 mb-2.5">הסרטונים</h2>
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {item.videos.map((v) => (
          <div key={v.key} className="bg-card border border-line rounded-2xl p-2.5">
            <video src={fileUrl(v.key)} poster={item.thumb ? fileUrl(item.thumb) : undefined} controls playsInline preload="metadata" className="w-full max-h-[70vh] rounded-xl bg-black" />
            <div className="flex items-center justify-between gap-2 mt-2 flex-wrap">
              <b className="text-sm">{v.label}</b>
              <a href={downloadUrl(v.key, v.file)} download={v.file} className="min-h-11 px-4 rounded-xl bg-red text-white font-semibold inline-flex items-center">
                שמירה לטלפון
              </a>
            </div>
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
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PLATFORMS.map(([p, name]) => (
          <div key={p} className="bg-card border border-line rounded-2xl p-3.5">
            <h3 className="text-lg font-bold mb-2">{name}</h3>
            <label className="grid grid-cols-[5.5em_1fr] gap-2 items-center mb-2">
              <span className="text-sm">תאריך עלייה</span>
              <input type="date" value={form[p].posted ?? ''} onChange={(e) => set(p, 'posted', e.target.value)} className="w-full min-h-11 rounded-xl border border-line bg-page px-2.5 text-base" />
            </label>
            <label className="grid grid-cols-[5.5em_1fr] gap-2 items-center mb-2">
              <span className="text-sm">שעת עלייה</span>
              <input type="time" value={form[p].time ?? ''} onChange={(e) => set(p, 'time', e.target.value)} className="w-full min-h-11 rounded-xl border border-line bg-page px-2.5 text-base" />
            </label>
            <div className="grid grid-cols-[5.5em_1fr_1fr] gap-2 items-center text-xs text-muted font-semibold">
              <span />
              <span>אחרי יום</span>
              <span>אחרי שבוע</span>
            </div>
            {COUNTS.map((f) => (
              <div key={f} className="grid grid-cols-[5.5em_1fr_1fr] gap-2 items-center my-1.5">
                <span className="text-sm">{LABELS[f]}</span>
                <input type="number" inputMode="numeric" min="0" aria-label={`${LABELS[f]} אחרי יום`} value={form[p].day1[f] ?? ''} onChange={(e) => setDay(p, f, e.target.value)} className="w-full min-w-0 min-h-11 rounded-xl border border-line bg-page px-2.5 text-base" />
                <input type="number" inputMode="numeric" min="0" aria-label={`${LABELS[f]} אחרי שבוע`} value={form[p][f] ?? ''} onChange={(e) => set(p, f, e.target.value)} className="w-full min-w-0 min-h-11 rounded-xl border border-line bg-page px-2.5 text-base" />
              </div>
            ))}
            <p className="text-xs text-muted mt-1">{base[p].updated ? `עודכן ב-${heDate(base[p].updated)}` : 'עוד לא נרשם'}</p>
          </div>
        ))}
      </div>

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
