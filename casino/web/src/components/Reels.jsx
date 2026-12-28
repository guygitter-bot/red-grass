import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { LINES, REELS, ROWS, SCATTER, STRIPS, liveRun } from '../lib/slot';
import { NAMES, art } from '../lib/art';
import { sounds } from '../lib/sound';

const LINE_COLORS = ['#ffdf6b', '#ff5a4d', '#5fe0ff', '#b6ff6a', '#ff8bf0'];
const SPEED = 21; // סמלים בשנייה
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// סמלים אמיתיים מהגלגל שעוברים בין הלוח הישן לחדש
function between(reel, count) {
  const strip = STRIPS[reel];
  const from = Math.floor(Math.random() * strip.length);
  return Array.from({ length: count }, (_, i) => strip[(from + i) % strip.length]);
}

// זמן העצירה של כל גלגל. כשכבר יש שתי חרפושיות – הגלגלים הבאים מאריכים במתח.
function plan(grid) {
  let at = 900;
  let found = 0;
  return grid.map((col, r) => {
    const tense = found >= 2 && r >= 2;
    if (r) at += tense ? 1500 : 280;
    if (col.includes(SCATTER)) found += 1;
    return { at, tense };
  });
}

// ref.spin(grid) מסובב ונפתר כשהכול נעצר; ref.hurry() עוצר מיד
export default function Reels({ ref, start, result }) {
  const [columns, setColumns] = useState(start);
  const [shown, setShown] = useState(-1);
  const [hot, setHot] = useState(-1);
  const current = useRef(start);
  const strips = useRef([]);
  const running = useRef(null);

  useImperativeHandle(ref, () => ({
    spin(grid) {
      return new Promise((done) => {
        const old = current.current;
        const times = plan(grid);
        current.current = grid;
        running.current = { grid, done, times };
        setColumns(grid.map((col, r) => [...col, ...between(r, calm() ? 0 : Math.round((times[r].at / 1000) * SPEED)), ...old[r]]));
      });
    },
    hurry() {
      if (!running.current?.animations) return;
      running.current.hurried = true;
      running.current.animations.forEach((a) => a.finish());
    },
  }), []);

  function flash(cells) {
    cells.forEach((key) => {
      const [r, row] = key.split('-');
      strips.current[r]?.children[row]?.animate(
        [{ filter: 'brightness(1)', scale: 1 }, { filter: 'brightness(1.7) drop-shadow(0 0 8px #ffd35c)', scale: 1.05, offset: 0.35 }, { filter: 'brightness(1)', scale: 1 }],
        { duration: 380, easing: 'ease-out' },
      );
    });
  }

  // אחרי שהגלגלים הארוכים צוירו – מחליקים אותם למטה עד הלוח החדש
  useEffect(() => {
    const job = running.current;
    if (!job || job.animations) return;
    let scatters = 0;
    job.animations = strips.current.map((el, r) => {
      const steps = columns[r].length - ROWS;
      const y = (n) => `translateY(${(-100 * n) / columns[r].length}%)`;
      return el.animate(
        [
          { transform: y(steps), easing: 'cubic-bezier(.5,0,.8,.6)' },
          { transform: y(steps - Math.min(3, steps)), offset: 0.12, easing: 'linear' },
          { transform: y(Math.min(4, steps)), offset: 0.8, easing: 'cubic-bezier(.2,.55,.4,1)' },
          { transform: y(0) },
        ],
        { duration: calm() ? 1 : job.times[r].at, fill: 'backwards' },
      );
    });
    job.animations.forEach((a, r) => {
      a.onfinish = () => {
        sounds.stop(r, r === REELS - 1);
        // "דפיקה" קטנה כשהגלגל נתפס
        if (!calm()) strips.current[r]?.animate([{ translate: '0 0' }, { translate: '0 5px' }, { translate: '0 0' }], { duration: 130, easing: 'ease-out' });
        if (job.grid[r].includes(SCATTER)) {
          scatters += 1;
          sounds.scatter(scatters);
        }
        const run = r ? liveRun(job.grid, r) : new Set();
        if (run.size) {
          // בעצירה מהירה כל הגלגלים נעצרים יחד – פורסים את הצלילים כדי שיישמעו כרצף
          sounds.run(r + 1, job.hurried ? r * 0.07 : 0);
          if (!calm()) flash(run);
        }
        const next = !!job.times[r + 1]?.tense;
        if (next || job.times[r].tense) sounds.tense(next && !job.hurried);
        setHot(next ? r + 1 : -1);
      };
    });
    Promise.allSettled(job.animations.map((a) => a.finished)).then(() => {
      if (running.current !== job) return;
      running.current = null;
      setHot(-1);
      setColumns(job.grid);
      job.done();
    });
  }, [columns]);

  // אחרי זכייה: כל הקווים יחד, ואז אחד אחד
  const wins = result?.wins;
  useEffect(() => {
    if (!wins?.length) {
      setShown(-1);
      return undefined;
    }
    setShown(wins.length > 1 ? wins.length : 0);
    const timer = setInterval(() => setShown((i) => (i + 1) % wins.length), 1500);
    return () => clearInterval(timer);
  }, [wins]);

  const active = !wins?.length || shown < 0 ? [] : shown >= wins.length ? wins : [wins[shown]];
  const bonus = !active.length && result?.spins > 0;
  const isLit = (r, row) => active.some((w) => r < w.count && LINES[w.line][r] === row) || (bonus && columns[r][row] === SCATTER);
  const showing = active.length > 0 || bonus;

  return (
    <div className="machine">
      <div className="reels">
        {columns.map((col, r) => (
          <div className={`reel ${hot === r ? 'hot' : ''}`} key={r}>
            <div className="strip" ref={(el) => { strips.current[r] = el; }}>
              {col.map((id, i) => {
                const lit = i < ROWS && showing && isLit(r, i);
                // מטושטש רק מה שחולף מהר
                const fast = i > ROWS + 1 && i < col.length - ROWS;
                return (
                  <div key={i} className={`cell ${lit ? 'lit' : i < ROWS && showing ? 'dim' : ''}`}>
                    <img src={art(fast ? `${id}-blur` : id)} alt={i < ROWS ? NAMES[id] : ''} draggable="false" />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        {active.length > 0 && (
          <svg className="paylines" viewBox={`0 0 ${REELS} ${ROWS}`} preserveAspectRatio="none" aria-hidden="true">
            {active.map((w) => {
              const points = LINES[w.line].map((row, r) => `${r + 0.5},${row + 0.5}`).join(' ');
              return (
                <g key={w.line}>
                  <polyline points={points} stroke="#1a0500" strokeWidth="9" vectorEffect="non-scaling-stroke" />
                  <polyline points={points} stroke={LINE_COLORS[w.line % LINE_COLORS.length]} strokeWidth="4.5" vectorEffect="non-scaling-stroke" />
                  <polyline points={points} stroke="#fff" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
                </g>
              );
            })}
          </svg>
        )}
      </div>
      <img className="frame" src={art('frame')} alt="" draggable="false" />
      <img className="bulbs a" src={art('bulbs-a')} alt="" draggable="false" />
      <img className="bulbs b" src={art('bulbs-b')} alt="" draggable="false" />
    </div>
  );
}
