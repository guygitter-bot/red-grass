// עיבוד תמונה אמיתית לסגנון: פעם אחת לכל תמונה, על canvas (לא מסנן שרץ בכל פריים – זה איטי). דטרמיניסטי: אקראיות עם seed קבוע.
type RGB = [number, number, number];
export type Pal = {bg: string; ink: string; accent: string; w: number; h: number};

const rgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const css = (c: RGB) => `rgb(${c.map((v) => Math.round(v)).join(',')})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lum = (r: number, g: number, b: number) => (0.3 * r + 0.59 * g + 0.11 * b) / 255;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = Math.round(w);
  c.height = Math.round(h);
  return [c, c.getContext('2d', {willReadFrequently: true}) as CanvasRenderingContext2D] as const;
};
// חיתוך כמו object-fit: cover
const cover = (img: HTMLImageElement, w: number, h: number, filter = 'none') => {
  const [c, x] = canvas(w, h);
  const k = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight);
  x.filter = filter;
  x.drawImage(img, (c.width - img.naturalWidth * k) / 2, (c.height - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
  x.filter = 'none';
  return [c, x] as const;
};

// תמונה מוקטנת עם בהירות מאוזנת (מתיחה בין אחוזון 3 ל-97) – כדי שגם צילום כהה ייצא ברור
const sample = (img: HTMLImageElement, p: Pal, n: number, blur = 0) => {
  const w = p.w > p.h ? n : Math.round((n * p.w) / p.h);
  const h = p.w > p.h ? Math.round((n * p.h) / p.w) : n;
  const [, x] = cover(img, w, h, blur ? `blur(${blur}px)` : 'none');
  const d = x.getImageData(0, 0, w, h).data;
  const L = new Float32Array(w * h);
  for (let i = 0; i < L.length; i++) L[i] = lum(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
  const s = Array.from(L).sort((a, b) => a - b);
  const lo = s[Math.floor(s.length * 0.03)];
  const hi = Math.max(lo + 0.15, s[Math.floor(s.length * 0.97)]);
  for (let i = 0; i < L.length; i++) L[i] = clamp((L[i] - lo) / (hi - lo));
  const at = (a: number, b: number) => Math.min(h - 1, Math.max(0, b | 0)) * w + Math.min(w - 1, Math.max(0, a | 0));
  return {w, h, d, L, at, col: (i: number): RGB => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]};
};

const paint = (w: number, h: number, fn: (i: number, x: number, y: number) => RGB) => {
  const [c, x] = canvas(w, h);
  const im = x.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++)
    for (let a = 0; a < w; a++, i++) {
      const q = fn(i, a, y);
      im.data[i * 4] = q[0];
      im.data[i * 4 + 1] = q[1];
      im.data[i * 4 + 2] = q[2];
      im.data[i * 4 + 3] = 255;
    }
  x.putImageData(im, 0, 0);
  return c;
};

const HALF = 1280; // הצד הארוך בעיבודי פיקסלים

export const bake = (kind: string, n: number | undefined, img: HTMLImageElement, p: Pal): HTMLCanvasElement => {
  const bg = rgb(p.bg);
  const ink = rgb(p.ink);
  const acc = rgb(p.accent);
  const isDark = lum(...bg) < lum(...ink);
  const D = isDark ? bg : ink; // הגוון הכהה של הסגנון
  const LT = isDark ? ink : bg;
  // מפת גוונים: כהה → הדגשה → בהיר
  const ramp = (l: number, mid = 0.55): RGB => (l < 0.5 ? mix(D, mix(mix(D, LT, 0.5), acc, mid), l * 2) : mix(mix(mix(D, LT, 0.5), acc, mid), LT, l * 2 - 1));
  const filt = (f: string) => cover(img, p.w, p.h, f)[0];
  const edges = (s: ReturnType<typeof sample>, r = 1) => {
    const e = new Float32Array(s.L.length);
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        const gx = s.L[s.at(x + r, y)] - s.L[s.at(x - r, y)];
        const gy = s.L[s.at(x, y + r)] - s.L[s.at(x, y - r)];
        e[y * s.w + x] = Math.hypot(gx, gy);
      }
    return e;
  };

  switch (kind) {
    case 'gray':
      return filt('grayscale(1) contrast(1.15)');
    case 'dark':
      return filt('grayscale(1) contrast(1.2) brightness(.55)');
    case 'noir':
      return filt('grayscale(1) contrast(1.75) brightness(.85)');
    case 'old':
      return filt('grayscale(1) sepia(.25) contrast(1.35) blur(1.2px)');
    case 'sepia':
      return filt('sepia(.65) contrast(1.08)');
    case 'warm':
      return filt('saturate(1.12) contrast(1.06) sepia(.08)');
    case 'cool':
      return filt('saturate(1.25) hue-rotate(-8deg) brightness(1.1) contrast(1.05)');
    case 'soft':
      return filt('saturate(1.15) contrast(.95)');
    case 'fade':
      return filt('grayscale(.85) contrast(.8) brightness(1.3)');
    case 'duo':
    case 'warmduo': {
      const s = sample(img, p, HALF);
      return paint(s.w, s.h, (i) => ramp(s.L[i], kind === 'duo' ? 0.7 : 0.35));
    }
    case 'poster': {
      const s = sample(img, p, HALF, 4);
      const k = n ?? 5;
      return paint(s.w, s.h, (i) => ramp(Math.min(k - 1, Math.floor(s.L[i] * k)) / (k - 1), 0.75));
    }
    case 'cut': {
      // גזרי נייר: מעט צבעים מהתמונה עצמה, עם צל דק בין השכבות
      const s = sample(img, p, HALF, 5);
      const k = n ?? 6;
      const q = (i: number) => Math.min(k - 1, Math.floor(s.L[i] * k));
      return paint(s.w, s.h, (i, x, y) => {
        const c = s.col(i);
        const st = (v: number) => (Math.round((v / 255) * 5) / 5) * 255;
        const base: RGB = mix([st(c[0]), st(c[1]), st(c[2])], ramp(q(i) / (k - 1), 0.6), 0.35);
        return q(s.at(x - 4, y - 5)) > q(i) ? mix(base, [0, 0, 0], 0.28) : base;
      });
    }
    case 'thresh': {
      const s = sample(img, p, HALF, 2);
      return paint(s.w, s.h, (i) => mix(D, LT, clamp((s.L[i] - 0.45) * 14)));
    }
    case 'ink': {
      const s = sample(img, p, HALF, 2.5);
      const e = edges(s, 2);
      const k = n ?? 3;
      return paint(s.w, s.h, (i) => mix(mix(bg, ink, isDark ? 0 : 0.62 * (1 - Math.min(k, Math.floor(s.L[i] * (k + 1))) / k)), ink, clamp((e[i] - 0.13) * 6)));
    }
    case 'lines': {
      // ציור קו: 0 – עט, 1 – גיר / קו בהיר, 2 – צבעוני
      const s = sample(img, p, HALF, 1.6);
      const e = edges(s, 2);
      const r = rng(7);
      return paint(s.w, s.h, (i, x, y) => {
        const rough = n === 0 ? 1 : 0.55 + 0.45 * r();
        const line = clamp((e[i] - 0.075) * 8) * rough;
        const tone = isDark ? s.L[i] : 1 - s.L[i];
        const hatch = tone > 0.62 && (x + y) % 9 < 2 ? 0.42 * rough : 0;
        const base = n === 2 ? mix(bg, s.col(i), ((x * 2 + y) % 11 < 8 ? 0.72 : 0.25) * (0.7 + 0.3 * r())) : bg;
        return mix(base, ink, Math.max(line, hatch));
      });
    }
    case 'glow': {
      const s = sample(img, p, HALF, 1.6);
      const e = edges(s, 2);
      const [c0, x0] = canvas(s.w, s.h);
      x0.drawImage(paint(s.w, s.h, (i) => mix(mix(bg, acc, 0.22 * s.L[i]), mix(acc, [255, 255, 255], 0.45), clamp((e[i] - 0.09) * 7))), 0, 0);
      const [c, x] = canvas(s.w, s.h);
      x.drawImage(c0, 0, 0);
      x.globalCompositeOperation = 'lighter';
      x.filter = 'blur(7px)';
      x.drawImage(c0, 0, 0);
      return c;
    }
    case 'water': {
      const s = sample(img, p, HALF, 6);
      const e = edges(sample(img, p, HALF, 1.4), 2);
      const r = rng(5);
      return paint(s.w, s.h, (i) => {
        const c = s.col(i);
        const m = Math.max(...c, 1);
        const vivid: RGB = [clamp(c[0] / m) * 255, clamp(c[1] / m) * 255, clamp(c[2] / m) * 255];
        const wash = 0.18 + 0.72 * (1 - Math.floor(s.L[i] * 5) / 5);
        return mix(mix(bg, mix(c, vivid, 0.35), wash), ink, clamp((e[i] - 0.1) * 4) * (0.5 + 0.3 * r()));
      });
    }
    case 'rgb': {
      const s = sample(img, p, HALF);
      const o = Math.round((n ?? 10) * 0.6);
      return paint(s.w, s.h, (i, x, y) => {
        const band = kind === 'rgb' && Math.floor(y / 46) % 7 === 3 ? o * 2 : 0;
        return [s.d[s.at(x + o + band, y) * 4], s.d[s.at(x + band, y) * 4 + 1], s.d[s.at(x - o + band, y) * 4 + 2]];
      });
    }
    case 'pixel': {
      const s = sample(img, p, (n ?? 72) * (p.w > p.h ? 1.6 : 1.8));
      const [c, x] = canvas(p.w, p.h);
      x.imageSmoothingEnabled = false;
      x.drawImage(paint(s.w, s.h, (i) => s.col(i).map((v) => Math.round(v / 42) * 42) as RGB), 0, 0, p.w, p.h);
      return c;
    }
    case 'tilt': {
      const [c, x] = cover(img, p.w, p.h, 'saturate(1.5) contrast(1.12)');
      const b = cover(img, p.w, p.h, 'saturate(1.5) contrast(1.12) blur(14px)')[0];
      const [m, y] = canvas(p.w, p.h);
      y.drawImage(b, 0, 0);
      y.globalCompositeOperation = 'destination-in';
      const g = y.createLinearGradient(0, 0, 0, p.h);
      ['1:0', '1:.18', '0:.34', '0:.5', '1:.68', '1:1'].forEach((t) => {
        const [a, o] = t.split(':');
        g.addColorStop(Number(o), `rgba(0,0,0,${a})`);
      });
      y.fillStyle = g;
      y.fillRect(0, 0, p.w, p.h);
      x.drawImage(m, 0, 0);
      return c;
    }
    case 'half':
    case 'comic': {
      const step = n ?? 12;
      const s = sample(img, p, Math.round(Math.max(p.w, p.h) / step), 0);
      let c: HTMLCanvasElement;
      let x: CanvasRenderingContext2D;
      if (kind === 'comic') {
        const q = sample(img, p, HALF, 3);
        const e = edges(q, 2);
        const [c1, x1] = canvas(p.w, p.h);
        x1.drawImage(
          paint(q.w, q.h, (i) => mix(mix(q.col(i).map((v) => clamp(Math.round((v / 255) * 4) / 4 + 0.08) * 255) as RGB, bg, q.L[i] > 0.75 ? 0.6 : 0.1), ink, clamp((e[i] - 0.12) * 7))),
          0, 0, p.w, p.h,
        );
        [c, x] = [c1, x1];
        x.fillStyle = 'rgba(0,0,0,.34)';
      } else {
        [c, x] = canvas(p.w, p.h);
        x.fillStyle = p.bg;
        x.fillRect(0, 0, p.w, p.h);
        x.fillStyle = p.ink;
      }
      for (let b = 0; b < s.h; b++)
        for (let a = 0; a < s.w; a++) {
          const v = 1 - s.L[b * s.w + a];
          const r = step * (kind === 'comic' ? (v > 0.55 ? 0.34 : 0) : 0.72 * Math.sqrt(v));
          if (r < 0.8) continue;
          x.beginPath();
          x.arc((a + (b % 2 ? 0.75 : 0.25)) * step, (b + 0.5) * step, r, 0, 7);
          x.fill();
        }
      return c;
    }
    case 'riso': {
      const step = 9;
      const [c, x] = canvas(p.w, p.h);
      x.fillStyle = p.bg;
      x.fillRect(0, 0, p.w, p.h);
      x.globalCompositeOperation = 'multiply';
      const s = sample(img, p, Math.round(Math.max(p.w, p.h) / step));
      [p.accent, p.ink].forEach((col, k) => {
        x.fillStyle = col;
        for (let b = 0; b < s.h; b++)
          for (let a = 0; a < s.w; a++) {
            const v = k ? clamp(1.25 * (1 - s.L[b * s.w + a]) - 0.25) : clamp(1 - Math.abs(s.L[b * s.w + a] - 0.45) * 1.6);
            const r = step * 0.74 * Math.sqrt(v);
            if (r < 0.8) continue;
            x.beginPath();
            x.arc((a + (b % 2 ? 0.75 : 0.25)) * step + (k ? 0 : 7), (b + 0.5) * step + (k ? 0 : 5), r, 0, 7);
            x.fill();
          }
      });
      return c;
    }
    case 'engrave': {
      const step = n ?? 7;
      const s = sample(img, p, Math.round(Math.max(p.w, p.h) / 4), 1);
      const [c, x] = canvas(p.w, p.h);
      x.fillStyle = p.bg;
      x.fillRect(0, 0, p.w, p.h);
      x.fillStyle = p.ink;
      for (let y0 = -60; y0 < p.h + 60; y0 += step) {
        const top: string[] = [];
        const pts: [number, number, number][] = [];
        for (let a = 0; a <= p.w; a += 4) {
          const y = y0 + 22 * Math.sin(a / 170);
          const v = 1 - s.L[s.at((a / p.w) * s.w, (y / p.h) * s.h)];
          pts.push([a, y, step * 0.62 * clamp(v * 1.15 - 0.08)]);
        }
        void top;
        x.beginPath();
        pts.forEach(([a, y, t], i) => (i ? x.lineTo(a, y - t) : x.moveTo(a, y - t)));
        for (let i = pts.length - 1; i >= 0; i--) x.lineTo(pts[i][0], pts[i][1] + pts[i][2]);
        x.fill();
      }
      return c;
    }
    case 'stipple': {
      const s = sample(img, p, 640);
      const [c, x] = canvas(p.w, p.h);
      x.fillStyle = p.bg;
      x.fillRect(0, 0, p.w, p.h);
      const r = rng(11);
      for (let i = 0; i < 90000; i++) {
        const a = r();
        const b = r();
        const j = s.at(a * s.w, b * s.h);
        if (r() > s.L[j] ** 1.5) continue;
        x.fillStyle = css(mix(s.col(j), r() < 0.18 ? acc : ink, 0.45));
        x.beginPath();
        x.arc(a * p.w, b * p.h, 1.2 + 2.6 * r(), 0, 7);
        x.fill();
      }
      return c;
    }
    case 'ascii': {
      const cw = 15;
      const s = sample(img, p, Math.round(Math.max(p.w, p.h) / cw));
      const [c, x] = canvas(p.w, p.h);
      x.fillStyle = p.bg;
      x.fillRect(0, 0, p.w, p.h);
      x.font = `700 ${cw * 1.25}px monospace`;
      const G = ' .:-=+*#%@';
      for (let b = 0; b < s.h; b++)
        for (let a = 0; a < s.w; a++) {
          const v = s.L[b * s.w + a];
          x.fillStyle = css(mix(bg, ink, 0.2 + 0.75 * v));
          x.fillText(G[Math.min(9, Math.floor(v * 10))], (a * p.w) / s.w, ((b + 0.85) * p.h) / s.h);
        }
      return c;
    }
    case 'tri':
    case 'glass': {
      const s = sample(img, p, 640, 2);
      const [c, x] = canvas(p.w, p.h);
      const cell = kind === 'tri' ? 46 : 62;
      const r = rng(3);
      const nx = Math.ceil(p.w / cell) + 1;
      const ny = Math.ceil(p.h / cell) + 1;
      const pt = Array.from({length: (nx + 1) * (ny + 1)}, (_, i) => [((i % (nx + 1)) - 0.5 + (r() - 0.5) * 0.7) * cell, (Math.floor(i / (nx + 1)) - 0.5 + (r() - 0.5) * 0.7) * cell]);
      for (let b = 0; b < ny; b++)
        for (let a = 0; a < nx; a++) {
          const q = b * (nx + 1) + a;
          const quad = [pt[q], pt[q + 1], pt[q + nx + 2], pt[q + nx + 1]];
          const tris = kind === 'glass' && r() < 0.35 ? [quad] : r() < 0.5 ? [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]] : [[quad[0], quad[1], quad[3]], [quad[1], quad[2], quad[3]]];
          tris.forEach((t) => {
            const mx = t.reduce((m, v) => m + v[0], 0) / t.length;
            const my = t.reduce((m, v) => m + v[1], 0) / t.length;
            const j = s.at((mx / p.w) * s.w, (my / p.h) * s.h);
            let col = s.col(j);
            if (kind === 'glass') {
              const m = Math.max(...col, 60);
              col = mix(col, [(col[0] / m) ** 1.8 * 255, (col[1] / m) ** 1.8 * 255, (col[2] / m) ** 1.8 * 255], 0.55);
            }
            col = mix(col, r() < 0.5 ? [255, 255, 255] : [0, 0, 0], 0.1 * r());
            x.beginPath();
            t.forEach((v, i) => (i ? x.lineTo(v[0], v[1]) : x.moveTo(v[0], v[1])));
            x.closePath();
            x.fillStyle = css(col);
            x.fill();
            x.strokeStyle = kind === 'glass' ? '#08070b' : css(col);
            x.lineWidth = kind === 'glass' ? 6 : 1.2;
            x.stroke();
          });
        }
      return c;
    }
    default:
      return filt('none');
  }
};
