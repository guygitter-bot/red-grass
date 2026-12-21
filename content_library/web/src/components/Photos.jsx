// בנק תמונות: צילומים אמיתיים לעמוד (שחקנים, מאמן, אצטדיון, סמלים, אוהדים, רגעים). בוחרים כמה תמונות מהטלפון,
// כל אחת מוקטנת בדפדפן (עד 1600 פיקסלים) ונשמרת כ-JPEG, נותנים שם וסוג ומעלים. Claude מוריד מכאן לפי שם לסרטונים.
import { useCallback, useEffect, useRef, useState } from 'react';
import Header from './Header';
import { AuthError, call, fileUrl, uploadPhoto } from '../lib/api';
import { PHOTO_KINDS, safePhoto } from '../lib/model';
import { countByKind, filterPhotos, fitSize, kindLabel, suggestName } from '../lib/photos';

// הקטנה בדפדפן: מחזיר { blob, w, h } של JPEG איכות 0.85
async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { w, h } = fitSize(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  // רקע לבן – שקיפות ב-PNG לא תהפוך לשחור
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85));
  if (!blob) throw new Error('לא הצלחתי לקרוא את התמונה');
  return { blob, w, h };
}

const field = 'min-h-11 w-full rounded-xl border border-line bg-page px-3 text-base';

export default function Photos({ lib, page, onLogout }) {
  const [photos, setPhotos] = useState(null);
  const [error, setError] = useState('');
  const [queue, setQueue] = useState([]); // תמונות שנבחרו וממתינות להעלאה
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const input = useRef(null);
  const nextId = useRef(1);
  // onLogout מגיע כפונקציה חדשה בכל ציור – שומרים אותו ב-ref כדי שלא נטען מחדש בלולאה
  const logout = useRef(onLogout);
  logout.current = onLogout;

  const load = useCallback(async () => {
    try {
      const r = await call('photos', { page });
      setPhotos((r.photos || []).map(safePhoto).filter((p) => p.id));
      setError('');
    } catch (e) {
      if (e instanceof AuthError) logout.current();
      else setError(e.message);
    }
  }, [page]);

  useEffect(() => {
    setPhotos(null);
    load();
  }, [load]);

  // תמונות חדשות מהטלפון: מוקטנות מיד, ובהמתנה לשם וסוג
  const pick = async (files) => {
    const list = [...files].filter((f) => f.type.startsWith('image/'));
    for (const file of list) {
      const id = nextId.current++;
      setQueue((q) => [...q, { id, name: suggestName(file.name), kind: kind === 'all' ? 'player' : kind, status: 'reading', preview: '' }]);
      try {
        const out = await shrink(file);
        setQueue((q) => q.map((x) => (x.id === id ? { ...x, ...out, status: 'ready', preview: URL.createObjectURL(out.blob) } : x)));
      } catch (e) {
        setQueue((q) => q.map((x) => (x.id === id ? { ...x, status: 'error', error: e.message || 'התמונה לא נקראה' } : x)));
      }
    }
    if (input.current) input.current.value = '';
  };

  const patch = (id, change) => setQueue((q) => q.map((x) => (x.id === id ? { ...x, ...change } : x)));
  const drop = (id) => setQueue((q) => q.filter((x) => x.id !== id));

  // מעלים אחת אחרי השנייה; מה שהצליח יוצא מהתור, מה שנכשל נשאר עם הודעה
  const uploadAll = async () => {
    setBusy(true);
    const todo = queue.filter((x) => x.status === 'ready' || x.status === 'failed');
    for (const x of todo) {
      patch(x.id, { status: 'sending', error: '' });
      try {
        const photo = safePhoto(await uploadPhoto(x.blob, { page, name: x.name.trim(), kind: x.kind, w: x.w, h: x.h }));
        setPhotos((p) => [photo, ...(p || [])]);
        if (x.preview) URL.revokeObjectURL(x.preview);
        drop(x.id);
      } catch (e) {
        if (e instanceof AuthError) {
          logout.current();
          return;
        }
        patch(x.id, { status: 'failed', error: e.message });
      }
    }
    setBusy(false);
  };

  const save = async (id, name, k) => {
    const r = await call('photo-update', { id, name, kind: k });
    const photo = safePhoto(r.photo);
    setPhotos((p) => p.map((x) => (x.id === id ? photo : x)));
    setEditing(null);
  };
  const remove = async (id) => {
    await call('photo-delete', { id });
    setPhotos((p) => p.filter((x) => x.id !== id));
    setEditing(null);
  };

  const shown = filterPhotos(photos || [], kind, query);
  const counts = countByKind(photos || []);
  const waiting = queue.filter((x) => x.status === 'ready' || x.status === 'failed').length;

  return (
    <>
      <Header lib={lib} page={page} />
      <main className="max-w-5xl mx-auto p-4 pb-16">
        <p className="text-sm text-muted mt-1">צילומים אמיתיים של העמוד. Claude לוקח מכאן תמונות לסרטונים לפי השם, אז כדאי לתת שם ברור (מי / מה בתמונה).</p>

        <section className="bg-card border border-line rounded-2xl p-3 mt-3" aria-label="הוספת תמונות">
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => pick(e.target.files)} />
          <button onClick={() => input.current?.click()} disabled={busy} className="min-h-11 px-4 rounded-xl bg-red text-white font-bold disabled:opacity-50">
            + בחירת תמונות
          </button>
          {queue.length > 0 && (
            <ul className="grid gap-3 mt-3 lg:grid-cols-2">
              {queue.map((x) => (
                <li key={x.id} className="flex gap-3 border border-line rounded-xl p-2">
                  {x.preview ? <img src={x.preview} alt="" className="w-20 h-20 rounded-lg object-cover shrink-0 bg-black" /> : <span className="w-20 h-20 rounded-lg bg-line shrink-0 grid place-items-center text-xs text-muted">{x.status === 'error' ? 'שגיאה' : 'קורא…'}</span>}
                  <div className="min-w-0 flex-1 grid gap-1.5">
                    <input value={x.name} onChange={(e) => patch(x.id, { name: e.target.value })} maxLength={80} placeholder="מי / מה בתמונה" aria-label="שם" disabled={busy} className={field} />
                    <div className="flex gap-2">
                      <select value={x.kind} onChange={(e) => patch(x.id, { kind: e.target.value })} aria-label="סוג" disabled={busy} className={`${field} flex-1`}>
                        {PHOTO_KINDS.map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <button onClick={() => drop(x.id)} disabled={busy || x.status === 'sending'} aria-label="להסיר מהרשימה" className="min-h-11 min-w-11 rounded-xl border border-line">
                        ✕
                      </button>
                    </div>
                    {x.status === 'sending' && <span className="text-xs text-muted">מעלה…</span>}
                    {(x.status === 'failed' || x.status === 'error') && <span className="text-xs text-red2">{x.error}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {waiting > 0 && (
            <button onClick={uploadAll} disabled={busy} className="min-h-11 px-4 rounded-xl bg-red text-white font-bold mt-3 disabled:opacity-50">
              {busy ? `מעלה… (נשארו ${queue.filter((x) => x.status !== 'error').length})` : `להעלות ${waiting} תמונות`}
            </button>
          )}
        </section>

        {error && (
          <p className="bg-card border border-line rounded-xl p-3 mt-3 text-sm">
            {error} ·{' '}
            <button onClick={load} className="text-red2 font-semibold min-h-11">
              לנסות שוב
            </button>
          </p>
        )}

        <div className="mt-4 grid gap-2 sm:flex sm:items-center">
          <input value={query} onChange={(e) => setQuery(e.target.value)} type="search" placeholder="חיפוש לפי שם" aria-label="חיפוש לפי שם" className={`${field} sm:max-w-xs`} />
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="סוג">
            {[{ kind: 'all', label: 'הכול', count: (photos || []).length }, ...counts].map((c) => (
              <button key={c.kind} role="tab" aria-selected={kind === c.kind} onClick={() => setKind(c.kind)} className={`min-h-11 px-3 rounded-full border font-semibold ${kind === c.kind ? 'bg-red text-white border-red' : 'bg-card border-line'}`}>
                {c.label} <span className={kind === c.kind ? 'opacity-80' : 'text-muted'}>({c.count})</span>
              </button>
            ))}
          </div>
        </div>

        {photos === null && !error && <p className="text-muted mt-6">טוען…</p>}
        {photos && photos.length === 0 && <p className="text-muted mt-6">עוד אין תמונות. לחצו "בחירת תמונות" כדי להתחיל.</p>}
        {photos && photos.length > 0 && shown.length === 0 && <p className="text-muted mt-6">לא נמצאו תמונות.</p>}
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-4">
          {shown.map((p) => (
            <li key={p.id}>
              <button onClick={() => setEditing(p)} className="w-full text-start bg-card border border-line rounded-xl overflow-hidden">
                <img src={fileUrl(p.key)} alt={p.name || kindLabel(p.kind)} loading="lazy" className="w-full aspect-square object-cover bg-black" />
                <span className="block p-2">
                  <b className="block text-sm leading-snug truncate">{p.name || 'בלי שם'}</b>
                  <span className="text-xs text-muted">{kindLabel(p.kind)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </main>
      {editing && <Edit photo={editing} onSave={save} onRemove={remove} onClose={() => setEditing(null)} />}
    </>
  );
}

// עריכת שם וסוג, ומחיקה באישור
function Edit({ photo, onSave, onRemove, onClose }) {
  const [name, setName] = useState(photo.name);
  const [k, setK] = useState(photo.kind);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-50 bg-black/60 grid place-items-end sm:place-items-center" onClick={onClose} role="dialog" aria-modal="true" aria-label="עריכת תמונה">
      <div onClick={(e) => e.stopPropagation()} className="bg-card text-ink w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-4 grid gap-3 max-h-[92vh] overflow-auto">
        <img src={fileUrl(photo.key)} alt="" className="w-full max-h-[50vh] object-contain rounded-xl bg-black" />
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="מי / מה בתמונה" aria-label="שם" className={field} />
        <select value={k} onChange={(e) => setK(e.target.value)} aria-label="סוג" className={field}>
          {PHOTO_KINDS.map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
        {error && <p className="text-sm text-red2">{error}</p>}
        <div className="flex gap-2">
          <button disabled={busy} onClick={() => run(() => onSave(photo.id, name.trim(), k))} className="min-h-11 px-4 rounded-xl bg-red text-white font-bold flex-1 disabled:opacity-50">
            שמירה
          </button>
          <button onClick={onClose} className="min-h-11 px-4 rounded-xl border border-line font-semibold">
            סגירה
          </button>
        </div>
        {confirm ? (
          <div className="flex items-center gap-2">
            <span className="text-sm flex-1">למחוק את התמונה?</span>
            <button disabled={busy} onClick={() => run(() => onRemove(photo.id))} className="min-h-11 px-4 rounded-xl bg-red2 text-white font-bold">
              כן, למחוק
            </button>
            <button onClick={() => setConfirm(false)} className="min-h-11 px-3 rounded-xl border border-line">
              ביטול
            </button>
          </div>
        ) : (
          <button onClick={() => setConfirm(true)} className="min-h-11 text-red2 font-semibold">
            מחיקה
          </button>
        )}
      </div>
    </div>
  );
}
