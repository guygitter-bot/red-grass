// טקסטורות שנוצרות בקוד: רעש שחוזר על עצמו וגלים
import * as THREE from 'three';
import { ihash } from '../lib/geo.js';

const tex = (data, n, aniso, srgb = false) => {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

function layer(n, cells, seed) {
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i += 1) g[i] = ihash(i % cells, Math.floor(i / cells), seed);
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y += 1) {
    const fy = (y / n) * cells;
    const j = Math.floor(fy);
    const v = fy - j;
    const sv = v * v * (3 - 2 * v);
    const a = j * cells;
    const b = ((j + 1) % cells) * cells;
    for (let x = 0; x < n; x += 1) {
      const fx = (x / n) * cells;
      const i = Math.floor(fx);
      const u = fx - i;
      const su = u * u * (3 - 2 * u);
      const i1 = (i + 1) % cells;
      out[y * n + x] = (g[a + i] * (1 - su) + g[a + i1] * su) * (1 - sv) + (g[b + i] * (1 - su) + g[b + i1] * su) * sv;
    }
  }
  return out;
}
function fbmTile(n, base, oct, seed) {
  const out = new Float32Array(n * n);
  let amp = 0.5;
  let sum = 0;
  for (let o = 0; o < oct; o += 1) {
    const l = layer(n, base * 2 ** o, seed + o);
    for (let i = 0; i < out.length; i += 1) out[i] += l[i] * amp;
    sum += amp;
    amp *= 0.55;
  }
  for (let i = 0; i < out.length; i += 1) out[i] = Math.min(1, Math.max(0, (out[i] / sum - 0.5) * 1.7 + 0.5));
  return out;
}

/** R רעש רך · G רעש אחר · B גרגרי · A כתמים */
export function noiseTexture(n, aniso) {
  const a = fbmTile(n, 4, 6, 1);
  const b = fbmTile(n, 6, 5, 40);
  const c = fbmTile(n, 48, 3, 80);
  const d = fbmTile(n, 16, 4, 120);
  const o = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i += 1) {
    o[i * 4] = a[i] * 255;
    o[i * 4 + 1] = b[i] * 255;
    o[i * 4 + 2] = c[i] * 255;
    o[i * 4 + 3] = d[i] * 255;
  }
  return tex(o, n, aniso);
}

/** גלים: סכום של עשרות גלים בכיוון הרוח. RG = שיפוע, B = גובה */
export function waveTexture(n, aniso) {
  const h = new Float32Array(n * n);
  const waves = [];
  for (let k = 0; k < 46; k += 1) {
    const r = ihash(k, 1, 5);
    const len = 2 + Math.floor(r * r * 26);
    const ang = 0.35 + (ihash(k, 2, 5) - 0.5) * 2.1;
    waves.push([Math.round(Math.cos(ang) * len), Math.round(Math.sin(ang) * len), ihash(k, 3, 5) * 6.283, 1 / (2 + len) ** 0.9]);
  }
  const rough = fbmTile(n, 24, 3, 9);
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      let s = 0;
      for (const [i, j, p, a] of waves) {
        const w = Math.sin(((i * x + j * y) / n) * 6.28318 + p);
        s += (1 - Math.abs(w)) * a * 0.7 + w * a * 0.5;
      }
      h[y * n + x] = s + rough[y * n + x] * 0.18;
    }
  }
  const o = new Uint8Array(n * n * 4);
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of h) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const k = y * n + x;
      const dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)];
      const dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
      o[k * 4] = Math.max(0, Math.min(255, 127.5 + dx * 900));
      o[k * 4 + 1] = Math.max(0, Math.min(255, 127.5 + dy * 900));
      o[k * 4 + 2] = ((h[k] - lo) / (hi - lo)) * 255;
      o[k * 4 + 3] = 255;
    }
  }
  return tex(o, n, aniso);
}

export async function noise3D(url) {
  const raw = await gunzip(url);
  const n = 64 ** 3;
  const out = new Uint8Array(n * 2);
  for (let c = 0; c < 2; c += 1) {
    for (let i = 0; i < n; i += 1) {
      const p = i % 64 === 0 ? 0 : out[(i - 1) * 2 + c];
      out[i * 2 + c] = (p + raw[c * n + i]) & 255;
    }
  }
  const t = new THREE.Data3DTexture(out, 64, 64, 64);
  t.format = THREE.RGFormat;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

export async function gunzip(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  const buf = new Uint8Array(await r.arrayBuffer());
  // יש שרתים שפורסים את הדחיסה בעצמם
  if (buf[0] !== 0x1f || buf[1] !== 0x8b) return buf;
  return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** תמונה אחת עם ריבועי חומרים -> מערך טקסטורות. n = כמה שכבות, cols = כמה בשורה, size = גודל שכבה בזיכרון */
export async function layers(url, cols, n, size, aniso) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const s = bmp.width / cols;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  const data = new Uint8Array(size * size * 4 * n);
  // הופכים את השורות: בטקסטורה השורה הראשונה היא התחתונה
  x.setTransform(1, 0, 0, -1, 0, size);
  for (let i = 0; i < n; i += 1) {
    x.drawImage(bmp, (i % cols) * s, Math.floor(i / cols) * s, s, s, 0, 0, size, size);
    data.set(x.getImageData(0, 0, size, size).data, size * size * 4 * i);
  }
  bmp.close();
  const t = new THREE.DataArrayTexture(data, size, size, n);
  t.format = THREE.RGBAFormat;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  // אחרי ההעלאה לכרטיס המסך אין צורך בעותק בזיכרון
  t.onUpdate = () => {
    t.image.data = null;
    t.onUpdate = null;
  };
  return t;
}

export async function leafTexture(url, aniso) {
  const t = await new THREE.TextureLoader().loadAsync(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}
