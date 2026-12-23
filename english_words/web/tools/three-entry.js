// מה שהמשחק (public/game) צריך מ-Three.js, ארוז לקובץ אחד: public/game/lib/three.js (הפקודה ב-README)
export {
  WebGLRenderer, Scene, PerspectiveCamera, OrthographicCamera, Group, Object3D, Mesh, InstancedMesh, SkinnedMesh, Color, Fog, FogExp2,
  Vector2, Vector3, Vector4, Matrix4, Quaternion, Euler, Plane, Box3, MathUtils,
  BufferGeometry, BufferAttribute, Float32BufferAttribute, InstancedBufferAttribute, BoxGeometry, PlaneGeometry, CylinderGeometry,
  SphereGeometry, IcosahedronGeometry, CircleGeometry, TorusGeometry, RingGeometry, ConeGeometry, TubeGeometry, CatmullRomCurve3, ExtrudeGeometry, Shape,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, ShaderMaterial, Points, PointsMaterial, Sprite, SpriteMaterial,
  DirectionalLight, HemisphereLight, SpotLight, PointLight, PMREMGenerator, WebGLRenderTarget, CanvasTexture,
  AnimationMixer, LoopOnce, HalfFloatType, SRGBColorSpace, LinearSRGBColorSpace, NoToneMapping, ACESFilmicToneMapping, AgXToneMapping, PCFShadowMap,
  AdditiveBlending, BackSide, DoubleSide, FrontSide, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, DynamicDrawUsage,
} from 'three';
export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
export { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
export { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
export { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
export { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
export { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
export { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
export { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
export { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
