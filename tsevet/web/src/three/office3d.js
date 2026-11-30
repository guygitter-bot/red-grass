// המשרד התלת־ממדי: "איים" מרחפים – אי עגול במרכז למנהל ואי לכל בוט במעגל סביבו, מחוברים בגשרים.
// (עיצוב משלנו בהשראת הסגנון של Agents Office – בלי קוד או קבצים משם; הרישיון שלו לא מתיר.)
// כל בוט הוא דמות (person.js) שיושבת ליד השולחן באי שלה. בוט שעובד מקליד והמחשב שלו זוהר; בוט שהעביר לו עבודה (from)
// קם, הולך בגשר דרך המרכז לאי שלו ומדבר איתו, וכשהעבודה נגמרת חוזר. בוט פנוי קם מדי פעם לקצה האי.
// בהיר במצב יום, כהה במצב לילה (לפי html.dark).
// createOffice(canvas, opts) -> { setAgents, dispose, project, podPoint, zoomBy, home } ; הסצנה נבנית פעם אחת והסטטוס נדחף אליה.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildPerson, posePerson } from './person.js';
import { lookOf } from './looks.js';
import { desk, floorPlan, FACE, HUB, pathBetween, pathLength, pointAt, POD, seat, visitorSpot, windowSpot } from './layout.js';

const WALK = 1.35; // מטר לשנייה
const SLAB = 0.45; // עובי האי

// צבעים ליום וללילה
const THEMES = {
  light: { bg: '#f2eee6', ground: 0.16, hemiSky: '#ffffff', hemiGround: '#cdbfa8', hemi: 1.15, sun: 1.6, slabSide: '#d9d1c3', bridge: '#e4ddd0', hub: '#ebe5da', exposure: 1.0 },
  dark: { bg: '#0c1020', ground: 0.35, hemiSky: '#8fa4ff', hemiGround: '#20182a', hemi: 0.75, sun: 1.1, slabSide: '#323a58', bridge: '#3a4266', hub: '#3d4568', exposure: 1.1 },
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
  const tintDark = new THREE.Color().setHSL(hue / 360, 0.32, 0.4);
  const topM = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.85 });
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
  return { group: g, screen: scr, ringM, lampM, glowM, topM, tint, tintDark, leaves: pl.userData.leaves };
}

// גשר מהאי אל האי המרכזי
function bridge(scene, room, M) {
  const len = Math.hypot(room.x, room.z) - POD / 2 - HUB + 0.5;
  const mid = (HUB - 0.2 + len / 2);
  const b = box(1.0, SLAB * 0.6, len, M.bridgeM, room.ux * mid, -SLAB * 0.3, room.uz * mid);
  b.rotation.y = Math.atan2(room.ux, room.uz);
  scene.add(b);
  return b;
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
    slabSide: new THREE.MeshStandardMaterial({ color: '#d9d1c3', roughness: 0.9 }),
    bridgeM: new THREE.MeshStandardMaterial({ color: '#e4ddd0', roughness: 0.9 }),
    deskTop: new THREE.MeshStandardMaterial({ color: '#c49a6c', roughness: 0.55 }),
    leg: new THREE.MeshStandardMaterial({ color: '#3b3f4c', roughness: 0.5, metalness: 0.4 }),
    metal: new THREE.MeshStandardMaterial({ color: '#b8bec9', roughness: 0.3, metalness: 0.7 }),
    dark: new THREE.MeshStandardMaterial({ color: '#222634', roughness: 0.4, metalness: 0.3 }),
    chair: new THREE.MeshStandardMaterial({ color: '#3a3f52', roughness: 0.6 }),
    mug: new THREE.MeshStandardMaterial({ color: '#f5efe4', roughness: 0.4 }),
    pot: new THREE.MeshStandardMaterial({ color: '#d7c8b3', roughness: 0.8 }),
    leaf: new THREE.MeshStandardMaterial({ color: '#4f8a5b', roughness: 0.8 }),
  };

  // הקרקע הרחוקה מתחת לאיים – רק מקבלת צללים (כך האיים "מרחפים")
  const groundM = new THREE.ShadowMaterial({ opacity: 0.16 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), groundM);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -2.4;
  ground.receiveShadow = true;
  scene.add(ground);

  const hemi = new THREE.HemisphereLight('#ffffff', '#cdbfa8', 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff6e8', 1.6);
  sun.position.set(-10, 22, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(coarse ? 1024 : 2048, coarse ? 1024 : 2048);
  const span = plan.size / 2 + 3;
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 80 });
  sun.shadow.bias = -0.0004;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);

  // איים, גשרים ודמויות
  const rooms = {};
  const people = {};
  plan.rooms.forEach((room, i) => {
    const hue = opts.hues?.[room.key] ?? (i * 47) % 360;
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
    scene.background = new THREE.Color(T.bg);
    groundM.opacity = T.ground;
    hemi.color.set(T.hemiSky);
    hemi.groundColor.set(T.hemiGround);
    hemi.intensity = T.hemi;
    sun.intensity = T.sun;
    M.slabSide.color.set(T.slabSide);
    M.bridgeM.color.set(T.bridge);
    renderer.toneMappingExposure = T.exposure;
    for (const r of Object.values(rooms)) r.topM.color.copy(name === 'dark' ? r.tintDark : r.tint);
    if (rooms.manager) rooms.manager.topM.color.set(name === 'dark' ? T.hub : T.hub);
  }
  applyTheme();
  const mo = new MutationObserver(applyTheme);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  // מצלמה איזומטרית: מבט מלמעלה באלכסון על כל המשרד
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 200);
  const target = new THREE.Vector3(0, 0.4, 0);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minZoom = 0.7;
  controls.maxZoom = 5;
  controls.minPolarAngle = 0.45;
  controls.maxPolarAngle = 1.15;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.screenSpacePanning = true;
  controls.zoomToCursor = true;
  // אצבע אחת למעלה-למטה גוללת את הדף; לרוחב מסובבת את המשרד; שתי אצבעות – זום והזזה
  canvas.style.touchAction = 'pan-y';

  let W = 1;
  let Hh = 1;
  const az = FACE;
  const el = 0.62;
  camera.position.set(Math.sin(az) * Math.cos(el) * 40, Math.sin(el) * 40, Math.cos(az) * Math.cos(el) * 40).add(target);
  camera.lookAt(target);
  controls.target.copy(target);
  function fit() {
    const aspect = W / Hh;
    camera.updateMatrixWorld();
    const inv = camera.matrixWorldInverse;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const R = plan.radius + POD * 0.55;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      for (const y of [-SLAB, 1.7]) {
        const v = new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R).applyMatrix4(inv);
        minX = Math.min(minX, v.x);
        maxX = Math.max(maxX, v.x);
        minY = Math.min(minY, v.y);
        maxY = Math.max(maxY, v.y);
      }
    }
    let w = maxX - minX;
    let h = maxY - minY;
    if (w / h > aspect) h = w / aspect;
    else w = h * aspect;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    Object.assign(camera, { left: cx - w / 2, right: cx + w / 2, top: cy + h / 2, bottom: cy - h / 2 });
    camera.updateProjectionMatrix();
  }
  function home() {
    controls.reset?.();
    camera.position.set(Math.sin(az) * Math.cos(el) * 40, Math.sin(el) * 40, Math.cos(az) * Math.cos(el) * 40).add(target);
    controls.target.copy(target);
    camera.zoom = 1;
    camera.lookAt(target);
    fit();
  }
  function zoomBy(f) {
    camera.zoom = Math.min(controls.maxZoom, Math.max(controls.minZoom, camera.zoom * f));
    camera.updateProjectionMatrix();
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width);
    Hh = Math.max(1, r.height);
    renderer.setSize(W, Hh, false);
    fit();
  }
  resize();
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
