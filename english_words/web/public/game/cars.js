// המכונית של השחקן, התנועה ברחובות והאנשים על המדרכות
import * as THREE from './lib/three.js';
import { PITCH, HALF, EDGE, LANES, CURB, groundHeight, pushOut } from './city.js';

const WHEELS = [[0.977, 0.384, 1.485], [-0.977, 0.384, 1.485], [0.982, 0.384, -1.314], [-0.982, 0.384, -1.314]];
const loader = new THREE.GLTFLoader().setMeshoptDecoder(THREE.MeshoptDecoder);
const load = (name) => loader.loadAsync(new URL(`./assets/${name}.glb`, import.meta.url).href);

export async function loadAssets(onStep) {
  let n = 0;
  const step = (p) => p.then((x) => { onStep?.(++n / 4); return x; });
  const [car, wheel, lod, person] = await Promise.all([step(load('car')), step(load('wheel')), step(load('car_lod')), step(load('person'))]);
  return { car: car.scene, wheel: wheel.scene, lod: lod.scene, person };
}

// חומרים לפי השמות שבדגם
function carMaterials(paint) {
  const S = (color, roughness, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const m = {
    'Paint 1 Carmine': new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03 }),
    'Paint 2 Carmine': new THREE.MeshPhysicalMaterial({ color: '#0b0c0f', metalness: 0.6, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 }),
    Glass: new THREE.MeshPhysicalMaterial({ color: '#05080b', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.62, clearcoat: 1, envMapIntensity: 1.5 }),
    Mechanical: S('#15161a', 0.5, 0.7), Black: S('#060607', 0.55), 'Interior 1': S('#0c0c0e', 0.8), 'Interior 3 Carmine': S('#7c1208', 0.6), Floormat: S('#0a0a0a', 1),
    Dashboard: S('#02060a', 0.3, 0, { emissive: '#39c6ff', emissiveIntensity: 0.6 }), Hardware: S('#8d9094', 0.3, 1), Signallight: S('#200a00', 0.3, 0, { emissive: '#ff8a00', emissiveIntensity: 0.25 }),
    Brakelight: S('#200', 0.3, 0, { emissive: '#ff1408', emissiveIntensity: 1.2 }), Headlight: S('#223', 0.2, 0, { emissive: '#dfeaff', emissiveIntensity: 3 }), Mirror: S('#fff', 0.02, 1), 'Panel Sides': S('#101114', 0.45, 0.4),
    Brake: S('#c81200', 0.4, 0.3), Disc: S('#9a9da1', 0.3, 1), Tireside: S('#0b0b0c', 0.85), Tiretread: S('#070708', 0.95), Rim2: S('#c9ccd2', 0.22, 1), Rim1: S('#1c1d21', 0.3, 0.9),
  };
  return m;
}

function dress(root, mats, cast = true) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = mats[o.material.name] || mats.Black;
    o.castShadow = cast && o.material !== mats.Glass;
    o.receiveShadow = true;
  });
}

// צל רך מתחת לרכב (גם כשאין שמש ישירה)
function blobTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const x = c.getContext('2d');
  x.filter = 'blur(9px)'; x.fillStyle = '#000'; x.fillRect(14, 16, 36, 96);
  return new THREE.CanvasTexture(c);
}

export function createCar(assets, shared, paint) {
  const group = new THREE.Group(), body = new THREE.Group();
  const mats = carMaterials(paint);
  dress(assets.car, mats);
  body.add(assets.car);
  group.add(body);
  dress(assets.wheel, mats);
  const wheels = WHEELS.map(([x, y, z], i) => {
    const steer = new THREE.Group(), spin = new THREE.Group();
    const w = i ? assets.wheel.clone() : assets.wheel;
    if (x < 0) w.rotation.y = Math.PI;
    const holder = new THREE.Group();
    holder.add(w);
    spin.add(holder); steer.add(spin); steer.position.set(x, y, z);
    group.add(steer);
    return { steer, spin };
  });
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, opacity: 0.75, depthWrite: false }));
  blob.position.y = 0.03;
  blob.renderOrder = 1;
  group.add(blob);
  const spots = [-0.65, 0.65].map((x) => {
    const l = new THREE.SpotLight('#dfe8ff', 0, 60, 0.5, 0.6, 1.1);
    l.position.set(x, 0.65, 2.1); l.target.position.set(x * 1.6, 0, 14);
    group.add(l, l.target);
    return l;
  });

  const car = {
    group, x: LANES[1], z: 28, y: 0, h: Math.PI, vx: 0, vz: 0, speed: 0, steer: 0, roll: 0, pitch: 0, slip: 0, spin: 0, bump: 0, r: 1.12, mats,
    setPaint(c) { mats['Paint 1 Carmine'].color.set(c); },
    setNight(n) { spots.forEach((l) => { l.intensity = n > 0.5 ? 120 * n : 0; }); mats.Headlight.emissiveIntensity = 2 + n * 8; },
    // נהיגה: מודל אופניים פשוט עם אחיזה לצדדים, קל לילדים
    update(dt, input, buildings) {
      let fx = Math.sin(car.h), fz = Math.cos(car.h);
      let vf = car.vx * fx + car.vz * fz;
      let vs = car.vx * -fz + car.vz * fx; // ימינה
      const max = 36;
      const gas = input.gas, brake = input.brake;
      if (gas > 0) vf += (vf < 0 ? 26 : 15 * (1 - Math.max(0, vf) / max)) * gas * dt;
      if (brake > 0) vf -= (vf > 0.5 ? 26 : vf > -9 ? 9 : 0) * brake * dt;
      vf -= vf * (gas > 0 ? 0.04 : 0.55) * dt;
      if (!gas && !brake && Math.abs(vf) < 0.25) vf = 0;
      const k = Math.min(1, Math.abs(vf) / max);
      const limit = 0.5 * (1 - k) ** 1.4 + 0.075;
      car.steer += (input.steer * limit - car.steer) * Math.min(1, dt * 9);
      const yaw = -(vf / 2.8) * Math.tan(car.steer) * (input.hand ? 1.35 : 1);
      car.h += yaw * dt;
      const old = car.h - yaw * dt;
      // המהירות נשארת בכיוון הישן, והצמיגים מושכים אותה בהדרגה לכיוון החדש
      const ox = Math.sin(old), oz = Math.cos(old);
      const wx = ox * vf - oz * vs, wz = oz * vf + ox * vs;
      fx = Math.sin(car.h); fz = Math.cos(car.h);
      const speedNow = Math.hypot(wx, wz);
      vf = wx * fx + wz * fz; vs = wx * -fz + wz * fx;
      vs *= Math.exp(-(input.hand ? 1.3 : 7.5) * dt);
      if (!input.hand && speedNow > 1) vf = Math.sign(vf || 1) * Math.min(Math.hypot(vf, vs * 0.6), Math.max(Math.abs(vf), speedNow * 0.995));
      if (input.hand) vf *= Math.exp(-0.7 * dt);
      car.vx = fx * vf - fz * vs; car.vz = fz * vf + fx * vs;
      car.x += car.vx * dt; car.z += car.vz * dt;
      car.slip = Math.abs(vs);
      let hit = 0;
      for (const o of [1.25, -1.1]) {
        const p = { x: car.x + fx * o, z: car.z + fz * o }, bx = p.x, bz = p.z;
        const n = pushOut(p, car.r, buildings);
        if (!n) continue;
        const dx = p.x - bx, dz = p.z - bz;
        car.x += dx; car.z += dz;
        car.h += (o > 0 ? 1 : -1) * (dx * fz - dz * fx) * 0.12;
        const vn = car.vx * n.x + car.vz * n.z;
        if (vn < 0) { hit = Math.max(hit, -vn); car.vx -= n.x * vn * 1.25; car.vz -= n.z * vn * 1.25; car.vx *= 0.97; car.vz *= 0.97; }
      }
      const accel = (vf - car.speed) / Math.max(dt, 0.001);
      car.speed = vf;
      const gy = (groundHeight(car.x + fx * 1.4, car.z + fz * 1.4) + groundHeight(car.x - fx * 1.3, car.z - fz * 1.3)) / 2;
      const ny = car.y + (gy - car.y) * Math.min(1, dt * 14);
      car.y = ny;
      car.pitch += (Math.max(-0.05, Math.min(0.05, -accel * 0.0022)) - car.pitch) * Math.min(1, dt * 6);
      car.roll += (Math.max(-0.06, Math.min(0.06, yaw * vf * 0.0045)) - car.roll) * Math.min(1, dt * 6);
      car.spin += (vf / 0.384) * dt;
      mats.Brakelight.emissiveIntensity = brake > 0 && vf > 0.5 ? 9 : 1.2 + shared.uNight.value * 1.6;
      group.position.set(car.x, car.y, car.z);
      group.rotation.y = car.h;
      body.rotation.set(car.pitch, 0, car.roll);
      wheels.forEach((w, i) => { w.steer.rotation.y = i < 2 ? -car.steer : 0; w.spin.rotation.x = car.spin; });
      return hit;
    },
  };
  return car;
}

// ---- תנועה: נוסעים בנתיב הפנימי, עוצרים ברמזור ופונים בצמתים ----
const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
const right = ([dx, dz]) => [-dz, dx];
const okNode = (i, j) => Math.abs(i) <= 3 && Math.abs(j) <= 3;

export function signalFor(t, axis) {
  const T = 13, p = t % (T * 2), mine = axis === 0 ? p : (p + T) % (T * 2);
  return mine < T - 3.2 ? 2 : mine < T - 1.2 ? 1 : 0; // 2 ירוק, 1 צהוב, 0 אדום
}

export function createTraffic(assets, scene, count, shared) {
  const palette = ['#d8dade', '#101216', '#8f1010', '#123a7a', '#7a7f86', '#e0a800', '#f2f2f2', '#2b5a3a', '#c2501a', '#4a1f6a'];
  const meshes = [];
  const lodMats = { ...carMaterials('#ffffff') };
  lodMats['Paint 1 Carmine'] = new THREE.MeshPhysicalMaterial({ color: '#fff', metalness: 0.5, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.06 });
  lodMats.Glass = new THREE.MeshStandardMaterial({ color: '#07090c', roughness: 0.05, metalness: 0.2 });
  lodMats.Headlight.emissiveIntensity = 6;
  assets.lod.updateMatrixWorld(true);
  const byMat = {};
  assets.lod.traverse((o) => { if (o.isMesh) (byMat[o.material.name] ||= []).push(flat(o)); });
  assets.wheel.updateMatrixWorld(true);
  const wheelGeo = [];
  for (const [x, y, z] of WHEELS) {
    const t = new THREE.CylinderGeometry(0.38, 0.38, 0.27, 18).rotateZ(Math.PI / 2).translate(x, y, z).toNonIndexed(); t.deleteAttribute('uv'); wheelGeo.push(t);
  }
  const rimGeo = WHEELS.map(([x, y, z]) => { const t = new THREE.CylinderGeometry(0.25, 0.25, 0.29, 10).rotateZ(Math.PI / 2).translate(x, y, z).toNonIndexed(); t.deleteAttribute('uv'); return t; });
  (byMat.Tireside ||= []).push(...wheelGeo); (byMat.Rim2 ||= []).push(...rimGeo);
  for (const [name, list] of Object.entries(byMat)) {
    const m = new THREE.InstancedMesh(THREE.mergeGeometries(list), lodMats[name] || lodMats.Black, count);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = !/light/.test(name); m.receiveShadow = true; m.frustumCulled = false;
    if (name === 'Paint 1 Carmine') for (let i = 0; i < count; i++) m.setColorAt(i, new THREE.Color(palette[i % palette.length]));
    meshes.push(m); scene.add(m);
  }

  const cars = [];
  for (let n = 0; n < count; n++) {
    let i, j, d;
    do { i = Math.floor(Math.random() * 7) - 3; j = Math.floor(Math.random() * 7) - 3; d = DIRS[Math.floor(Math.random() * 4)]; } while (!okNode(i + d[0], j + d[1]) || (i === 0 && j === 0));
    const c = { i, j, d, t: 14 + Math.random() * 50, v: 8, max: 9 + Math.random() * 4, turn: null, x: 0, z: 0, h: 0, stuck: 0, tall: n % 4 === 3 ? 1.28 : 1, wait: 0 };
    place(c);
    cars.push(c);
  }
  // מכונית שהתרחקה מאוד עוברת לרחוב קרוב יותר לשחקן (לא מול העיניים) – כך העיר תמיד מלאה
  function recycle(c, player) {
    if (c.turn || Math.hypot(c.x - player.x, c.z - player.z) < 230) return;
    const i = Math.max(-3, Math.min(3, Math.round(player.x / PITCH) + Math.floor(Math.random() * 5) - 2)), j = Math.max(-3, Math.min(3, Math.round(player.z / PITCH) + Math.floor(Math.random() * 5) - 2));
    const d = DIRS[Math.floor(Math.random() * 4)];
    if (!okNode(i + d[0], j + d[1])) return;
    const old = [c.i, c.j, c.d, c.t];
    c.i = i; c.j = j; c.d = d; c.t = 14 + Math.random() * 45; place(c);
    const dist = Math.hypot(c.x - player.x, c.z - player.z);
    if (dist < 95 || dist > 215 || cars.some((q) => q !== c && Math.hypot(q.x - c.x, q.z - c.z) < 12)) { [c.i, c.j, c.d, c.t] = old; place(c); }
  }
  const o = new THREE.Object3D();

  function place(c) {
    const [rx, rz] = right(c.d);
    c.x = c.i * PITCH + c.d[0] * c.t + rx * LANES[0];
    c.z = c.j * PITCH + c.d[1] * c.t + rz * LANES[0];
    c.h = Math.atan2(c.d[0], c.d[1]);
  }

  return {
    cars, meshes,
    update(dt, time, player, others) {
      for (const c of cars) {
        recycle(c, player);
        const fx = Math.sin(c.h), fz = Math.cos(c.h);
        let want = c.turn ? 6 : c.max;
        // רמזור
        if (!c.turn) {
          const left = PITCH - 15.5 - c.t;
          if (left > -1 && left < 16 && signalFor(time, c.d[0] === 0 ? 0 : 1) < 2) want = left < 1 ? 0 : Math.min(want, left * 0.8);
        }
        // מי שלפניי: מכוניות, השחקן והולכי רגל
        const look = 5.5 + c.v * 0.9;
        let blocked = false;
        const test = (x, z, w) => {
          const dx = x - c.x, dz = z - c.z, f = dx * fx + dz * fz;
          if (f > 0.5 && f < look && Math.abs(-dx * fz + dz * fx) < w) { want = Math.min(want, Math.max(0, (f - 5.4) * 0.9)); blocked = true; }
        };
        test(player.x, player.z, 2.1);
        for (const p of others) test(p.x, p.z, 1.6);
        if (c.stuck < 6) for (const q of cars) if (q !== c) test(q.x, q.z, 1.9);
        c.stuck = blocked && c.v < 0.4 ? c.stuck + dt : c.stuck > 6 && c.v > 3 ? 0 : c.stuck;
        if (c.wait > 0) { c.wait -= dt; want = 0; }
        c.v += Math.max(-16 * dt, Math.min(5 * dt, want - c.v));
        const ds = c.v * dt;
        if (c.turn) {
          const q = c.turn;
          q.s += ds / q.len;
          const s = Math.min(1, q.s), a = 1 - s;
          c.x = a * a * q.a[0] + 2 * a * s * q.b[0] + s * s * q.c[0];
          c.z = a * a * q.a[1] + 2 * a * s * q.b[1] + s * s * q.c[1];
          c.h = Math.atan2(2 * a * (q.b[0] - q.a[0]) + 2 * s * (q.c[0] - q.b[0]), 2 * a * (q.b[1] - q.a[1]) + 2 * s * (q.c[1] - q.b[1]));
          if (q.s >= 1) { c.d = q.d; c.i = q.i; c.j = q.j; c.t = 11; c.turn = null; place(c); }
        } else {
          c.t += ds;
          place(c);
          if (c.t >= PITCH - 11) {
            const i = c.i + c.d[0], j = c.j + c.d[1], back = [-c.d[0], -c.d[1]];
            const opts = DIRS.filter((d) => okNode(i + d[0], j + d[1]) && !(d[0] === back[0] && d[1] === back[1]));
            const d = opts.find((x) => x[0] === c.d[0] && x[1] === c.d[1] && Math.random() < 0.55) || opts[Math.floor(Math.random() * opts.length)] || back;
            const [rx, rz] = right(d), end = [i * PITCH + d[0] * 11 + rx * LANES[0], j * PITCH + d[1] * 11 + rz * LANES[0]], st = [c.x, c.z];
            const straight = d[0] === c.d[0] && d[1] === c.d[1];
            const mid = straight ? [(st[0] + end[0]) / 2, (st[1] + end[1]) / 2] : c.d[0] === 0 ? [st[0], end[1]] : [end[0], st[1]];
            c.turn = { a: st, b: mid, c: end, s: 0, d, i, j, len: straight ? 22 : Math.max(6, Math.hypot(end[0] - st[0], end[1] - st[1]) * 1.12) };
          }
        }
      }
      cars.forEach((c, n) => {
        o.position.set(c.x, 0, c.z); o.rotation.set(0, c.h, 0); o.scale.set(0.92, c.tall, c.tall > 1 ? 0.98 : 0.95); o.updateMatrix();
        for (const m of meshes) m.setMatrixAt(n, o.matrix);
      });
      for (const m of meshes) m.instanceMatrix.needsUpdate = true;
      lodMats.Headlight.emissiveIntensity = 2 + shared.uNight.value * 9;
      lodMats.Brakelight.emissiveIntensity = 1.5 + shared.uNight.value * 3;
    },
    // התנגשות עם השחקן: דוחפים את השחקן, והמכונית השנייה עוצרת רגע
    collide(car) {
      let hit = 0;
      for (const c of cars) {
        if (Math.abs(c.x - car.x) > 6 || Math.abs(c.z - car.z) > 6) continue;
        for (const a of [1.2, -1.1]) for (const b of [1.2, -1.1]) {
          const px = car.x + Math.sin(car.h) * a, pz = car.z + Math.cos(car.h) * a, qx = c.x + Math.sin(c.h) * b, qz = c.z + Math.cos(c.h) * b;
          const dx = px - qx, dz = pz - qz, d = Math.hypot(dx, dz) || 0.01;
          if (d >= 2.15) continue;
          const nx = dx / d, nz = dz / d, push = 2.15 - d;
          car.x += nx * push; car.z += nz * push;
          const vn = (car.vx - Math.sin(c.h) * c.v) * nx + (car.vz - Math.cos(c.h) * c.v) * nz;
          if (vn < 0) { hit = Math.max(hit, -vn); car.vx -= nx * vn * 1.15; car.vz -= nz * vn * 1.15; c.v = 0; c.wait = 1.2; }
        }
      }
      return hit;
    },
  };
}

function flat(o) {
  // מיקומים מכווצים ← מספרים רגילים, כדי שאפשר יהיה לאחד גאומטריות
  const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(), out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal']) {
    const a = g.attributes[k], f = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); }
    out.setAttribute(k, new THREE.BufferAttribute(f, 3));
  }
  return out.applyMatrix4(o.matrixWorld);
}

// ---- אנשים ----
const SKINS = ['#e9b48f', '#c98a5e', '#8a5434', '#f0c6a6', '#5d3721'];
const HAIRS = ['#1c120c', '#3a2314', '#8a5a26', '#0c0a0a', '#c89a4a', '#6b2c14'];
const TOPS = ['#d7263d', '#1b98e0', '#f5f5f5', '#f7b500', '#2a9d5c', '#7d3cc8', '#ff7a30', '#161a20', '#ff5fa2'];
const PANTS = ['#20304f', '#15171c', '#6b6250', '#3e5470', '#40372f'];

// צובע את הדמות לפי הבגדים, מאחד חלקים ומחליק פינות (לכל שלד נפרד – המיקומים בקובץ מכווצים אחרת)
function dressPerson(root, look) {
  const map = { Black: '#0c0c0e', Grey: look.shoes, Brown2: look.pants, Brown: look.pants, Green: look.top, LightGreen: look.top2, Skin: look.skin, Eyebrows: look.hair, Eye: '#120c08', Hair: look.hair };
  const groups = new Map();
  root.traverse((o) => { if (o.isSkinnedMesh) { if (!groups.has(o.skeleton)) groups.set(o.skeleton, []); groups.get(o.skeleton).push(o); } });
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
  for (const [skeleton, list] of groups) {
    const geos = list.map((o) => {
      const g = new THREE.BufferGeometry(), s = o.geometry, n = s.attributes.position.count;
      const P = new Float32Array(n * 3), J = new Uint16Array(n * 4), Wt = new Float32Array(n * 4), K = new Float32Array(n * 3);
      const c = new THREE.Color(map[o.material.name] || '#888');
      for (let i = 0; i < n; i++) {
        P[i * 3] = s.attributes.position.getX(i); P[i * 3 + 1] = s.attributes.position.getY(i); P[i * 3 + 2] = s.attributes.position.getZ(i);
        for (let k = 0; k < 4; k++) { J[i * 4 + k] = s.attributes.skinIndex.getComponent(i, k); Wt[i * 4 + k] = s.attributes.skinWeight.getComponent(i, k); }
        K[i * 3] = c.r; K[i * 3 + 1] = c.g; K[i * 3 + 2] = c.b;
      }
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(Wt, 4)); g.setAttribute('color', new THREE.BufferAttribute(K, 3));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(s.index.array), 1));
      g.computeVertexNormals();
      return g;
    });
    const first = list[0], mesh = new THREE.SkinnedMesh(THREE.mergeGeometries(geos), mat);
    mesh.bind(skeleton, first.bindMatrix);
    mesh.position.copy(first.position); mesh.quaternion.copy(first.quaternion); mesh.scale.copy(first.scale);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    first.parent.add(mesh);
    list.forEach((o) => o.removeFromParent());
  }
}

export function createPerson(assets, look) {
  const root = THREE.cloneSkinned(assets.person.scene);
  dressPerson(root, look);
  const mixer = new THREE.AnimationMixer(root), actions = {};
  for (const c of assets.person.animations) actions[c.name] = mixer.clipAction(c);
  let now = null;
  const p = {
    root, mixer, x: 0, z: 0, h: 0,
    play(name, speed = 1) {
      const a = actions[name];
      a.timeScale = speed;
      if (now === a) return;
      a.reset().play();
      if (now) a.crossFadeFrom(now, 0.22, false);
      now = a;
    },
    sync(dt) { root.position.set(p.x, groundHeight(p.x, p.z), p.z); root.rotation.y = p.h; mixer.update(dt); },
  };
  p.play('idle');
  return p;
}

export const HERO = { skin: '#dca27a', hair: '#2a170d', top: '#e8352a', top2: '#f4f4f4', pants: '#1f2f50', shoes: '#f2f2f2' };

export function createCrowd(assets, scene, count) {
  const any = (a) => a[Math.floor(Math.random() * a.length)];
  const people = [];
  const S = PITCH / 2 - HALF - 2.6; // מסלול על המדרכה סביב גוש בתים
  for (let n = 0; n < count; n++) {
    const p = createPerson(assets, { skin: any(SKINS), hair: any(HAIRS), top: any(TOPS), top2: any(TOPS), pants: any(PANTS), shoes: any(['#eee', '#222', '#a33']) });
    const s = 0.92 + Math.random() * 0.14;
    p.root.scale.multiplyScalar(s);
    p.bi = (n % 2) * -1 + (n % 5 === 0 ? 1 : 0); p.bj = Math.floor(n / 2) % 2 - (n % 7 === 0 ? 2 : 0);
    p.s = Math.random() * S * 8; p.dir = Math.random() < 0.5 ? 1 : -1; p.v = 1.25 + Math.random() * 0.4; p.off = Math.random() * 1.6 - 0.6; p.scare = 0; p.stop = 0; p.dodge = 0;
    scene.add(p.root);
    people.push(p);
  }
  const at = (p) => {
    const L = S * 2, q = ((p.s % (L * 4)) + L * 4) % (L * 4), k = Math.floor(q / L), t = q - k * L - S, R = S + p.off + p.dodge;
    const cx = (p.bi + 0.5) * PITCH, cz = (p.bj + 0.5) * PITCH;
    const [x, z, dx, dz] = [[t, -R, 1, 0], [R, t, 0, 1], [-t, R, -1, 0], [-R, -t, 0, -1]][k];
    return { x: cx + x, z: cz + z, h: Math.atan2(dx * p.dir, dz * p.dir) };
  };
  return {
    people,
    // אף אחד לא נפגע: מי שמכונית מתקרבת אליו קופץ הצידה, ולידו המכונית בולמת לבד (ב-main)
    update(dt, car, me) {
      for (const p of people) {
        // מי שהתרחק מאוד – עובר לגוש קרוב לשחקן
        if (Math.hypot(p.x - me.x, p.z - me.z) > 170 && p.x) { p.bi = Math.max(-3, Math.min(2, Math.floor(me.x / PITCH) + Math.floor(Math.random() * 3) - 1)); p.bj = Math.max(-3, Math.min(2, Math.floor(me.z / PITCH) + Math.floor(Math.random() * 3) - 1)); }
        const dx = p.x - car.x, dz = p.z - car.z, d = Math.hypot(dx, dz), sp = Math.hypot(car.vx, car.vz);
        const coming = sp > 3 && d < 4 + sp * 0.75 && (dx * car.vx + dz * car.vz) / (d * sp + 0.01) > 0.72;
        p.scare = coming ? 1 : Math.max(0, p.scare - dt * 0.7);
        p.dodge += ((p.scare > 0 ? -2.9 : 0) - p.dodge) * Math.min(1, dt * 5);
        const near = Math.hypot(p.x - me.x, p.z - me.z) < 3 && sp < 2;
        const wave = near || p.scare > 0.05 && !coming;
        const run = coming;
        if (!wave) p.s += p.dir * (run ? 4.6 : p.v) * dt;
        const q = at(p);
        p.x = q.x; p.z = q.z;
        const target = near ? Math.atan2(me.x - p.x, me.z - p.z) : q.h;
        let dh = target - p.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        p.h += dh * Math.min(1, dt * 7);
        p.play(run ? 'run' : wave ? 'wave' : 'walk', run ? 1.15 : wave ? 1 : p.v / 1.35);
        p.root.visible = Math.hypot(p.x - me.x, p.z - me.z) < 130;
        if (p.root.visible) p.sync(dt);
      }
    },
  };
}
export { EDGE, CURB };
