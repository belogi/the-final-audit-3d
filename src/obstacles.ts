import * as THREE from 'three';
import {
  addOutline,
  applyWorldCurve,
  createBarrierStripeTexture,
  createTaxDocumentTexture,
  makeToon,
} from './toon';
import { cloneObstacleModel } from './assets';

export type ObstacleKind = 'barrier' | 'van' | 'tram' | 'bike' | 'sign';
export type PickupKind = 'doc' | 'magnet';

let barrierTexCache: THREE.CanvasTexture | null = null;
let docTexCache: THREE.CanvasTexture | null = null;
let docGlowMatCache: THREE.MeshBasicMaterial | null = null;
let docSparkleMatCache: THREE.MeshBasicMaterial | null = null;

function getBarrierTex(): THREE.CanvasTexture {
  if (!barrierTexCache) barrierTexCache = createBarrierStripeTexture();
  return barrierTexCache;
}

function getDocTex(): THREE.CanvasTexture {
  if (!docTexCache) docTexCache = createTaxDocumentTexture();
  return docTexCache;
}

function getDocGlowMat(): THREE.MeshBasicMaterial {
  if (docGlowMatCache) return docGlowMatCache;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 224, 96, 0.65)');
  grad.addColorStop(0.5, 'rgba(255, 198, 48, 0.28)');
  grad.addColorStop(1, 'rgba(255, 190, 30, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  applyWorldCurve(mat, 'curvedGlow');
  docGlowMatCache = mat;
  return mat;
}

function getDocSparkleMat(): THREE.MeshBasicMaterial {
  if (docSparkleMatCache) return docSparkleMatCache;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.4, 'rgba(255, 232, 130, 0.92)');
  grad.addColorStop(1, 'rgba(255, 210, 60, 0)');
  ctx.fillStyle = grad;
  // Crisp 4-point star
  ctx.beginPath();
  ctx.moveTo(32, 2);
  ctx.quadraticCurveTo(36, 28, 62, 32);
  ctx.quadraticCurveTo(36, 36, 32, 62);
  ctx.quadraticCurveTo(28, 36, 2, 32);
  ctx.quadraticCurveTo(28, 28, 32, 2);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  applyWorldCurve(mat, 'curvedGlow');
  docSparkleMatCache = mat;
  return mat;
}

const OBSTACLE_SPECS: Record<ObstacleKind, { halfZ: number; height: number; jumpable: boolean; slideable: boolean }> = {
  barrier: { halfZ: 0.45, height: 1.12, jumpable: true, slideable: false },
  van: { halfZ: 2.1, height: 2.55, jumpable: false, slideable: false },
  tram: { halfZ: 4.35, height: 3.3, jumpable: false, slideable: false },
  bike: { halfZ: 0.95, height: 1.18, jumpable: true, slideable: false },
  sign: { halfZ: 0.45, height: 2.45, jumpable: false, slideable: true },
};

function getObstacleAOMat(): THREE.MeshBasicMaterial {
  if (obstacleAOMatCache) return obstacleAOMatCache;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(26, 20, 18, 0.72)');
  grad.addColorStop(0.55, 'rgba(26, 20, 18, 0.36)');
  grad.addColorStop(1, 'rgba(26, 20, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  applyWorldCurve(mat, 'curvedObsAO');
  obstacleAOMatCache = mat;
  return mat;
}
let obstacleAOMatCache: THREE.MeshBasicMaterial | null = null;

export function createObstacleMesh(kind: ObstacleKind): { group: THREE.Group; halfZ: number; height: number; jumpable: boolean; slideable: boolean } {
  const glbClone = kind === 'sign' ? null : cloneObstacleModel(kind);
  if (glbClone) {
    const wrap = new THREE.Group();
    wrap.add(glbClone);
    if (kind === 'barrier') {
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.4), getObstacleAOMat());
      ao.rotation.x = -Math.PI / 2;
      ao.position.y = 0.02;
      wrap.add(ao);
    } else if (kind === 'van') {
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 4.9), getObstacleAOMat());
      ao.rotation.x = -Math.PI / 2;
      ao.position.y = 0.02;
      wrap.add(ao);
    } else if (kind === 'tram') {
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 9.4), getObstacleAOMat());
      ao.rotation.x = -Math.PI / 2;
      ao.position.y = 0.02;
      wrap.add(ao);
    } else if (kind === 'bike') {
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.3), getObstacleAOMat());
      ao.rotation.x = -Math.PI / 2;
      ao.position.y = 0.02;
      wrap.add(ao);
    }
    return { group: wrap, ...OBSTACLE_SPECS[kind] };
  }

  const g = new THREE.Group();

  if (kind === 'barrier') {
    const redMat = makeToon({ color: 0xdc2626 });
    const darkMat = makeToon({ color: 0x334155 });
    const stripeMat = makeToon({ map: getBarrierTex(), color: 0xffffff, side: THREE.DoubleSide });

    // Wide sturdy feet + angled sawhorse legs
    for (const sx of [-0.78, 0.78]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.78), redMat);
      foot.position.set(sx, 0.07, 0);
      foot.castShadow = true;
      addOutline(foot, 1.05);
      g.add(foot);

      const legF = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.02, 0.14), redMat);
      legF.position.set(sx, 0.56, 0.18);
      legF.rotation.x = -0.22;
      legF.castShadow = true;
      addOutline(legF, 1.05);
      g.add(legF);

      const legB = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.02, 0.14), redMat);
      legB.position.set(sx, 0.56, -0.18);
      legB.rotation.x = 0.22;
      addOutline(legB, 1.05);
      g.add(legB);
    }

    // Bold diagonal red-and-white crossbar facing STRAIGHT toward the camera (+Z) — NO thick hull eating stripes!
    const boardCore = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.42, 0.16), redMat);
    boardCore.position.set(0, 0.88, 0);
    boardCore.castShadow = true;
    addOutline(boardCore, 1.03);
    g.add(boardCore);

    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(1.90, 0.40), stripeMat);
    frontFace.position.set(0, 0.88, 0.088);
    g.add(frontFace);

    const backFace = new THREE.Mesh(new THREE.PlaneGeometry(1.90, 0.40), stripeMat);
    backFace.position.set(0, 0.88, -0.088);
    backFace.rotation.y = Math.PI;
    g.add(backFace);

    // Round dark bolt caps
    for (const sx of [-0.78, 0.78]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 12), darkMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(sx, 0.88, 0.01);
      g.add(cap);
    }

    return { group: g, halfZ: 0.45, height: 1.12, jumpable: true, slideable: false };
  }

  if (kind === 'sign') {
    const ironMat = makeToon({ color: 0x334155 });
    const redMat = makeToon({ color: 0xdc2626 });
    const yellowMat = makeToon({ color: 0xfacc15 });
    const stripeMat = makeToon({ map: getBarrierTex(), color: 0xffffff, side: THREE.DoubleSide });

    // Slim iron support posts flanking the open slide gap (clear width 2.0m, clearance height 1.28m)
    for (const sx of [-1.06, 1.06]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.56), ironMat);
      foot.position.set(sx, 0.05, 0);
      foot.castShadow = true;
      addOutline(foot, 1.04);
      g.add(foot);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.35, 0.11), ironMat);
      post.position.set(sx, 1.175, 0);
      post.castShadow = true;
      addOutline(post, 1.04);
      g.add(post);

      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), yellowMat);
      cap.position.set(sx, 2.38, 0);
      g.add(cap);
    }

    // Overhead clearance signboard spanning y = 1.28..1.98
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.70, 0.16), redMat);
    board.position.set(0, 1.63, 0);
    board.castShadow = true;
    addOutline(board, 1.03);
    g.add(board);

    const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 0.62), stripeMat);
    frontFace.position.set(0, 1.63, 0.088);
    g.add(frontFace);

    const backFace = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 0.62), stripeMat);
    backFace.position.set(0, 1.63, -0.088);
    backFace.rotation.y = Math.PI;
    g.add(backFace);

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.11, 0.20), yellowMat);
    topBar.position.set(0, 2.04, 0);
    addOutline(topBar, 1.03);
    g.add(topBar);

    const ao = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.0), getObstacleAOMat());
    ao.rotation.x = -Math.PI / 2;
    ao.position.y = 0.02;
    g.add(ao);

    return { group: g, halfZ: 0.45, height: 2.45, jumpable: false, slideable: true };
  }

  if (kind === 'van') {
    const yellowMat = makeToon({ color: 0xfacc15 });
    const lightYellow = makeToon({ color: 0xfef08a });
    const glassMat = makeToon({ color: 0x7dd3fc });
    const wheelMat = makeToon({ color: 0x1f2937 });
    const rimMat = makeToon({ color: 0xe2e8f0 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const trimMat = makeToon({ color: 0x475569 });

    // Main rounded body
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.98, 4.1), yellowMat);
    body.position.set(0, 1.24, 0);
    body.castShadow = true;
    addOutline(body, 1.03);
    g.add(body);

    // Rounded vintage roof cap
    const roof = new THREE.Mesh(new THREE.CapsuleGeometry(0.92, 2.2, 6, 12), lightYellow);
    roof.rotation.x = Math.PI / 2;
    roof.scale.set(1.0, 1.0, 0.24);
    roof.position.set(0, 2.22, 0);
    addOutline(roof, 1.035);
    g.add(roof);

    // Front (+Z facing player!) windshield, headlights, silver grille & bumper
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.72, 0.08), glassMat);
    windshield.position.set(0, 1.72, 2.04);
    g.add(windshield);

    for (const sx of [-0.62, 0.62]) {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 14), lampMat);
      hl.rotation.x = Math.PI / 2;
      hl.position.set(sx, 0.88, 2.04);
      g.add(hl);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.03, 6, 14), rimMat);
      ring.position.set(sx, 0.88, 2.08);
      g.add(ring);

      // Rear taillights (-Z)
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.08), tailMat);
      tl.position.set(sx, 0.92, -2.05);
      g.add(tl);
    }

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.42, 0.08), trimMat);
    grille.position.set(0, 0.85, 2.05);
    g.add(grille);

    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.22, 0.24), rimMat);
    bumperF.position.set(0, 0.46, 2.08);
    addOutline(bumperF, 1.04);
    g.add(bumperF);

    // 4 chunky wheels with hubcaps
    for (const sx of [-0.96, 0.96]) {
      for (const sz of [-1.25, 1.25]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.28, 14), wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(sx, 0.40, sz);
        addOutline(w, 1.06);
        g.add(w);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.30, 10), rimMat);
        cap.rotation.z = Math.PI / 2;
        cap.position.set(sx, 0.40, sz);
        g.add(cap);
      }
    }

    return { group: g, halfZ: 2.1, height: 2.55, jumpable: false, slideable: false };
  }

  if (kind === 'tram') {
    const blueMat = makeToon({ color: 0x2574bd });
    const creamMat = makeToon({ color: 0xfefce8 });
    const roofMat = makeToon({ color: 0x475569 });
    const glassMat = makeToon({ color: 0x7dd3fc });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const darkMat = makeToon({ color: 0x1e293b });

    // Lower sky-blue hull
    const lower = new THREE.Mesh(new THREE.BoxGeometry(2.02, 1.38, 8.6), blueMat);
    lower.position.set(0, 1.05, 0);
    lower.castShadow = true;
    addOutline(lower, 1.022);
    g.add(lower);

    // Upper cream passenger body
    const upper = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.32, 8.5), creamMat);
    upper.position.set(0, 2.38, 0);
    upper.castShadow = true;
    addOutline(upper, 1.022);
    g.add(upper);

    // Rounded roof & pantograph
    const roof = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 6.7, 6, 12), roofMat);
    roof.rotation.x = Math.PI / 2;
    roof.scale.set(1.0, 1.0, 0.25);
    roof.position.set(0, 3.05, 0);
    g.add(roof);

    // Pantograph
    for (const sx of [-0.35, 0.35]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.0, 6), darkMat);
      arm.position.set(sx, 3.55, 1.5);
      arm.rotation.z = sx > 0 ? 0.38 : -0.38;
      g.add(arm);
    }
    const wireBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.08), darkMat);
    wireBar.position.set(0, 4.02, 1.5);
    g.add(wireBar);

    // Front headlight & windshield facing player (+Z)
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.92, 0.08), glassMat);
    ws.position.set(0, 2.36, 4.26);
    g.add(ws);

    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 14), lampMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 1.12, 4.30);
    g.add(hl);

    // Side windows
    for (let sz = -3.0; sz <= 3.0; sz += 1.5) {
      for (const sx of [-1.01, 1.01]) {
        const sw = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.85, 1.05), glassMat);
        sw.position.set(sx, 2.36, sz);
        g.add(sw);
      }
    }

    // Rail bogies
    for (const sz of [-2.8, 2.8]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.42, 1.5), darkMat);
      b.position.set(0, 0.22, sz);
      g.add(b);
    }

    return { group: g, halfZ: 4.35, height: 3.3, jumpable: false, slideable: false };
  }

  // Pastry Cargo Bike (kanelbullar + flowers + spoked wheels + frame!)
  const woodMat = makeToon({ color: 0xa66a38 });
  const blueFrameMat = makeToon({ color: 0x1d4e89 });
  const wheelMat = makeToon({ color: 0x1f2937 });
  const rimMat = makeToon({ color: 0xcbd5e1 });
  const bunMat = makeToon({ color: 0xd98a36 });
  const pinkMat = makeToon({ color: 0xf472b6 });
  const greenMat = makeToon({ color: 0x22c55e });

  // Front wooden cargo box
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.62, 1.05), woodMat);
  box.position.set(0, 0.62, 0.35);
  box.castShadow = true;
  addOutline(box, 1.045);
  g.add(box);

  // Golden cinnamon buns & flowers peeking out!
  for (let i = 0; i < 6; i++) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), bunMat);
    bun.scale.set(1.0, 0.68, 1.0);
    bun.position.set(-0.32 + (i % 3) * 0.32, 0.96, 0.14 + Math.floor(i / 3) * 0.34);
    addOutline(bun, 1.08);
    g.add(bun);
  }
  const bouquet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), greenMat);
  bouquet.position.set(0.32, 1.0, 0.62);
  g.add(bouquet);
  const flower = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), pinkMat);
  flower.position.set(0.34, 1.12, 0.62);
  g.add(flower);

  // Bike twin-tube frame + saddle + handlebars
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.92, 8), blueFrameMat);
  stem.position.set(0, 0.88, -0.35);
  stem.rotation.x = 0.25;
  g.add(stem);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.78, 8), wheelMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.28, -0.25);
  g.add(bar);
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.32), wheelMat);
  saddle.position.set(0, 1.04, -0.78);
  g.add(saddle);

  // Three spoked wheels (2 front flanking box, 1 rear)
  const wheelCoords: [number, number, number][] = [
    [-0.66, 0.38, 0.35],
    [0.66, 0.38, 0.35],
    [0, 0.38, -0.82],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.06, 8, 18), wheelMat);
    tire.rotation.y = Math.PI / 2;
    tire.position.set(wx, wy, wz);
    tire.castShadow = true;
    g.add(tire);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 8), rimMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(wx, wy, wz);
    g.add(hub);
  }

  return { group: g, halfZ: 0.95, height: 1.18, jumpable: true, slideable: false };
}

export function createPickupMesh(kind: PickupKind): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'doc') {
    // Crisp glowing DoubleSide tax document plane (UVs ALWAYS intact — zero brown slabs!)
    const tex = getDocTex();
    const mat = makeToon({
      map: tex,
      color: 0xffffff,
      emissive: 0xfff8e2,
      emissiveIntensity: 0.24,
      side: THREE.DoubleSide,
    });
    const sheetGeo = new THREE.PlaneGeometry(0.46, 0.60, 6, 8);
    const sPos = sheetGeo.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      const x = sPos.getX(i);
      const y = sPos.getY(i);
      const curl = Math.sin(x * 3.8 + y * 2.4) * 0.036 + x * y * 0.18;
      sPos.setZ(i, curl);
    }
    sheetGeo.computeVertexNormals();
    const sheet = new THREE.Mesh(sheetGeo, mat);
    sheet.rotation.z = -0.08;
    sheet.castShadow = false;
    g.add(sheet);

    // Soft radial golden glow behind sheet
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.80, 0.80), getDocGlowMat());
    glow.position.z = -0.04;
    g.add(glow);

    // 6 crisp twinkling 4-point gold star sparkles around the document
    const sparkleGeo = new THREE.PlaneGeometry(0.095, 0.095);
    const sparkleMat = getDocSparkleMat();
    const sparkleOffsets: [number, number][] = [
      [-0.29, 0.27],
      [0.30, 0.24],
      [-0.31, -0.02],
      [0.31, -0.03],
      [-0.25, -0.27],
      [0.26, -0.25],
    ];
    const sparkles: THREE.Mesh[] = [];
    for (const [sx, sy] of sparkleOffsets) {
      const sp = new THREE.Mesh(sparkleGeo, sparkleMat);
      sp.position.set(sx, sy, 0.05);
      g.add(sp);
      sparkles.push(sp);
    }
    g.userData.sparkles = sparkles;
    g.scale.setScalar(1.0);
    return g;
  }

  // Magnet Pickup
  const redMat = makeToon({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.25 });
  const silverMat = makeToon({ color: 0xe2e8f0, emissive: 0x94a3b8, emissiveIntensity: 0.2 });

  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.11, 10, 18, Math.PI), redMat);
  addOutline(arc, 1.07);
  g.add(arc);

  for (const sx of [-0.32, 0.32]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 10), redMat);
    leg.position.set(sx, -0.11, 0);
    addOutline(leg, 1.07);
    g.add(leg);

    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.12, 10), silverMat);
    tip.position.set(sx, -0.26, 0);
    addOutline(tip, 1.07);
    g.add(tip);
  }
  return g;
}
