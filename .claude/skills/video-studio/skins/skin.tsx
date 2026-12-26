// החיבור בין הסגנון (skins.ts) לתבניות: גופן, צורת אותיות, תמונה מעובדת ושכבות ציור. בלי `style` – הכול כאן לא פעיל.
import React, {useEffect, useRef, useState} from 'react';
import {continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {DATA, SKIN, INK, BG, ACCENT, FONT, rgba} from '../theme';
import {LAYERS} from './Layers';
import {bake} from './bake';

export const DISPLAY = SKIN?.font ? `'Skin', ${FONT}` : FONT;
const BIG = 54; // מהגודל הזה – גופן וצורה של הסגנון; טקסט קטן נשאר Rubik וקריא
const lumOf = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255; };
// צבע טקסט על משטח בצבע ההדגשה
export const ON_ACCENT = SKIN && lumOf(ACCENT) > 0.6 ? '#141414' : '#ffffff';
const DARK_BG = lumOf(BG) < 0.5;

// שני קובצי גופן (עברית + לטינית וספרות) תחת שם אחד
export const useSkinFont = () => {
  const [handle] = useState(() => (SKIN?.font ? delayRender('skin font') : null));
  useEffect(() => {
    if (handle === null || !SKIN?.font) return;
    const he = 'U+0590-05FF,U+20AA,U+FB1D-FB4F';
    const la = 'U+0000-058F,U+2000-20A9,U+20AB-20CF,U+2100-22FF';
    Promise.all(([['hebrew', he], ['latin', la]] as const).map(([s, r]) => new FontFace('Skin', `url(${staticFile(`fonts/skins/${SKIN?.font}-${s}.woff2`)})`, {weight: '300 900', unicodeRange: r}).load()))
      .then((ff) => {
        ff.forEach((x) => (document.fonts as unknown as {add: (y: FontFace) => void}).add(x));
        continueRender(handle);
      })
      .catch((e) => {
        console.warn('skin font', e);
        continueRender(handle);
      });
  }, [handle]);
};

const FRAGILE = /distress|80s|vinyl|doodle|pixels|hatch|glitch|gemstones|scribble|iso/;
// גוון בהיר של צבע ההדגשה (בניאון – שהמילה המודגשת לא תיבלע בזוהר שלה)
const tint = (hex: string, k: number) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[16, 8, 0].map((b) => Math.round(((n >> b) & 255) + (255 - ((n >> b) & 255)) * k)).join(',')})`; };
const halo = (c: string, px = 5) => [`0 0 ${px}px ${c}`, `0 0 ${px}px ${c}`, `0 0 ${px * 2}px ${c}`, `0 0 ${px * 4}px ${c}`].join(', ');

// העיצוב של טקסט לפי הגודל והצבע שלו
export const skinText = (size: number, color: string): React.CSSProperties => {
  if (!SKIN) return {};
  if (size < BIG) return {textShadow: halo(BG, 3)};
  // גופנים עם מרקם נמרחים כשהם קטנים – רק לכותרת הראשית ולמספר הגדול
  const plain = size < 100 && FRAGILE.test(SKIN.font ?? '');
  const s: React.CSSProperties = {fontFamily: plain ? FONT : DISPLAY, fontSize: size * (plain ? 1 : SKIN.fs ?? 1), textShadow: halo(rgba(BG, 0.92), 6), ...(SKIN.word ? {unicodeBidi: 'isolate' as const} : {})};
  const u = size / 100;
  switch (SKIN.title) {
    case 'neon':
      return {...s, color: color === ACCENT ? tint(ACCENT, 0.5) : '#ffffff', textShadow: `0 0 ${4 * u}px ${BG}, 0 0 ${10 * u}px ${ACCENT}, 0 0 ${26 * u}px ${ACCENT}, 0 0 ${60 * u}px ${BG}, 0 0 ${60 * u}px ${BG}`};
    case 'outline':
      return {...s, WebkitTextStroke: `${12 * u}px #0b0b0b`, paintOrder: 'stroke fill', textShadow: `${6 * u}px ${7 * u}px 0 #0b0b0b`};
    case 'block':
      return {...s, WebkitTextStroke: `${9 * u}px ${BG}`, paintOrder: 'stroke fill', textShadow: `${6 * u}px ${7 * u}px 0 ${color === ACCENT ? rgba(INK, 0.95) : ACCENT}`};
    case 'split':
      return {...s, textShadow: `${-4.5 * u}px 0 0 #ff2a55, ${4.5 * u}px 0 0 #19d3ff, 0 0 ${10 * u}px ${BG}, 0 0 ${22 * u}px ${BG}, 0 0 ${40 * u}px ${BG}`};
    case 'puffy':
      return {...s, WebkitTextStroke: `${10 * u}px #fff6ec`, paintOrder: 'stroke fill', textShadow: `0 ${8 * u}px 0 rgba(90,42,30,.35), 0 ${14 * u}px ${18 * u}px rgba(90,42,30,.4)`};
    case 'metal':
      if (color === ACCENT) return {...s, textShadow: `0 ${3 * u}px 0 ${rgba(BG, 1)}, 0 0 ${16 * u}px ${BG}`};
      return {...s, color: 'transparent', textShadow: 'none', backgroundImage: DARK_BG ? 'linear-gradient(180deg, #fff6d5 10%, #e9bf5b 48%, #8c5f17 54%, #ffe39a 90%)' : 'linear-gradient(180deg, #7f8fb8 5%, #17296b 46%, #dfe8ff 53%, #2b3f8f 92%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', filter: `drop-shadow(0 0 ${5 * u}px ${BG}) drop-shadow(0 ${3 * u}px ${2 * u}px ${BG})`};
    default:
      return s;
  }
};

// מילים בתוך משבצת (מכתב כופר, לוח המראות, מדבקה, בועה). null = טקסט רגיל
const SCRAPS = [['#f6e27a', '#151515'], ['#ffffff', '#151515'], ['#151515', '#ffffff'], ['#d9483b', '#ffffff'], ['#8fc1c7', '#151515']];
export const wordBox = (size: number, i: number): React.CSSProperties | null => {
  if (!SKIN?.word || size < BIG) return null;
  const pad = `${size * 0.03}px ${size * 0.16}px`;
  const base: React.CSSProperties = {display: 'inline-block', padding: pad, margin: `${size * 0.05}px ${size * 0.05}px`, textShadow: 'none'};
  if (SKIN.word === 'ransom') {
    const [b, c] = SCRAPS[(i * 3 + 1) % 5];
    return {...base, background: b, color: c, transform: `rotate(${[-3, 2, -1.5, 3.5][i % 4]}deg)`, fontFamily: i % 2 ? FONT : DISPLAY, boxShadow: '3px 5px 6px rgba(0,0,0,.4)'};
  }
  if (SKIN.word === 'flap') return {...base, background: 'linear-gradient(#303234 0 49%, #050505 49% 51%, #212324 51%)', borderRadius: 8, boxShadow: '0 4px 10px rgba(0,0,0,.5)'};
  if (SKIN.word === 'sticker') return {...base, background: '#fff', borderRadius: size * 0.22, transform: `rotate(${i % 2 ? 1.6 : -1.6}deg)`, boxShadow: '4px 6px 6px rgba(0,0,0,.3)'};
  return {...base, background: '#fff', border: `${size * 0.05}px solid #0f0f0f`, borderRadius: size * 0.12, transform: `rotate(${i % 2 ? 1 : -1}deg)`};
};

// שכבת ציור לפי הפריים של הסרטון כולו
export const Layer: React.FC<{at: 'back' | 'over' | 'top'}> = ({at}) => {
  const f = useCurrentFrame();
  const list = SKIN?.[at];
  return list ? <div style={{position: 'absolute', inset: 0, pointerEvents: 'none', isolation: at === 'back' ? 'isolate' : undefined}}>{list.map((k) => <React.Fragment key={k}>{LAYERS[k](f)}</React.Fragment>)}</div> : null;
};

// תמונה מעובדת לסגנון (פעם אחת לכל תמונה)
const cache = new Map<string, Promise<HTMLCanvasElement>>();
const baked = (src: string) => {
  let p = cache.get(src);
  if (!p) {
    p = new Promise((ok, bad) => {
      const img = new Image();
      img.onload = () => {
        try {
          const [k, n] = SKIN?.photo ?? ['plain'];
          ok(bake(k, n, img, {bg: BG, ink: INK, accent: ACCENT, w: DATA.width, h: DATA.height}));
        } catch (e) {
          bad(e);
        }
      };
      img.onerror = bad;
      img.src = staticFile(src);
    });
    cache.set(src, p);
  }
  return p;
};
export const SkinPhoto: React.FC<{src: string; style: React.CSSProperties}> = ({src, style}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const [handle] = useState(() => delayRender(`bake ${src}`));
  useEffect(() => {
    baked(src).then((c) => {
      const el = ref.current;
      if (el) {
        el.width = c.width;
        el.height = c.height;
        el.getContext('2d')?.drawImage(c, 0, 0);
      }
      continueRender(handle);
    }).catch((e) => {
      throw e;
    });
  }, [src, handle]);
  return <canvas ref={ref} style={style} />;
};

// תנועה "קופצת" (סטופ מושן, פיקסלים): מקפיאים את הפריים לכל n פריימים
export const stepped = (f: number) => (SKIN?.step ? Math.floor(f / SKIN.step) * SKIN.step : f);

// טקסט שמתחלק למשבצות כשהסגנון דורש זאת; אחרת – הטקסט כמו שהוא
export const words = (t: string, size: number, from = 0): React.ReactNode =>
  !SKIN?.word || size < BIG ? t : t.split(' ').filter(Boolean).map((w, i) => <React.Fragment key={i}><span style={wordBox(size, i + from) ?? undefined}>{w}</span> </React.Fragment>);
// סמל / פס בצבעי הסגנון: רקע של לוח מידע
export const panel = (def: string) => (SKIN ? rgba(BG, 0.86) : def);
// החשכה על תמונה: תמונה מעובדת כבר בצבעי הסגנון, אז פחות
export const wash = (d: number) => (SKIN ? d * 0.55 : d);
// הבהרה / החשכה עדינה מאחורי אזור הטקסט, מעל התמונה המעובדת
export const Scrim: React.FC = () => (SKIN ? <div style={{position: 'absolute', inset: 0, background: `radial-gradient(ellipse 78% ${DATA.height > DATA.width ? 24 : 46}% at 50% 47%, ${rgba(BG, 0.62)} 30%, transparent 100%)`}} /> : null);
