import { useEffect, useRef, useState } from 'react';
import { call, coverUrl, ownerAudioUrl } from '../lib/api';
import { go } from '../lib/route';
import { GENRES, earliestRelease, isWeekend, israelToday, missing, niceDate } from '../lib/model';
import { fmtDuration } from '../lib/stats';
import { checkFile, readDuration, uploadFile } from '../lib/upload';
import { Confirm, ErrorBox, Field, Header, Page, Spinner, StatusChip } from '../components/ui';

const EMPTY = {
  title: '', artistName: '', genre: 'pop', credits: '', lyrics: '', press: '', links: [], durationSec: 0,
  releaseDate: '', audioKey: '', coverKey: '', rightsOk: false,
};
const FIELDS = Object.keys(EMPTY);
const pickFields = (r) => Object.fromEntries(FIELDS.map((k) => [k, r[k] ?? EMPTY[k]]));

// שגיאת תאריך להצגה (ריק = תקין)
export function dateProblem(iso, today) {
  if (!iso) return '';
  if (isWeekend(iso)) return 'לא מפיצים בשישי ובשבת. בחרו יום אחר (ראשון עד חמישי)';
  if (iso < earliestRelease(today)) return `התאריך המוקדם ביותר הוא ${niceDate(earliestRelease(today))} (5 ימי עבודה מהיום)`;
  return '';
}

// העלאה עם התקדמות: קובץ -> key
function Upload({ kind, label, accept, file, ro, onDone, children }) {
  const [pct, setPct] = useState(null);
  const [err, setErr] = useState('');
  const ref = useRef(null);
  async function pick(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const bad = checkFile(kind, f);
    if (bad) return setErr(bad);
    setErr('');
    setPct(0);
    try {
      const [key, extra] = await Promise.all([uploadFile(kind, f, setPct), kind === 'audio' ? readDuration(f) : 0]);
      onDone(key, f, extra);
    } catch (x) {
      setErr(x.message);
    } finally {
      setPct(null);
    }
  }
  return (
    <div>
      <span className="label">{label}</span>
      {children}
      {!ro && (
        <>
          <button type="button" className="btn btn-line mt-2 w-full sm:w-auto" onClick={() => ref.current?.click()} disabled={pct !== null}>
            {pct !== null ? `מעלה… ${Math.round(pct * 100)}%` : file ? 'להחליף קובץ' : 'לבחור קובץ'}
          </button>
          <input ref={ref} type="file" accept={accept} onChange={pick} className="hidden" />
        </>
      )}
      {pct !== null && (
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-soft" role="progressbar" aria-valuenow={Math.round(pct * 100)}>
          <div className="h-full bg-air transition-all" style={{ width: `${pct * 100}%` }} />
        </div>
      )}
      {err && <p className="mt-2 font-medium text-air" role="alert">{err}</p>}
    </div>
  );
}

export default function SongEditor({ id: routeId }) {
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [meta, setMeta] = useState({ status: 'draft', adminNote: '', today: israelToday() });
  const [err, setErr] = useState('');
  const [saveState, setSaveState] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [localAudio, setLocalAudio] = useState('');
  const idRef = useRef(routeId);
  const queue = useRef(Promise.resolve());
  const dirty = useRef(false);

  useEffect(() => {
    call('/me')
      .then((d) => {
        const r = routeId ? d.releases.find((x) => x.id === routeId) : null;
        if (routeId && !r) {
          setErr('השיר לא נמצא');
        } else if (r) {
          setForm(pickFields(r));
          setMeta({ status: r.status, adminNote: r.adminNote, today: d.today });
        } else {
          setForm({ ...EMPTY, artistName: d.artist.name });
          setMeta((m) => ({ ...m, today: d.today }));
        }
        setLoaded(true);
      })
      .catch((e) => {
        if (e.status === 401) go('/login');
        else setErr(e.message);
      });
  }, [routeId]);

  useEffect(() => {
    return () => {
      if (localAudio) URL.revokeObjectURL(localAudio);
    };
  }, [localAudio]);

  const ro = meta.status === 'approved' || meta.status === 'sent';
  const dProblem = dateProblem(form.releaseDate, meta.today);

  // שמירה בתור – שלא ייווצרו שני שירים כשנשמר פעמיים מהר
  function save(f) {
    const payload = { ...f, releaseDate: dateProblem(f.releaseDate, meta.today) ? '' : f.releaseDate, links: f.links.filter(Boolean) };
    queue.current = queue.current.then(async () => {
      setSaveState('שומר…');
      try {
        const res = await call('/release/save', { ...payload, id: idRef.current || undefined });
        if (!idRef.current) {
          idRef.current = res.release.id;
          window.history.replaceState(null, '', `#/song/${res.release.id}`);
        }
        setMeta((m) => ({ ...m, status: res.release.status }));
        setSaveState('נשמר');
        setErr('');
      } catch (x) {
        setSaveState('');
        setErr(x.message);
        throw x;
      }
    });
    return queue.current;
  }

  // שמירה אוטומטית 1.5 שניות אחרי השינוי האחרון
  useEffect(() => {
    if (!dirty.current || ro) return undefined;
    const t = setTimeout(() => {
      save(form).catch(() => {});
    }, 1500);
    return () => {
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form]);

  const change = (patch) => {
    dirty.current = true;
    setForm((f) => ({ ...f, ...patch }));
  };
  const set = (k) => (e) => change({ [k]: e.target.value });
  const setLink = (i, v) => change({ links: form.links.map((l, j) => (j === i ? v : l)) });

  const lack = missing(form);
  if (dProblem) lack.push('תאריך הפצה תקין');
  else if (!form.releaseDate) lack.push('תאריך הפצה');

  async function submit() {
    setBusy(true);
    setErr('');
    try {
      await save(form);
      await call('/release/submit', { id: idRef.current });
      go('/me');
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setConfirmDel(false);
    if (!idRef.current) return go('/me');
    try {
      await call('/release/delete', { id: idRef.current });
      go('/me');
    } catch (x) {
      setErr(x.message);
    }
  }

  const audioSrc = localAudio || (idRef.current && form.audioKey ? ownerAudioUrl(idRef.current) : '');

  return (
    <div className="min-h-screen bg-page">
      <Header right={<a href="#/me" className="btn btn-line btn-sm">לשירים שלי</a>} />
      <Page>
        {!loaded && !err && <Spinner />}
        {loaded && (
          <>
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <h1 className="display text-4xl">{routeId || idRef.current ? 'עריכת שיר' : 'שיר חדש'}</h1>
              <StatusChip status={meta.status} />
              <span className="text-sm text-muted" role="status">{saveState}</span>
            </div>
            <ErrorBox error={err} />
            {ro && <div className="mb-4 rounded-2xl bg-mint-soft px-4 py-3">השיר כבר אושר ולכן אי אפשר לשנות אותו. צריך תיקון? כתבו לנו.</div>}
            {meta.status === 'draft' && meta.adminNote && <div className="mb-4 rounded-2xl bg-bad-soft px-4 py-3"><b>הערה מהצוות:</b> {meta.adminNote}</div>}

            <fieldset disabled={ro} className="grid gap-x-8 lg:grid-cols-2">
              <div>
                <Field label="שם השיר"><input className="field" value={form.title} onChange={set('title')} maxLength={120} /></Field>
                <Field label="שם האמן/ית" hint="כך יופיע בפני השדרנים"><input className="field" value={form.artistName} onChange={set('artistName')} maxLength={120} /></Field>
                <Field label="סגנון">
                  <select className="field" value={form.genre} onChange={set('genre')}>
                    {GENRES.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
                  </select>
                </Field>
                <Field label="תאריך הפצה" hint="5 ימי עבודה לפחות מהיום, ולא בשישי או בשבת. השיר יישלח לתחנות בשבוע שלפני התאריך.">
                  <input className="field" type="date" dir="ltr" min={earliestRelease(meta.today)} value={form.releaseDate} onChange={set('releaseDate')} />
                  {dProblem && <span className="mt-1 block font-medium text-air" role="alert">{dProblem}</span>}
                  {form.releaseDate && !dProblem && <span className="mt-1 block font-medium text-mint">{niceDate(form.releaseDate)}</span>}
                </Field>

                <div className="card mb-4">
                  <Upload kind="audio" label="קובץ השיר" accept=".mp3,.wav,.m4a,.flac,audio/*" file={form.audioKey} ro={ro}
                    onDone={(key, f, dur) => {
                      setLocalAudio(URL.createObjectURL(f));
                      change({ audioKey: key, durationSec: dur || form.durationSec });
                    }}>
                    <p className="hint mb-1">MP3, WAV, M4A או FLAC · עד 60MB</p>
                    {form.audioKey && (
                      <>
                        {audioSrc ? <audio controls preload="metadata" src={audioSrc} /> : <p className="chip chip-mint">הקובץ הועלה</p>}
                        {form.durationSec > 0 && <p className="hint">אורך: {fmtDuration(form.durationSec)}</p>}
                      </>
                    )}
                  </Upload>
                </div>
                <div className="card mb-4">
                  <Upload kind="cover" label="תמונת עטיפה" accept=".jpg,.jpeg,.png,.webp,image/*" file={form.coverKey} ro={ro} onDone={(key) => change({ coverKey: key })}>
                    <p className="hint mb-2">ריבועית עדיפה · JPG, PNG או WEBP · עד 6MB</p>
                    {form.coverKey && <img src={coverUrl(form.coverKey)} alt="עטיפה" className="aspect-square w-40 rounded-2xl object-cover" />}
                  </Upload>
                </div>
              </div>

              <div>
                <Field label="קרדיטים" hint="כותב, מלחין, מפיק, נגנים…"><textarea className="field" value={form.credits} onChange={set('credits')} maxLength={1500} /></Field>
                <Field label="מילים"><textarea className="field" style={{ minHeight: '9rem' }} value={form.lyrics} onChange={set('lyrics')} maxLength={6000} /></Field>
                <Field label="הודעה לעיתונות" hint="כמה שורות על השיר ועל האמן – מופיע לשדרנים"><textarea className="field" value={form.press} onChange={set('press')} maxLength={4000} /></Field>
                <div className="mb-4">
                  <span className="label">קישורים (עד 6)</span>
                  {form.links.map((l, i) => (
                    <div key={i} className="mb-2 flex gap-2">
                      <input className="field" dir="ltr" placeholder="https://" value={l} onChange={(e) => setLink(i, e.target.value)} />
                      <button type="button" className="btn btn-line btn-sm" aria-label="הסרת קישור" onClick={() => change({ links: form.links.filter((_, j) => j !== i) })}>✕</button>
                    </div>
                  ))}
                  {form.links.length < 6 && !ro && <button type="button" className="btn btn-line btn-sm" onClick={() => change({ links: [...form.links, ''] })}>＋ הוספת קישור</button>}
                  <p className="hint">ספוטיפיי, יוטיוב, אינסטגרם וכו'</p>
                </div>
                <label className="card flex cursor-pointer items-start gap-3">
                  <input type="checkbox" className="mt-1 h-6 w-6 flex-none accent-[#d7263d]" checked={form.rightsOk} onChange={(e) => change({ rightsOk: e.target.checked })} />
                  <span className="font-medium">אני בעל/ת הזכויות בשיר או שיש לי אישור לשלוח אותו</span>
                </label>
              </div>
            </fieldset>

            {!ro && (
              <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_auto] lg:items-start">
                <div className="card">
                  <h3 className="mb-2 text-xl">{lack.length ? 'עוד כמה דברים לפני שליחה' : 'הכול מוכן לשליחה'}</h3>
                  <ul className="grid gap-1 sm:grid-cols-2">
                    {['שם השיר', 'שם האמן', 'קובץ השיר', 'תמונת עטיפה', 'אישור זכויות', 'תאריך הפצה'].map((x) => {
                      const bad = lack.includes(x) || (x === 'תאריך הפצה' && lack.includes('תאריך הפצה תקין'));
                      return <li key={x} className={bad ? 'font-medium' : 'text-muted'}>{bad ? '⬜' : '✅'} {x}</li>;
                    })}
                  </ul>
                </div>
                <div className="sticky-act lg:w-72">
                  {meta.status === 'pending' ? (
                    <p className="rounded-2xl bg-warn-soft px-4 py-3 text-center font-medium">נשלח לאישור. שינויים נשמרים אוטומטית.</p>
                  ) : (
                    <button className="btn btn-air btn-lg w-full" disabled={busy || lack.length > 0} onClick={submit}>
                      {busy ? 'שולח…' : 'שליחה לאישור'}
                    </button>
                  )}
                  <button type="button" className="btn btn-line btn-sm mt-2 w-full" onClick={() => setConfirmDel(true)}>מחיקת השיר</button>
                </div>
              </div>
            )}
          </>
        )}
        {confirmDel && <Confirm text="למחוק את השיר? אי אפשר לבטל." onYes={remove} onNo={() => setConfirmDel(false)} />}
      </Page>
    </div>
  );
}
