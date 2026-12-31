// עשר הדמויות. לכל כלי צורה משלו, ועיניים שנפתחות כשהוא דלוק
const star = Array.from({ length: 20 }, (_, i) => {
  const r = i % 2 ? 17 : 28;
  const a = (i * Math.PI) / 10;
  return `${(32 + r * Math.sin(a)).toFixed(1)},${(32 - r * Math.cos(a)).toFixed(1)}`;
}).join(' ');

const SHAPES = {
  kick: { eye: [32, 30], body: <><circle cx="32" cy="32" r="27" /><circle cx="32" cy="32" r="20" className="in" /></> },
  bass: { eye: [24, 30], body: <path d="M5 42C4 22 14 13 25 17c9 3 10 9 17 5 6-3 2-11 9-12 8-1 10 9 7 19-3 13-8 25-28 25C16 54 6 54 5 42Z" /> },
  hats: { eye: [32, 30], body: <polygon points={star} /> },
  clap: { eye: [31, 40], body: <path d="M14 58c-6-8-8-18-9-27-1-6 6-7 8-2l3 8 0-25c0-6 8-6 8 0l1 14 1-19c0-6 8-6 8 0l0 19 3-15c1-6 9-4 8 1l-2 17 5-7c4-5 10-1 7 4-6 11-7 23-16 32Z" /> },
  perc: { eye: [32, 38], body: <><path d="M9 14 17 56c5 5 25 5 30 0l8-42Z" /><ellipse cx="32" cy="14" rx="23" ry="8" className="in" /></> },
  acid: { eye: [32, 38], body: <path d="M34 4c4 15 20 23 20 37a22 20 0 0 1-44 0C10 27 28 21 34 4Z" /> },
  lead: { eye: [32, 40], body: <path d="M32 3c3 12 9 13 14 5 1 11 11 18 10 32a24 21 0 0 1-48 0C7 30 13 27 14 16c5 3 7 6 9 9 5-6 8-13 9-22Z" /> },
  pad: { eye: [31, 36], body: <path d="M16 54C4 54 1 40 11 36 8 22 24 16 30 23 36 12 53 17 51 31c13 1 13 23-2 23Z" /> },
  zap: { eye: [31, 32], body: <path d="M39 3 9 37l17 2-7 22 36-36-18-2Z" /> },
  voice: { eye: [32, 20], mouth: true, body: <path d="M10 14C16 4 48 4 54 14c6 12 5 32-2 40-8 7-32 7-40 0-7-8-8-28-2-40Z" /> },
};

export default function Character({ id, awake }) {
  const { body, eye: [x, y], mouth } = SHAPES[id];
  return (
    <svg viewBox="0 0 64 64" className="char" aria-hidden="true">
      <g className="body">{body}</g>
      {awake ? (
        <g className="face"><circle cx={x - 7} cy={y} r="3.4" /><circle cx={x + 7} cy={y} r="3.4" /></g>
      ) : (
        <g className="lids"><path d={`M${x - 11} ${y}q4 4 8 0M${x + 3} ${y}q4 4 8 0`} /></g>
      )}
      {mouth ? <ellipse className="mouth" cx={x} cy={y + 19} rx={awake ? 11 : 6} ry={awake ? 9 : 2} />
        : awake && <path className="lids" d={`M${x - 5} ${y + 7}q5 5 10 0`} />}
    </svg>
  );
}
