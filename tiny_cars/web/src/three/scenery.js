// הצדדים: אלפי צמחים / חפצים מתמונה אחת (InstancedMesh, קריאת ציור אחת), תמיד פונים למצלמה.
import * as THREE from 'three';
import sprites from '../data/sprites.json';
import { between, makeRng, pick } from '../lib/rng.js';
import { place, sample, STEP } from '../lib/track.js';

const NEAR_TRACK = 0.28;

/** רשימת החפצים בצדדים – לא חוסמים את המסלול גם כשהוא מתעקל */
export function layout(world, track, q = { dense: 1, rows: 9 }) {
  const rng = makeRng(world.seed * 31 + track.level * 7 + 1);
  const list = [];
  const clear = (x, z, s, half) => {
    const i0 = Math.max(0, Math.floor((s - 16) / STEP));
    const i1 = Math.min(track.pts.length - 1, Math.ceil((s + 16) / STEP));
    for (let i = i0; i <= i1; i += 2) {
      const p = track.pts[i];
      if (Math.hypot(p.x - x, p.z - z) < p.w / 2 + half + NEAR_TRACK) return false;
    }
    return true;
  };
  const end = track.length + 45;
  const at = (s) => {
    if (s < 0 || s > track.length - 1) {
      const e = sample(track, s < 0 ? 0 : track.length - 0.5);
      const far = s < 0 ? s : s - track.length + 0.5;
      return { ...e, x: e.x + Math.sin(e.h) * far, z: e.z - Math.cos(e.h) * far };
    }
    return sample(track, s);
  };
  const add = (kind, s, side, off, size, y = 0) => {
    const p = at(s);
    const d = side * (p.w / 2 + off);
    const q = place(p, d);
    const sp = sprites[world.id][kind];
    const wide = kind < 4 ? size * sp.ar : size;
    const tall = kind < 4 ? size : size / sp.ar;
    if (clear(q.x, q.z, s, Math.min(wide * 0.36, 0.9))) list.push({ x: q.x, y, z: q.z, w: wide, h: tall, kind, flip: rng() < 0.5, tone: between(rng, 0.86, 1.08) });
  };
  for (const side of [-1, 1]) {
    // שורה נמוכה צמודה לקרש
    for (let s = -6; s < end; s += (world.lowGap / q.dense) * between(rng, 0.7, 1.3)) {
      const off = between(rng, 0.35, 2.6);
      add(pick(rng, world.low), s, side, off, between(rng, ...world.lowSize) * (off > 1.4 ? 1.15 : 1));
    }
    // שורות גבוהות מאחור
    for (let r = 0; r < Math.min(world.tallRows, q.rows); r++) {
      for (let s = -6; s < end; s += (world.tallGap / q.dense) * (1 + r * 0.35) * between(rng, 0.75, 1.3)) {
        add(pick(rng, world.tall), s, side, 2.5 + r * 1.9 + between(rng, -0.4, 1), between(rng, ...world.tallSize) * (1 + r * 0.1));
      }
    }
    // מדי פעם חפץ ענק קרוב – נותן תחושה שהמכונית קטנטנה
    for (let s = 14; s < end; s += between(rng, 15, 26)) {
      add(pick(rng, world.big), s, side, between(rng, 1.5, 2.2), between(rng, 2.7, 3.5));
    }
  }
  if (world.hang !== null) {
    for (let s = 12; s < end; s += between(rng, 9, 15)) {
      const p = at(s);
      const q = place(p, between(rng, -3.4, 3.4));
      const size = between(rng, 1.3, 1.8);
      list.push({ x: q.x, y: between(rng, 5.4, 6.6), z: q.z, w: size, h: size / sprites[world.id][world.hang].ar, kind: world.hang, flip: false, tone: 0.95, rope: true });
    }
  }
  return list;
}

/** fixed = כמה פריטים בסוף הרשימה הם מכשולים, שאסור להעלים כשמדללים */
export function sceneryMesh(world, list, tex, { aa = true, fixed = 0 } = {}) {
  const geo = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  plane.translate(0, 0.5, 0);
  geo.index = plane.index;
  geo.setAttribute('position', plane.attributes.position);
  geo.setAttribute('uv', plane.attributes.uv);
  const n = list.length;
  const a = new Float32Array(n * 4);
  const b = new Float32Array(n * 4);
  const c = new Float32Array(n * 3);
  list.forEach((o, i) => {
    const sp = sprites[world.id][o.kind];
    a.set([o.x, o.y - o.h * 0.02, o.z, o.tone], i * 4);
    b.set([o.flip ? sp.u + sp.w : sp.u, sp.v, o.flip ? -sp.w : sp.w, sp.h], i * 4);
    c.set([o.w, o.h, i >= n - fixed ? 0 : (i * 0.618034) % 1], i * 3);
  });
  geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(a, 4));
  geo.setAttribute('iUv', new THREE.InstancedBufferAttribute(b, 4));
  geo.setAttribute('iSize', new THREE.InstancedBufferAttribute(c, 3));
  geo.instanceCount = n;
  const organic = ['garden', 'beach', 'dino', 'reef'].includes(world.id);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: tex }, time: { value: 0 }, keep: { value: 1 }, fogCol: { value: new THREE.Color(world.fog) }, sway: { value: organic ? 1 : 0 },
      sun: { value: new THREE.Color(world.sun) },
    },
    alphaToCoverage: aa,
    vertexShader: `
      attribute vec4 iPos; attribute vec4 iUv; attribute vec3 iSize;
      uniform float time, sway, keep; varying vec2 vUv; varying float vD, vTone, vY;
      void main() {
        vec3 to = cameraPosition - iPos.xyz; float d = length(to.xz);
        vec2 f = to.xz / max(d, .001);
        vec3 right = vec3(f.y, 0., -f.x);
        float grow = (1. - smoothstep(52., 64., d)) * step(iSize.z, keep);
        float sw = sin(time * 1.3 + iPos.x * 1.7 + iPos.z) * .018 * sway * position.y * iSize.y;
        vec3 p = iPos.xyz + right * (position.x * iSize.x * grow + sw) + vec3(0., position.y * iSize.y * grow, 0.);
        vUv = iUv.xy + uv * iUv.zw; vD = d; vTone = iPos.w; vY = position.y * iSize.y + iPos.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D map; uniform vec3 fogCol, sun; varying vec2 vUv; varying float vD, vTone, vY;
      void main() {
        vec4 t = texture2D(map, vUv);
        // חידוד הקצה כך שיישאר נקי בכל מרחק
        float al = clamp((t.a - .42) / max(fwidth(t.a), .0001) + .5, 0., 1.);
        // חפץ ממש ליד המצלמה נעלם בעדינות במקום לחסום
        if (al < ${aa ? '.35' : '.5'} || vD < 1.1) discard;
        vec3 c = t.rgb * vTone * mix(vec3(1.), sun, .5) * 1.12;
        // כהה למטה ליד הקרקע (צל בין הצמחים)
        c *= mix(.45, 1., smoothstep(-.1, 1.3, vY));
        c = mix(c, fogCol, smoothstep(16., 62., vD) * .55);
        gl_FragColor = vec4(c, al);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  return m;
}

/** צל רך מתחת לכל חפץ בצד */
export function blobMesh(list, tex) {
  const on = list.filter((o) => o.y === 0);
  const g = new THREE.PlaneGeometry(1, 1);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }), on.length);
  const M = new THREE.Matrix4();
  on.forEach((o, i) => {
    const s = Math.min(o.w, 2.6) * 1.15;
    M.makeScale(s, 1, s * 0.8).setPosition(o.x + s * 0.12, 0.012 + (i % 7) * 0.001, o.z + s * 0.05);
    m.setMatrixAt(i, M);
  });
  m.frustumCulled = false;
  m.renderOrder = 1;
  return m;
}

export function ropeMesh(list) {
  const on = list.filter((o) => o.rope);
  if (!on.length) return null;
  const pts = [];
  for (const o of on) {
    const y = o.y + o.h * 0.5;
    for (const k of [-0.3, 0.3]) pts.push(o.x + o.w * k, y, o.z, o.x, y + 2.2, o.z);
    pts.push(o.x, y + 2.2, o.z, o.x, y + 9, o.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x5a4a34 }));
}
