import * as THREE from 'three';
import { CHUNK_LENGTH, LANE_WIDTH, NUM_CHUNKS, ROAD_HALF_WIDTH } from './types';
import {
  addOutline,
  addSoftOutline,
  applyWorldCurve,
  createAwningTexture,
  createAwningTopTexture,
  createCobbleTexture,
  createFacadeTexture,
  createPaverTexture,
  createStorkyrkanClockTexture,
  createStuccoTexture,
  createSwedishFlagTexture,
  makeToon,
} from './toon';
import { cloneBuildingModel, type BuildingModelKey } from './assets';

const HOUSE_MODEL_KEYS: BuildingModelKey[] = [
  'House_Terracotta',
  'House_Ochre',
  'House_BrickRed',
  'House_Cream',
  'House_Salmon',
  'House_Mustard',
];

// Sampled Gamla Stan palette mixing warm ochre, orange, brick red, pale cream, salmon, & yellow
const BUILDING_PALETTES: { wall: string; roof: string; awning: string; stripe?: string }[] = [
  { wall: '#d88456', roof: '#4a4f57', awning: '#faf6ee', stripe: '#c9302c' }, // warm terracotta peach + red/white striped awning
  { wall: '#e4b664', roof: '#5b5f66', awning: '#faf6ee', stripe: '#c9302c' }, // golden Stockholm ochre + red/white striped awning
  { wall: '#c46c58', roof: '#4d525a', awning: '#faf6ee', stripe: '#c9302c' }, // muted brick terracotta + red/white striped awning
  { wall: '#ecdeb8', roof: '#545860', awning: '#faf6ee', stripe: '#c9302c' }, // warm butter cream + red/white striped awning
  { wall: '#d48a78', roof: '#4f545c', awning: '#faf6ee', stripe: '#c9302c' }, // dusty salmon rose + red/white striped awning
  { wall: '#e6c270', roof: '#62483f', awning: '#faf6ee', stripe: '#c9302c' }, // warm mustard yellow + red/white striped awning
];

const WIDTH_PATTERNS = [
  [6, 6, 6],
  [5, 7, 6],
  [7, 5, 6],
];

const HAZE_COLOR = new THREE.Color('#cfe3f2');

function hazeMix(hex: string, amount = 0.34): number {
  return new THREE.Color(hex).lerp(HAZE_COLOR, amount).getHex();
}

function createShopInteriorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  // Cozy warm-lit café depth (bright warm wood, never flat dark brown)
  const bg = ctx.createLinearGradient(0, 0, 0, 192);
  bg.addColorStop(0.0, '#382c22');
  bg.addColorStop(0.38, '#6e5238');
  bg.addColorStop(0.75, '#a87e52');
  bg.addColorStop(1.0, '#8a6540');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 192);

  // Feathered warm pendant lamp glow inside upper-center window
  const glow = ctx.createRadialGradient(128, 64, 6, 128, 64, 86);
  glow.addColorStop(0.0, 'rgba(255, 228, 158, 0.56)');
  glow.addColorStop(0.50, 'rgba(236, 186, 110, 0.24)');
  glow.addColorStop(1.0, 'rgba(217, 138, 60, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 192);

  // Rich interior café/bookshop silhouettes (counter, shelves, bottles, hanging lamp)
  ctx.fillStyle = 'rgba(30, 20, 14, 0.62)';
  ctx.fillRect(0, 136, 256, 56);
  ctx.fillRect(18, 80, 68, 56);
  ctx.fillRect(170, 88, 66, 48);
  ctx.fillRect(126, 0, 3, 46);
  ctx.beginPath();
  ctx.arc(128, 52, 16, Math.PI, 0);
  ctx.fill();
  // Soft warm shelf accents
  ctx.fillStyle = 'rgba(255, 226, 164, 0.24)';
  ctx.fillRect(28, 92, 14, 18);
  ctx.fillRect(48, 96, 10, 14);
  ctx.fillRect(184, 102, 16, 16);

  // Soft gradient feathered sky reflection (no rigid hard-edged white stripes!)
  const refl = ctx.createLinearGradient(0, 0, 230, 192);
  refl.addColorStop(0.0, 'rgba(195, 222, 245, 0.22)');
  refl.addColorStop(0.32, 'rgba(195, 222, 245, 0.08)');
  refl.addColorStop(0.52, 'rgba(195, 222, 245, 0.0)');
  refl.addColorStop(0.68, 'rgba(210, 232, 248, 0.14)');
  refl.addColorStop(1.0, 'rgba(195, 222, 245, 0.0)');
  ctx.fillStyle = refl;
  ctx.fillRect(0, 0, 256, 192);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface GamlaStanWorld {
  chunks: THREE.Group[];
  flags: THREE.Mesh[];
  clouds: THREE.Group[];
  vista: THREE.Group;
  setLaneLinesVisible: (visible: boolean) => void;
  upgradeFromGLB: () => void;
  update: (dt: number, speed: number, time: number) => void;
  reset: () => void;
}

export function createGamlaStanWorld(scene: THREE.Scene): GamlaStanWorld {
  // === SKY GRADIENT DOME (warm horizon glow matching Stockholm afternoon concept) ===
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 16;
  skyCanvas.height = 256;
  const sctx = skyCanvas.getContext('2d')!;
  const sg = sctx.createLinearGradient(0, 0, 0, 256);
  sg.addColorStop(0.0, '#2e84df');
  sg.addColorStop(0.32, '#5db3f2');
  sg.addColorStop(0.49, '#9cd2f8');
  sg.addColorStop(0.56, '#dceefa');
  sg.addColorStop(0.66, '#f2eee4');
  sg.addColorStop(1.0, '#e6e2d8');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 16, 256);
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(260, 20, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  scene.add(skyDome);

  // === SOFT PAINTED STORYBOOK CLOUDS ===
  const clouds: THREE.Group[] = [];
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = 512;
  cloudCanvas.height = 256;
  const cctx = cloudCanvas.getContext('2d')!;
  const drawPuff = (x: number, y: number, r: number, colInner: string, colOuter: string) => {
    const gr = cctx.createRadialGradient(x, y, r * 0.14, x, y, r);
    gr.addColorStop(0.0, colInner);
    gr.addColorStop(0.66, colInner);
    gr.addColorStop(1.0, colOuter);
    cctx.fillStyle = gr;
    cctx.beginPath();
    cctx.arc(x, y, r, 0, Math.PI * 2);
    cctx.fill();
  };
  // Soft pale blue-grey underside shadow lobes
  drawPuff(138, 178, 72, 'rgba(202, 224, 246, 0.92)', 'rgba(202, 224, 246, 0)');
  drawPuff(252, 184, 88, 'rgba(198, 220, 244, 0.92)', 'rgba(198, 220, 244, 0)');
  drawPuff(368, 180, 72, 'rgba(202, 224, 246, 0.90)', 'rgba(202, 224, 246, 0)');
  // Soft mid-tone billow
  drawPuff(112, 152, 62, 'rgba(242, 247, 253, 0.95)', 'rgba(242, 247, 253, 0)');
  drawPuff(402, 156, 58, 'rgba(242, 247, 253, 0.94)', 'rgba(242, 247, 253, 0)');
  drawPuff(185, 134, 78, 'rgba(250, 252, 255, 0.98)', 'rgba(250, 252, 255, 0)');
  drawPuff(328, 136, 76, 'rgba(248, 251, 255, 0.98)', 'rgba(248, 251, 255, 0)');
  // Bright sunlit top crown
  drawPuff(254, 108, 86, 'rgba(255, 255, 255, 1.0)', 'rgba(255, 255, 255, 0)');
  drawPuff(194, 114, 62, 'rgba(255, 255, 255, 0.96)', 'rgba(255, 255, 255, 0)');
  drawPuff(316, 118, 60, 'rgba(255, 255, 255, 0.95)', 'rgba(255, 255, 255, 0)');
  const cloudTex = new THREE.CanvasTexture(cloudCanvas);
  cloudTex.colorSpace = THREE.SRGBColorSpace;
  const cloudMat = new THREE.MeshBasicMaterial({
    map: cloudTex,
    transparent: true,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
  });
  const sharedCloudGeo = new THREE.PlaneGeometry(11.6, 5.8);
  function makeCloud(scaleX: number, scaleY: number): THREE.Group {
    const cg = new THREE.Group();
    const plane = new THREE.Mesh(sharedCloudGeo, cloudMat);
    cg.add(plane);
    cg.scale.set(scaleX, scaleY, 1.0);
    return cg;
  }
  // Carefully framed right in the upper-right and upper-left sky wedge next to the spire
  const cloudPositions: [number, number, number, number, number][] = [
    [-5.4, 29.8, -128, 1.75, 1.38],   // prominent puffy cloud right of Storkyrkan spire
    [-38.2, 27.8, -135, 1.85, 1.52],  // softer cloud left of spire
    [-16.2, 39.2, -142, 1.60, 1.28],  // high accent cloud
    [9.8, 34.4, -138, 1.70, 1.38],    // framing cloud upper right
  ];
  for (const [x, y, z, sx, sy] of cloudPositions) {
    const cl = makeCloud(sx, sy);
    cl.position.set(x, y, z);
    clouds.push(cl);
    scene.add(cl);
  }

  // === SHARED MATERIALS ===
  const cobbleTex = createCobbleTexture();
  const cobbleMat = makeToon({ map: cobbleTex, color: 0xffffff });
  const paverTex = createPaverTexture();
  const sidewalkMat = makeToon({ map: paverTex, color: 0xffffff });
  const curbMat = makeToon({ color: 0xa9a49b });
  const curbTopMat = makeToon({ color: 0xc8c2b8 });
  const laneLineMat = makeToon({
    color: 0xe4dcc8,
    emissive: 0x000000,
    emissiveIntensity: 0,
    transparent: true,
    opacity: 0.48,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const trimMat = makeToon({ color: 0xf6efe0 });
  const plinthMat = makeToon({ color: 0xb7ac98 });
  const shopGlassMat = makeToon({ map: createShopInteriorTexture(), color: 0xffffff });
  const shopGlassShadedMat = makeToon({ map: shopGlassMat.map!, color: 0xa89b8d });
  const doorGlassMat = makeToon({ color: 0x7ca2c0 });
  const doorMat = makeToon({ color: 0x6b4125 });
  const doorPanelMat = makeToon({ color: 0x54321c });
  const brassMat = makeToon({ color: 0xdfb143 });
  const ironMat = makeToon({ color: 0x2a2f36 });
  const poleWoodMat = makeToon({ color: 0x4b3526 });
  const drainpipeMat = makeToon({ color: 0x4a5058 });
  const chimneyBrickMat = makeToon({ color: 0x9b5442 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
  const flagTex = createSwedishFlagTexture();
  const flagMat = makeToon({ map: flagTex, color: 0xffffff, side: THREE.DoubleSide });
  const woodMat = makeToon({ color: 0x8d5e38 });
  const bushMat = makeToon({ color: 0x428c50 });
  const bushLightMat = makeToon({ color: 0x58a664 });
  const potMat = makeToon({ color: 0xb45c36 });
  const cupMat = makeToon({ color: 0xfdfaf2 });

  // Soft contact-AO gradient strip (grounds walls, curbs, and awnings)
  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = 64;
  aoCanvas.height = 8;
  const aoCtx = aoCanvas.getContext('2d')!;
  const aoGrad = aoCtx.createLinearGradient(0, 0, 64, 0);
  aoGrad.addColorStop(0, 'rgba(34, 24, 16, 0.48)');
  aoGrad.addColorStop(0.45, 'rgba(34, 24, 16, 0.20)');
  aoGrad.addColorStop(1, 'rgba(34, 24, 16, 0.0)');
  aoCtx.fillStyle = aoGrad;
  aoCtx.fillRect(0, 0, 64, 8);
  const aoTex = new THREE.CanvasTexture(aoCanvas);
  aoTex.colorSpace = THREE.SRGBColorSpace;
  const aoStripMat = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  applyWorldCurve(aoStripMat, 'curvedAO');

  // Soft radial contact AO disc for sidewalk café tables & potted plants
  const propAOCanvas = document.createElement('canvas');
  propAOCanvas.width = 64;
  propAOCanvas.height = 64;
  const propAOCtx = propAOCanvas.getContext('2d')!;
  const propAOGrad = propAOCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  propAOGrad.addColorStop(0, 'rgba(30, 22, 16, 0.50)');
  propAOGrad.addColorStop(0.55, 'rgba(30, 22, 16, 0.22)');
  propAOGrad.addColorStop(1, 'rgba(30, 22, 16, 0.0)');
  propAOCtx.fillStyle = propAOGrad;
  propAOCtx.fillRect(0, 0, 64, 64);
  const propAOTex = new THREE.CanvasTexture(propAOCanvas);
  propAOTex.colorSpace = THREE.SRGBColorSpace;
  const propAOMat = new THREE.MeshBasicMaterial({
    map: propAOTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  applyWorldCurve(propAOMat, 'curvedPropAO');

  const stuccoMats = BUILDING_PALETTES.map((p) => makeToon({ map: createStuccoTexture(p.wall), color: 0xffffff }));
  const roofMats = BUILDING_PALETTES.map((p) => makeToon({ color: p.roof }));
  const awningTopMats = BUILDING_PALETTES.map((p) =>
    p.stripe
      ? makeToon({ map: createAwningTopTexture(p.awning, p.stripe), color: 0xffffff, side: THREE.DoubleSide })
      : makeToon({ color: p.awning, side: THREE.DoubleSide })
  );
  const awningValanceMats = BUILDING_PALETTES.map((p) =>
    makeToon({
      map: createAwningTexture(p.awning, p.stripe),
      color: 0xffffff,
      side: THREE.DoubleSide,
    })
  );
  for (const vm of awningValanceMats) {
    vm.alphaTest = 0.45;
  }

  const facadeMatCache = new Map<string, THREE.MeshToonMaterial>();
  function getFacadeMat(
    pIdx: number,
    upperFloors: number,
    widthM: number,
    heightM: number,
    pedimentStyle: number,
    variant = 0
  ): THREE.MeshToonMaterial {
    const vIdx = Math.abs(variant) % 4;
    const key = `${pIdx}_${upperFloors}_${widthM}_${pedimentStyle % 2}_${vIdx}`;
    let mat = facadeMatCache.get(key);
    if (!mat) {
      mat = makeToon({
        map: createFacadeTexture(BUILDING_PALETTES[pIdx].wall, upperFloors, widthM, heightM, pedimentStyle % 2, vIdx),
        color: 0xffffff,
      });
      facadeMatCache.set(key, mat);
    }
    return mat;
  }

  // Geometry caches for crisp draw calls & fast building construction
  const ridgeGeoCache = new Map<number, THREE.ExtrudeGeometry>();
  function getRidgeRoofGeo(w: number, depth = 6.4, ridgeH = 2.65): THREE.ExtrudeGeometry {
    const key = Math.round(w * 10);
    let g = ridgeGeoCache.get(key);
    if (!g) {
      const s = new THREE.Shape();
      s.moveTo(-depth / 2 - 0.12, 0);
      s.lineTo(0, ridgeH);
      s.lineTo(depth / 2 + 0.12, 0);
      s.closePath();
      g = new THREE.ExtrudeGeometry(s, { depth: w + 0.08, bevelEnabled: false });
      g.translate(0, 0, -(w + 0.08) / 2);
      ridgeGeoCache.set(key, g);
    }
    return g;
  }

  const dutchGableGeoCache = new Map<number, THREE.ExtrudeGeometry>();
  function getDutchGableGeo(w: number): THREE.ExtrudeGeometry {
    const key = Math.round(w * 10);
    let g = dutchGableGeoCache.get(key);
    if (!g) {
      const hw = w * 0.48;
      const s = new THREE.Shape();
      s.moveTo(-hw, 0);
      s.quadraticCurveTo(-hw * 0.92, 1.35, -hw * 0.48, 1.55);
      s.quadraticCurveTo(-hw * 0.34, 2.55, 0, 2.85);
      s.quadraticCurveTo(hw * 0.34, 2.55, hw * 0.48, 1.55);
      s.quadraticCurveTo(hw * 0.92, 1.35, hw, 0);
      s.closePath();
      g = new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: false });
      g.rotateY(Math.PI / 2);
      g.translate(-0.18, 0, 0);
      dutchGableGeoCache.set(key, g);
    }
    return g;
  }

  // Gently waved Swedish flag geometry (facing camera with subtle cloth ripple!)
  function makeFlagGeo(): THREE.PlaneGeometry {
    const geo = new THREE.PlaneGeometry(1.36, 0.86, 6, 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const u = (x + 0.68) / 1.36;
      pos.setZ(i, Math.sin(u * Math.PI * 1.4) * 0.08);
      pos.setY(i, pos.getY(i) - u * 0.04);
    }
    geo.computeVertexNormals();
    return geo;
  }
  const sharedFlagGeo = makeFlagGeo();

  const flags: THREE.Mesh[] = [];
  const laneDashes: THREE.Mesh[] = [];
  const chunks: THREE.Group[] = [];
  interface HouseSlot {
    chunk: THREE.Group;
    procGroup: THREE.Group;
    side: number;
    w: number;
    seed: number;
    forceHeroCafe: boolean;
    pIdx: number;
    x: number;
    z: number;
  }
  const houseSlots: HouseSlot[] = [];
  const lanternGlassMat = new THREE.MeshBasicMaterial({ color: 0xf4c974, transparent: true, opacity: 0.78 });
  const lanternCoreMat = new THREE.MeshBasicMaterial({ color: 0xffefc2 });

  function addWallLantern(hg: THREE.Group, faceX: number, side: number, y: number, z: number): void {
    const lg = new THREE.Group();
    lg.position.set(faceX, y, z);
    lg.scale.setScalar(1.6);

    // Wall rosette plate
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.14), ironMat);
    plate.position.set(-side * 0.03, 0, 0);
    lg.add(plate);

    // Top horizontal wrought-iron arm
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.06), ironMat);
    bar.position.set(-side * 0.36, 0.12, 0);
    lg.add(bar);

    // Ornate curled iron scroll bracket beneath bar
    const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 6, 12, Math.PI * 1.15), ironMat);
    scroll.position.set(-side * 0.24, -0.12, 0);
    scroll.rotation.z = side > 0 ? Math.PI * 0.15 : -Math.PI * 0.15;
    if (side < 0) scroll.scale.x = -1;
    lg.add(scroll);

    // 4-sided dark-framed lantern cage + translucent amber glass + warm candle core
    const lx = -side * 0.68;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 4), ironMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(lx, 0.02, 0);
    lg.add(cap);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), ironMat);
    finial.position.set(lx, 0.13, 0);
    lg.add(finial);

    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.095, 0.30, 4), lanternGlassMat);
    glass.rotation.y = Math.PI / 4;
    glass.position.set(lx, -0.18, 0);
    lg.add(glass);

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), lanternCoreMat);
    core.position.set(lx, -0.19, 0);
    lg.add(core);

    // 4 vertical wrought-iron corner cage ribs around glass
    for (let ci = 0; ci < 4; ci++) {
      const ang = (ci * Math.PI) / 2;
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.010, 0.31, 4), ironMat);
      rib.position.set(lx + Math.cos(ang) * 0.112, -0.18, Math.sin(ang) * 0.112);
      rib.rotation.z = Math.cos(ang) * -0.10;
      rib.rotation.x = Math.sin(ang) * 0.10;
      lg.add(rib);
    }

    const bot = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.1, 4), ironMat);
    bot.rotation.x = Math.PI;
    bot.rotation.y = Math.PI / 4;
    bot.position.set(lx, -0.38, 0);
    lg.add(bot);

    hg.add(lg);
  }

  function addStreetLamppost(cg: THREE.Group, side: number, z: number): void {
    const px = side * (ROAD_HALF_WIDTH + 0.65);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 0.55, 8), ironMat);
    base.position.set(px, 0.45, z);
    cg.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.85, 8), ironMat);
    pole.position.set(px, 2.55, z);
    cg.add(pole);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.12, 8), ironMat);
    collar.position.set(px, 4.45, z);
    cg.add(collar);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.42, 4), lanternGlassMat);
    glass.rotation.y = Math.PI / 4;
    glass.position.set(px, 4.72, z);
    cg.add(glass);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), lanternCoreMat);
    core.position.set(px, 4.72, z);
    cg.add(core);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.24, 4), ironMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(px, 5.02, z);
    cg.add(cap);
  }

  const bushDarkMat = makeToon({ color: 0x357540 });

  function buildHouse(side: number, w: number, seed: number, forceHeroCafe = false): THREE.Group {
    const hg = new THREE.Group();
    const pIdx = Math.abs(seed) % BUILDING_PALETTES.length;
    // 3 or 4 total floors: ground floor 3.4m + 2.7m per upper floor so slate roofs, gables & chimneys show in sky wedge!
    const upperFloors = Math.abs(seed) % 3 === 0 ? 2 : 3;
    const h = 3.4 + upperFloors * 2.7 + 0.6;
    const depth = 6.2;

    const facadeMat = getFacadeMat(pIdx, upperFloors, w, h, seed, Math.abs(seed) % 4);
    const sideMat = stuccoMats[pIdx];
    const wallMats = [
      side < 0 ? facadeMat : sideMat, // +X
      side > 0 ? facadeMat : sideMat, // -X
      sideMat, // +Y
      sideMat, // -Y
      sideMat, // +Z
      sideMat, // -Z
    ];
    const wall = new THREE.Mesh(new THREE.BoxGeometry(depth, h, w), wallMats);
    wall.position.set(0, h / 2, 0);
    wall.receiveShadow = false;
    wall.castShadow = side > 0;
    addSoftOutline(wall, 1.007);
    hg.add(wall);

    const faceX = -side * (depth / 2 + 0.04);

    // Low 0.38m granite plinth base (main rusticated ground floor is baked in the facade texture!)
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(depth + 0.14, 0.38, w + 0.04), plinthMat);
    plinth.position.set(0, 0.19, 0);
    hg.add(plinth);

    // Protruding 3D string course above ground floor + roof cornice band
    const stringCourse = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, w + 0.08), trimMat);
    stringCourse.position.set(faceX - side * 0.06, 3.52, 0);
    hg.add(stringCourse);

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, w + 0.14), trimMat);
    cornice.position.set(faceX - side * 0.14, h - 0.12, 0);
    hg.add(cornice);

    // Sloped dark slate ridge roof (visible above cornice!)
    const ridge = new THREE.Mesh(getRidgeRoofGeo(w, depth, 2.7), roofMats[pIdx]);
    ridge.position.set(side * 0.05, h, 0);
    addSoftOutline(ridge, 1.009);
    hg.add(ridge);

    // Varied street-facing gables: ~30% stepped (with finial), ~50% ornate curved Dutch, ~20% clean ridge eave
    const gableKind = Math.abs(seed * 7) % 10;
    if (gableKind < 3) {
      const steps = 4;
      for (let st = 0; st < steps; st++) {
        const sw = w * (0.94 - st * 0.21);
        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.68, sw), stuccoMats[pIdx]);
        stepMesh.position.set(faceX + side * 0.16, h + 0.34 + st * 0.64, 0);
        addSoftOutline(stepMesh, 1.018);
        hg.add(stepMesh);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, sw + 0.08), trimMat);
        cap.position.set(faceX + side * 0.16, h + 0.70 + st * 0.64, 0);
        hg.add(cap);
      }
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 8), trimMat);
      finial.position.set(faceX + side * 0.16, h + 0.70 + 3 * 0.64 + 0.25, 0);
      hg.add(finial);
    } else if (gableKind < 8) {
      const dutch = new THREE.Mesh(getDutchGableGeo(w), stuccoMats[pIdx]);
      dutch.position.set(faceX + side * 0.18, h, 0);
      addSoftOutline(dutch, 1.014);
      hg.add(dutch);

      const capBall = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), trimMat);
      capBall.position.set(faceX + side * 0.18, h + 2.95, 0);
      hg.add(capBall);
    }

    // Brick chimney with cream cap on ~65% of houses
    if (Math.abs(seed) % 3 !== 2) {
      const cz = ((Math.abs(seed) % 2) * 2 - 1) * (w * 0.26);
      const chim = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.3, 0.85), chimneyBrickMat);
      chim.position.set(faceX + side * 1.45, h + 2.15, cz);
      addSoftOutline(chim, 1.02);
      hg.add(chim);
      const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 1.02), trimMat);
      chimCap.position.set(faceX + side * 1.45, h + 3.35, cz);
      hg.add(chimCap);
      const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.28, 8), ironMat);
      flue.position.set(faceX + side * 1.45, h + 3.55, cz);
      hg.add(flue);
    }

    // Dark grey vertical drainpipe (refined 0.05m radius) with bottom kick bend!
    const pipeZ = w / 2 - 0.18;
    const pipeX = faceX - side * 0.08;
    const drainpipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, h - 0.42, 8), drainpipeMat);
    drainpipe.position.set(pipeX, (h - 0.42) / 2 + 0.42, pipeZ);
    hg.add(drainpipe);
    // Wall clamp rings
    for (const cy of [2.5, 5.8, 9.2]) {
      if (cy < h - 0.4) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.06, 8), ironMat);
        ring.position.set(pipeX, cy, pipeZ);
        hg.add(ring);
      }
    }
    // Bottom kick bend spout toward sidewalk
    const kick = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.054, 0.36, 8), drainpipeMat);
    kick.position.set(pipeX - side * 0.08, 0.30, pipeZ);
    kick.rotation.z = side * 0.56;
    hg.add(kick);

    // === RECESSED PANELED & GLAZED WOODEN DOOR (refined trim & inset panels!) ===
    const doorZ = -w * 0.24;
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.40, 1.40), trimMat);
    doorFrame.position.set(faceX - side * 0.02, 1.24, doorZ);
    addSoftOutline(doorFrame, 1.022);
    hg.add(doorFrame);
    const doorStep = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 1.52), plinthMat);
    doorStep.position.set(faceX - side * 0.16, 0.16, doorZ);
    hg.add(doorStep);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.18, 1.12), doorMat);
    doorLeaf.position.set(faceX - side * 0.09, 1.18, doorZ);
    hg.add(doorLeaf);
    // Twin lower inset wooden panels with subtle dark inner reveal
    for (const pz of [-0.24, 0.24]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.64, 0.38), doorPanelMat);
      panel.position.set(faceX - side * 0.13, 0.68, doorZ + pz);
      hg.add(panel);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.48, 0.26), doorMat);
      inner.position.set(faceX - side * 0.145, 0.68, doorZ + pz);
      hg.add(inner);
    }
    // Upper glazed pane + thinner crisp cross mullions
    const dGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.80, 0.76), doorGlassMat);
    dGlass.position.set(faceX - side * 0.125, 1.66, doorZ);
    hg.add(dGlass);
    const dMullV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.80, 0.028), trimMat);
    dMullV.position.set(faceX - side * 0.148, 1.66, doorZ);
    hg.add(dMullV);
    const dMullH = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.028, 0.76), trimMat);
    dMullH.position.set(faceX - side * 0.148, 1.66, doorZ);
    hg.add(dMullH);
    // Brass doorknob
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), brassMat);
    knob.position.set(faceX - side * 0.185, 1.06, doorZ + 0.42);
    hg.add(knob);

    // === RECESSED MULLIONED SHOP WINDOW (dimmer on shaded side, 3D trim reveal!) ===
    const shopW = Math.min(2.25, w * 0.40);
    const shopZ = w * 0.19;
    const shopRecessMat = side > 0 ? shopGlassShadedMat : shopGlassMat;
    // Recessed glass pane set cleanly in front of wall face
    const shopGlass = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.66, shopW), shopRecessMat);
    shopGlass.position.set(faceX - side * 0.05, 1.56, shopZ);
    hg.add(shopGlass);
    // 4-sided protruding cream trim frame surrounding the recessed window opening
    const fBarThick = 0.14;
    const fDepth = 0.16;
    const fX = faceX - side * 0.08;
    const sTop = new THREE.Mesh(new THREE.BoxGeometry(fDepth, fBarThick, shopW + fBarThick * 2), trimMat);
    sTop.position.set(fX, 1.56 + 0.83 + fBarThick / 2, shopZ);
    addSoftOutline(sTop, 1.022);
    hg.add(sTop);
    const sSideL = new THREE.Mesh(new THREE.BoxGeometry(fDepth, 1.66, fBarThick), trimMat);
    sSideL.position.set(fX, 1.56, shopZ - shopW / 2 - fBarThick / 2);
    addSoftOutline(sSideL, 1.022);
    hg.add(sSideL);
    const sSideR = new THREE.Mesh(new THREE.BoxGeometry(fDepth, 1.66, fBarThick), trimMat);
    sSideR.position.set(fX, 1.56, shopZ + shopW / 2 + fBarThick / 2);
    addSoftOutline(sSideR, 1.022);
    hg.add(sSideR);
    // Crisp dark thin cross mullions directly in front of glass
    const sMulV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.66, 0.042), ironMat);
    sMulV.position.set(faceX - side * 0.09, 1.56, shopZ);
    hg.add(sMulV);
    const sMulH = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.042, shopW), ironMat);
    sMulH.position.set(faceX - side * 0.09, 1.88, shopZ);
    hg.add(sMulH);
    const sSill = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, shopW + 0.36), trimMat);
    sSill.position.set(faceX - side * 0.11, 0.66, shopZ);
    addSoftOutline(sSill, 1.022);
    hg.add(sSill);

    // === CREAM / STRIPED CANVAS AWNING WITH SCALLOPED VALANCE ===
    if (Math.abs(seed) % 2 === 0) {
      const awW = shopW + 0.55;
      const awTop = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.07, awW), awningTopMats[pIdx]);
      awTop.position.set(faceX - side * 0.55, 2.74, shopZ);
      awTop.rotation.z = side * 0.42;
      addSoftOutline(awTop, 1.022);
      hg.add(awTop);

      const valance = new THREE.Mesh(new THREE.PlaneGeometry(awW, 0.40), awningValanceMats[pIdx]);
      valance.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      valance.position.set(faceX - side * 1.11, 2.34, shopZ);
      hg.add(valance);

      // Subtle shadow strip cast on the ground-floor wall right beneath the awning
      const awShadow = new THREE.Mesh(new THREE.PlaneGeometry(awW, 0.56), aoStripMat);
      awShadow.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      awShadow.rotation.z = -Math.PI / 2;
      awShadow.position.set(faceX - side * 0.035, 2.66, shopZ);
      hg.add(awShadow);
    }

    // === SWEDISH FLAG PROJECTED OUT FROM WALL (clear of window panes!) ===
    if (Math.abs(seed) % 4 === 1) {
      // Dark wrought-iron mount bracket on wall
      const mount = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.14), ironMat);
      mount.position.set(faceX - side * 0.05, 4.95, 0);
      hg.add(mount);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.034, 1.55, 8), poleWoodMat);
      pole.position.set(faceX - side * 0.65, 5.42, 0);
      pole.rotation.z = side * 0.92;
      hg.add(pole);

      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), brassMat);
      finial.position.set(faceX - side * 1.25, 5.90, 0);
      hg.add(finial);

      const flag = new THREE.Mesh(sharedFlagGeo, flagMat);
      flag.position.set(faceX - side * 1.05, 5.40, 0);
      flag.rotation.y = side * 0.35;
      flag.rotation.z = side * 0.22;
      flag.scale.set(side > 0 ? -0.65 : 0.65, 0.65, 0.65);
      flag.userData.phase = seed * 1.3;
      flags.push(flag);
      hg.add(flag);
    }

    // === ORNATE WALL-BRACKET LANTERN (prominent on left foreground & alternating right houses) ===
    if (forceHeroCafe || Math.abs(seed) % 2 === 0 || (side < 0 && Math.abs(seed) % 3 === 1)) {
      addWallLantern(hg, faceX, side, 4.15, -w * 0.02);
    }

    // === SIDEWALK CAFÉ BISTRO SET OR CLUSTERED POTTED PLANT ===
    const wantCafe = forceHeroCafe || Math.abs(seed) % 3 === 1 || (side < 0 && Math.abs(seed) % 3 !== 0);
    if (!wantCafe && Math.abs(seed) % 3 === 0) {
      const potX = faceX - side * 0.72;
      const potZ = -w * 0.02;
      const potAO = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.88), propAOMat);
      potAO.rotation.x = -Math.PI / 2;
      potAO.position.set(potX, 0.246, potZ);
      hg.add(potAO);
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 0.44, 10), potMat);
      pot.position.set(potX, 0.34, potZ);
      hg.add(pot);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.29, 0.09, 10), potMat);
      rim.position.set(potX, 0.54, potZ);
      hg.add(rim);

      const leafSpecs: [number, number, number, number, THREE.Material][] = [
        [0, 0.80, 0, 0.25, bushMat],
        [-side * 0.16, 0.76, 0.14, 0.19, bushLightMat],
        [side * 0.15, 0.78, -0.13, 0.18, bushDarkMat],
        [-side * 0.06, 0.96, -0.06, 0.17, bushLightMat],
        [side * 0.08, 0.92, 0.12, 0.15, bushMat],
      ];
      for (const [lx, ly, lz, lr, lm] of leafSpecs) {
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(lr, 0), lm);
        leaf.position.set(potX + lx, ly, potZ + lz);
        leaf.rotation.set(lx * 4, lz * 5, lr * 3);
        addSoftOutline(leaf, 1.045);
        hg.add(leaf);
      }
    } else if (wantCafe) {
      const tableX = faceX - side * 1.15;
      const tableZ = shopZ;
      const tableAO = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 2.25), propAOMat);
      tableAO.rotation.x = -Math.PI / 2;
      tableAO.position.set(tableX, 0.246, tableZ);
      hg.add(tableAO);
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.05, 14), woodMat);
      table.position.set(tableX, 0.88, tableZ);
      addSoftOutline(table, 1.03);
      hg.add(table);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.095, 0.76, 8), ironMat);
      leg.position.set(tableX, 0.49, tableZ);
      hg.add(leg);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.085, 8), cupMat);
      cup.position.set(tableX - side * 0.12, 0.95, tableZ + 0.08);
      hg.add(cup);

      for (const dir of [-1, 1]) {
        const cz = tableZ + dir * 0.74;
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.42), woodMat);
        seat.position.set(tableX, 0.55, cz);
        hg.add(seat);
        // Slatted bistro backrest (2 iron uprights + 3 slim wooden slats)
        for (const ox of [-0.17, 0.17]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.50, 6), ironMat);
          post.position.set(tableX + ox, 0.80, cz + dir * 0.19);
          hg.add(post);
        }
        for (const sy of [0.74, 0.86, 0.98]) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.055, 0.03), woodMat);
          slat.position.set(tableX, sy, cz + dir * 0.19);
          hg.add(slat);
        }
        for (const lx of [-0.16, 0.16]) {
          for (const lz of [-0.16, 0.16]) {
            const cLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.44, 6), ironMat);
            cLeg.position.set(tableX + lx, 0.33, cz + lz);
            hg.add(cLeg);
          }
        }
      }
    }

    return hg;
  }

  function buildChunk(idx: number): THREE.Group {
    const cg = new THREE.Group();

    // Cobblestone road (centre tram rails removed to match concept art!)
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, CHUNK_LENGTH, 6, 6),
      cobbleMat
    );
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    cg.add(road);

    // Sidewalks, raised granite curbs (0.30m tall with top highlight), & contact-AO strips
    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.28, CHUNK_LENGTH), sidewalkMat);
      sw.position.set(side * (ROAD_HALF_WIDTH + 2.2), 0.10, 0);
      sw.receiveShadow = true;
      cg.add(sw);

      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.30, CHUNK_LENGTH), curbMat);
      curb.position.set(side * ROAD_HALF_WIDTH, 0.13, 0);
      cg.add(curb);
      const curbTop = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, CHUNK_LENGTH), curbTopMat);
      curbTop.position.set(side * ROAD_HALF_WIDTH, 0.29, 0);
      cg.add(curbTop);

      // Wall-to-sidewalk contact AO
      const wallAO = new THREE.Mesh(new THREE.PlaneGeometry(1.05, CHUNK_LENGTH, 1, 6), aoStripMat);
      wallAO.rotation.x = -Math.PI / 2;
      if (side > 0) wallAO.rotation.z = Math.PI;
      wallAO.position.set(side * (ROAD_HALF_WIDTH + 2.55), 0.248, 0);
      cg.add(wallAO);

      // Curb-to-cobblestone contact AO
      const curbAO = new THREE.Mesh(new THREE.PlaneGeometry(0.65, CHUNK_LENGTH, 1, 6), aoStripMat);
      curbAO.rotation.x = -Math.PI / 2;
      if (side > 0) curbAO.rotation.z = Math.PI;
      curbAO.position.set(side * (ROAD_HALF_WIDTH - 0.42), 0.015, 0);
      cg.add(curbAO);
    }

    // White dashed lane dividers (3 per chunk, refined 60% width — hidden on title screen)
    for (const lx of [-LANE_WIDTH * 0.5, LANE_WIDTH * 0.5]) {
      for (const lz of [-6, 0, 6]) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.108, 2.35), laneLineMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(lx, 0.020, lz);
        laneDashes.push(dash);
        cg.add(dash);
      }
    }

    // Occasional freestanding black sidewalk lamppost every ~2 chunks
    if (idx % 2 === 0) {
      addStreetLamppost(cg, idx % 4 === 0 ? -1 : 1, -2.5);
    }

    // Three varied-width Gamla Stan townhouses per side per chunk (sums to CHUNK_LENGTH = 18)
    for (const side of [-1, 1]) {
      const pattern = WIDTH_PATTERNS[(idx + (side > 0 ? 1 : 0)) % WIDTH_PATTERNS.length];
      let zCursor = -CHUNK_LENGTH / 2;
      for (let h = 0; h < pattern.length; h++) {
        const w = pattern[h];
        const zCenter = zCursor + w / 2;
        zCursor += w;
        const seed = idx * 7 + h * 3 + (side > 0 ? 2 : 0);
        const stagger = (((idx * 7 + h * 2 + (side > 0 ? 1 : 0)) % 3) - 1) * 0.14;
        const forceHeroCafe = idx <= 3 && side < 0;
        const house = buildHouse(side, w, seed, forceHeroCafe);
        const hx = side * (ROAD_HALF_WIDTH + 6.2 + stagger);
        house.position.set(hx, 0, zCenter);
        cg.add(house);
        houseSlots.push({
          chunk: cg,
          procGroup: house,
          side,
          w,
          seed,
          forceHeroCafe,
          pIdx: Math.abs(seed) % HOUSE_MODEL_KEYS.length,
          x: hx,
          z: zCenter,
        });
      }
    }

    cg.traverse((o) => {
      if (o instanceof THREE.Mesh) o.frustumCulled = false;
    });
    const rightShadowMeshes: THREE.Mesh[] = [];
    cg.traverse((o) => {
      if (o instanceof THREE.Mesh && o.castShadow) {
        rightShadowMeshes.push(o);
      }
    });
    cg.userData.rightShadowMeshes = rightShadowMeshes;
    return cg;
  }

  function syncChunkShadowRange(ch: THREE.Group): void {
    const cast = ch.position.z > -64 && ch.position.z < 26;
    if (ch.userData.shadowActive === cast) return;
    ch.userData.shadowActive = cast;
    const list = ch.userData.rightShadowMeshes as THREE.Mesh[] | undefined;
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      list[i].castShadow = cast;
    }
  }

  for (let i = 0; i < NUM_CHUNKS; i++) {
    const ch = buildChunk(i);
    ch.position.z = 18 - i * CHUNK_LENGTH;
    syncChunkShadowRange(ch);
    chunks.push(ch);
    scene.add(ch);
  }

  // === GROUNDED NON-BENT STORKYRKAN + TOWN VISTA (light aerial perspective haze) ===
  const vista = new THREE.Group();
  const towerBrick = makeToon({ color: hazeMix('#c98666', 0.18), curved: false });
  const towerTrimMat = makeToon({ color: hazeMix('#f4ece0', 0.18), curved: false });
  const louverMat = makeToon({ color: hazeMix('#2b333d', 0.16), curved: false });
  const copperGreen = makeToon({ color: hazeMix('#4a9d82', 0.16), curved: false });
  const copperLight = makeToon({ color: hazeMix('#5eb89b', 0.14), curved: false });
  const goldCrossMat = makeToon({ color: hazeMix('#e8b842', 0.12), curved: false });
  const vistaRoofMat = makeToon({ color: hazeMix('#525864', 0.22), curved: false });

  // Slimmer, authentic Storkyrkan tower (wrapped in its own group so upgradeFromGLB swaps it cleanly!)
  const storkyrkanProc = new THREE.Group();
  vista.add(storkyrkanProc);
  const tower = new THREE.Mesh(new THREE.BoxGeometry(7.4, 42, 7.4), towerBrick);
  tower.position.set(0, 5, 0); // top at +26
  addSoftOutline(tower, 1.012, false);
  storkyrkanProc.add(tower);

  // Subtle vertical corner pilasters & warm cream cornice below copper belfry roof
  for (const sx of [-3.65, 3.65]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.55, 22, 0.55), towerTrimMat);
    pil.position.set(sx, 15.0, 3.65);
    storkyrkanProc.add(pil);
  }
  const towerCornice = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.85, 8.2), towerTrimMat);
  towerCornice.position.set(0, 25.8, 0);
  addSoftOutline(towerCornice, 1.012, false);
  storkyrkanProc.add(towerCornice);

  // Dark arched belfry louver openings beneath clock
  for (const lx of [-1.75, 1.75]) {
    const archRect = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.8, 0.24), louverMat);
    archRect.position.set(lx, 17.6, 3.74);
    storkyrkanProc.add(archRect);
    const archTop = new THREE.Mesh(new THREE.CylinderGeometry(0.725, 0.725, 0.24, 12), louverMat);
    archTop.rotation.x = Math.PI / 2;
    archTop.position.set(lx, 19.0, 3.74);
    storkyrkanProc.add(archTop);
  }
  // Subtle smaller clock face near belfry
  const clockTex = createStorkyrkanClockTexture();
  const clock = new THREE.Mesh(
    new THREE.CircleGeometry(1.45, 24),
    makeToon({ map: clockTex, color: hazeMix('#ffffff', 0.10), curved: false })
  );
  clock.position.set(0, 22.3, 3.8);
  storkyrkanProc.add(clock);

  // Ornate multi-tiered copper-green spire + lantern
  const belfry = new THREE.Mesh(new THREE.ConeGeometry(5.35, 5.4, 4), copperGreen);
  belfry.rotation.y = Math.PI / 4;
  belfry.position.set(0, 28.6, 0);
  addSoftOutline(belfry, 1.015, false);
  storkyrkanProc.add(belfry);

  const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 4.6, 8), copperGreen);
  lanternBase.position.set(0, 33.0, 0);
  storkyrkanProc.add(lanternBase);

  const lanternTrim = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.7, 0.45, 8), towerTrimMat);
  lanternTrim.position.set(0, 35.3, 0);
  storkyrkanProc.add(lanternTrim);

  const lanternTop = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 2.05, 4.0, 8), copperLight);
  lanternTop.position.set(0, 37.4, 0);
  storkyrkanProc.add(lanternTop);

  const needle = new THREE.Mesh(new THREE.ConeGeometry(1.6, 14.5, 8), copperLight);
  needle.position.set(0, 46.4, 0);
  storkyrkanProc.add(needle);

  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.4, 0.32), goldCrossMat);
  crossV.position.set(0, 54.2, 0);
  storkyrkanProc.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.32, 0.32), goldCrossMat);
  crossH.position.set(0, 54.7, 0);
  storkyrkanProc.add(crossH);

  // Secondary smaller copper spire left of centre (matches concept background!)
  const secTower = new THREE.Mesh(new THREE.BoxGeometry(4.4, 24, 4.4), makeToon({ color: hazeMix('#d6c6ac', 0.24), curved: false }));
  secTower.position.set(-14.5, 1.5, 8);
  vista.add(secTower);
  const secSpire = new THREE.Mesh(new THREE.ConeGeometry(2.2, 10.5, 6), makeToon({ color: hazeMix('#5ea68f', 0.24), curved: false }));
  secSpire.position.set(-14.5, 18.6, 8);
  vista.add(secSpire);

  // Closing curved row of 7 gabled Gamla Stan townhouses with pastel atmospheric haze
  const vistaColors = ['#d8946e', '#e4c27c', '#d08e7e', '#eadcb8', '#c8806c', '#e2b66e', '#d2a290'];
  for (let i = 0; i < 7; i++) {
    const vx = -26.0 + i * 8.4;
    const vh = 21.5 + (i % 3) * 4.0;
    const vz = -3 + Math.abs(i - 3) * -2.2;
    const hazeColorHex = hazeMix(vistaColors[i], 0.30);
    const upperF = Math.max(3, Math.floor((vh - 4.0) / 2.7));
    const vMat = makeToon({
      map: createFacadeTexture(new THREE.Color(hazeColorHex).getStyle(), upperF, 8.2, vh, i, i % 4),
      color: 0xffffff,
      curved: false,
    });
    const b = new THREE.Mesh(new THREE.BoxGeometry(8.2, vh, 6.2), vMat);
    b.position.set(vx, vh / 2 - 4, vz);
    addSoftOutline(b, 1.01, false);
    vista.add(b);

    // Pitched slate gable roof cap + small stepped accent on alternating houses
    const rCap = new THREE.Mesh(new THREE.ConeGeometry(5.6, 4.2, 4), vistaRoofMat);
    rCap.rotation.y = Math.PI / 4;
    rCap.position.set(vx, vh - 2.1, vz);
    vista.add(rCap);
    if (i % 2 === 1) {
      const gCap = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, 1.2), makeToon({ color: hazeColorHex, curved: false }));
      gCap.position.set(vx, vh - 2.6, vz + 2.6);
      vista.add(gCap);
    }
  }

  // Anchored neatly at the curve's visual vanishing point so spire crowns the street gap
  vista.position.set(-21.5, -4.3, -130);
  scene.add(vista);

  function setLaneLinesVisible(visible: boolean): void {
    for (const d of laneDashes) {
      d.visible = visible;
    }
  }

  let upgraded = false;
  function upgradeFromGLB(): void {
    if (upgraded) return;
    // Test first house model to confirm buildings.glb loaded successfully
    if (!cloneBuildingModel('House_Terracotta')) return;
    upgraded = true;

    // Clear procedural flag references (replaced with crisp GLB-mounted flags!)
    flags.length = 0;
    for (const ch of chunks) {
      ch.userData.rightShadowMeshes = [];
      ch.userData.shadowActive = undefined;
    }

    for (const slot of houseSlots) {
      const key = HOUSE_MODEL_KEYS[slot.pIdx];
      const model = cloneBuildingModel(key);
      if (!model) continue;

      slot.chunk.remove(slot.procGroup);

      // Scaled house mesh (6.0m canonical width -> flush on ROAD_HALF_WIDTH + 6.2 with zero seam cracks!)
      const zScale = slot.w / 6.0;
      const isThreeCol = key === 'House_Ochre' || key === 'House_Cream' || key === 'House_Mustard';
      const yaw = slot.side < 0 ? 0 : Math.PI;
      const flushX = slot.side * (ROAD_HALF_WIDTH + 6.2);
      model.position.set(flushX, 0, slot.z);
      model.rotation.y = yaw;
      model.scale.set(1, 1, zScale);
      const rightShadows = slot.chunk.userData.rightShadowMeshes as THREE.Mesh[];
      model.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.frustumCulled = false;
          if (slot.side < 0) {
            o.castShadow = false;
          } else if (o.castShadow) {
            rightShadows.push(o);
          }
        }
      });
      slot.chunk.add(model);

      // Non-scaled street props group sibling aligned to facade front face (+X = 3.10 in local house coords)
      const props = new THREE.Group();
      props.position.set(flushX, 0, slot.z);
      props.rotation.y = yaw;
      slot.chunk.add(props);

      // Ornate wrought-iron StreetLantern mounted on a solid masonry pier (never over a window or awning!)
      // 2-col houses have a 1.76m center pier at Z=0; 3-col houses have solid piers at Z=±0.94*zScale
      if (slot.forceHeroCafe || Math.abs(slot.seed) % 2 === 0 || (slot.side < 0 && Math.abs(slot.seed) % 3 === 1)) {
        const lantern = cloneBuildingModel('StreetLantern');
        if (lantern) {
          const lanternZ = isThreeCol ? 0.94 * zScale : 0;
          lantern.position.set(3.10, 4.22, lanternZ);
          lantern.scale.setScalar(1.14);
          props.add(lantern);
        }
      }

      // Fluttering Swedish flag mounted on a separate solid pier (lowered to clear top-right HUD pill!)
      if (Math.abs(slot.seed) % 4 === 1) {
        const flagZ = isThreeCol ? -0.94 * zScale : 2.56 * zScale;
        const mount = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.14), ironMat);
        mount.position.set(3.10, 4.65, flagZ);
        props.add(mount);

        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.034, 1.55, 8), poleWoodMat);
        pole.position.set(3.70, 5.12, flagZ);
        pole.rotation.z = -0.92;
        props.add(pole);

        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), brassMat);
        finial.position.set(4.30, 5.60, flagZ);
        props.add(finial);

        const flag = new THREE.Mesh(sharedFlagGeo, flagMat);
        flag.position.set(4.10, 5.10, flagZ);
        flag.rotation.y = -0.35;
        flag.rotation.z = -0.22;
        flag.scale.set(0.58, 0.58, 0.58);
        flag.userData.phase = slot.seed * 1.3;
        flags.push(flag);
        props.add(flag);
      }

      // Sidewalk CafeSet aligned directly under sculpted red-white striped awnings!
      const AWNING_CAFE_Z: Partial<Record<BuildingModelKey, number>> = {
        House_Ochre: 0.0,
        House_BrickRed: 0.88,
        House_Cream: -1.50,
        House_Salmon: -1.66,
      };
      const awningZ = AWNING_CAFE_Z[key];
      const wantCafe = slot.forceHeroCafe || Math.abs(slot.seed) % 3 === 1 || (slot.side < 0 && Math.abs(slot.seed) % 3 !== 0);
      if (awningZ !== undefined && wantCafe) {
        const cafeZ = awningZ * zScale;
        const cafe = cloneBuildingModel('CafeSet');
        if (cafe) {
          cafe.position.set(3.12 + 1.20, 0.24, cafeZ);
          props.add(cafe);
          const tableAO = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 2.25), propAOMat);
          tableAO.rotation.x = -Math.PI / 2;
          tableAO.position.set(3.12 + 1.20, 0.254, cafeZ);
          props.add(tableAO);
        }
      } else if (awningZ === undefined || Math.abs(slot.seed) % 3 === 0) {
        const potX = 3.12 + 0.80;
        const potZ = 0.46 * zScale;
        const potAO = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.88), propAOMat);
        potAO.rotation.x = -Math.PI / 2;
        potAO.position.set(potX, 0.254, potZ);
        props.add(potAO);
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.18, 0.44, 10), potMat);
        pot.position.set(potX, 0.34, potZ);
        props.add(pot);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.29, 0.09, 10), potMat);
        rim.position.set(potX, 0.54, potZ);
        props.add(rim);
        const leafSpecs: [number, number, number, number, THREE.Material][] = [
          [0, 0.80, 0, 0.25, bushMat],
          [0.16, 0.76, 0.14, 0.19, bushLightMat],
          [-0.15, 0.78, -0.13, 0.18, bushDarkMat],
          [0.06, 0.96, -0.06, 0.17, bushLightMat],
          [-0.08, 0.92, 0.12, 0.15, bushMat],
          [0.13, 0.89, -0.09, 0.14, bushLightMat],
        ];
        for (const [lx, ly, lz, lr, lm] of leafSpecs) {
          const leaf = new THREE.Mesh(new THREE.SphereGeometry(lr, 14, 10), lm);
          leaf.position.set(potX + lx, ly, potZ + lz);
          leaf.rotation.set(lx * 4, lz * 5, lr * 3);
          addSoftOutline(leaf, 1.045);
          props.add(leaf);
        }
      }
      props.traverse((o) => {
        if (o instanceof THREE.Mesh) o.frustumCulled = false;
      });
    }

    // Upgrade Storkyrkan cathedral tower with Blender GLB (non-bent!)
    const towerGLB = cloneBuildingModel('StorkyrkanTower');
    if (towerGLB) {
      storkyrkanProc.visible = false;
      towerGLB.position.set(0, -4.0, 0);
      vista.add(towerGLB);
    }

    for (const ch of chunks) {
      syncChunkShadowRange(ch);
    }
  }

  function reset(): void {
    for (let i = 0; i < chunks.length; i++) {
      chunks[i].position.z = 18 - i * CHUNK_LENGTH;
      syncChunkShadowRange(chunks[i]);
    }
  }

  function update(dt: number, speed: number, time: number): void {
    const totalLen = NUM_CHUNKS * CHUNK_LENGTH;
    for (const ch of chunks) {
      ch.position.z += speed * dt;
      if (ch.position.z > 28) {
        ch.position.z -= totalLen;
      }
      syncChunkShadowRange(ch);
    }

    // Gentle Swedish flag flutter
    for (const fl of flags) {
      fl.rotation.y = Math.sin(time * 4.2 + (fl.userData.phase as number)) * 0.18;
    }
  }

  return { chunks, flags, clouds, vista, setLaneLinesVisible, upgradeFromGLB, update, reset };
}
