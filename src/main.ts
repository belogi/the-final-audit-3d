import { SHOT } from './shot';
import * as THREE from 'three';
import './styles.css';
import {
  LANE_WIDTH,
  PLAYER_Z,
  ROAD_HALF_WIDTH,
  type ScreenMode,
} from './types';
import { DEFAULT_SAVE, loadSave, persistSave } from './storage';
import { sfx } from './audio';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { getPaperIconSVG, getSpeakerSVG } from './toon';
import { createRunnerRig, createOfficerRig } from './characters';
import { createGamlaStanWorld } from './world';
import {
  acquireObstacleMesh,
  acquirePickupMesh,
  prewarmEntityPools,
  releaseObstacleMesh,
  releasePickupMesh,
  type ObstacleKind,
  type PickupKind,
} from './obstacles';
import { preloadGameModels } from './assets';

// =========================================================================
// INITIALIZE STATE, RENDERER, SCENE, POSTPROCESSING & LIGHTING
// =========================================================================
const save = loadSave();
sfx.muted = save.muted;

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false,
});
const initialDpr = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(initialDpr);
renderer.shadowMap.enabled = save.shadows;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xd8e8f4, 0.0042);

const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.5, 320);

const msaaTarget = new THREE.WebGLRenderTarget(
  Math.max(1, Math.floor(window.innerWidth * initialDpr)),
  Math.max(1, Math.floor(window.innerHeight * initialDpr)),
  { type: THREE.HalfFloatType, samples: 4 }
);
const composer = new EffectComposer(renderer, msaaTarget);
composer.setPixelRatio(initialDpr);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(
    Math.max(1, Math.floor(window.innerWidth * 0.5)),
    Math.max(1, Math.floor(window.innerHeight * 0.5))
  ),
  0.12,
  0.35,
  0.96
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Subtle storybook colour grade (sRGB space): gentle warm tint, slight saturation pop, shadow lift, soft vignette
const ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSat: { value: 1.03 },
    uVignette: { value: 0.12 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uSat;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;
      // Soft shadow lift & warm golden shift
      col = col * 0.98 + vec3(0.018, 0.014, 0.016);
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, uSat);
      col *= vec3(1.03, 1.005, 0.97);
      // Gentle vignette
      vec2 d = vUv - vec2(0.5);
      float vig = 1.0 - dot(d, d) * uVignette * 1.45;
      col *= clamp(vig, 0.78, 1.0);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), texel.a);
    }
  `,
};
const colorGradePass = new ShaderPass(ColorGradeShader);
composer.addPass(colorGradePass);

// Warm golden Stockholm afternoon sun + cool blue sky bounce (warmer right-sidewalk bounce!)
const hemiLight = new THREE.HemisphereLight(0xc2dcf8, 0xd4b692, 0.84);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xffd9a0, 2.0);
sunLight.position.set(13, 28, 10);
sunLight.castShadow = save.shadows;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 120;
sunLight.shadow.camera.left = -42;
sunLight.shadow.camera.right = 42;
sunLight.shadow.camera.top = 42;
sunLight.shadow.camera.bottom = -42;
sunLight.shadow.bias = -0.0012;
sunLight.shadow.normalBias = 0.05;
sunLight.shadow.radius = 3.0;
sunLight.target.position.set(0, 0, -14);
scene.add(sunLight.target);
scene.add(sunLight);

// Warm golden-sky rim fill so character backs separate cleanly from cobblestones
const rimLight = new THREE.DirectionalLight(0xfff2d6, 0.58);
rimLight.position.set(-12, 14, 18);
scene.add(rimLight);

const world = createGamlaStanWorld(scene);
const runner = createRunnerRig(false);
scene.add(runner.root);

const officer = createOfficerRig(false);
scene.add(officer.root);

// Soft radial Contact-AO shadow discs grounding characters onto cobblestones!
function makeContactShadowDisc(radius: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(22, 18, 22, 0.78)');
  g.addColorStop(0.55, 'rgba(22, 18, 22, 0.38)');
  g.addColorStop(1, 'rgba(22, 18, 22, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const disc = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.015;
  return disc;
}
const runnerContactAO = makeContactShadowDisc(0.64);
scene.add(runnerContactAO);
const officerContactAO = makeContactShadowDisc(0.72);
scene.add(officerContactAO);

// Deterministic shot-mode state (?shot=title|gameplay|char)
let shotModelsReady = false;
let shotStarted = false;
let shotFrame = 0;
let shotDone = false;
const SHOT_TARGET_FRAMES = SHOT === 'title' ? 90 : SHOT === 'gameplay' ? 75 : 60;

// Preload Blender GLB models, pre-warm entity/particle pools & compile curved shaders before hiding loader
preloadGameModels().then(() => {
  world.upgradeFromGLB();
  runner.upgradeFromGLB();
  officer.upgradeFromGLB();
  const samples = prewarmEntityPools();
  for (const o of obstacles) {
    const pos = o.mesh.position.clone();
    scene.remove(o.mesh);
    const { group } = acquireObstacleMesh(o.kind);
    group.position.copy(pos);
    if (!group.parent) scene.add(group);
    o.mesh = group;
  }
  const prevBoardVis = runner.hoverboard.visible;
  const prevMagVis = runner.magnetAura.visible;
  for (const sample of samples) {
    if (!sample.group.parent) scene.add(sample.group);
    sample.group.position.set(0, -50, -20);
    sample.group.visible = true;
  }
  sparkPool[0].mesh.visible = true;
  dustPool[0].mesh.visible = true;
  runner.hoverboard.visible = true;
  runner.magnetAura.visible = true;
  renderer.compile(scene, camera);
  for (const sample of samples) {
    sample.group.visible = false;
    sample.group.position.set(0, 0, 0);
  }
  sparkPool[0].mesh.visible = false;
  dustPool[0].mesh.visible = false;
  runner.hoverboard.visible = prevBoardVis;
  runner.magnetAura.visible = prevMagVis;
  shotModelsReady = true;
  document.getElementById('loading-overlay')?.classList.add('loaded');
});

// =========================================================================
// RUNTIME GAME STATE
// =========================================================================
interface ActiveObstacle {
  kind: ObstacleKind;
  lane: number;
  z: number;
  halfZ: number;
  height: number;
  jumpable: boolean;
  slideable: boolean;
  mesh: THREE.Group;
}

interface ActivePickup {
  kind: PickupKind;
  lane: number;
  xOffset: number;
  rotZ: number;
  rotY: number;
  rotX: number;
  y: number;
  z: number;
  phase: number;
  mesh: THREE.Group;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

interface DustPuff {
  mesh: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
  active: boolean;
}

const obstacles: ActiveObstacle[] = [];
const pickups: ActivePickup[] = [];
const sparkPool: SparkParticle[] = [];
const dustPool: DustPuff[] = [];

const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
const sparkYellowMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
const sparkBlueMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
const sparkWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
let dustSpawnTimer = 0;

for (let i = 0; i < 90; i++) {
  const m = new THREE.Mesh(sparkGeo, sparkYellowMat);
  m.visible = false;
  m.frustumCulled = false;
  scene.add(m);
  sparkPool.push({ mesh: m, vel: new THREE.Vector3(), life: 0, maxLife: 0.48, active: false });
}

function makeDustTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255, 250, 238, 0.92)');
  g.addColorStop(0.42, 'rgba(244, 234, 212, 0.55)');
  g.addColorStop(0.75, 'rgba(232, 220, 196, 0.18)');
  g.addColorStop(1.0, 'rgba(232, 220, 196, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const dustTex = makeDustTexture();

for (let i = 0; i < 28; i++) {
  const mat = new THREE.SpriteMaterial({
    map: dustTex,
    color: 0xfbf4e4,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.visible = false;
  sprite.frustumCulled = false;
  scene.add(sprite);
  dustPool.push({
    mesh: sprite,
    mat,
    vel: new THREE.Vector3(),
    life: 0,
    maxLife: 0.36,
    baseScale: 0.7,
    active: false,
  });
}

function spawnDustPuff(x: number, y: number, z: number, baseScale = 1.0): void {
  let spawned = 0;
  for (let i = 0; i < dustPool.length && spawned < 2; i++) {
    const dp = dustPool[i];
    if (dp.active) continue;
    dp.active = true;
    dp.mesh.position.set(
      x + (Math.random() - 0.5) * 0.34,
      y + 0.12 + Math.random() * 0.12,
      z + 0.18 + Math.random() * 0.24
    );
    const s = baseScale * (0.40 + Math.random() * 0.20);
    dp.baseScale = s;
    dp.mesh.scale.set(s, s, 1);
    dp.mat.opacity = 0.56;
    dp.vel.set(
      (Math.random() - 0.5) * 0.85,
      0.42 + Math.random() * 0.40,
      2.2 + Math.random() * 1.2
    );
    dp.maxLife = 0.32 + Math.random() * 0.08;
    dp.life = dp.maxLife;
    dp.mesh.visible = true;
    spawned++;
  }
}

function damp(cur: number, target: number, lambda: number, dt: number): number {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

let screen: ScreenMode = 'title';
let time = 0;
let lastTs = performance.now();
let smoothedDt = 1 / 60;
let saveDirty = false;

function flushSave(): void {
  if (saveDirty) {
    persistSave(save);
    saveDirty = false;
  }
}

let speed = 19;
let score = 0;
let runDocs = 0;
let lane = 0;
let playerX = 0;
let playerY = 0;
let velY = 0;
let isJumping = false;
let slideTimer = 0;
let jumpBufferTimer = 0;
let pendingLandingSlide = false;
let runnerVisualLean = 0;
let camX = 0;
let camY = 2.38;
let magnetTimer = 0;
let magnetMax = 10;
let boardTimer = 0;
let boardMax = 18;
let invulnTimer = 0;
let shakeTimer = 0;
let hitstopTimer = 0;
let officerOffsetZ = 2.0;
let officerX = 0;
let officerY = 0;
let officerVelY = 0;
let officerIsJumping = false;
let officerLane = 0;

let waveTimer = 0;
let pickupTimer = 0;
let lastMult = 1;

function showFloatPopup(text: string): void {
  if (SHOT) return;
  const host = document.getElementById('float-feedback');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'float-pop';
  el.textContent = text;
  host.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

// =========================================================================
// RESIZE & CAMERA HELPERS
// =========================================================================
function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(dpr);
  composer.setSize(w, h);
  bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// =========================================================================
// SPAWNING HELPERS
// =========================================================================
function clearEntities(): void {
  for (const o of obstacles) releaseObstacleMesh(o.kind, o.mesh);
  for (const p of pickups) releasePickupMesh(p.kind, p.mesh);
  for (const sp of sparkPool) {
    sp.active = false;
    sp.mesh.visible = false;
  }
  for (const dp of dustPool) {
    dp.active = false;
    dp.mesh.visible = false;
  }
  obstacles.length = 0;
  pickups.length = 0;
}

function addObstacle(kind: ObstacleKind, laneIdx: number, zPos: number): void {
  // Prevent waves from spawning two overlapping obstacles in the same lane before acquiring from pool
  if (obstacles.some((o) => o.lane === laneIdx && Math.abs(o.z - zPos) < o.halfZ + 4.95)) {
    return;
  }
  const { group, halfZ, height, jumpable, slideable } = acquireObstacleMesh(kind);
  group.position.set(laneIdx * LANE_WIDTH, 0, zPos);
  if (!group.parent) scene.add(group);
  obstacles.push({ kind, lane: laneIdx, z: zPos, halfZ, height, jumpable, slideable, mesh: group });
}

function resolveSafePickupY(laneIdx: number, xOffset: number, yPos: number, zPos: number): number | null {
  const x = laneIdx * LANE_WIDTH + xOffset;
  // Floor guard: keep tilted, bobbing sheets cleanly above y=0 cobblestone road
  let safeY = Math.max(0.56, yPos);

  // Obstacle clearance guard: lift cleanly above jumpable obstacles, allow low docs under slideable signs, skip inside tall vehicles
  for (const o of obstacles) {
    if (Math.abs(x - o.lane * LANE_WIDTH) < 1.40 && Math.abs(zPos - o.z) < o.halfZ + 1.35) {
      if (o.slideable) {
        safeY = Math.min(safeY, 0.62);
      } else if (o.jumpable) {
        safeY = Math.max(safeY, o.height + 0.72);
      } else {
        return null;
      }
    }
  }

  // Pickup-to-pickup overlap guard
  for (const p of pickups) {
    const px = p.lane * LANE_WIDTH + p.xOffset;
    if (Math.hypot(x - px, zPos - p.z) < 1.15 && Math.abs(safeY - p.y) < 0.80) {
      return null;
    }
  }

  return safeY;
}

function addPickup(
  kind: PickupKind,
  laneIdx: number,
  yPos: number,
  zPos: number,
  phase = 0,
  xOffset = 0,
  rotZ = 0,
  rotY = 0,
  rotX = 0,
  scaleMult = 1
): void {
  const safeY = resolveSafePickupY(laneIdx, xOffset, yPos, zPos);
  if (safeY === null) return;
  const mesh = acquirePickupMesh(kind);
  if (scaleMult !== 1) mesh.scale.multiplyScalar(scaleMult);
  mesh.position.set(laneIdx * LANE_WIDTH + xOffset, safeY, zPos);
  mesh.rotation.set(rotX, rotY, rotZ);
  if (!mesh.parent) scene.add(mesh);
  pickups.push({ kind, lane: laneIdx, xOffset, rotZ, rotY, rotX, y: safeY, z: zPos, phase, mesh });
}

function spawnOpeningSpectacle(): void {
  // Spawn obstacles FIRST so pickups automatically clear them via resolveSafePickupY!
  addObstacle('barrier', 0, -24);
  addObstacle('van', 1, -38);
  addObstacle('tram', -1, -56);
  addObstacle('bike', 1, -68);
  // Crisp glowing sweeping arc of tax documents right dead ahead!
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const laneArc = t < 0.3 ? -1 : t < 0.7 ? 0 : 1;
    const yArc = 1.05 + Math.sin(t * Math.PI) * 1.15;
    addPickup('doc', laneArc, yArc, -12 - i * 3.1, i * 0.45);
  }
  addPickup('magnet', 0, 1.35, -46, 0.2);
}

function spawnConceptLayout(): void {
  // Exact travel distance over 75 frames at dt=1/60 starting speed=20 (+0.38/s) ≈ 25.3m
  const lead = 25.3;
  // Spawn obstacles FIRST so pickup clearance guards know their exact bounds
  addObstacle('barrier', 1, -4.6 - lead);
  addObstacle('van', 1, -21 - lead);
  // Crisp hero foreground document fluttering cleanly above lower-center cobbles clear of barrier
  addPickup('doc', 0, 0.64, -1.25 - lead, 0.3, 0.10, -0.26, 0.28, 0.46, 1.0);
  // Airy curving S-ribbon of 11 spaced fluttering tax documents down open center lane
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const zTarget = -4.0 - t * 27.5;
    const curveX = 0.14 + Math.sin(t * Math.PI * 0.85) * 0.18 - t * 0.20;
    const yArc = 0.70 + Math.sin(t * Math.PI) * 0.24;
    const rZ = (Math.random() - 0.5) * 0.78;
    const rY = (Math.random() - 0.5) * 0.92;
    const rX = 0.38 + Math.random() * 0.30;
    addPickup('doc', 0, yArc, zTarget - lead, i * 0.42, curveX, rZ, rY, rX);
  }
}

function spawnWave(): void {
  const lanes = [-1, 0, 1].sort(() => Math.random() - 0.5);
  const blockCount = Math.random() < 0.52 ? 2 : 1;
  const baseZ = -96;

  for (let i = 0; i < blockCount; i++) {
    const l = lanes[i];
    const r = Math.random();
    const kind: ObstacleKind =
      r < 0.28 ? 'barrier' :
      r < 0.50 ? 'sign' :
      r < 0.72 ? 'van' :
      r < 0.86 ? 'tram' : 'bike';
    const zObs = baseZ - (kind === 'tram' ? 6 : 0);
    addObstacle(kind, l, zObs);

    // Reward jumps over barriers/bikes and slides under overhead signs with crisp doc arcs/trails
    if ((kind === 'barrier' || kind === 'bike') && Math.random() < 0.5) {
      for (let j = 0; j < 5; j++) {
        const jt = j / 4;
        addPickup('doc', l, 1.05 + Math.sin(jt * Math.PI) * 1.45, zObs + 4.4 - j * 2.2, j * 0.4);
      }
    } else if (kind === 'sign' && Math.random() < 0.6) {
      for (let j = 0; j < 5; j++) {
        addPickup('doc', l, 0.62, zObs + 4.4 - j * 2.2, j * 0.4);
      }
    }
  }

  // Always guarantee a crisp trail of documents down the open lane!
  const freeLane = lanes[blockCount];
  const docCount = 8 + Math.floor(Math.random() * 3);
  for (let k = 0; k < docCount; k++) {
    addPickup('doc', freeLane, 1.08 + Math.sin((k / docCount) * Math.PI) * 0.35, baseZ + 4 - k * 2.6, k * 0.5);
  }

  // Occasional Magnet power-up positioned cleanly ahead of the doc trail
  if (Math.random() < 0.14) {
    addPickup('magnet', freeLane, 1.35, baseZ + 7.2, 0.4);
  }
}

function spawnSparkBurst(pos: THREE.Vector3, kind: 'doc' | 'shield' | 'powerup'): void {
  const mat = kind === 'shield' ? sparkBlueMat : kind === 'powerup' ? sparkWhiteMat : sparkYellowMat;
  let spawned = 0;
  for (let i = 0; i < sparkPool.length && spawned < 9; i++) {
    const sp = sparkPool[i];
    if (sp.active) continue;
    sp.active = true;
    sp.mesh.material = mat;
    sp.mesh.position.copy(pos);
    sp.mesh.scale.setScalar(1);
    sp.mesh.visible = true;
    const angle = (spawned / 9) * Math.PI * 2 + Math.random() * 0.4;
    sp.vel.set(
      Math.cos(angle) * (2.6 + Math.random() * 2.2),
      2.5 + Math.random() * 3.2,
      Math.sin(angle) * (2.6 + Math.random() * 2.2)
    );
    sp.life = 0.48;
    sp.maxLife = 0.48;
    spawned++;
  }
}

// =========================================================================
// GAME ACTIONS
// =========================================================================
function resetRun(): void {
  clearEntities();
  world.reset();
  speed = 20;
  score = 0;
  runDocs = 0;
  lane = 0;
  playerX = 0;
  playerY = 0;
  velY = 0;
  isJumping = false;
  slideTimer = 0;
  jumpBufferTimer = 0;
  pendingLandingSlide = false;
  runnerVisualLean = 0;
  magnetTimer = 0;
  boardTimer = 0;
  invulnTimer = 0;
  shakeTimer = 0;
  hitstopTimer = 0;
  smoothedDt = 1 / 60;
  lastTs = performance.now();
  camX = SHOT === 'gameplay' ? -1.22 * 0.36 : 0;
  camY = 2.38;
  if (camera.fov !== 56) {
    camera.fov = 56;
    camera.updateProjectionMatrix();
  }
  runner.root.visible = true;
  runner.root.scale.setScalar(1.20);
  runner.root.position.set(SHOT === 'gameplay' ? -1.22 : 0, 0, PLAYER_Z);
  runner.root.rotation.set(0, Math.PI - 0.28, 0);
  officer.root.visible = true;
  officer.root.scale.setScalar(1.12);
  officerOffsetZ = 2.25;
  officerX = SHOT === 'gameplay' ? -1.22 * 0.78 - 1.55 : 0;
  officerY = 0;
  officerVelY = 0;
  officerIsJumping = false;
  officerLane = 0;
  officer.root.position.set(officerX, 0, officerOffsetZ);
  officer.root.rotation.set(0, Math.PI, 0);
  runnerContactAO.visible = true;
  runnerContactAO.position.set(runner.root.position.x, 0.015, PLAYER_Z);
  officerContactAO.visible = true;
  officerContactAO.position.set(officerX, 0.015, officerOffsetZ);
  waveTimer = 2.4;
  pickupTimer = 1.6;
  lastMult = 1;
  if (SHOT === 'gameplay') spawnConceptLayout();
  else spawnOpeningSpectacle();
  updateHud();
}

function startRun(): void {
  sfx.click();
  resetRun();
  screen = 'playing';
  syncScreens();
}

function moveLane(dir: number): void {
  if (screen !== 'playing') return;
  const next = Math.max(-1, Math.min(1, lane + dir));
  if (next !== lane) {
    lane = next;
    sfx.lane();
  }
}

function doJump(): void {
  if (screen !== 'playing') return;
  if (isJumping || playerY > 0.01) {
    jumpBufferTimer = 0.15;
    return;
  }
  isJumping = true;
  velY = 12.3;
  slideTimer = 0;
  pendingLandingSlide = false;
  jumpBufferTimer = 0;
  sfx.jump();
}

function doSlide(): void {
  if (screen !== 'playing') return;
  jumpBufferTimer = 0;
  if (isJumping || playerY > 0.01) {
    velY = Math.min(velY, -24); // crisp fast-fall!
    pendingLandingSlide = true;
    slideTimer = 0.58;
  } else {
    slideTimer = 0.56;
  }
  sfx.slide();
}

function activateHoverboard(): void {
  if (screen !== 'playing' || boardTimer > 0 || save.hoverboards <= 0) return;
  save.hoverboards -= 1;
  boardTimer = boardMax;
  sfx.powerup();
  persistSave(save);
  showFloatPopup('HOVERBOARD!');
  updateHud();
}

function togglePause(): void {
  if (screen === 'playing') {
    screen = 'paused';
    flushSave();
    showPauseModal();
  } else if (screen === 'paused') {
    screen = 'playing';
    closeModal();
    smoothedDt = 1 / 60;
    lastTs = performance.now();
  }
}

function triggerGameOver(): void {
  screen = 'gameover';
  playerY = 0;
  velY = 0;
  isJumping = false;
  slideTimer = 0;
  runner.root.visible = true;
  runner.root.position.y = 0;
  runner.root.rotation.z = 0;
  officerOffsetZ = 1.15;
  officerY = 0;
  officerVelY = 0;
  officerIsJumping = false;
  officer.root.visible = true;
  officer.root.position.y = 0;
  officer.root.rotation.z = 0;
  sfx.stamp();
  const finalScore = Math.floor(score);
  let newBest = false;
  if (finalScore > save.highScore) {
    save.highScore = finalScore;
    newBest = true;
    const youRow = save.leaderboard.find((r) => r.isPlayer);
    if (youRow) {
      youRow.score = finalScore;
      youRow.docs = Math.max(youRow.docs, runDocs);
    } else {
      save.leaderboard.push({ name: 'You', score: finalScore, docs: runDocs, isPlayer: true });
    }
    save.leaderboard.sort((a, b) => b.score - a.score);
    save.leaderboard = save.leaderboard.slice(0, 10);
  }
  saveDirty = false;
  persistSave(save);
  showGameOverModal(finalScore, newBest);
}

// =========================================================================
// MAIN UPDATE & RENDER LOOP
// =========================================================================
function update(dt: number): void {
  time += dt;

  if (hitstopTimer > 0) {
    hitstopTimer -= dt;
    return;
  }

  if (
    SHOT === 'runner_stand' ||
    SHOT === 'runner_stand_back' ||
    SHOT === 'officer_stand' ||
    SHOT === 'officer_stand_back'
  ) {
    for (const c of world.chunks) c.visible = false;
    world.vista.visible = false;
    for (const cl of world.clouds) cl.visible = false;
    scene.fog = null;
    scene.background = new THREE.Color(0xf0f2f5);
    if (pickups.length > 0 || obstacles.length > 0) {
      clearEntities();
    }
    runnerContactAO.visible = false;
    officerContactAO.visible = false;

    if (camera.fov !== 36) {
      camera.fov = 36;
      camera.updateProjectionMatrix();
    }
    camera.position.set(0, 0.96, 3.85);
    camera.lookAt(0, 0.94, 0);

    const isRunner = SHOT === 'runner_stand' || SHOT === 'runner_stand_back';
    const isBack = SHOT === 'runner_stand_back' || SHOT === 'officer_stand_back';
    runner.root.visible = isRunner;
    officer.root.visible = !isRunner;
    if (isRunner) {
      runner.root.position.set(0, 0, 0);
      runner.root.scale.setScalar(1);
      runner.root.rotation.set(0, isBack ? Math.PI : 0, 0);
      runner.hoverboard.visible = false;
      runner.magnetAura.visible = false;
      runner.animate(0, 'stand');
    } else {
      officer.root.position.set(0, 0, 0);
      officer.root.scale.setScalar(1);
      officer.root.rotation.set(0, isBack ? Math.PI : 0, 0);
      officer.animate(0, 'stand');
    }
    return;
  }

  if (SHOT === 'env' || SHOT === 'env_detail') {
    world.update(dt, 4.5, time);
    world.setLaneLinesVisible(false);
    if (pickups.length > 0 || obstacles.length > 0) {
      clearEntities();
    }
    runner.root.visible = false;
    officer.root.visible = false;
    runnerContactAO.visible = false;
    officerContactAO.visible = false;
    if (SHOT === 'env') {
      camera.position.set(0, 2.25, 6.8);
      camera.lookAt(-0.4, 2.1, -18);
    } else {
      camera.position.set(1.6, 2.6, 5.2);
      camera.lookAt(-5.8, 3.6, -5.5);
    }
    return;
  }

  if (screen === 'title') {
    world.update(dt, 4.5, time);
    world.setLaneLinesVisible(false);
    // Keep title road clean and unobstructed (no floating gameplay pickups!)
    if (pickups.length > 0 || obstacles.length > 0) {
      clearEntities();
    }

    runner.root.visible = false;
    runner.hoverboard.visible = false;
    runner.magnetAura.visible = false;
    officer.root.visible = false;
    runnerContactAO.visible = false;
    officerContactAO.visible = false;

    if (camera.fov !== 56) {
      camera.fov = 56;
      camera.updateProjectionMatrix();
    }
    camera.position.set(0, 1.92, 7.2);
    camera.lookAt(0, 1.58, -18);
    return;
  }

  if (screen === 'paused' || screen === 'gameover') {
    if (screen === 'gameover') {
      officer.animate(time, 'caught');
      runner.animate(time, 'idle', 0);
    }
    return;
  }

  // === ACTIVE GAMEPLAY ===
  speed = Math.min(39, speed + dt * 0.38);
  const mult = 1 + Math.floor(runDocs / 12) * 0.5;
  score += dt * speed * 1.45 * mult;

  const targetX = lane * LANE_WIDTH;
  playerX = damp(playerX, targetX, SHOT ? 13 : 18.5, dt);

  if (jumpBufferTimer > 0) jumpBufferTimer = Math.max(0, jumpBufferTimer - dt);

  // Ground jump physics with jump input buffer & landing slide reset
  if (isJumping || playerY > 0) {
    velY -= 31 * dt;
    playerY += velY * dt;
    if (playerY <= 0) {
      playerY = 0;
      velY = 0;
      isJumping = false;
      if (jumpBufferTimer > 0) {
        isJumping = true;
        velY = 12.3;
        slideTimer = 0;
        pendingLandingSlide = false;
        jumpBufferTimer = 0;
        sfx.jump();
      } else if (pendingLandingSlide) {
        slideTimer = 0.56;
        pendingLandingSlide = false;
      }
    }
  }

  if (slideTimer > 0) slideTimer -= dt;
  if (magnetTimer > 0) magnetTimer -= dt;
  if (boardTimer > 0) boardTimer -= dt;
  if (invulnTimer > 0) invulnTimer -= dt;
  if (shakeTimer > 0) shakeTimer -= dt;

  // World scroll & ambient animation
  world.update(dt, speed, time);
  world.setLaneLinesVisible(true);

  // Spawn waves (skipped in deterministic concept screenshot mode)
  if (SHOT !== 'gameplay') {
    waveTimer -= dt;
    if (waveTimer <= 0) {
      spawnWave();
      waveTimer = Math.max(1.25, 2.35 - (speed - 20) * 0.045);
    }
    pickupTimer -= dt;
    if (pickupTimer <= 0) {
      const l = [-1, 0, 1][Math.floor(Math.random() * 3)];
      if (!obstacles.some((o) => o.lane === l && Math.abs(o.z + 90) < 9)) {
        addPickup('doc', l, 1.15, -90, Math.random() * 5);
      }
      pickupTimer = 1.1;
    }
  }

  // Move & check obstacles
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const o = obstacles[i];
    o.z += speed * dt;
    o.mesh.position.z = o.z;

    if (invulnTimer <= 0) {
      const zOverlap = Math.abs(o.z - PLAYER_Z) < o.halfZ + 0.42;
      const xOverlap = Math.abs(o.lane * LANE_WIDTH - playerX) < 1.05;
      if (zOverlap && xOverlap) {
        if ((o.jumpable && playerY > o.height - 0.16) || (o.slideable && slideTimer > 0 && playerY < 0.35)) {
          // Clean jump over barrier/bike or clean slide under overhead sign!
        } else if (boardTimer > 0) {
          // Hoverboard absorbs crash + clears obstacle + 1.2s invulnerability!
          boardTimer = 0;
          invulnTimer = 1.2;
          shakeTimer = 0.25;
          hitstopTimer = 0.035;
          officerOffsetZ = 1.85;
          sfx.shieldBreak();
          showFloatPopup('SHIELD SAVED!');
          spawnSparkBurst(o.mesh.position.clone().add(new THREE.Vector3(0, 1, 0)), 'shield');
          releaseObstacleMesh(o.kind, o.mesh);
          obstacles.splice(i, 1);
          continue;
        } else {
          shakeTimer = 0.32;
          hitstopTimer = 0;
          triggerGameOver();
          break;
        }
      }
    }

    if (o.z > 14) {
      releaseObstacleMesh(o.kind, o.mesh);
      obstacles.splice(i, 1);
    }
  }

  // Move & collect pickups (with Document Magnet pull!)
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.z += speed * dt;

    if (p.kind === 'doc' && magnetTimer > 0 && p.z > -18 && p.z < 2) {
      p.mesh.position.x = damp(p.mesh.position.x, playerX, 13, dt);
      p.mesh.position.y = damp(p.mesh.position.y, playerY + 1.05, 13, dt);
    } else {
      p.mesh.position.x = p.lane * LANE_WIDTH + p.xOffset;
      p.mesh.position.y = Math.max(0.46, p.y + Math.sin(time * 4.2 + p.phase) * 0.11);
    }
    p.mesh.position.z = p.z;
    p.mesh.rotation.x = p.rotX + (p.kind === 'doc' ? Math.sin(time * 3.1 + p.phase) * 0.08 : 0);
    p.mesh.rotation.z = p.rotZ + (p.kind === 'doc' ? Math.sin(time * 2.6 + p.phase) * 0.08 : 0);
    p.mesh.rotation.y = p.rotY + Math.sin(time * 3.4 + p.phase) * 0.28 + (p.kind === 'doc' ? 0 : time * 1.8);
    const sparkles = p.mesh.userData.sparkles as THREE.Mesh[] | undefined;
    if (sparkles) {
      for (let si = 0; si < sparkles.length; si++) {
        sparkles[si].scale.setScalar(0.55 + 0.55 * Math.abs(Math.sin(time * 5 + si * 1.7 + p.phase)));
      }
    }

    const dx = p.mesh.position.x - playerX;
    const dy = p.mesh.position.y - (playerY + 0.95);
    const dz = p.z - PLAYER_Z;
    if (SHOT !== 'gameplay' && dx * dx + dy * dy + dz * dz < (p.kind === 'doc' ? 1.95 : 1.75) ** 2) {
      if (p.kind === 'doc') {
        runDocs += 1;
        save.totalDocs += 1;
        score += 25 * mult;
        const newMult = 1 + Math.floor(runDocs / 12) * 0.5;
        if (newMult > lastMult) {
          lastMult = newMult;
          showFloatPopup(`x${Number.isInteger(newMult) ? newMult : newMult.toFixed(1)}!`);
        }
        saveDirty = true;
        sfx.doc();
        spawnSparkBurst(p.mesh.position, 'doc');
      } else if (p.kind === 'magnet') {
        magnetMax = 9 + (save.magnetLevel - 1) * 2.5;
        magnetTimer = magnetMax;
        sfx.powerup();
        showFloatPopup('MAGNET!');
        spawnSparkBurst(p.mesh.position, 'powerup');
      }
      releasePickupMesh(p.kind, p.mesh);
      pickups.splice(i, 1);
      continue;
    }

    if (p.z > 10) {
      releasePickupMesh(p.kind, p.mesh);
      pickups.splice(i, 1);
    }
  }

  // Update pooled sparkle burst particles
  for (let i = 0; i < sparkPool.length; i++) {
    const sp = sparkPool[i];
    if (!sp.active) continue;
    sp.life -= dt;
    sp.mesh.position.addScaledVector(sp.vel, dt);
    sp.vel.y -= 10 * dt;
    const s = Math.max(0, sp.life / sp.maxLife);
    sp.mesh.scale.setScalar(s);
    if (sp.life <= 0) {
      sp.active = false;
      sp.mesh.visible = false;
    }
  }

  // Update Runner position, facing (-Z with damped 3/4 diagonal yaw!), and animation
  const visualRunnerX = SHOT === 'gameplay' ? -1.22 : playerX;
  const rawLean = Math.max(-0.24, Math.min(0.24, -(targetX - playerX) * 0.15));
  runnerVisualLean = SHOT ? rawLean : damp(runnerVisualLean, rawLean, 20, dt);
  runner.root.position.set(visualRunnerX, playerY, PLAYER_Z);
  runner.root.rotation.y = Math.PI - 0.28 + runnerVisualLean;
  runner.root.rotation.z = -runnerVisualLean * 0.45;
  runner.root.scale.setScalar(1.20);
  runner.hoverboard.visible = boardTimer > 0;
  runner.magnetAura.visible = magnetTimer > 0;
  runner.root.visible = invulnTimer <= 0 || Math.floor(time * 16) % 2 === 0;

  const rMode = slideTimer > 0 ? 'slide' : isJumping ? 'jump' : boardTimer > 0 ? 'board' : 'run';
  runner.animate(time, rMode, speed / 20);

  // Update Skatteverket Officer — deterministic concept framing in QA shot, smart obstacle-avoiding chase AI in live play!
  if (SHOT === 'gameplay') {
    const officerTargetX = visualRunnerX * 0.78 - 1.55;
    officerX = damp(officerX, officerTargetX, 8, dt);
    officerY = 0;
    officer.root.rotation.z = 0;
  } else {
    // Dynamically relax chase distance toward 3.5m during clean running
    officerOffsetZ = damp(officerOffsetZ, 3.5, 0.25, dt);
    const officerZ = officerOffsetZ;
    const tallLookahead = Math.max(8.0, speed * 0.44);
    const lowLookahead = Math.max(4.0, speed * 0.21);
    const isLaneBlockedByTall = (l: number): boolean =>
      obstacles.some(
        (o) =>
          !o.jumpable &&
          o.lane === l &&
          o.z + o.halfZ > officerZ - tallLookahead &&
          o.z - o.halfZ < officerZ + 0.75
      );
    const isLaneBlockedByLow = (l: number): boolean =>
      obstacles.some(
        (o) =>
          o.jumpable &&
          o.lane === l &&
          o.z + o.halfZ > officerZ - lowLookahead &&
          o.z - o.halfZ < officerZ + 0.60
      );

    const candidateLanes = [-1, 0, 1];
    const safeLanes = candidateLanes.filter((l) => !isLaneBlockedByTall(l));
    if (safeLanes.length > 0) {
      let bestLane = safeLanes[0];
      let bestScore = Infinity;
      for (const l of safeLanes) {
        const s =
          Math.abs(l - lane) * 10 +
          (isLaneBlockedByLow(l) && l !== lane ? 3 : 0) +
          Math.abs(l - officerLane) * 0.6;
        if (s < bestScore) {
          bestScore = s;
          bestLane = l;
        }
      }
      officerLane = bestLane;
    } else {
      // Fallback: pick lane whose nearest tall obstacle is farthest ahead of the officer
      let bestLane = officerLane;
      let farthestFront = Infinity;
      for (const l of candidateLanes) {
        let nearest = -Infinity;
        for (const o of obstacles) {
          if (!o.jumpable && o.lane === l && o.z - o.halfZ < officerZ + 0.75) {
            nearest = Math.max(nearest, o.z + o.halfZ);
          }
        }
        if (nearest < farthestFront) {
          farthestFront = nearest;
          bestLane = l;
        }
      }
      officerLane = bestLane;
    }

    const targetOffX = officerLane === lane ? playerX : officerLane * LANE_WIDTH;
    const prevX = officerX;
    officerX = damp(officerX, targetOffX, 14, dt);

    // Hard lateral anti-penetration guard against tall vehicles overlapping officerZ
    for (const o of obstacles) {
      if (!o.jumpable && o.z - o.halfZ - 0.55 < officerZ && o.z + o.halfZ + 0.55 > officerZ) {
        const obsX = o.lane * LANE_WIDTH;
        const minSep = 1.38;
        if (Math.abs(officerX - obsX) < minSep) {
          const dir =
            o.lane === -1
              ? 1
              : o.lane === 1
                ? -1
                : officerLane !== o.lane
                  ? Math.sign(officerLane - o.lane)
                  : Math.sign(officerX - obsX || (lane >= 0 ? 1 : -1));
          officerX = obsX + dir * minSep;
        }
      }
    }

    // Strictly clamp inside road curbs so officer never climbs onto sidewalks
    const maxOffX = ROAD_HALF_WIDTH - 0.65;
    officerX = Math.max(-maxOffX, Math.min(maxOffX, officerX));

    // Subtle banking when switching lanes
    const offLean = Math.max(
      -0.22,
      Math.min(0.22, (-(officerX - prevX) / Math.max(dt, 0.001)) * 0.025)
    );
    officer.root.rotation.z = -offLean * 0.5;

    // Auto-jump over approaching jumpable obstacles (barriers, bikes) in the officer's path
    const lowThreat = obstacles.some(
      (o) =>
        o.jumpable &&
        Math.abs(o.lane * LANE_WIDTH - officerX) < 1.18 &&
        o.z + o.halfZ > officerZ - lowLookahead &&
        o.z - o.halfZ < officerZ + 0.55
    );
    if (lowThreat && !officerIsJumping && officerY <= 0.02) {
      officerIsJumping = true;
      officerVelY = 12.6;
    }

    if (officerIsJumping || officerY > 0) {
      officerVelY -= 31 * dt;
      officerY += officerVelY * dt;
      if (officerY <= 0) {
        officerY = 0;
        officerVelY = 0;
        officerIsJumping = false;
      }
    }

    // Guaranteed vertical clearance floor while directly over a jumpable obstacle
    for (const o of obstacles) {
      if (
        o.jumpable &&
        o.z - o.halfZ - 0.35 < officerZ &&
        o.z + o.halfZ + 0.35 > officerZ &&
        Math.abs(o.lane * LANE_WIDTH - officerX) < 1.12
      ) {
        if (officerY < o.height + 0.08) {
          officerY = o.height + 0.08;
          if (officerVelY < 0) officerVelY = 0;
        }
      }
    }
  }

  officer.root.visible = true;
  officer.root.position.set(officerX, officerY, officerOffsetZ);
  officer.root.scale.setScalar(1.12);
  const dxOff = visualRunnerX - officerX;
  const dzOff = PLAYER_Z - officerOffsetZ;
  const rawAngle = Math.atan2(dxOff, dzOff);
  const offTurn = Math.max(-0.24, Math.min(0.24, Math.atan2(Math.sin(rawAngle - Math.PI), Math.cos(rawAngle - Math.PI))));
  const desiredOffYaw = Math.PI + offTurn;
  if (SHOT === 'gameplay' && shotFrame === 0) {
    officer.root.rotation.y = desiredOffYaw;
  } else {
    officer.root.rotation.y = damp(officer.root.rotation.y, desiredOffYaw, 9, dt);
  }
  officer.animate(time, officerY > 0.08 ? 'jump' : 'chase', speed / 20);

  // Ground contact-AO shadow discs
  runnerContactAO.visible = true;
  runnerContactAO.position.set(visualRunnerX, 0.015, PLAYER_Z);
  runnerContactAO.scale.setScalar(1.20 * Math.max(0.38, 1.0 - playerY * 0.22));
  officerContactAO.visible = true;
  officerContactAO.position.set(officerX, 0.015, officerOffsetZ);
  officerContactAO.scale.setScalar(1.12 * Math.max(0.38, 1.0 - officerY * 0.22));

  // Clean sunlit cream footstep puffs kicking up behind Officer & Runner heels (clear of shoes!)
  dustSpawnTimer -= dt;
  if (dustSpawnTimer <= 0) {
    dustSpawnTimer = 0.085;
    if (officerY < 0.08) {
      spawnDustPuff(officerX + 0.24, 0.02, officerOffsetZ + 0.44, 0.92);
    }
    if (playerY < 0.08 && boardTimer <= 0) {
      spawnDustPuff(visualRunnerX - 0.05, 0.02, PLAYER_Z + 0.44, 0.68);
    }
  }
  for (let i = 0; i < dustPool.length; i++) {
    const dp = dustPool[i];
    if (!dp.active) continue;
    dp.life -= dt;
    dp.mesh.position.addScaledVector(dp.vel, dt);
    const prog = 1 - Math.max(0, dp.life / dp.maxLife);
    const sz = dp.baseScale * (0.72 + prog * 1.15);
    dp.mesh.scale.set(sz, sz, 1);
    dp.mat.opacity = 0.56 * (1 - prog) * (1 - prog);
    if (dp.life <= 0) {
      dp.active = false;
      dp.mesh.visible = false;
    }
  }

  // Camera tracking (deterministic in SHOT mode; spring-damped + speed FOV + smooth trauma shake in live play)
  if (SHOT) {
    const sx = shakeTimer > 0 ? (Math.random() - 0.5) * 0.36 : 0;
    const sy = shakeTimer > 0 ? (Math.random() - 0.5) * 0.28 : 0;
    const camFollowX = visualRunnerX * 0.35;
    camera.position.set(camFollowX + sx, 2.38 + playerY * 0.3 + sy, 6.45);
    camera.lookAt(camFollowX * 0.85 - 0.92, 1.12 + playerY * 0.2, -14);
  } else {
    camX = damp(camX, visualRunnerX * 0.36, 11.5, dt);
    camY = damp(camY, 2.38 + playerY * 0.28, 10.5, dt);
    const shakeEnv = shakeTimer > 0 ? shakeTimer / 0.25 : 0;
    const sx = shakeEnv * Math.sin(time * 54) * 0.16;
    const sy = shakeEnv * Math.cos(time * 47) * 0.11;
    camera.position.set(camX + sx, camY + sy, 6.45);
    camera.lookAt(camX * 0.85 - 0.92, 1.12 + playerY * 0.2, -14);
    const targetFov = 56 + Math.max(0, (speed - 20) / 19) * 3.5;
    const nextFov = damp(camera.fov, targetFov, 4, dt);
    if (Math.abs(nextFov - camera.fov) > 0.02) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
  }

  updateHud();
}

function loop(ts: number): void {
  if (SHOT) {
    if (!shotModelsReady) {
      composer.render();
      requestAnimationFrame(loop);
      return;
    }
    if (!shotStarted) {
      shotStarted = true;
      if (SHOT === 'gameplay') {
        startRun();
      } else if (
        SHOT === 'env' ||
        SHOT === 'env_detail' ||
        SHOT === 'runner_stand' ||
        SHOT === 'runner_stand_back' ||
        SHOT === 'officer_stand' ||
        SHOT === 'officer_stand_back'
      ) {
        titleScreen.classList.add('hidden');
        hudScreen.classList.add('hidden');
        modalOverlay.classList.add('hidden');
      }
    }
    if (!shotDone) {
      while (shotFrame < SHOT_TARGET_FRAMES) {
        update(1 / 60);
        shotFrame++;
      }
      shotDone = true;
      composer.render();
      document.body.dataset.shotReady = '1';
      return;
    }
    return;
  }
  const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  smoothedDt = smoothedDt + (rawDt - smoothedDt) * 0.35;
  lastTs = ts;
  update(smoothedDt);
  composer.render();
  requestAnimationFrame(loop);
}

// =========================================================================
// UI SYNC & MODALS
// =========================================================================
const titleScreen = document.getElementById('title-screen')!;
const hudScreen = document.getElementById('game-hud')!;
const modalOverlay = document.getElementById('modal-overlay')!;
const modalCard = document.getElementById('modal-card')!;

function injectIcons(): void {
  document.querySelectorAll<HTMLElement>('.doc-svg-slot').forEach((el) => {
    el.innerHTML = getPaperIconSVG(Number(el.dataset.size || 20));
  });
  const mTitle = document.getElementById('mute-btn-title')!;
  const mGame = document.getElementById('mute-btn-game')!;
  const spk = getSpeakerSVG(save.muted);
  mTitle.innerHTML = spk;
  mGame.innerHTML = spk;
}

function syncScreens(): void {
  titleScreen.classList.toggle('hidden', screen !== 'title');
  hudScreen.classList.toggle('hidden', screen !== 'playing' && screen !== 'paused' && screen !== 'gameover');
  if (screen !== 'paused' && screen !== 'gameover') closeModal();

  document.getElementById('title-total-docs')!.textContent = save.totalDocs.toLocaleString();
  document.getElementById('title-board-count')!.textContent = String(save.hoverboards);
  injectIcons();

  if (screen === 'title') {
    clearEntities();
    runner.root.visible = false;
    officer.root.visible = false;
    runnerContactAO.visible = false;
    officerContactAO.visible = false;
  }
}

const hudMultValEl = document.getElementById('hud-mult-val')!;
const hudScoreEl = document.getElementById('hud-score')!;
const hudDocsEl = document.getElementById('hud-docs')!;
const hudBoardCountEl = document.getElementById('hud-board-count')!;
const barMagnetEl = document.getElementById('bar-magnet')!;
const barBoardEl = document.getElementById('bar-board')!;
const fillMagnetEl = document.getElementById('fill-magnet') as HTMLElement;
const fillBoardEl = document.getElementById('fill-board') as HTMLElement;

let lastHudScore = -1;
let lastHudDocs = -1;
let lastHudMult = -1;
let lastHudBoards = -1;
let lastMagShown = false;
let lastBrdShown = false;

function updateHud(): void {
  const mult = 1 + Math.floor(runDocs / 12) * 0.5;
  if (mult !== lastHudMult) {
    lastHudMult = mult;
    hudMultValEl.textContent = `x${Number.isInteger(mult) ? mult : mult.toFixed(1)}`;
  }
  const dispScore = Math.floor(score);
  if (dispScore !== lastHudScore) {
    lastHudScore = dispScore;
    hudScoreEl.textContent = String(dispScore).padStart(6, '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  if (runDocs !== lastHudDocs) {
    lastHudDocs = runDocs;
    hudDocsEl.textContent = runDocs.toLocaleString();
  }
  if (save.hoverboards !== lastHudBoards) {
    lastHudBoards = save.hoverboards;
    hudBoardCountEl.textContent = String(save.hoverboards);
  }

  const magShown = magnetTimer > 0;
  if (magShown !== lastMagShown) {
    lastMagShown = magShown;
    barMagnetEl.classList.toggle('hidden', !magShown);
  }
  if (magShown) {
    fillMagnetEl.style.width = `${(magnetTimer / magnetMax) * 100}%`;
  }

  const brdShown = boardTimer > 0;
  if (brdShown !== lastBrdShown) {
    lastBrdShown = brdShown;
    barBoardEl.classList.toggle('hidden', !brdShown);
  }
  if (brdShown) {
    fillBoardEl.style.width = `${(boardTimer / boardMax) * 100}%`;
  }
}

function showModal(html: string): void {
  modalCard.innerHTML = html;
  modalOverlay.classList.remove('hidden');
}

function closeModal(): void {
  modalOverlay.classList.add('hidden');
}

function showPauseModal(): void {
  showModal(`
    <h3 class="modal-title">Paused</h3>
    <p class="modal-sub">Skatteverket is catching their breath...</p>
    <div class="modal-actions">
      <button id="m-resume" class="play-cta compact" type="button">▶ RESUME</button>
      <button id="m-menu" class="opt-btn" type="button">Main Menu</button>
    </div>
  `);
  document.getElementById('m-resume')!.onclick = togglePause;
  document.getElementById('m-menu')!.onclick = () => { flushSave(); closeModal(); screen = 'title'; syncScreens(); };
}

function showGameOverModal(finalScore: number, newBest: boolean): void {
  showModal(`
    <span class="audit-stamp">AUDITED!</span>
    <h3 class="modal-title">${newBest ? 'New High Score!' : 'Caught by Skatteverket'}</h3>
    <div class="stat-grid">
      <div class="stat-box">
        <div class="stat-label">Score</div>
        <div class="stat-val">${finalScore.toLocaleString()}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Documents</div>
        <div class="stat-val">${runDocs.toLocaleString()}</div>
      </div>
    </div>
    <div class="modal-actions">
      <button id="m-retry" class="play-cta compact" type="button">▶ PLAY AGAIN</button>
      <button id="m-menu" class="opt-btn" type="button">Main Menu</button>
    </div>
  `);
  document.getElementById('m-retry')!.onclick = startRun;
  document.getElementById('m-menu')!.onclick = () => { closeModal(); screen = 'title'; syncScreens(); };
}

function showBoostsModal(): void {
  const boardCost = 120;
  const magCost = 200 * save.magnetLevel;
  showModal(`
    <h3 class="modal-title">Boosts & Shop</h3>
    <p class="modal-sub">Spend collected documents · Balance: <strong>${save.totalDocs.toLocaleString()}</strong></p>
    <div class="shop-item">
      <div><strong>Hoverboard Shield</strong><small>Absorbs 1 crash · Owned: ${save.hoverboards}</small></div>
      <button id="buy-board" class="buy-btn" ${save.totalDocs < boardCost ? 'disabled' : ''}>${boardCost} docs</button>
    </div>
    <div class="shop-item">
      <div><strong>Magnet Lv.${save.magnetLevel}</strong><small>+2.5s document pull duration</small></div>
      <button id="buy-mag" class="buy-btn" ${save.totalDocs < magCost ? 'disabled' : ''}>${magCost} docs</button>
    </div>
    <button id="m-close" class="opt-btn" type="button">Close</button>
  `);
  document.getElementById('buy-board')!.onclick = () => {
    if (save.totalDocs >= boardCost) { save.totalDocs -= boardCost; save.hoverboards += 1; persistSave(save); sfx.powerup(); syncScreens(); showBoostsModal(); }
  };
  document.getElementById('buy-mag')!.onclick = () => {
    if (save.totalDocs >= magCost) { save.totalDocs -= magCost; save.magnetLevel += 1; persistSave(save); sfx.powerup(); syncScreens(); showBoostsModal(); }
  };
  document.getElementById('m-close')!.onclick = closeModal;
}

function showLeaderboardModal(): void {
  const rows = save.leaderboard.map((r, i) => `
    <div class="lb-row ${r.isPlayer ? 'player' : ''}">
      <div><span class="lb-rank">#${i + 1}</span><strong>${r.name}</strong></div>
      <div style="text-align:right;font-variant-numeric:tabular-nums;">
        <strong>${r.score.toLocaleString()}</strong>
        <div style="font-size:11px;color:#5b6472;">${r.docs.toLocaleString()} docs</div>
      </div>
    </div>
  `).join('');
  showModal(`
    <h3 class="modal-title">Gamla Stan Top 10</h3>
    <p class="modal-sub">Saved locally in your browser</p>
    <div class="lb-list">${rows}</div>
    <button id="m-close" class="opt-btn" type="button">Close</button>
  `);
  document.getElementById('m-close')!.onclick = closeModal;
}

// =========================================================================
// WIRE EVENTS & INPUTS
// =========================================================================
function showSettingsModal(): void {
  let armedReset = false;
  showModal(`
    <h3 class="modal-title">Settings</h3>
    <p class="modal-sub">Audio, graphics &amp; local save options</p>
    <div class="settings-row">
      <div><strong>Sound Effects</strong><small>Jump, slide, documents &amp; stamp audio</small></div>
      <button id="set-sound" class="opt-btn ${save.muted ? '' : 'active'}" type="button">${save.muted ? 'Muted' : 'On'}</button>
    </div>
    <div class="settings-row">
      <div><strong>Shadows</strong><small>Disable for extra FPS on older devices</small></div>
      <button id="set-shadows" class="opt-btn ${save.shadows ? 'active' : ''}" type="button">${save.shadows ? 'High' : 'Off'}</button>
    </div>
    <div class="settings-row">
      <div><strong>Controls</strong><small>Arrows/WASD · Space jump · Down slide · H board · P pause</small></div>
    </div>
    <div class="settings-row">
      <div><strong>Saved Progress</strong><small>Documents, high score &amp; boosts</small></div>
      <button id="set-reset" class="buy-btn" style="background:#dc2626;border-color:#7f1d1d;" type="button">Reset</button>
    </div>
    <button id="m-close" class="opt-btn" type="button">Close</button>
  `);
  document.getElementById('set-sound')!.onclick = () => {
    toggleMute();
    showSettingsModal();
  };
  document.getElementById('set-shadows')!.onclick = () => {
    save.shadows = !save.shadows;
    renderer.shadowMap.enabled = save.shadows;
    sunLight.castShadow = save.shadows;
    renderer.shadowMap.needsUpdate = true;
    persistSave(save);
    sfx.click();
    showSettingsModal();
  };
  const resetBtn = document.getElementById('set-reset') as HTMLButtonElement;
  resetBtn.onclick = () => {
    if (!armedReset) {
      armedReset = true;
      resetBtn.textContent = 'Confirm?';
      return;
    }
    const fresh = structuredClone(DEFAULT_SAVE);
    Object.assign(save, fresh);
    sfx.muted = save.muted;
    renderer.shadowMap.enabled = save.shadows;
    sunLight.castShadow = save.shadows;
    renderer.shadowMap.needsUpdate = true;
    persistSave(save);
    syncScreens();
    showSettingsModal();
  };
  document.getElementById('m-close')!.onclick = closeModal;
}

document.getElementById('play-btn')!.onclick = startRun;
document.getElementById('open-boosts-btn')!.onclick = () => { sfx.click(); showBoostsModal(); };
document.getElementById('settings-btn-title')!.onclick = () => { sfx.click(); showSettingsModal(); };
document.getElementById('open-leader-btn')!.onclick = () => { sfx.click(); showLeaderboardModal(); };
document.getElementById('pause-btn')!.onclick = togglePause;
document.getElementById('hud-board-btn')!.onclick = activateHoverboard;

function toggleMute(): void {
  save.muted = !save.muted;
  sfx.muted = save.muted;
  persistSave(save);
  injectIcons();
}
document.getElementById('mute-btn-title')!.onclick = toggleMute;
document.getElementById('mute-btn-game')!.onclick = toggleMute;

// Keyboard controls
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { if (screen === 'playing') { e.preventDefault(); moveLane(-1); } }
  else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { if (screen === 'playing') { e.preventDefault(); moveLane(1); } }
  else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') { if (screen === 'playing') { e.preventDefault(); doJump(); } }
  else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { if (screen === 'playing') { e.preventDefault(); doSlide(); } }
  else if (e.key === 'h' || e.key === 'H') { activateHoverboard(); }
  else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { if (screen === 'playing' || screen === 'paused') togglePause(); }
});

// Auto-pause on tab switch & flush deferred progress save on exit
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    flushSave();
    if (screen === 'playing') togglePause();
  }
});
window.addEventListener('pagehide', flushSave);

// Instant touch/trackpad swipes in Gameplay (trigger on pointermove threshold, fallback on pointerup)
let touchStart: { x: number; y: number; consumed: boolean } | null = null;
canvas.addEventListener('pointerdown', (e) => {
  if (screen === 'playing') {
    touchStart = { x: e.clientX, y: e.clientY, consumed: false };
  }
});
window.addEventListener('pointermove', (e) => {
  if (screen === 'playing' && touchStart && !touchStart.consumed) {
    const dx = e.clientX - touchStart.x;
    const dy = e.clientY - touchStart.y;
    if (Math.abs(dx) >= 26 || Math.abs(dy) >= 26) {
      touchStart.consumed = true;
      if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1);
      else if (dy < 0) doJump();
      else doSlide();
    }
  }
});
window.addEventListener('pointerup', (e) => {
  if (screen === 'playing' && touchStart && !touchStart.consumed) {
    const dx = e.clientX - touchStart.x;
    const dy = e.clientY - touchStart.y;
    if (Math.abs(dx) >= 20 || Math.abs(dy) >= 20) {
      if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1);
      else if (dy < 0) doJump();
      else doSlide();
    }
  }
  touchStart = null;
});

// Boot!
syncScreens();
requestAnimationFrame(loop);
