import { useRef } from 'react';
import { MAX_LEVEL, STEPS } from '../lib/song.js';

const FACE = 88;
const RAY_FROM = 98;
const RAY_BASE = 112;
const PER_LEVEL = 9.3;
const levelAt = (r) => Math.min(MAX_LEVEL, Math.max(1, Math.round((r - RAY_BASE + 6) / PER_LEVEL)));

// השמש: הפנים מנגנות ועוצרות, הקרניים הן 16 הצעדים. הנפשה (קרן מנגנת, פעימה) נעשית ב-App ישר על ה-DOM.
export default function Sun({ steps, playing, onToggle, onEditStart, onStep, sunRef }) {
  const svg = useRef(null);
  const drag = useRef(null);

  const where = (e) => {
    const box = svg.current.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 400 - 200;
    const y = ((e.clientY - box.top) / box.height) * 400 - 200;
    const turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
    return { r: Math.hypot(x, y), step: Math.round(turn * STEPS) % STEPS };
  };
  const down = (e) => {
    const p = where(e);
    if (p.r < FACE + 4 || p.r > 206) return;
    svg.current.setPointerCapture(e.pointerId);
    onEditStart();
    drag.current = { step: p.step, x: e.clientX, y: e.clientY, moved: false, was: steps[p.step] };
    if (!steps[p.step]) onStep(p.step, levelAt(p.r));
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 9) return;
    d.moved = true;
    const p = where(e);
    if (p.r > 40) onStep(p.step, p.r < FACE + 4 ? 0 : levelAt(p.r)); // גרירה לתוך הפנים מוחקת
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved && d.was) onStep(d.step, 0); // נגיעה בקרן דלוקה מכבה אותה
  };

  return (
    <div className={`sun ${playing ? 'playing' : ''}`} ref={sunRef}>
      <svg ref={svg} viewBox="0 0 400 400" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; }}>
        <circle className="reach" cx="200" cy="200" r="196" />
        {steps.map((level, i) => {
          const outer = level ? RAY_BASE + level * PER_LEVEL + 5 : RAY_BASE;
          return (
            <g key={i} transform={`translate(200 200) rotate(${i * 22.5})`}>
              <g className={`ray ${level ? 'on' : ''} ${i % 4 === 0 ? 'beat' : ''}`}>
                <rect x="-14" width="28" rx="14" style={{ y: `${-outer}px`, height: `${outer - RAY_FROM + 22}px` }} />
              </g>
            </g>
          );
        })}
      </svg>
      <button type="button" className="face" onClick={onToggle} aria-label={playing ? 'Stop' : 'Play'}>
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle className="disc" cx="100" cy="100" r="94" />
          {playing ? (
            <>
              <circle className="cheek" cx="46" cy="116" r="13" /><circle className="cheek" cx="154" cy="116" r="13" />
              <circle className="eye" cx="70" cy="84" r="19" /><circle className="eye" cx="130" cy="84" r="19" />
              <g className="pupils"><circle cx="70" cy="84" r="9" /><circle cx="130" cy="84" r="9" /></g>
              <g className="mouth"><path d="M66 124q34 40 68 0Z" /></g>
            </>
          ) : (
            <>
              <path className="line" d="M46 74q16 14 32 0M122 74q16 14 32 0" />
              <path className="play" d="M82 98c0-7 6-10 12-7l36 21c6 4 6 11 0 14l-36 21c-6 3-12 0-12-7Z" />
            </>
          )}
        </svg>
      </button>
    </div>
  );
}
