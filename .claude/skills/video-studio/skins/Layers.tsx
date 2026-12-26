// שכבות הציור של הסגנונות: כל פונקציה מציירת רקע / קישוט אחד לפי הפריים. מרכז המסך נשאר פנוי לטקסט.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {DATA, V, INK, BG, MUTED, ACCENT, rgba} from '../theme';
import {rng} from './bake';

const W = DATA.width;
const H = DATA.height;
type Draw = (f: number) => React.ReactNode;

const Svg: React.FC<{children: React.ReactNode; o?: number; blend?: React.CSSProperties['mixBlendMode']; style?: React.CSSProperties}> = ({children, o = 1, blend, style}) => (
  <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0, opacity: o, mixBlendMode: blend, ...style}}>
    {children}
  </svg>
);
const Fill: React.FC<{b: string; o?: number; blend?: React.CSSProperties['mixBlendMode']; style?: React.CSSProperties}> = ({b, o = 1, blend, style}) => (
  <AbsoluteFill style={{background: b, opacity: o, mixBlendMode: blend, ...style}} />
);
const uri = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const R = (n: number, seed: number) => {
  const r = rng(seed);
  return Array.from({length: n}, () => [r(), r(), r(), r()] as const);
};
const at = (p: [number, number], r: number, a: number): [number, number] => [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r];
const poly = (pts: number[][]) => pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
const star = (x: number, y: number, r: number, n = 5, k = 0.45, rot = -Math.PI / 2) =>
  poly(Array.from({length: n * 2}, (_, i) => at([x, y], i % 2 ? r * k : r, rot + (i * Math.PI) / n)));
const spark = (x: number, y: number, r: number) => star(x, y, r, 4, 0.16);
const ball = (x: number, y: number, r: number, fill: string, line: string) => (
  <g key={`b${x}`}>
    <circle cx={x} cy={y} r={r} fill={fill} stroke={line} strokeWidth={r / 9} />
    <polygon points={star(x, y, r * 0.42, 5, 0.81)} fill={line} />
    {[0, 1, 2, 3, 4].map((i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      const [p, q] = [at([x, y], r * 0.4, a), at([x, y], r * 0.95, a)];
      return <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={line} strokeWidth={r / 9} />;
    })}
  </g>
);
// שחקן "איש מקל" בועט
const stick = (x: number, y: number, s: number, k: number, c: string, w = 7) => (
  <g key={`s${x}`} transform={`translate(${x} ${y}) scale(${s})`} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
    <circle cx={0} cy={-118} r={20} />
    <path d={`M0 -98L-4 -45M-2 -86L${-36 + 10 * k} -62M-2 -86L34 ${-74 - 10 * k}M-4 -45L-22 0M-4 -45L${20 + 16 * k} -26L${34 + 26 * k} ${-4 - 20 * k}`} />
  </g>
);
const wave = (y: number, amp: number, len: number, ph: number, close = H) =>
  `M0 ${close}L0 ${y}` + Array.from({length: Math.ceil(W / 20) + 1}, (_, i) => `L${i * 20} ${(y + amp * Math.sin((i * 20) / len + ph)).toFixed(1)}`).join('') + `L${W} ${close}Z`;
const blob = (x: number, y: number, r: number, t: number, seed = 0) =>
  'M' + Array.from({length: 40}, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    return at([x, y], r * (1 + 0.13 * Math.sin(a * 3 + t + seed) + 0.09 * Math.sin(a * 2 - t * 0.7 + seed * 2)), a).map((v) => v.toFixed(1)).join(' ');
  }).join('L') + 'Z';
const frame = (m: number, w: number, c: string, r = 0) => <rect x={m} y={m} width={W - 2 * m} height={H - 2 * m} rx={r} fill="none" stroke={c} strokeWidth={w} />;
const LOW = V ? H * 0.8 : H * 0.86; // מכאן ומטה אין טקסט בסרטון לאורך
const mono = (x: number, y: number, t: string, size: number, c: string, anchor: 'start' | 'middle' | 'end' = 'start') => (
  <text key={`${x}${y}${t}`} x={x} y={y} fill={c} fontSize={size} fontFamily="'Courier New', monospace" fontWeight={700} textAnchor={anchor}>{t}</text>
);

const NOISE = uri(`<svg xmlns='http://www.w3.org/2000/svg' width='360' height='360'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 1.4 -.35'/></filter><rect width='360' height='360' filter='url(#n)'/></svg>`);
const BRICK = uri(`<svg xmlns='http://www.w3.org/2000/svg' width='180' height='100'><g fill='none' stroke='#000' stroke-opacity='.55' stroke-width='5'><path d='M0 0H180M0 50H180M0 100H180M45 0V50M135 50V100'/></g><g fill='#fff' fill-opacity='.06'><rect x='50' y='4' width='125' height='20'/><rect x='4' y='54' width='126' height='20'/></g></svg>`);
const POLKA = [ACCENT, INK, '#2ec4b6', '#ff5d8f', '#3a86ff'];
const tapeAt: [number, number, number][] = [[70, 60, -38], [W - 70, 60, 38], [70, H - 60, 38], [W - 70, H - 60, -38]];

export const LAYERS: Record<string, Draw> = {
  // --- טקסטורות ---
  paper: () => <Fill b={NOISE} o={0.34} blend="multiply" />,
  dust: () => (
    <>
      <Fill b={NOISE} o={0.2} blend="screen" />
      <Svg o={0.1}>{R(5, 4).map(([a, b, c], i) => <ellipse key={i} cx={a * W} cy={b * H} rx={200 + c * 200} ry={60 + c * 60} fill={INK} transform={`rotate(${-20 + c * 30} ${a * W} ${b * H})`} style={{filter: 'blur(28px)'}} />)}</Svg>
    </>
  ),
  bricks: () => <Fill b={BRICK} o={0.75} />,
  scan: () => <Fill b="repeating-linear-gradient(0deg, rgba(0,0,0,.2) 0 2px, transparent 2px 6px)" />,
  grid: () => <Fill b={`repeating-linear-gradient(0deg, ${rgba(INK, 0.16)} 0 1.5px, transparent 1.5px 45px), repeating-linear-gradient(90deg, ${rgba(INK, 0.16)} 0 1.5px, transparent 1.5px 45px)`} />,
  notebook: () => (
    <>
      <Fill b={`repeating-linear-gradient(0deg, transparent 0 54px, ${rgba('#5a86d8', 0.45)} 54px 57px)`} />
      <div style={{position: 'absolute', top: 0, bottom: 0, right: 84, width: 4, background: 'rgba(214,38,46,.55)'}} />
    </>
  ),
  cork: () => <Fill b={`radial-gradient(circle at 20% 30%, #6e4d30 0 3px, transparent 4px) 0 0/34px 30px, radial-gradient(circle at 70% 60%, #46301c 0 3px, transparent 4px) 0 0/42px 38px`} />,

  // --- מסגרות ---
  wood: () => <div style={{position: 'absolute', inset: 0, border: '30px solid #8a5a33', boxShadow: 'inset 0 0 0 5px #5d3a1e, inset 0 0 40px rgba(0,0,0,.5)'}} />,
  boardframe: () => <div style={{position: 'absolute', inset: 0, border: '24px solid #b9c0c8', boxShadow: 'inset 0 0 0 4px #8a929b, inset 0 0 30px rgba(0,0,0,.2)'}} />,
  doubleframe: () => <Svg>{frame(38, 5, ACCENT)}{frame(54, 2, ACCENT)}</Svg>,
  thick: () => <Svg>{frame(14, 28, INK)}</Svg>,
  stitch: () => <Svg><rect x={36} y={36} width={W - 72} height={H - 72} rx={20} fill="none" stroke={INK} strokeWidth={6} strokeDasharray="26 16" /></Svg>,
  roughframe: () => <Svg><polygon points={poly([...R(28, 9).map(([a], i) => [(i / 28) * W, 24 + a * 22]), ...R(40, 10).map(([a], i) => [W - 24 - a * 22, (i / 40) * H]), ...R(28, 11).map(([a], i) => [W - (i / 28) * W, H - 24 - a * 22]), ...R(40, 12).map(([a], i) => [24 + a * 22, H - (i / 40) * H])])} fill="none" stroke={INK} strokeWidth={22} /></Svg>,
  posterframe: () => <Svg>{frame(22, 44, BG)}{frame(48, 5, INK)}</Svg>,
  leadframe: () => <Svg>{frame(16, 34, '#08070b')}{frame(42, 8, ACCENT)}</Svg>,
  brutal: () => <Svg>{frame(20, 40, INK)}<rect x={W - 330} y={40} width={290} height={90} fill={ACCENT} stroke={INK} strokeWidth={12} /><path d={`M${W - 290} 85H${W - 90}M${W - 130} 60L${W - 85} 85L${W - 130} 110`} fill="none" stroke={INK} strokeWidth={12} /></Svg>,
  hazard: () => (
    <>
      {[{top: 0}, {bottom: 0}].map((p, i) => <div key={i} style={{position: 'absolute', left: 0, right: 0, height: 52, ...p, background: `repeating-linear-gradient(-45deg, ${ACCENT} 0 40px, #16181a 40px 80px)`}} />)}
    </>
  ),
  tapes: () => <>{tapeAt.map(([x, y, a], i) => <div key={i} style={{position: 'absolute', left: x - 120, top: y - 28, width: 240, height: 56, background: 'rgba(240,226,170,.82)', transform: `rotate(${a}deg)`, boxShadow: '0 3px 8px rgba(0,0,0,.3)'}} />)}</>,
  deco: () => (
    <Svg>
      {frame(34, 4, ACCENT)}
      {[[34, 34, 0], [W - 34, 34, 90], [W - 34, H - 34, 180], [34, H - 34, 270]].map(([x, y, a], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${a})`} stroke={ACCENT} fill="none" strokeWidth={4}>
          {[90, 125, 160, 195].map((r) => <path key={r} d={`M${r} 0A${r} ${r} 0 0 1 0 ${r}`} />)}
          {[0.2, 0.4, 0.6, 0.8].map((k) => <line key={k} x1={0} y1={0} x2={Math.cos((k * Math.PI) / 2) * 195} y2={Math.sin((k * Math.PI) / 2) * 195} />)}
        </g>
      ))}
    </Svg>
  ),
  magazine: () => (
    <Svg>
      {frame(20, 40, BG)}
      <rect x={40} y={V ? 100 : 60} width={W - 80} height={5} fill={INK} />
      <rect x={40} y={V ? 114 : 70} width={W - 80} height={2} fill={INK} />
      <g fill={INK}>{R(26, 6).map(([a], i) => <rect key={i} x={64 + i * 7} y={H - 150} width={2 + a * 4} height={74} />)}</g>
    </Svg>
  ),
  bulbs: (f) => (
    <Svg>
      {frame(26, 52, '#b3121d')}
      {Array.from({length: Math.floor(W / 60) - 1}, (_, i) => [[60 + i * 60, 26], [60 + i * 60, H - 26]]).flat().concat(Array.from({length: Math.floor(H / 60) - 1}, (_, i) => [[26, 60 + i * 60], [W - 26, 60 + i * 60]]).flat()).map(([x, y], i) => {
        const on = (Math.round((x + y) / 60) + Math.floor(f / 6)) % 3 !== 0;
        return <circle key={i} cx={x} cy={y} r={13} fill={on ? '#fff3b0' : '#a8801f'} />;
      })}
    </Svg>
  ),
  panels: () => (
    <Svg>
      {frame(16, 32, '#fffdf4')}{frame(34, 8, INK)}
      <polygon points={`30,${LOW + 60} ${W - 30},${LOW} ${W - 30},${LOW + 22} 30,${LOW + 82}`} fill="#fffdf4" stroke={INK} strokeWidth={7} />
    </Svg>
  ),
  patterns: () => (
    <>
      {[{top: 0, left: 0, right: 0, height: 96}, {bottom: 0, left: 0, right: 0, height: 96}, {top: 0, bottom: 0, left: 0, width: 56}, {top: 0, bottom: 0, right: 0, width: 56}].map((p, i) => (
        <div key={i} style={{position: 'absolute', ...p, background: i < 2 ? `radial-gradient(circle, ${ACCENT} 0 13px, #0e7c7b 14px 22px, #d62246 23px 32px, transparent 33px) 0 0/64px 48px, #1b1b4b` : `repeating-linear-gradient(45deg, ${ACCENT} 0 14px, #d62246 14px 28px, #0e7c7b 28px 42px)`}} />
      ))}
    </>
  ),

  // --- אור ---
  tubes: () => (
    <Svg>
      {[[40, 14, 0.28], [40, 6, 1]].map(([m, w, o], i) => <g key={i} opacity={o}><rect x={m} y={m} width={W - 2 * m} height={H - 2 * m} rx={46} fill="none" stroke={i ? '#fff' : ACCENT} strokeWidth={i ? 5 : 26} /></g>)}
      <rect x={66} y={66} width={W - 132} height={H - 132} rx={30} fill="none" stroke="#36e0e0" strokeWidth={4} opacity={0.85} />
    </Svg>
  ),
  aurora: (f) => (
    <>
      {[[ACCENT, 0.2, 0.12, 0], ['#6b5bff', 0.85, 0.22, 2], ['#ff6bb5', 0.15, 0.86, 4], ['#28c7fa', 0.9, 0.9, 5]].map(([c, x, y, p], i) => (
        <div key={i} style={{position: 'absolute', left: Number(x) * W - 420 + 60 * Math.sin(f / 60 + Number(p)), top: Number(y) * H - 420 + 60 * Math.cos(f / 70 + Number(p)), width: 840, height: 840, background: `radial-gradient(circle, ${rgba(String(c), 0.55)}, transparent 66%)`}} />
      ))}
    </>
  ),
  stars: () => <Svg o={0.8}>{R(70, 21).map(([a, b, c], i) => <circle key={i} cx={a * W} cy={b * H * 0.5} r={1 + 2.4 * c} fill="#fff" />)}</Svg>,
  glasspane: () => <div style={{position: 'absolute', left: 50, right: 50, top: V ? 230 : 130, bottom: V ? 380 : 40, borderRadius: 50, background: 'linear-gradient(135deg, rgba(255,255,255,.2), rgba(255,255,255,.05) 60%)', border: '3px solid rgba(255,255,255,.5)', boxShadow: '0 30px 70px rgba(0,0,0,.35)'}} />,
  rays: (f) => <Fill b={`repeating-conic-gradient(from ${f * 0.25}deg at 50% 42%, ${rgba(ACCENT, 0.3)} 0 10deg, transparent 10deg 20deg)`} />,
  spots: (f) => <Svg o={0.3}>{[0.15, 0.85].map((x, i) => <polygon key={i} points={poly([[x * W, -20], [W * (0.5 + 0.18 * Math.sin(f / 40 + i * 3)) - 260, H], [W * (0.5 + 0.18 * Math.sin(f / 40 + i * 3)) + 260, H]])} fill="#fff6c8" />)}</Svg>,
  spot: () => <Fill b={`radial-gradient(ellipse 62% 50% at 50% 45%, rgba(255,240,190,.5), transparent 60%, rgba(40,10,0,.72) 100%)`} />,
  blinds: (f) => <Fill b={`repeating-linear-gradient(${172 + 3 * Math.sin(f / 80)}deg, rgba(0,0,0,.62) 0 34px, rgba(0,0,0,0) 44px 92px, rgba(0,0,0,.62) 100px)`} />,
  sparkle: (f) => <Svg>{R(14, 8).map(([a, b, c], i) => <polygon key={i} points={spark(60 + a * (W - 120), b < 0.5 ? b * H * 0.42 + 60 : H - 60 - (b - 0.5) * H * 0.4, (18 + 46 * c) * (0.55 + 0.45 * Math.abs(Math.sin(f / 14 + i))))} fill="#fff" opacity={0.9} />)}</Svg>,

  // --- ציור ---
  dims: (f) => (
    <Svg>
      <g stroke={INK} strokeWidth={3} fill="none">
        <path d={`M70 ${H * 0.16}V${H * 0.8}M52 ${H * 0.16}H88M52 ${H * 0.8}H88M${W * 0.12} ${H - 70}H${W * 0.88}M${W * 0.12} ${H - 88}V${H - 52}M${W * 0.88} ${H - 88}V${H - 52}`} />
        <circle cx={W - 130} cy={V ? 230 : 160} r={64} strokeDasharray="14 8" transform={`rotate(${f * 0.6} ${W - 130} ${V ? 230 : 160})`} />
        <path d={`M${W - 214} ${V ? 230 : 160}H${W - 46}M${W - 130} ${V ? 146 : 76}V${V ? 314 : 244}`} />
      </g>
      {mono(W / 2, H - 84, '105 m', 30, INK, 'middle')}
    </Svg>
  ),
  doodles: (f) => {
    const j = Math.floor(f / 4) % 2 ? 2.5 : -2.5;
    return (
      <Svg>
        <g fill="none" stroke={INK} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" transform={`rotate(${j / 4})`}>
          <polygon points={star(130, V ? 230 : 150, 54)} />
          <polygon points={star(W - 190, V ? 330 : 190, 36)} stroke={ACCENT} />
          <path d={`M90 ${LOW + 90}q60 -70 120 0t120 0t120 0`} stroke={ACCENT} />
          <path d={`M${W - 330} ${LOW + 120}c60 -90 140 -90 180 -10m-34 -20l34 20l10 -38`} />
        </g>
        {ball(W - 210 + j, LOW + 220, 46, BG, INK)}
      </Svg>
    );
  },
  marker: () => (
    <Svg>
      <g fill="none" strokeLinecap="round" strokeWidth={9}>
        <path d={`M90 ${V ? 210 : 130}h210M300 ${V ? 210 : 130}l-34 -26m34 26l-34 26`} stroke={ACCENT} />
        <path d={`M${W - 300} ${LOW + 60}l60 60m0 -60l-60 60M${W - 150} ${LOW + 90}a34 34 0 1 0 1 0`} stroke={INK} />
        <path d={`M100 ${LOW + 120}c90 -80 170 60 270 -30`} stroke="#2563eb" strokeDasharray="26 18" />
      </g>
    </Svg>
  ),
  stickmen: (f) => {
    const y = H - 90;
    const k = 0.5 + 0.5 * Math.sin(f / 9);
    return (
      <Svg>
        <path d={`M40 ${y}H${W - 40}`} stroke={INK} strokeWidth={6} />
        {stick(W * 0.22, y, 1.25, k, INK)}
        {stick(W * 0.62, y, 1.15, 1 - k, INK)}
        <g stroke={INK} strokeWidth={8} fill="none"><path d={`M${W - 190} ${y}V${y - 170}H${W - 50}V${y}`} /></g>
        {ball(W * 0.22 + 90 + 190 * k, y - 26 - 90 * Math.sin(Math.PI * k), 24, '#fff', INK)}
      </Svg>
    );
  },
  crayon: () => (
    <Svg>
      <g fill="none" strokeWidth={26} strokeLinecap="round" opacity={0.85}>
        {['#e8472b', '#f6a623', '#3aa655', '#2f6fd6'].map((c, i) => <path key={c} d={`M${-20} ${V ? 330 + i * 28 : 210 + i * 28}Q${W * 0.18} ${20 + i * 30} ${W * 0.42 - i * 26} -20`} stroke={c} />)}
        <path d={`M20 ${H - 60}${Array.from({length: Math.ceil(W / 40)}, (_, i) => `L${40 + i * 40} ${H - (i % 2 ? 30 : 130)}`).join('')}`} stroke="#3aa655" />
      </g>
      <circle cx={W - 120} cy={V ? 210 : 130} r={66} fill="#f6c623" />
    </Svg>
  ),
  oneline: (f) => {
    const y = LOW + 130;
    const d = `M-20 ${y}C${W * 0.12} ${y} ${W * 0.12} ${y - 130} ${W * 0.2} ${y - 60}S${W * 0.3} ${y + 60} ${W * 0.38} ${y - 20}c20 -90 130 -90 130 0s-130 90 -130 0s70 40 170 20S${W * 0.72} ${y - 170} ${W * 0.78} ${y - 170}h${W * 0.14}v170h${W * 0.14}`;
    return <Svg><path d={d} pathLength={1} strokeDasharray="1 2" strokeDashoffset={1 - Math.min(1, 0.25 + ((f % 240) / 110))} fill="none" stroke={ACCENT} strokeWidth={9} strokeLinecap="round" /></Svg>;
  },
  brush: () => (
    <Svg>
      <path d={`M-20 ${V ? 260 : 150}C${W * 0.3} ${V ? 150 : 60} ${W * 0.7} ${V ? 230 : 120} ${W + 20} ${V ? 120 : 40}L${W + 20} ${V ? 170 : 70}C${W * 0.7} ${V ? 290 : 170} ${W * 0.4} ${V ? 240 : 130} -20 ${V ? 330 : 200}Z`} fill={INK} opacity={0.88} />
      <circle cx={W - 150} cy={LOW + 150} r={86} fill="none" stroke={INK} strokeWidth={26} strokeDasharray="440 120" opacity={0.9} />
      {R(18, 31).map(([a, b, c], i) => <circle key={i} cx={a * W * 0.5} cy={LOW + b * (H - LOW)} r={2 + 11 * c * c} fill={INK} opacity={0.75} />)}
      <rect x={70} y={LOW + 120} width={84} height={84} rx={8} fill={ACCENT} />
      {ball(112, LOW + 162, 28, ACCENT, '#fff')}
    </Svg>
  ),
  plot: (f) => {
    const x0 = 90;
    const y0 = H - 110;
    const w = W - 180;
    const h = V ? 260 : 150;
    const pts = Array.from({length: 80}, (_, i) => `${x0 + (i / 79) * w} ${y0 - h * (0.12 + 0.8 / (1 + Math.exp(-(i - 40) / 8)))}`);
    return (
      <Svg>
        <path d={`M${x0} ${y0 - h - 30}V${y0}H${x0 + w + 20}`} fill="none" stroke={MUTED} strokeWidth={4} />
        <path d={`M${pts.join('L')}`} pathLength={1} strokeDasharray="1 2" strokeDashoffset={1 - Math.min(1, 0.3 + (f % 300) / 130)} fill="none" stroke={ACCENT} strokeWidth={8} strokeLinecap="round" />
        <text x={W / 2} y={V ? 260 : 150} textAnchor="middle" fontFamily="serif" fontStyle="italic" fontSize={58} fill={rgba(INK, 0.75)}>P(x) = λˣe⁻λ / x!</text>
      </Svg>
    );
  },
  route: (f) => {
    const p = [[90, LOW + 210], [W * 0.3, LOW + 70], [W * 0.55, LOW + 190], [W * 0.88, LOW + 60]];
    return (
      <Svg>
        <g fill="none" stroke={rgba(INK, 0.28)} strokeWidth={3}>{[0, 1, 2, 3, 4].map((i) => <path key={i} d={blob(W * 0.8, V ? 210 : 140, 70 + i * 50, 1, i / 4)} />)}</g>
        <path d={`M${p[0]}Q${W * 0.18} ${LOW} ${p[1]}T${p[2]}T${p[3]}`.replace(/,/g, ' ')} fill="none" stroke={ACCENT} strokeWidth={11} strokeDasharray="30 20" strokeDashoffset={-f * 1.2} strokeLinecap="round" />
        {p.map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`}><path d="M0 0C-44 -56 -34 -100 0 -100S44 -56 0 0Z" fill={i === 3 ? ACCENT : INK} /><circle cy={-64} r={14} fill={BG} /></g>)}
      </Svg>
    );
  },

  // --- נוף ונייר ---
  hills: (f) => (
    <Svg>
      <circle cx={W * 0.78} cy={V ? 250 : 150} r={92} fill="#ffe9b0" />
      {['#4c3f86', '#3a2f6e', '#241c4d'].map((c, i) => <path key={c} d={wave(LOW + 40 + i * (V ? 90 : 34), 38 - i * 6, 150 + i * 40, i * 2 + f / (240 - i * 50))} fill={c} style={{filter: 'drop-shadow(0 -8px 10px rgba(0,0,0,.4))'}} />)}
    </Svg>
  ),
  waves: (f) => (
    <Svg>
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <path d={wave(LOW + 50 + i * (V ? 95 : 36), 32, 90, i * 1.6 + f / 45)} fill={['#8fb3c9', '#3f6f9a', '#16284a'][i]} stroke="#f7f0dc" strokeWidth={9} />
        </g>
      ))}
    </Svg>
  ),
  redsun: () => <Svg><circle cx={W * 0.86} cy={V ? 170 : 140} r={V ? 150 : 110} fill={ACCENT} opacity={0.88} /></Svg>,
  landscape: () => (
    <Svg>
      <g>{[0, 1, 2, 3].map((i) => <circle key={i} cx={W * 0.76} cy={V ? 250 : 160} r={150 - i * 34} fill={['#f2a65a', '#f0b86f', '#f5cd8d', '#fbe3b5'][i]} />)}</g>
      {['#6fa39b', '#2f6f77', '#143a52'].map((c, i) => <polygon key={c} points={poly([[0, H], [0, LOW + 40 + i * 80], [W * (0.2 + 0.1 * i), LOW - 40 + i * 90], [W * (0.45 + 0.05 * i), LOW + 90 + i * 60], [W * (0.75 - 0.08 * i), LOW - 20 + i * 90], [W, LOW + 90 + i * 60], [W, H]])} fill={c} />)}
    </Svg>
  ),
  blots: () => (
    <Svg blend="multiply">
      {R(9, 14).map(([a, b, c], i) => <path key={i} d={blob(a * W, i % 2 ? b * 260 : H - b * 300, 90 + c * 150, c * 6, i)} fill={['#7cc6d9', '#f3a7a0', '#f8d57e', '#9fcf9a'][i % 4]} opacity={0.42} stroke={rgba('#3c4a66', 0.35)} strokeWidth={3} />)}
    </Svg>
  ),
  popup: (f) => (
    <Svg>
      {[['#7bb274', 0], ['#e4a13a', 1], ['#c94f3a', 2]].map(([c, i]) => {
        const n = Number(i);
        const h = (V ? 230 : 130) - n * 55;
        const k = 0.94 + 0.06 * Math.sin(f / 26 + n);
        return <g key={n} style={{filter: 'drop-shadow(0 -6px 8px rgba(0,0,0,.35))'}}><polygon points={poly([[0, H], ...Array.from({length: 9}, (_, j) => [(j / 8) * W, H - 30 - (j % 2 ? h * k : h * 0.45) + n * 8]), [W, H]])} fill={String(c)} /></g>;
      })}
      <path d={`M0 ${H - 16}H${W}`} stroke={INK} strokeWidth={6} strokeDasharray="20 14" />
    </Svg>
  ),
  scraps: () => <Svg>{R(12, 17).map(([a, b, c, d], i) => <polygon key={i} points={star(a * W, i % 2 ? 60 + b * 200 : H - 60 - b * 240, 46 + 50 * c, 4 + (i % 3), 0.78, d * 6)} fill={['#d9603b', '#3f7f74', '#e8b23c', '#4a5c8c'][i % 4]} style={{filter: 'drop-shadow(5px 7px 4px rgba(0,0,0,.35))'}} />)}</Svg>,

  // --- צורות ---
  synth: (f) => {
    const y = LOW - (V ? 0 : 70);
    return (
      <>
        <div style={{position: 'absolute', left: W - 300, top: V ? 60 : 40, width: 260, height: 260, borderRadius: 130, opacity: 0.85, background: 'repeating-linear-gradient(0deg, transparent 0 14px, rgba(0,0,0,0) 14px 14px, #0000 14px), linear-gradient(#ffd34d, #ff4fa3 60%, #a032d8)', WebkitMaskImage: 'repeating-linear-gradient(0deg, transparent 0 13px, #000 13px 46px)'}} />
        <Svg>
          <rect x={0} y={y} width={W} height={H - y} fill="rgba(20,4,44,.78)" />
          <g stroke="#ff4fa3" strokeWidth={4} opacity={0.95}>
            {Array.from({length: 17}, (_, i) => <line key={i} x1={W / 2 + (i - 8) * 60} y1={y} x2={W / 2 + (i - 8) * 330} y2={H} />)}
            {Array.from({length: 9}, (_, i) => { const t = ((i + (f % 24) / 24) / 9) ** 2.2; return <line key={i} x1={0} x2={W} y1={y + t * (H - y)} y2={y + t * (H - y)} />; })}
          </g>
        </Svg>
      </>
    );
  },
  stripes70: () => <Svg><g fill="none" strokeWidth={34}>{['#d9541e', '#e98a2b', '#f2b84b', '#7a3b1d'].map((c, i) => <path key={c} d={`M${-20} ${H - 330 + i * 34}H${W * 0.46}Q${W * 0.66 + i * -14} ${H - 330 + i * 34} ${W * 0.66} ${H + 20}`} stroke={c} transform={`translate(${-i * 34} 0)`} />)}</g></Svg>,
  medal: (f) => <Svg o={0.95}><defs><linearGradient id="gm" x1="0" y1="0" x2="1" y2="1" gradientTransform={`rotate(${f % 360} .5 .5)`}><stop offset="0" stopColor="#7a5417" /><stop offset=".45" stopColor="#ffe9a8" /><stop offset=".6" stopColor="#d6a033" /><stop offset="1" stopColor="#6b4712" /></linearGradient></defs><circle cx={W / 2} cy={V ? LOW + 150 : 150} r={V ? 120 : 74} fill="url(#gm)" stroke="#fff0c0" strokeWidth={5} />{ball(W / 2, V ? LOW + 150 : 150, V ? 74 : 46, '#d9a63c', '#5a3b0d')}</Svg>,
  onecircle: (f) => <Svg><circle cx={W * 0.8} cy={(V ? 290 : 190) + 12 * Math.sin(f / 30)} r={V ? 92 : 70} fill={ACCENT} /><path d={`M70 ${H - 130}H${W * 0.42}`} stroke={INK} strokeWidth={4} /></Svg>,
  swiss: () => <Svg><rect x={0} y={0} width={V ? 46 : 60} height={H} fill={ACCENT} /><rect x={W * 0.62} y={LOW + 40} width={W * 0.38} height={V ? 190 : 70} fill={ACCENT} /><g stroke={rgba(INK, 0.18)} strokeWidth={2}>{[1, 2, 3].map((i) => <line key={i} x1={(i * W) / 4} x2={(i * W) / 4} y1={0} y2={H} />)}</g></Svg>,
  cubes: (f) => {
    const s = V ? 90 : 70;
    const cube = (x: number, y: number, h: number, c: string, k: number) => (
      <g key={k} transform={`translate(${x} ${y})`}>
        <polygon points={poly([[0, -h - s / 2], [s, -h], [0, -h + s / 2], [-s, -h]])} fill={c} />
        <polygon points={poly([[-s, -h], [0, -h + s / 2], [0, s / 2], [-s, 0]])} fill={c} style={{filter: 'brightness(.72)'}} />
        <polygon points={poly([[s, -h], [0, -h + s / 2], [0, s / 2], [s, 0]])} fill={c} style={{filter: 'brightness(.5)'}} />
      </g>
    );
    return <Svg>{Array.from({length: Math.ceil(W / (s * 2)) + 1}, (_, i) => cube(i * s * 2, H - 90 - (i % 2) * 20, 60 + (V ? 90 : 40) * (1 + Math.sin(f / 30 + i * 1.4)), i % 3 === 1 ? ACCENT : '#7d92c9', i))}</Svg>;
  },
  // בכוונה בלי עמודות או ספרות: קישוט לא צריך להיראות כמו נתון אמיתי
  dotring: (f) => (
    <Svg>
      <g fill={rgba(INK, 0.35)}>{Array.from({length: 72}, (_, i) => <circle key={i} cx={W - 60 - (i % 12) * 34} cy={H - 60 - Math.floor(i / 12) * 34} r={5} />)}</g>
      <g fill="none" strokeWidth={34} transform={`rotate(${f * 0.5} ${V ? 170 : 130} ${H - (V ? 190 : 130)})`}><circle cx={V ? 170 : 130} cy={H - (V ? 190 : 130)} r={V ? 104 : 74} stroke={rgba(INK, 0.3)} /><path d={`M${V ? 170 : 130} ${H - (V ? 294 : 204)}a${V ? 104 : 74} ${V ? 104 : 74} 0 0 1 ${V ? 104 : 74} ${V ? 104 : 74}`} stroke={ACCENT} /></g>
    </Svg>
  ),
  field: (f) => <Svg>{R(150, 41).map(([a, b, c], i) => { const y = i % 2 ? b * 300 : H - b * 330; return <line key={i} x1={a * W} y1={y} x2={a * W + 60 * Math.cos(a * 7 + y / 160 + f / 60)} y2={y + 60 * Math.sin(a * 7 + y / 160 + f / 60)} stroke={i % 4 ? rgba(INK, 0.55) : ACCENT} strokeWidth={1.5 + 3 * c} strokeLinecap="round" />; })}</Svg>,
  bauhaus: (f) => (
    <Svg>
      <circle cx={W} cy={V ? 120 : 60} r={V ? 270 : 190} fill={ACCENT} />
      <rect x={0} y={LOW + 40} width={V ? 270 : 170} height={H} fill="#1d4e9e" />
      <polygon points={poly([[V ? 270 : 170, H], [V ? 270 : 170, LOW + 90], [V ? 620 : 420, H]])} fill="#f1b51c" />
      <g transform={`rotate(${f * 0.4} ${W - 170} ${H - 170})`}><path d={`M${W - 290} ${H - 170}a120 120 0 0 1 240 0Z`} fill={INK} /></g>
    </Svg>
  ),
  bento: () => {
    const g = 22;
    const cells = V ? [[0, 0, 1, 0.12], [0, 0.12, 1, 0.66], [0, 0.78, 0.58, 0.22], [0.58, 0.78, 0.42, 0.11], [0.58, 0.89, 0.42, 0.11]] : [[0, 0, 0.74, 1], [0.74, 0, 0.26, 0.34], [0.74, 0.34, 0.26, 0.33], [0.74, 0.67, 0.26, 0.33]];
    const hole = cells.map(([x, y, w, h]) => { const [a, b, c, d, r] = [x * W + g, y * H + g, w * W - 2 * g, h * H - 2 * g, 40]; return `M${a + r} ${b}h${c - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${d - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(c - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(d - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`; }).join('');
    return <Svg><path d={`M0 0H${W}V${H}H0Z${hole}`} fillRule="evenodd" fill={BG} />{cells.slice(V ? 3 : 1).map(([x, y, w, h], i) => <rect key={i} x={x * W + g} y={y * H + g} width={w * W - 2 * g} height={h * H - 2 * g} rx={40} fill={i ? ACCENT : INK} />)}</Svg>;
  },
  bigtype: (f) => <Svg o={0.2}>{Array.from({length: V ? 9 : 5}, (_, i) => <rect key={i} x={((f * (i % 2 ? 3 : -3) + i * 220) % W + W) % W - W * 0.3} y={i * 220 + 40} width={W * 0.5} height={i % 3 === 0 ? 110 : 34} fill={i % 3 === 0 ? ACCENT : INK} />)}</Svg>,
  facets: (f) => <Svg o={0.95}>{Array.from({length: 13}, (_, i) => { const w = W / 6; const x = Math.floor(i / 2) * w; const t = 60 * Math.sin(f / 70 + i); return <polygon key={i} points={i % 2 ? poly([[x, H], [x + w, H], [x + w / 2, LOW + 90 + t]]) : poly([[x - w / 2, LOW + 90 - t], [x + w / 2, LOW + 90 + t], [x, H]])} fill={ACCENT} style={{filter: `brightness(${0.45 + 0.12 * (i % 6)})`}} />; })}</Svg>,
  flaps: (f) => (
    <>
      {Array.from({length: 2}, (_, r) => (
        <div key={r} style={{position: 'absolute', left: 40, right: 40, ...(r ? {bottom: 50} : {top: V ? 190 : 40}), display: 'flex', gap: 8, opacity: V || !r ? 1 : 0}}>
          {R(V ? 12 : 20, 33 + r).map(([a, b], i) => {
            const settle = (i * 3 + r * 7) % 40;
            const t = f % 150;
            const ch = '●▲■◆ '[Math.floor((t < settle ? t + i * 3 : a * 5 + Math.floor(f / 150)) % 5)];
            return <div key={i} style={{flex: 1, height: 84, borderRadius: 8, background: 'linear-gradient(#2b2d2f 0 49%, #000 49% 51%, #1d1f20 51%)', color: b < 0.15 ? ACCENT : INK, fontFamily: "'Courier New', monospace", fontWeight: 700, fontSize: 56, lineHeight: '84px', textAlign: 'center'}}>{ch}</div>;
          })}
        </div>
      ))}
    </>
  ),
  newsbars: (f) => (
    <Svg>
      <rect x={0} y={V ? LOW + 60 : H - 60} width={W} height={V ? 96 : 60} fill={ACCENT} />
      <rect x={0} y={V ? LOW + 156 : H - 14} width={W} height={V ? 54 : 14} fill="#fff" />
      {Array.from({length: 14}, (_, i) => <rect key={i} x={((i * 180 - f * 5) % (W + 360) + W + 360) % (W + 360) - 180} y={V ? LOW + 176 : H - 34} width={110} height={V ? 14 : 8} fill={V ? '#0a1c3f' : '#fff'} opacity={0.55} />)}
      <polygon points={poly([[0, V ? 170 : 20], [W * 0.4, V ? 170 : 20], [W * 0.36, V ? 196 : 34], [0, V ? 196 : 34]])} fill={ACCENT} />
    </Svg>
  ),
  layers: (f) => <Svg>{[3, 2, 1].map((i) => { const d = (18 + 6 * Math.sin(f / 40)) * i; return <rect key={i} x={110 - d} y={(V ? 330 : 120) + d} width={W - 220} height={V ? 1060 : 760} rx={18} fill="none" stroke={i === 1 ? ACCENT : rgba(INK, 0.55)} strokeWidth={5} strokeDasharray={i === 1 ? '0' : '16 10'} />; })}</Svg>,
  clay: (f) => <>{[[-60, V ? 60 : -80, 260, '#1f9e94'], [W - 230, V ? 120 : -90, 300, '#ef7f56'], [-70, H - 260, 330, '#f2b33d'], [W - 270, H - 280, 340, '#4a86c9']].map(([x, y, d, c], i) => <div key={i} style={{position: 'absolute', left: Number(x), top: Number(y), width: Number(d), height: Number(d) * 0.9, background: String(c), borderRadius: `${48 + 8 * Math.sin(f / 9 + i)}% ${54 - 8 * Math.sin(f / 9 + i)}% 52% 48%`, boxShadow: 'inset -18px -22px 30px rgba(0,0,0,.28), inset 16px 18px 26px rgba(255,255,255,.45), 0 18px 26px rgba(90,42,30,.35)'}} />)}</>,
  stickers: (f) => (
    <Svg>
      {[[150, V ? 240 : 130, 88, 0], [W - 150, V ? 300 : 160, 76, 1], [170, LOW + 170, 96, 2], [W - 190, LOW + 150, 90, 3]].map(([x, y, r, i]) => (
        <g key={i} transform={`rotate(${(i % 2 ? 12 : -12) + 2 * Math.sin(f / 20 + i)} ${x} ${y})`} style={{filter: 'drop-shadow(5px 8px 5px rgba(0,0,0,.35))'}}>
          {i % 2 ? <polygon points={star(x, y, r, 5, 0.52)} fill={i === 1 ? '#ffd93b' : ACCENT} stroke="#fff" strokeWidth={18} strokeLinejoin="round" paintOrder="stroke" /> : <><circle cx={x} cy={y} r={r + 9} fill="#fff" />{ball(x, y, r - 8, i ? '#fff' : '#ffd93b', INK)}</>}
        </g>
      ))}
    </Svg>
  ),
  morph: (f) => {
    const n = 96;
    const t = (f % 180) / 60;
    const cx = W / 2;
    const cy = V ? H * 0.43 : H * 0.47;
    const rx = V ? W * 0.62 : W * 0.5;
    const ry = V ? H * 0.4 : H * 0.56;
    const sh = [(a: number) => 0.8 + 0.02 * Math.sin(a * 6), (a: number) => 0.8 + 0.1 * Math.cos(a * 4), (a: number) => 0.8 + 0.09 * Math.sin(a * 3)];
    const i = Math.floor(t) % 3;
    const k = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, (t % 1) * 1.6));
    const d = Array.from({length: n}, (_, j) => { const a = (j / n) * Math.PI * 2; const r = sh[i](a) * (1 - k) + sh[(i + 1) % 3](a) * k; return `${(cx + Math.cos(a) * rx * r).toFixed(1)} ${(cy + Math.sin(a) * ry * r).toFixed(1)}`; }).join('L');
    return <Svg><path d={`M0 0H${W}V${H}H0ZM${d}Z`} fillRule="evenodd" fill={ACCENT} /><path d={`M${d}Z`} fill="none" stroke={INK} strokeWidth={14} /></Svg>;
  },
  memphis: (f) => (
    <Svg>
      {R(20, 52).map(([a, b, c], i) => {
        const x = a * W;
        const y = i % 2 ? 50 + b * 260 : H - 50 - b * 290;
        const col = ['#1aa5a0', '#ffcf33', '#5b3fd1', '#ff6b4a'][i % 4];
        const rot = `rotate(${c * 360 + f * (i % 2 ? 0.6 : -0.6)} ${x} ${y})`;
        return i % 4 === 0 ? <path key={i} d={`M${x - 80} ${y}l32 -36l32 36l32 -36l32 36l32 -36`} fill="none" stroke={INK} strokeWidth={13} transform={rot} /> : i % 4 === 1 ? <circle key={i} cx={x} cy={y} r={30 + c * 34} fill={col} stroke={INK} strokeWidth={7} /> : i % 4 === 2 ? <polygon key={i} points={star(x, y, 58, 3, 0.5)} fill={col} stroke={INK} strokeWidth={7} transform={rot} /> : <rect key={i} x={x - 60} y={y - 16} width={120} height={32} fill={col} stroke={INK} strokeWidth={7} transform={rot} />;
      })}
    </Svg>
  ),
  liquid: (f) => (
    <Svg>
      {[[0.1, 0, 210], [0.45, -0.01, 150], [0.85, 0.01, 250], [0.05, 1, 230], [0.4, 1.01, 190], [0.82, 1, 280]].map(([x, y, r], i) => <path key={i} d={blob(x * W, y * H, r * (V ? 1 : 0.72), f / 22 + i, i)} fill={ACCENT} style={{filter: `brightness(${0.7 + 0.12 * (i % 4)})`}} />)}
      {R(8, 61).map(([a, b, c], i) => <circle key={i} cx={a * W} cy={i % 2 ? 230 + b * 90 + 18 * Math.sin(f / 18 + i) : LOW + b * 90 + 18 * Math.cos(f / 18 + i)} r={12 + 26 * c} fill={ACCENT} />)}
    </Svg>
  ),
  bubbles: (f) => <>{R(11, 71).map(([a, b, c], i) => { const d = 90 + c * 190; return <div key={i} style={{position: 'absolute', left: a * W - d / 2, top: (i % 2 ? b * 300 : H - b * 340) - d / 2 + 12 * Math.sin(f / 24 + i), width: d, height: d, borderRadius: d, background: 'radial-gradient(circle at 32% 26%, #fff 0 9%, rgba(255,255,255,.35) 22%, rgba(120,160,230,.18) 60%, rgba(255,120,210,.55) 94%)', boxShadow: '0 8px 20px rgba(40,60,130,.25)'}} />; })}</>,
  pictos: (f) => {
    const one = (x: number, k: number, i: number) => (
      <g key={i} transform={`translate(${x} ${H - 70}) scale(${V ? 1.25 : 0.72})`} stroke={i === Math.floor(f / 20) % 5 ? ACCENT : INK} fill={i === Math.floor(f / 20) % 5 ? ACCENT : INK} strokeWidth={26} strokeLinecap="round" strokeLinejoin="round">
        <circle cx={0} cy={-190} r={14} />
        <path d={`M0 -140L0 -85M0 -140L${-44} ${-120 + 36 * k}M0 -140L44 ${-120 - 36 * k}M0 -85L-26 0M0 -85L${30 + 16 * k} ${-14 - 30 * k}`} fill="none" />
      </g>
    );
    return <Svg>{[0, 1, 2, 3, 4].map((i) => one((W * (i + 0.5)) / 5, i % 3 === 0 ? 1 : i % 3 === 1 ? -0.4 : 0.4, i))}</Svg>;
  },
  flatstadium: () => (
    <Svg>
      <circle cx={W * 0.82} cy={V ? 230 : 140} r={V ? 100 : 74} fill="#ffc85c" />
      <path d={`M0 ${H}V${LOW + 60}Q${W / 2} ${LOW - 60} ${W} ${LOW + 60}V${H}Z`} fill="#5b76c9" />
      <path d={`M0 ${H}V${LOW + 160}Q${W / 2} ${LOW + 60} ${W} ${LOW + 160}V${H}Z`} fill="#22335b" />
      <rect x={0} y={H - (V ? 130 : 40)} width={W} height={140} fill="#56b870" />
      {[0.12, 0.88].map((x) => <g key={x} fill="#22335b"><rect x={x * W - 7} y={LOW - 90} width={14} height={260} /><rect x={x * W - 52} y={LOW - 140} width={104} height={56} rx={8} /></g>)}
    </Svg>
  ),
  burst: (f) => <Svg><polygon points={star(W * 0.85, V ? 260 : 150, (V ? 150 : 110) * (1 + 0.04 * Math.sin(f / 8)), 12, 0.7)} fill="#1fa7e0" stroke={INK} strokeWidth={12} /><polygon points={star(W * 0.13, LOW + 190, 130, 10, 0.66)} fill={ACCENT} stroke={INK} strokeWidth={12} /></Svg>,
  speed: (f) => <Svg o={0.8}>{R(46, 81).map(([a, b, c], i) => { const t = a * Math.PI * 2 + Math.floor(f / 5) * 0.03; const p = at([W / 2, H * 0.44], Math.max(W, H) * 0.95, t); const q = at([W / 2, H * 0.44], Math.max(W, H) * (V ? 0.47 : 0.45) + b * 120, t); return <polygon key={i} points={poly([[p[0] - 9 - 12 * c, p[1]], [p[0] + 9 + 12 * c, p[1]], q])} fill={INK} />; })}</Svg>,
  spy: (f) => <Svg><g fill="none" stroke="#fff" opacity={0.9}>{[0, 1, 2, 3].map((i) => <circle key={i} cx={W * 0.24} cy={LOW + 130} r={52 + i * 46 + ((f * 0.8) % 46)} strokeWidth={17} />)}</g><circle cx={W * 0.24} cy={LOW + 130} r={40} fill={ACCENT} /><polygon points={poly([[W, 0], [W, V ? 420 : 300], [W * 0.45, 0]])} fill={ACCENT} />{stick(W * 0.8, H - 60, V ? 2 : 1.1, 0.8, ACCENT, 17)}</Svg>,
  crowd: (f) => <Svg><g fill="#1c0d05">{R(26, 91).map(([a, b, c], i) => { const x = (i / 25) * W; const y = H - 60 - b * (V ? 90 : 40) - 10 * Math.abs(Math.sin(f / 9 + a * 6)); return <g key={i}><circle cx={x} cy={y - 74} r={32} /><path d={`M${x - 52} ${H}V${y - 20}Q${x} ${y - 66} ${x + 52} ${y - 20}V${H}Z`} />{c > 0.45 ? <path d={`M${x - 40} ${y - 10}L${x - 62} ${y - 150}M${x + 40} ${y - 10}L${x + 60} ${y - 140}`} stroke="#1c0d05" strokeWidth={20} strokeLinecap="round" /> : null}</g>; })}</g></Svg>,
  strings: () => { const p = [[120, V ? 230 : 140], [W - 150, V ? 330 : 190], [170, LOW + 90], [W - 130, LOW + 190]]; return <Svg><path d={`M${p[0]}L${p[1]}M${p[1]}L${p[3]}M${p[2]}L${p[3]}M${p[0]}L${p[2]}`.replace(/,/g, ' ')} stroke="#d8231f" strokeWidth={6} opacity={0.9} />{p.map(([x, y], i) => <g key={i}><circle cx={x + 5} cy={y + 8} r={19} fill="rgba(0,0,0,.4)" /><circle cx={x} cy={y} r={19} fill="#e8352c" /><circle cx={x - 6} cy={y - 6} r={6} fill="#ffb8b0" /></g>)}</Svg>; },
  guilloche: (f) => <Svg o={0.75}><g fill="none" stroke={INK} strokeWidth={2}>{Array.from({length: 12}, (_, i) => <ellipse key={i} cx={W - 170} cy={LOW + 150} rx={140} ry={48} transform={`rotate(${i * 15 + f * 0.1} ${W - 170} ${LOW + 150})`} />)}{Array.from({length: 7}, (_, i) => <path key={i} d={wave(60 + i * 12, 22, 34, i * 0.9, -20)} />)}</g>{frame(30, 8, INK)}{frame(46, 2, INK)}</Svg>,
  windows: () => <>{[[60, V ? 190 : 60, 330, 210], [W - 400, LOW + 60, 340, 220]].map(([x, y, w, h], i) => <div key={i} style={{position: 'absolute', left: x, top: y, width: w, height: h, background: '#c9c4d6', border: '5px outset #f2eefc', boxShadow: '8px 8px 0 rgba(0,0,0,.35)'}}><div style={{height: 38, background: 'linear-gradient(90deg, #2b2bd1, #ff8ad4)'}} /><div style={{margin: 14, height: h - 76, background: 'linear-gradient(#7df3ff, #ff9ddb)'}} /></div>)}</>,
  checker: () => <div style={{position: 'absolute', left: -W * 0.3, right: -W * 0.3, bottom: -20, height: H - LOW - 60, transform: 'perspective(500px) rotateX(48deg)', transformOrigin: 'bottom', background: 'repeating-conic-gradient(#ff8ad4 0 25%, #3a1d6e 0 50%) 0 0/120px 120px', opacity: 0.85, zIndex: -1}} />,
  pixelland: (f) => {
    const u = 24;
    const y = Math.floor((H - (V ? 210 : 100)) / u) * u;
    const heart = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'];
    return (
      <Svg style={{shapeRendering: 'crispEdges'}}>
        <rect x={0} y={y} width={W} height={H - y} fill="#7a4a25" /><rect x={0} y={y} width={W} height={u} fill="#4cc24a" />
        {Array.from({length: Math.ceil(W / u)}, (_, i) => (i * 7) % 5 < 2 ? <rect key={i} x={i * u} y={y + u} width={u} height={u} fill="#4cc24a" /> : <rect key={i} x={i * u} y={y + u * (3 + (i % 3))} width={u} height={u / 2} fill="#5c3517" />)}
        {[0, 1, 2].map((k) => heart.map((r, b) => r.split('').map((v, a) => (v === '1' ? <rect key={`${k}${a}${b}`} x={60 + k * 96 + a * 11} y={(V ? 180 : 40) + b * 11} width={11} height={11} fill="#ff4059" /> : null))))}
        <g transform={`translate(${W * 0.72} ${y - u * 3 - (Math.floor(f / 8) % 2) * u})`}><rect width={u * 2} height={u * 2} fill="#ffd93b" /><rect x={u / 2} y={u / 2} width={u} height={u} fill="#e89b1c" /></g>
      </Svg>
    );
  },

  // --- מסך וסרט ---
  vhs: (f) => (
    <Svg>
      <rect x={0} y={((f * 9) % (H + 300)) - 150} width={W} height={70} fill="#fff" opacity={0.13} />
      {R(26, Math.floor(f / 2) + 1).map(([a, b, c], i) => <rect key={i} x={a * W} y={H - 90 + b * 80} width={40 + 200 * c} height={5} fill="#fff" opacity={0.65} />)}
      {mono(70, V ? 230 : 130, 'PLAY ▶', 58, '#fff')}
      {mono(W - 70, H - 130, `0:00:${String(Math.floor(f / 30) % 60).padStart(2, '0')}`, 52, '#fff', 'end')}
    </Svg>
  ),
  cursor: (f) => <Svg>{mono(60, V ? 220 : 120, '> run analysis', 44, INK)}<rect x={60 + 14 * 27.5} y={(V ? 220 : 120) - 36} width={24} height={44} fill={INK} opacity={Math.floor(f / 14) % 2 ? 0 : 1} />{mono(60, H - 90, `[${'#'.repeat(Math.floor((f / 12) % 20)).padEnd(20, '.')}]`, 40, MUTED)}</Svg>,
  glitch: (f) => { const on = f % 47 < 4 && f > 10; return <Svg>{R(on ? 9 : 3, Math.floor(f / 2) + 3).map(([a, b, c], i) => <rect key={i} x={a * W * 0.6 - 60} y={i % 2 ? b * 300 : H - b * 340} width={160 + c * 500} height={8 + c * 26} fill={['#00e5ff', '#ff2a6d', '#ffffff'][i % 3]} opacity={0.75} />)}</Svg>; },
  hud: (f) => (
    <Svg>
      <g fill="none" stroke={ACCENT} strokeWidth={6}>
        {[[50, 50, 1, 1], [W - 50, 50, -1, 1], [50, H - 50, 1, -1], [W - 50, H - 50, -1, -1]].map(([x, y, a, b], i) => <path key={i} d={`M${x} ${y + 150 * b}V${y}H${x + 150 * a}`} />)}
        <circle cx={W - 180} cy={V ? 250 : 170} r={76} strokeDasharray="60 20" transform={`rotate(${f * 1.5} ${W - 180} ${V ? 250 : 170})`} />
        <circle cx={W - 180} cy={V ? 250 : 170} r={46} stroke={INK} strokeWidth={3} />
      </g>
      {R(7, Math.floor(f / 6) + 2).map(([a, b], i) => mono(80, LOW + 90 + i * 34, `${'/'.repeat(2 + Math.floor(a * 12))} ${'▪'.repeat(1 + Math.floor(b * 6))}`, 26, i % 3 ? rgba(ACCENT, 0.8) : INK))}
    </Svg>
  ),
  silent: () => <><Fill b="radial-gradient(ellipse 72% 68% at 50% 48%, transparent 60%, rgba(0,0,0,.9) 100%)" /><Svg>{frame(44, 4, rgba(INK, 0.75))}{[[44, 44, 0], [W - 44, 44, 90], [W - 44, H - 44, 180], [44, H - 44, 270]].map(([x, y, a], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${a})`} fill="none" stroke={INK} strokeWidth={5}><path d="M0 130C60 120 40 60 80 60S110 110 74 104M130 0C120 60 60 40 60 80" /></g>)}</Svg></>,
  scratches: (f) => <><Fill b="#fff" o={f % 9 === 4 ? 0.07 : 0} /><Svg o={0.6}>{R(5, Math.floor(f / 2) + 5).map(([a, b, c], i) => <line key={i} x1={a * W} x2={a * W + 6} y1={b * H * 0.5} y2={b * H * 0.5 + 200 + c * 700} stroke="#fff" strokeWidth={1 + c * 2} />)}</Svg></>,
  spray: () => <>{[[0.1, V ? 0.12 : 0.1, 230], [0.92, 0.88, 300], [0.05, 0.93, 200]].map(([x, y, r], i) => <div key={i} style={{position: 'absolute', left: x * W - r, top: y * H - r, width: r * 2, height: r * 2, background: `radial-gradient(circle, ${rgba(i === 1 ? '#22b8c9' : ACCENT, 0.85)} 0 20%, ${rgba(i === 1 ? '#22b8c9' : ACCENT, 0.4)} 45%, transparent 70%)`}} />)}<Svg>{R(90, 77).map(([a, b, c], i) => <circle key={i} cx={a * W} cy={i % 2 ? b * 380 : H - b * 420} r={1 + 5 * c * c} fill={ACCENT} opacity={0.8} />)}</Svg></>,
  drips: (f) => <Svg>{[0.06, 0.1, 0.15, 0.85, 0.91, 0.95].map((x, i) => { const y = V ? 230 : 120; const l = 90 + ((i * 67) % 150) + Math.min(80, (f % 300) * 0.4); return <g key={i} fill={i > 2 ? '#22b8c9' : ACCENT}><rect x={x * W - 7} y={y - 40} width={14} height={l} rx={7} /><circle cx={x * W} cy={y - 40 + l} r={11} /></g>; })}</Svg>,
};
