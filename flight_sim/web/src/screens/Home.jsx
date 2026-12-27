import { useMemo } from 'react';
import { PLANES } from '../lib/planes.js';
import { STARTS } from '../lib/places.js';
import { MISSIONS, missionById, missionsFor } from '../lib/missions.js';
import { toXZ } from '../lib/geo.js';

// גבולות המפה (public/world/world.json → base)
const MAP = { x0: -75851, z0: -210710, w: 189440, h: 460000 };
const TIMES = [['morning', 'בוקר'], ['noon', 'צהריים'], ['sunset', 'שקיעה'], ['night', 'לילה']];
const WEATHER = [['clear', 'בהיר'], ['fair', 'עננים'], ['heavy', 'מעונן']];
const FROM = [[false, 'מהאוויר'], [true, 'מהמסלול']];

function Row({ label, items, value, onPick }) {
  return (
    <div role="radiogroup" aria-label={label}>
      <h3 className="mb-1.5 text-sm font-semibold text-muted">{label}</h3>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map(([id, name]) => (
          <button key={String(id)} type="button" role="radio" aria-checked={value === id} className="pick min-h-11 px-1 text-[15px] font-semibold" onClick={() => onPick(id)}>{name}</button>
        ))}
      </div>
    </div>
  );
}

function Places({ set, change }) {
  const dots = useMemo(() => STARTS.map((p) => {
    const [x, z] = toXZ(p.lat, p.lon);
    return { ...p, left: ((x - MAP.x0) / MAP.w) * 100, top: ((z - MAP.z0) / MAP.h) * 100 };
  }), []);
  return (
    <section aria-labelledby="where" className="flex gap-4">
      <div dir="ltr" className="relative w-[36%] max-w-[230px] shrink-0 self-start overflow-hidden rounded-xl" style={{ aspectRatio: '592 / 1438' }}>
        <img src="world/map.webp" alt="" className="absolute inset-0 h-full w-full" />
        {dots.map((p) => (
          <button key={p.id} type="button" tabIndex={-1} aria-hidden="true" onClick={() => change({ place: p.id })} className="absolute grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center" style={{ left: `${p.left}%`, top: `${p.top}%`, zIndex: set.place === p.id ? 2 : 1 }}>
            <span className={`block rounded-full border-2 border-white shadow ${set.place === p.id ? 'h-5 w-5 bg-[#d81b7d]' : 'h-2.5 w-2.5 bg-[#0e1f2e]'}`} />
          </button>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <h2 id="where" className="mb-2 text-xl font-bold">מאיפה מתחילים?</h2>
        <div role="radiogroup" aria-labelledby="where" className="flex flex-col">
          {STARTS.map((p) => {
            const on = set.place === p.id;
            return (
              <button key={p.id} type="button" role="radio" aria-checked={on} onClick={() => change({ place: p.id })} className={`flex min-h-12 flex-col items-start justify-center border-b border-line px-2 py-1.5 text-start ${on ? 'rounded-lg bg-accent text-accent-ink' : ''}`}>
                <span className="text-[17px] font-semibold leading-tight">{p.name}</span>
                <span className={`text-[13px] leading-snug ${on ? '' : 'text-muted'}`}>{p.note}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const GROUPS = [['מטוסי קרב', ['strike', 'air']], ['מטוס נוסעים או תובלה', ['flight', 'drop']], ['מטוס קל', ['tour']]];

/** בחירת משימה מחליפה לבד למטוס שמתאים לה */
function Missions({ set, change }) {
  const pick = (m) => change({ mission: m.id, plane: m.planes.includes(set.plane) ? set.plane : m.planes[0] });
  return (
    <div role="radiogroup" aria-label="משימות" className="flex flex-col gap-5">
      {GROUPS.map(([name, kinds]) => (
        <section key={name}>
          <h3 className="mb-1 text-sm font-semibold text-muted">{name}</h3>
          {MISSIONS.filter((m) => kinds.includes(m.kind)).map((m) => {
            const on = set.mission === m.id;
            const n = set.stars[m.id] || 0;
            return (
              <button key={m.id} type="button" role="radio" aria-checked={on} onClick={() => pick(m)} className={`flex min-h-12 w-full flex-col justify-center border-b border-line px-2 py-1.5 text-start ${on ? 'rounded-lg bg-accent text-accent-ink' : ''}`}>
                <span className="flex w-full items-baseline justify-between gap-2 text-[17px] font-semibold leading-tight">{m.name}{n > 0 && <span role="img" aria-label={`${n} כוכבים`} className="text-[15px]">{'★'.repeat(n)}</span>}</span>
                <span className={`text-[13px] leading-snug ${on ? '' : 'text-muted'}`}>{m.where}</span>
                {on && <span className="mt-1.5 text-[15px] leading-snug">{m.brief || `יוצאים מהשרוול בנתב״ג, מסיעים למסלול שהמגדל בוחר, ממריאים, עוברים סופת רעמים מעל הים ונוחתים ב${m.city}. את ההסעה אפשר לדלג.`}</span>}
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function Planes({ set, change }) {
  return (
    <section aria-labelledby="which">
      <h2 id="which" className="mb-2 text-xl font-bold">באיזה מטוס?</h2>
      <div role="radiogroup" aria-labelledby="which" className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {PLANES.map((p, i) => (
          <button key={p.id} type="button" role="radio" aria-checked={set.plane === p.id} onClick={() => change({ plane: p.id, mission: set.mission && !missionById(set.mission).planes.includes(p.id) ? missionsFor(p.id)[0].id : set.mission })} className={`pick flex flex-col overflow-hidden text-start ${i === 0 ? 'col-span-2' : ''}`}>
            <img src={`img/${p.id}.webp`} alt="" width="480" height="270" className={`w-full object-cover ${i === 0 ? 'aspect-[21/9] md:aspect-auto md:h-0 md:grow md:object-[50%_60%]' : 'aspect-video'}`} />
            <span className="block px-3 pt-2 text-[17px] font-bold leading-tight">{p.kind} <span className="font-normal text-muted">{p.name}</span></span>
            <span className="block px-3 pb-3 pt-0.5 text-[13px] leading-snug text-muted">{p.note}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export default function Home({ set, change, crashed, onFly }) {
  const place = STARTS.find((p) => p.id === set.place);
  const plane = PLANES.find((p) => p.id === set.plane);
  const mission = missionById(set.mission);
  return (
    <div className="min-h-full bg-page pb-28 lg:pb-32">
      <header className="relative h-[34vh] min-h-[220px] overflow-hidden lg:h-[46vh]">
        <img src="img/hero.webp" alt="מטוס קרב טס לאורך חוף תל אביב בשקיעה" className="absolute inset-0 h-full w-full object-cover object-[68%_60%]" />
        <div className="absolute inset-x-0 top-0 h-3/5 bg-gradient-to-b from-[#0b1620]/75 to-transparent" />
        <div className="relative mx-auto max-w-6xl px-4 pt-[max(1.1rem,env(safe-area-inset-top))] text-white">
          <h1 className="text-[44px] font-bold leading-none tracking-tight lg:text-7xl">מעל הארץ</h1>
          <p className="mt-2 text-[17px] lg:text-xl">סימולטור טיסה מעל ערי ישראל</p>
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl gap-8 px-4 pt-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
        {crashed && <p className="rounded-xl bg-soft p-3 text-[15px] lg:col-span-2">בפעם הקודמת הטעינה נעצרה באמצע, אז הפעם נפתח בגרפיקה קלה יותר.</p>}
        <div>
          <div role="radiogroup" aria-label="סוג הטיסה" className="mb-5 grid grid-cols-2 gap-2">
            <button type="button" role="radio" aria-checked={!mission} className="pick min-h-13 text-[17px] font-bold" onClick={() => change({ mission: null })}>טיסה חופשית</button>
            <button type="button" role="radio" aria-checked={Boolean(mission)} className="pick min-h-13 text-[17px] font-bold" onClick={() => !mission && change({ mission: missionsFor(set.plane)[0].id })}>משימות</button>
          </div>
          {mission ? <Missions set={set} change={change} /> : <Places set={set} change={change} />}
        </div>
        <div className="flex flex-col gap-7">
          <Planes set={set} change={change} />
          {!mission && <section className="grid gap-4 md:grid-cols-2">
            <Row label="שעה" items={TIMES} value={set.time} onPick={(time) => change({ time })} />
            <Row label="מזג אוויר" items={WEATHER} value={set.weather} onPick={(weather) => change({ weather })} />
            <Row label="מתחילים" items={FROM} value={set.ground} onPick={(ground) => change({ ground })} />
          </section>}
        </div>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-page px-4 pb-[max(.8rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto flex max-w-6xl items-center gap-4">
          <p className="hidden flex-1 text-muted sm:block">{plane.kind} {plane.name}, {mission ? mission.name : place.name}</p>
          <button type="button" className="go min-h-14 flex-1 text-xl sm:max-w-sm" onClick={onFly}>{mission ? 'לצאת למשימה' : 'להמריא'}</button>
        </div>
      </div>
    </div>
  );
}
