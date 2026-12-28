// תפריט ההפלגה: מפת ים שממלאת את המסך, עם הדרך מהנמל לנמל
import { useEffect, useMemo, useState } from 'react';
import { HOME, WORLD, howLong, portById, route } from './ports.js';
import { LESSONS, WX } from './voyage.js';
import { frame, inside, project } from './chart.js';
import { Switch } from '../components/Sheets.jsx';

const MODES = [['trip', 'הפלגה'], ['lesson', 'שיעורים'], ['free', 'שייט חופשי']];
const TIMES = [['morning', 'בוקר'], ['noon', 'צהריים'], ['sunset', 'שקיעה'], ['night', 'לילה']];
const nf = new Intl.NumberFormat('he-IL');
const Stars = ({ n }) => (n ? <span dir="ltr" className="text-sm" aria-label={`${n} כוכבים מתוך 3`}>{'★'.repeat(n)}{'☆'.repeat(3 - n)}</span> : null);

function Chart({ set, rt, change }) {
  const [maps, setMaps] = useState(null);
  useEffect(() => {
    let off = false;
    fetch('world/coast.json').then((r) => r.json()).then((m) => {
      if (!off) setMaps(m);
    }).catch(() => {});
    return () => {
      off = true;
    };
  }, []);
  const trip = set.mode === 'trip';
  const f = useMemo(() => maps && frame(maps, trip ? rt.pts : HOME.filter((p) => p.id !== 'eilat').map((p) => [p.lat, p.lon])), [maps, rt, trip]);
  if (!f) return <div className="sea-map" />;
  const { m, u, view } = f;
  const show = (p) => p.id === set.from || (trip && p.id === set.to);
  // הנבחרים אחרונים, כדי שיהיו מעל השכנים
  const seen = [...HOME, ...WORLD].filter((p) => inside(m, [p.lat, p.lon])).sort((a, b) => show(a) - show(b));
  return (
    <div className="sea-map">
      <svg viewBox={view.join(' ')} aria-hidden="true">
        {m === maps.near && <path d={`M-3000-3000H4000V4000H0V${m.h}H${m.w}V0H-3000Z`} fill="#d5e8f6" />}
        <path d={m.d} fill="#d5e8f6" />
        {trip && <path d={`M${f.xy.map((p) => p.join(' ')).join('L')}`} fill="none" stroke="#fff" strokeWidth={u * 0.9} strokeDasharray={`${u * 2.4} ${u * 1.8}`} strokeLinejoin="round" strokeLinecap="round" />}
        {seen.map((p) => {
          const [x, y] = project(m, [p.lat, p.lon]);
          const on = show(p);
          const left = x > view[0] + view[2] / 2;
          return (
            <g key={p.id} transform={`translate(${x} ${y}) scale(${u})`} onClick={() => change(HOME.includes(p) ? { from: p.id } : { to: p.id, mode: 'trip' })}>
              <circle r="4.5" fill="transparent" /><circle r={on ? 2.3 : 1.1} fill={on ? '#fff' : '#0b63b4'} stroke={on ? '#0b2f50' : '#fff'} strokeWidth={on ? 1 : 0.4} />
              {on && <text x={left ? -4 : 4} y="-3.4" textAnchor={left ? 'start' : 'end'} fontSize="6.4" fontWeight="700" fill="#fff" stroke="#07365e" strokeWidth="1.8" paintOrder="stroke" style={{ direction: 'rtl' }}>{p.name}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const Pick = ({ label, value, onChange, children }) => (
  <label>{label}<select value={value} onChange={(e) => onChange(e.target.value)}>{children}</select></label>
);

export default function SeaMenu({ set, change, onBack, onSail }) {
  const { mode } = set;
  const rt = useMemo(() => route(set.from, set.to), [set.from, set.to]);
  const to = portById(set.to);
  const L = LESSONS.find((l) => l.id === set.lesson);
  const done = Object.keys(set.ports).length;
  return (
    <main className="home sea-menu">
      <Chart set={set} rt={rt} change={change} />
      <header className="home-head">
        <button type="button" className="home-back" onClick={onBack}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" /></svg>לתא הטייס</button>
        <div className="home-mode" role="radiogroup" aria-label="מה עושים">
          {MODES.map(([id, name]) => <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => change({ mode: id })}>{name}</button>)}
        </div>
      </header>
      <section className="sea-panel">
        <h1 className="display">{mode === 'trip' ? <>{portById(set.from).name} <br />{to.name}</> : mode === 'lesson' ? L.name : `סביב ${portById(set.from).name}`}</h1>
        <p className="sea-note">
          {mode === 'trip' && <>{nf.format(rt.nm)} מייל ימי, {howLong(rt.nm)} בים. במשחק זה כמה דקות{rt.suez ? '. הדרך עוברת בתעלת סואץ' : ''}. <Stars n={set.ports[set.to]} /></>}
          {mode === 'lesson' && <>{L.text}. <Stars n={set.lessons[set.lesson]} /></>}
          {mode === 'free' && 'יוצאים מהמעגן ומפליגים לאן שרוצים, בלי משימות. אפשר לחזור ולעגון'}
        </p>
        {mode === 'lesson' && (
          <div className="sea-lessons" role="radiogroup" aria-label="שיעור">
            {LESSONS.map((l, i) => <button key={l.id} type="button" role="radio" aria-checked={set.lesson === l.id} onClick={() => change({ lesson: l.id })}><b>{i + 1}</b><span>{l.name}</span><Stars n={set.lessons[l.id]} /></button>)}
          </div>
        )}
        <div className="home-opts sea-opts">
          <Pick label="יוצאים מ" value={set.from} onChange={(from) => change({ from })}>{HOME.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Pick>
          {mode === 'trip' && (
            <Pick label={`מפליגים אל${done ? ` (עגנתם ב־${done})` : ''}`} value={set.to} onChange={(v) => change({ to: v })}>
              <optgroup label="בעולם">{WORLD.map((p) => <option key={p.id} value={p.id}>{p.name}{p.country !== p.name ? `, ${p.country}` : ''}</option>)}</optgroup>
              <optgroup label="בארץ">{HOME.filter((p) => p.id !== set.from).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
            </Pick>
          )}
          {mode !== 'lesson' && <Pick label="ים" value={set.wx} onChange={(wx) => change({ wx })}>{WX.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</Pick>}
          <Pick label="שעה" value={set.time} onChange={(time) => change({ time })}>{TIMES.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</Pick>
        </div>
        <div className="sea-easy"><Switch on={set.easy} onChange={(easy) => change({ easy })} name="עזרה בעגינה" note="הרוח חלשה יותר על היאכטה כשמתקרבים לרציף" /></div>
        <button type="button" className="go min-h-14 w-full text-xl" onClick={onSail}>{mode === 'lesson' ? 'להתחיל' : 'להפליג'}</button>
      </section>
    </main>
  );
}
