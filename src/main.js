import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import gsap from 'gsap';
import GUI from 'lil-gui';
import Stats from 'stats.js';

import { createTextures } from './textures.js';
import {
  clamp,
  lerp,
  ss,
  roadCenterX,
  roadSlopeX,
  colonyRoadPt,
  getTerrainY,
  buildTerrainAndRoads,
} from './terrain.js';
import { FARWAY_POS, buildTownBuildings } from './houses.js';
import { buildHeroStreet1990s } from './heroStreet1990s.js';
import { buildNatureAndAtmosphere } from './nature.js';

const el = (id) => document.getElementById(id);
const root = el('simRoot');
const canvas = el('gl');
const errBanner = el('errorBanner');

function showFatalError(msg) {
  errBanner.textContent = msg;
  errBanner.classList.add('show');
  if (el('engineOut')) el('engineOut').textContent = 'WebGL Err';
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
} catch (err) {
  showFatalError(`WebGL initialize nahi ho paya: ${err.message}`);
  throw err;
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const gl = renderer.getContext();
const dbgExt = gl.getExtension('WEBGL_debug_renderer_info');
const gpuStr = dbgExt ? String(gl.getParameter(dbgExt.UNMASKED_RENDERER_WEBGL)) : '';
const isSoftwareGL = /swiftshader|llvmpipe|software/i.test(gpuStr);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x9fb0b5, 0.0072);

// IBL using RoomEnvironment (subtle reflections on wet asphalt, paint & glass)
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.42;

const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.35, 420);
camera.position.set(12, 18.5, 48);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.maxPolarAngle = Math.PI * 0.492;
controls.minDistance = 5;
controls.maxDistance = 148;
controls.target.set(-1.5, 4.4, -18);
controls.update();

// Post-processing: RenderPass -> half-res UnrealBloomPass -> Cinema Grade -> OutputPass (ACES + sRGB)
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(480, 270), 0.32, 0.50, 0.90);
composer.addPass(bloomPass);

const CinemaGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.08 },
    uSaturation: { value: 1.06 },
    uWarmth: { value: 0.035 },
    uGrain: { value: 0.014 },
    uTime: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uContrast, uSaturation, uWarmth, uGrain, uTime;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = max(texel.rgb, vec3(0.0));

      // Gentle filmic contrast pivot
      col = pow(col, vec3(uContrast));

      // Split-tone: cool misty slate shadows, warm tungsten/amber highlights
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 coolShadow = vec3(-0.008, -0.002, 0.014) * (1.0 - smoothstep(0.0, 0.38, lum));
      vec3 warmHigh = vec3(uWarmth, uWarmth * 0.42, -uWarmth * 0.35) * smoothstep(0.22, 0.95, lum);
      col = max(col + coolShadow + warmHigh, vec3(0.0));

      // Subtle saturation polish
      float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = max(mix(vec3(l2), col, uSaturation), vec3(0.0));

      // Micro 35mm film grain (very subtle, cinema texture)
      float g = (hash(vUv * 512.0 + fract(uTime * 0.13)) - 0.5) * uGrain;
      col = max(col + vec3(g), vec3(0.0));

      gl_FragColor = vec4(col, texel.a);
    }`,
};
const gradePass = new ShaderPass(CinemaGradeShader);
composer.addPass(gradePass);

const outputPass = new OutputPass();
composer.addPass(outputPass);

// Custom Atmospheric Sky Dome (Rayleigh gradient, FBM clouds, sun/moon glow, stars)
const skyUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.3).normalize() },
  uMoonDir: { value: new THREE.Vector3(-0.4, -0.5, -0.3).normalize() },
  uSkyTop: { value: new THREE.Color(0x4b6474) },
  uSkyHor: { value: new THREE.Color(0xa6b8bd) },
  uSunCol: { value: new THREE.Color(0xffe7c2) },
  uNight: { value: 0.0 },
  uCloudCov: { value: 0.55 },
};

const skyMat = new THREE.ShaderMaterial({
  uniforms: skyUniforms,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  vertexShader: `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform float uTime, uNight, uCloudCov;
    uniform vec3 uSunDir, uMoonDir, uSkyTop, uSkyHor, uSunCol;
    varying vec3 vDir;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p = rot * p * 2.04;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec3 d = normalize(vDir);
      float h = clamp(d.y, 0.0, 1.0);
      vec3 col = mix(uSkyHor, uSkyTop, pow(h, 0.58));

      // Drifting FBM valley clouds
      if (d.y > 0.03) {
        vec2 uv = d.xz / (d.y + 0.16) * 1.45 + vec2(uTime * 0.008, uTime * 0.004);
        float c = fbm(uv);
        float mask = smoothstep(0.72 - uCloudCov * 0.42, 0.88 - uCloudCov * 0.22, c);
        float fadeH = smoothstep(0.03, 0.22, d.y);
        vec3 cloudCol = mix(uSkyHor * 0.94, uSunCol * 0.96 + uSkyTop * 0.25, 0.38);
        cloudCol = mix(cloudCol, vec3(0.09, 0.12, 0.17), uNight * 0.78);
        col = mix(col, cloudCol, mask * fadeH * (0.42 + uCloudCov * 0.38));
      }

      // Sun Mie glow & disc
      float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
      col += uSunCol * pow(sunDot, 10.0) * 0.36 * (1.0 - uNight * 0.9);
      col += uSunCol * smoothstep(0.9965, 0.9992, sunDot) * 2.2 * (1.0 - uNight);

      // Moon glow & disc
      float moonDot = max(dot(d, normalize(uMoonDir)), 0.0);
      col += vec3(0.55, 0.68, 0.86) * pow(moonDot, 16.0) * 0.26 * uNight;
      col += vec3(0.92, 0.95, 1.0) * smoothstep(0.9974, 0.9994, moonDot) * 1.4 * uNight;

      // Subtle twinkling stars at night
      if (uNight > 0.15 && d.y > 0.08) {
        vec2 st = floor(d.xz / (d.y + 0.25) * 180.0);
        float s = hash(st);
        if (s > 0.9945) {
          float tw = 0.65 + 0.35 * sin(uTime * 2.2 + s * 900.0);
          col += vec3(0.85, 0.9, 1.0) * smoothstep(0.08, 0.35, d.y) * uNight * tw * 0.85;
        }
      }

      // Soft horizon haze seam lock
      col = mix(uSkyHor, col, smoothstep(0.0, 0.10, max(d.y, 0.0)));
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(280, 32, 20), skyMat);
scene.add(skyDome);

// Lighting Rig
const hemiLight = new THREE.HemisphereLight(0xaec2cf, 0x3a4033, 0.72);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xffebd0, 2.2);
sunLight.position.set(42, 54, 34);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(isSoftwareGL ? 1024 : 2048, isSoftwareGL ? 1024 : 2048);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 220;
sunLight.shadow.camera.left = -74;
sunLight.shadow.camera.right = 74;
sunLight.shadow.camera.top = 74;
sunLight.shadow.camera.bottom = -74;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.045;
scene.add(sunLight);

const rimLight = new THREE.DirectionalLight(0x88aad1, 0.35);
rimLight.position.set(-48, 26, -64);
scene.add(rimLight);

// Build World Modules
const tex = createTextures();
const terrain = buildTerrainAndRoads(scene, tex);
const town = buildTownBuildings(scene, tex, terrain.haloAnchors);
const heroStreet = buildHeroStreet1990s(scene, tex, terrain.haloAnchors);
const nature = buildNatureAndAtmosphere(scene, tex, {
  dinerX: town.dinerX,
  fallenCenter: town.fallenCenter,
});

// Dynamic PointLight pool for nearest sodium streetlights + Diner warm spill
const streetLightPool = [];
const poolCount = isSoftwareGL ? 3 : 5;
for (let i = 0; i < poolCount; i++) {
  const pl = new THREE.PointLight(0xffb55c, 0, 22, 1.6);
  scene.add(pl);
  streetLightPool.push(pl);
}
const dinerLight = new THREE.PointLight(0xff7d44, 0, 18, 1.5);
dinerLight.position.set(town.dinerX + 1.8, 3.8, -12);
scene.add(dinerLight);

const lhPoint = new THREE.PointLight(0xffe096, 0, 42, 1.3);
lhPoint.position.set(-58, getTerrainY(-58, -98) + 18.0, -98);
scene.add(lhPoint);

// Soft Volumetric God-Ray Shader (no hard geometric cone edges!)
function createVolumetricBeamMat(hex, opacity = 0.22) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hex) },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.85);
        float lenFade = smoothstep(0.0, 0.85, vUv.y) * smoothstep(1.0, 0.90, vUv.y);
        float distFade = vUv.y * vUv.y;
        float a = uOpacity * edge * smoothstep(0.0, 0.82, vUv.y) * smoothstep(1.0, 0.86, vUv.y) * (0.28 + 0.72 * distFade);
        gl_FragColor = vec4(uColor * (0.65 + 0.55 * lenFade), a);
      }`,
  });
}

// Upgrade Lighthouse beam cone to soft volumetric shader
const lhBeamMat = createVolumetricBeamMat(0xffe5a0, 0.22);
town.lhPivot.children.forEach((ch) => {
  if (ch.isMesh) ch.material = lhBeamMat;
});

// Additive Bloom Halo Sprites (sodium lamps, Diner neon, Mandir diya, Farway portals, Lighthouse)
const halos = [];
terrain.haloAnchors.forEach((h) => {
  const mat = new THREE.SpriteMaterial({
    map: tex.haloMap,
    color: h.col,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sp = new THREE.Sprite(mat);
  sp.position.set(h.x, h.y, h.z);
  sp.scale.set(h.s, h.s, 1);
  scene.add(sp);
  halos.push({ mat, baseScale: h.s, sp });
});

// Radio Tower pulsing red halo & Police Chowki rotating blue beacon halo
const radioHaloMat = new THREE.SpriteMaterial({
  map: tex.haloMap,
  color: 0xff2f22,
  transparent: true,
  opacity: 0.85,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const radioHalo = new THREE.Sprite(radioHaloMat);
radioHalo.position.set(town.radioPos[0], town.radioPos[1], town.radioPos[2]);
radioHalo.scale.set(6.5, 6.5, 1);
scene.add(radioHalo);

const chowkiHaloMat = new THREE.SpriteMaterial({
  map: tex.haloMap,
  color: 0x3b8dff,
  transparent: true,
  opacity: 0.6,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const chowkiHalo = new THREE.Sprite(chowkiHaloMat);
chowkiHalo.position.set(
  town.chowkiBeaconPos[0],
  town.chowkiBeaconPos[1],
  town.chowkiBeaconPos[2]
);
chowkiHalo.scale.set(4.5, 4.5, 1);
scene.add(chowkiHalo);

const chowkiPoint = new THREE.PointLight(0x3b8dff, 0, 14, 1.8);
chowkiPoint.position.copy(chowkiHalo.position);
scene.add(chowkiPoint);

// 2 Autonomous Highway Traffic Vehicles with Headlight Volumetric Cones
function createTrafficCar(bodyHex, lane, z0, dir, speed) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    roughness: 0.34,
    metalness: 0.58,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e2c36,
    roughness: 0.14,
    metalness: 0.72,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xc2c6ca,
    roughness: 0.32,
    metalness: 0.75,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d4,
    emissive: 0xffe49e,
    emissiveIntensity: 2.8,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff3b2d,
    emissive: 0xff2218,
    emissiveIntensity: 2.2,
  });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 4.15), bodyMat);
  chassis.position.y = 0.62;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  g.add(chassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.54, 2.08), bodyMat);
  cabin.position.set(0, 1.16, -0.18);
  cabin.castShadow = true;
  g.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.44, 2.12), glassMat);
  windshield.position.set(0, 1.16, -0.18);
  g.add(windshield);

  const wheels = [];
  for (const wx of [-0.94, 0.94]) {
    for (const wz of [-1.25, 1.25]) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, 0.34, wz);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14), tireMat);
      tire.rotation.z = Math.PI / 2;
      wGroup.add(tire);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 10), rimMat);
      hub.rotation.z = Math.PI / 2;
      wGroup.add(hub);
      g.add(wGroup);
      wheels.push(wGroup);
    }
  }

  // Headlights, taillights & soft volumetric headlight beams hugging the wet road
  const beamMat = createVolumetricBeamMat(0xffecb8, 0.16);
  const coneGeo = new THREE.ConeGeometry(1.18, 9.5, 18, 1, true);
  coneGeo.rotateX(-Math.PI / 2);
  coneGeo.translate(0, 0, 4.75);

  const beamCones = [];
  for (const hx of [-0.64, 0.64]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headMat);
    hl.position.set(hx, 0.66, 2.09);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.08), tailMat);
    tl.position.set(hx, 0.66, -2.09);
    g.add(tl);
    const cone = new THREE.Mesh(coneGeo, beamMat);
    cone.position.set(hx, 0.60, 2.12);
    cone.rotation.x = 0.065;
    g.add(cone);
    beamCones.push(cone);
  }

  scene.add(g);
  return { g, lane, z: z0, dir, speed, wheels, headMat, tailMat, beamMat };
}

const cars = [
  createTrafficCar(0x8e3b2e, -2.15, 22, -1, 7.6),
  createTrafficCar(0xd0ccc2, 2.15, -34, 1, 6.4),
];

// Camera Presets (all verified sightlines for Indian FROM town)
const PRESETS = {
  drone: {
    pos: [12, 18.5, 48],
    tgt: [-1.5, 4.4, -18],
  },
  highway: {
    pos: [roadCenterX(34) - 1.5, 3.2, 34],
    tgt: [roadCenterX(-18), 3.6, -18],
  },
  kothi: {
    pos: [-11, 20.5, -39],
    tgt: [-31, 17.5, -65],
  },
  diner: {
    pos: [roadCenterX(-12) + 8.5, 4.2, -2],
    tgt: [roadCenterX(-12) - 13, 3.0, -12],
  },
  hero: {
    pos: [roadCenterX(-8) + 4.8, 2.35, -7.8],
    tgt: [roadCenterX(-12) - 9.2, 2.55, -11.8],
  },
  chowki: {
    pos: [roadCenterX(-14) - 1.5, 4.8, 3],
    tgt: [roadCenterX(-14) + 18, 3.2, -15],
  },
  school: {
    pos: [16, 12.5, 28],
    tgt: [42, 3.6, 11],
  },
  fuel: {
    pos: [roadCenterX(32) - 5.2, 4.2, 43],
    tgt: [roadCenterX(32) + 10.5, 3.2, 32],
  },
  fallen: {
    pos: [roadCenterX(-56) - 6.5, 4.6, -39],
    tgt: [roadCenterX(-56) + 1.5, 2.0, -56],
  },
  lighthouse: {
    pos: [-26, 36, -68],
    tgt: [-58, 31, -98],
  },
  lake: {
    pos: [12, 8.2, 54],
    tgt: [34, 0.4, 36],
  },
  graveyard: {
    pos: [-16, 7.5, 42],
    tgt: [-33, 1.0, 30],
  },
  walk: {
    pos: [roadCenterX(18) - 2.6, 2.1, 18],
    tgt: [roadCenterX(-6), 2.1, -6],
  },
};

const TOUR_ORDER = [
  'drone',
  'hero',
  'highway',
  'diner',
  'chowki',
  'kothi',
  'school',
  'fuel',
  'lake',
  'fallen',
  'lighthouse',
  'graveyard',
];

const state = {
  timeOfDay: 7.75,
  weather: 'Mist',
  autoCycle: true,
  traffic: true,
  tour: false,
  tourIdx: 0,
  tourTimer: 0,
  activePreset: 'drone',
  audioOn: false,
  inspectorOpen: false,
  fogScale: 1.0,
  bloomStrength: 0.32,
  bloomThreshold: 0.90,
  exposure: 1.04,
  wetness: 0.62,
  cycleSpeed: 0.085,
  filmContrast: 1.08,
  filmWarmth: 0.035,
  filmGrain: 0.014,
  shadows: true,
};

const WEATHERS = ['Mist', 'Rain', 'Fog', 'Clear'];
let camTween = null;

function flyToPreset(name, duration = 1.65) {
  const p = PRESETS[name];
  if (!p) return;
  state.activePreset = name;
  document.querySelectorAll('#camBtns .btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.cam === name);
  });
  if (camTween) camTween.kill();
  const proxy = {
    px: camera.position.x,
    py: camera.position.y,
    pz: camera.position.z,
    tx: controls.target.x,
    ty: controls.target.y,
    tz: controls.target.z,
  };
  camTween = gsap.to(proxy, {
    px: p.pos[0],
    py: p.pos[1],
    pz: p.pos[2],
    tx: p.tgt[0],
    ty: p.tgt[1],
    tz: p.tgt[2],
    duration,
    ease: 'power2.inOut',
    onUpdate: () => {
      camera.position.set(proxy.px, proxy.py, proxy.pz);
      controls.target.set(proxy.tx, proxy.ty, proxy.tz);
    },
    onComplete: () => {
      camTween = null;
    },
  });
}

// Cancel tour / tween smoothly if user manually grabs OrbitControls
controls.addEventListener('start', () => {
  if (camTween) {
    camTween.kill();
    camTween = null;
  }
  if (state.tour) {
    state.tour = false;
    el('btnTour').classList.remove('active');
  }
});

// Atmosphere solver (24h cinematic palette matching FROM valley mood)
const atm = {
  sunVec: new THREE.Vector3(),
  moonVec: new THREE.Vector3(),
  sunColor: new THREE.Color(),
  skyTop: new THREE.Color(),
  skyHor: new THREE.Color(),
  fogColor: new THREE.Color(),
  fogDensity: 0.0072,
  cloudCov: 0.55,
  night: 0.0,
  rainAmt: 0.0,
};

function getPhaseLabel(h) {
  if (h < 5.0 || h >= 21.0) return 'Deep Night';
  if (h < 6.7) return 'Dawn';
  if (h < 10.2) return 'Misty Morning';
  if (h < 15.8) return 'Overcast Noon';
  if (h < 18.6) return 'Golden Hour';
  return 'Blue Dusk';
}

function updateAtmosphere(h) {
  const ang = ((h - 6.0) / 24.0) * Math.PI * 2.0;
  const sy = Math.sin(ang);
  const sx = Math.cos(ang) * 0.85;
  const sz = 0.42;
  atm.sunVec.set(sx, sy, sz).normalize();
  atm.moonVec.set(-sx, -sy, -sz).normalize();

  const daylight = ss(-0.14, 0.25, sy);
  const golden = Math.max(0, 1.0 - Math.abs(sy - 0.14) / 0.26) * ss(-0.12, 0.05, sy);
  const night = 1.0 - daylight;
  atm.night = night;

  const wFog =
    state.weather === 'Fog'
      ? 0.0155
      : state.weather === 'Rain'
      ? 0.0108
      : state.weather === 'Mist'
      ? 0.0074
      : 0.0032;
  atm.fogDensity = wFog * state.fogScale * (1.0 + night * 0.25);
  atm.rainAmt = state.weather === 'Rain' ? 1.0 : 0.0;
  atm.cloudCov =
    state.weather === 'Clear'
      ? 0.22
      : state.weather === 'Mist'
      ? 0.58
      : 0.86;

  // Palette interpolation
  const topDay = new THREE.Color(0x567180);
  const topGold = new THREE.Color(0x4c5870);
  const topNight = new THREE.Color(0x09111c);

  const horDay = new THREE.Color(0xa9babf);
  const horGold = new THREE.Color(0xd29c6e);
  const horNight = new THREE.Color(0x131d2a);

  const sunDay = new THREE.Color(0xfff1dc);
  const sunGold = new THREE.Color(0xff9e54);

  atm.skyTop.copy(topNight).lerp(topDay, daylight).lerp(topGold, golden * 0.55);
  atm.skyHor.copy(horNight).lerp(horDay, daylight).lerp(horGold, golden * 0.62);
  atm.fogColor.copy(atm.skyHor);
  if (state.weather === 'Rain') {
    atm.skyTop.multiplyScalar(0.76);
    atm.skyHor.multiplyScalar(0.8);
    atm.fogColor.copy(atm.skyHor);
  }
  atm.sunColor.copy(sunDay).lerp(sunGold, golden);

  // Sync sky dome & scene fog
  skyUniforms.uSunDir.value.copy(atm.sunVec);
  skyUniforms.uMoonDir.value.copy(atm.moonVec);
  skyUniforms.uSkyTop.value.copy(atm.skyTop);
  skyUniforms.uSkyHor.value.copy(atm.skyHor);
  skyUniforms.uSunCol.value.copy(atm.sunColor);
  skyUniforms.uNight.value = night;
  skyUniforms.uCloudCov.value = atm.cloudCov;

  scene.fog.color.copy(atm.fogColor);
  scene.fog.density = atm.fogDensity;

  // Lights
  const activeDir = sy > -0.05 ? atm.sunVec : atm.moonVec;
  sunLight.position.copy(activeDir).multiplyScalar(82);
  sunLight.color.copy(sy > -0.05 ? atm.sunColor : new THREE.Color(0x8aa8d1));
  sunLight.intensity = lerp(0.58, state.weather === 'Clear' ? 2.8 : 2.15, daylight);

  hemiLight.color.copy(atm.skyTop).lerp(new THREE.Color(0xcbd8df), 0.28);
  hemiLight.groundColor.setHex(night > 0.5 ? 0x101417 : 0x3f4739);
  hemiLight.intensity = lerp(0.32, 0.78, daylight);
  rimLight.intensity = lerp(0.55, 0.22, daylight);
  scene.environmentIntensity = lerp(0.18, 0.44, daylight);

  // Lamp & window glow ramp
  const lampOn = ss(0.18, -0.06, sy) + (state.weather === 'Fog' || state.weather === 'Rain' ? 0.28 : 0);
  const lampFactor = clamp(lampOn, 0, 1);

  terrain.bulbMat.emissiveIntensity = 0.2 + lampFactor * 3.1;
  town.litWindowMats.forEach((m, idx) => {
    const base = 0.55 + (idx % 3) * 0.24;
    m.emissiveIntensity = lerp(0.08, 2.2 * base, lampFactor);
  });
  town.emissiveMats.forEach((m) => {
    m.emissiveIntensity = lerp(0.85, 2.9, lampFactor);
  });
  town.signMats.forEach((m) => {
    m.emissiveIntensity = lerp(0.06, 0.52, lampFactor);
  });
  heroStreet.heroEmissiveMats.forEach((m) => {
    m.emissiveIntensity = lerp(0.45, 2.8, lampFactor);
  });
  heroStreet.signMats.forEach((m) => {
    m.emissiveIntensity = lerp(0.05, 0.46, lampFactor);
  });
  town.beamMat.opacity = lerp(0.03, 0.22, lampFactor);
  lhBeamMat.uniforms.uOpacity.value = lerp(0.03, 0.26, lampFactor);
  lhPoint.intensity = lerp(0.0, 26.0, lampFactor);
  dinerLight.intensity = lerp(0.8, 16.0, lampFactor);

  halos.forEach((hl) => {
    hl.mat.opacity = lerp(0.06, 0.62, lampFactor);
  });

  // Wetness roughness tweak on damp asphalt
  terrain.asphaltMat.roughness = state.weather === 'Rain' ? Math.max(0.28, state.wetness * 0.58) : state.wetness;

  // Status readout
  const hh = Math.floor(h) % 24;
  const mm = Math.floor((h - Math.floor(h)) * 60);
  el('clockOut').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  el('phaseOut').textContent = getPhaseLabel(h);
  el('weatherOut').textContent = state.weather;
  el('btnWeather').textContent = state.weather;

  return lampFactor;
}

// Interactive Blueprint Town Map
const mapCanvas = el('mapCanvas');
const mapCtx = mapCanvas.getContext('2d');
const MAP_LANDMARKS = [
  { key: 'kothi', x: -34, z: -66, col: '#d9b878', label: 'Colony Kothi' },
  { key: 'diner', x: roadCenterX(-12) - 16, z: -12, col: '#cf6a46', label: 'Chai & Diner' },
  { key: 'chowki', x: roadCenterX(-14) + 16, z: -14, col: '#5a84ba', label: 'Police Chowki' },
  { key: 'chowki', x: 36, z: -16, col: '#4f9e73', label: 'Clinic' },
  { key: 'school', x: 49, z: 6, col: '#5a84ba', label: 'School' },
  { key: 'school', x: 30, z: 20, col: '#e39652', label: 'Mandir' },
  { key: 'fuel', x: roadCenterX(32) + 10.5, z: 32, col: '#cf6a46', label: 'Petrol' },
  { key: 'fallen', x: roadCenterX(-56), z: -56, col: '#d4ab6f', label: 'Fallen Tree' },
  { key: 'lighthouse', x: -58, z: -98, col: '#f2eed6', label: 'Lighthouse' },
  { key: 'lake', x: 34, z: 36, col: '#4898b0', label: 'Brundles Lake' },
  { key: 'graveyard', x: -32, z: 30, col: '#9e9278', label: 'Graveyard' },
  { key: 'drone', x: 56, z: -74, col: '#e05a47', label: 'Radio Tower' },
];

function worldToMap(x, z) {
  const w = mapCanvas.width,
    h = mapCanvas.height;
  return [((x + 88) / 176) * w, ((z + 118) / 184) * h];
}

function drawBlueprintMap() {
  const w = mapCanvas.width,
    h = mapCanvas.height;
  mapCtx.fillStyle = '#141c17';
  mapCtx.fillRect(0, 0, w, h);

  // Subtle contour grid
  mapCtx.strokeStyle = 'rgba(255,255,255,0.045)';
  mapCtx.lineWidth = 1;
  for (let gx = 0; gx < w; gx += 48) {
    mapCtx.beginPath();
    mapCtx.moveTo(gx, 0);
    mapCtx.lineTo(gx, h);
    mapCtx.stroke();
  }
  for (let gy = 0; gy < h; gy += 48) {
    mapCtx.beginPath();
    mapCtx.moveTo(0, gy);
    mapCtx.lineTo(w, gy);
    mapCtx.stroke();
  }

  // Brundles Lake blob
  const [lx, ly] = worldToMap(34, 36);
  mapCtx.fillStyle = 'rgba(54, 118, 138, 0.55)';
  mapCtx.beginPath();
  mapCtx.ellipse(lx, ly, 52, 22, 0, 0, Math.PI * 2);
  mapCtx.fill();

  // Main highway
  mapCtx.strokeStyle = '#5c605e';
  mapCtx.lineWidth = 10;
  mapCtx.beginPath();
  for (let z = 62; z >= -116; z -= 4) {
    const [mx, my] = worldToMap(roadCenterX(z), z);
    if (z === 62) mapCtx.moveTo(mx, my);
    else mapCtx.lineTo(mx, my);
  }
  mapCtx.stroke();
  mapCtx.strokeStyle = '#d9b86c';
  mapCtx.lineWidth = 1.2;
  mapCtx.setLineDash([5, 5]);
  mapCtx.stroke();
  mapCtx.setLineDash([]);

  // Colony hill road
  mapCtx.strokeStyle = '#7c6f5c';
  mapCtx.lineWidth = 5;
  mapCtx.beginPath();
  for (let i = 0; i <= 20; i++) {
    const [px, pz] = colonyRoadPt(i / 20);
    const [mx, my] = worldToMap(px, pz);
    if (i === 0) mapCtx.moveTo(mx, my);
    else mapCtx.lineTo(mx, my);
  }
  mapCtx.stroke();

  // East loop
  mapCtx.strokeStyle = '#505654';
  mapCtx.lineWidth = 6;
  const [e0x, e0y] = worldToMap(roadCenterX(-4), -4);
  const [e1x, e1y] = worldToMap(38, -4);
  const [e2x, e2y] = worldToMap(38, 30);
  const [e3x, e3y] = worldToMap(38, -28);
  mapCtx.beginPath();
  mapCtx.moveTo(e0x, e0y);
  mapCtx.lineTo(e1x, e1y);
  mapCtx.moveTo(e2x, e2y);
  mapCtx.lineTo(e3x, e3y);
  mapCtx.stroke();

  // Farway trees
  FARWAY_POS.forEach(([fx, fz]) => {
    const [mx, my] = worldToMap(fx, fz);
    mapCtx.fillStyle = '#4cb8c4';
    mapCtx.beginPath();
    mapCtx.arc(mx, my, 4.5, 0, Math.PI * 2);
    mapCtx.fill();
  });

  // Landmarks
  mapCtx.font = '10px Inter, system-ui, sans-serif';
  MAP_LANDMARKS.forEach((lm) => {
    const [mx, my] = worldToMap(lm.x, lm.z);
    mapCtx.fillStyle = lm.col;
    mapCtx.beginPath();
    mapCtx.arc(mx, my, 5.5, 0, Math.PI * 2);
    mapCtx.fill();
    mapCtx.fillStyle = 'rgba(240,238,230,0.88)';
    mapCtx.fillText(lm.label, mx + 8, my + 3);
  });

  // Live traffic dots
  cars.forEach((c) => {
    const [mx, my] = worldToMap(c.g.position.x, c.g.position.z);
    mapCtx.fillStyle = '#ffdf8c';
    mapCtx.beginPath();
    mapCtx.arc(mx, my, 3, 0, Math.PI * 2);
    mapCtx.fill();
  });

  // Live camera marker
  const [cx, cy] = worldToMap(camera.position.x, camera.position.z);
  mapCtx.fillStyle = '#d4ab6f';
  mapCtx.strokeStyle = '#ffffff';
  mapCtx.lineWidth = 1.5;
  mapCtx.beginPath();
  mapCtx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  mapCtx.fill();
  mapCtx.stroke();
}

mapCanvas.addEventListener('click', (e) => {
  const rect = mapCanvas.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) / rect.width) * mapCanvas.width;
  const my = ((e.clientY - rect.top) / rect.height) * mapCanvas.height;
  let best = null,
    bestDist = 52;
  MAP_LANDMARKS.forEach((lm) => {
    const [lx, ly] = worldToMap(lm.x, lm.z);
    const d = Math.hypot(mx - lx, my - ly);
    if (d < bestDist) {
      bestDist = d;
      best = lm;
    }
  });
  if (best) {
    el('mapModal').classList.remove('open');
    flyToPreset(best.key);
  }
});

// Procedural Ambient Web Audio (wind + rain + night crickets)
let audioCtx = null,
  windGain = null,
  rainGain = null,
  cricketTimer = null;

function setupAudio() {
  if (audioCtx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();

  const bufLen = audioCtx.sampleRate * 2;
  const buf = audioCtx.createBuffer(1, bufLen, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

  // Low valley wind
  const windSrc = audioCtx.createBufferSource();
  windSrc.buffer = buf;
  windSrc.loop = true;
  const windFilt = audioCtx.createBiquadFilter();
  windFilt.type = 'bandpass';
  windFilt.frequency.value = 340;
  windFilt.Q.value = 1.6;
  windGain = audioCtx.createGain();
  windGain.gain.value = 0.04;
  windSrc.connect(windFilt).connect(windGain).connect(audioCtx.destination);
  windSrc.start();

  // Rain hiss
  const rainSrc = audioCtx.createBufferSource();
  rainSrc.buffer = buf;
  rainSrc.loop = true;
  const rainFilt = audioCtx.createBiquadFilter();
  rainFilt.type = 'highpass';
  rainFilt.frequency.value = 1150;
  rainGain = audioCtx.createGain();
  rainGain.gain.value = 0.0;
  rainSrc.connect(rainFilt).connect(rainGain).connect(audioCtx.destination);
  rainSrc.start();

  // Night cricket chirps
  cricketTimer = setInterval(() => {
    if (!state.audioOn || !audioCtx || atm.night < 0.35) return;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 3900 + Math.random() * 320;
    const now = audioCtx.currentTime;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.012 * atm.night, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }, 850);
}

// Collapsible lil-gui + stats.js Inspector (hidden by default)
const stats = new Stats();
stats.showPanel(0);
el('statsHost').appendChild(stats.dom);

const gui = new GUI({ container: el('guiHost'), title: 'Cinema PBR' });
gui.add(state, 'exposure', 0.6, 1.8, 0.02).name('Exposure').onChange((v) => {
  renderer.toneMappingExposure = v;
});
gui.add(state, 'bloomStrength', 0.0, 1.2, 0.02).name('Bloom').onChange((v) => {
  bloomPass.strength = v;
});
gui.add(state, 'bloomThreshold', 0.4, 1.4, 0.02).name('Bloom Thresh').onChange((v) => {
  bloomPass.threshold = v;
});
gui.add(state, 'fogScale', 0.2, 2.2, 0.05).name('Fog Density');
gui.add(state, 'wetness', 0.2, 1.0, 0.02).name('Asphalt Rough');
gui.add(state, 'cycleSpeed', 0.0, 0.8, 0.01).name('Day Speed');
gui.add(state, 'filmContrast', 0.9, 1.35, 0.01).name('Film Contrast').onChange((v) => {
  gradePass.uniforms.uContrast.value = v;
});
gui.add(state, 'filmWarmth', -0.04, 0.12, 0.005).name('Warmth').onChange((v) => {
  gradePass.uniforms.uWarmth.value = v;
});
gui.add(state, 'filmGrain', 0.0, 0.05, 0.002).name('Film Grain').onChange((v) => {
  gradePass.uniforms.uGrain.value = v;
});
gui.add(state, 'shadows').name('Soft Shadows').onChange((v) => {
  renderer.shadowMap.enabled = v;
  sunLight.castShadow = v;
});

// UI Wiring
document.querySelectorAll('#camBtns .btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.tour = false;
    el('btnTour').classList.remove('active');
    flyToPreset(btn.dataset.cam);
  });
});

el('timeSlider').addEventListener('input', (e) => {
  state.timeOfDay = parseFloat(e.target.value);
  updateAtmosphere(state.timeOfDay);
});

el('btnWeather').addEventListener('click', () => {
  const next = WEATHERS[(WEATHERS.indexOf(state.weather) + 1) % WEATHERS.length];
  state.weather = next;
  updateAtmosphere(state.timeOfDay);
});

el('btnCycle').addEventListener('click', (e) => {
  state.autoCycle = !state.autoCycle;
  e.target.classList.toggle('active', state.autoCycle);
});

el('btnTraffic').addEventListener('click', (e) => {
  state.traffic = !state.traffic;
  e.target.classList.toggle('active', state.traffic);
});

el('btnTour').addEventListener('click', (e) => {
  state.tour = !state.tour;
  e.target.classList.toggle('active', state.tour);
  if (state.tour) {
    state.tourTimer = 0;
    flyToPreset(TOUR_ORDER[state.tourIdx], 2.0);
  }
});

el('btnMap').addEventListener('click', () => {
  el('mapModal').classList.add('open');
  drawBlueprintMap();
});
el('btnCloseMap').addEventListener('click', () => {
  el('mapModal').classList.remove('open');
});
el('mapModal').addEventListener('click', (e) => {
  if (e.target === el('mapModal')) el('mapModal').classList.remove('open');
});

el('btnInspector').addEventListener('click', (e) => {
  state.inspectorOpen = !state.inspectorOpen;
  el('inspectorWrap').classList.toggle('open', state.inspectorOpen);
  el('inspectorWrap').setAttribute('aria-hidden', String(!state.inspectorOpen));
  e.target.classList.toggle('active', state.inspectorOpen);
});

el('btnAudio').addEventListener('click', async (e) => {
  state.audioOn = !state.audioOn;
  if (state.audioOn) {
    setupAudio();
    if (audioCtx && audioCtx.state === 'suspended') await audioCtx.resume();
    e.target.textContent = 'Sound On';
    e.target.classList.add('active');
  } else {
    e.target.textContent = 'Sound Off';
    e.target.classList.remove('active');
  }
});

// Keyboard shortcuts: WASD glide/walk + M map toggle + Escape close modal
const keys = new Set();
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);
  if (k === 'm') {
    const open = el('mapModal').classList.toggle('open');
    if (open) drawBlueprintMap();
  } else if (k === 'escape') {
    el('mapModal').classList.remove('open');
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

// Resize handling
function resize() {
  const w = Math.max(320, root.clientWidth || window.innerWidth);
  const h = Math.max(240, root.clientHeight || window.innerHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloomPass.setSize(Math.max(160, Math.floor(w / 2)), Math.max(120, Math.floor(h / 2)));
}
window.addEventListener('resize', resize);
resize();

// Engine badge
el('engineOut').textContent = '3D PBR';

// Pre-allocated vectors for animation loop
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
const moveVec = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
let lastTs = performance.now();
let elapsed = 0;

function updateWalk(dt) {
  if (!keys.size) return;
  let f = 0,
    s = 0;
  if (keys.has('w') || keys.has('arrowup')) f += 1;
  if (keys.has('s') || keys.has('arrowdown')) f -= 1;
  if (keys.has('d') || keys.has('arrowright')) s += 1;
  if (keys.has('a') || keys.has('arrowleft')) s -= 1;
  if (!f && !s) return;

  camera.getWorldDirection(fwd);
  fwd.y = 0;
  if (fwd.lengthSq() > 0.0001) fwd.normalize();
  right.crossVectors(fwd, up).normalize();
  const speed = keys.has('shift') ? 26 : 13;
  moveVec.set(0, 0, 0).addScaledVector(fwd, f * speed * dt).addScaledVector(right, s * speed * dt);
  camera.position.add(moveVec);
  controls.target.add(moveVec);
}

function updateStreetLightPool(lampFactor) {
  if (terrain.streetLights.length === 0) return;
  // Pick closest streetlights to camera focus target for crisp localized pools
  const sorted = terrain.streetLights
    .slice()
    .sort(
      (a, b) =>
        a.pos.distanceToSquared(controls.target) - b.pos.distanceToSquared(controls.target)
    );
  const intens = lerp(0, 18.0, lampFactor);
  for (let i = 0; i < streetLightPool.length; i++) {
    const sl = sorted[i];
    if (sl) {
      streetLightPool[i].position.copy(sl.pos);
      streetLightPool[i].intensity = intens;
    } else {
      streetLightPool[i].intensity = 0;
    }
  }
}

function animate() {
  requestAnimationFrame(animate);
  stats.begin();

  const nowTs = performance.now();
  const dt = Math.min((nowTs - lastTs) / 1000, 0.05);
  lastTs = nowTs;
  elapsed += dt;

  // Auto day-night cycle
  if (state.autoCycle && state.cycleSpeed > 0) {
    state.timeOfDay = (state.timeOfDay + dt * state.cycleSpeed) % 24;
    el('timeSlider').value = state.timeOfDay.toFixed(2);
  }

  // Auto-Tour camera cycle
  if (state.tour) {
    state.tourTimer += dt;
    if (state.tourTimer > 6.5) {
      state.tourTimer = 0;
      state.tourIdx = (state.tourIdx + 1) % TOUR_ORDER.length;
      flyToPreset(TOUR_ORDER[state.tourIdx], 2.2);
    }
  }

  updateWalk(dt);
  controls.update();

  const lampFactor = updateAtmosphere(state.timeOfDay);
  updateStreetLightPool(lampFactor);
  skyUniforms.uTime.value = elapsed;
  gradePass.uniforms.uTime.value = elapsed;

  // Waving Police Chowki tricolor flag
  town.flagGroup.rotation.y = Math.sin(elapsed * 2.8) * 0.22;
  town.flagGroup.children.forEach((b, i) => {
    b.rotation.y = Math.sin(elapsed * 4.4 - i * 0.4) * 0.1;
  });

  // Rotating Lighthouse golden volumetric beam
  town.lhPivot.rotation.y = elapsed * 0.55;

  // Pulsing Radio Tower HDR red beacon
  const rPulse = 0.5 + 0.5 * Math.sin(elapsed * 3.8);
  const rVal = Math.pow(rPulse, 2.2);
  town.radioBeaconMat.emissiveIntensity = 0.6 + rVal * 5.0;
  radioHaloMat.opacity = 0.18 + rVal * 0.82;
  const rScale = 4.2 + rVal * 4.5;
  radioHalo.scale.set(rScale, rScale, 1);

  // Rotating Police Chowki blue beacon
  const bPulse = 0.5 + 0.5 * Math.sin(elapsed * 7.2);
  chowkiHaloMat.opacity = (0.2 + bPulse * 0.8) * lerp(0.35, 1.0, lampFactor);
  chowkiPoint.intensity = bPulse * lerp(2.0, 14.0, lampFactor);

  // Highway cars
  cars.forEach((c) => {
    if (state.traffic) {
      c.z += c.dir * c.speed * dt;
      if (c.z < -49) c.z = 64;
      if (c.z > 64) c.z = -49;
      c.wheels.forEach((w) => {
        w.rotation.x += c.dir * c.speed * dt * 2.9;
      });
    }
    const rx = roadCenterX(c.z) + c.lane;
    const ry = getTerrainY(rx, c.z) + 0.11;
    c.g.position.set(rx, ry, c.z);
    const slope = roadSlopeX(c.z);
    c.g.rotation.y = Math.atan2(slope, 1) + (c.dir < 0 ? Math.PI : 0);
    c.headMat.emissiveIntensity = lerp(0.8, 3.6, lampFactor);
    c.tailMat.emissiveIntensity = lerp(0.6, 2.8, lampFactor);
    c.beamMat.uniforms.uOpacity.value = lerp(0.015, 0.20, lampFactor);
  });

  // Nature & atmosphere update (lake shader, crows, mist, diner steam, fireflies, rain)
  nature.update(elapsed, dt, atm, state.weather);

  // Audio mix
  if (audioCtx && windGain && rainGain) {
    const targetWind = state.audioOn ? (state.weather === 'Rain' ? 0.08 : 0.04) : 0.0;
    const targetRain = state.audioOn && state.weather === 'Rain' ? 0.075 : 0.0;
    windGain.gain.setTargetAtTime(targetWind, audioCtx.currentTime, 0.25);
    rainGain.gain.setTargetAtTime(targetRain, audioCtx.currentTime, 0.25);
  }

  // Keep map live when open
  if (el('mapModal').classList.contains('open')) {
    drawBlueprintMap();
  }

  composer.render();
  stats.end();
}

// Optional reproducible view params (?cam=hero&time=22.5&weather=Rain&nocycle=1)
const qp = new URLSearchParams(window.location.search);
if (qp.has('nocycle')) {
  state.autoCycle = false;
  el('btnCycle').classList.remove('active');
}
if (qp.has('time')) {
  const qt = parseFloat(qp.get('time'));
  if (!Number.isNaN(qt)) {
    state.timeOfDay = clamp(qt, 0, 24);
    el('timeSlider').value = state.timeOfDay.toFixed(2);
  }
}
if (qp.has('weather') && WEATHERS.includes(qp.get('weather'))) {
  state.weather = qp.get('weather');
}
if (qp.has('cam') && PRESETS[qp.get('cam')]) {
  const name = qp.get('cam');
  const p = PRESETS[name];
  state.activePreset = name;
  camera.position.set(p.pos[0], p.pos[1], p.pos[2]);
  controls.target.set(p.tgt[0], p.tgt[1], p.tgt[2]);
  controls.update();
  document.querySelectorAll('#camBtns .btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.cam === name);
  });
}

// Initial atmosphere & render kick
updateAtmosphere(state.timeOfDay);
animate();

// Clean up timer on unload
window.addEventListener('beforeunload', () => {
  if (cricketTimer) clearInterval(cricketTimer);
  pmrem.dispose();
  envRT.dispose();
});
