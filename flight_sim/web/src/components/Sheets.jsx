// החלונות שנפתחים בזמן טיסה: ששת האפקטים, הפסקה, וסוף טיסה
import { useEffect, useRef } from 'react';
import { EFFECTS } from '../three/stage.js';

function Sheet({ title, onClose, children, side }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div className={`absolute inset-0 z-30 flex ${side ? 'pointer-events-none items-end justify-start sm:items-stretch' : 'items-center justify-center bg-black/45 p-3'}`} style={{ touchAction: 'auto' }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-label={title} className={`pointer-events-auto max-h-full overflow-y-auto bg-card text-ink outline-none ${side ? 'w-full rounded-t-2xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:w-[340px] sm:rounded-none' : 'w-full max-w-md rounded-2xl p-5'}`}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold">{title}</h2>
          {onClose && <button type="button" className="min-h-11 rounded-lg px-3 font-semibold text-accent" onClick={onClose}>סגירה</button>}
        </div>
        {children}
      </div>
    </div>
  );
}

export function Switch({ on, onChange, name, note }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center gap-3 border-b border-line py-2 text-start">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-tight">{name}</span>
        {note && <span className="block text-[13px] leading-snug text-muted">{note}</span>}
      </span>
      <span className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors ${on ? 'justify-end bg-accent' : 'justify-start bg-line'}`}><span className="h-5 w-5 rounded-full bg-white" /></span>
    </button>
  );
}

export function EffectsSheet({ fx, setFx, onClose }) {
  const all = EFFECTS.every((e) => fx[e.id]);
  const none = EFFECTS.every((e) => !fx[e.id]);
  const put = (v) => setFx(Object.fromEntries(EFFECTS.map((e) => [e.id, v])));
  return (
    <Sheet title="לפני ואחרי" onClose={onClose} side>
      <div className="mb-2 grid grid-cols-2 gap-2">
        <button type="button" role="radio" aria-checked={none} className="pick min-h-12 font-semibold" onClick={() => put(false)}>לפני</button>
        <button type="button" role="radio" aria-checked={all} className="pick min-h-12 font-semibold" onClick={() => put(true)}>אחרי</button>
      </div>
      <div className="max-h-[38vh] overflow-y-auto sm:max-h-none">
        {EFFECTS.map((e, i) => <Switch key={e.id} on={fx[e.id]} onChange={(v) => setFx({ ...fx, [e.id]: v })} name={`${i + 1}. ${e.name}`} note={e.note} />)}
      </div>
    </Sheet>
  );
}

const QUALITY = [[null, 'אוטומטי'], [0, 'קל'], [1, 'רגיל'], [2, 'גבוה']];

export function PauseSheet({ set, change, onResume, onAgain, onHome }) {
  return (
    <Sheet title="הפסקה">
      <button type="button" className="go min-h-13 w-full text-lg" onClick={onResume}>להמשיך לטוס</button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="pick min-h-12 font-semibold" onClick={onAgain}>מהתחלה</button>
        <button type="button" className="pick min-h-12 font-semibold" onClick={onHome}>מקום או מטוס אחר</button>
      </div>
      <div className="mt-4">
        <Switch on={set.assist} onChange={(assist) => change({ assist })} name="עזרה בייצוב" note="המטוס מתיישר לבד ולא מתהפך. בלי עזרה אפשר לעשות לולאות וגלגולים" />
        <Switch on={set.invert} onChange={(invert) => change({ invert })} name="מקל כמו במטוס אמיתי" note="מושכים למטה והאף עולה" />
        <Switch on={!set.solid} onChange={(v) => change({ solid: !v })} name="בלי התרסקות" />
        <Switch on={set.sound} onChange={(sound) => change({ sound })} name="קול" />
        <Switch on={set.labels} onChange={(labels) => change({ labels })} name="שמות של מקומות" />
      </div>
      <div className="mt-3" role="radiogroup" aria-label="איכות הגרפיקה">
        <h3 className="mb-1.5 text-sm font-semibold text-muted">איכות הגרפיקה (מתחלפת בטיסה הבאה)</h3>
        <div className="grid grid-cols-4 gap-2">
          {QUALITY.map(([v, n]) => <button key={n} type="button" role="radio" aria-checked={set.quality === v} className="pick min-h-11 text-sm font-semibold" onClick={() => change({ quality: v })}>{n}</button>)}
        </div>
      </div>
      <p className="mt-4 hidden text-[13px] leading-relaxed text-muted lg:block">מקלדת: חצים להיגוי, Shift ו-Z לגז, רווח למבער, B לבלם, G לגלגלים, C למבט, Q ו-E להגה הכיוון, X ללפני ואחרי. גרירה בעכבר מסתכלת מסביב.</p>
    </Sheet>
  );
}

const END = {
  water: ['נגעת בים', 'גובה נמוך מדי מעל המים. כדאי להתחיל למשוך למעלה מוקדם יותר.'],
  ground: ['המטוס פגע בקרקע', 'כדי לנחות צריך מסלול או שטח ישר, גלגלים בחוץ וירידה עדינה.'],
  building: ['המטוס פגע בבניין', 'אפשר לכבות התרסקויות בהפסקה, ואז לעבור בין המגדלים בלי דאגה.'],
};
export function EndSheet({ why, onAgain, onHome }) {
  const [t, p] = END[why] || END.ground;
  return (
    <Sheet title={t}>
      <p className="mb-4 text-muted">{p}</p>
      <button type="button" className="go min-h-13 w-full text-lg" onClick={onAgain}>לטוס שוב</button>
      <button type="button" className="pick mt-2 min-h-12 w-full font-semibold" onClick={onHome}>מקום או מטוס אחר</button>
    </Sheet>
  );
}

export function LostSheet({ onHome }) {
  return (
    <Sheet title="הגרפיקה נעצרה">
      <p className="mb-4 text-muted">המכשיר התקשה עם הציור. אפשר לחזור ולבחור איכות "קל" בהפסקה.</p>
      <button type="button" className="go min-h-13 w-full text-lg" onClick={onHome}>חזרה למסך הראשי</button>
    </Sheet>
  );
}
