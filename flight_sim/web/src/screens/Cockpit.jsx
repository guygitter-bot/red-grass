import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { planeById } from '../lib/planes.js';
import { STARTS } from '../lib/places.js';
import { MISSIONS, missionById } from '../lib/missions.js';

/** אופק מלאכותי, כמו במסך הטייס */
const Horizon = () => (
  <svg viewBox="0 0 150 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g transform="rotate(-9 75 50)">
      <path fill="#1c86d8" d="M-60-80h270V50H-60z" /><path fill="#8a5a34" d="M-60 50h270v130H-60z" />
      <path stroke="#fff" strokeWidth="1.2" d="M-60 50h270M62 36h26M67 43h16M67 57h16M62 64h26M67 29h16M62 22h26" />
    </g>
    <path stroke="#0a2038" strokeWidth="4" fill="none" d="M38 50h22l7 6M112 50H90l-7 6" /><path stroke="#fff" strokeWidth="1.8" fill="none" d="M38 50h22l7 6M112 50H90l-7 6" />
  </svg>
);
/** מסך מכ״ם עם מטרות */
const Radar = () => (
  <svg viewBox="0 0 150 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path fill="#06304f" d="M0 0h150v100H0z" />
    <g fill="none" stroke="#5fd39a" strokeWidth=".8" opacity=".75"><circle cx="75" cy="92" r="26" /><circle cx="75" cy="92" r="52" /><circle cx="75" cy="92" r="78" /><path d="M75 92 20 20M75 92l55-72M75 92V4" /></g>
    <path fill="#5fd39a" opacity=".22" d="M75 92 47 19a78 78 0 0 1 28-5z" />
    <g fill="#b9ffd9"><path d="m99 33 4 7h-8zM52 45l4 7h-8zM88 58l4 7h-8z" /></g><path fill="#fff" d="m75 84 5 11h-10z" />
  </svg>
);

/** הכניסה לסימולטור הטיסה: תא הטייס. שלושת המסכים שבלוח הם הכפתורים, ובלחיצה המבט נכנס לתוך המסך */
export default function Cockpit({ set, crashed, onOpen, onBack }) {
  const stage = useRef(null);
  const [into, setInto] = useState(null);
  const plane = planeById(set.plane);
  const mission = missionById(set.mission);
  const stars = MISSIONS.reduce((a, m) => a + (set.stars[m.id] || 0), 0);
  const open = useEffectEvent(() => onOpen(into.id));
  useEffect(() => {
    if (!into) return undefined;
    const t = setTimeout(() => open(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 620);
    return () => {
      clearTimeout(t);
    };
  }, [into]);
  const press = (id) => (e) => {
    if (into) return;
    const s = stage.current.getBoundingClientRect();
    const b = e.currentTarget.getBoundingClientRect();
    const k = Math.max(innerWidth / b.width, innerHeight / b.height);
    const x = b.left + b.width / 2;
    const y = b.top + b.height / 2;
    // המסך שנלחץ זז למרכז וגדל עד שהוא ממלא הכול
    setInto({ id, style: { transformOrigin: `${x - s.left}px ${y - s.top}px`, transform: `translate(${innerWidth / 2 - x}px, ${innerHeight / 2 - y}px) scale(${k})` } });
  };
  return (
    <main className="cock" data-into={into?.id}>
      <div className="cock-zoom" ref={stage} style={into?.style}>
        <picture>
          <source media="(orientation: portrait)" srcSet="img/cockpit-tall.webp" />
          <img src="img/cockpit-wide.webp" alt="" className="cock-img" />
        </picture>
        <h1 className="display" aria-label="מעל הארץ"><span>מעל</span><span>הארץ</span></h1>
        {/* קיצור סודי: לחיצה על המפרשית הקטנה שבים פותחת את סימולטור היאכטה */}
        <button type="button" className="cock-yacht" aria-label="מפרשית בים" onClick={press('sea')}>
          <svg viewBox="0 0 40 44" aria-hidden="true"><path fill="#fff" d="M21 3c5 9 8 18 9 28H21z" /><path fill="#e3eef6" d="M19 7c-4 9-8 17-12 24h12z" /><path fill="#fff" stroke="#0b2f50" strokeWidth=".8" d="M4 34h32l-5 6H9z" /></svg>
        </button>
        <button type="button" className="cock-screen cock-missions" onClick={press('missions')}>
          <Radar /><b>משימות</b><small>{stars ? `${stars} מתוך ${MISSIONS.length * 3} כוכבים` : `${MISSIONS.length} משימות מחכות`}</small>
        </button>
        <button type="button" className="cock-screen cock-go" onClick={press('go')}>
          <img src={`img/${plane.id}.webp`} alt="" /><b>להמריא</b><small>{plane.name}, {mission ? mission.name : STARTS.find((p) => p.id === set.place).name}</small>
        </button>
        <button type="button" className="cock-screen cock-free" onClick={press('free')}>
          <Horizon /><b>טיסה חופשית</b><small>{STARTS.length} מקומות בארץ</small>
        </button>
      </div>
      {!into && (
        <button type="button" className="cock-back" onClick={onBack}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
          כל הסימולטורים
        </button>
      )}
      {crashed && !into && <p className="cock-note">בפעם הקודמת הטעינה נעצרה באמצע, אז הפעם נפתח בגרפיקה קלה יותר.</p>}
    </main>
  );
}
