// תפריט הרכבת: תמונה של הקו מאחור, ועליה המשימות או נסיעה חופשית
import { Fragment } from 'react';
import { LINES } from './lines.js';
import { MISSIONS, missionById } from './missions.js';
import { TRAINS } from './trains.js';
import { RIDES } from './store.js';

const MODES = [['mission', 'משימות'], ['free', 'נסיעה חופשית']];
const TIMES = [['morning', 'בוקר'], ['noon', 'צהריים'], ['sunset', 'שקיעה'], ['night', 'לילה']];
const Stars = ({ n }) => (n ? <span dir="ltr" className="text-sm" aria-label={`${n} כוכבים מתוך 3`}>{'★'.repeat(n)}{'☆'.repeat(3 - n)}</span> : null);
const Pick = ({ label, value, onChange, children }) => (
  <label>{label}<select value={value} onChange={(e) => onChange(e.target.value)}>{children}</select></label>
);

export default function RailMenu({ set, change, onBack, onDrive }) {
  const free = set.mode === 'free';
  const m = missionById(set.mission);
  const line = LINES[free ? set.line : m.line];
  const id = free ? set.line : m.line;
  return (
    <main className="home sea-menu rail-menu">
      <div className="home-art"><img key={id} src={`img/rail-${id}.webp`} alt="" className="rail-art" /></div>
      <header className="home-head">
        <button type="button" className="home-back" onClick={onBack}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" /></svg>סימולטורים</button>
        <div className="home-mode" role="radiogroup" aria-label="מה עושים">
          {MODES.map(([k, name]) => <button key={k} type="button" role="radio" aria-checked={set.mode === k} onClick={() => change({ mode: k })}>{name}</button>)}
        </div>
      </header>
      <section className="sea-panel">
        <h1 className="display">{free ? line.name : m.name}</h1>
        <p className="sea-note">
          {free ? line.stations.map((s, i) => <Fragment key={s[0]}>{i ? ' ← ' : ''}{s[1]}</Fragment>) : <>{m.text}. <Stars n={set.stars[m.id]} /></>}
        </p>
        {!free && (
          <div className="sea-lessons rail-list" role="radiogroup" aria-label="משימה">
            {MISSIONS.map((q) => <button key={q.id} type="button" role="radio" aria-checked={set.mission === q.id} onClick={() => change({ mission: q.id })}><span>{q.name}</span><Stars n={set.stars[q.id]} /></button>)}
          </div>
        )}
        {free && (
          <div className="home-opts sea-opts">
            <Pick label="קו" value={set.line} onChange={(v) => change({ line: v })}>{Object.entries(LINES).map(([k, l]) => <option key={k} value={k}>{l.name}</option>)}</Pick>
            <Pick label="רכבת" value={set.train} onChange={(train) => change({ train })}>{RIDES.map((k) => <option key={k} value={k}>{TRAINS[k].name}</option>)}</Pick>
            <Pick label="שעה" value={set.time} onChange={(time) => change({ time })}>{TIMES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</Pick>
          </div>
        )}
        <button type="button" className="go min-h-14 w-full text-xl" onClick={onDrive}>{free ? 'לצאת לדרך' : 'להתחיל'}</button>
      </section>
    </main>
  );
}
