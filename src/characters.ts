import * as THREE from 'three';
import {
  type CharacterConfig,
  OUTFIT_COLORS,
  SKIN_COLORS,
  HAIR_COLORS,
} from './types';
import {
  addOutline,
  createClipboardTexture,
  createSkatteverketBackTexture,
  makeToon,
} from './toon';
import { cloneCharacterPart } from './assets';

export interface RunnerRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  hairGroup: THREE.Group;
  facialHairGroup: THREE.Group;
  tieTail: THREE.Mesh;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  briefcase: THREE.Group;
  jetpack: THREE.Group;
  hoverboard: THREE.Group;
  magnetAura: THREE.Group;
  applyConfig: (cfg: CharacterConfig) => void;
  upgradeFromGLB: () => void;
  animate: (t: number, mode: 'run' | 'jump' | 'slide' | 'idle' | 'jetpack' | 'hero' | 'heroLunge', speedFactor?: number) => void;
}

export interface OfficerRig {
  root: THREE.Group;
  body: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  upgradeFromGLB: () => void;
  animate: (t: number, mode: 'chase' | 'shake' | 'caught') => void;
}

function makeRoundedTorsoGeometry(
  topR: number,
  midR: number,
  botR: number,
  height: number,
  scaleZ = 0.72
): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(botR * 0.92, height * 0.04),
    new THREE.Vector2(botR, height * 0.22),
    new THREE.Vector2(midR, height * 0.56),
    new THREE.Vector2(topR, height * 0.88),
    new THREE.Vector2(topR * 0.68, height * 0.98),
    new THREE.Vector2(0.001, height),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.scale(1, 1, scaleZ);
  geo.computeVertexNormals();
  return geo;
}

function makeDressSkirtGeometry(topR: number, botR: number, height: number): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(botR, height * 0.04),
    new THREE.Vector2(botR * 0.94, height * 0.35),
    new THREE.Vector2(topR * 1.15, height * 0.78),
    new THREE.Vector2(topR, height),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.scale(1, 1, 0.82);
  geo.computeVertexNormals();
  return geo;
}

function makeBriefcase(curved: boolean): THREE.Group {
  const g = new THREE.Group();
  const leatherMat = makeToon({ color: 0x8d5228, curved });
  const darkMat = makeToon({ color: 0x5c3214, curved });
  const goldMat = makeToon({ color: 0xf4b928, curved });

  // Main body
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.30, 0.12), leatherMat);
  box.castShadow = true;
  addOutline(box, 1.055, curved);
  g.add(box);

  // Flap ridge
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.07, 0.13), darkMat);
  flap.position.y = 0.08;
  g.add(flap);

  // Rounded corner bumpers
  const cornerGeo = new THREE.SphereGeometry(0.035, 8, 6);
  for (const sx of [-0.19, 0.19]) {
    for (const sy of [-0.13, 0.13]) {
      const c = new THREE.Mesh(cornerGeo, darkMat);
      c.position.set(sx, sy, 0);
      g.add(c);
    }
  }

  // Gold clasps
  for (const sx of [-0.1, 0.1]) {
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.145), goldMat);
    clasp.position.set(sx, 0.06, 0);
    g.add(clasp);
  }

  // Curved handle
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.016, 8, 12, Math.PI), darkMat);
  handle.position.y = 0.15;
  addOutline(handle, 1.15, curved);
  g.add(handle);

  return g;
}

function makeJetpack(curved: boolean): THREE.Group {
  const g = new THREE.Group();
  const redMat = makeToon({ color: 0xdc2626, curved });
  const goldMat = makeToon({ color: 0xfacc15, curved });
  const steelMat = makeToon({ color: 0x475569, curved });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd54f });
  const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.12), goldMat);
  addOutline(bridge, 1.07, curved);
  g.add(bridge);

  for (const sx of [-0.15, 0.15]) {
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.34, 8, 14), redMat);
    tank.position.set(sx, 0, -0.04);
    addOutline(tank, 1.06, curved);
    g.add(tank);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.055, 14), goldMat);
    band.position.set(sx, 0.04, -0.04);
    g.add(band);

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.1, 12), steelMat);
    nozzle.position.set(sx, -0.27, -0.04);
    addOutline(nozzle, 1.07, curved);
    g.add(nozzle);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.42, 10), flameMat);
    flame.rotation.x = Math.PI;
    flame.position.set(sx, -0.52, -0.04);
    flame.name = 'jetFlame';
    g.add(flame);

    const core = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.26, 8), flameCoreMat);
    core.rotation.x = Math.PI;
    core.position.set(sx, -0.45, -0.04);
    core.name = 'jetFlame';
    g.add(core);
  }

  return g;
}

function makeHoverboard(curved: boolean): THREE.Group {
  const g = new THREE.Group();
  const baseMat = makeToon({ color: 0xfacc15, curved });
  const deckMat = makeToon({ color: 0xef4444, curved });
  const trimMat = makeToon({ color: 0x0f2d5e, curved });

  const board = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.72, 8, 16), baseMat);
  board.rotation.x = Math.PI / 2;
  board.scale.set(1, 1, 0.24);
  board.castShadow = true;
  addOutline(board, 1.055, curved);
  g.add(board);

  const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.56, 6, 12), deckMat);
  grip.rotation.x = Math.PI / 2;
  grip.scale.set(1, 1, 0.2);
  grip.position.y = 0.045;
  g.add(grip);

  // Subtle glow ring under hoverboard
  const glow = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.48, 24),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = -0.06;
  g.add(glow);

  // Tiny thruster dots
  for (const sx of [-0.14, 0.14]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10), trimMat);
    pod.position.set(sx, -0.03, 0.35);
    g.add(pod);
  }

  return g;
}

function makeMagnetAura(): THREE.Group {
  const g = new THREE.Group();
  const ringMat1 = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.65, side: THREE.DoubleSide });
  const ringMat2 = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55, side: THREE.DoubleSide });

  const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.024, 8, 32), ringMat1);
  r1.rotation.x = Math.PI / 2.4;
  r1.rotation.y = 0.3;
  g.add(r1);

  const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.02, 8, 32), ringMat2);
  r2.rotation.x = Math.PI / 2.1;
  r2.rotation.y = -0.45;
  g.add(r2);

  const sparkGeo = new THREE.OctahedronGeometry(0.055, 0);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const sp = new THREE.Mesh(sparkGeo, sparkMat);
    sp.position.set(Math.cos(a) * 0.72, (i % 2) * 0.25 - 0.1, Math.sin(a) * 0.72);
    sp.name = 'spark';
    g.add(sp);
  }
  return g;
}

function makeSneaker(upperColor: number, curved: boolean): THREE.Group {
  const g = new THREE.Group();
  const upperMat = makeToon({ color: upperColor, curved });
  const soleMat = makeToon({ color: 0xf8fafc, curved });

  // Rounded toe + heel
  const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.14, 6, 12), upperMat);
  shoe.rotation.x = Math.PI / 2;
  shoe.position.set(0, 0.025, 0.045);
  shoe.castShadow = true;
  addOutline(shoe, 1.08, curved);
  g.add(shoe);

  const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.084, 0.14, 6, 12), soleMat);
  sole.rotation.x = Math.PI / 2;
  sole.scale.set(1, 1, 0.32);
  sole.position.set(0, -0.022, 0.045);
  addOutline(sole, 1.06, curved);
  g.add(sole);

  return g;
}

export function createRunnerRig(initialCfg: CharacterConfig, curved = true): RunnerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Materials swapped live by applyConfig
  const outfitMat = makeToon({ color: 0x1e355e, curved });
  const outfitDarkMat = makeToon({ color: 0x12223d, curved });
  const accentMat = makeToon({ color: 0xd62839, curved });
  const skinMat = makeToon({ color: 0xf2c4a1, curved });
  const skinShadeMat = makeToon({ color: 0xd49a72, curved });
  const hairMat = makeToon({ color: 0xe6b84c, curved });
  const hairDarkMat = makeToon({ color: 0xb88b28, curved });
  const whiteMat = makeToon({ color: 0xffffff, curved });
  const beltMat = makeToon({ color: 0x262626, curved });
  const goldMat = makeToon({ color: 0xfacc15, curved });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const irisMat = new THREE.MeshBasicMaterial({ color: 0x2563eb });
  const mouthMat = new THREE.MeshBasicMaterial({ color: 0x6b1d1b });
  const shoeUpperMat = makeToon({ color: 0x27272a, curved });
  const leatherMat = makeToon({ color: 0x8d5228, curved });
  const leatherDarkMat = makeToon({ color: 0x5c3214, curved });

  const runnerMatBindings: Record<string, THREE.Material> = {
    mat_outfit: outfitMat,
    mat_outfit_dark: outfitDarkMat,
    mat_accent: accentMat,
    mat_skin: skinMat,
    mat_skin_shade: skinShadeMat,
    mat_hair: hairMat,
    mat_hair_dark: hairDarkMat,
    mat_white: whiteMat,
    mat_iris: irisMat,
    mat_dark: eyeMat,
    mat_mouth: mouthMat,
    mat_belt: beltMat,
    mat_shoe: shoeUpperMat,
    mat_leather: leatherMat,
    mat_leather_dark: leatherDarkMat,
    mat_gold: goldMat,
  };

  let currentCfg: CharacterConfig = { ...initialCfg };
  let isSculptedGLB = false;
  let glbSuitTorso: THREE.Group | null = null;
  let glbDressTorso: THREE.Group | null = null;
  let glbTieTail: THREE.Group | null = null;
  const glbLowerSleeves: THREE.Mesh[] = [];
  const glbCuffs: THREE.Object3D[] = [];
  const glbLegMeshes: THREE.Mesh[] = [];
  const glbTrouserHems: THREE.Object3D[] = [];

  // Hoverboard & Magnet Aura attached near root
  const hoverboard = makeHoverboard(curved);
  hoverboard.position.y = 0.08;
  hoverboard.visible = false;
  root.add(hoverboard);

  const magnetAura = makeMagnetAura();
  magnetAura.position.y = 0.95;
  magnetAura.visible = false;
  root.add(magnetAura);

  // === TORSO GROUP ===
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.78;
  body.add(torsoGroup);

  const suitTorso = new THREE.Mesh(makeRoundedTorsoGeometry(0.24, 0.20, 0.195, 0.56, 0.68), outfitMat);
  suitTorso.castShadow = true;
  addOutline(suitTorso, 1.045, curved);
  torsoGroup.add(suitTorso);

  // Suit hem/skirt flap below belt
  const suitHem = new THREE.Mesh(makeRoundedTorsoGeometry(0.198, 0.208, 0.215, 0.14, 0.68), outfitMat);
  suitHem.position.y = -0.09;
  addOutline(suitHem, 1.045, curved);
  torsoGroup.add(suitHem);

  // Dress skirt (toggled when outfitType === 'dress')
  const dressSkirt = new THREE.Mesh(makeDressSkirtGeometry(0.195, 0.31, 0.44), outfitMat);
  dressSkirt.position.y = -0.34;
  dressSkirt.castShadow = true;
  addOutline(dressSkirt, 1.045, curved);
  torsoGroup.add(dressSkirt);

  // Crisp belt / dress waist band
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.202, 0.202, 0.055, 18), beltMat);
  belt.scale.z = 0.72;
  belt.position.y = 0.04;
  torsoGroup.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.058, 0.03), goldMat);
  buckle.position.set(0, 0.04, 0.148);
  torsoGroup.add(buckle);

  // Front crisp white shirt V & collar rim visible all around neck
  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.025, 8, 16), whiteMat);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.y = 0.55;
  torsoGroup.add(collarRing);

  const shirtV = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.34, 4), whiteMat);
  shirtV.rotation.x = Math.PI;
  shirtV.rotation.y = Math.PI / 4;
  shirtV.scale.set(1.0, 1, 0.38);
  shirtV.position.set(0, 0.39, 0.142);
  torsoGroup.add(shirtV);

  // Tailored suit jacket notched lapels, pocket flaps & buttons framing the white shirt V
  const lapels = new THREE.Group();
  for (const sx of [-0.074, 0.074]) {
    const upperCollar = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.11, 0.022), outfitDarkMat);
    upperCollar.position.set(sx * 1.15, 0.50, 0.148);
    upperCollar.rotation.z = sx > 0 ? -0.46 : 0.46;
    lapels.add(upperCollar);

    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.25, 0.022), outfitDarkMat);
    lapel.position.set(sx, 0.36, 0.155);
    lapel.rotation.z = sx > 0 ? -0.30 : 0.30;
    lapels.add(lapel);

    const pocketFlap = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.030, 0.018), outfitDarkMat);
    pocketFlap.position.set(sx * 1.75, 0.125, 0.132);
    pocketFlap.rotation.y = sx > 0 ? 0.32 : -0.32;
    lapels.add(pocketFlap);
  }
  for (const by of [0.19, 0.12]) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.016, 10), outfitDarkMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(-0.036, by, 0.152);
    lapels.add(btn);
  }
  torsoGroup.add(lapels);

  // Front red tie
  const tieFrontGroup = new THREE.Group();
  const tieKnot = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), accentMat);
  tieKnot.position.set(0, 0.51, 0.175);
  tieFrontGroup.add(tieKnot);

  const tieBlade = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.32, 4), accentMat);
  tieBlade.rotation.x = Math.PI;
  tieBlade.rotation.y = Math.PI / 4;
  tieBlade.scale.set(1, 1, 0.35);
  tieBlade.position.set(0, 0.34, 0.178);
  tieFrontGroup.add(tieBlade);
  torsoGroup.add(tieFrontGroup);

  // Crisp subtle suit back vent line (visible during running!)
  const ventLine = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.32, 0.015), outfitDarkMat);
  ventLine.position.set(0, 0.18, -0.14);
  torsoGroup.add(ventLine);

  // Flowing crimson red tie tail as 3 chained ribbon segments streaming over the runner's right shoulder (-X)
  const tieSeg1Geo = new THREE.BoxGeometry(0.068, 0.016, 0.19);
  tieSeg1Geo.translate(0, 0, -0.095);
  const tieTail = new THREE.Mesh(tieSeg1Geo, accentMat);
  tieTail.position.set(-0.08, 0.55, -0.02);
  tieTail.rotation.set(0.32, 0.45, -0.14);
  addOutline(tieTail, 1.07, curved);

  const tieSeg2Geo = new THREE.BoxGeometry(0.076, 0.014, 0.19);
  tieSeg2Geo.translate(0, 0, -0.095);
  const tieSeg2 = new THREE.Mesh(tieSeg2Geo, accentMat);
  tieSeg2.name = 'tieSeg2';
  tieSeg2.position.set(0, 0, -0.17);
  addOutline(tieSeg2, 1.07, curved);
  tieTail.add(tieSeg2);

  const tieSeg3Geo = new THREE.ConeGeometry(0.052, 0.16, 4);
  tieSeg3Geo.rotateX(-Math.PI / 2);
  tieSeg3Geo.scale(1.05, 0.22, 1.0);
  tieSeg3Geo.translate(0, 0, -0.08);
  const tieSeg3 = new THREE.Mesh(tieSeg3Geo, accentMat);
  tieSeg3.name = 'tieSeg3';
  tieSeg3.position.set(0, 0, -0.17);
  addOutline(tieSeg3, 1.07, curved);
  tieSeg2.add(tieSeg3);

  torsoGroup.add(tieTail);

  // Jetpack mounted on back
  const jetpack = makeJetpack(curved);
  jetpack.position.set(0, 0.28, -0.22);
  jetpack.visible = false;
  torsoGroup.add(jetpack);

  // === NECK & HEAD ===
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.08, 0.13, 12), skinShadeMat);
  neck.position.set(0, 0.59, 0);
  torsoGroup.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.78, 0.01);
  head.scale.setScalar(0.97);
  torsoGroup.add(head);

  const faceBaseGroup = new THREE.Group();
  head.add(faceBaseGroup);
  let activeLashesGroup: THREE.Object3D | null = null;

  // Expressive Subway Surfers stylized head sphere (procedural fallback until Blender GLB upgrades it)
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.215, 20, 16), skinMat);
  skull.scale.set(0.96, 1.04, 0.96);
  skull.castShadow = true;
  addOutline(skull, 1.045, curved);
  faceBaseGroup.add(skull);

  // Ears clearly visible on both sides!
  for (const sx of [-0.205, 0.205]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), skinMat);
    ear.position.set(sx, -0.015, -0.01);
    ear.scale.set(0.6, 1, 0.8);
    addOutline(ear, 1.1, curved);
    faceBaseGroup.add(ear);
  }

  // Cute small nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), skinShadeMat);
  nose.position.set(0, -0.015, 0.212);
  faceBaseGroup.add(nose);

  // Eyes with white sclera, pupils & highlights
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lashesGroup = new THREE.Group();
  faceBaseGroup.add(lashesGroup);
  activeLashesGroup = lashesGroup;
  for (const sx of [-0.078, 0.078]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), scleraMat);
    sclera.position.set(sx, 0.035, 0.178);
    sclera.scale.set(0.9, 1.15, 0.5);
    faceBaseGroup.add(sclera);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), eyeMat);
    eye.position.set(sx, 0.035, 0.196);
    eye.scale.set(0.85, 1.2, 0.5);
    faceBaseGroup.add(eye);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), whiteMat);
    glint.position.set(sx + 0.008, 0.048, 0.212);
    faceBaseGroup.add(glint);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.055, 4, 8), hairDarkMat);
    brow.rotation.z = Math.PI / 2;
    brow.position.set(sx, 0.095, 0.19);
    faceBaseGroup.add(brow);

    const lash = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.009, 0.012), eyeMat);
    lash.position.set(sx + (sx > 0 ? 0.024 : -0.024), 0.065, 0.2);
    lash.rotation.z = sx > 0 ? 0.4 : -0.4;
    lashesGroup.add(lash);
  }

  // Confident smile arc
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.011, 6, 12, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0x7c2d12 })
  );
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.072, 0.188);
  faceBaseGroup.add(smile);

  // Modular hair & facial hair containers
  const hairGroup = new THREE.Group();
  head.add(hairGroup);
  const facialHairGroup = new THREE.Group();
  head.add(facialHairGroup);

  // === ARMS (Rounded Capsule upper + forearm + white cuff + hand!) ===
  function makeArm(side: number): { pivot: THREE.Group; forearm: THREE.Group; shoulder: THREE.Mesh; upper: THREE.Mesh; sleeve: THREE.Mesh; cuff: THREE.Mesh; handSlot: THREE.Group } {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.246, 0.49, 0);
    torsoGroup.add(pivot);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 10), outfitMat);
    addOutline(shoulder, 1.07, curved);
    pivot.add(shoulder);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.18, 6, 12), outfitMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    addOutline(upper, 1.07, curved);
    pivot.add(upper);

    const forearm = new THREE.Group();
    forearm.position.y = -0.26;
    pivot.add(forearm);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.17, 6, 12), outfitMat);
    sleeve.position.y = -0.12;
    sleeve.castShadow = true;
    addOutline(sleeve, 1.07, curved);
    forearm.add(sleeve);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.042, 10), whiteMat);
    cuff.position.y = -0.22;
    forearm.add(cuff);

    const handSlot = new THREE.Group();
    handSlot.position.y = -0.285;
    forearm.add(handSlot);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), skinMat);
    addOutline(hand, 1.09, curved);
    handSlot.add(hand);

    return { pivot, forearm, shoulder, upper, sleeve, cuff, handSlot };
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Briefcase in character's RIGHT hand (-X in +Z-facing space: screen-left on title, screen-right in chase!)
  const briefcase = makeBriefcase(curved);
  briefcase.position.set(-0.06, -0.45, 0.02);
  briefcase.rotation.y = Math.PI / 2;
  leftArm.forearm.add(briefcase);

  // === LEGS (Rounded Capsule thigh + knee joint + bent shin + sneaker) ===
  function makeLeg(side: number): { pivot: THREE.Group; shin: THREE.Group; upperMesh: THREE.Mesh; shinMesh: THREE.Mesh; kneeMesh: THREE.Mesh; shoeSlot: THREE.Group } {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.115, 0.72, 0);
    body.add(pivot);

    const upperMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.22, 6, 12), outfitMat);
    upperMesh.position.y = -0.18;
    upperMesh.castShadow = true;
    addOutline(upperMesh, 1.06, curved);
    pivot.add(upperMesh);

    const shin = new THREE.Group();
    shin.position.y = -0.36;
    pivot.add(shin);

    const kneeMesh = new THREE.Mesh(new THREE.SphereGeometry(0.074, 10, 8), outfitMat);
    shin.add(kneeMesh);

    const shinMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.22, 6, 12), outfitMat);
    shinMesh.position.y = -0.16;
    shinMesh.castShadow = true;
    addOutline(shinMesh, 1.06, curved);
    shin.add(shinMesh);

    const shoeSlot = new THREE.Group();
    shoeSlot.position.set(0, -0.31, 0.01);
    shin.add(shoeSlot);

    const shoe = makeSneaker(0x27272a, curved);
    shoeSlot.add(shoe);

    return { pivot, shin, upperMesh, shinMesh, kneeMesh, shoeSlot };
  }

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // === HAIR & FACIAL HAIR BUILDERS ===
  function rebuildHair(cfg: CharacterConfig): void {
    hairGroup.clear();
    const hs = cfg.hairStyle;

    const sculptedHair = cloneCharacterPart(`RunnerHair_${hs}`, runnerMatBindings, 1.032, curved, addOutline);
    if (sculptedHair) {
      hairGroup.add(sculptedHair);
      return;
    }

    if (hs === 'buzz') {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.222, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
        hairMat
      );
      cap.position.set(0, 0.025, -0.02);
      cap.rotation.x = -0.24;
      addOutline(cap, 1.045, curved);
      hairGroup.add(cap);
    } else if (hs === 'quiff') {
      // Clean cropped back & crown keeping forehead, brows & eyes completely clear!
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.226, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.46),
        hairMat
      );
      cap.position.set(0, 0.03, -0.025);
      cap.rotation.x = -0.28;
      addOutline(cap, 1.045, curved);
      hairGroup.add(cap);

      // Asymmetric swept quiff lifted & tilted back cleanly
      const lock1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.086, 0.17, 8, 14), hairMat);
      lock1.rotation.set(-0.38, 0.22, Math.PI / 2.2);
      lock1.position.set(0.01, 0.25, 0.055);
      addOutline(lock1, 1.06, curved);
      hairGroup.add(lock1);

      const lock2 = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), hairMat);
      lock2.scale.set(1.12, 0.92, 1.08);
      lock2.rotation.x = -0.35;
      lock2.position.set(-0.035, 0.265, 0.095);
      addOutline(lock2, 1.06, curved);
      hairGroup.add(lock2);

      const sideLock = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), hairDarkMat);
      sideLock.scale.set(1.05, 0.7, 1.25);
      sideLock.position.set(0.115, 0.185, 0.045);
      hairGroup.add(sideLock);
    } else if (hs === 'slicked') {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.228, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.47),
        hairMat
      );
      dome.scale.set(0.98, 1.04, 1.06);
      dome.position.set(0, 0.03, -0.032);
      dome.rotation.x = -0.32;
      addOutline(dome, 1.045, curved);
      hairGroup.add(dome);
    } else if (hs === 'bob') {
      const top = new THREE.Mesh(
        new THREE.SphereGeometry(0.23, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.46),
        hairMat
      );
      top.position.set(0, 0.032, -0.025);
      top.rotation.x = -0.26;
      addOutline(top, 1.045, curved);
      hairGroup.add(top);

      for (const sx of [-0.195, 0.195]) {
        const side = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.22, 8, 12), hairMat);
        side.position.set(sx, -0.045, -0.045);
        side.rotation.z = sx > 0 ? -0.08 : 0.08;
        addOutline(side, 1.06, curved);
        hairGroup.add(side);
      }
      const back = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.235, 0.26, 16, 1, false, Math.PI * 0.55, Math.PI * 0.9), hairMat);
      back.position.set(0, -0.055, -0.03);
      addOutline(back, 1.05, curved);
      hairGroup.add(back);
    } else if (hs === 'ponytail') {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.228, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.47),
        hairMat
      );
      cap.position.set(0, 0.032, -0.028);
      cap.rotation.x = -0.28;
      addOutline(cap, 1.045, curved);
      hairGroup.add(cap);

      // Soft side-swept bangs so Ponytail frames the face nicely from Front/3-4!
      const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.16, 6, 10), hairMat);
      bang.rotation.z = Math.PI / 2 - 0.22;
      bang.position.set(0.035, 0.165, 0.125);
      addOutline(bang, 1.06, curved);
      hairGroup.add(bang);

      const band = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.024, 8, 14), accentMat);
      band.position.set(0, 0.10, -0.22);
      hairGroup.add(band);

      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.26, 8, 12), hairMat);
      tail.position.set(0.02, -0.03, -0.30);
      tail.rotation.x = 0.46;
      tail.name = 'ponytail';
      addOutline(tail, 1.06, curved);
      hairGroup.add(tail);
    } else if (hs === 'curly') {
      const offsets: [number, number, number, number][] = [
        [0, 0.20, 0.0, 0.125],
        [-0.125, 0.16, 0.01, 0.102],
        [0.125, 0.16, 0.01, 0.102],
        [-0.175, 0.06, -0.05, 0.095],
        [0.175, 0.06, -0.05, 0.095],
        [0, 0.12, -0.15, 0.115],
        [-0.11, 0.08, -0.16, 0.10],
        [0.11, 0.08, -0.16, 0.10],
        [0, 0.21, 0.09, 0.09],
      ];
      for (const [x, y, z, r] of offsets) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), hairMat);
        puff.position.set(x, y, z);
        addOutline(puff, 1.055, curved);
        hairGroup.add(puff);
      }
    } else if (hs === 'waves') {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.23, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.47),
        hairMat
      );
      cap.position.set(0, 0.032, -0.028);
      cap.rotation.x = -0.28;
      addOutline(cap, 1.045, curved);
      hairGroup.add(cap);

      const waveCurtain = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.34, 8, 16), hairMat);
      waveCurtain.scale.set(1.22, 1, 0.56);
      waveCurtain.position.set(0, -0.12, -0.16);
      addOutline(waveCurtain, 1.045, curved);
      hairGroup.add(waveCurtain);
    }
  }

  function rebuildFacialHair(cfg: CharacterConfig): void {
    facialHairGroup.clear();
    const fh = cfg.facialHair;
    if (fh === 'none') return;

    const sculptedFH = cloneCharacterPart(`RunnerFacial_${fh}`, runnerMatBindings, 1.04, curved, addOutline);
    if (sculptedFH) {
      facialHairGroup.add(sculptedFH);
      return;
    }

    if (fh === 'stubble') {
      const stubMat = new THREE.MeshBasicMaterial({ color: hairDarkMat.color, transparent: true, opacity: 0.32 });
      const patch = new THREE.Mesh(
        new THREE.SphereGeometry(0.214, 16, 12, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.58, Math.PI * 0.36),
        stubMat
      );
      patch.position.set(0, -0.01, 0.015);
      facialHairGroup.add(patch);
    } else if (fh === 'mustache') {
      for (const sx of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.055, 6, 8), hairMat);
        m.rotation.z = Math.PI / 2 + sx * 0.25;
        m.position.set(sx * 0.042, -0.048, 0.205);
        addOutline(m, 1.12, curved);
        facialHairGroup.add(m);
      }
    } else if (fh === 'goatee') {
      for (const sx of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, 0.045, 6, 8), hairMat);
        m.rotation.z = Math.PI / 2 + sx * 0.2;
        m.position.set(sx * 0.036, -0.046, 0.205);
        facialHairGroup.add(m);
      }
      const chin = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), hairMat);
      chin.scale.set(0.95, 1.1, 0.65);
      chin.position.set(0, -0.155, 0.165);
      addOutline(chin, 1.1, curved);
      facialHairGroup.add(chin);
    } else if (fh === 'beard') {
      const beard = new THREE.Mesh(new THREE.SphereGeometry(0.205, 16, 12, 0, Math.PI * 2, Math.PI * 0.46, Math.PI * 0.48), hairMat);
      beard.scale.set(0.95, 1.0, 0.96);
      beard.position.set(0, -0.04, 0.025);
      addOutline(beard, 1.05, curved);
      facialHairGroup.add(beard);
    }
  }

  function applyConfig(cfg: CharacterConfig): void {
    currentCfg = { ...cfg };
    const oc = OUTFIT_COLORS.find((c) => c.id === cfg.outfitColor) ?? OUTFIT_COLORS[0];
    const sk = SKIN_COLORS.find((c) => c.id === cfg.skin) ?? SKIN_COLORS[1];
    const hc = HAIR_COLORS.find((c) => c.id === cfg.hairColor) ?? HAIR_COLORS[0];

    outfitMat.color.set(oc.main);
    outfitDarkMat.color.set(oc.dark);
    accentMat.color.set(oc.accent);
    skinMat.color.set(sk.base);
    skinShadeMat.color.set(sk.shade);
    hairMat.color.set(hc.color);
    hairDarkMat.color.set(hc.dark);

    const isDress = cfg.outfitType === 'dress';
    if (glbSuitTorso && glbDressTorso) {
      glbSuitTorso.visible = !isDress;
      glbDressTorso.visible = isDress;
      suitTorso.visible = false;
      suitHem.visible = false;
      dressSkirt.visible = false;
      belt.visible = false;
      buckle.visible = false;
      collarRing.visible = false;
      shirtV.visible = false;
      lapels.visible = false;
      tieFrontGroup.visible = false;
      ventLine.visible = false;
      neck.visible = false;
    } else {
      dressSkirt.visible = isDress;
      suitHem.visible = !isDress;
      shirtV.visible = !isDress;
      lapels.visible = !isDress;
      tieFrontGroup.visible = !isDress;
      ventLine.visible = !isDress;
    }
    tieTail.visible = !isDress;
    leftArm.cuff.visible = !glbCuffs.length && !isDress;
    rightArm.cuff.visible = !glbCuffs.length && !isDress;
    leftArm.sleeve.material = isDress ? skinMat : outfitMat;
    rightArm.sleeve.material = isDress ? skinMat : outfitMat;
    leftLeg.upperMesh.material = isDress ? skinMat : outfitMat;
    rightLeg.upperMesh.material = isDress ? skinMat : outfitMat;
    leftLeg.shinMesh.material = isDress ? skinMat : outfitMat;
    rightLeg.shinMesh.material = isDress ? skinMat : outfitMat;
    leftLeg.kneeMesh.material = isDress ? skinMat : outfitMat;
    rightLeg.kneeMesh.material = isDress ? skinMat : outfitMat;

    for (const m of glbLowerSleeves) m.material = isDress ? skinMat : outfitMat;
    for (const c of glbCuffs) c.visible = !isDress;
    for (const m of glbLegMeshes) m.material = isDress ? skinMat : outfitMat;
    for (const h of glbTrouserHems) h.visible = !isDress;

    // Subtle shoulder / hip proportion shift by gender
    if (cfg.gender === 'female') {
      torsoGroup.scale.set(0.92, 1.0, 0.96);
      if (activeLashesGroup) activeLashesGroup.visible = true;
    } else if (cfg.gender === 'neutral') {
      torsoGroup.scale.set(0.96, 1.0, 0.98);
      if (activeLashesGroup) activeLashesGroup.visible = false;
    } else {
      torsoGroup.scale.set(1.03, 1.0, 1.0);
      if (activeLashesGroup) activeLashesGroup.visible = false;
    }

    rebuildHair(cfg);
    rebuildFacialHair(cfg);
  }

  function upgradeFromGLB(): void {
    const sculptedHead = cloneCharacterPart('RunnerHead', runnerMatBindings, 1.032, curved, addOutline);
    if (sculptedHead) {
      faceBaseGroup.clear();
      faceBaseGroup.add(sculptedHead);
      activeLashesGroup = sculptedHead.getObjectByName('RunnerLashes') ?? null;
      isSculptedGLB = true;
    }

    // Full-body Suit & Dress torsos (keep jetpack, tieTail, head, arms attached to torsoGroup!)
    const sSuit = cloneCharacterPart('RunnerTorsoSuit', runnerMatBindings, 1.03, curved, addOutline);
    const sDress = cloneCharacterPart('RunnerTorsoDress', runnerMatBindings, 1.03, curved, addOutline);
    if (sSuit && sDress) {
      sSuit.traverse((o) => {
        if (o.name.startsWith('R_Collar')) {
          o.position.z += 0.004;
          o.scale.set(0.95, 0.72, 0.95);
        } else if (o.name.startsWith('R_ShirtV')) {
          o.position.z += 0.018;
          o.position.y += 0.006;
        } else if (o.name.startsWith('R_TieKnot') || o.name.startsWith('R_TieBlade')) {
          o.position.z += 0.018;
        } else if (o.name.startsWith('R_Lapel')) {
          o.position.z += 0.012;
        }
      });
      sDress.traverse((o) => {
        if (o.name.startsWith('R_DressSkirt')) {
          o.scale.set(1.14, 1.0, 1.36);
        } else if (o.name.startsWith('R_DressBodice')) {
          o.scale.set(1.04, 1.0, 1.06);
        }
      });
      glbSuitTorso = sSuit;
      glbDressTorso = sDress;
      torsoGroup.add(sSuit);
      torsoGroup.add(sDress);
    }

    // Flowing sculpted curved tie ribbon
    const sTie = cloneCharacterPart('RunnerTieTail', runnerMatBindings, 1.045, curved, addOutline);
    if (sTie) {
      glbTieTail = sTie;
      tieTail.visible = true;
      // Hide primitive 3-box chain meshes without removing tieTail pivot itself
      tieTail.material = new THREE.MeshToonMaterial({ visible: false });
      for (const ch of [...tieTail.children]) tieTail.remove(ch);
      tieTail.add(sTie);
    }

    // Upper & lower sculpted tailored sleeves
    glbLowerSleeves.length = 0;
    glbCuffs.length = 0;
    for (const arm of [leftArm, rightArm]) {
      const sUp = cloneCharacterPart('RunnerArmUpper', runnerMatBindings, 1.038, curved, addOutline);
      if (sUp) {
        arm.shoulder.visible = false;
        arm.upper.visible = false;
        arm.pivot.position.y = 0.455;
        sUp.scale.set(0.88, 0.98, 0.88);
        arm.pivot.add(sUp);
      }
      const sLo = cloneCharacterPart('RunnerArmForearm', runnerMatBindings, 1.038, curved, addOutline);
      if (sLo) {
        arm.sleeve.visible = false;
        arm.cuff.visible = false;
        sLo.traverse((o) => {
          if (o instanceof THREE.Mesh && o.name.startsWith('R_SleeveLower')) glbLowerSleeves.push(o);
          else if (o.name.startsWith('R_JacketCuff') || o.name.startsWith('R_ShirtCuff')) glbCuffs.push(o);
        });
        arm.forearm.add(sLo);
      }
    }

    // 5-finger sculpted hands
    const sculptedHandL = cloneCharacterPart('RunnerHandL', runnerMatBindings, 1.04, curved, addOutline);
    if (sculptedHandL) {
      leftArm.handSlot.position.y = -0.255;
      leftArm.handSlot.clear();
      leftArm.handSlot.add(sculptedHandL);
    }
    const sculptedHandR = cloneCharacterPart('RunnerHandR', runnerMatBindings, 1.04, curved, addOutline);
    if (sculptedHandR) {
      rightArm.handSlot.position.y = -0.255;
      rightArm.handSlot.clear();
      rightArm.handSlot.add(sculptedHandR);
    }

    // Sculpted tapered trousers (swapped to skin in Dress mode!)
    glbLegMeshes.length = 0;
    glbTrouserHems.length = 0;
    for (const leg of [leftLeg, rightLeg]) {
      const sTh = cloneCharacterPart('RunnerThigh', runnerMatBindings, 1.035, curved, addOutline);
      if (sTh) {
        leg.upperMesh.visible = false;
        sTh.traverse((o) => {
          if (o instanceof THREE.Mesh && o.name.startsWith('R_LegMesh')) glbLegMeshes.push(o);
        });
        leg.pivot.add(sTh);
      }
      const sSh = cloneCharacterPart('RunnerShin', runnerMatBindings, 1.035, curved, addOutline);
      if (sSh) {
        leg.shinMesh.visible = false;
        leg.kneeMesh.visible = false;
        sSh.traverse((o) => {
          if (o instanceof THREE.Mesh && o.name.startsWith('R_LegMesh')) glbLegMeshes.push(o);
          else if (o.name.startsWith('R_TrouserHem')) glbTrouserHems.push(o);
        });
        leg.shin.add(sSh);
      }
    }

    // Sculpted sneakers (1:1 clean scale!)
    const sculptedShoeL = cloneCharacterPart('RunnerSneaker', runnerMatBindings, 1.035, curved, addOutline);
    if (sculptedShoeL) {
      leftLeg.shoeSlot.clear();
      leftLeg.shoeSlot.scale.set(0.95, 0.95, 0.95);
      leftLeg.shoeSlot.add(sculptedShoeL);
    }
    const sculptedShoeR = cloneCharacterPart('RunnerSneaker', runnerMatBindings, 1.035, curved, addOutline);
    if (sculptedShoeR) {
      rightLeg.shoeSlot.clear();
      rightLeg.shoeSlot.scale.set(0.95, 0.95, 0.95);
      rightLeg.shoeSlot.add(sculptedShoeR);
    }

    // Sculpted leather briefcase
    const sculptedCase = cloneCharacterPart('RunnerBriefcase', runnerMatBindings, 1.038, curved, addOutline);
    if (sculptedCase) {
      briefcase.clear();
      briefcase.add(sculptedCase);
    }

    applyConfig(currentCfg);
  }

  const tieSeg2Ref = tieTail.getObjectByName('tieSeg2');
  const tieSeg3Ref = tieTail.getObjectByName('tieSeg3');

  function animate(
    t: number,
    mode: 'run' | 'jump' | 'slide' | 'idle' | 'jetpack' | 'hero' | 'heroLunge',
    speedFactor = 1
  ): void {
    const ph = t * 11.5 * speedFactor;

    // Reset baseline
    body.rotation.set(0, 0, 0);
    body.scale.set(1, 1, 1);

    if (mode === 'heroLunge') {
      // Dynamic concept-art Title Screen lunge: deep bent knees, forward lean, hand adjusting tie knot, briefcase swung out!
      const bob = Math.sin(t * 2.4) * 0.02;
      body.position.y = -0.05 + bob;
      body.rotation.set(0.20, 0.16, -0.04);
      head.rotation.set(-0.08, -0.12 + Math.sin(t * 1.4) * 0.04, 0.03);

      // Character's LEFT arm (+X, viewer's RIGHT): bent cleanly toward crimson tie knot without blocking tie blade
      rightArm.pivot.rotation.set(-0.78, 0.0, 0.14);
      rightArm.forearm.rotation.set(-1.38, 0.0, -0.82);

      // Character's RIGHT arm (-X, viewer's LEFT): swung back-out holding leather briefcase dynamically
      leftArm.pivot.rotation.set(0.26, 0.0, -0.52);
      leftArm.forearm.rotation.set(-0.30, 0, 0.08);
      briefcase.rotation.set(0.08, 0, 0.28 + Math.sin(t * 2.1) * 0.04);

      // Wide dynamic lunge stance with deeper knee bend
      leftLeg.pivot.rotation.set(0.46, 0, -0.28);
      leftLeg.shin.rotation.x = 0.30;
      rightLeg.pivot.rotation.set(-0.72, 0, 0.26);
      rightLeg.shin.rotation.x = 0.78;

      // Hide trailing rear tie blade during front-facing title pose
      tieTail.visible = false;
    } else if (mode === 'hero') {
      // Legacy heroic title pose
      body.position.y = Math.sin(t * 2.6) * 0.03;
      head.rotation.set(-0.04, Math.sin(t * 1.4) * 0.08, 0);
      leftArm.pivot.rotation.set(0.18, 0, -0.25);
      leftArm.forearm.rotation.set(-0.25, 0, 0);
      rightArm.pivot.rotation.set(-0.55, 0, 0.35);
      rightArm.forearm.rotation.set(-0.85, 0, 0);
      leftLeg.pivot.rotation.set(-0.18, 0, -0.06);
      rightLeg.pivot.rotation.set(0.16, 0, 0.06);
      leftLeg.shin.rotation.x = 0.24;
      rightLeg.shin.rotation.x = 0.1;
      tieTail.visible = false;
      briefcase.rotation.z = Math.sin(t * 2.2) * 0.06;
    } else if (mode === 'idle') {
      body.position.y = Math.sin(t * 2.8) * 0.025;
      head.rotation.set(0, Math.sin(t * 1.5) * 0.05, 0);
      leftArm.pivot.rotation.set(0.05, 0, -0.14);
      leftArm.forearm.rotation.set(-0.18, 0, 0);
      rightArm.pivot.rotation.set(0.05, 0, 0.18);
      rightArm.forearm.rotation.set(-0.18, 0, 0);
      leftLeg.pivot.rotation.set(0, 0, -0.03);
      rightLeg.pivot.rotation.set(0, 0, 0.03);
      leftLeg.shin.rotation.x = 0.05;
      rightLeg.shin.rotation.x = 0.05;
      tieTail.visible = false;
      briefcase.rotation.set(0, 0, 0);
    } else if (mode === 'run') {
      const s = Math.sin(ph);
      body.position.y = Math.abs(s) * 0.14;
      body.rotation.x = 0.30; // dynamic forward sprint lean!
      body.rotation.y = Math.sin(ph) * 0.09;
      head.rotation.set(-0.20, Math.sin(ph * 0.5) * 0.06, 0);

      leftLeg.pivot.rotation.x = s * 0.92;
      rightLeg.pivot.rotation.x = -s * 0.92;
      leftLeg.shin.rotation.x = Math.max(0.14, -Math.cos(ph) * 0.65 + 0.72);
      rightLeg.shin.rotation.x = Math.max(0.14, Math.cos(ph) * 0.65 + 0.72);

      // Character's RIGHT arm (-X, screen-right in chase): carries briefcase cleanly!
      leftArm.pivot.rotation.x = s * 0.72;
      leftArm.pivot.rotation.z = -0.36;
      leftArm.forearm.rotation.x = -0.78;
      briefcase.rotation.set(0, 0, -s * 0.22);

      // Character's LEFT arm (+X, screen-left in chase): free pumping sprint swing!
      rightArm.pivot.rotation.x = -s * 0.95;
      rightArm.pivot.rotation.z = 0.28;
      rightArm.forearm.rotation.x = -1.22;

      // Stream red tie ribbon cleanly over right shoulder (-X, screen-right!)
      tieTail.visible = currentCfg.outfitType !== 'dress';
      if (glbTieTail) {
        tieTail.scale.set(1.0, 1.0, 1.05);
        tieTail.position.set(-0.07, 0.54, -0.09);
        tieTail.rotation.set(
          0.10 + Math.sin(ph * 1.5) * 0.08,
          0.18 + Math.sin(ph * 1.2) * 0.12,
          0.02 + Math.cos(ph) * 0.06
        );
      } else {
        tieTail.scale.set(1.15, 1.0, 1.32);
        tieTail.position.set(-0.14, 0.54, -0.10);
        tieTail.rotation.set(
          0.18 + Math.sin(ph * 1.5) * 0.08,
          0.68 + Math.sin(ph * 1.2) * 0.10,
          -0.18 + Math.cos(ph) * 0.06
        );
        if (tieSeg2Ref) {
          tieSeg2Ref.rotation.set(
            Math.sin(ph * 1.5 - 0.9) * 0.11,
            Math.sin(ph * 1.2 - 0.8) * 0.12,
            Math.cos(ph - 0.7) * 0.06
          );
        }
        if (tieSeg3Ref) {
          tieSeg3Ref.rotation.set(
            Math.sin(ph * 1.5 - 1.8) * 0.12,
            Math.sin(ph * 1.2 - 1.6) * 0.12,
            Math.cos(ph - 1.4) * 0.08
          );
        }
      }
    } else if (mode === 'jump') {
      body.position.y = 0;
      body.rotation.x = 0.2;
      leftLeg.pivot.rotation.x = -0.82;
      leftLeg.shin.rotation.x = 0.95;
      rightLeg.pivot.rotation.x = 0.5;
      rightLeg.shin.rotation.x = 0.6;
      leftArm.pivot.rotation.set(-0.35, 0, -0.38);
      rightArm.pivot.rotation.set(-1.1, 0, 0.35);
      tieTail.rotation.y = 0.42 + Math.sin(t * 14) * 0.20;
    } else if (mode === 'slide') {
      body.position.y = -0.28;
      body.rotation.x = -0.72;
      leftLeg.pivot.rotation.x = 0.9;
      leftLeg.shin.rotation.x = 0.15;
      rightLeg.pivot.rotation.x = 0.62;
      rightLeg.shin.rotation.x = 0.95;
      leftArm.pivot.rotation.set(0.35, 0, -0.4);
      rightArm.pivot.rotation.set(0.25, 0, 0.4);
    } else if (mode === 'jetpack') {
      body.position.y = Math.sin(t * 6) * 0.08;
      body.rotation.x = 0.62;
      leftLeg.pivot.rotation.x = -0.25 + Math.sin(t * 8) * 0.12;
      rightLeg.pivot.rotation.x = -0.15 - Math.sin(t * 8) * 0.12;
      leftLeg.shin.rotation.x = 0.35;
      rightLeg.shin.rotation.x = 0.25;
      leftArm.pivot.rotation.set(-0.4, 0, -0.3);
      rightArm.pivot.rotation.set(-0.2, 0, 0.32);
      jetpack.traverse((child) => {
        if (child.name === 'jetFlame') {
          child.scale.y = 0.8 + Math.random() * 0.55;
        }
      });
    }

    // Subtle ponytail bounce
    const pony = hairGroup.getObjectByName('ponytail');
    if (pony) {
      pony.rotation.x = (isSculptedGLB ? 0.14 : 0.42) + Math.abs(Math.sin(ph)) * 0.22;
      pony.rotation.z = Math.sin(ph) * 0.14;
    }

    // Magnet aura spin
    if (magnetAura.visible) {
      magnetAura.rotation.y = t * 2.8;
      magnetAura.children.forEach((child, idx) => {
        if (child.name === 'spark') {
          child.position.y = Math.sin(t * 6 + idx * 1.1) * 0.28;
          child.rotation.x = t * 4;
          child.rotation.z = t * 3;
        }
      });
    }
  }

  applyConfig(initialCfg);

  return {
    root,
    body,
    head,
    hairGroup,
    facialHairGroup,
    tieTail,
    leftArmPivot: leftArm.pivot,
    rightArmPivot: rightArm.pivot,
    leftForearm: leftArm.forearm,
    rightForearm: rightArm.forearm,
    leftLegPivot: leftLeg.pivot,
    rightLegPivot: rightLeg.pivot,
    leftShin: leftLeg.shin,
    rightShin: rightLeg.shin,
    briefcase,
    jetpack,
    hoverboard,
    magnetAura,
    applyConfig,
    upgradeFromGLB,
    animate,
  };
}

// =========================================================================
// SKATTEVERKET TAX OFFICER (Rounded Bureaucrat + Crisp Back Text + Props)
// =========================================================================
export function createOfficerRig(curved = true): OfficerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const vestMat = makeToon({ color: 0x1b3557, curved });
  const shirtMat = makeToon({ color: 0x7a95b3, curved });
  const slacksMat = makeToon({ color: 0x475569, curved });
  const skinMat = makeToon({ color: 0xf1c09e, curved });
  const hairMat = makeToon({ color: 0x624330, curved });
  const whiteMat = makeToon({ color: 0xffffff, curved });
  const blackMat = makeToon({ color: 0x18181b, curved });
  const manilaMat = makeToon({ color: 0xc29361, curved });
  const boardMat = makeToon({ color: 0x334155, curved });
  const steelMat = makeToon({ color: 0x94a3b8, curved });
  const redMat = makeToon({ color: 0xdc2626, curved });

  // Softened rounded middle-aged torso + subtle belly!
  const torso = new THREE.Mesh(makeRoundedTorsoGeometry(0.24, 0.305, 0.27, 0.62, 0.84), vestMat);
  torso.position.y = 0.72;
  torso.castShadow = true;
  addOutline(torso, 1.045, curved);
  body.add(torso);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 12), vestMat);
  belly.scale.set(1.06, 0.82, 0.74);
  belly.position.set(0, 0.90, 0.11);
  belly.castShadow = true;
  body.add(belly);

  // CRISP TRANSPARENT "SKATTEVERKET" TEXT BACK DECAL (conforms cleanly to curved OfficerTorso O_BackPatch!)
  const skattTex = createSkatteverketBackTexture();
  const skattMat = makeToon({
    map: skattTex,
    color: 0xffffff,
    curved,
    transparent: true,
    alphaTest: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    depthWrite: false,
    emissive: 0xffffff,
    emissiveIntensity: 0.16,
  });
  const backBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.14), skattMat);
  backBadge.position.set(0, 1.08, -0.285);
  backBadge.rotation.y = Math.PI; // Facing -Z (straight back to gameplay camera!)
  backBadge.scale.set(1.1, 1.1, 1);
  body.add(backBadge);

  // Collared shirt front V & tie
  const shirtCollar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.028, 8, 16), shirtMat);
  shirtCollar.rotation.x = Math.PI / 2;
  shirtCollar.position.set(0, 1.33, 0);
  body.add(shirtCollar);

  const frontShirtV = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.28, 4), shirtMat);
  frontShirtV.rotation.x = Math.PI;
  frontShirtV.rotation.y = Math.PI / 4;
  frontShirtV.scale.set(1, 1, 0.45);
  frontShirtV.position.set(0, 1.18, 0.21);
  body.add(frontShirtV);

  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.03), blackMat);
  tie.position.set(0, 1.15, 0.235);
  body.add(tie);

  // Dangling white ID lanyard badge on chest (thin dark cord + 0.09x0.12 white card, visible in all modes!)
  const cordL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.24, 0.012), blackMat);
  cordL.position.set(-0.045, 1.24, 0.235);
  cordL.rotation.z = -0.36;
  body.add(cordL);
  const cordR = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.24, 0.012), blackMat);
  cordR.position.set(0.045, 1.24, 0.235);
  cordR.rotation.z = 0.36;
  body.add(cordR);
  const lanyard = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.016), whiteMat);
  lanyard.position.set(0.015, 1.07, 0.275);
  lanyard.rotation.set(-0.14, 0, -0.06);
  addOutline(lanyard, 1.12, curved);
  body.add(lanyard);
  const idStrip = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.024, 0.020), redMat);
  idStrip.position.set(0.015, 1.105, 0.278);
  idStrip.rotation.set(-0.14, 0, -0.06);
  body.add(idStrip);

  // === NECK & BALDING HEAD WITH GLASSES ===
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.12, 12), skinMat);
  neck.position.set(0, 1.38, 0);
  body.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 1.56, 0.01);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.215, 20, 16), skinMat);
  skull.scale.set(0.98, 1.02, 0.96);
  skull.castShadow = true;
  addOutline(skull, 1.045, curved);
  head.add(skull);

  // Symmetrical balding hair fringe along lower back (-Z) behind both ears!
  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.222, 18, 12, Math.PI * 0.96, Math.PI * 1.08, Math.PI * 0.36, Math.PI * 0.48),
    hairMat
  );
  backHair.rotation.y = 0; // phi PI -> 2*PI wraps symmetrically across -X -> -Z -> +X!
  backHair.position.set(0, -0.015, -0.018);
  addOutline(backHair, 1.04, curved);
  head.add(backHair);
  for (const sx of [-0.175, 0.175]) {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), hairMat);
    tuft.scale.set(0.7, 0.95, 1.15);
    tuft.position.set(sx, 0.005, -0.085);
    addOutline(tuft, 1.05, curved);
    head.add(tuft);
  }

  // Ears (trimmed 0.8x)
  for (const sx of [-0.20, 0.20]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat);
    ear.position.set(sx, -0.01, 0);
    ear.scale.set(0.6, 1, 0.85);
    addOutline(ear, 1.1, curved);
    head.add(ear);
  }

  // Compact black glasses closer to face + side temples
  for (const sx of [-0.062, 0.062]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.058, 0.020), blackMat);
    frame.position.set(sx, 0.03, 0.184);
    head.add(frame);

    const lens = new THREE.Mesh(
      new THREE.BoxGeometry(0.064, 0.040, 0.024),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd })
    );
    lens.position.set(sx, 0.03, 0.187);
    head.add(lens);

    // Side temple arms
    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.018, 0.19), blackMat);
    temple.position.set(sx > 0 ? 0.182 : -0.182, 0.032, 0.075);
    head.add(temple);
  }

  // Angry yelling mouth + stern eyebrows (front)
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), new THREE.MeshBasicMaterial({ color: 0x7f1d1d }));
  mouth.scale.set(1.2, 0.85, 0.4);
  mouth.position.set(0, -0.082, 0.192);
  head.add(mouth);

  for (const sx of [-0.08, 0.08]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.02), hairMat);
    brow.position.set(sx, 0.095, 0.192);
    brow.rotation.z = sx > 0 ? 0.28 : -0.28;
    head.add(brow);
  }

  // === ARMS (Attached shoulder + bent elbow forearm group + hand!) ===
  function makeOfficerArm(side: number): { pivot: THREE.Group; forearm: THREE.Group; primUpper: THREE.Object3D[]; primLower: THREE.Object3D[] } {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.255, 1.24, 0);
    body.add(pivot);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), shirtMat);
    addOutline(shoulder, 1.07, curved);
    pivot.add(shoulder);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.18, 6, 12), shirtMat);
    upper.position.y = -0.12;
    upper.castShadow = true;
    addOutline(upper, 1.06, curved);
    pivot.add(upper);

    const forearm = new THREE.Group();
    forearm.position.y = -0.22;
    pivot.add(forearm);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 8), shirtMat);
    forearm.add(elbow);

    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.060, 0.18, 6, 12), shirtMat);
    lower.position.y = -0.11;
    lower.castShadow = true;
    addOutline(lower, 1.06, curved);
    forearm.add(lower);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.060, 10, 8), skinMat);
    hand.position.y = -0.23;
    addOutline(hand, 1.08, curved);
    forearm.add(hand);

    return { pivot, forearm, primUpper: [shoulder, upper], primLower: [elbow, lower, hand] };
  }

  const leftArm = makeOfficerArm(-1);
  const rightArm = makeOfficerArm(1);
  const leftArmPivot = leftArm.pivot;
  const rightArmPivot = rightArm.pivot;

  // Thick Manila Audit Folder overflowing with white papers (screen-LEFT in chase view!)
  const folder = new THREE.Group();
  const folderCover = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.30, 0.38), manilaMat);
  addOutline(folderCover, 1.06, curved);
  folder.add(folderCover);
  const papers = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.26, 0.40), whiteMat);
  papers.position.set(-0.01, 0.04, -0.04);
  folder.add(papers);
  folder.scale.setScalar(1.22);
  folder.position.set(0.17, -0.11, -0.06);
  folder.rotation.set(0.45, 0.20, -0.22);
  rightArm.forearm.add(folder);

  // Dark Clipboard with crisp red AUDIT stamp (smaller & angled naturally!)
  const clipboard = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.03), boardMat);
  addOutline(board, 1.06, curved);
  clipboard.add(board);

  const clipTex = createClipboardTexture();
  const sheetMat = makeToon({ map: clipTex, color: 0xffffff, curved, side: THREE.DoubleSide });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.32), sheetMat);
  sheet.position.set(0, -0.01, 0.02);
  clipboard.add(sheet);
  const sheetBack = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.32), sheetMat);
  sheetBack.position.set(0, -0.01, -0.02);
  sheetBack.rotation.y = Math.PI;
  clipboard.add(sheetBack);

  const clipMetal = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.045), steelMat);
  clipMetal.position.set(0, 0.175, 0);
  clipboard.add(clipMetal);

  clipboard.scale.setScalar(1.04);

  // Title-only vertical clipboard cloned BEFORE reparenting gameplay clipboard (stays on rightArm forearm!)
  const titleClipboard = clipboard.clone();
  titleClipboard.position.set(-0.04, -0.24, 0.08);
  titleClipboard.rotation.set(1.88, 0.12, -0.24);
  titleClipboard.scale.setScalar(1.14);
  titleClipboard.visible = false;
  rightArm.forearm.add(titleClipboard);

  // Gameplay clipboard on leftArm forearm (-X -> screen-RIGHT in chase view!)
  clipboard.position.set(-0.15, -0.18, 0.11);
  clipboard.rotation.set(0.32, -0.30, -0.14);
  leftArm.forearm.add(clipboard);

  // === LEGS (Full dark gray trousers + knee sphere + shoes!) ===
  function makeOfficerLeg(side: number): { pivot: THREE.Group; shin: THREE.Group; primUpper: THREE.Object3D[]; primLower: THREE.Object3D[] } {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.135, 0.72, 0);
    body.add(pivot);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.20, 6, 12), slacksMat);
    upper.position.y = -0.17;
    upper.castShadow = true;
    addOutline(upper, 1.055, curved);
    pivot.add(upper);

    const shin = new THREE.Group();
    shin.position.y = -0.35;
    pivot.add(shin);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), slacksMat);
    shin.add(knee);

    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.21, 6, 12), slacksMat);
    lower.position.y = -0.16;
    lower.castShadow = true;
    addOutline(lower, 1.055, curved);
    shin.add(lower);

    const shoe = makeSneaker(0x1f2937, curved);
    shoe.position.set(0, -0.31, 0.01);
    shin.add(shoe);

    return { pivot, shin, primUpper: [upper], primLower: [knee, lower, shoe] };
  }

  const leftLeg = makeOfficerLeg(-1);
  const rightLeg = makeOfficerLeg(1);

  function animate(t: number, mode: 'chase' | 'shake' | 'caught'): void {
    const ph = t * 12.2 + 0.9;
    if (mode === 'shake') {
      // Concept-art Title pose: charging mid-stride toward viewer, bent fist raised, clipboard held up!
      folder.visible = false;
      clipboard.visible = false;
      titleClipboard.visible = true;

      body.position.y = 0.02 + Math.abs(Math.sin(t * 7.5)) * 0.05;
      body.rotation.set(0.18, -0.06, 0);
      // Officer's RIGHT arm (-X, viewer's LEFT): raised high shaking angry clenched fist!
      leftArm.pivot.rotation.set(-1.95 + Math.sin(t * 12) * 0.14, 0, -0.52);
      leftArm.forearm.rotation.set(-0.92, 0, 0.22);
      // Officer's LEFT arm (+X, viewer's RIGHT): raised high holding AUDIT clipboard beside head!
      rightArm.pivot.rotation.set(-1.72 + Math.sin(t * 6) * 0.06, 0.12, 0.42);
      rightArm.forearm.rotation.set(-0.62, 0.08, -0.08);
      // Dynamic mid-stride running legs
      const stride = Math.sin(t * 8);
      leftLeg.pivot.rotation.x = -0.64 + stride * 0.18;
      rightLeg.pivot.rotation.x = 0.58 - stride * 0.18;
      leftLeg.shin.rotation.x = 0.62;
      rightLeg.shin.rotation.x = 0.44;
    } else if (mode === 'caught') {
      folder.visible = true;
      clipboard.visible = true;
      titleClipboard.visible = false;
      body.position.y = 0;
      body.rotation.set(0.16, 0, 0);
      leftArm.pivot.rotation.set(-1.1, 0, -0.18);
      leftArm.forearm.rotation.set(-0.85, 0, 0);
      rightArm.pivot.rotation.set(-0.65, 0, 0.25);
      rightArm.forearm.rotation.set(-0.7, 0, 0);
      leftLeg.pivot.rotation.x = -0.25;
      rightLeg.pivot.rotation.x = 0.2;
      leftLeg.shin.rotation.x = 0.3;
      rightLeg.shin.rotation.x = 0.2;
    } else {
      folder.visible = true;
      clipboard.visible = true;
      titleClipboard.visible = false;
      const s = Math.sin(ph);
      body.position.y = Math.abs(s) * 0.12;
      body.rotation.set(0.28, Math.sin(ph) * 0.07, 0);
      leftLeg.pivot.rotation.x = s * 0.80;
      rightLeg.pivot.rotation.x = -s * 0.80;
      leftLeg.shin.rotation.x = Math.max(0.14, -Math.cos(ph) * 0.60 + 0.36);
      rightLeg.shin.rotation.x = Math.max(0.14, Math.cos(ph) * 0.60 + 0.36);

      leftArm.pivot.rotation.set(-s * 0.48 - 0.32, 0, -0.34);
      leftArm.forearm.rotation.set(-1.08 + Math.cos(ph) * 0.14, 0, 0.12);
      rightArm.pivot.rotation.set(s * 0.35 - 0.18, 0, 0.28);
      rightArm.forearm.rotation.set(-1.02 - Math.cos(ph) * 0.12, 0, -0.10);
    }
  }

  const officerSkinShadeMat = makeToon({ color: 0xd49b75, curved });
  const officerMouthMat = new THREE.MeshBasicMaterial({ color: 0x6b1d1b });
  const officerMatBindings: Record<string, THREE.Material> = {
    mat_vest: vestMat,
    mat_off_shirt: shirtMat,
    mat_off_slacks: slacksMat,
    mat_off_skin: skinMat,
    mat_off_skin_sh: officerSkinShadeMat,
    mat_off_hair: hairMat,
    mat_off_tie: blackMat,
    mat_white: whiteMat,
    mat_dark: blackMat,
    mat_mouth: officerMouthMat,
    mat_manila: manilaMat,
    mat_board: boardMat,
    mat_steel: steelMat,
    mat_red: redMat,
    mat_skatt: skattMat,
    mat_clip_sheet: sheetMat,
  };

  function upgradeFromGLB(): void {
    const sculptedHead = cloneCharacterPart('OfficerHead', officerMatBindings, 1.032, curved, addOutline);
    if (sculptedHead) {
      head.clear();
      head.scale.setScalar(1.0);
      head.add(sculptedHead);
    }

    const sculptedTorso = cloneCharacterPart('OfficerTorso', officerMatBindings, 1.03, curved, addOutline);
    if (sculptedTorso) {
      // Hide primitive torso, belly, flat backBadge, collar, tie, lanyard & neck
      torso.visible = false;
      belly.visible = false;
      backBadge.visible = false;
      shirtCollar.visible = false;
      frontShirtV.visible = false;
      tie.visible = false;
      cordL.visible = false;
      cordR.visible = false;
      lanyard.visible = false;
      idStrip.visible = false;
      neck.visible = false;
      sculptedTorso.position.set(0, 0.72, 0);
      body.add(sculptedTorso);
    }

    // Rolled shirt-sleeve upper arms, thick rolled cuffs + bare forearms, clenched fist & gripping hand!
    const armConfigs: [typeof leftArm, string][] = [
      [leftArm, 'OfficerHandFist'],
      [rightArm, 'OfficerHandGrip'],
    ];
    for (const [arm, handName] of armConfigs) {
      const sUp = cloneCharacterPart('OfficerArmUpper', officerMatBindings, 1.035, curved, addOutline);
      if (sUp) {
        for (const m of arm.primUpper) m.visible = false;
        arm.pivot.add(sUp);
      }
      const sLo = cloneCharacterPart('OfficerArmForearm', officerMatBindings, 1.035, curved, addOutline);
      if (sLo) {
        for (const m of arm.primLower) m.visible = false;
        arm.forearm.add(sLo);
      }
      const sHand = cloneCharacterPart(handName, officerMatBindings, 1.04, curved, addOutline);
      if (sHand) {
        sHand.position.set(0, -0.23, 0);
        arm.forearm.add(sHand);
      }
    }

    // Fuller slacks + rounded dress shoes!
    for (const leg of [leftLeg, rightLeg]) {
      const sTh = cloneCharacterPart('OfficerThigh', officerMatBindings, 1.032, curved, addOutline);
      if (sTh) {
        for (const m of leg.primUpper) m.visible = false;
        leg.pivot.add(sTh);
      }
      const sSh = cloneCharacterPart('OfficerShin', officerMatBindings, 1.032, curved, addOutline);
      if (sSh) {
        for (const m of leg.primLower) m.visible = false;
        leg.shin.add(sSh);
      }
      const sShoe = cloneCharacterPart('OfficerShoe', officerMatBindings, 1.032, curved, addOutline);
      if (sShoe) {
        sShoe.position.set(0, -0.31, 0.01);
        leg.shin.add(sShoe);
      }
    }

    // Sculpted clipboard & manila folder
    const sClip = cloneCharacterPart('OfficerClipboard', officerMatBindings, 1.035, curved, addOutline);
    if (sClip) {
      clipboard.clear();
      clipboard.add(sClip);
    }
    const sTitleClip = cloneCharacterPart('OfficerClipboard', officerMatBindings, 1.035, curved, addOutline);
    if (sTitleClip) {
      titleClipboard.clear();
      titleClipboard.add(sTitleClip);
    }
    const sFolder = cloneCharacterPart('OfficerFolder', officerMatBindings, 1.035, curved, addOutline);
    if (sFolder) {
      folder.clear();
      folder.add(sFolder);
    }
  }

  return {
    root,
    body,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot: leftLeg.pivot,
    rightLegPivot: rightLeg.pivot,
    leftShin: leftLeg.shin,
    rightShin: rightLeg.shin,
    upgradeFromGLB,
    animate,
  };
}
