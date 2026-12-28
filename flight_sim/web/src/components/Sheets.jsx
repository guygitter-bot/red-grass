// החלונות שנפתחים בזמן טיסה: ששת האפקטים, הפסקה, וסוף טיסה
import { useEffect, useRef } from 'react';
import { EFFECTS } from '../three/stage.js';

export function Sheet({ title, onClose, children, side }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div className={`absolute inset-0 z-30 flex ${side ? 'pointer-events-none items-end justify-start sm:items-stretch' : 'items-center justify-center bg-black/45 p-3'}`} style={{ touchAction: 'auto' }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-label={title} className={`pointer-events-auto max-h-full overflow-y-auto bg-card text-ink outline-none ${side ? 'w-full rounded-t-2xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:w-[340px] sm:rounded-none' : 'w-full max-w-md rounded-2xl p-5'}`}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold">{title}</h2>
          {onClose && <button type="button" className="min-h-11 rounded-lg px-3 font-semibold text-link" onClick={onClose}>סגירה</button>}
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

export function PauseSheet({ heli, set, change, onResume, onAgain, onHome }) {
  return (
    <Sheet title="הפסקה">
      <button type="button" className="go min-h-13 w-full text-lg" onClick={onResume}>להמשיך לטוס</button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="pick min-h-12 font-semibold" onClick={onAgain}>מהתחלה</button>
        <button type="button" className="pick min-h-12 font-semibold" onClick={onHome}>למסך הפתיחה</button>
      </div>
      <div className="mt-4">
        <Switch on={set.assist} onChange={(assist) => change({ assist })} name="עזרה בייצוב" note={heli ? 'המסוק עולה לבד מעל גבעות, ונוגע בקרקע בעדינות' : 'המטוס מתיישר לבד ולא מתהפך. גלגול שלם עושים בכפתור. בלי עזרה אפשר גם לולאות'} />
        {!heli && <Switch on={set.invert} onChange={(invert) => change({ invert })} name="מקל כמו במטוס אמיתי" note="מושכים למטה והאף עולה" />}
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
      <p className="mt-4 hidden text-[13px] leading-relaxed text-muted lg:block">{heli ? 'מקלדת: חצים קדימה, אחורה ולפנות, Shift ו-Z לעלות ולרדת, B לריחוף במקום, C למבט, X ללפני ואחרי. במשימות: F תותח, T טיל, H רקטות, N נורים. גרירה בעכבר מסתכלת מסביב.' : 'מקלדת: חצים להיגוי, Shift ו-Z לגז, רווח למבער, B לבלם, G לגלגלים, J לגלגול שלם, K לנחיתה, C למבט, Q ו-E להגה הכיוון, X ללפני ואחרי. במשימות: F תותח או ריסוס, T טיל, H פצצה, ארגז או מים, N נורים, L לדילוג. גרירה בעכבר מסתכלת מסביב.'}</p>
    </Sheet>
  );
}

export function DoneSheet({ done, onAgain, onMenu }) {
  return (
    <Sheet title={done.title}>
      <p className="mb-3 text-4xl leading-none tracking-widest text-star" role="img" aria-label={`${done.stars} מתוך 3 כוכבים`}>{'★'.repeat(done.stars)}<span className="text-line">{'★'.repeat(3 - done.stars)}</span></p>
      <dl className="mb-4">
        {done.lines.map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-line py-2"><dt className="text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
      </dl>
      <button type="button" className="go min-h-13 w-full text-lg" onClick={onMenu}>לבחור משימה</button>
      <button type="button" className="pick mt-2 min-h-12 w-full font-semibold" onClick={onAgain}>שוב אותה משימה</button>
    </Sheet>
  );
}

const END = {
  shot: ['המטוס הופל', 'כשנשמע צפצוף מהיר – לזרוק נורים ולפנות חזק הצידה. טיסה נמוכה מסתירה מהטילים.'],
  missed: ['המשימה לא הושלמה', 'לא נורא. אפשר לנסות שוב, לאט יותר ועם יישור מוקדם.'],
  water: ['נגעת בים', 'גובה נמוך מדי מעל המים. כדאי להתחיל למשוך למעלה מוקדם יותר.'],
  ground: ['המטוס פגע בקרקע', 'כדי לנחות צריך מסלול או שטח ישר, גלגלים בחוץ וירידה עדינה. אפשר גם ללחוץ על "נחיתה".'],
  gear: ['נחיתה בלי גלגלים', 'הגלגלים לא היו בחוץ בזמן הנגיעה. אפשר ללחוץ על "נחיתה", והמטוס ינחת לבד.'],
  sink: ['נגיעה חזקה מדי', 'המטוס ירד מהר מדי. להתיישר מעל המסלול, להוריד גז ולתת לו להתיישב לבד. אפשר גם ללחוץ על "נחיתה".'],
  bank: ['הכנף נגעה בקרקע', 'המטוס היה מוטה הצידה בזמן הנגיעה. כדאי להתיישר קודם.'],
  nose: ['המטוס פגע עם האף', 'לפני הנגיעה צריך ליישר את האף, ואז לתת למטוס לשקוע לאט.'],
  rough: ['אין כאן איפה לנחות', 'נוחתים על מסלול או בשדה ישר. הכפתור "נחיתה" לוקח למסלול הקרוב.'],
  off: ['ירדת מהמסלול', 'המטוס התגלגל לשטח לא ישר. לבלום מוקדם יותר, ולהישאר באמצע המסלול.'],
  building: ['המטוס פגע בבניין', 'אפשר לכבות התרסקויות בהפסקה, ואז לעבור בין המגדלים בלי דאגה.'],
};
const END_HELI = {
  shot: ['המסוק הופל', 'להישאר נמוך, מאחורי גבעות או קרוב למים, ולא לעמוד במקום. כשמצפצף – לזרוק נורים.'],
  water: ['המסוק נגע במים', 'מעל הים הידית לא עוצרת לבד. להרים אותה מעט כשמתקרבים למים.'],
  hull: ['פגיעה בצד האונייה', 'קודם לעלות מעל הסיפון, ורק אז להתקרב ולרדת עליו.'],
  fast: ['נחיתה מהירה מדי', 'לפני הנגיעה לעצור באוויר: הכפתור "ריחוף" עושה את זה לבד.'],
  sink: ['ירידה מהירה מדי', 'להוריד את הידית השמאלית רק קצת כשקרובים לקרקע.'],
  building: ['המסוק פגע במבנה', 'להאט ליד מבנים. הכפתור "ריחוף" עוצר את המסוק במקום.'],
  ground: ['המסוק פגע בקרקע', 'לעצור באוויר עם "ריחוף", ואז להוריד לאט את הידית השמאלית.'],
};
export function EndSheet({ why, heli, onAgain, onHome }) {
  const [t, p] = heli ? END_HELI[why] || END_HELI.ground : END[why] || END.ground;
  return (
    <Sheet title={t}>
      <p className="mb-4 text-muted">{p}</p>
      <button type="button" className="go min-h-13 w-full text-lg" onClick={onAgain}>לטוס שוב</button>
      <button type="button" className="pick mt-2 min-h-12 w-full font-semibold" onClick={onHome}>למסך הפתיחה</button>
    </Sheet>
  );
}

export function LostSheet({ onHome }) {
  return (
    <Sheet title="הגרפיקה נעצרה">
      <p className="mb-4 text-muted">המכשיר התקשה עם הציור. אפשר לחזור ולבחור איכות "קל" בהפסקה.</p>
      <button type="button" className="go min-h-13 w-full text-lg" onClick={onHome}>חזרה לתא הטייס</button>
    </Sheet>
  );
}
