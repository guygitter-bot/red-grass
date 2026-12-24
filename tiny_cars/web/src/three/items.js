// ההפתעות שעל המסלול בתלת־ממד: כל אחת גוש אחד עם צבעים בקודקודים, וכולן באותו חומר.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ITEMS } from '../lib/items.js';
import { place, sample } from '../lib/track.js';

const tint = (g, color) => {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const n = flat.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return flat;
};
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(x, y, z);

/** צינור שמשתנה בעובי לאורך עקומה */
function horn(points, radii, sides = 12) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const steps = 20;
  const g = new THREE.TubeGeometry(curve, steps, 1, sides, false);
  const P = g.attributes.position;
  const c = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    curve.getPointAt(i / steps, c);
    const f = (i / steps) * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(f));
    const r = radii[k] + (radii[k + 1] - radii[k]) * (f - k);
    for (let j = 0; j <= sides; j++) {
      const n = i * (sides + 1) + j;
      P.setXYZ(n, c.x + (P.getX(n) - c.x) * r, c.y + (P.getY(n) - c.y) * r, c.z + (P.getZ(n) - c.z) * r);
    }
  }
  g.computeVertexNormals();
  return g;
}

const SHAPES = {
  chili: () => [
    tint(horn([[-0.2, -0.26, 0], [-0.13, -0.1, 0], [0.02, 0.08, 0], [0.09, 0.24, 0]], [0.004, 0.06, 0.105, 0.115, 0.07]), '#e3170d'),
    tint(ball(0.085, 0.09, 0.245, 0, 1, 0.5, 1), '#3f9b2f'),
    tint(horn([[0.09, 0.25, 0], [0.1, 0.33, 0], [0.16, 0.39, 0]], [0.028, 0.02, 0.026], 8), '#3f9b2f'),
  ],
  donut: () => {
    const out = [
      tint(new THREE.TorusGeometry(0.2, 0.115, 16, 32), '#d99a4e'),
      tint(new THREE.TorusGeometry(0.2, 0.112, 14, 32).scale(1, 1, 0.9).translate(0, 0, 0.03), '#ff6fae'),
    ];
    const cols = ['#fff', '#ffd43b', '#4dabf7', '#69db7c'];
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      const r = 0.2 + Math.sin(i * 5.1) * 0.055;
      out.push(tint(new THREE.BoxGeometry(0.05, 0.017, 0.017).rotateZ(i * 1.7).translate(Math.cos(a) * r, Math.sin(a) * r, 0.128), cols[i % 4]));
    }
    return out;
  },
  lemon: () => {
    const pts = [[0.001, -0.31], [0.035, -0.28], [0.05, -0.24], [0.13, -0.18], [0.185, -0.06], [0.19, 0.05], [0.13, 0.17], [0.055, 0.23], [0.035, 0.27], [0.001, 0.28]];
    return [
      tint(new THREE.LatheGeometry(new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))).getPoints(28), 24).rotateZ(-0.7), '#ffe11a'),
      tint(ball(0.1, 0.24, 0.24, 0, 1, 0.22, 0.5).rotateZ(0.1), '#4fa83a'),
    ];
  },
  peel: () => {
    const out = [tint(horn([[0, -0.08, 0], [0, 0.08, 0], [0.03, 0.2, 0]], [0.09, 0.05, 0.03], 8), '#f2c21a'), tint(ball(0.032, 0.03, 0.2, 0), '#5d4312')];
    for (let i = 0; i < 4; i++) {
      const leaf = horn([[0, 0.02, 0], [0.14, 0.03, 0], [0.26, -0.13, 0], [0.36, -0.22, 0]], [0.07, 0.085, 0.07, 0.012], 8).scale(1, 0.55, 1);
      out.push(tint(leaf.rotateY((i * Math.PI) / 2 + 0.4), i % 2 ? '#ffd52e' : '#ffe15c'));
    }
    return out;
  },
  magnet: () => {
    const out = [tint(new THREE.TorusGeometry(0.17, 0.068, 12, 24, Math.PI), '#e2231a')];
    for (const k of [-1, 1]) {
      out.push(tint(new THREE.CylinderGeometry(0.068, 0.068, 0.13, 14).translate(k * 0.17, -0.065, 0), '#e2231a'));
      out.push(tint(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 14).translate(k * 0.17, -0.18, 0), '#eef1f4'));
    }
    return out;
  },
  box: () => [
    tint(new THREE.BoxGeometry(0.42, 0.36, 0.42), '#7a3ff0'),
    tint(new THREE.BoxGeometry(0.48, 0.1, 0.48).translate(0, 0.2, 0), '#9a63ff'),
    tint(new THREE.BoxGeometry(0.1, 0.48, 0.5).translate(0, 0.02, 0), '#ffd21f'),
    tint(new THREE.BoxGeometry(0.5, 0.48, 0.1).translate(0, 0.02, 0), '#ffd21f'),
    tint(new THREE.TorusGeometry(0.085, 0.032, 8, 16).scale(1, 0.8, 1).rotateY(0.5).translate(-0.09, 0.32, 0), '#ffd21f'),
    tint(new THREE.TorusGeometry(0.085, 0.032, 8, 16).scale(1, 0.8, 1).rotateY(-0.5).translate(0.09, 0.32, 0), '#ffd21f'),
  ],
};
// בועה = כדור שקוף עם לב כחול קטן בפנים
SHAPES.bubble = () => [tint(ball(0.13, 0, 0, 0), '#37b6ff'), tint(ball(0.05, -0.05, 0.06, 0.09), '#ffffff')];

const geos = {};
const geo = (kind) => (geos[kind] ||= mergeGeometries(SHAPES[kind]()));
let skin = null;
let glass = null;
const material = () => (skin ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, envMapIntensity: 1.1, emissive: '#ffffff', emissiveIntensity: 0.05 }));
/** הבועה: בהירה בשפה ושקופה באמצע */
export const bubbleMaterial = () => (glass ||= new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: 'varying vec3 n, v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec3 n, v; void main(){ float f = 1. - abs(dot(normalize(n), normalize(v)));
    vec3 c = mix(vec3(.45, .85, 1.), vec3(1., .75, .95), .5 + .5 * sin(n.y * 5. + n.x * 3.));
    float hot = smoothstep(.94, .99, dot(normalize(n), normalize(vec3(-.45, .6, .65))));
    gl_FragColor = vec4(c + hot, .1 + pow(f, 2.2) * .8 + hot * .8); }`,
}));
const sphere = new THREE.SphereGeometry(1, 28, 20);
export const bubbleMesh = (r) => {
  const m = new THREE.Mesh(sphere, bubbleMaterial());
  m.scale.setScalar(r);
  m.renderOrder = 6;
  return m;
};

const ringGeo = new THREE.RingGeometry(0.34, 0.45, 28).rotateX(-Math.PI / 2);
const spikes = (() => {
  // טבעת משוננת לדברים הרעים: מבדילים גם בלי צבע
  const s = new THREE.Shape();
  for (let i = 0; i < 24; i++) s[i ? 'lineTo' : 'moveTo'](Math.cos((i * Math.PI) / 12) * (i % 2 ? 0.38 : 0.52), Math.sin((i * Math.PI) / 12) * (i % 2 ? 0.38 : 0.52));
  s.holes.push(new THREE.Path().absarc(0, 0, 0.3, 0, Math.PI * 2));
  return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
})();
const mark = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
let marks = null;

function thing(kind) {
  marks ||= { good: mark('#7dff6a'), bad: mark('#ff3b30') };
  const g = new THREE.Group();
  const body = new THREE.Mesh(geo(kind), material());
  body.scale.setScalar(kind === 'box' ? 1.12 : 1.25);
  const { good } = ITEMS[kind];
  const ring = new THREE.Mesh(good ? ringGeo : spikes, good ? marks.good : marks.bad);
  ring.position.y = 0.016;
  ring.renderOrder = 2;
  g.add(ring, body);
  if (kind === 'bubble') {
    const b = bubbleMesh(0.34);
    body.add(b);
    b.scale.setScalar(0.27);
  }
  return { g, body, ring, good };
}

/** כל ההפתעות של מסלול. draw מציג רק את הקרובות */
export function itemsLayer(track) {
  const group = new THREE.Group();
  const lay = (o, one) => {
    const p = sample(track, o.s);
    const at = place(p, o.d);
    one.g.position.set(at.x, p.y, at.z);
    one.g.rotation.set(Math.atan(p.slope), -p.h, 0, 'YXZ');
    group.add(one.g);
    return { ...one, o, gone: 0 };
  };
  const list = track.items.map((o) => lay(o, thing(o.kind)));
  const traps = new Map(); // קליפות שיריבים השאירו
  const show = (one, clock, i, at) => {
    const { body, good } = one;
    // מה שנשאר מאחור נעלם לפני שיסתיר את המצלמה
    const k = Math.max(0, 1 - one.gone / 0.25) * Math.max(0, Math.min(1, (one.o.s - at + 0.9) * 2));
    one.g.scale.setScalar(k);
    body.position.y = (good ? 0.5 : 0.36) + Math.sin(clock * 2.6 + i) * 0.05 + one.gone * 3;
    if (good) body.rotation.y = clock * 1.6 + i;
    else body.rotation.set(0, Math.sin(clock * 3 + i) * 0.5, Math.sin(clock * 9 + i) * 0.09);
  };
  return {
    group,
    draw(st, clock, dt) {
      list.forEach((one, i) => {
        const away = one.o.s - st.s;
        one.gone = st.taken.has(i) ? one.gone + dt : 0;
        one.g.visible = away > -0.9 && away < 55 && one.gone < 0.25;
        if (one.g.visible) show(one, clock, i, st.s);
      });
      for (const o of st.traps) {
        if (!traps.has(o)) traps.set(o, lay(o, thing('peel')));
        show(traps.get(o), clock, 3, st.s);
      }
      for (const [o, one] of traps) {
        if (st.traps.includes(o)) continue;
        group.remove(one.g);
        traps.delete(o);
      }
    },
  };
}

/** להבות הטורבו מאחורי המכונית */
export function flameMesh() {
  const g = new THREE.Group();
  const mat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false });
  const outer = mat('#ff7a12', 0.75);
  const inner = mat('#fff0a0', 0.95);
  const cone = new THREE.ConeGeometry(1, 1, 14).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  for (const x of [-0.13, 0.13]) {
    for (const [m, r, l] of [[outer, 0.085, 0.75], [inner, 0.045, 0.45]]) {
      const f = new THREE.Mesh(cone, m);
      f.position.set(x, 0.17, 0.6);
      f.scale.set(r, r, l);
      f.userData.l = l;
      f.renderOrder = 6;
      g.add(f);
    }
  }
  return {
    group: g,
    flicker(clock) {
      g.children.forEach((f, i) => {
        f.scale.z = f.userData.l * (0.8 + 0.3 * Math.sin(clock * 47 + i * 2));
      });
    },
    dispose() {
      cone.dispose();
      outer.dispose();
      inner.dispose();
    },
  };
}
