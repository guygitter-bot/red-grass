// המשרד התלת־ממדי: משרד זכוכית על גג של מגדל בתוך עיר גדולה. במרכז הגג משרד עגול למנהל, ולכל בוט חדר
// עם קירות זכוכית שקופים (בלי תקרה) על דק עץ, מחובר בשביל אבן. מסביב קו רקיע של מגדלים, למטה הרחובות, למעלה השמיים –
// שעת זהב ביום, לילה עם אורות העיר ונורות דולקות במצב לילה (לפי html.dark).
// (העיצוב והקוד שלנו; בהשראת הסגנון של Agents Office – בלי קוד או קבצים משם.)
// כל בוט הוא דמות (person.js) שיושבת ליד השולחן. בוט שעובד מקליד והמחשב שלו זוהר; בוט שהעביר לו עבודה (from)
// קם, הולך בשביל דרך המרכז לעמדה שלו ומדבר איתו, וכשהעבודה נגמרת חוזר. בוט פנוי קם מדי פעם להסתכל על העיר.
// createOffice(canvas, opts) -> { setAgents, dispose, project, podPoint, zoomBy, home } ; הסצנה נבנית פעם אחת והסטטוס נדחף אליה.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildPerson, posePerson } from './person.js';
import { lookOf } from './looks.js';
import { desk, floorPlan, FACE, HUB, pathBetween, pathLength, pointAt, POD, seat, visitorSpot, windowSpot } from './layout.js';

const WALK = 1.35; // מטר לשנייה
const SLAB = 0.14; // עובי הדק

// יום (שעת זהב) ולילה
const THEMES = {
  light: { skyTop: '#5d8fd6', skyMid: '#f2c79b', skyLow: '#f7dcc0', fog: '#e9c9a8', hemiSky: '#cfe2ff', hemiGround: '#a08060', hemi: 0.9, sun: 2.4, sunColor: '#ffd9a8', windows: 0.05, bulbs: 0.15, exposure: 1.0, stars: 0 },
  dark: { skyTop: '#03050d', skyMid: '#0b1430', skyLow: '#26304f', fog: '#151c36', hemiSky: '#6f84c8', hemiGround: '#140e1c', hemi: 0.55, sun: 0.55, sunColor: '#a8c0ff', windows: 1.25, bulbs: 2.2, exposure: 1.1, stars: 1 },
};
const themeNow = () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light');

const box = (w, h, d, m, x = 0, y = 0, z = 0, shadow = true) => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  o.castShadow = shadow;
  o.receiveShadow = true;
  return o;
};

// מסך של מחשב: קנבס שמצויר מחדש כשהבוט עובד (שורות קוד / גרף זזים)
function screenTexture(hue) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 80;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const draw = (busy, time) => {
    const g = c.getContext('2d');
    g.fillStyle = busy ? '#0d1530' : '#1a2036';
    g.fillRect(0, 0, 128, 80);
    if (!busy) {
      g.fillStyle = `hsl(${hue} 60% 60% / 0.6)`;
      g.beginPath();
      g.arc(64 + Math.sin(time * 0.5) * 30, 40 + Math.cos(time * 0.4) * 15, 6, 0, Math.PI * 2);
      g.fill();
    } else {
      const off = Math.floor(time * 6);
      for (let i = 0; i < 8; i++) {
        const w = 20 + ((i * 37 + off * 13) % 70);
        g.fillStyle = i % 3 ? `hsl(${hue} 80% 70%)` : '#e8ecff';
        g.fillRect(8 + (i % 2) * 8, 6 + i * 8, w, 3);
      }
    }
    t.needsUpdate = true;
  };
  draw(false, 0);
  return { t, draw };
}

function plant(m1, m2) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.32, 14), m1);
  pot.position.y = 0.16;
  pot.castShadow = true;
  g.add(pot);
  const leaves = new THREE.Group();
  leaves.position.y = 0.32;
  for (let i = 0; i < 7; i++) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), m2);
    const a = (i / 7) * Math.PI * 2;
    l.position.set(Math.cos(a) * 0.1, 0.22 + (i % 3) * 0.12, Math.sin(a) * 0.1);
    l.scale.set(0.8, 1.4, 0.8);
    l.castShadow = true;
    leaves.add(l);
  }
  g.add(leaves);
  g.userData.leaves = leaves;
  return g;
}

// אי מעוגל (מרובע עם פינות עגולות) – משטח עליון בצבע הבוט ודופן
function slabShape(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function slab(shape, top, side) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth: SLAB, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 10 });
  geo.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(geo, [top, side]);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// אי אחד: משטח, שולחן, כיסא, מחשב, עציץ, מדף קטן
function buildRoom(scene, room, hue, M) {
  const g = new THREE.Group();
  scene.add(g);
  const tint = new THREE.Color().setHSL(hue / 360, 0.42, 0.78);
  const tintDark = tint;
  const topM = new THREE.MeshStandardMaterial({ color: '#ffffff', map: M.planks, roughness: 0.7 });
  const { x, z } = room;
  const shape = room.big ? new THREE.Shape().absarc(0, 0, HUB, 0, Math.PI * 2, false) : slabShape(POD, POD, 0.35);
  const s = slab(shape, topM, M.slabSide);
  s.position.set(x, 0, z);
  // האי מסובב כך שצלע אחת פונה למרכז (לגשר)
  if (!room.big) s.rotation.y = Math.atan2(room.ux, room.uz);
  g.add(s);
  // פס צבע דק סביב האי – נדלק כשהבוט עובד
  const ringM = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(hue / 360, 0.75, 0.58), emissive: new THREE.Color().setHSL(hue / 360, 0.8, 0.55), emissiveIntensity: 0.15 });
  const ring = room.big
    ? new THREE.Mesh(new THREE.TorusGeometry(HUB + 0.02, 0.035, 8, 64), ringM)
    : new THREE.Mesh(new THREE.TorusGeometry(POD * 0.71, 0.03, 4, 4), ringM);
  ring.rotation.x = Math.PI / 2;
  if (!room.big) ring.rotation.z = Math.PI / 4;
  // מסובבים יחד עם האי
  const ringG = new THREE.Group();
  ringG.position.set(x, -0.08, z);
  if (!room.big) ringG.rotation.y = Math.atan2(room.ux, room.uz);
  ringG.add(ring);
  g.add(ringG);

  // שטיח בצבע הבוט
  const rug = new THREE.Mesh(room.big ? new THREE.CircleGeometry(1.5, 40) : new THREE.PlaneGeometry(2.1, 1.6), new THREE.MeshStandardMaterial({ color: tint, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2;
  rug.rotation.z = room.big ? 0 : FACE;
  rug.position.set(x, 0.006, z);
  rug.receiveShadow = true;
  g.add(rug);
  // משרד זכוכית: קירות שקופים בגובה מלא עם מסגרת מתכת דקה, בלי תקרה – רואים הכול מלמעלה.
  // בעמדה של בוט – דלת בצד שפונה למרכז; במשרד המנהל (עגול) – פתח מול כל שביל ומול הדלת שלו
  const pg = new THREE.Group();
  pg.position.set(x, 0, z);
  pg.rotation.y = room.big ? 0 : Math.atan2(room.ux, room.uz);
  g.add(pg);
  const WALL = 2.5;
  const bulbs = [];
  if (!room.big) {
    const half = POD / 2 - 0.12;
    // ארבעה קירות: [מרכז x, מרכז z, לאורך x?] ; הקיר ב-z שלילי פונה למרכז ויש בו דלת
    const sides = [[0, half, true, false], [0, -half, true, true], [half, 0, false, false], [-half, 0, false, false]];
    for (const [cx, cz, alongX, door] of sides) {
      const segs = door ? [[-half, -0.5], [0.5, half]] : [[-half, half]];
      for (const [a, b] of segs) {
        const L = b - a;
        const m = (a + b) / 2;
        const px = alongX ? cx + m : cx;
        const pz = alongX ? cz : cz + m;
        const pane = new THREE.Mesh(new THREE.BoxGeometry(alongX ? L : 0.02, WALL, alongX ? 0.02 : L), M.glass);
        pane.position.set(px, WALL / 2, pz);
        pane.renderOrder = 2;
        pg.add(pane);
        // מסגרת: למטה ולמעלה
        pg.add(box(alongX ? L : 0.05, 0.05, alongX ? 0.05 : L, M.frame, px, 0.025, pz, false));
        pg.add(box(alongX ? L : 0.05, 0.05, alongX ? 0.05 : L, M.frame, px, WALL, pz, false));
      }
      if (door) for (const e of [-0.5, 0.5]) pg.add(box(0.05, WALL, 0.05, M.frame, cx + e, WALL / 2, cz, false));
    }
    for (const [px, pz] of [[-half, -half], [half, -half], [half, half], [-half, half]]) pg.add(box(0.06, WALL, 0.06, M.frame, px, WALL / 2, pz, false));
  } else {
    const R = HUB - 0.15;
    // פתחים: מול כל שביל של בוט, ומול הדלת של המנהל עצמו
    const gaps = [...(room.gaps || []), FACE].map((a) => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).sort((p, q) => p - q);
    const GAP = 0.42;
    for (let i = 0; i < gaps.length; i++) {
      const from = gaps[i] + GAP / 2;
      let to = (gaps[(i + 1) % gaps.length] || gaps[0]) - GAP / 2;
      if (to <= from) to += Math.PI * 2;
      if (to - from < 0.05) continue;
      const arc = new THREE.Mesh(new THREE.CylinderGeometry(R, R, WALL, 24, 1, true, from, to - from), M.glass);
      arc.position.y = WALL / 2;
      arc.renderOrder = 2;
      pg.add(arc);
      for (const y of [0.025, WALL]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.025, 6, 48, to - from), M.frame);
        rim.rotation.set(Math.PI / 2, 0, Math.PI / 2 - to);
        rim.position.y = y;
        pg.add(rim);
      }
      for (const a of [from, to]) pg.add(box(0.06, WALL, 0.06, M.frame, Math.sin(a) * R, WALL / 2, Math.cos(a) * R, false));
    }
  }

  const dk = desk(room);
  const deskG = new THREE.Group();
  deskG.position.set(dk.x, 0, dk.z);
  deskG.rotation.y = dk.rot;
  g.add(deskG);
  deskG.add(box(dk.w, 0.05, dk.d, M.deskTop, 0, 0.74, 0));
  for (const sx of [-1, 1]) deskG.add(box(0.05, 0.72, dk.d * 0.9, M.leg, sx * (dk.w / 2 - 0.06), 0.36, 0));
  // מחשב נייד (המסך פונה לבוט), ספל
  const scr = screenTexture(hue);
  const laptop = new THREE.Group();
  laptop.position.set(0, 0.765, -0.1);
  deskG.add(laptop);
  laptop.add(box(0.4, 0.02, 0.27, M.dark, 0, 0, 0));
  const lid = new THREE.Group();
  lid.position.set(0, 0.01, 0.13);
  lid.rotation.x = 0.35;
  laptop.add(lid);
  lid.add(box(0.4, 0.26, 0.015, M.metal, 0, 0.13, 0));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.22), new THREE.MeshBasicMaterial({ map: scr.t, toneMapped: false }));
  screen.position.set(0, 0.13, -0.009);
  screen.rotation.y = Math.PI;
  lid.add(screen);
  // לוגו קטן זוהר על גב המחשב (מה שהמצלמה רואה) – נדלק כשעובדים
  const glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(hue / 360, 0.85, 0.6), transparent: true, opacity: 0.25 });
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), glowM);
  glow.position.set(0, 0.13, 0.009);
  lid.add(glow);
  deskG.add(box(0.07, 0.09, 0.07, M.mug, 0.5, 0.81, -0.1));
  // מנורת שולחן
  const lampM = new THREE.MeshStandardMaterial({ color: '#ffe2b0', emissive: '#ffcf80', emissiveIntensity: 0.2 });
  deskG.add(box(0.03, 0.35, 0.03, M.leg, -dk.w / 2 + 0.15, 0.93, 0.15));
  deskG.add(box(0.16, 0.08, 0.16, lampM, -dk.w / 2 + 0.15, 1.12, 0.15));

  // כיסא
  const st = seat(room);
  const chair = new THREE.Group();
  chair.position.set(st.x, 0, st.z);
  chair.rotation.y = st.face;
  g.add(chair);
  chair.add(box(0.5, 0.08, 0.48, M.chair, 0, 0.47, -0.02));
  chair.add(box(0.5, 0.6, 0.07, M.chair, 0, 0.84, -0.27));
  chair.add(box(0.06, 0.42, 0.06, M.leg, 0, 0.22, 0));
  chair.add(box(0.45, 0.03, 0.06, M.leg, 0, 0.03, 0));
  chair.add(box(0.06, 0.03, 0.45, M.leg, 0, 0.03, 0));

  // עציץ ומדף קטן בפינות האחוריות
  const pl = plant(M.pot, M.leaf);
  const side = { x: Math.cos(FACE), z: -Math.sin(FACE) };
  const back = { x: -Math.sin(FACE), z: -Math.cos(FACE) };
  const reach = room.big ? HUB * 0.62 : POD * 0.36;
  pl.position.set(x + side.x * reach + back.x * reach * 0.5, 0, z + side.z * reach + back.z * reach * 0.5);
  g.add(pl);
  const shelf = new THREE.Group();
  shelf.position.set(x - side.x * reach + back.x * reach * 0.5, 0, z - side.z * reach + back.z * reach * 0.5);
  shelf.rotation.y = FACE;
  g.add(shelf);
  shelf.add(box(0.8, 0.7, 0.28, M.deskTop, 0, 0.35, 0));
  const bookColors = ['#c0504d', '#4f81bd', '#9bbb59', '#f2c14e', '#8064a2'];
  for (let b = 0; b < 5; b++) shelf.add(box(0.1, 0.24, 0.2, new THREE.MeshStandardMaterial({ color: bookColors[b], roughness: 0.8 }), -0.28 + b * 0.14, 0.82, 0, false));

  if (room.big) {
    // פינת ישיבות באי של המנהל
    const tx = x - side.x * 1.25 + back.x * -0.6;
    const tz = z - side.z * 1.25 + back.z * -0.6;
    const table = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 24), M.deskTop);
    table.position.set(tx, 0.74, tz);
    table.castShadow = true;
    g.add(table);
    g.add(box(0.07, 0.72, 0.07, M.leg, tx, 0.36, tz));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.6;
      g.add(box(0.36, 0.45, 0.36, M.chair, tx + Math.cos(a) * 0.75, 0.23, tz + Math.sin(a) * 0.75));
    }
  }
  return { group: g, screen: scr, ringM, lampM, glowM, topM, tint, tintDark, leaves: pl.userData.leaves, bulbs };
}

// גשר מהאי אל האי המרכזי
function bridge(scene, room, M) {
  const len = Math.hypot(room.x, room.z) - POD / 2 - HUB + 0.5;
  const mid = (HUB - 0.2 + len / 2);
  const b = box(1.1, 0.04, len, M.bridgeM, room.ux * mid, 0.02 - SLAB, room.uz * mid, false);
  b.rotation.y = Math.atan2(room.ux, room.uz);
  scene.add(b);
  return b;
}


// טקסטורה של קרשים (דק עץ)
function planksTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 16; i++) {
    const l = 38 + ((i * 7) % 5) * 3;
    g.fillStyle = `hsl(28 38% ${l}%)`;
    g.fillRect(0, i * 16, 256, 15);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, i * 16 + 15, 256, 1);
    g.fillRect(((i * 97) % 256), i * 16, 1, 15);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1.2, 1.2);
  t.anisotropy = 4;
  return t;
}

// טקסטורה של חזית מגדל: חלונות, חלקם דולקים
function facadeTexture(seed) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 64, 256);
  let r = seed;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let y = 2; y < 256; y += 6) {
    for (let x = 2; x < 64; x += 6) {
      const v = rnd();
      g.fillStyle = v > 0.66 ? (v > 0.95 ? '#9fc8f0' : '#e8b86a') : '#020306';
      g.fillRect(x, y, 4, 4);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  return t;
}

// הגג: רצפת בטון, מעקה זכוכית, מבנה מדרגות, מזגנים, אדניות – ומתחתיו גוף המגדל
function buildRooftop(scene, plan, M) {
  const half = plan.radius + POD * 0.72 + 1.2;
  const concrete = new THREE.MeshStandardMaterial({ color: '#9c968c', roughness: 0.95 });
  const top = box(half * 2, 0.4, half * 2, concrete, 0, -SLAB - 0.2, 0, false);
  scene.add(top);
  // גוף המגדל מתחת לגג
  const tex = facadeTexture(7);
  tex.repeat.set(4, 22);
  const bodyM = M.bodyM = new THREE.MeshStandardMaterial({ color: '#4a5468', roughness: 0.3, metalness: 0.6, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.3 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(half * 2 - 0.4, 160, half * 2 - 0.4), bodyM);
  body.position.y = -SLAB - 0.4 - 80;
  scene.add(body);
  // מעקה: קיר נמוך + זכוכית + מאחז
  const glass = new THREE.MeshPhysicalMaterial({ color: '#cfe6ff', roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false });
  for (const [x, z, w, d] of [[0, -half, half * 2, 0.12], [0, half, half * 2, 0.12], [-half, 0, 0.12, half * 2], [half, 0, 0.12, half * 2]]) {
    scene.add(box(w, 0.3, d, concrete, x, -SLAB + 0.15, z));
    const gl = new THREE.Mesh(new THREE.BoxGeometry(Math.max(w, 0.03), 0.95, Math.max(d, 0.03)), glass);
    gl.position.set(x, -SLAB + 0.78, z);
    scene.add(gl);
    scene.add(box(w + 0.05, 0.05, d + 0.05, M.metal, x, -SLAB + 1.27, z, false));
  }
  // מבנה המדרגות והמזגנים בפינה
  const c = half - 2.2;
  scene.add(box(2.6, 2.6, 2.2, new THREE.MeshStandardMaterial({ color: '#b5afa4', roughness: 0.9 }), -c, -SLAB + 1.3, -c));
  scene.add(box(1.0, 2.0, 0.06, M.dark, -c + 0.6, -SLAB + 1.0, -c + 1.12));
  for (let i = 0; i < 3; i++) {
    scene.add(box(1.0, 0.8, 1.0, new THREE.MeshStandardMaterial({ color: '#d0d3d8', roughness: 0.6, metalness: 0.3 }), c - i * 1.3, -SLAB + 0.4, -c));
  }
  // אדניות לאורך המעקה
  for (let i = 0; i < 6; i++) {
    const p = plant(M.pot, M.leaf);
    const a = i / 6;
    p.position.set(-half + 0.6 + a * (half * 2 - 1.2), -SLAB, half - 0.55);
    p.scale.setScalar(1.4);
    scene.add(p);
  }
  return { half };
}

// העיר מסביב: מגדלים בגבהים שונים (רובם נמוכים מהגג, כמה גבוהים ממנו), רחובות למטה
function buildCity(scene, half) {
  const tex = facadeTexture(31);
  tex.repeat.set(3, 12);
  const glassM = new THREE.MeshStandardMaterial({ color: '#3a4a63', roughness: 0.25, metalness: 0.6, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.3 });
  const stoneM = new THREE.MeshStandardMaterial({ color: '#8f8576', roughness: 0.8, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.3 });
  const n = 170;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const a1 = new THREE.InstancedMesh(geo, glassM, n);
  const a2 = new THREE.InstancedMesh(geo, stoneM, n);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  let r = 12345;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const ground = -165;
  let k1 = 0;
  let k2 = 0;
  for (let i = 0; i < n * 2; i++) {
    const a = rnd() * Math.PI * 2;
    const d = half + 28 + rnd() * 190;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const w = 8 + rnd() * 14;
    // רוב המגדלים נמוכים מאיתנו; כמה – רחוק, ולא בין המצלמה לגג – מתנשאים מעל הגג
    const toCam = Math.abs(Math.atan2(Math.sin(a - (Math.PI / 2 - FACE)), Math.cos(a - (Math.PI / 2 - FACE))));
    const tall = d > 150 && toCam > 0.9 && rnd() < 0.45;
    const h = tall ? 178 + rnd() * 40 : 30 + rnd() * 110;
    m4.compose(new THREE.Vector3(x, ground, z), q, new THREE.Vector3(w, h, w * (0.7 + rnd() * 0.6)));
    if (i % 2 && k1 < n) a1.setMatrixAt(k1++, m4);
    else if (k2 < n) a2.setMatrixAt(k2++, m4);
  }
  a1.count = k1;
  a2.count = k2;
  scene.add(a1, a2);
  // רחובות למטה: מישור כהה עם פסי אור
  const streetC = document.createElement('canvas');
  streetC.width = 256;
  streetC.height = 256;
  const g = streetC.getContext('2d');
  g.fillStyle = '#1b1d22';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#ffcf7a';
  for (let i = 0; i < 256; i += 32) {
    g.fillRect(i, 0, 2, 256);
    g.fillRect(0, i, 256, 2);
  }
  const st = new THREE.CanvasTexture(streetC);
  st.wrapS = st.wrapT = THREE.RepeatWrapping;
  st.repeat.set(30, 30);
  st.colorSpace = THREE.SRGBColorSpace;
  const streetM = new THREE.MeshStandardMaterial({ color: '#555', emissive: '#ffffff', emissiveMap: st, emissiveIntensity: 0.2, roughness: 1 });
  const street = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), streetM);
  street.rotation.x = -Math.PI / 2;
  street.position.y = ground;
  scene.add(street);
  return {
    set(T) {
      glassM.emissiveIntensity = T.windows;
      stoneM.emissiveIntensity = T.windows * 0.8;
      streetM.emissiveIntensity = T.windows * 0.6;
      glassM.color.set(T.stars ? '#151c2c' : '#5a6f8c');
      stoneM.color.set(T.stars ? '#2a2723' : '#a89a86');
    },
  };
}

// כיפת שמיים עם מעבר צבעים, וכוכבים בלילה
function buildSky(scene) {
  const uni = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() } };
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: uni,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader:
      'uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.08 ? mix(mid, top, smoothstep(0.08, 0.6, h)) : mix(low, mid, smoothstep(-0.2, 0.08, h)); gl_FragColor = vec4(c,1.0); }',
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), m);
  scene.add(dome);
  const pts = [];
  for (let i = 0; i < 500; i++) {
    const a = Math.random() * Math.PI * 2;
    const y = 0.15 + Math.random() * 0.85;
    const rr = Math.sqrt(1 - y * y);
    pts.push(Math.cos(a) * rr * 650, y * 650, Math.sin(a) * rr * 650);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const sm = new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false });
  scene.add(new THREE.Points(sg, sm));
  return {
    set(T) {
      uni.top.value.set(T.skyTop);
      uni.mid.value.set(T.skyMid);
      uni.low.value.set(T.skyLow);
      sm.opacity = T.stars * 0.8;
    },
  };
}

export function createOffice(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const keys = opts.keys || [];
  const plan = floorPlan(keys);
  const M = {
    slabSide: new THREE.MeshStandardMaterial({ color: '#6b4a34', roughness: 0.8 }),
    bridgeM: new THREE.MeshStandardMaterial({ color: '#b9b3a8', roughness: 0.95 }),
    deskTop: new THREE.MeshStandardMaterial({ color: '#c49a6c', roughness: 0.55 }),
    leg: new THREE.MeshStandardMaterial({ color: '#3b3f4c', roughness: 0.5, metalness: 0.4 }),
    metal: new THREE.MeshStandardMaterial({ color: '#b8bec9', roughness: 0.3, metalness: 0.7 }),
    dark: new THREE.MeshStandardMaterial({ color: '#222634', roughness: 0.4, metalness: 0.3 }),
    chair: new THREE.MeshStandardMaterial({ color: '#3a3f52', roughness: 0.6 }),
    mug: new THREE.MeshStandardMaterial({ color: '#f5efe4', roughness: 0.4 }),
    pot: new THREE.MeshStandardMaterial({ color: '#d7c8b3', roughness: 0.8 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#4f8a5b', roughness: 0.8 }),
    post: new THREE.MeshStandardMaterial({ color: '#2d2a28', roughness: 0.5, metalness: 0.5 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#d8ecff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
    frame: new THREE.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.3, metalness: 0.85 }),
    planks: planksTexture(),
    bulbGeo: new THREE.SphereGeometry(0.045, 8, 6),
    bulb: new THREE.MeshStandardMaterial({ color: '#fff1c9', emissive: '#ffcf7a', emissiveIntensity: 0.2 }),
  };

  // הגג, הבניין, העיר והשמיים
  const roof = buildRooftop(scene, plan, M);
  const city = buildCity(scene, roof.half);
  const sky = buildSky(scene);

  const hemi = new THREE.HemisphereLight('#ffffff', '#cdbfa8', 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff6e8', 1.6);
  sun.position.set(-18, 16, -10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
  const span = roof.half + 2;
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 90 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  // איים, גשרים ודמויות
  const rooms = {};
  const people = {};
  // משרד המנהל צריך פתח מול כל שביל
  const mgr = plan.rooms.find((r) => r.big);
  if (mgr) mgr.gaps = plan.rooms.filter((r) => !r.big).map((r) => Math.atan2(r.ux, r.uz));
  plan.rooms.forEach((room, i) => {
    const hue = opts.hues?.[room.key] ?? (i * 47) % 360;
    void i;
    if (!room.big) bridge(scene, room, M);
    rooms[room.key] = { room, ...buildRoom(scene, room, hue, M) };
    const p = buildPerson(lookOf(room.key));
    const st = seat(room);
    p.root.position.set(st.x, 0, st.z);
    p.root.rotation.y = st.face;
    p.sit = 1;
    scene.add(p.root);
    people[room.key] = { p, key: room.key, at: { kind: 'desk', room: room.key }, walk: null, wanderAt: 8 + Math.random() * 25, hold: 0 };
  });

  // יום / לילה
  let theme = null;
  function applyTheme() {
    const name = themeNow();
    if (name === theme) return;
    theme = name;
    const T = THEMES[name];
    sky.set(T);
    scene.fog = new THREE.Fog(T.fog, 60, 260);
    scene.background = new THREE.Color(T.skyLow);
    hemi.color.set(T.hemiSky);
    hemi.groundColor.set(T.hemiGround);
    hemi.intensity = T.hemi;
    sun.intensity = T.sun;
    sun.color.set(T.sunColor);
    city.set(T);
    if (M.bodyM) M.bodyM.emissiveIntensity = T.windows * 0.25;
    M.bulb.emissiveIntensity = T.bulbs;
    renderer.toneMappingExposure = T.exposure;
  }
  applyTheme();
  const mo = new MutationObserver(applyTheme);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  // מצלמה: מבט מלמעלה באלכסון על הגג, עם העיר ברקע
  const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 900);
  const target = new THREE.Vector3(0, 0.3, -1.5);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.32;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.screenSpacePanning = true;
  controls.zoomToCursor = true;
  // אצבע אחת למעלה-למטה גוללת את הדף; לרוחב מסובבת את הגג; שתי אצבעות – זום והזזה
  canvas.style.touchAction = 'pan-y';

  let W = 1;
  let Hh = 1;
  const az = FACE;
  const el = 0.46;
  let dist = 40;
  // מרחק שבו כל הגג נכנס למסך (לפי הצד הצר)
  function fitDist() {
    const aspect = W / Hh;
    const R = roof.half + 0.5;
    const vf = THREE.MathUtils.degToRad(camera.fov) / 2;
    const hf = Math.atan(Math.tan(vf) * aspect);
    return Math.max((R / Math.sin(Math.min(vf, hf))) * 0.78, 12);
  }
  function place(d) {
    camera.position.set(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d).add(target);
    camera.lookAt(target);
  }
  function fit() {
    camera.aspect = W / Hh;
    camera.updateProjectionMatrix();
    dist = fitDist();
    controls.minDistance = dist * 0.18;
    controls.maxDistance = dist * 1.6;
  }
  function home() {
    controls.target.copy(target);
    place(dist);
  }
  function zoomBy(f) {
    const v = camera.position.clone().sub(controls.target).multiplyScalar(1 / f);
    const len = THREE.MathUtils.clamp(v.length(), controls.minDistance, controls.maxDistance);
    camera.position.copy(controls.target).add(v.setLength(len));
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width);
    Hh = Math.max(1, r.height);
    renderer.setSize(W, Hh, false);
    fit();
  }
  resize();
  place(dist);
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  // סטטוס מהשרת
  let agents = [];
  const motion = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function setAgents(list) {
    agents = list || [];
  }

  // לאן כל דמות צריכה להיות עכשיו
  function wanted(key, t) {
    const me = agents.find((a) => a.key === key);
    if (!me?.busy) {
      const host = agents.find((a) => a.busy && a.from === key && rooms[a.key]);
      if (host) return { kind: 'visit', room: host.key };
    }
    const c = people[key];
    if (!me?.busy && motion && t > c.wanderAt) return { kind: 'window', room: key };
    return { kind: 'desk', room: key };
  }

  function spotOf(dest) {
    const room = rooms[dest.room].room;
    if (dest.kind === 'desk') return seat(room);
    if (dest.kind === 'window') return windowSpot(room);
    return visitorSpot(room);
  }

  const same = (a, b) => a.kind === b.kind && a.room === b.room;

  function stepPerson(c, t, dt) {
    const p = c.p;
    const want = wanted(c.key, t);
    const me = agents.find((a) => a.key === c.key);
    let st = { sitTarget: false, walking: false, typing: false, talking: false, looking: false };
    if (c.walk) {
      // הולך: מחכים שיקום מהכיסא, ואז מתקדמים במסלול
      if (p.sit > 0.02) {
        st.sitTarget = false;
      } else {
        c.walk.dist += dt * WALK;
        const pt = pointAt(c.walk.pts, c.walk.dist);
        p.root.position.x = pt.x;
        p.root.position.z = pt.z;
        let dy = pt.face - p.root.rotation.y;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        p.root.rotation.y += dy * Math.min(1, dt * 8);
        st.walking = !pt.done;
        if (pt.done || c.walk.dist >= c.walk.len) {
          c.at = c.walk.dest;
          c.walk = null;
          c.hold = t;
        }
      }
    } else if (!same(c.at, want)) {
      // יוצאים לדרך (מהחלון חוזרים רק אחרי שהסתכלו קצת)
      if (c.at.kind === 'window' && want.kind === 'desk' && t - c.hold < 5) {
        st.looking = true;
      } else {
        const from = spotOf(c.at);
        const to = spotOf(want);
        const pts = pathBetween(rooms[c.at.room].room, rooms[want.room].room, { x: p.root.position.x, z: p.root.position.z }, to);
        void from;
        c.walk = { pts, dist: 0, len: pathLength(pts), dest: want };
        if (want.kind === 'window') c.wanderAt = t + 25 + Math.random() * 35;
      }
    }
    if (!c.walk) {
      if (c.at.kind === 'desk') {
        const s = seat(rooms[c.at.room].room);
        st.sitTarget = true;
        st.typing = Boolean(me?.busy);
        // מתיישבים בדיוק על הכיסא
        p.root.position.x += (s.x - p.root.position.x) * Math.min(1, dt * 6);
        p.root.position.z += (s.z - p.root.position.z) * Math.min(1, dt * 6);
        let dy = s.face - p.root.rotation.y;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        p.root.rotation.y += dy * Math.min(1, dt * 6);
      } else if (c.at.kind === 'visit') {
        // עומד ליד השולחן של המארח ומדבר איתו
        const host = rooms[c.at.room].room;
        const s = seat(host);
        const face = Math.atan2(s.x - p.root.position.x, s.z - p.root.position.z);
        let dy = face - p.root.rotation.y;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        p.root.rotation.y += dy * Math.min(1, dt * 5);
        st.talking = true;
      } else {
        // בקצה האי: מסתכל החוצה
        const room = rooms[c.at.room].room;
        const w = windowSpot(room);
        const face = room.big ? Math.atan2(w.x, w.z) : Math.atan2(room.ux, room.uz);
        let dy = face - p.root.rotation.y;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        p.root.rotation.y += dy * Math.min(1, dt * 4);
        st.looking = true;
      }
    }
    if (!motion) {
      st.walking = false;
    }
    posePerson(p, st, t, dt);
  }

  // לולאה (נעצרת כשהדף מוסתר או כשהמשרד לא על המסך)
  let lineup = false;
  let raf = 0;
  let last = performance.now();
  let clock = 0;
  let visible = true;
  let screenAt = 0;
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) loop();
  });
  io.observe(canvas);
  const onVis = () => {
    if (!document.hidden) loop();
  };
  document.addEventListener('visibilitychange', onVis);

  function frame() {
    const now = performance.now();
    // בבדיקות (window.__officeFast) הזמן רץ מהר יותר – הדפדפן שם איטי
    const dt = Math.min(window.__officeFast ? 0.6 : 0.1, (now - last) / 1000);
    last = now;
    clock += dt;
    controls.update();
    const busySet = new Set(agents.filter((a) => a.busy).map((a) => a.key));
    const drawScreens = clock - screenAt > 0.2;
    if (drawScreens) screenAt = clock;
    for (const [key, r] of Object.entries(rooms)) {
      const busy = busySet.has(key);
      r.ringM.emissiveIntensity = busy ? 1.4 + Math.sin(clock * 3) * 0.5 : 0.1;
      r.lampM.emissiveIntensity = busy ? 1.2 : 0.2;
      r.glowM.opacity = busy ? 0.6 + Math.sin(clock * 4) * 0.3 : 0.2;
      if (motion) r.leaves.rotation.z = Math.sin(clock * 0.8 + r.room.z) * 0.05;
      if (drawScreens && (busy || Math.floor(clock * 5) % 10 === 0)) r.screen.draw(busy, clock);
    }
    if (lineup) {
      // לבדיקות: כל הדמויות בשורה במסדרון, מול המצלמה
      Object.values(people).forEach((c, i) => {
        c.p.root.position.set(-2.2 + (i % 6) * 0.85, 0, (i < 6 ? -0.6 : 0.6));
        c.p.root.rotation.y = az;
        posePerson(c.p, { sitTarget: false, talking: i % 3 === 0 }, clock, dt);
      });
    } else for (const c of Object.values(people)) stepPerson(c, clock, dt);
    renderer.render(scene, camera);
    opts.onFrame?.();
  }
  function loop() {
    cancelAnimationFrame(raf);
    const tick = () => {
      if (!visible || document.hidden) return;
      frame();
      raf = requestAnimationFrame(tick);
    };
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }
  loop();

  // מיקום על המסך של ראש הדמות (לתוויות HTML)
  const v = new THREE.Vector3();
  const toScreen = () => ({ x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * Hh });
  function project(key) {
    const c = people[key];
    if (!c) return null;
    c.p.head.getWorldPosition(v);
    v.y += 0.42;
    v.project(camera);
    return toScreen();
  }
  // נקודה על האי (לכרטיסים ולקווים): y = גובה מעל האי
  function podPoint(key, y = 0) {
    const r = rooms[key]?.room;
    if (!r) return null;
    v.set(r.x, y, r.z).project(camera);
    return toScreen();
  }

  // לחיצה על דמות או על משרד
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let down = null;
  const onDown = (e) => {
    down = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const pt = ray.intersectObjects(Object.values(rooms).map((x) => x.group), true)[0]?.point;
    if (!pt) return;
    const room = plan.rooms.find((rm) => (rm.big ? Math.hypot(pt.x - rm.x, pt.z - rm.z) < HUB + 0.1 : Math.hypot(pt.x - rm.x, pt.z - rm.z) < rm.w * 0.62));
    if (room) opts.onPick?.(room.key);
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);

  function dispose() {
    cancelAnimationFrame(raf);
    visible = false;
    io.disconnect();
    ro.disconnect();
    document.removeEventListener('visibilitychange', onVis);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointerup', onUp);
    controls.dispose();
    mo.disconnect();
    scene.traverse((o) => {
      o.geometry?.dispose?.();
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) {
        m.map?.dispose?.();
        m.emissiveMap?.dispose?.();
        m.dispose?.();
      }
    });
    renderer.dispose();
  }

  return { setAgents, dispose, project, podPoint, zoomBy, home, lineup: (zoom = 3.2) => {
      lineup = true;
      // מתקרבים לשורה
      const d = new THREE.Vector3(0, 0.9, 0).sub(controls.target);
      controls.target.add(d);
      camera.position.add(d);
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }, keys: plan.rooms.map((r) => r.key), people, agents: () => agents };
}
