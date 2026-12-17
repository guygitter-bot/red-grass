// לוק חדש (או עריכה של לוק קיים, editId):
//   1. תמונה  2. עריכה קצרה (סיבוב / היפוך, והורדת הטלפון מהיד)  3. פרטים (מה לבשתי, הערות, מחמאות)  4. הפריטים לקטלוג
import { useEffect, useRef, useState } from 'react';
import Photo from '../components/Photo';
import Icon from '../components/Icon';
import { Wrap, ErrorNote, Field } from '../components/ui';
import { api, photoUrl, rememberPhoto } from '../lib/api';
import { fileToImage, normalize, transform, dataUrl, urlToImage } from '../lib/image';
import { CATEGORIES, SEASONS } from '../lib/model';
import { newId, today, categoryLabel } from '../lib/closet';

const STEPS = [['photo', 'תמונה'], ['edit', 'עריכה'], ['details', 'פרטים'], ['items', 'פריטים']];
const OCCASIONS = ['יום יום', 'עבודה', 'ערב בחוץ', 'אירוע', 'דייט', 'סופ״ש', 'ספורט', 'חופשה'];
const POSES = [['pockets', 'ידיים בכיסים'], ['sides', 'ידיים לצידי הגוף']];

function Steps({ step, editing }) {
  const list = editing ? STEPS.slice(2) : STEPS;
  const at = list.findIndex(([k]) => k === step);
  return (
    <ol className="flex border-b border-line text-[0.8125rem]">
      {list.map(([k, l], i) => (
        <li key={k} className={`flex-1 border-b-2 py-3 text-center num ${i === at ? 'border-ink font-medium' : 'border-transparent text-muted'}`} aria-current={i === at ? 'step' : undefined}>
          <span className="me-1">{i + 1}</span>{l}
        </li>
      ))}
    </ol>
  );
}

// שלב 1: בחירת תמונה
function PickPhoto({ onPick }) {
  const camera = useRef(null);
  const gallery = useRef(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  async function take(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onPick(await fileToImage(file));
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto max-w-xl py-10 text-center lg:py-20">
      <h1 className="display text-[3.5rem] lg:text-[5rem]">מה לבשת היום?</h1>
      <p className="mt-3 text-muted">צילום מראה רגיל, עם הטלפון ביד. את הטלפון נוריד בשלב הבא.</p>
      <div className="mt-10 grid gap-3 sm:grid-cols-2">
        <button type="button" className="btn btn-primary min-h-14" onClick={() => camera.current?.click()} disabled={busy}><Icon name="camera" size={20} />לצלם עכשיו</button>
        <button type="button" className="btn btn-ghost min-h-14" onClick={() => gallery.current?.click()} disabled={busy}><Icon name="image" size={20} />מהגלריה</button>
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={take} />
      <input ref={gallery} type="file" accept="image/*" className="hidden" onChange={take} />
      {busy && <p className="mt-6 text-muted">מכינים את התמונה…</p>}
      <ErrorNote error={error} className="mt-6 text-start" />
    </div>
  );
}

// שלב 2: עריכה קצרה
function EditPhoto({ original, onDone, onBack }) {
  const [view, setView] = useState({ turns: 0, flip: false });
  const [base, setBase] = useState(original);
  const [pose, setPose] = useState('pockets');
  const [fixed, setFixed] = useState(null);
  const [showBefore, setShowBefore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    if (!view.turns && !view.flip) setBase(original);
    else transform(original, view).then((im) => { if (alive) setBase(im); }, setError);
    return () => { alive = false; };
  }, [original, view]);

  // what: pose (הורדת הטלפון, מהתמונה המקורית) או 'background' (הורדת רקע, מהתמונה המוצגת כרגע)
  async function fix(what = pose) {
    setBusy(true);
    setError(null);
    try {
      const src = what === 'background' && fixed ? fixed : base;
      const { image } = await api('fix', { image: { media_type: src.media_type, data: src.data }, pose: what });
      setFixed(await normalize(image));
      setShowBefore(false);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  const shown = fixed && !showBefore ? fixed : base;
  return (
    <div className="grid gap-8 py-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-14 lg:py-10">
      <div className="relative mx-auto w-full max-w-md lg:max-w-none">
        <div className="relative">
          <Photo key={fixed && !showBefore ? 'after' : 'before'} src={dataUrl(shown)} alt="התמונה" className={fixed && !showBefore ? 'reveal' : ''} eager />
          {busy && (
            <div className="loading-sheen absolute inset-0 grid place-items-end opacity-90">
              <p className="w-full bg-page/90 px-4 py-3 text-center text-[0.9375rem]">מכינים את התמונה… עד דקה</p>
            </div>
          )}
        </div>
        {fixed && (
          <div className="mt-3 flex justify-center gap-2">
            <button type="button" className="chip" aria-pressed={showBefore} onClick={() => setShowBefore(true)}>לפני</button>
            <button type="button" className="chip" aria-pressed={!showBefore} onClick={() => setShowBefore(false)}>אחרי</button>
          </div>
        )}
      </div>

      <div className="min-w-0 lg:pt-4">
        <h1 className="display text-[3rem] lg:text-[4rem]">עריכה קצרה</h1>
        {!fixed && (
          <div className="mt-6 flex gap-3">
            <button type="button" className="btn btn-ghost flex-1" onClick={() => setView({ ...view, turns: view.turns + 1 })}><Icon name="rotate" size={18} />סיבוב</button>
            <button type="button" className="btn btn-ghost flex-1" onClick={() => setView({ ...view, flip: !view.flip })}><Icon name="flip" size={18} />היפוך מראה</button>
          </div>
        )}

        <section className="mt-8 border-t border-line pt-6">
          <h2 className="text-lg font-medium">להוריד את הטלפון מהיד</h2>
          <p className="mt-1 text-[0.9375rem] text-muted">התמונה תיראה כאילו מישהו צילם אותך. הבגדים נשארים בדיוק כמו שהם.</p>
          <div className="mt-5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="איפה הידיים">
            {POSES.map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={pose === k} className="chip py-3 text-center aria-checked:border-ink aria-checked:bg-primary aria-checked:text-primary-ink" onClick={() => setPose(k)}>{l}</button>
            ))}
          </div>
          <button type="button" className="btn btn-primary mt-4 w-full" onClick={() => fix(pose)} disabled={busy}>
            <Icon name="sparkle" size={18} />{fixed ? 'לנסות שוב' : 'לתקן את התמונה'}
          </button>
          <ErrorNote error={error} className="mt-4" />
        </section>

        <section className="mt-8 border-t border-line pt-6">
          <h2 className="text-lg font-medium">להוריד רקע</h2>
          <p className="mt-1 text-[0.9375rem] text-muted">הרקע מוחלף ברקע אחיד בהיר. האדם והבגדים נשארים בדיוק כמו שהם.</p>
          <button type="button" className="btn btn-ghost mt-4 w-full" onClick={() => fix('background')} disabled={busy}>
            <Icon name="sparkle" size={18} />להוריד רקע
          </button>
        </section>

        <div className="mt-8 flex flex-col gap-3 border-t border-line pt-6">
          {fixed && <button type="button" className="btn btn-primary" onClick={() => onDone(fixed)} disabled={busy}>להמשיך עם התמונה המתוקנת</button>}
          <button type="button" className={fixed ? 'btn btn-ghost' : 'btn btn-ghost'} onClick={() => onDone(base)} disabled={busy}>
            {fixed ? 'להשתמש בתמונה המקורית' : 'לדלג – התמונה טובה כמו שהיא'}
          </button>
          <button type="button" className="text-[0.875rem] text-muted underline underline-offset-4 hover:text-ink" onClick={onBack} disabled={busy}>לבחור תמונה אחרת</button>
        </div>
      </div>
    </div>
  );
}

// שלב 3: פרטים
function Details({ draft, setDraft }) {
  const set = (k) => (e) => setDraft({ ...draft, [k]: e.target.value });
  const comps = draft.compliments;
  const setComp = (i, k, v) => setDraft({ ...draft, compliments: comps.map((c, n) => (n === i ? { ...c, [k]: v } : c)) });
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-6">
        <Field label="תאריך"><input className="field num" type="date" value={draft.date} max={today()} onChange={set('date')} /></Field>
        <Field label="לאן"><input className="field" value={draft.occasion} onChange={set('occasion')} maxLength={60} placeholder="עבודה, חתונה…" /></Field>
      </div>
      <div className="no-scrollbar -mt-4 flex gap-2 overflow-x-auto">
        {OCCASIONS.map((o) => <button key={o} type="button" className="chip" aria-pressed={draft.occasion === o} onClick={() => setDraft({ ...draft, occasion: o })}>{o}</button>)}
      </div>
      <Field label="עונה">
        <div className="flex flex-wrap gap-2">
          {SEASONS.map(([k, label]) => <button key={k} type="button" className="chip" aria-pressed={draft.season === k} onClick={() => setDraft({ ...draft, season: draft.season === k ? '' : k })}>{label}</button>)}
        </div>
      </Field>
      <Field label="מה לבשתי" hint="כמה שיותר פרטים עוזרים: סוג, צבע, מותג. מה שלא רואים בתמונה (שעון, גרביים) – לכתוב כאן.">
        <textarea className="field" value={draft.wore} onChange={set('wore')} maxLength={1500} placeholder="ג׳ינס סטרייט כהה של ליוויס, חולצה לבנה מכופתרת, סניקרס לבנות, שעון כסוף" />
      </Field>
      <Field label="הערות">
        <textarea className="field" value={draft.notes} onChange={set('notes')} maxLength={1000} placeholder="היה חם מדי, החולצה התקמטה, לשלב עם ז׳קט בפעם הבאה…" />
      </Field>

      <section className="border-t border-line pt-6">
        <p className="text-lg font-medium">קיבלתי מחמאות?</p>
        <div className="mt-4 flex gap-2">
          <button type="button" className="chip" aria-pressed={comps.length === 0} onClick={() => setDraft({ ...draft, compliments: [] })}>לא הפעם</button>
          <button type="button" className="chip" aria-pressed={comps.length > 0} onClick={() => comps.length || setDraft({ ...draft, compliments: [{ text: '', from: '' }] })}>
            <span className="inline-flex items-center gap-1.5"><Icon name="heart" size={14} filled={comps.length > 0} />כן!</span>
          </button>
        </div>
        {comps.map((c, i) => (
          <div key={i} className="mt-5 grid grid-cols-[1fr_auto] items-end gap-x-3 gap-y-3 sm:grid-cols-[2fr_1fr_auto]">
            <input className="field col-span-2 sm:col-span-1" value={c.text} onChange={(e) => setComp(i, 'text', e.target.value)} placeholder="מה אמרו? (״איזה מעיל!״)" maxLength={300} aria-label="המחמאה" />
            <input className="field" value={c.from} onChange={(e) => setComp(i, 'from', e.target.value)} placeholder="מי אמר" maxLength={60} aria-label="מי אמר" />
            <button type="button" className="p-2 text-muted hover:text-ink" onClick={() => setDraft({ ...draft, compliments: comps.filter((_, n) => n !== i) })} aria-label="להסיר את המחמאה"><Icon name="close" size={18} /></button>
          </div>
        ))}
        {comps.length > 0 && (
          <button type="button" className="mt-4 inline-flex items-center gap-1 text-[0.9375rem] underline underline-offset-4" onClick={() => setDraft({ ...draft, compliments: [...comps, { text: '', from: '' }] })}>
            <Icon name="plus" size={16} />עוד מחמאה
          </button>
        )}
      </section>
    </div>
  );
}

// שלב 4: הפריטים – מה Claude זיהה, ואפשר לתקן לפני שזה נכנס לארון
function ItemRows({ rows, setRows, items, photo }) {
  const [pick, setPick] = useState('');
  const set = (key, k, v) => setRows(rows.map((r) => (r.key === key ? { ...r, [k]: v } : r)));
  const inLook = new Set(rows.map((r) => r.id));
  const available = items.filter((i) => !inLook.has(i.id));
  return (
    <div>
      <ul className="divide-y divide-line border-y border-line">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[4.5rem_1fr_auto] gap-4 py-4">
            <Photo {...photo} box={r.box} alt="" />
            {r.existing ? (
              <div className="self-center">
                <p className="font-medium">{r.name}</p>
                <p className="mt-0.5 text-[0.8125rem] text-muted">{categoryLabel(r.category)}{r.color ? ` · ${r.color}` : ''}</p>
                <p className="mt-2 inline-flex items-center gap-1 border border-line px-2 py-0.5 text-xs"><Icon name="check" size={12} />כבר בארון</p>
                {r.suggested && (
                  <button type="button" className="ms-2 text-xs text-muted underline underline-offset-2 hover:text-ink" onClick={() => setRows(rows.map((x) => (x.key === r.key ? { ...x, existing: false, suggested: false, id: newId() } : x)))}>
                    זה פריט אחר
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <input className="field py-1.5 font-medium" value={r.name} onChange={(e) => set(r.key, 'name', e.target.value)} placeholder="שם הפריט" maxLength={60} aria-label="שם הפריט" />
                <div className="grid grid-cols-2 gap-3">
                  <select className="field py-1.5 text-[0.875rem]" value={r.category} onChange={(e) => set(r.key, 'category', e.target.value)} aria-label="קטגוריה">
                    {CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                  <input className="field py-1.5 text-[0.875rem]" value={r.color} onChange={(e) => set(r.key, 'color', e.target.value)} placeholder="צבע" maxLength={30} aria-label="צבע" />
                </div>
                <p className="text-xs text-muted">חדש בארון</p>
              </div>
            )}
            <button type="button" className="self-start p-2 text-muted hover:text-ink" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} aria-label={`להסיר את ${r.name || 'הפריט'}`}><Icon name="close" size={18} /></button>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-end gap-3">
        <button type="button" className="btn btn-ghost min-h-10 px-4 text-[0.875rem]" onClick={() => setRows([...rows, { key: newId(), id: newId(), name: '', category: 'tops', color: '', brand: '', box: null, existing: false }])}>
          <Icon name="plus" size={16} />פריט חדש
        </button>
        {available.length > 0 && (
          <select className="field w-auto min-w-48 flex-1 py-2 text-[0.875rem]" value={pick} aria-label="להוסיף פריט מהארון"
            onChange={(e) => {
              const it = items.find((i) => i.id === e.target.value);
              if (it) setRows([...rows, { key: newId(), id: it.id, name: it.name, category: it.category, color: it.color, brand: it.brand, box: null, existing: true }]);
              setPick('');
            }}>
            <option value="">+ להוסיף פריט מהארון…</option>
            {available.map((i) => <option key={i.id} value={i.id}>{i.name}{i.color ? ` · ${i.color}` : ''}</option>)}
          </select>
        )}
      </div>
    </div>
  );
}

export default function NewLook({ editId, items, outfits, reload }) {
  const old = editId ? outfits.find((o) => o.id === editId) : null;
  const [step, setStep] = useState(editId ? 'details' : 'photo');
  const [original, setOriginal] = useState(null);
  const [finalImage, setFinalImage] = useState(null);
  const [draft, setDraft] = useState(() => ({
    id: old?.id || newId(),
    date: old?.date || today(),
    occasion: old?.occasion || '',
    season: old?.season || '',
    wore: old?.wore || '',
    notes: old?.notes || '',
    compliments: old?.compliments || [],
  }));
  const [rows, setRows] = useState(() => (old ? old.itemIds.map((id) => items.find((i) => i.id === id)).filter(Boolean)
    .map((i) => ({ key: i.id, id: i.id, name: i.name, category: i.category, color: i.color, brand: i.brand, box: old.boxes[i.id] || null, existing: true })) : []));
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(null);

  if (editId && !old) return <Wrap className="py-24 text-center text-muted">טוען…</Wrap>;

  const photo = finalImage ? { src: dataUrl(finalImage) } : { outfitId: old?.photo ? old.id : '' };

  async function analyze() {
    setBusy('analyze');
    setError(null);
    try {
      const image = finalImage || (old?.photo ? await urlToImage(await photoUrl(old.id)) : null);
      if (!image) {
        setStep('items');
        return;
      }
      const text = [draft.occasion && `(${draft.occasion})`, draft.wore].filter(Boolean).join(' ');
      const res = await api('analyze', { image: { media_type: image.media_type, data: image.data }, text });
      const known = new Set(rows.map((r) => r.id));
      const fresh = res.items
        .filter((it) => !it.matchId || !known.has(it.matchId))
        .map((it) => {
          const ex = it.matchId && items.find((i) => i.id === it.matchId);
          return ex
            ? { key: newId(), id: ex.id, name: ex.name, category: ex.category, color: ex.color, brand: ex.brand, box: it.box, existing: true, suggested: true }
            : { key: newId(), id: newId(), name: it.name, category: it.category, color: it.color, brand: it.brand, box: it.box, existing: false };
        });
      // בעריכה: שומרים את מה שכבר היה, ומוסיפים רק מה שחדש
      setRows(old ? [...rows, ...fresh.filter((f) => !f.existing || !known.has(f.id))] : fresh);
      setStep('items');
    } catch (err) {
      setError(err);
      setStep('items');
    } finally {
      setBusy('');
    }
  }

  async function save() {
    setBusy('save');
    setError(null);
    try {
      const keep = rows.filter((r) => r.existing || r.name.trim());
      const outfit = {
        ...draft,
        compliments: draft.compliments.filter((c) => c.text.trim() || c.from.trim()),
        itemIds: keep.map((r) => r.id),
        boxes: Object.fromEntries(keep.filter((r) => r.box).map((r) => [r.id, r.box])),
      };
      const newItems = keep.filter((r) => !r.existing).map(({ id, name, category, color, brand }) => ({ id, name: name.trim(), category, color, brand }));
      await api('outfit', { outfit, items: newItems, image: finalImage ? { media_type: finalImage.media_type, data: finalImage.data } : undefined });
      if (finalImage) rememberPhoto(outfit.id, dataUrl(finalImage));
      await reload();
      window.location.hash = `#/look/${outfit.id}`;
    } catch (err) {
      setError(err);
      setBusy('');
    }
  }

  return (
    <>
      <Wrap className="sticky top-14 z-20 bg-page lg:top-[4.5rem]"><Steps step={step} editing={!!editId} /></Wrap>
      <Wrap>
        {step === 'photo' && <PickPhoto onPick={(im) => { setOriginal(im); setStep('edit'); }} />}
        {step === 'edit' && original && (
          <EditPhoto original={original} onBack={() => setStep('photo')} onDone={(im) => { setFinalImage(im); setStep('details'); }} />
        )}
        {(step === 'details' || step === 'items') && (
          <div className="grid gap-8 py-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:py-10">
            <div className="mx-auto w-full max-w-xs lg:sticky lg:top-40 lg:max-w-none lg:self-start">
              <Photo {...photo} alt="הלוק" eager />
            </div>
            <div className="min-w-0">
              {step === 'details' ? (
                <>
                  <h1 className="display mb-8 text-[3rem] lg:text-[4rem]">{editId ? 'עריכת לוק' : 'פרטי הלוק'}</h1>
                  <Details draft={draft} setDraft={setDraft} />
                  <ErrorNote error={error} className="mt-6" />
                  <div className="mt-10 flex flex-col gap-3 border-t border-line pt-6">
                    {editId && (
                      <button type="button" className="btn btn-primary" onClick={save} disabled={!!busy}>
                        <Icon name="check" size={18} />{busy === 'save' ? 'שומרים…' : 'לשמור את השינויים'}
                      </button>
                    )}
                    {editId && <button type="button" className="btn btn-ghost" onClick={() => setStep('items')} disabled={!!busy}>לעריכת הפריטים</button>}
                    <button type="button" className={editId ? 'text-[0.875rem] text-muted underline underline-offset-4 hover:text-ink' : 'btn btn-primary'} onClick={analyze} disabled={!!busy}>
                      {!editId && <Icon name="sparkle" size={18} />}{busy === 'analyze' ? 'הסטייליסט מזהה את הבגדים…' : editId ? 'לזהות שוב את הבגדים בתמונה' : 'לזהות את הבגדים'}
                    </button>
                    {!editId && <button type="button" className="text-[0.875rem] text-muted underline underline-offset-4 hover:text-ink" onClick={() => setStep('items')} disabled={!!busy}>לרשום את הפריטים לבד</button>}
                  </div>
                </>
              ) : (
                <>
                  <h1 className="display text-[3rem] lg:text-[4rem]">מה נכנס לארון</h1>
                  <p className="mb-6 mt-2 text-muted">{rows.length ? 'אפשר לתקן שם, קטגוריה וצבע, או להסיר. פריט שכבר בארון לא ייכנס פעמיים.' : 'עוד אין פריטים. אפשר להוסיף חדש או לבחור מהארון.'}</p>
                  <ErrorNote error={error} className="mb-6" />
                  <ItemRows rows={rows} setRows={setRows} items={items} photo={photo} />
                  <div className="mt-10 flex flex-col gap-3 border-t border-line pt-6 sm:flex-row">
                    <button type="button" className="btn btn-primary flex-1" onClick={save} disabled={!!busy}>
                      <Icon name="check" size={18} />{busy === 'save' ? 'שומרים…' : 'לשמור את הלוק'}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setStep('details')} disabled={!!busy}>חזרה לפרטים</button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </Wrap>
    </>
  );
}
