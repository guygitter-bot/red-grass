// טעינת תמונות + טקסטורות שמצוירות בקוד (כתמי אור, צל, כדורים, שלט סיום)
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
export const asset = (name) => `${import.meta.env.BASE_URL}assets/${name}`;

export async function loadTex(name, { repeat = false, aniso = 2 } = {}) {
  const t = await loader.loadAsync(asset(name));
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

/** עותק קטן של תמונה (לאור ולהשתקפויות לא צריך את הגודל המלא) */
export function shrink(tex, width) {
  const im = tex.image;
  return canvas(width, width / 2, (g, w, h) => {
    g.drawImage(im, 0, 0, w, h);
  });
}

function canvas(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// ריכוך: מקטינים ומגדילים בחזרה. לא g.filter = 'blur' – הוא מטשטש מחדש בכל ציור, ותקע טלפון שלם
function soften(g, w, h, k) {
  const small = document.createElement('canvas');
  small.width = Math.round(w / k);
  small.height = Math.round(h / k);
  const s = small.getContext('2d');
  s.imageSmoothingQuality = 'high';
  s.drawImage(g.canvas, 0, 0, small.width, small.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, w, h);
}

// צל עלים מנוקד: לבן = אור, כהה = צל. נמרח על הקרש ועל הקרקע לפי המקום בעולם
export function dappleTexture() {
  return canvas(512, 512, (g, w) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, w);
    let a = 7;
    const r = () => ((a = (a * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 46; k++) {
      const cx = r() * w;
      const cy = r() * w;
      const n = 5 + Math.floor(r() * 8);
      for (let i = 0; i < n; i++) {
        const x = cx + (r() - 0.5) * 120;
        const y = cy + (r() - 0.5) * 120;
        const s = 9 + r() * 20;
        const rot = r() * 6.3;
        g.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.35})`;
        for (const ox of [-w, 0, w]) {
          for (const oy of [-w, 0, w]) {
            g.beginPath();
            g.ellipse(x + ox, y + oy, s, s * 0.45, rot, 0, 7);
            g.fill();
          }
        }
      }
    }
    soften(g, w, w, 6);
  }, { srgb: false, repeat: true });
}

export function blobTexture() {
  return canvas(128, 128, (g) => {
    const s = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    s.addColorStop(0, 'rgba(255,255,255,1)');
    s.addColorStop(0.5, 'rgba(255,255,255,.55)');
    s.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, 128, 128);
  });
}

// הכדורים המתגלגלים: עטיפה לכל עולם
export function ballTexture(kind, color) {
  return canvas(512, 256, (g, w, h) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    let a = 99;
    const r = () => ((a = (a * 16807) % 2147483647) / 2147483647);
    if (kind === 'tomato') {
      const s = g.createLinearGradient(0, 0, 0, h);
      s.addColorStop(0, '#b8461a');
      s.addColorStop(0.16, '#dc3a1e');
      s.addColorStop(0.6, '#e02a1a');
      s.addColorStop(1, '#a81410');
      g.fillStyle = s;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        g.fillStyle = `rgba(255,190,120,${0.05 + r() * 0.1})`;
        g.fillRect(r() * w, r() * h, 1.5, 1.5);
      }
    } else if (kind === 'orange') {
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = r() > 0.5 ? 'rgba(255,205,110,.28)' : 'rgba(170,70,0,.22)';
        g.beginPath();
        g.arc(r() * w, r() * h, 1.6, 0, 7);
        g.fill();
      }
    } else if (kind === 'ball') {
      g.fillStyle = '#ffd43b';
      g.fillRect(0, h * 0.38, w, h * 0.24);
      g.fillStyle = '#fff';
      for (let i = 0; i < 6; i++) {
        g.save();
        g.translate((i + 0.5) * (w / 6), h / 2);
        g.beginPath();
        for (let k = 0; k < 10; k++) {
          const q = k % 2 ? 11 : 26;
          g.lineTo(Math.sin((k * Math.PI) / 5) * q, -Math.cos((k * Math.PI) / 5) * q);
        }
        g.fill();
        g.restore();
      }
    } else if (kind === 'beachball') {
      ['#f03e3e', '#ffffff', '#1c7ed6', '#ffffff', '#fcc419', '#ffffff'].forEach((c, i) => {
        g.fillStyle = c;
        g.fillRect((i * w) / 6, 0, w / 6 + 1, h);
      });
    } else if (kind === 'gumball') {
      // סוכרייה מפוספסת בספירלה
      for (let y = 0; y < h; y += 2) {
        for (let i = 0; i < 8; i++) {
          g.fillStyle = i % 2 ? '#ffffff' : i % 4 ? '#7ae0c3' : color;
          g.fillRect((((i * w) / 8 + y * 1.1) % w) - 1, y, w / 8 + 2, 2);
          g.fillRect((((i * w) / 8 + y * 1.1) % w) - 1 - w, y, w / 8 + 2, 2);
        }
      }
    } else if (kind === 'planet') {
      const bands = ['#ffb36b', '#e87a3e', '#ffd9a0', '#c95a3a', '#ffb98a', '#e8925a', '#fff0c9'];
      for (let y = 0; y < h; y += 1) {
        g.fillStyle = bands[Math.floor((y / h) * 13 + Math.sin(y * 0.21) * 0.5 + 7) % 7];
        g.fillRect(0, y, w, 1);
      }
      g.fillStyle = '#b8402c';
      g.beginPath();
      g.ellipse(w * 0.3, h * 0.6, 34, 17, 0, 0, 7);
      g.fill();
      soften(g, w, h, 3);
    } else if (kind === 'pearl') {
      const s = g.createLinearGradient(0, 0, w, h);
      ['#fff6f4', '#f3dfee', '#e3f1f6', '#fdf0e2', '#f6e2ee', '#fff6f4'].forEach((c, i) => s.addColorStop(i / 5, c));
      g.fillStyle = s;
      g.fillRect(0, 0, w, h);
    } else if (kind === 'boulder') {
      for (let i = 0; i < 700; i++) {
        g.fillStyle = [`rgba(60,48,36,${r() * 0.3})`, `rgba(205,190,165,${r() * 0.35})`, `rgba(86,120,50,${r() * 0.35})`][Math.floor(r() * 3)];
        g.beginPath();
        g.ellipse(r() * w, r() * h, 3 + r() * 16, 2 + r() * 9, r() * 3, 0, 7);
        g.fill();
      }
    } else {
      for (let i = 0; i < 90; i++) {
        g.fillStyle = r() > 0.4 ? 'rgba(150,175,225,.22)' : 'rgba(255,255,255,.7)';
        g.beginPath();
        g.arc(r() * w, r() * h, 6 + r() * 22, 0, 7);
        g.fill();
      }
      soften(g, w, h, 6);
    }
  });
}

/** שלט עם שם מעל מכונית במרוץ */
export function nameTexture(name, color) {
  return canvas(256, 72, (g, w, h) => {
    g.font = '800 38px Rubik, sans-serif';
    g.direction = 'rtl';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const wide = Math.min(w - 8, g.measureText(name).width + 44);
    g.fillStyle = '#1c2f38';
    g.beginPath();
    g.roundRect((w - wide) / 2, 6, wide, 54, 18);
    g.fill();
    g.fillStyle = color;
    g.fillRect((w - wide) / 2 + 16, 50, wide - 32, 5);
    g.fillStyle = '#fff4d9';
    g.fillText(name, w / 2, 31, w - 40);
  });
}

export function finishTexture(accent) {
  return canvas(1024, 192, (g, w, h) => {
    g.fillStyle = accent;
    g.fillRect(0, 0, w, h);
    const q = 32;
    for (let x = 0; x < w / q; x++) {
      for (const y of [0, 1, 4, 5]) {
        g.fillStyle = (x + y) % 2 ? '#fff' : '#1d1d1f';
        g.fillRect(x * q, y * q, q, q);
      }
    }
    g.fillStyle = accent;
    g.fillRect(w / 2 - 200, 0, 400, h);
    g.fillStyle = '#fff';
    g.font = '900 140px Rubik, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.direction = 'rtl';
    g.fillText('סיום', w / 2, h / 2 + 8);
  });
}
