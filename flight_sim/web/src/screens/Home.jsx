import { useEffect, useRef } from 'react';
import { PLANES, planeById } from '../lib/planes.js';
import { STARTS } from '../lib/places.js';
import { MISSIONS, missionById, missionsFor } from '../lib/missions.js';
import PlaneArt from '../components/PlaneArt.jsx';

const TIMES = [['morning', 'בוקר'], ['noon', 'צהריים'], ['sunset', 'שקיעה'], ['night', 'לילה']];
const WEATHER = [['clear', 'בהיר'], ['fair', 'קצת עננים'], ['heavy', 'מעונן']];
const FROM = [['air', 'באוויר'], ['ground', 'על המסלול']];

/** שורת כרטיסים עם תמונה: משימות או מקומות. הכרטיס שנבחר נגלל לתוך המסך */
function Cards({ label, items, value, onPick }) {
  const row = useRef(null);
  useEffect(() => {
    row.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [value]);
  return (
    <div ref={row} role="radiogroup" aria-label={label} className={`home-cards${items.length > 9 ? ' home-many' : ''}`}>
      {items.map((q) => (
        <button key={q.id} type="button" role="radio" aria-checked={value === q.id} className="home-card" onClick={() => onPick(q)}>
          <img src={`img/${q.img}.webp`} alt="" width="400" height="225" />
          <span>{q.name}</span>
          {q.stars > 0 && <b role="img" aria-label={`${q.stars} כוכבים`} className="home-stars">{'★'.repeat(q.stars)}</b>}
        </button>
      ))}
    </div>
  );
}

function Pick({ label, items, value, onPick }) {
  return (
    <label>
      {label}
      <select aria-label={label} value={value} onChange={(e) => onPick(e.target.value)}>
        {items.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );
}

export default function Home({ set, change, onBack, onFly }) {
  const planes = useRef(null);
  useEffect(() => {
    planes.current?.querySelector('[aria-checked="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [set.plane]);
  const plane = planeById(set.plane);
  const mission = missionById(set.mission);
  // משימה ומטוס תמיד מתאימים: בחירה באחד מחליפה את השני אם צריך
  const pickPlane = (p) => change({ plane: p.id, mission: mission && !mission.planes.includes(p.id) ? missionsFor(p.id)[0].id : set.mission });
  const pickMission = (m) => change({ mission: m.id, plane: m.planes.includes(set.plane) ? set.plane : m.planes[0] });
  return (
    <main className="home">
      <div className="home-art"><PlaneArt id={plane.id} /></div>
      <header className="home-head">
        <button type="button" className="home-back" onClick={onBack}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
          לתא הטייס
        </button>
        <div role="radiogroup" aria-label="סוג הטיסה" className="home-mode">
          <button type="button" role="radio" aria-checked={!mission} onClick={() => change({ mission: null })}>טיסה חופשית</button>
          <button type="button" role="radio" aria-checked={Boolean(mission)} onClick={() => !mission && change({ mission: missionsFor(set.plane)[0].id })}>משימות</button>
        </div>
      </header>
      <section className="home-plane" aria-label="המטוס או המסוק">
        <h1 className="display">{plane.kind} {plane.name}</h1>
        <p className="home-note">{plane.note}</p>
        <div ref={planes} role="radiogroup" aria-label="בחירת מטוס או מסוק" className="home-planes">
          {PLANES.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={plane.id === p.id} aria-label={`${p.kind} ${p.name}`} onClick={() => pickPlane(p)}>
              <img src={`img/${p.id}.webp`} alt="" width="320" height="180" />
              {p.name}
            </button>
          ))}
        </div>
      </section>
      {mission
        ? <Cards key="m" label="משימה" value={mission.id} onPick={pickMission} items={MISSIONS.map((m) => ({ ...m, img: `m-${m.id}`, stars: set.stars[m.id] || 0 }))} />
        : <Cards key="p" label="מאיפה טסים" value={set.place} onPick={(p) => change({ place: p.id })} items={STARTS.map((p) => ({ id: p.id, name: p.name, img: `p-${p.id}` }))} />}
      <div className="home-foot">
        {mission
          ? <p className="home-text">{mission.brief || `יוצאים מהשרוול בנתב״ג, מסיעים למסלול שהמגדל בוחר, ממריאים, עוברים סופת רעמים מעל הים ונוחתים ב${mission.city}. את ההסעה אפשר לדלג.`}</p>
          : (
            <div className="home-opts">
              <Pick label="שעה" items={TIMES} value={set.time} onPick={(time) => change({ time })} />
              <Pick label="מזג אוויר" items={WEATHER} value={set.weather} onPick={(weather) => change({ weather })} />
              <Pick label="מתחילים" items={FROM} value={set.ground ? 'ground' : 'air'} onPick={(v) => change({ ground: v === 'ground' })} />
            </div>
          )}
        <button type="button" className="go min-h-14 text-xl" onClick={onFly}>{mission ? 'לצאת למשימה' : 'להמריא'}</button>
      </div>
    </main>
  );
}
