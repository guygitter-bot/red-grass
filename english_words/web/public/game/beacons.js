// נקודות התשובה בעיר: עמוד אור צבעוני, עיגול על הכביש ושלט עם התשובה. וגם ניצוצות כשצודקים
import * as THREE from './lib/three.js';
export const COLORS = ['#ffc21f', '#2fb4ff', '#ff4fa0', '#4be070', '#b07bff'];
export const LETTERS = ['A', 'B', 'C', 'D', 'E'];

const beamV = 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const beamF = 'varying vec2 vU; uniform vec3 uC; uniform float uTime, uFill; void main(){ float a = pow(1. - vU.y, 2.4) * (.5 + .16 * sin(vU.y * 26. - uTime * 5.)); gl_FragColor = vec4(uC * (1.1 + uFill * 2.), a * .62); }';
const ringF = 'varying vec2 vU; uniform vec3 uC; uniform float uTime, uFill; void main(){ vec2 p = vU * 2. - 1.; float r = length(p); if (r > 1.) discard; float an = atan(p.x, p.y) / 6.2832 + .5; float edge = smoothstep(.8, .86, r) * smoothstep(1., .96, r); float pulse = smoothstep(.09, .0, abs(r - fract(uTime * .55))) * .6; float fill = step(an, uFill) * smoothstep(.8, .7, r) * .75; float a = edge + pulse * (1. - r * .4) + .14 + fill; gl_FragColor = vec4(uC * (1.3 + edge), clamp(a, 0., 1.)); }';

// ציור התשובה על השלט. style קובע גופן וכיוון; סימן יכול להיות גם ציור (SVG)
async function label(text, style, letter, color) {
  const W = 1024, H = 420, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.fillStyle = 'rgba(9,12,20,.93)'; c.strokeStyle = color; c.lineWidth = 16;
  // ציור פינות עגולות ביד (roundRect לא קיים באייפון ישן)
  const round = (x0, y0, x1, y1, l, r) => { c.beginPath(); c.moveTo(x0 + l, y0); c.arcTo(x1, y0, x1, y1, r); c.arcTo(x1, y1, x0, y1, r); c.arcTo(x0, y1, x0, y0, l); c.arcTo(x0, y0, x1, y0, l); c.closePath(); };
  round(10, 10, W - 10, H - 10, 60, 60); c.fill(); c.stroke();
  c.fillStyle = color; round(10, 10, 180, H - 10, 60, 0); c.fill();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#0a0d14'; c.font = '900 150px "Rubik", system-ui, sans-serif'; c.fillText(letter, 95, H / 2 + 8);
  const x = 600, max = W - 180 - 90;
  if (/^<svg/.test(text)) {
    const img = new Image();
    const svg = text.includes('xmlns') ? text : text.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace('<svg', '<svg width="320" height="320"'))}`;
    try { await img.decode(); c.drawImage(img, x - 160, H / 2 - 160, 320, 320); } catch { c.fillStyle = '#fff'; c.fillText('🖼️', x, H / 2); }
  } else {
    c.fillStyle = '#fff';
    c.direction = /[֐-׿]/.test(text) ? 'rtl' : 'ltr';
    const emoji = /pic/.test(style || '') || /^\p{Extended_Pictographic}/u.test(text);
    const fam = emoji ? '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif' : '"Rubik", system-ui, sans-serif';
    for (let size = emoji ? 220 : 190; size > 0; size -= 8) {
      c.font = `800 ${size}px ${fam}`;
      const lines = [''];
      for (const w of text.split(' ')) { const l = lines[lines.length - 1], t = `${l} ${w}`.trim(); if (l && c.measureText(t).width > max) lines.push(w); else lines[lines.length - 1] = t; }
      if (size < 50 || (lines.length * size * 1.12 <= H - 60 && lines.every((l) => c.measureText(l).width <= max))) { lines.forEach((l, i) => c.fillText(l, x, H / 2 + 8 + (i - (lines.length - 1) / 2) * size * 1.12)); break; }
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function createBeacons(scene, shared) {
  const beam = new THREE.CylinderGeometry(4.4, 4.4, 34, 40, 1, true).translate(0, 17, 0), ring = new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2);
  let list = [];
  const clear = () => { for (const b of list) { scene.remove(b.group); b.mats.forEach((m) => { m.map?.dispose(); m.dispose(); }); } list = []; };
  const api = {
    get list() { return list; }, clear,
    async show(q, stops) {
      clear();
      const mine = q.options.map((option, i) => {
        const color = new THREE.Color(COLORS[i]), uniforms = { uC: { value: color }, uTime: shared.uTime, uFill: { value: 0 } };
        const base = { uniforms, vertexShader: beamV, transparent: true, depthWrite: false, side: THREE.DoubleSide };
        const mats = [new THREE.ShaderMaterial({ ...base, fragmentShader: beamF, blending: THREE.AdditiveBlending }), new THREE.ShaderMaterial({ ...base, fragmentShader: ringF })];
        const group = new THREE.Group();
        const r = new THREE.Mesh(ring, mats[1]); r.position.y = 0.05; r.renderOrder = 2;
        const bm = new THREE.Mesh(beam, mats[0]); bm.renderOrder = 3;
        group.add(bm, r);
        group.position.set(stops[i].x, 0, stops[i].z);
        scene.add(group);
        return { option, i, x: stops[i].x, z: stops[i].z, group, mats, uniforms, fill: 0, sprite: null, dead: 0 };
      });
      list = mine;
      await Promise.all(mine.map(async (b) => {
        // גם אם ציור השלט נכשל – העיגול והתשובה בלוח ממשיכים לעבוד
        const map = await label(b.option, q.style, LETTERS[b.i], COLORS[b.i]).catch((e) => { console.error(e); return null; });
        if (!map) return;
        const m = new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, fog: false, toneMapped: false });
        b.sprite = new THREE.Sprite(m); b.sprite.renderOrder = 20 + b.i; b.mats.push(m);
        b.group.add(b.sprite);
      }));
    },
    drop(b) { b.dead = 0.001; },
    update(dt, camera, me, slow) {
      let hit = null;
      for (const b of list) {
        const d = Math.hypot(b.x - me.x, b.z - me.z), dc = Math.hypot(b.x - camera.position.x, b.z - camera.position.z);
        if (b.dead) { b.dead = Math.min(1, b.dead + dt * 2.5); b.group.scale.set(1 - b.dead * 0.95, 1 - b.dead, 1 - b.dead * 0.95); if (b.dead >= 1) b.group.visible = false; continue; }
        const inside = d < 5.4 && slow;
        b.fill = Math.max(0, Math.min(1, b.fill + (inside ? dt / 0.55 : -dt * 3)));
        b.uniforms.uFill.value = b.fill;
        if (b.sprite) { const s = Math.max(5, dc * 0.125) / Math.max(1, camera.aspect < 1 ? 0.8 : 1); b.sprite.scale.set(s, s * 0.41, 1); b.sprite.position.y = 3.4 + s * 0.22 + dc * 0.012; b.sprite.material.opacity = dc > 260 ? 0.75 : 1; }
        if (b.fill >= 1) hit = b;
      }
      return hit;
    },
  };
  return api;
}

export function createSparks(scene) {
  const N = 240, pos = new Float32Array(N * 3).fill(-99), col = new Float32Array(N * 3), v = Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0, life: 0 }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.55, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  p.frustumCulled = false;
  scene.add(p);
  let n = 0;
  return {
    burst(px, py, pz, color, count = 90, power = 9) {
      const base = new THREE.Color(color);
      for (let i = 0; i < count; i++) {
        const k = n++ % N, a = Math.random() * 6.28, s = power * (0.35 + Math.random() * 0.8);
        pos.set([px, py, pz], k * 3); const m = 1 + Math.random() * 2.5; col.set([base.r * m, base.g * m, base.b * m], k * 3);
        v[k] = { x: Math.cos(a) * s * 0.6, y: s, z: Math.sin(a) * s * 0.6, life: 0.9 + Math.random() * 0.8 };
      }
    },
    update(dt) {
      for (let k = 0; k < N; k++) { const q = v[k]; if (q.life <= 0) continue; q.life -= dt; q.y -= 14 * dt; pos[k * 3] += q.x * dt; pos[k * 3 + 1] += q.y * dt; pos[k * 3 + 2] += q.z * dt; if (q.life <= 0 || pos[k * 3 + 1] < 0) { q.life = 0; pos[k * 3 + 1] = -99; } }
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    },
  };
}
