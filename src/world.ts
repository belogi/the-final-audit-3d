import * as THREE from 'three';
import { CHUNK_LENGTH, LANE_WIDTH, NUM_CHUNKS, ROAD_HALF_WIDTH } from './types';
import {
  addOutline,
  applyWorldCurve,
  createAwningTexture,
  createCobbleTexture,
  createFacadeTexture,
  createPaverTexture,
  createStorkyrkanClockTexture,
  createStuccoTexture,
  createSwedishFlagTexture,
  makeToon,
} from './toon';

const BUILDING_PALETTES = [
  { wall: '#f2a93b', roof: '#5b5f66', awning: '#b91c1c' },
  { wall: '#d9643f', roof: '#8c3b2b', awning: '#1e3a8a' },
  { wall: '#f4dca0', roof: '#5b5f66', awning: '#065f46' },
  { wall: '#c94a3c', roof: '#4a4f57', awning: '#b45309' },
  { wall: '#e9b949', roof: '#8c3b2b', awning: '#991b1b' },
  { wall: '#e3896a', roof: '#5b5f66', awning: '#1e3a8a' },
];

export interface GamlaStanWorld {
  chunks: THREE.Group[];
  flags: THREE.Mesh[];
  clouds: THREE.Group[];
  ferry: THREE.Group;
  water: THREE.Mesh;
  vista: THREE.Group;
  update: (dt: number, speed: number, time: number, playerY: number) => void;
  reset: () => void;
}

export function createGamlaStanWorld(scene: THREE.Scene): GamlaStanWorld {
  // === SKY GRADIENT DOME (non-curved) ===
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 16;
  skyCanvas.height = 256;
  const sctx = skyCanvas.getContext('2d')!;
  const sg = sctx.createLinearGradient(0, 0, 0, 256);
  sg.addColorStop(0.0, '#2d82e0');
  sg.addColorStop(0.45, '#72bef9');
  sg.addColorStop(0.75, '#c7e7ff');
  sg.addColorStop(1.0, '#e8f5ff');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 16, 256);
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(260, 20, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  scene.add(skyDome);

  // === PUFFY CEL-SHADED CLOUDS (kept clear of the clock face!) ===
  const clouds: THREE.Group[] = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const cloudShadeMat = new THREE.MeshBasicMaterial({ color: 0xdcf0ff, fog: false });
  function makeCloud(scale: number): THREE.Group {
    const cg = new THREE.Group();
    const parts: [number, number, number, number][] = [
      [-2.2, -0.1, 0, 1.8],
      [0, 0.7, 0.2, 2.4],
      [2.4, 0.05, -0.1, 1.9],
      [0.9, -0.45, 0.4, 1.5],
      [-1.0, -0.5, 0.3, 1.4],
    ];
    for (const [x, y, z, r] of parts) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
      m.position.set(x, y, z);
      cg.add(m);
    }
    const base = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 8), cloudShadeMat);
    base.scale.set(1.8, 0.28, 0.7);
    base.position.y = -1.1;
    cg.add(base);
    cg.scale.setScalar(scale);
    return cg;
  }
  const cloudPositions: [number, number, number, number][] = [
    [-38, 36, -125, 2.5],
    [42, 42, -138, 2.8],
    [-52, 46, -150, 2.0],
    [30, 30, -120, 1.6],
    [68, 38, -132, 2.3],
    [-64, 32, -118, 2.1],
  ];
  for (const [x, y, z, s] of cloudPositions) {
    const cl = makeCloud(s);
    cl.position.set(x, y, z);
    clouds.push(cl);
    scene.add(cl);
  }

  // === SHARED MATERIALS ===
  const cobbleTex = createCobbleTexture();
  const cobbleMat = makeToon({ map: cobbleTex, color: 0xffffff });
  const paverTex = createPaverTexture();
  const sidewalkMat = makeToon({ map: paverTex, color: 0xffffff });
  const curbMat = makeToon({ color: 0x8f8578 });
  const laneLineMat = makeToon({ color: 0xfefefe, emissive: 0xffffff, emissiveIntensity: 0.1 });
  const railMat = makeToon({ color: 0x6b7380 });
  const trimMat = makeToon({ color: 0xfefcf5 });
  const glassMat = makeToon({ color: 0x6ca8cf });
  const doorMat = makeToon({ color: 0x6b3e24 });
  const ironMat = makeToon({ color: 0x262b30 });
  const drainpipeMat = makeToon({ color: 0x3a4048 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xfff2b2 });
  const flagTex = createSwedishFlagTexture();
  const flagMat = makeToon({ map: flagTex, color: 0xffffff, side: THREE.DoubleSide });
  const woodMat = makeToon({ color: 0x8f5b32 });
  const bushMat = makeToon({ color: 0x3b8c4e });
  const potMat = makeToon({ color: 0xb4532a });

  // Soft contact-AO gradient strip (opaque dark edge -> transparent) to ground walls & curbs!
  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = 64;
  aoCanvas.height = 8;
  const aoCtx = aoCanvas.getContext('2d')!;
  const aoGrad = aoCtx.createLinearGradient(0, 0, 64, 0);
  aoGrad.addColorStop(0, 'rgba(32, 20, 12, 0.34)');
  aoGrad.addColorStop(0.45, 'rgba(32, 20, 12, 0.14)');
  aoGrad.addColorStop(1, 'rgba(32, 20, 12, 0.0)');
  aoCtx.fillStyle = aoGrad;
  aoCtx.fillRect(0, 0, 64, 8);
  const aoTex = new THREE.CanvasTexture(aoCanvas);
  aoTex.colorSpace = THREE.SRGBColorSpace;
  const aoStripMat = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    depthWrite: false,
  });
  applyWorldCurve(aoStripMat, 'curvedAO');

  const stuccoMats = BUILDING_PALETTES.map((p) => makeToon({ map: createStuccoTexture(p.wall), color: 0xffffff }));
  const facadeMatCache = new Map<string, THREE.MeshToonMaterial>();
  function getFacadeMat(pIdx: number, floors: number, widthM: number, heightM: number): THREE.MeshToonMaterial {
    const key = `${pIdx}_${floors}`;
    let mat = facadeMatCache.get(key);
    if (!mat) {
      mat = makeToon({
        map: createFacadeTexture(BUILDING_PALETTES[pIdx].wall, floors, widthM, heightM),
        color: 0xffffff,
      });
      facadeMatCache.set(key, mat);
    }
    return mat;
  }
  const roofMats = BUILDING_PALETTES.map((p) => makeToon({ color: p.roof }));
  const awningMats = BUILDING_PALETTES.map((p) => makeToon({ map: createAwningTexture(p.awning), color: 0xffffff, side: THREE.DoubleSide }));

  const flags: THREE.Mesh[] = [];
  const chunks: THREE.Group[] = [];

  function buildHouse(side: number, seed: number): THREE.Group {
    const hg = new THREE.Group();
    const pIdx = Math.abs(seed) % BUILDING_PALETTES.length;
    const w = CHUNK_LENGTH * 0.49;
    const floors = Math.abs(seed) % 3 === 0 ? 2 : 3;
    const h = floors === 3 ? 11.6 : 9.2;
    const depth = 6.2;

    // Main facade block with 3×2/3×3 window facade texture facing the street
    const facadeMat = getFacadeMat(pIdx, floors, w, h);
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
    wall.castShadow = true;
    addOutline(wall, 1.015);
    hg.add(wall);

    // Warm stone ground-floor base band
    const base = new THREE.Mesh(new THREE.BoxGeometry(depth + 0.16, 2.75, w + 0.04), makeToon({ color: 0xe7dec8 }));
    base.position.set(0, 1.375, 0);
    base.receiveShadow = true;
    hg.add(base);

    // Sloped terracotta/slate roof + stepped gable silhouette along street edge
    const roof = new THREE.Mesh(new THREE.BoxGeometry(depth + 0.4, 2.4, w + 0.12), roofMats[pIdx]);
    roof.position.set(side * 0.15, h + 1.15, 0);
    addOutline(roof, 1.02);
    hg.add(roof);

    // Iconic Gamla Stan stepped gable facing the road!
    const faceX = -side * (depth / 2 + 0.08);
    const steps = 4;
    for (let st = 0; st < steps; st++) {
      const sw = w * (0.9 - st * 0.2);
      const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, sw), stuccoMats[pIdx]);
      stepMesh.position.set(faceX + side * 0.18, h + 0.36 + st * 0.68, 0);
      addOutline(stepMesh, 1.04);
      hg.add(stepMesh);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.14, sw + 0.14), trimMat);
      cap.position.set(faceX + side * 0.18, h + 0.74 + st * 0.68, 0);
      hg.add(cap);
    }

    // Drainpipe running vertically along front corner edge
    const drainpipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, h, 8), drainpipeMat);
    drainpipe.position.set(faceX - side * 0.12, h / 2, w / 2 - 0.2);
    hg.add(drainpipe);

    // Ground-floor wooden door + café shop window
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.05, 1.05), doorMat);
    door.position.set(faceX, 1.025, -w * 0.26);
    hg.add(door);

    const shopWin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.45, 1.9), glassMat);
    shopWin.position.set(faceX, 1.35, w * 0.2);
    hg.add(shopWin);
    const shopTrim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.68, 2.15), trimMat);
    shopTrim.position.set(faceX, 1.35, w * 0.2);
    hg.add(shopTrim);
    // Shop window white mullions & diagonal glass sheen
    const smv = new THREE.Mesh(new THREE.BoxGeometry(0.23, 1.48, 0.08), trimMat);
    smv.position.set(faceX, 1.35, w * 0.2);
    hg.add(smv);
    const sheenMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28 });
    const sheen = new THREE.Mesh(new THREE.BoxGeometry(0.235, 1.3, 0.16), sheenMat);
    sheen.position.set(faceX, 1.35, w * 0.2 - 0.35);
    sheen.rotation.x = 0.35;
    hg.add(sheen);

    // Striped Café Awning over shop window
    if (Math.abs(seed) % 2 === 0) {
      const awning = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 2.55), awningMats[pIdx]);
      awning.position.set(faceX - side * 0.5, 2.42, w * 0.2);
      awning.rotation.z = side * 0.36;
      addOutline(awning, 1.05);
      hg.add(awning);
    }

    // Swedish flag on angled pole facing the camera!
    if (Math.abs(seed) % 2 === 1) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.9, 8), trimMat);
      pole.position.set(faceX - side * 0.75, 5.6, 0);
      pole.rotation.z = side * 0.92;
      hg.add(pole);

      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.86, 4, 1), flagMat);
      flag.position.set(faceX - side * 1.15, 5.45, 0);
      flag.rotation.y = 0;
      flag.rotation.z = side * 0.3;
      if (side > 0) flag.scale.x = -1;
      flag.userData.phase = seed * 1.3;
      flags.push(flag);
      hg.add(flag);
    }

    // Hanging wrought-iron street lantern on pier between doors (clamped cleanly below roof!)
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.07, 0.07), ironMat);
    bracket.position.set(faceX - side * 0.35, 3.25, 0);
    hg.add(bracket);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 6), ironMat);
    lanternCap.position.set(faceX - side * 0.68, 3.12, 0);
    hg.add(lanternCap);
    const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.32, 6), lampGlowMat);
    lanternGlass.position.set(faceX - side * 0.68, 2.88, 0);
    hg.add(lanternGlass);

    // Sidewalk café bistro table + 2 chairs or potted plant on alternating lots
    if (Math.abs(seed) % 3 === 0) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.34, 10), potMat);
      pot.position.set(faceX - side * 0.65, 0.17, -w * 0.04);
      hg.add(pot);
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), bushMat);
      bush.position.set(faceX - side * 0.65, 0.48, -w * 0.04);
      addOutline(bush, 1.07);
      hg.add(bush);
    } else if (Math.abs(seed) % 3 === 1) {
      const tableX = faceX - side * 0.88;
      const tableZ = w * 0.2;
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), woodMat);
      table.position.set(tableX, 0.72, tableZ);
      hg.add(table);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.72, 8), ironMat);
      leg.position.set(tableX, 0.36, tableZ);
      hg.add(leg);

      for (const dir of [-1, 1]) {
        const cz = tableZ + dir * 0.65;
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.4), woodMat);
        seat.position.set(tableX, 0.46, cz);
        hg.add(seat);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.4), woodMat);
        back.rotation.y = Math.PI / 2;
        back.position.set(tableX, 0.7, cz + dir * 0.175);
        hg.add(back);
        const cLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.46, 6), ironMat);
        cLeg.position.set(tableX, 0.23, cz);
        hg.add(cLeg);
      }
    }

    return hg;
  }

  function buildChunk(idx: number): THREE.Group {
    const cg = new THREE.Group();

    // Cobblestone road
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, CHUNK_LENGTH, 6, 6),
      cobbleMat
    );
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    cg.add(road);

    // Sidewalks, raised curbs & soft contact-AO grounding strips
    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.24, CHUNK_LENGTH), sidewalkMat);
      sw.position.set(side * (ROAD_HALF_WIDTH + 2.2), 0.08, 0);
      sw.receiveShadow = true;
      cg.add(sw);

      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, CHUNK_LENGTH), curbMat);
      curb.position.set(side * ROAD_HALF_WIDTH, 0.11, 0);
      cg.add(curb);

      // Wall-to-sidewalk ambient occlusion strip
      const wallAO = new THREE.Mesh(new THREE.PlaneGeometry(0.95, CHUNK_LENGTH, 1, 6), aoStripMat);
      wallAO.rotation.x = -Math.PI / 2;
      if (side > 0) wallAO.rotation.z = Math.PI;
      wallAO.position.set(side * (ROAD_HALF_WIDTH + 2.55), 0.205, 0);
      cg.add(wallAO);

      // Curb-to-cobblestone ambient occlusion strip
      const curbAO = new THREE.Mesh(new THREE.PlaneGeometry(0.55, CHUNK_LENGTH, 1, 6), aoStripMat);
      curbAO.rotation.x = -Math.PI / 2;
      if (side > 0) curbAO.rotation.z = Math.PI;
      curbAO.position.set(side * (ROAD_HALF_WIDTH - 0.38), 0.014, 0);
      cg.add(curbAO);
    }

    // White dashed lane dividers (3 per chunk)
    for (const lx of [-LANE_WIDTH * 0.5, LANE_WIDTH * 0.5]) {
      for (const lz of [-6, 0, 6]) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 2.4), laneLineMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(lx, 0.016, lz);
        cg.add(dash);
      }
    }

    // Subtle steel tram rails aligned in center lane only (-0.62 & +0.62 offset)
    for (const rx of [-0.62, 0.62]) {
      const rail = new THREE.Mesh(new THREE.PlaneGeometry(0.075, CHUNK_LENGTH), railMat);
      rail.rotation.x = -Math.PI / 2;
      rail.position.set(rx, 0.011, 0);
      cg.add(rail);
    }

    // Two stepped-gable Gamla Stan houses per side per chunk
    for (const side of [-1, 1]) {
      for (let h = 0; h < 2; h++) {
        const zOff = (h === 0 ? -CHUNK_LENGTH * 0.25 : CHUNK_LENGTH * 0.25);
        const house = buildHouse(side, idx * 5 + h * 2 + (side > 0 ? 1 : 0));
        house.position.set(side * (ROAD_HALF_WIDTH + 6.2), 0, zOff);
        cg.add(house);
      }
    }

    return cg;
  }

  for (let i = 0; i < NUM_CHUNKS; i++) {
    const ch = buildChunk(i);
    ch.position.z = 18 - i * CHUNK_LENGTH;
    chunks.push(ch);
    scene.add(ch);
  }

  // === GROUNDED NON-BENT STORKYRKAN SPIRE VISTA (never drifts or floats!) ===
  const vista = new THREE.Group();
  const towerBrick = makeToon({ color: 0xca805e, curved: false });
  const copperGreen = makeToon({ color: 0x45a382, curved: false });
  const copperLight = makeToon({ color: 0x58bd99, curved: false });
  const goldCrossMat = makeToon({ color: 0xf4b928, curved: false });

  // Ground skirt buried 18m below zero so it NEVER hovers over open sky!
  const tower = new THREE.Mesh(new THREE.BoxGeometry(10.5, 42, 10.5), towerBrick);
  tower.position.set(0, 3, 0); // bottom at y = -18, top at y = +24
  addOutline(tower, 1.02, false);
  vista.add(tower);

  // Clock face centered cleanly near top of brick tower
  const clockTex = createStorkyrkanClockTexture();
  const clock = new THREE.Mesh(
    new THREE.CircleGeometry(2.6, 24),
    makeToon({ map: clockTex, color: 0xffffff, curved: false })
  );
  clock.position.set(0, 18.8, 5.4);
  vista.add(clock);

  // Green copper belfry roof
  const belfry = new THREE.Mesh(new THREE.ConeGeometry(7.2, 5.2, 4), copperGreen);
  belfry.rotation.y = Math.PI / 4;
  belfry.position.set(0, 26.5, 0);
  addOutline(belfry, 1.02, false);
  vista.add(belfry);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 5.5, 8), copperGreen);
  lantern.position.set(0, 30.5, 0);
  addOutline(lantern, 1.03, false);
  vista.add(lantern);

  // Tall Storkyrkan needle spire (scaled cleanly to sit below x1 badge!)
  const needle = new THREE.Mesh(new THREE.ConeGeometry(2.5, 13.5, 8), copperLight);
  needle.position.set(0, 39.5, 0);
  addOutline(needle, 1.03, false);
  vista.add(needle);

  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.8, 0.42), goldCrossMat);
  crossV.position.set(0, 47.4, 0);
  vista.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.42, 0.42), goldCrossMat);
  crossH.position.set(0, 47.9, 0);
  vista.add(crossH);

  // Flanking pastel skyline gables buried below horizon
  const skylineColors = [0xe8b552, 0xcf7255, 0x9bb29a, 0xd8a89f];
  [-18, -11, 11, 18].forEach((bx, idx) => {
    const bh = 28 + (idx % 2) * 5;
    const b = new THREE.Mesh(
      new THREE.BoxGeometry(9.5, bh, 8),
      makeToon({ color: skylineColors[idx], curved: false })
    );
    b.position.set(bx, bh / 2 - 18, 2);
    addOutline(b, 1.02, false);
    vista.add(b);
  });

  // Anchored neatly at the curve's visual vanishing point so it sits right inside the open sky gap!
  vista.position.set(-14.5, -9.2, -130);
  scene.add(vista);

  // === RIDDARFJÄRDEN WATER & FERRY (Visible during Rooftop Jetpack flight!) ===
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 260),
    makeToon({ color: 0x3b8ec7, curved: false, emissive: 0x164e63, emissiveIntensity: 0.15 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(62, -1.8, -60);
  scene.add(water);

  const ferry = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.6, 13), makeToon({ color: 0xf8fafc, curved: false }));
  addOutline(hull, 1.04, false);
  ferry.add(hull);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.4, 8.5), makeToon({ color: 0xfefce8, curved: false }));
  deck.position.set(0, 1.4, -0.5);
  ferry.add(deck);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.35, 13.1), makeToon({ color: 0x006aa7, curved: false }));
  stripe.position.y = 0.2;
  ferry.add(stripe);
  ferry.position.set(42, -1.0, -72);
  scene.add(ferry);

  function reset(): void {
    for (let i = 0; i < chunks.length; i++) {
      chunks[i].position.z = 18 - i * CHUNK_LENGTH;
    }
  }

  function update(dt: number, speed: number, time: number, playerY: number): void {
    const totalLen = NUM_CHUNKS * CHUNK_LENGTH;
    for (const ch of chunks) {
      ch.position.z += speed * dt;
      if (ch.position.z > 28) {
        ch.position.z -= totalLen;
      }
    }

    // Gentle Swedish flag flutter
    for (const fl of flags) {
      fl.rotation.y = Math.sin(time * 4.5 + (fl.userData.phase as number)) * 0.22;
    }

    // Water & ferry only visible during rooftop jetpack flight (keeps horizon clean on street)
    water.visible = playerY > 3.5;
    ferry.visible = playerY > 3.5;
    // Ferry glides smoothly across Riddarfjärden
    ferry.position.z += dt * (playerY > 3 ? 6 : 2.5);
    if (ferry.position.z > -15) ferry.position.z = -125;
  }

  return { chunks, flags, clouds, ferry, water, vista, update, reset };
}
