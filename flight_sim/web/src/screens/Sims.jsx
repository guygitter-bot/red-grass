import { useEffect, useEffectEvent, useState } from 'react';
import { SIMS } from '../lib/sims.js';

/** הלוגו: הגה שהוא גם מטוס (כמו public/icon.svg) */
const Mark = () => (
  <svg viewBox="70 70 372 372" aria-hidden="true">
    <circle cx="256" cy="256" r="166" fill="none" stroke="#fff" strokeWidth="40" />
    <path fill="#fff" d="M256 128c15 0 24 26 25 62l1 27 136 54v38l-137-20-6 84 34 24v30H203v-30l34-24-6-84-137 20v-38l136-54 1-27c1-36 10-62 25-62z" />
  </svg>
);

/** מסך הבחירה: כל סימולטור הוא חלון לעולם שלו. החלון שנלחץ נפתח עד שהוא ממלא את המסך */
export default function Sims({ onOpen }) {
  const [into, setInto] = useState(null);
  const open = useEffectEvent(() => onOpen(into));
  useEffect(() => {
    if (!into) return undefined;
    const t = setTimeout(() => open(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 520);
    return () => {
      clearTimeout(t);
    };
  }, [into]);
  return (
    <main className="sims" data-into={into || undefined}>
      <h1 className="display"><Mark />הסימולטור הגדול</h1>
      {SIMS.map((s) => (
        <button key={s.id} type="button" className="sim" data-on={into === s.id || undefined} onClick={() => !into && setInto(s.id)}>
          <img src={`img/${s.img}.webp`} alt="" style={{ objectPosition: s.focus }} />
          <span className="sim-text"><b className="display">{s.name}</b><small>{s.note}</small></span>
        </button>
      ))}
    </main>
  );
}
