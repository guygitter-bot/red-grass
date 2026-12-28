// תא הטייס מבפנים, לכל סוג מטוס: לוח מכשירים חי, מסגרות חלון, מושבים, הגה או מקל. העין ב-(0,0,0), מסתכלת ל-‎-z
import * as THREE from 'three';
import { dial, engine, hud, nav, pfd } from './gauges.js';
import { rng } from '../lib/geo.js';

function grain(seed, base, spread) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const im = x.createImageData(256, 256);
  const r = rng(seed);
  for (let i = 0; i < 65536; i += 1) {
    const v = base + (r() - 0.5) * spread;
    im.data.set([v, v, v, 255], i * 4);
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}

export function buildCockpit(spec, map, env) {
  const root = new THREE.Group();
  const bump = grain(4, 128, 110);
  const mk = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, bumpMap: bump, bumpScale: 0.6, ...o });
  const kind = spec.cockpit;
  const tone = { ga: [0x2b2a29, 0x7b6f60], fighter: [0x24282b, 0x4d565b], cargo: [0x35403a, 0x59645a], liner: [0x3d444b, 0x8c8a83] }[kind];
  const M = {
    panel: mk({ color: tone[0] }), wall: mk({ color: tone[1] }), black: mk({ color: 0x0d0e0f, roughness: 0.92 }), leather: mk({ color: kind === 'ga' ? 0x5a3b26 : 0x1c1e20, roughness: 0.65 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.35, metalness: 0.9 }), knob: mk({ color: 0x17191b, roughness: 0.5 }), red: mk({ color: 0xa81d14, roughness: 0.5 }), yellow: mk({ color: 0xd8a21a, roughness: 0.5 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.045, envMapIntensity: 1, depthWrite: false, side: THREE.DoubleSide }),
  };
  Object.values(M).forEach((m) => {
    m.envMap = env;
  });
  const add = (g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, parent = root) => {
    const q = new THREE.Mesh(g, m);
    q.position.set(x, y, z);
    q.rotation.set(rx, ry, rz);
    q.castShadow = m !== M.glass;
    q.receiveShadow = true;
    parent.add(q);
    return q;
  };
  const box = (w, h, d, m, ...a) => add(new THREE.BoxGeometry(w, h, d), m, ...a);
  /** מוט בין שתי נקודות – למסגרות החלון */
  const bar = (a, b, r, m, flat = 1) => {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const L = A.distanceTo(B);
    const q = add(new THREE.CylinderGeometry(r, r, L, 10).scale(1, 1, flat), m, ...A.clone().add(B).multiplyScalar(0.5));
    q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    return q;
  };
  const screens = [];
  const screen = (w, h, pw, ph, draw, x, y, z, rx = 0, ry = 0, every = 4) => {
    const c = document.createElement('canvas');
    c.width = pw;
    c.height = ph;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.set(rx, ry, 0);
    root.add(g);
    box(w + 0.028, h + 0.028, 0.022, M.black, 0, 0, -0.013, 0, 0, 0, g);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
    g.add(m);
    for (let i = 0; i < 5; i += 1) for (const s of [-1, 1]) box(0.011, 0.008, 0.006, M.knob, (i - 2) * w * 0.2, s * (h / 2 + 0.009), 0.001, 0, 0, 0, g);
    screens.push({ x: c.getContext('2d'), c, t, draw, every, m, n: screens.length });
    return m;
  };
  const r = rng(spec.id.length * 77);
  const knobs = (n, w, h, x, y, z, rx = 0, parent = root) => {
    for (let i = 0; i < n; i += 1) {
      const kx = x + (r() - 0.5) * w;
      const ky = y + (r() - 0.5) * h;
      if (r() < 0.5) add(new THREE.CylinderGeometry(0.0065, 0.0075, 0.014, 12).rotateX(Math.PI / 2), M.knob, kx, ky, z + 0.006, rx, 0, 0, parent);
      else {
        box(0.013, 0.018, 0.004, M.black, kx, ky, z + 0.002, rx, 0, 0, parent);
        add(new THREE.CylinderGeometry(0.0022, 0.0028, 0.014, 6).rotateX(1.1 + r() * 0.9), M.metal, kx, ky, z + 0.008, rx, 0, 0, parent);
      }
    }
  };
  let stick;
  let lever;

  // מחיצה מתחת ללוח: במסך לאורך רואים גם את הרצפה
  box(3, 2, 0.03, M.black, 0, -1.6, -0.88);

  if (kind === 'fighter') {
    // לוח קדמי: שלושה מסכים מתחת לגגון ותצוגה עילית
    box(0.86, 0.46, 0.05, M.panel, 0, -0.50, -0.80, -0.14);
    screen(0.2, 0.2, 384, 384, (x, w, h, s) => engine(x, w, h, s, spec.id === 'fighter1' || spec.heli ? 2 : 1, true), -0.265, -0.43, -0.755, -0.14, 0.1, 6);
    screen(0.2, 0.2, 384, 384, (x, w, h, s) => nav(x, w, h, s, map, true), 0.265, -0.43, -0.755, -0.14, -0.1, 6);
    screen(0.23, 0.23, 420, 420, (x, w, h, s) => pfd(x, w, h, s), 0, -0.55, -0.755, -0.14, 0, 4);
    knobs(26, 0.78, 0.05, 0, -0.30, -0.773, -0.14);
    knobs(14, 0.12, 0.2, -0.36, -0.6, -0.755, -0.14);
    knobs(14, 0.12, 0.2, 0.36, -0.6, -0.755, -0.14);
    // גגון
    const sh = new THREE.CylinderGeometry(0.47, 0.52, 0.34, 28, 1, true, Math.PI * 0.62, Math.PI * 0.76).rotateX(Math.PI / 2 - 0.05).scale(1, 0.42, 1);
    M.shade = M.black.clone();
    M.shade.side = THREE.DoubleSide;
    add(sh, M.shade, 0, -0.415, -0.85);
    box(0.25, 0.07, 0.26, M.black, 0, -0.245, -0.90);
    // זכוכית התצוגה העילית
    add(new THREE.PlaneGeometry(0.3, 0.24), M.glass, 0, -0.07, -0.93, -0.25);
    bar([-0.152, -0.22, -0.9], [-0.152, 0.03, -0.96], 0.006, M.black);
    bar([0.152, -0.22, -0.9], [0.152, 0.03, -0.96], 0.006, M.black);
    // קונסולות צד
    for (const s of [-1, 1]) {
      box(0.24, 0.05, 1.1, M.panel, s * 0.42, -0.62, -0.2);
      box(0.045, 0.55, 1.75, M.wall, s * 0.56, -0.5, -0.35);
      add(new THREE.CapsuleGeometry(0.028, 1.65, 6, 12).rotateX(Math.PI / 2), M.black, s * 0.545, -0.215, -0.42);
      const g = new THREE.Group();
      g.position.set(s * 0.42, -0.594, -0.2);
      g.rotation.x = -Math.PI / 2;
      root.add(g);
      knobs(34, 0.17, 0.95, 0, 0, 0, 0, g);
    }
    // קשת החופה והמסגרת
    const arch = (z, w, h, y, rr) => {
      const p = [];
      for (let i = 0; i <= 28; i += 1) {
        const a = (i / 28) * Math.PI;
        p.push(new THREE.Vector3(Math.cos(a) * w, y + Math.sin(a) * h, z + Math.sin(a) * 0.12));
      }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 40, rr, 8), M.black);
    };
    arch(-0.98, 0.53, 0.60, -0.24, 0.021);
    arch(0.55, 0.56, 0.68, -0.22, 0.03);
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.02, 0.02, 0.015, 16).rotateX(Math.PI / 2), M.glass, s * 0.4, 0.2, -0.93);
    // מראות
    for (const s of [-1, 1]) box(0.12, 0.05, 0.02, M.metal, s * 0.27, 0.285, -0.86, 0.2, s * -0.4, s * -0.45);
    stick = new THREE.Group();
    stick.position.set(0, -0.92, -0.42);
    root.add(stick);
    add(new THREE.CylinderGeometry(0.016, 0.024, 0.3, 12), M.black, 0, 0.12, 0, 0, 0, 0, stick);
    add(new THREE.CapsuleGeometry(0.026, 0.09, 6, 14), M.black, 0, 0.32, 0.004, -0.15, 0, 0, stick);
    add(new THREE.SphereGeometry(0.009, 10, 8), M.red, 0.012, 0.392, -0.008, 0, 0, 0, stick);
    lever = new THREE.Group();
    lever.position.set(-0.41, -0.6, -0.3);
    root.add(lever);
    box(0.03, 0.09, 0.03, M.metal, 0, 0.045, 0, 0, 0, 0, lever);
    add(new THREE.CapsuleGeometry(0.03, 0.08, 6, 12).rotateX(Math.PI / 2), M.black, 0.012, 0.105, 0, 0, 0, 0, lever);
    box(0.012, 0.03, 0.012, M.yellow, 0.31, -0.37, -0.772);
    box(0.5, 0.18, 0.5, M.leather, 0, -0.98, 0.02);
  } else {
    // מטוסים עם הגאים: לוח רחב, מסגרות שמשה, שני מושבים
    const ga = kind === 'ga';
    const one = ga && !spec.eye[0];           // מטוס ריסוס: טייס אחד באמצע, וכנף נמוכה
    const W = ga ? 0.62 : 1.02;               // חצי רוחב התא
    const cx = -spec.eye[0];                  // מרכז התא ביחס לעין
    const zP = ga ? -0.74 : -0.92;
    const top = ga ? -0.19 : -0.27;
    const ph = ga ? 0.38 : 0.5;
    box(W * 2, ph, 0.05, M.panel, cx, top - ph / 2, zP - 0.02, -0.08);
    if (ga) {
      const q = ['asi', 'att', 'alt', 'turn', 'hdg', 'vsi'];
      screen(0.44, 0.292, 1024, 680, (x, w, h, s) => {
        x.fillStyle = '#26282a';
        x.fillRect(0, 0, w, h);
        q.forEach((k, i) => {
          dial(x, w * ((i % 3) + 0.5) / 3, h * (Math.floor(i / 3) + 0.5) / 2, w * 0.142, k, s);
        });
      }, 0, top - 0.165, zP + 0.035, -0.08, 0, 4);
      screen(0.21, 0.2, 384, 384, (x, w, h, s) => nav(x, w, h, s, map), one ? 0.36 : cx + 0.12, top - 0.13, zP + 0.03, -0.08, 0, 8);
      screen(0.13, 0.13, 256, 256, (x, w, h, s) => {
        x.fillStyle = '#26282a';
        x.fillRect(0, 0, w, h);
        dial(x, 128, 128, 108, 'rpm', s);
      }, one ? -0.36 : cx + 0.38, top - 0.1, zP + 0.03, -0.08, 0, 8);
      knobs(22, 0.8, 0.03, cx, top - 0.345, zP + 0.02, -0.08);
      // מכסה המנוע שרואים קדימה
      add(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.52, 0.30, 1.75), new THREE.MeshStandardMaterial({ color: 0xdadcda, roughness: 0.3, envMap: env }), cx, -0.56, -2.72);
      add(new THREE.CylinderGeometry(0.62, 0.62, 0.4, 28, 1, true, Math.PI * 0.64, Math.PI * 0.72).rotateX(Math.PI / 2).scale(1, 0.3, 1), new THREE.MeshStandardMaterial({ color: 0x101112, roughness: 0.95, side: THREE.DoubleSide }), cx, top - 0.172, zP - 0.12);
    } else {
      const n = spec.engines || (kind === 'cargo' ? 4 : 2);
      const P = (x, w, h, s) => pfd(x, w, h, s);
      const Nv = (x, w, h, s) => nav(x, w, h, s, map);
      screen(0.25, 0.25, 448, 448, P, -0.09, top - 0.19, zP + 0.035, -0.08, 0, 4);
      screen(0.25, 0.25, 420, 420, Nv, 0.20, top - 0.19, zP + 0.035, -0.08, 0, 7);
      screen(0.25, 0.25, 420, 420, (x, w, h, s) => engine(x, w, h, s, n), cx, top - 0.19, zP + 0.035, -0.08, 0, 7);
      screen(0.25, 0.25, 256, 256, Nv, cx * 2 - 0.20, top - 0.19, zP + 0.035, -0.08, 0, 16);
      screen(0.25, 0.25, 256, 256, P, cx * 2 + 0.09, top - 0.19, zP + 0.035, -0.08, 0, 11);
      box(W * 1.9, 0.055, 0.34, M.black, cx, top + 0.02, zP - 0.03, 0.04);
      box(W * 1.15, 0.075, 0.06, M.panel, cx, top + 0.035, zP + 0.115, -0.1);
      knobs(34, W * 1.05, 0.04, cx, top + 0.036, zP + 0.146, -0.1);
      // קונסולה מרכזית וידיות מנוע
      box(0.42, 0.34, 0.95, M.panel, cx, -0.78, -0.42, 0.12);
      const g = new THREE.Group();
      g.position.set(cx, -0.605, -0.4);
      g.rotation.x = -Math.PI / 2 + 0.12;
      root.add(g);
      knobs(46, 0.38, 0.8, 0, 0, 0.0, 0, g);
      lever = new THREE.Group();
      lever.position.set(cx, -0.66, -0.52);
      root.add(lever);
      for (let i = 0; i < n; i += 1) {
        const lx = (i - (n - 1) / 2) * 0.05;
        box(0.016, 0.2, 0.02, M.metal, lx, 0.1, 0, 0, 0, 0, lever);
        box(0.042, 0.035, 0.05, M.black, lx, 0.21, 0, 0, 0, 0, lever);
      }
      // לוח עילי
      box(0.62, 0.05, 0.62, M.panel, cx, 0.52, -0.32, 0.34);
      const o = new THREE.Group();
      o.position.set(cx, 0.492, -0.33);
      o.rotation.x = Math.PI / 2 + 0.34;
      root.add(o);
      knobs(70, 0.56, 0.56, 0, 0, 0, 0, o);
    }
    // מסגרות השמשה
    const yb = top + (ga ? 0.03 : 0.05);
    const yt = ga ? 0.27 : 0.40;
    const zb = zP - (ga ? 0.12 : 0.2);
    const zt = zP + (ga ? 0.32 : 0.36);
    const fr = ga ? 0.013 : 0.021;
    const posts = ga ? [-1, 1] : kind === 'cargo' ? [-1, -0.7, 0, 0.7, 1] : [-0.94, 0, 0.94];
    for (const p of posts) {
      const bend = 1 - Math.abs(p) * 0.25;
      bar([cx + p * W, yb, zb * bend + (1 - bend) * -0.3], [cx + p * W * 0.9, yt, zt * bend + (1 - bend) * -0.1], fr, M.wall, 1.6);
    }
    const rail = (y, z, w) => {
      const p = [];
      for (let i = 0; i <= 16; i += 1) {
        const t = (i / 16) * 2 - 1;
        const bend = 1 - Math.abs(t) * 0.25;
        p.push(new THREE.Vector3(cx + t * w, y, z * bend + (1 - bend) * -0.2));
      }
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 30, fr * 1.1, 8), M.wall);
    };
    rail(yb, zb, W);
    rail(yt, zt, W * 0.92);
    if (kind === 'cargo') {
      // חלונות תחתונים כמו במטוס תובלה
      for (const s of [-1, 1]) bar([cx + s * W, yb - 0.02, -0.55], [cx + s * W, -0.62, -0.5], 0.03, M.wall);
    }
    // תקרה ודפנות
    box(W * 2.1, 0.06, 1.9, M.wall, cx, yt + (ga ? 0.04 : 0.16), zt + 0.95);
    for (const s of [-1, 1]) {
      const sx = cx + s * (W + 0.03);
      box(0.05, 0.9, 2.2, M.wall, sx, (ga ? -0.24 : -0.27) - 0.45, 0.05);
      bar([sx, yb - 0.05, -0.12], [sx - s * 0.08, yt + 0.05, 0.02], fr * 1.1, M.wall, 1.8);
      bar([sx, yb - 0.05, 0.72], [sx - s * 0.08, yt + 0.05, 0.72], fr * 1.3, M.wall, 2);
      box(0.06, 0.1, 1.9, M.wall, sx - s * 0.06, yt + 0.07, 0.4);
      // מושבים
      const qx = cx + s * Math.abs(cx);
      if (Math.abs(qx) > 0.05) {
        box(0.44, 0.7, 0.13, M.leather, qx, -0.42, 0.33, -0.12);
        box(0.24, 0.17, 0.09, M.leather, qx, 0.03, 0.39, -0.1);
        box(0.44, 0.13, 0.46, M.leather, qx, -0.8, 0.08);
      }
    }
    // כנף עליונה שרואים מהחלון
    if (ga) {
      const wm = new THREE.MeshStandardMaterial({ color: 0xd6d8d6, roughness: 0.4, envMap: env });
      for (const s of [-1, 1]) {
        box(4.8, 0.14, 1.5, wm, cx + s * 3.05, one ? -1.65 : 0.44, one ? -0.6 : 0.15, 0, 0, one ? s * 0.045 : 0);
        if (!one) bar([cx + s * 0.62, -0.75, 0.1], [cx + s * 2.6, 0.38, 0.1], 0.028, wm, 1.8);
      }
    }
    const yoke = (x) => {
      const g = new THREE.Group();
      g.position.set(x, ga ? -0.44 : -0.52, ga ? -0.44 : -0.52);
      root.add(g);
      const w = new THREE.Group();
      g.add(w);
      const p = [[-0.13, 0.075], [-0.145, 0.02], [-0.12, -0.045], [-0.05, -0.05], [0, -0.02], [0.05, -0.05], [0.12, -0.045], [0.145, 0.02], [0.13, 0.075]].map(([a, b]) => new THREE.Vector3(a, b, 0));
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 50, 0.0155, 10), M.black, 0, 0, 0, 0, 0, 0, w);
      box(0.075, 0.055, 0.03, M.black, 0, -0.02, 0, 0, 0, 0, w);
      add(new THREE.CylinderGeometry(0.014, 0.014, 0.4, 12).rotateX(Math.PI / 2), M.metal, 0, -0.02, -0.21, 0, 0, 0, g);
      if (!ga) box(0.05, 0.5, 0.06, M.panel, 0, -0.28, -0.03, 0, 0, 0, g);
      g.userData.w = w;
      return g;
    };
    stick = [yoke(0), yoke(cx * 2)];
    if (ga) {
      lever = new THREE.Group();
      lever.position.set(cx - 0.02, top - 0.3, zP + 0.06);
      root.add(lever);
      add(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 8).rotateX(Math.PI / 2), M.metal, 0, 0, 0, 0, 0, 0, lever);
      add(new THREE.SphereGeometry(0.018, 14, 10), M.black, 0, 0, 0.07, 0, 0, 0, lever);
      add(new THREE.SphereGeometry(0.016, 14, 10), M.red, cx + 0.06, top - 0.3, zP + 0.1);
    }
  }
  // תצוגה עילית: מצוירת רחוק כדי שתתאים לעולם שבחוץ
  let hudMesh = null;
  if (kind === 'fighter') {
    const c = document.createElement('canvas');
    c.width = 768;
    c.height = 640;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    hudMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3333), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.95, depthTest: true, depthWrite: false, toneMapped: false }));
    hudMesh.position.set(0, 0.0, -0.975);
    root.add(hudMesh);
    // פיקסלים לרדיאן: מרחק הזכוכית / רוחב
    screens.push({ x: c.getContext('2d'), c, t, draw: (x, w, h, s) => hud(x, w, h, s, (768 / 0.4) * 0.975), every: 2, n: 1 });
  }
  // להבי הרוטור שעוברים מעל השמשה
  let blades = null;
  if (spec.heli) {
    blades = new THREE.Group();
    blades.position.set(-spec.eye[0], 1.55, 0.6 - spec.eye[2]);
    const bm = new THREE.MeshBasicMaterial({ color: 0x0c0d0e, transparent: true, opacity: 0.34, depthWrite: false });
    for (let i = 0; i < 4; i += 1) add(new THREE.BoxGeometry(7, 0.03, 0.5).translate(3.9, 0, 0).rotateY((i * Math.PI) / 2), bm, 0, 0, 0, 0, 0, 0, blades).castShadow = false;
    root.add(blades);
  }
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 12 });
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.01;
  root.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xbfd6ee, 0x4a4238, 0.9);
  root.add(hemi);
  let frame = 0;
  return {
    root, sun, hemi, hudMesh,
    update(s, ctl, info, dark) {
      frame += 1;
      for (const q of screens) {
        if (frame > 4 && (frame + q.n) % q.every) continue;
        q.draw(q.x, q.c.width, q.c.height, info);
        q.t.needsUpdate = true;
        if (q.m && q.m.material.color) q.m.material.color.setScalar(kind === 'ga' && dark ? 0.5 : dark ? 0.8 : 1.15);
      }
      if (blades) blades.rotation.y = -s.time * 29;
      if (Array.isArray(stick)) {
        for (const y of stick) {
          y.userData.w.rotation.z = -ctl.roll * 0.9;
          y.position.z = (kind === 'ga' ? -0.44 : -0.52) + ctl.pitch * 0.07;
        }
      } else if (stick) stick.rotation.set(ctl.pitch * 0.22, 0, -ctl.roll * 0.22);
      if (lever) {
        if (kind === 'ga') lever.position.z = -0.74 + 0.1 - s.throttle * 0.07;
        else if (kind === 'fighter') lever.position.z = -0.16 - s.throttle * 0.2 - s.ab * 0.05;
        else lever.rotation.x = 0.45 - s.throttle * 0.85;
      }
    },
    dispose() {
      root.traverse((o) => {
        o.geometry?.dispose();
        if (o.isMesh) o.material.dispose?.();
      });
      screens.forEach((q) => {
        q.t.dispose();
      });
      bump.dispose();
    },
  };
}
