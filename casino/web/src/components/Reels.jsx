import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { LINES, REELS, ROWS, SCATTER, STRIPS } from '../lib/slot';
import { Sym } from './Symbols';
import { sounds } from '../lib/sound';

const LINE_COLORS = ['#ff6f59', '#6fe3c4', '#ffc861', '#f583b4', '#8fc8ff'];
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// סמלים אמיתיים מהגלגל שעוברים בין הלוח הישן לחדש
function between(reel, count) {
  const strip = STRIPS[reel];
  const from = Math.floor(Math.random() * strip.length);
  return Array.from({ length: count }, (_, i) => strip[(from + i) % strip.length]);
}

// ref.spin(grid) מסובב ונפתר כשהכול נעצר; ref.hurry() עוצר מיד
export default function Reels({ ref, start, result }) {
  const [columns, setColumns] = useState(start);
  const [shown, setShown] = useState(-1);
  const current = useRef(start);
  const strips = useRef([]);
  const running = useRef(null);

  useImperativeHandle(ref, () => ({
    spin(grid) {
      return new Promise((done) => {
        const old = current.current;
        current.current = grid;
        running.current = { grid, done };
        setColumns(grid.map((col, r) => [...col, ...between(r, calm() ? 0 : 9 + r * 5), ...old[r]]));
      });
    },
    hurry() {
      running.current?.animations?.forEach((a) => a.finish());
    },
  }), []);

  // אחרי שהגלגלים הארוכים צוירו – מחליקים אותם למטה עד הלוח החדש
  useEffect(() => {
    const job = running.current;
    if (!job || job.animations) return;
    let moons = 0;
    job.animations = strips.current.map((el, r) => {
      const steps = columns[r].length - ROWS;
      return el.animate(
        [{ transform: `translateY(${(-100 * steps) / columns[r].length}%)` }, { transform: 'translateY(0)' }],
        { duration: calm() ? 1 : 750 + r * 260, easing: 'cubic-bezier(.25,.6,.35,1.06)', fill: 'backwards' },
      );
    });
    job.animations.forEach((a, r) => {
      a.onfinish = () => {
        sounds.stop(r);
        if (job.grid[r].includes(SCATTER)) {
          moons += 1;
          sounds.moon(moons);
        }
      };
    });
    Promise.allSettled(job.animations.map((a) => a.finished)).then(() => {
      if (running.current !== job) return;
      running.current = null;
      setColumns(job.grid);
      job.done();
    });
  }, [columns]);

  // אחרי זכייה: מראים קו אחרי קו
  const wins = result?.wins;
  useEffect(() => {
    if (!wins?.length) {
      setShown(-1);
      return undefined;
    }
    setShown(0);
    const timer = setInterval(() => setShown((i) => (i + 1) % wins.length), 1300);
    return () => clearInterval(timer);
  }, [wins]);

  const win = wins?.[shown];
  const moonsLit = !win && result?.spins > 0;
  const lit = (r, row) => (win ? r < win.count && LINES[win.line][r] === row : moonsLit && columns[r][row] === SCATTER);
  const dimmed = !!win || moonsLit;
  const color = win && LINE_COLORS[win.line % LINE_COLORS.length];

  return (
    <div className="reels" dir="ltr">
      {columns.map((col, r) => (
        <div className="reel" key={r}>
          <div className="strip" ref={(el) => { strips.current[r] = el; }}>
            {col.map((id, i) => (
              <div key={i} className={`cell ${i < ROWS && dimmed ? (lit(r, i) ? 'lit' : 'dim') : ''}`}>
                <Sym id={id} label={i < ROWS} />
              </div>
            ))}
          </div>
        </div>
      ))}
      {win && (
        <svg className="payline" viewBox={`0 0 ${REELS} ${ROWS}`} preserveAspectRatio="none" aria-hidden="true">
          <polyline points={LINES[win.line].map((row, r) => `${r + 0.5},${row + 0.5}`).join(' ')} stroke={color} vectorEffect="non-scaling-stroke" />
        </svg>
      )}
    </div>
  );
}
