// הקרש שנוסעים עליו: רצועה עם עובי ופינות מעוגלות, מחברים בין קרשים, צבע במקפצות וצל עלים
import * as THREE from 'three';
import { STEP } from '../lib/track.js';

const THICK = 0.17;
const R = 0.05;
export const PLANK = 7; // אורך קרש אחד

export function trackGeometry(track) {
  const pos = [];
  const nor = [];
  const uv = []; // u לרוחב, v לאורך (ביחידות עולם)
  const extra = []; // צבע, מרחק לאורך, פינה (להצללת השפה)
  const idx = [];
  // חתך הקרש: [היסט צד יחסית לשפה, גובה, נורמל x, נורמל y]
  const ring = (w) => {
    const h = w / 2;
    return [
      [-h + R * 2, -THICK, 0, -1], [-h, -THICK + R, -1, -0.3], [-h, -R, -1, 0.1], [-h + R * 0.4, -R * 0.35, -0.7, 0.7], [-h + R, 0, 0, 1],
      [h - R, 0, 0, 1], [h - R * 0.4, -R * 0.35, 0.7, 0.7], [h, -R, 1, 0.1], [h, -THICK + R, 1, -0.3], [h - R * 2, -THICK, 0, -1],
    ];
  };
  const N = 10;
  const { pts } = track;
  let open = false;
  const marks = []; // כמה אינדקסים יש עד כל נקודה – כדי לצייר רק את הקטע הקרוב
  const row = (p, s, push = 0) => {
    const cx = Math.cos(p.h);
    const cz = Math.sin(p.h);
    for (const [x, y, nx, ny] of ring(p.w)) {
      pos.push(p.x + cx * x + Math.sin(p.h) * push, p.y + y, p.z + cz * x - Math.cos(p.h) * push);
      const l = Math.hypot(nx, ny);
      nor.push((cx * nx) / l, ny / l, (cz * nx) / l);
      uv.push(x + (y < -R ? y * Math.sign(x) : 0), s);
      extra.push(p.paint ? 1 : 0, y < -R * 0.5 ? 1 : 0);
    }
  };
  const cap = (base, front) => {
    // מכסה לקצה הקרש
    const p0 = pos.length / 3;
    for (let i = 0; i < N; i++) {
      const j = base + i;
      pos.push(pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]);
      nor.push(0, 0.25, front ? 1 : -1);
      uv.push(uv[j * 2], uv[j * 2 + 1] + pos[j * 3 + 1]);
      extra.push(extra[j * 2], 1);
    }
    for (let i = 1; i < N - 1; i++) {
      if (front) idx.push(p0, p0 + i + 1, p0 + i);
      else idx.push(p0, p0 + i, p0 + i + 1);
    }
  };
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[i - 1];
    marks.push(idx.length);
    if (!p.solid) {
      if (open) cap(pos.length / 3 - N, false);
      open = false;
      continue;
    }
    if (open && Math.abs(p.y - prev.y) > 0.3) {
      cap(pos.length / 3 - N, false);
      open = false;
    }
    const base = pos.length / 3;
    row(p, i * STEP);
    if (open) {
      for (let k = 0; k < N; k++) {
        const a = base - N + k;
        const b = base - N + ((k + 1) % N);
        idx.push(a, b, a + N, b, b + N, a + N);
      }
    } else {
      cap(base, true);
      // אחרי המכסה השורה הבאה צריכה להמשיך משורה "נקייה"
      row(p, i * STEP);
      open = true;
    }
  }
  if (open) cap(pos.length / 3 - N, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('extra', new THREE.Float32BufferAttribute(extra, 2));
  g.setIndex(idx);
  g.userData.window = (from, to) => {
    const a = marks[Math.max(0, Math.floor(from / STEP))] ?? 0;
    const b = marks[Math.ceil(to / STEP)] ?? idx.length;
    g.setDrawRange(a, b - a);
  };
  return g;
}

export function trackMaterial(world, wood, dapple) {
  const m = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.62, metalness: 0, envMapIntensity: 0.45, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.dapple = { value: dapple };
    sh.uniforms.dappleAmt = { value: world.dapple };
    sh.uniforms.paintCol = { value: new THREE.Color(world.paint) };
    sh.uniforms.planks = { value: [0, 1, 2, 3].map((i) => new THREE.Color(world.planks[i % world.planks.length])) };
    sh.uniforms.plankN = { value: world.planks.length };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 extra; varying vec2 vExtra; varying vec2 vBoard; varying vec3 vW;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vBoard = uv; vExtra = extra; vMapUv = vec2(uv.x / 1.9, uv.y / 3.2);`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D dapple; uniform float dappleAmt; uniform vec3 paintCol; uniform vec3 planks[4]; uniform float plankN;
        varying vec2 vExtra; varying vec2 vBoard; varying vec3 vW;
        float h1(float n){ return fract(sin(n * 91.17) * 43758.5); }`)
      .replace('#include <map_fragment>', `
        float bi = floor(vBoard.y / ${PLANK.toFixed(1)});
        float bf = fract(vBoard.y / ${PLANK.toFixed(1)}) * ${PLANK.toFixed(1)};
        vec2 wuv = vMapUv + vec2(h1(bi), h1(bi + 7.));
        vec3 woodA = texture2D(map, wuv).rgb;
        // עץ בהיר וטבעי: פחות כתום, יותר ניגוד בסיבים
        float wl = dot(woodA, vec3(.3, .6, .1));
        woodA = mix(vec3(wl), woodA, .62);
        woodA *= mix(.78, 1.22, smoothstep(.28, .52, wl)) * vec3(1.34, 1.27, 1.2);
        vec3 base = woodA * planks[int(mod(bi, plankN))] * (.93 + .14 * h1(bi + 3.));
        // חריץ בין קרש לקרש, ושפה קצת בהירה (עץ חתוך)
        float seam = smoothstep(.0, .035, abs(bf - .02));
        base *= mix(.32, 1., seam);
        float painted = smoothstep(.46, .54, vExtra.x);
        base = mix(base, paintCol * mix(.72, 1.12, smoothstep(.2, .62, dot(woodA, vec3(.33)))), painted * .97);
        base *= mix(1., .8, vExtra.y);
        // ברגים בקצות הקרש
        vec2 sc = vec2(abs(vBoard.x) - .85, min(bf, ${PLANK.toFixed(1)} - bf) - .28);
        base = mix(base, vec3(.25, .21, .18), (1. - smoothstep(.018, .028, length(sc))) * (1. - painted));
        diffuseColor.rgb *= base;`)
      .replace('#include <opaque_fragment>', `
        float dp = texture2D(dapple, vW.xz * .115).r * .6 + texture2D(dapple, vW.zx * .21 + .3).r * .4;
        outgoingLight *= mix(vec3(1.), mix(vec3(.5, .52, .62), vec3(1.1), smoothstep(.35, .95, dp)), dappleAmt * 1.5);
        #include <opaque_fragment>`);
  };
  return m;
}
