// המכונית: דגם GLB, גלגלים שנחתכים מהדגם ומסתובבים, צבע מתחלף וסימני צמיגים
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { asset } from './textures.js';

const SCALE = 1.32;
const FAT = 1.14;
const LIFT = 0.012; // הגוף מורם מעט מעל הצמיגים
export const REST = 0.2125 + LIFT;
let cache = null;

// מרכזי הגלגלים בדגם (יחידות הדגם: אורך 1)
const WHEELS = [
  { z: 0.25, r: 0.088 }, { z: -0.3, r: 0.088 },
];

function split(geo) {
  // משולשים שכל קודקודיהם בתוך הגליל של גלגל -> רשת נפרדת, כדי שתסתובב
  const P = geo.attributes.position;
  const I = geo.index.array;
  const body = [];
  const wheels = WHEELS.flatMap((w) => [-1, 1].map((side) => ({ ...w, side, idx: [] })));
  const inside = (i, w) => {
    const x = P.getX(i) * w.side;
    return x > 0.125 && Math.hypot(P.getY(i) + 0.2125 - w.r, P.getZ(i) - w.z) < w.r + 0.004;
  };
  for (let t = 0; t < I.length; t += 3) {
    const w = wheels.find((q) => inside(I[t], q) && inside(I[t + 1], q) && inside(I[t + 2], q));
    (w ? w.idx : body).push(I[t], I[t + 1], I[t + 2]);
  }
  return { body, wheels };
}

// הדגם נטען ונחתך פעם אחת; כל המכוניות במרוץ חולקות אותו
async function model() {
  const gltf = await new GLTFLoader().loadAsync(asset('car.glb'));
  let mesh = null;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (o.isMesh) mesh = o;
  });
  const geo = mesh.geometry.clone();
  // quantize שומר מיקום מוקטן; מחזירים ליחידות הדגם
  const P = geo.attributes.position;
  const v = new THREE.Vector3();
  const flat = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld);
    v.toArray(flat, i * 3);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(flat, 3));
  const { body, wheels } = split(geo);
  const piece = (index) => {
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(index);
    return g;
  };
  return { material: mesh.material, body: piece(body), wheels: wheels.map((w) => ({ ...w, geo: piece(w.idx) })) };
}

/** rival = מכונית של מישהו אחר: בלי צל כבד */
export async function loadCar({ rival = false } = {}) {
  cache ||= model();
  cache.catch(() => {
    cache = null;
  });
  const { material, body, wheels } = await cache;
  const mat = material.clone();
  mat.envMapIntensity = 1.15;
  const paint = { value: new THREE.Color('#fff') };
  const paintOn = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.paint = paint;
    sh.uniforms.paintOn = paintOn;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 paint; uniform float paintOn;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 c = diffuseColor.rgb; float blue = smoothstep(.02, .12, min(c.b, c.g * 1.6) - c.r * 1.25);
          diffuseColor.rgb = mix(c, paint * clamp(c.b / .5, .12, 1.7), blue * paintOn); }`);
  };
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  root.add(tilt);
  tilt.scale.setScalar(SCALE);
  const part = (g) => {
    const m = new THREE.Mesh(g, mat);
    m.castShadow = !rival;
    return m;
  };
  const shell = new THREE.Group();
  shell.position.y = REST;
  tilt.add(shell);
  const bodyMesh = part(body);
  shell.add(bodyMesh);
  // פנסים אחוריים כתומים
  const lamp = new THREE.MeshStandardMaterial({ color: '#ff8a1c', emissive: '#ff5a00', emissiveIntensity: 0.55, roughness: 0.2 });
  for (const side of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 12), lamp);
    l.position.set(side * 0.176, -0.052, 0.462);
    shell.add(l);
  }
  const spin = wheels.map((w) => {
    const pivot = new THREE.Group();
    pivot.position.set(w.side * 0.012, w.r * FAT - 0.2125 - LIFT, w.z);
    const m = part(w.geo);
    m.position.set(0, 0.2125 - w.r, -w.z);
    // צמיגים עבים יותר מהדגם – נראים טוב מאחור
    const fat = new THREE.Group();
    fat.position.x = w.side * 0.17;
    fat.scale.set(1.5, FAT, FAT);
    m.position.x = -w.side * 0.17;
    const roll = new THREE.Group();
    roll.add(m);
    fat.add(roll);
    pivot.add(fat);
    shell.add(pivot);
    return { pivot, roll, front: w.z < 0 === FRONT_NEG };
  });
  return {
    root, tilt, shell, bodyMesh,
    setColor(hex) {
      paintOn.value = hex ? 1 : 0;
      if (hex) paint.value.set(hex);
    },
    turn(dist, steer) {
      for (const w of spin) {
        w.roll.rotation.x -= (dist / (0.088 * SCALE)) * (FRONT_NEG ? 1 : -1);
        if (w.front) w.pivot.rotation.y = steer;
      }
    },
    dispose() {
      mat.dispose();
      lamp.dispose();
    },
  };
}
// לאן פונה חזית הדגם: true = לכיוון z שלילי (קדימה במשחק)
export const FRONT_NEG = true;

/** סימני צמיגים: שתי רצועות כהות שנמשכות מאחורי המכונית ודועכות */
export function makeSkids() {
  const N = 90;
  const pos = new Float32Array(N * 4 * 3);
  const al = new Float32Array(N * 4 * 2);
  const idx = [];
  for (let i = 0; i < N - 1; i++) {
    for (const o of [0, 2]) {
      const a = i * 4 + o;
      idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('al', new THREE.BufferAttribute(al, 2).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute vec2 al; varying vec2 v; void main(){ v = al; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec2 v; void main(){ float x = abs(v.y - .5) * 2.; float tread = .55 + .45 * step(.35, fract(v.y * 3.));
      gl_FragColor = vec4(.10,.055,.03, v.x * tread * (1. - smoothstep(.8, 1., x)) * .62); }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 2;
  let rows = [];
  return {
    mesh: m,
    clear() {
      rows = [];
    },
    add(x, y, z, h, on) {
      const last = rows[0];
      if (last && Math.hypot(last.x - x, last.z - z) < 0.16) return;
      rows.unshift({ x, y, z, h, on });
      if (rows.length > N) rows.pop();
      for (let i = 0; i < N; i++) {
        const r = rows[Math.min(i, rows.length - 1)];
        const rx = Math.cos(r.h);
        const rz = Math.sin(r.h);
        const a = i < rows.length && r.on ? 1 - i / N : 0;
        [-0.275, -0.165, 0.165, 0.275].forEach((o, k) => {
          pos.set([r.x + rx * o, r.y + 0.006, r.z + rz * o], (i * 4 + k) * 3);
          al.set([a, k % 2], (i * 4 + k) * 2);
        });
      }
      g.attributes.position.needsUpdate = true;
      g.attributes.al.needsUpdate = true;
    },
  };
}
