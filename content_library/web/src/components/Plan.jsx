// לוח תכנון: מתי מעלים כל סרטון, שבועיים קדימה. בטלפון – יום בכל שורה, במחשב – שבוע בשורה (7 עמודות).
// לחיצה על מועד פותחת עריכה (תאריך, שעה, רשתות, "עלה", מחיקה); "+" בכל יום מוסיף מועד.
import { useState } from 'react';
import Header from './Header';
import { fileUrl } from '../lib/api';
import { today } from '../lib/format';
import { PLATFORMS } from '../lib/model';
import { SHORT, addDays, dayLabel, newKey, planDays, weekStart } from '../lib/plan';

// צבע לכל רשת (נקודה + שם)
const COLOR = { tiktok: '#25f4ee', instagram: '#d62976', youtube: '#ff0000', facebook: '#1877f2' };

function Chip({ p, ok }) {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-full bg-line">
      <i className="w-2 h-2 rounded-full inline-block" style={{ background: COLOR[p] }} />
      {SHORT[p]}
      {ok && <b aria-label="עלה">✓</b>}
    </span>
  );
}

function Entry({ item, entry, done, doneBy, onOpen }) {
  return (
    <button onClick={onOpen} className={`w-full text-start flex gap-2 items-start bg-card border rounded-xl p-2 ${done ? 'border-line opacity-70' : 'border-red/50'}`}>
      {item.thumb ? <img src={fileUrl(item.thumb)} alt="" loading="lazy" className="w-10 h-12 rounded-md object-cover bg-black shrink-0" /> : <span className="w-10 h-12 rounded-md bg-black/80 shrink-0" />}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-xs">
          <b dir="ltr">{entry.time || '—'}</b>
          {done ? <span className="px-1.5 rounded-full bg-red text-white">עלה ✓</span> : <span className="text-muted">מתוכנן</span>}
          {entry.auto && <span className="text-muted">לא תוכנן</span>}
        </span>
        <span className="block font-semibold text-sm leading-snug line-clamp-2">{item.title}</span>
        {entry.video && <span className="block text-xs text-muted truncate">{entry.video}</span>}
        <span className="flex flex-wrap gap-1 mt-1">
          {entry.platforms.map((p) => (
            <Chip key={p} p={p} ok={doneBy?.[p]} />
          ))}
        </span>
      </span>
    </button>
  );
}

// חלון עריכה של מועד אחד
function Editor({ items, draft, isNew, onSave, onDelete, onClose }) {
  const [f, setF] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const item = items.find((i) => i.id === f.id);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const toggle = (p) => set('platforms', f.platforms.includes(p) ? f.platforms.filter((q) => q !== p) : [...f.platforms, p]);
  const run = async (fn) => {
    setBusy(true);
    setErr('');
    try {
      await fn();
      onClose();
    } catch (e) {
      setErr(e.message || 'לא נשמר');
      setBusy(false);
    }
  };
  const save = () => {
    if (!f.id) return setErr('לבחור סרטון');
    if (!f.date) return setErr('לבחור תאריך');
    if (!f.platforms.length) return setErr('לבחור לפחות רשת אחת');
    run(() => onSave(f));
  };

  return (
    <div className="fixed inset-0 z-20 bg-black/50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={isNew ? 'מועד חדש' : 'עריכת מועד'} className="bg-page w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-4 max-h-[92vh] overflow-y-auto" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }} onClick={(e) => e.stopPropagation()}>
        <h2 className="text-xl font-bold mb-3">{isNew ? 'מועד חדש' : 'עריכת מועד'}</h2>

        <label className="block text-sm font-semibold mb-1">סרטון</label>
        <select value={f.id} onChange={(e) => setF((x) => ({ ...x, id: e.target.value, video: '' }))} className="w-full min-h-11 rounded-xl border border-line bg-card px-3 mb-2">
          <option value="">לבחור…</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.title}
            </option>
          ))}
        </select>
        {item && item.videos.length > 1 && (
          <select value={f.video} onChange={(e) => set('video', e.target.value)} className="w-full min-h-11 rounded-xl border border-line bg-card px-3 mb-2">
            <option value="">איזו גרסה?</option>
            {item.videos.map((v) => (
              <option key={v.label} value={v.label}>
                {v.label}
              </option>
            ))}
          </select>
        )}

        <div className="grid grid-cols-2 gap-2 mb-3">
          <label className="text-sm font-semibold">
            תאריך
            <input type="date" value={f.date} onChange={(e) => set('date', e.target.value)} className="block w-full min-h-11 rounded-xl border border-line bg-card px-3 mt-1 font-normal" />
          </label>
          <label className="text-sm font-semibold">
            שעה
            <input type="time" value={f.time} onChange={(e) => set('time', e.target.value)} className="block w-full min-h-11 rounded-xl border border-line bg-card px-3 mt-1 font-normal" />
          </label>
        </div>

        <p className="text-sm font-semibold mb-1">באילו רשתות</p>
        <div className="grid grid-cols-2 gap-2 mb-3">
          {PLATFORMS.map(([p, name]) => (
            <button key={p} type="button" aria-pressed={f.platforms.includes(p)} onClick={() => toggle(p)} className={`min-h-11 rounded-xl border px-3 flex items-center gap-2 ${f.platforms.includes(p) ? 'border-ink bg-card font-bold' : 'border-line'}`}>
              <i className="w-3 h-3 rounded-full inline-block" style={{ background: COLOR[p] }} />
              {name}
              {f.platforms.includes(p) && <span className="ms-auto">✓</span>}
            </button>
          ))}
        </div>

        <label className="text-sm font-semibold block mb-3">
          הערה
          <input value={f.note} onChange={(e) => set('note', e.target.value)} maxLength={200} placeholder="למשל: מתוזמן בצוות" className="block w-full min-h-11 rounded-xl border border-line bg-card px-3 mt-1 font-normal" />
        </label>

        <label className="flex items-center gap-2 min-h-11 mb-3">
          <input type="checkbox" checked={f.done} onChange={(e) => set('done', e.target.checked)} className="w-5 h-5 accent-[var(--color-red)]" />
          כבר עלה
        </label>

        {err && <p className="text-red2 text-sm mb-2">{err}</p>}
        <div className="flex gap-2">
          <button disabled={busy} onClick={save} className="flex-1 min-h-11 rounded-xl bg-red text-white font-bold disabled:opacity-60">
            {busy ? 'שומר…' : 'לשמור'}
          </button>
          <button disabled={busy} onClick={onClose} className="min-h-11 px-4 rounded-xl bg-line font-semibold">
            ביטול
          </button>
        </div>
        {!isNew && (
          <div className="flex justify-between items-center mt-3">
            {item ? (
              <a href={`#/v/${encodeURIComponent(item.id)}`} className="min-h-11 inline-flex items-center text-red2 font-semibold">
                לפתוח את הסרטון
              </a>
            ) : (
              <span />
            )}
            <button disabled={busy} onClick={() => confirm('למחוק את המועד מהלוח? (הסרטון עצמו נשאר)') && run(() => onDelete())} className="min-h-11 px-3 text-red2 font-semibold">
              למחוק מהלוח
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Plan({ lib, page, error, onRetry, onSavePlan }) {
  const now = today();
  const [offset, setOffset] = useState(0);
  const [edit, setEdit] = useState(null); // { draft, isNew, from: { id, key } }
  const start = addDays(weekStart(now), offset * 7);
  const days = planDays(lib.items, lib.plans, lib.stats, start, 14);
  const weeks = [days.slice(0, 7), days.slice(7)];
  const upcoming = days.filter((d) => d.date >= now).reduce((a, d) => a + d.entries.filter((x) => !x.done).length, 0);

  const open = (item, entry) => {
    const { auto, ...rest } = entry;
    setEdit({ isNew: !!auto, from: auto ? null : { id: item.id, key: entry.key }, draft: { ...rest, id: item.id } });
  };
  const add = (date) => setEdit({ isNew: true, from: null, draft: { id: '', key: newKey(), video: '', platforms: [], date, time: '', done: false, note: '' } });

  // שמירה: מוציאים מהסרטון הקודם (אם הוחלף) ומכניסים לחדש
  const save = async ({ id, ...entry }) => {
    const from = edit.from;
    if (from && from.id !== id) await onSavePlan(from.id, (lib.plans[from.id] || []).filter((e) => e.key !== from.key));
    const list = (lib.plans[id] || []).filter((e) => e.key !== entry.key);
    await onSavePlan(id, [...list, entry]);
  };
  const remove = () => onSavePlan(edit.from.id, (lib.plans[edit.from.id] || []).filter((e) => e.key !== edit.from.key));

  return (
    <>
      <Header lib={lib} page={page} wide />
      <main className="max-w-6xl mx-auto p-4 pb-16">
        {error && (
          <p className="bg-card border border-line rounded-xl p-3 mb-3 text-sm">
            {error} ·{' '}
            <button onClick={onRetry} className="text-red2 font-semibold min-h-11">
              לנסות שוב
            </button>
          </p>
        )}
        <div className="flex items-center justify-between gap-2 mt-1 mb-3">
          <div>
            <h2 className="text-2xl font-bold">לוח תכנון</h2>
            <p className="text-sm text-muted">{upcoming ? `${upcoming} העלאות מתוכננות בשבועיים האלה` : 'אין העלאות מתוכננות בשבועיים האלה'}</p>
          </div>
          <button onClick={() => add(now)} className="min-h-11 px-4 rounded-xl bg-red text-white font-bold shrink-0">
            + מועד
          </button>
        </div>
        <div className="flex gap-2 mb-4">
          <button onClick={() => setOffset((o) => o - 1)} className="min-h-11 px-3 rounded-xl bg-card border border-line">
            → שבוע קודם
          </button>
          <button onClick={() => setOffset(0)} disabled={offset === 0} className="min-h-11 px-3 rounded-xl bg-card border border-line disabled:opacity-50">
            היום
          </button>
          <button onClick={() => setOffset((o) => o + 1)} className="min-h-11 px-3 rounded-xl bg-card border border-line">
            שבוע הבא ←
          </button>
        </div>

        {weeks.map((week, w) => (
          <section key={w} className="mb-6">
            <h3 className="font-bold text-muted mb-2">
              {dayLabel(week[0].date).split(' ')[1]} – {dayLabel(week[6].date).split(' ')[1]}
            </h3>
            <div className="grid gap-2 lg:grid-cols-7">
              {week.map((d) => {
                const isToday = d.date === now;
                const past = d.date < now;
                return (
                  <div key={d.date} className={`rounded-2xl border p-2 lg:min-h-40 ${isToday ? 'border-red bg-red/5' : 'border-line bg-card/50'} ${past ? 'opacity-75' : ''} ${past && !d.entries.length ? 'hidden lg:block' : ''}`}>
                    <div className="flex items-center justify-between mb-1.5">
                      <b className={isToday ? 'text-red2' : ''}>
                        {dayLabel(d.date)}
                        {isToday && ' · היום'}
                      </b>
                      <button onClick={() => add(d.date)} aria-label={`להוסיף מועד ב${dayLabel(d.date)}`} className="w-11 h-9 rounded-lg text-xl leading-none text-muted">
                        +
                      </button>
                    </div>
                    <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
                      {d.entries.map(({ item, entry, done, doneBy }) => (
                        <Entry key={item.id + entry.key} item={item} entry={entry} done={done} doneBy={doneBy} onOpen={() => open(item, entry)} />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </main>
      {edit && <Editor items={lib.items} draft={edit.draft} isNew={edit.isNew} onSave={save} onDelete={remove} onClose={() => setEdit(null)} />}
    </>
  );
}
