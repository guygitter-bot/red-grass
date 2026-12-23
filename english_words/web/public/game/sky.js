// שמיים, שמש, ערפל ותאורה – שלוש שעות ביום: שקיעה, יום ולילה
import * as THREE from './lib/three.js';

const C = (hex) => new THREE.Color(hex);
export const PRESETS = {
  sunset: {
    sun: new THREE.Vector3(-0.93, 0.2, 0.31).normalize(), sunColor: C('#ffa45c'), sunPower: 5.2,
    zenith: C('#2b4f94'), mid: C('#b9868e'), horizon: C('#ffab66'), ground: C('#54463f'), cloudLit: C('#ffc39a'), cloudDark: C('#6f5a80'),
    fog: C('#d69a80'), fogDensity: 0.00125, env: 1.25, hemi: 0.5, night: 0.62, wet: 0.75, exposure: 1.0, stars: 0.12,
  },
  day: {
    sun: new THREE.Vector3(-0.5, 0.72, 0.42).normalize(), sunColor: C('#fff1dc'), sunPower: 5,
    zenith: C('#2f6fb5'), mid: C('#83b4dc'), horizon: C('#dbe8ee'), ground: C('#8a8378'), cloudLit: C('#ffffff'), cloudDark: C('#a9bbd0'),
    fog: C('#b4d2e6'), fogDensity: 0.0011, env: 0.85, hemi: 0.4, night: 0, wet: 0.12, exposure: 0.92, stars: 0,
  },
  night: {
    sun: new THREE.Vector3(-0.55, 0.6, -0.5).normalize(), sunColor: C('#8fa8ff'), sunPower: 0.75,
    zenith: C('#050a20'), mid: C('#131a44'), horizon: C('#4a2f66'), ground: C('#0c0b14'), cloudLit: C('#4a4274'), cloudDark: C('#0d1028'),
    fog: C('#241f44'), fogDensity: 0.0021, env: 1.3, hemi: 0.5, night: 1, wet: 1, exposure: 1.22, stars: 1,
  },
};

const skyVert = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position = p.xyww; }`;
const skyFrag = `
varying vec3 vDir;
uniform vec3 uSun, uSunColor, uZenith, uMid, uHorizon, uGround, uLit, uDark;
uniform float uTime, uStars, uNight;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<6;i++){ s += a*n(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float y = d.y, sd = max(dot(d, uSun), 0.);
  vec3 col = mix(uHorizon, uMid, smoothstep(0., .28, y));
  col = mix(col, uZenith, smoothstep(.16, .75, y));
  // ליד השמש האופק חם יותר, ובצד הנגדי קריר
  float side = dot(normalize(vec3(d.x, 0., d.z)+1e-5), normalize(vec3(uSun.x, 0., uSun.z)));
  col = mix(col, mix(uMid, uZenith, .35), (1.-smoothstep(-.9, .7, side)) * (1.-smoothstep(0., .5, y)) * .55);
  col += uSunColor * (pow(sd, 6.) * .14 + pow(sd, 48.) * .5) * mix(1., .25, uNight*uNight);
  if (uStars > 0. && y > 0.) {
    vec2 g = d.xz / (y + .35) * 130.; vec2 id = floor(g); float r = h(id);
    float s = smoothstep(.45, .0, length(fract(g) - .5)) * step(.985, r) * (.5 + .5*sin(uTime*2. + r*900.));
    col += vec3(.8,.88,1.) * s * uStars * smoothstep(.05,.4,y) * 1.4;
  }
  if (y > .015) {
    vec2 p = d.xz / (y + .12) * 1.15 + vec2(uTime*.004, uTime*.002);
    float c = fbm(p * vec2(.8, 1.5) + fbm(p*2.)*.45);
    float cover = smoothstep(.47, .8, c) * smoothstep(.015, .16, y);
    float lit = clamp(fbm(p*vec2(.8,1.5) + uSun.xz*.22) - c + .5, 0., 1.);
    vec3 cc = mix(uDark, uLit, smoothstep(.32, .68, lit)) + uSunColor * pow(sd, 10.) * .8 * (1.-cover*.5) * (1.-uNight*.4);
    col = mix(col, cc, cover * .88);
  }
  float disc = smoothstep(.9994, .9997, dot(d, uSun));
  col += uSunColor * disc * mix(14., 5., uNight*uNight);
  col = mix(col, uGround, smoothstep(.0, -.12, y));
  gl_FragColor = vec4(col, 1.);
}`;

export function createSky(renderer, scene, shared) {
  const uniforms = {
    uSun: { value: new THREE.Vector3() }, uSunColor: { value: C('#fff') }, uZenith: { value: C('#fff') }, uMid: { value: C('#fff') }, uHorizon: { value: C('#fff') },
    uGround: { value: C('#fff') }, uLit: { value: C('#fff') }, uDark: { value: C('#fff') }, uTime: shared.uTime, uStars: { value: 0 }, uNight: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false });
  const geo = new THREE.SphereGeometry(1, 48, 32);
  const dome = new THREE.Mesh(geo, mat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  const sun = new THREE.DirectionalLight('#fff', 1);
  sun.castShadow = true;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.06;
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -75; cam.right = cam.top = 75; cam.near = 10; cam.far = 520;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight('#fff', '#444', 0.3);
  scene.add(hemi);
  scene.fog = new THREE.FogExp2('#fff', 0.001);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(geo, mat);
  envDome.scale.setScalar(50);
  envScene.add(envDome);
  let envTarget = null;
  const api = {
    sun, preset: null,
    set(name) {
      const p = PRESETS[name];
      api.preset = p;
      uniforms.uSun.value.copy(p.sun); uniforms.uSunColor.value.copy(p.sunColor); uniforms.uZenith.value.copy(p.zenith); uniforms.uMid.value.copy(p.mid);
      uniforms.uHorizon.value.copy(p.horizon); uniforms.uGround.value.copy(p.ground); uniforms.uLit.value.copy(p.cloudLit); uniforms.uDark.value.copy(p.cloudDark);
      uniforms.uStars.value = p.stars; uniforms.uNight.value = p.night > 0.9 ? 1 : 0;
      sun.color.copy(p.sunColor); sun.intensity = p.sunPower;
      hemi.color.copy(p.mid).lerp(p.horizon, 0.5); hemi.groundColor.copy(p.ground); hemi.intensity = p.hemi;
      scene.fog.color.copy(p.fog); scene.fog.density = p.fogDensity;
      scene.environmentIntensity = p.env;
      shared.uNight.value = p.night; shared.uWet.value = p.wet; shared.uSunDir.value.copy(p.sun); shared.uSunCol.value.copy(p.sunColor);
      renderer.toneMappingExposure = p.exposure;
      const next = pmrem.fromScene(envScene, 0, 0.1, 100);
      scene.environment = next.texture;
      envTarget?.dispose();
      envTarget = next;
    },
    // אזור הצללים זז עם השחקן, בקפיצות של פיקסל צל – כדי שלא ירצד
    follow(p, dir) {
      const step = 150 / sun.shadow.mapSize.x * 4;
      const x = Math.round((p.x + dir.x * 38) / step) * step, z = Math.round((p.z + dir.z * 38) / step) * step;
      sun.target.position.set(x, 0, z);
      sun.position.copy(api.preset.sun).multiplyScalar(240).add(sun.target.position);
    },
  };
  return api;
}
