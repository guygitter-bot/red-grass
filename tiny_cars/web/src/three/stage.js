// הבמה: סצנה, תאורה, מצלמה ולולאת המשחק. הפיזיקה עצמה ב-lib/sim.js.
import * as THREE from 'three';
import { hasFx, packFx } from '../lib/items.js';
import { affect, autopilot, newRun, sizeOf, step, useGift } from '../lib/sim.js';
import { ballOffset, buildTrack, place, sample } from '../lib/track.js';
import { worldById } from '../lib/worlds.js';
import sprites from '../data/sprites.json';
import { allGood, makeWatch, mark, pixelRatio, stayLight } from '../lib/quality.js';
import { Trail } from '../lib/rivals.js';
import { loadCar, makeSkids, REST } from './car.js';
import { bubbleMesh, flameMesh, itemsLayer } from './items.js';
import { blobMesh, layout, ropeMesh, sceneryMesh } from './scenery.js';
import { ballTexture, blobTexture, dappleTexture, finishTexture, loadTex, nameTexture, shrink } from './textures.js';
import { trackGeometry, trackMaterial } from './trackMesh.js';

const DT = 1 / 120;

// צבעי השובל מאחורי המכונית (נפתחים מהמתנות במסך הבית)
export const TRAILS = {
  gold: ['#ffd43b', '#ffae00', '#fff3b0'], ice: ['#d0f4ff', '#74c0fc', '#ffffff'], lava: ['#ff3b1f', '#ff922b', '#ffe066'],
  neon: ['#39ff8b', '#00e5ff', '#b5ff3a'], candy: ['#ff8ad4', '#ffffff', '#c77dff'], rainbow: ['#ff4d4d', '#ffb03b', '#ffe94d', '#51cf66', '#4dabf7', '#b06cff'],
};

function starGeometry() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.115 : 0.24;
    const a = (i * Math.PI) / 5;
    s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 });
  g.translate(0, 0, -0.025);
  return g;
}

// מנוחה קצרה בין שלבי הטעינה, כדי שהטלפון לא ייתקע
const breath = () => new Promise((ok) => {
  setTimeout(ok, 16);
});

export async function createStage(canvas, { tier, onEvent, onState, onStep, onFail }) {
  const step1 = async (name) => {
    onStep?.(name);
    await mark(name);
    await breath();
  };
  await step1('start');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: tier.aa, powerPreference: tier.shadow ? 'high-performance' : 'default' });
  let dead = false; // הגרפיקה נעצרה – לא מציירים יותר
  const fail = (why) => {
    if (dead) return;
    dead = true;
    mark(why);
    stayLight();
    onFail?.(why);
  };
  const onLost = (e) => {
    e.preventDefault();
    fail('lost');
  };
  canvas.addEventListener('webglcontextlost', onLost);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = tier.shadow > 0;
  renderer.shadowMap.type = tier.aa ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  let scale = 1; // יורד כשהמכשיר איטי

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 220);
  const sun = new THREE.DirectionalLight('#fff', 2.6);
  sun.castShadow = tier.shadow > 0;
  sun.shadow.mapSize.set(tier.shadow || 16, tier.shadow || 16);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 9, bottom: -5, near: 1, far: 34 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  const hemi = new THREE.HemisphereLight('#fff', '#886', 1.1);
  scene.add(sun, sun.target, hemi);

  await step1('car');
  const [car, wood] = await Promise.all([loadCar(), loadTex('wood.webp', { repeat: true, aniso: tier.aniso })]);
  const dapple = dappleTexture();
  const blob = blobTexture();
  const skids = makeSkids();
  scene.add(car.root, skids.mesh);
  car.root.rotation.order = 'YXZ';
  // מה שמתלבש על מכונית: גודל, בועה, להבות וגלגול
  function dress(c, group) {
    const bubble = bubbleMesh(0.95);
    const flame = flameMesh();
    bubble.visible = false;
    flame.group.visible = false;
    group.add(bubble);
    c.root.add(flame.group);
    let size = 1;
    let roll = 0;
    return {
      get size() { return size; },
      reset() {
        size = 1;
        roll = 0;
      },
      /** bits = ההשפעות הפעילות (packFx) */
      draw(bits, dt) {
        const want = sizeOf(hasFx(bits, 'giant'), hasFx(bits, 'tiny'));
        size += (want - size) * Math.min(1, dt * 9);
        c.root.scale.setScalar(size);
        // הקליפה הופכת את המכונית: סיבוב שלם באוויר
        roll = hasFx(bits, 'flip') ? Math.min(1, roll + dt / 1.05) : 0;
        if (roll > 0 && roll < 1) {
          c.root.position.y += Math.sin(Math.PI * roll) * 0.95 + (1 - Math.cos(roll * 6.283)) * 0.16 * size;
          c.root.rotation.z += roll * 6.283;
          c.root.rotation.y += roll * 6.283;
        }
        bubble.visible = c.root.visible && hasFx(bits, 'bubble');
        if (bubble.visible) {
          bubble.position.copy(c.root.position);
          bubble.position.y += 0.34 * size;
          bubble.scale.setScalar(0.95 * size * (1 + Math.sin(clock * 5) * 0.02));
        }
        flame.group.visible = hasFx(bits, 'turbo');
        if (flame.group.visible) flame.flicker(clock);
      },
      dispose: () => flame.dispose(),
    };
  }
  const outfit = dress(car, scene);
  let trail = 'none';
  // צל מגע צמוד מתחת למכונית
  const under = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 1.75).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: blob, color: 0, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  );
  under.renderOrder = 3;
  scene.add(under);

  // רקע עגול סביב המצלמה: אותה תמונה שלוש פעמים, במראה, כדי שלא יראו תפר
  const sky = new THREE.Mesh(
    new THREE.CylinderGeometry(150, 150, ((2 * Math.PI * 150) / 3) * (878 / 2048), 64, 1, true),
    new THREE.MeshBasicMaterial({ side: THREE.BackSide, toneMapped: false, depthWrite: false }),
  );
  sky.scale.y = 1.2; // שלא ייראה קצה התמונה כשהשדה נפתח במהירות
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  const pmrem = tier.env ? new THREE.PMREMGenerator(renderer) : null;
  const worldTex = new Map();
  async function texturesFor(w) {
    if (!worldTex.has(w.id)) {
      const job = Promise.all([loadTex(`bg_${w.id}.webp`), loadTex(`g_${w.id}.webp`, { repeat: true, aniso: tier.aniso }), loadTex(`sp_${w.id}.webp`)])
        .then(async ([bg, ground, sp]) => {
          let env = null;
          if (pmrem) {
            await step1('light');
            const eq = shrink(bg, tier.env);
            eq.mapping = THREE.EquirectangularReflectionMapping;
            env = pmrem.fromEquirectangular(eq);
            eq.dispose();
          }
          bg.wrapS = THREE.MirroredRepeatWrapping;
          bg.repeat.set(-3, 1);
          bg.offset.set(1, 0);
          for (const t of [bg, ground, sp]) {
            renderer.initTexture(t);
            await breath();
          }
          return { bg, ground, sp, env };
        });
      job.catch(() => worldTex.delete(w.id));
      worldTex.set(w.id, job);
    }
    return worldTex.get(w.id);
  }

  let world = null;
  let track = null;
  let st = null;
  let mode = 'demo';
  let running = false;
  let level = null; // כל מה ששייך לשלב הנוכחי
  let ticket = 0;
  const input = { move: 0, dir: 0, gas: 0, brake: 0 };
  const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), ready: false, shake: 0 };

  function clearLevel() {
    if (!level) return;
    scene.remove(level.group);
    level.group.traverse((o) => {
      o.geometry?.dispose();
      if (o.isInstancedMesh) o.dispose();
      o.material?.dispose?.();
    });
    level.own.forEach((t) => t.dispose());
    level = null;
  }

  function buildLevel(w, t, tex) {
    const group = new THREE.Group();
    const own = [];
    // קרקע – נמוגה אל הרקע לפני האופק
    const gm = new THREE.MeshLambertMaterial({ map: tex.ground, color: w.ground, transparent: true });
    gm.onBeforeCompile = (sh) => {
      sh.uniforms.dapple = { value: dapple };
      sh.uniforms.amt = { value: w.dapple };
      sh.uniforms.gain = { value: w.gain ?? 1 };
      sh.uniforms.sc = { value: 1 / w.groundScale };
      sh.uniforms.fogCol = { value: new THREE.Color(w.fog) };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D dapple; uniform float amt, sc, gain; uniform vec3 fogCol; varying vec3 vW;')
        .replace('#include <map_fragment>', `
          vec3 g1 = texture2D(map, vW.xz * sc).rgb;
          diffuseColor.rgb *= g1 * gain;`)
        .replace('#include <opaque_fragment>', `
          float dp = texture2D(dapple, vW.xz * .1).r;
          outgoingLight *= mix(vec3(1.), mix(vec3(.55,.6,.72), vec3(1.05), dp), amt * 1.4);
          float far = distance(cameraPosition, vW);
          outgoingLight = mix(outgoingLight, fogCol, smoothstep(14., 60., far) * .5);
          diffuseColor.a = 1. - smoothstep(34., 66., far);
          #include <opaque_fragment>`);
    };
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(170, 170).rotateX(-Math.PI / 2), gm);
    ground.receiveShadow = true;
    ground.renderOrder = 0;
    group.add(ground);

    const board = new THREE.Mesh(trackGeometry(t), trackMaterial(w, wood, dapple));
    board.receiveShadow = true;
    board.castShadow = true;
    board.frustumCulled = false;
    group.add(board);

    // רגליים מתחת לקרש
    const legs = [];
    for (let s = 3; s < t.length; s += 3.5) {
      const p = sample(t, s);
      if (p.solid && p.y > 0.35) for (const k of [-1, 1]) legs.push([place(p, k * (p.w / 2 - 0.25)), p]);
    }
    const legMat = new THREE.MeshLambertMaterial({ map: wood, color: new THREE.Color(w.planks[0]).multiplyScalar(0.72) });
    const legMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 1, 0.2), legMat, legs.length);
    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    legs.forEach(([q, p], i) => {
      const h = p.y - 0.12;
      M.compose(new THREE.Vector3(q.x, h / 2, q.z), Q.setFromAxisAngle(Y, -p.h), new THREE.Vector3(1, h, 1));
      legMesh.setMatrixAt(i, M);
    });
    legMesh.frustumCulled = false;
    group.add(legMesh);

    // צדדים
    const list = layout(w, t, tier);
    // מכשולים עומדים: חפץ אחד מתוך אותה תמונה
    const blocks = t.obstacles.filter((o) => o.type === 'block');
    const bl = blocks.map((o) => {
      const p = sample(t, o.s);
      const q = place(p, o.d);
      const ar = sprites[w.id][w.block].ar;
      const width = ar > 1.15 ? 1.25 : 1.05;
      return { x: q.x, y: p.y, z: q.z, w: width, h: width / ar, kind: w.block, flip: false, tone: 1.06 };
    });
    const blobs = blobMesh([...list], blob);
    group.add(blobs);
    const side = sceneryMesh(w, [...list, ...bl], tex.sp, { aa: tier.aa, fixed: bl.length });
    group.add(side);
    const sizes = side.geometry.attributes.iSize;
    const props = blocks.map((o, i) => ({ o, i: sizes.count - bl.length + i, w: bl[i].w, h: bl[i].h, off: false }));
    const rope = ropeMesh(list);
    if (rope) group.add(rope);
    bl.forEach((o, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blob, color: 0, transparent: true, opacity: 0.6, depthWrite: false }));
      m.position.set(o.x + 0.1, o.y + 0.012, o.z + 0.05);
      m.renderOrder = 2;
      group.add(m);
      props[i].shade = m;
    });
    /** מכשול שהועף נעלם (ובמסך הבית חוזר בסיבוב הבא) */
    const sweep = (smashed) => {
      for (const b of props) {
        const off = smashed.has(b.o);
        if (off === b.off) continue;
        b.off = off;
        b.shade.visible = !off;
        sizes.setXY(b.i, off ? 0 : b.w, off ? 0 : b.h);
        sizes.needsUpdate = true;
      }
    };
    const items = itemsLayer(t);
    group.add(items.group);

    // כדורים מתגלגלים
    const ballTex = ballTexture(w.ball.kind, w.ball.color);
    own.push(ballTex);
    const balls = t.obstacles.filter((o) => o.type === 'ball').map((o) => {
      const p = sample(t, o.s);
      const g = new THREE.Group();
      const sg = new THREE.SphereGeometry(o.r, 40, 28);
      if (w.ball.kind === 'tomato') {
        // עגבנייה: פחוסה, עם צלעות ועלים
        const P = sg.attributes.position;
        for (let i = 0; i < P.count; i++) {
          const x = P.getX(i);
          const y = P.getY(i);
          const z = P.getZ(i);
          const a = Math.atan2(z, x);
          const pole = Math.abs(y) / o.r;
          const k = 1 + 0.035 * Math.cos(a * 5) * pole;
          const dip = y > 0 ? 1 - 0.22 * Math.exp(-((x * x + z * z) / (0.05 * o.r))) : 1;
          P.setXYZ(i, x * k * 1.04, y * 0.95 * dip, z * k * 1.04);
        }
        sg.computeVertexNormals();
      }
      const ball = new THREE.Mesh(sg, new (tier.aa ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({
        map: ballTex, roughness: ['snowball', 'boulder', 'planet'].includes(w.ball.kind) ? 0.92 : w.ball.kind === 'orange' ? 0.5 : 0.26,
        envMapIntensity: 0.8, ...(tier.aa && w.ball.kind === 'tomato' ? { clearcoat: 0.7, clearcoatRoughness: 0.15 } : {}),
      }));
      ball.castShadow = true;
      if (w.ball.kind === 'tomato') {
        const leaf = new THREE.Shape();
        leaf.moveTo(0, 0);
        leaf.quadraticCurveTo(0.07, 0.12, 0, 0.36);
        leaf.quadraticCurveTo(-0.07, 0.12, 0, 0);
        const lm = new THREE.MeshStandardMaterial({ color: '#3c8a2a', roughness: 0.7, side: THREE.DoubleSide });
        for (let i = 0; i < 6; i++) {
          const l = new THREE.Mesh(new THREE.ShapeGeometry(leaf, 6), lm);
          l.rotation.set(1.25, 0, 0);
          const h = new THREE.Group();
          h.add(l);
          h.rotation.y = (i * Math.PI) / 3;
          h.position.y = o.r * 0.74;
          ball.add(h);
        }
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.2, 8), lm);
        stem.position.y = o.r * 0.86;
        ball.add(stem);
      }
      g.add(ball);
      group.add(g);
      return { o, p, g, ball };
    });

    // כוכבי זהב
    const gold = new THREE.MeshStandardMaterial({ color: '#ffbf1f', metalness: 0.75, roughness: 0.24, emissive: '#c96a00', emissiveIntensity: 0.38, envMapIntensity: 1.5 });
    const coins = new THREE.InstancedMesh(starGeometry(), gold, Math.max(1, t.coins.length));
    coins.castShadow = true;
    coins.frustumCulled = false;
    coins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const coinAt = t.coins.map((c) => {
      const p = sample(t, c.s);
      return { ...place(p, c.d), y: p.y + c.up + 0.42, h: p.h, s: c.s };
    });
    group.add(coins);

    // שער סיום
    const f = sample(t, t.finish);
    const gate = new THREE.Group();
    const ft = finishTexture(w.accent);
    own.push(ft);
    const banner = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.8, 0.12), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.55 }));
    banner.position.y = 2.75;
    gate.add(banner);
    for (const k of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.2 + f.y, 16), new THREE.MeshStandardMaterial({ color: '#f5f1e8', roughness: 0.4 }));
      post.position.set(k * 2.05, (3.2 - f.y) / 2, 0);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), new THREE.MeshStandardMaterial({ color: w.paint, roughness: 0.25 }));
      knob.position.set(k * 2.05, 3.28, 0);
      gate.add(post, knob);
    }
    gate.traverse((o) => {
      o.castShadow = true;
    });
    gate.position.set(f.x, f.y, f.z);
    gate.rotation.y = -f.h;
    group.add(gate);

    // חלקיקים באוויר: אבק שמש / שלג
    const snow = w.id === 'snow';
    const n = Math.round((snow ? 700 : 130) * tier.motes);
    const mp = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) mp[i] = Math.random() * 24;
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    const motes = new THREE.Points(mg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { t: { value: 0 }, c: { value: new THREE.Vector3() }, col: { value: new THREE.Color(w.motes.color) }, size: { value: w.motes.size }, fall: { value: w.motes.fall }, ph: { value: 800 }, op: { value: snow ? 0.9 : 0.5 } },
      vertexShader: `uniform float t, size, fall, ph; uniform vec3 c; varying float a;
        void main(){ vec3 p = position + vec3(sin(t * .5 + position.z) * .6, fall * t, cos(t * .4 + position.x) * .6);
          p = mod(p - c + 12., 24.) + c - 12.;
          vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v;
          a = (1. - smoothstep(7., 12., length(v.xyz))) * smoothstep(.6, 1.6, -v.z);
          gl_PointSize = min(48., size * ph / max(.5, -v.z)); }`,
      fragmentShader: 'uniform vec3 col; uniform float op; varying float a; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(col, a * op * (1. - smoothstep(.15, 1., d))); }',
    }));
    motes.frustumCulled = false;
    motes.renderOrder = 5;
    group.add(motes);
    scene.add(group);
    return { group, own, board, ground, side, blobs, balls, coins, coinAt, motes, items, sweep, popped: new Map() };
  }

  // קונפטי / רסיסים
  const PN = 230;
  const bits = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.09), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), PN);
  bits.frustumCulled = false;
  const bit = Array.from({ length: PN }, () => ({ life: 0 }));
  const colors = ['#ff4d4d', '#ffd43b', '#4dabf7', '#51cf66', '#ff8ad4', '#ffffff'].map((c) => new THREE.Color(c));
  for (let i = 0; i < PN; i++) bits.setColorAt(i, colors[i % colors.length]);
  scene.add(bits);
  const tone = {};
  /** רסיס אחד של השובל */
  function puff(name, x, y, z) {
    const i = bit.findIndex((b) => b.life <= 0);
    if (i < 0) return;
    tone[name] ||= TRAILS[name].map((c) => new THREE.Color(c));
    bits.setColorAt(i, tone[name][Math.floor(Math.random() * tone[name].length)]);
    bits.instanceColor.needsUpdate = true;
    Object.assign(bit[i], { life: 0.55 + Math.random() * 0.4, x: x + (Math.random() - 0.5) * 0.36, y, z, vx: (Math.random() - 0.5) * 0.7, vy: 1 + Math.random() * 1.3, vz: (Math.random() - 0.5) * 0.7, r: Math.random() * 6 });
  }
  let puffAt = 0;
  function burst(x, y, z, n, power) {
    let k = 0;
    for (const b of bit) {
      if (k >= n) break;
      if (b.life > 0) continue;
      k += 1;
      const a = Math.random() * 6.28;
      const r = Math.random() * power;
      Object.assign(b, { life: 1 + Math.random() * 1.6, x, y, z, vx: Math.cos(a) * r, vy: power * (0.8 + Math.random()), vz: Math.sin(a) * r, r: Math.random() * 6 });
    }
  }

  // טעינה אחת בכל רגע: בקשה חדשה מחכה לקודמת, ובקשה שהתיישנה מדלגת
  let queue = Promise.resolve();
  function load(...args) {
    const mine = ++ticket;
    const job = queue.then(() => (mine === ticket && !dead ? loadNow(mine, ...args) : false));
    queue = job.catch(() => {});
    return job;
  }
  // המכוניות של האחרים במרוץ: { id, car, tag, under, trail, slot }
  let rivals = [];
  function clearRivals() {
    for (const r of rivals) {
      scene.remove(r.group);
      r.outfit.dispose();
      r.car.dispose();
      r.tag.material.map.dispose();
      r.tag.material.dispose();
      r.under.geometry.dispose();
      r.under.material.dispose();
    }
    rivals = [];
  }
  /** מקום הזינוק: שתי שורות של שתיים */
  const grid = (slot) => ({ s: slot < 2 ? 4 : 2.2, d: slot % 2 ? 0.62 : -0.62 });
  async function addRivals(list) {
    for (const { id, name, hex, slot, trail: tail } of list) {
      const c = await loadCar({ rival: true });
      c.root.rotation.order = 'YXZ';
      c.setColor(hex);
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: nameTexture(name, hex || '#1b93b4'), transparent: true, depthWrite: false, toneMapped: false }));
      tag.scale.set(1.25, 0.35, 1);
      const shade = new THREE.Mesh(under.geometry.clone(), under.material.clone());
      shade.renderOrder = 3;
      const group = new THREE.Group();
      group.add(c.root, tag, shade);
      scene.add(group);
      const at = grid(slot);
      rivals.push({ id, car: c, tag, under: shade, group, trail: new Trail([at.s, at.d, sample(track, at.s).y, 0, 0, 0, 0]), outfit: dress(c, group), tail });
      await breath();
    }
  }
  let push = 0;
  let puffNow = false;
  function drawRivals(dt) {
    push = 0;
    let ahead = 0;
    for (const r of rivals) {
      const [s, d, y, v, side, crash, bits = 0] = r.trail.at(performance.now());
      const away = s - st.s;
      r.now = s + (crash ? 0 : v * 0.18); // הציור מאחר קצת, אז הדירוג מסתכל קדימה
      if (r.now > st.s) ahead += 1;
      // מי שממש מאחור עומד בין המצלמה לבינינו – לא מציירים אותו
      r.group.visible = away > -1.7 && away < 62;
      r.tag.visible = away > -0.7;
      if (!r.group.visible) continue;
      const p = sample(track, s);
      const at = place(p, d);
      r.car.root.position.set(at.x, Math.max(y, 0.25), at.z);
      r.car.root.rotation.set(Math.atan(p.slope), -p.h - Math.atan2(side, Math.max(5, v)) * 0.85, crash ? 1.6 : 0);
      r.car.turn(crash ? 0 : v * dt, 0);
      r.outfit.draw(bits, dt);
      const { size } = r.outfit;
      if (r.tail && r.tail !== 'none' && puffNow && v > 3 && !crash) puff(r.tail, at.x - Math.sin(p.h) * 0.7, y + 0.15, at.z + Math.cos(p.h) * 0.7);
      r.under.scale.setScalar(size);
      r.tag.position.set(at.x, y + 0.2 + 0.82 * size, at.z);
      r.under.visible = p.solid && !crash;
      r.under.position.set(at.x, p.y + 0.01, at.z);
      r.under.rotation.set(Math.atan(p.slope), -p.h, 0, 'YXZ');
      if (!crash && st.phase === 'drive' && Math.abs(away) < 1.05 * Math.max(1, size) && Math.abs(d - st.d) < 0.3 * (size + outfit.size) && Math.abs(y - st.y) < 0.5) {
        push += (st.d >= d ? 1 : -1) * 2.6 * (size / outfit.size); // גדול הודף קטן
      }
    }
    input.rank = rivals.length ? ahead / rivals.length : 0;
  }

  async function loadNow(mine, worldId, levelIndex, nextMode, race = null) {
    const w = worldById(worldId);
    drawing = false;
    await step1('images');
    const tex = await texturesFor(w);
    if (mine !== ticket) return false;
    await step1('build');
    clearRivals();
    clearLevel();
    world = w;
    mode = nextMode;
    track = buildTrack(w, levelIndex, race?.seed);
    st = newRun(track, race ? { race: true, ...grid(race.slot) } : {});
    sky.material.map = tex.bg;
    sky.material.needsUpdate = true;
    scene.environment = tex.env?.texture ?? null;
    scene.environmentIntensity = 1;
    renderer.setClearColor(w.fog);
    sun.color.set(w.sun);
    sun.intensity = w.sunPower;
    hemi.color.set(w.sky);
    hemi.groundColor.set(w.bounce);
    hemi.intensity = tex.env ? 1.1 : 2.6; // בלי השתקפויות צריך יותר אור כללי
    level = buildLevel(w, track, tex);
    if (race) await addRivals(race.rivals);
    // טלפון לא מחזיק עשרה עולמות בזיכרון הגרפי: משחררים את כל מה שלא על המסך
    for (const [id, job] of worldTex) {
      if (id === w.id) continue;
      worldTex.delete(id);
      job.then((x) => Object.values(x).forEach((one) => one?.dispose())).catch(() => {});
    }
    outfit.reset();
    skids.clear();
    skids.add(0, -5, 0, 0, false);
    cam.ready = false;
    Object.assign(input, { move: 0, dir: 0, gas: 0, brake: 0 });
    running = mode === 'demo';
    resize();
    lighten();
    // מכינים את כל הצבעים ברקע, ורק אחר כך מציירים
    await step1('paint');
    draw(0, true);
    if (dead) return false;
    await renderer.compileAsync(scene, camera);
    if (mine !== ticket) return false;
    await step1('first');
    good = 0;
    prev = performance.now();
    meter.reset();
    drawing = true;
    return true;
  }

  const tmp = new THREE.Vector3();
  const look = new THREE.Vector3();
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const e4 = new THREE.Euler();
  let clock = 0;
  let acc = 0;
  let lean = 0;
  let pitch = 0;

  function events() {
    for (const e of st.events) {
      const p = place(sample(track, st.s), st.d);
      if (e === 'coin' && mode !== 'demo') burst(p.x, st.y + 0.6, p.z, 4, 1.4);
      if (e === 'hit') {
        cam.shake = 0.5;
        burst(p.x, st.y + 0.5, p.z, 22, 3);
      }
      if (e === 'smash') {
        cam.shake = 0.3;
        burst(p.x, st.y + 0.5, p.z, 30, 4);
      }
      if (['chili', 'donut', 'bubble', 'magnet', 'gift', 'heart'].includes(e) && mode !== 'demo') burst(p.x, st.y + 0.6, p.z, 14, 2.2);
      if (['lemon', 'zap', 'peel'].includes(e)) cam.shake = 0.35;
      if (e === 'land') cam.shake = Math.max(cam.shake, 0.16);
      if (e === 'finish') {
        for (const k of [-1.6, 1.6]) {
          const f = place(sample(track, track.finish + 7), k);
          burst(f.x, st.y + 1, f.z, 70, 4);
        }
      }
      if (e === 'respawn') {
        cam.ready = false;
        skids.clear();
      }
      if (mode !== 'demo') onEvent(e, st, track);
    }
    st.events.length = 0;
  }

  function draw(dt, blind = false) {
    clock += dt;
    if (running) {
      acc = Math.min(acc + dt, 0.1);
      const n = Math.floor(acc / DT);
      for (let i = 0; i < n; i++) {
        step(st, track, mode === 'demo' ? autopilot(st, track, DT, 1.1) : { ...input, push }, DT);
      }
      acc -= n * DT;
      events();
      if (mode === 'demo' && (st.phase === 'done' || st.phase === 'over')) {
        st = newRun(track);
        cam.ready = false;
        skids.clear();
      }
    }
    const p = sample(track, st.s);
    const at = place(p, st.d);
    // המכונית
    const crash = st.phase === 'crash' || st.phase === 'over';
    car.root.position.set(at.x, Math.max(st.y, 0.25), at.z);
    const yaw = -p.h - Math.atan2(st.side, Math.max(5, st.v)) * 0.85;
    const slope = st.air ? Math.atan2(st.vy, Math.max(4, st.v)) * 0.7 : Math.atan(p.slope);
    pitch += (slope - pitch) * Math.min(1, dt * 14);
    lean += (st.side * 0.022 + p.k * st.v * 0.03 - lean) * Math.min(1, dt * 10);
    car.root.rotation.set(pitch, yaw, 0);
    car.shell.rotation.z = lean;
    if (crash) {
      car.root.rotation.x = pitch - (st.how === 'fall' ? 1.4 : 2.5) * Math.min(1, 1 - st.wait);
      car.root.rotation.z = Math.sign(st.d || 1) * -2.2 * Math.min(1, 1.05 - st.wait);
    } else if (running && !st.air) car.shell.position.y = REST + Math.sin(clock * 38) * 0.0022;
    car.turn(running && !crash ? st.v * dt : 0, -Math.max(-0.45, Math.min(0.45, st.side * 0.13)));
    car.root.visible = !(st.shield > 0 && Math.floor(st.shield * 9) % 2 && !crash);
    outfit.draw(packFx(st.fx), dt);
    const { size } = outfit;
    puffAt -= dt;
    puffNow = running && puffAt <= 0;
    if (puffNow) puffAt = tier.motes < 0.5 ? 0.07 : 0.035;
    if (puffNow && trail !== 'none' && mode !== 'demo' && !crash && st.v > 3) puff(trail, at.x - Math.sin(p.h) * 0.7, st.y + 0.15, at.z + Math.cos(p.h) * 0.7);
    if (running && !crash) skids.add(at.x - Math.sin(p.h) * 0.22, st.y, at.z + Math.cos(p.h) * 0.22, p.h - Math.atan2(-st.side, 9) * 0.6, !st.air && p.solid);

    under.visible = car.root.visible && p.solid && !crash;
    under.position.set(at.x, p.y + 0.01, at.z);
    under.rotation.set(Math.atan(p.slope), yaw, 0, 'YXZ');
    under.scale.setScalar(size);
    under.material.opacity = 0.62 * Math.max(0, 1 - (st.y - p.y) * 0.9);

    // מצלמה: מאחור ומעט מלמעלה, זזה בעדינות אחרי המכונית
    const wide = camera.aspect > 1;
    const dist = (wide ? 3.5 : 3.75) + Math.max(0, size - 1) * 1.3;
    const back = sample(track, st.s - dist);
    const ahead = sample(track, st.s + 4);
    const cp = place(back, st.d * 0.72);
    const lp = place(ahead, st.d * 0.55);
    const backOff = Math.max(0, dist - st.s);
    const baseY = crash && st.how === 'fall' ? p.y : st.y * 0.6 + p.y * 0.4;
    tmp.set(cp.x - Math.sin(back.h) * backOff, baseY + (wide ? 1.55 : 1.72) + Math.max(0, size - 1) * 0.7, cp.z + Math.cos(back.h) * backOff);
    look.set(lp.x, baseY * 0.7 + ahead.y * 0.3 + 0.38, lp.z);
    if (!cam.ready) {
      cam.pos.copy(tmp);
      cam.look.copy(look);
      cam.ready = true;
    } else {
      cam.pos.x += (tmp.x - cam.pos.x) * Math.min(1, dt * 14);
      cam.pos.z += (tmp.z - cam.pos.z) * Math.min(1, dt * 26);
      cam.pos.y += (tmp.y - cam.pos.y) * Math.min(1, dt * 7);
      cam.look.x += (look.x - cam.look.x) * Math.min(1, dt * 14);
      cam.look.z += (look.z - cam.look.z) * Math.min(1, dt * 26);
      cam.look.y += (look.y - cam.look.y) * Math.min(1, dt * 7);
    }
    cam.shake = Math.max(0, cam.shake - dt * 1.4);
    camera.position.copy(cam.pos);
    camera.position.x += Math.sin(clock * 47) * cam.shake * 0.14;
    camera.position.y += Math.cos(clock * 53) * cam.shake * 0.14;
    camera.lookAt(cam.look);
    camera.rotateZ(-lean * 0.25);
    // תחושת מהירות: השדה נפתח מעט ככל שנוסעים מהר
    const open = (camera.aspect > 1 ? 50 : 60) + 11 * THREE.MathUtils.smoothstep(st.v / track.spec.speed, 0.95, 1.5);
    if (Math.abs(open - camera.fov) > 0.05) {
      camera.fov += (open - camera.fov) * Math.min(1, dt * 3);
      camera.updateProjectionMatrix();
    }
    sky.position.set(camera.position.x, camera.position.y + 9, camera.position.z);

    sun.target.position.set(at.x, st.y, at.z - 2);
    sun.position.set(at.x + 6.5, st.y + 13, at.z + 3.5);
    level.ground.position.set(Math.round(at.x), 0, Math.round(at.z));
    level.board.geometry.userData.window(st.s - 9, st.s + 74); // רק הקטע הקרוב, גם במסלול ארוך
    level.side.material.uniforms.time.value = clock;
    level.motes.material.uniforms.t.value = clock;
    level.motes.material.uniforms.c.value.copy(camera.position);
    level.motes.material.uniforms.ph.value = renderer.domElement.height;

    drawRivals(dt);
    level.items.draw(st, clock, dt);
    level.sweep(st.smashed);
    for (const b of level.balls) {
      b.g.visible = !st.smashed.has(b.o);
      const d = ballOffset(b.o, st.time);
      const q = place(b.p, d);
      b.g.position.set(q.x, b.p.y + b.o.r * (world.ball.kind === 'tomato' ? 0.96 : 1), q.z);
      b.g.rotation.y = -b.p.h;
      b.ball.rotation.z = -d / b.o.r;
    }
    let shown = 0;
    level.coinAt.forEach((c, i) => {
      if (c.s < st.s - 5 || c.s > st.s + 60) return;
      let k = 1;
      let up = 0;
      if (st.coins.has(i)) {
        const t0 = level.popped.get(i) ?? clock;
        level.popped.set(i, t0);
        const t = (clock - t0) / 0.28;
        k = Math.max(0, 1 - t);
        up = t * 0.9;
      } else {
        if (level.popped.size) level.popped.delete(i);
        // כוכב שנשאר מאחור לא מסתיר את המצלמה
        k = THREE.MathUtils.smoothstep(Math.hypot(c.x - camera.position.x, c.z - camera.position.z), 1.6, 2.6);
      }
      m4.compose(tmp.set(c.x, c.y + up + Math.sin(clock * 3 + i) * 0.05, c.z), q4.setFromEuler(e4.set(0, clock * 2.6 + i * 0.35, 0)), look.setScalar(k));
      level.coins.setMatrixAt(shown, m4);
      shown += 1;
    });
    level.coins.count = shown;
    level.coins.instanceMatrix.needsUpdate = true;
    bit.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt;
        b.vy -= 7 * dt;
        b.vx *= 0.985;
        b.vz *= 0.985;
        b.vy = Math.max(b.vy, -2.4);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.r += dt * 9;
      }
      const s = b.life > 0 ? Math.min(1, b.life * 2) : 0;
      m4.compose(tmp.set(b.x || 0, b.y || 0, b.z || 0), q4.setFromEuler(e4.set(b.r || 0, (b.r || 0) * 0.7, 0)), look.setScalar(s));
      bits.setMatrixAt(i, m4);
    });
    bits.instanceMatrix.needsUpdate = true;
    if (!blind) renderer.render(scene, camera);
    if (mode !== 'demo') onState(st, track, rivals);
  }

  // שומר על חלקות: כשהתמונות איטיות מורידים בקפיצות – רזולוציה, צללים וחפצים בצדדים
  let drawing = false;
  let good = 0;
  let down = 0;
  const meter = makeWatch(3);
  function lighten() {
    if (!down) return;
    scale = [1, 0.72, 0.56, 0.45][down];
    if (down >= 2) sun.castShadow = false;
    if (level) {
      level.side.material.uniforms.keep.value = [1, 0.8, 0.5, 0.3][down];
      level.blobs.visible = down < 2;
    }
  }
  function watch(dt) {
    // אחרי 60 תמונות סבירות הטעינה הצליחה, ומוחקים את הפירור
    if (good >= 0 && dt < 0.12) good += 1;
    if (good > 60) {
      good = -1;
      allGood();
    }
    if (window.__TC_FIXED) return;
    const say = meter.add(dt);
    if (say === 'down') {
      down += 1;
      lighten();
      resize();
      meter.reset();
    } else if (say === 'stop') fail('heavy');
  }
  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setPixelRatio(pixelRatio(tier, w, h, window.devicePixelRatio, scale));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (!cam.ready) camera.fov = w > h ? 50 : 60;
    // במסך הבית החלק התחתון מכוסה בבחירת העולם – מרימים את התמונה כדי שהמכונית תיראה
    if (mode === 'demo') camera.setViewOffset(w, h, 0, h * (w > h ? 0.2 : 0.25), w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  let raf = 0;
  let prev = performance.now();
  let skip = false; // התמונה הראשונה אחרי חזרה למסך לא נמדדת
  const onShow = () => {
    skip = true;
    meter.reset();
  };
  document.addEventListener('visibilitychange', onShow);
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.max(0, (now - prev) / 1000);
    prev = now;
    if (!level || !drawing || dead || document.hidden || window.__TC_MANUAL) return;
    if (skip) {
      skip = false;
      return;
    }
    watch(dt);
    if (dead) return;
    draw(Math.min(dt, 0.1));
  };
  raf = requestAnimationFrame(loop);

  return {
    load,
    /** מסך הבית בטלפון: מפסיקים לצייר לגמרי */
    rest() {
      ticket += 1;
      drawing = false;
      running = false;
      if (!dead) allGood();
    },
    /** late = כמה שניות עברו מהזינוק (למי שנכנס למרוץ באיחור; הכדורים המתגלגלים זהים אצל כולם) */
    start(late = 0) {
      st.time = Math.max(0, late);
      running = true;
    },
    rival(id, p) {
      rivals.find((r) => r.id === id)?.trail.add(p, performance.now());
    },
    rivalLeft(id) {
      const r = rivals.find((x) => x.id === id);
      if (r) r.group.position.y = -50;
    },
    pause(on) {
      running = !on;
    },
    /** הגה (-1..1), גז ובלם (0..1) */
    drive(d) {
      Object.assign(input, d);
    },
    /** כפתור המתנה: מה שפועל עליי קורה מיד; מה שמכוון ליריבים מוחזר כדי לשלוח לשרת */
    use() {
      if (!running) return null;
      const k = useGift(st);
      if (!k) return null;
      let s = Math.max(1, st.s - 1.7);
      while (s > 1 && !sample(track, s).solid) s -= 0.5;
      const { d } = st;
      if (k === 'peel') st.traps.push({ s, d, from: Infinity }); // רואים את הקליפה שלנו, אבל לא מחליקים עליה
      return { k, s, d };
    },
    /** יריב השתמש עלינו במשהו */
    suffer(k, s, d) {
      if (!st || st.crossed || mode !== 'race') return;
      if (k === 'peel') st.traps.push({ s, d });
      else if (st.phase === 'drive') affect(st, k);
    },
    setTrail(name) {
      trail = TRAILS[name] ? name : 'none';
    },
    setColor: (hex) => car.setColor(hex),
    speed: () => (running && st ? st.v : 0),
    // לבדיקות בלבד
    _debug: { draw, affect: (k) => affect(st, k), get st() { return st; }, get track() { return track; }, auto: (dt, pace) => { const a = autopilot(st, track, dt, pace); Object.assign(input, a, { move: a.move / Math.max(1, Math.round(dt / DT)) }); }, info: () => ({ ...renderer.info.render, ...renderer.info.memory, down, px: [canvas.width, canvas.height] }), lose: () => renderer.forceContextLoss() },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      dead = true;
      canvas.removeEventListener('webglcontextlost', onLost);
      document.removeEventListener('visibilitychange', onShow);
      clearRivals();
      outfit.dispose();
      clearLevel();
      worldTex.forEach((j) => j.then((t) => Object.values(t).forEach((x) => x?.dispose())).catch(() => {}));
      car.dispose();
      [wood, dapple, blob].forEach((t) => t.dispose());
      pmrem?.dispose();
      renderer.dispose();
    },
  };
}
