import * as THREE from 'three';

export const curveUniforms = {
  uCurveX: { value: -0.0019 },
  uCurveY: { value: -0.00012 },
};

let sharedGradientMap: THREE.DataTexture | null = null;

export function getToonGradient(): THREE.DataTexture {
  if (sharedGradientMap) return sharedGradientMap;
  // Airy warm golden-sunlit vs cool blue-violet shadow 4-band storybook cel ramp
  const data = new Uint8Array([
    148, 158, 184, 255, // cool blue-violet Stockholm shadow
    190, 194, 206, 255, // mid-shadow
    228, 226, 222, 255, // warm midtone
    255, 253, 246, 255, // golden sunlit highlight
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return tex;
}

export function applyWorldCurve(mat: THREE.Material, cacheTag = 'curved'): void {
  mat.customProgramCacheKey = () => `${cacheTag}_v1`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCurveX = curveUniforms.uCurveX;
    shader.uniforms.uCurveY = curveUniforms.uCurveY;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uCurveX;
        uniform float uCurveY;`
      )
      .replace(
        '#include <project_vertex>',
        `vec4 mvPosition = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        vec4 worldPos = modelMatrix * mvPosition;
        float distZ = max(0.0, -worldPos.z - 2.0);
        worldPos.x += distZ * distZ * uCurveX;
        worldPos.y += distZ * distZ * uCurveY;
        mvPosition = viewMatrix * worldPos;
        gl_Position = projectionMatrix * mvPosition;`
      );
  };
}

export interface ToonOpts {
  color?: THREE.ColorRepresentation;
  map?: THREE.Texture | null;
  normalMap?: THREE.Texture | null;
  normalScale?: THREE.Vector2;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  side?: THREE.Side;
  transparent?: boolean;
  opacity?: number;
  alphaTest?: number;
  depthWrite?: boolean;
  polygonOffset?: boolean;
  polygonOffsetFactor?: number;
  curved?: boolean;
}

export function makeToon(opts: ToonOpts): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color: opts.color ?? 0xffffff,
    map: opts.map ?? null,
    normalMap: opts.normalMap ?? null,
    normalScale: opts.normalScale ?? new THREE.Vector2(1, 1),
    gradientMap: getToonGradient(),
    emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    side: opts.side ?? THREE.FrontSide,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    alphaTest: opts.alphaTest ?? 0,
    depthWrite: opts.depthWrite ?? true,
    polygonOffset: opts.polygonOffset ?? false,
    polygonOffsetFactor: opts.polygonOffsetFactor ?? 0,
  });
  if (opts.curved !== false) {
    const tag =
      opts.map && opts.normalMap
        ? 'toon_map_nrm'
        : opts.map
          ? 'toon_map'
          : opts.normalMap
            ? 'toon_nrm'
            : 'toon_solid';
    applyWorldCurve(mat, tag);
  }
  return mat;
}

const outlineMatCurved = new THREE.MeshBasicMaterial({
  color: 0x241d1c,
  side: THREE.BackSide,
});
applyWorldCurve(outlineMatCurved, 'outline_curved');

const outlineMatStraight = new THREE.MeshBasicMaterial({
  color: 0x241d1c,
  side: THREE.BackSide,
});

const softBuildingOutlineMat = new THREE.MeshBasicMaterial({
  color: 0x352822,
  side: THREE.BackSide,
  transparent: true,
  opacity: 0.62,
});
applyWorldCurve(softBuildingOutlineMat, 'outline_soft_curved');

const softBuildingOutlineStraight = new THREE.MeshBasicMaterial({
  color: 0x352822,
  side: THREE.BackSide,
  transparent: true,
  opacity: 0.62,
});

export function addOutline(
  mesh: THREE.Mesh,
  thickness = 1.045,
  curved = true
): THREE.Mesh {
  const hull = new THREE.Mesh(
    mesh.geometry,
    curved ? outlineMatCurved : outlineMatStraight
  );
  hull.scale.setScalar(thickness);
  hull.castShadow = false;
  hull.receiveShadow = false;
  hull.renderOrder = -1;
  mesh.add(hull);
  return hull;
}

export function addSoftOutline(
  mesh: THREE.Mesh,
  thickness = 1.008,
  curved = true
): THREE.Mesh {
  const hull = new THREE.Mesh(
    mesh.geometry,
    curved ? softBuildingOutlineMat : softBuildingOutlineStraight
  );
  hull.scale.setScalar(thickness);
  hull.castShadow = false;
  hull.receiveShadow = false;
  hull.renderOrder = -1;
  mesh.add(hull);
  return hull;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createCobbleTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // Calm warm sandstone mortar matching Gamla Stan concept art
  ctx.fillStyle = '#9c907f';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle organic mortar patches
  for (let m = 0; m < 18; m++) {
    const hm = Math.sin(m * 71.3 + 4.1) * 19381.7;
    const fm = hm - Math.floor(hm);
    const hm2 = Math.sin(m * 43.9 + 9.2) * 12941.3;
    const fm2 = hm2 - Math.floor(hm2);
    ctx.fillStyle = m % 2 === 0 ? 'rgba(138, 126, 110, 0.14)' : 'rgba(170, 158, 140, 0.12)';
    ctx.beginPath();
    ctx.ellipse(fm * 512, fm2 * 512, 40 + fm * 55, 32 + fm2 * 48, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const rows = 12;
  const rowH = 512 / rows;
  const shades = ['#bfb39e', '#b4a793', '#c8bca7', '#aba08d', '#b9ad99', '#cfc4b0', '#b2a694'];

  for (let r = 0; r < rows; r++) {
    const cols = 11;
    const colW = 512 / cols;
    const shift = (r % 2) * (colW * 0.48) + ((r % 3) - 1) * (colW * 0.12);
    for (let k = -1; k <= cols + 1; k++) {
      // Higher organic size jitter (±22% width, ±14% height)
      const hash = Math.sin(r * 127.1 + (k + 12) * 311.7) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const jitterW = (frac - 0.5) * 0.44 * colW;
      const hash2 = Math.sin(r * 269.5 + (k + 12) * 183.3) * 29432.1234;
      const frac2 = hash2 - Math.floor(hash2);
      const jitterH = (frac2 - 0.5) * 0.28 * rowH;
      const x = k * colW + shift + 2.5 - jitterW * 0.5;
      const y = r * rowH + 2.5 - jitterH * 0.5;
      const w = Math.max(12, colW - 5.2 + jitterW);
      const h = Math.max(12, rowH - 5.2 + jitterH);
      ctx.fillStyle = shades[(r * 7 + (k + 14) * 3 + Math.floor(frac * shades.length)) % shades.length];
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 10);
      ctx.fill();
      // Gentle top-left highlight & bottom-right bevel shadow
      ctx.fillStyle = 'rgba(255, 248, 232, 0.16)';
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 1.5, Math.max(4, w - 7), h * 0.34, 5);
      ctx.fill();
      ctx.fillStyle = 'rgba(42, 34, 28, 0.10)';
      ctx.beginPath();
      ctx.roundRect(x + 4, y + h * 0.66, Math.max(4, w - 5), h * 0.28, 5);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.4, 5.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 16;
  return tex;
}

export function createPaverTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#887964';
  ctx.fillRect(0, 0, 512, 512);

  // Crisp 4x4 staggered brick-bond warm beige flagstones matching Gamla Stan sidewalks
  const rows = 4;
  const cols = 4;
  const cw = 512 / cols;
  const ch = 512 / rows;
  const shades = ['#d9ccb4', '#d1c2a9', '#e0d4be', '#cabba1', '#d6c8af', '#cdbfa6'];
  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (cw * 0.5);
    for (let k = -1; k <= cols; k++) {
      const x = k * cw + shift;
      const y = r * ch;
      ctx.fillStyle = shades[(r * 5 + (k + 4) * 3) % shades.length];
      ctx.fillRect(x + 3, y + 3, cw - 6, ch - 6);
      // Top-left bevel highlight
      ctx.fillStyle = 'rgba(255, 250, 238, 0.26)';
      ctx.fillRect(x + 4, y + 4, cw - 10, 8);
      ctx.fillRect(x + 4, y + 4, 6, ch - 10);
      // Bottom-right bevel shadow
      ctx.fillStyle = 'rgba(42, 34, 28, 0.18)';
      ctx.fillRect(x + 6, y + ch - 12, cw - 10, 8);
      ctx.fillRect(x + cw - 10, y + 6, 6, ch - 10);
    }
  }
  ctx.strokeStyle = '#887964';
  ctx.lineWidth = 6;
  for (let r = 0; r <= rows; r++) {
    const y = r * ch;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }
  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (cw * 0.5);
    for (let k = -1; k <= cols; k++) {
      const x = k * cw + shift;
      ctx.beginPath();
      ctx.moveTo(x, r * ch);
      ctx.lineTo(x, (r + 1) * ch);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.8, 5.4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 16;
  return tex;
}

export function createStuccoTexture(hex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);

  // Soft vertical warmth shading (top slightly sunlit, base grounded)
  const shade = ctx.createLinearGradient(0, 0, 0, 256);
  shade.addColorStop(0, 'rgba(255, 248, 225, 0.14)');
  shade.addColorStop(0.7, 'rgba(255, 248, 225, 0)');
  shade.addColorStop(1, 'rgba(40, 20, 10, 0.11)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFacadeTexture(
  wallHex: string,
  upperFloors: number,
  widthM: number,
  heightM: number,
  pedimentStyle = 0,
  variant = 0
): THREE.CanvasTexture {
  const W = 512;
  const H = Math.round((512 * heightM) / widthM);
  const pxPerM = 512 / widthM;
  const toY = (yM: number): number => H - yM * pxPerM;
  const vIdx = ((variant % 4) + 4) % 4;

  // Subtle per-variant plaster hue/brightness offset (~±6%)
  const baseCol = new THREE.Color(wallHex);
  const hsl = { h: 0, s: 0, l: 0 };
  baseCol.getHSL(hsl);
  const hShifts = [0, 0.012, -0.014, 0.006];
  const sShifts = [0, -0.05, 0.04, -0.02];
  const lShifts = [0, 0.045, -0.05, 0.02];
  baseCol.setHSL(
    (hsl.h + hShifts[vIdx] + 1) % 1,
    Math.min(1, Math.max(0, hsl.s + sShifts[vIdx])),
    Math.min(0.95, Math.max(0.15, hsl.l + lShifts[vIdx]))
  );
  const trimShades = ['#faf4e6', '#efe4cc', '#f3ead6', '#e9dec5'];
  const trimCol = trimShades[vIdx];

  const [c, ctx] = makeCanvas(W, H);
  ctx.fillStyle = `#${baseCol.getHexString()}`;
  ctx.fillRect(0, 0, W, H);

  // Soft plaster vertical warmth & grounded base gradient
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(255, 248, 228, 0.16)');
  shade.addColorStop(0.62, 'rgba(255, 248, 228, 0.0)');
  shade.addColorStop(0.90, 'rgba(46, 30, 18, 0.18)');
  shade.addColorStop(1, 'rgba(38, 24, 14, 0.28)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  // Organic painted stucco mottling blotches unique to variant
  for (let i = 0; i < 42; i++) {
    const h1 = Math.sin(i * 91.7 + pedimentStyle * 13.3 + widthM * 7.1 + vIdx * 37.9) * 43758.5;
    const f1 = h1 - Math.floor(h1);
    const h2 = Math.sin(i * 53.1 + upperFloors * 17.9 + vIdx * 23.1) * 29431.2;
    const f2 = h2 - Math.floor(h2);
    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(255, 246, 225, 0.075)'
        : i % 3 === 1
          ? 'rgba(62, 36, 22, 0.09)'
          : 'rgba(110, 74, 48, 0.065)';
    ctx.beginPath();
    ctx.ellipse(f1 * W, f2 * H * 0.88, 20 + f1 * 48, 12 + f2 * 30, (f1 - 0.5) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle vertical rain/weathering streaks under top cornice
  for (let s = 0; s < 14; s++) {
    const hs = Math.sin(s * 67.3 + vIdx * 19.7 + widthM * 5.2) * 19283.4;
    const fs = hs - Math.floor(hs);
    const sx = fs * W;
    const sw = 6 + (s % 4) * 5;
    const sh = 24 + ((s * 17 + vIdx * 11) % 68);
    const stGrad = ctx.createLinearGradient(0, toY(heightM - 0.36), 0, toY(heightM - 0.36) + sh);
    stGrad.addColorStop(0, 'rgba(54, 38, 28, 0.16)');
    stGrad.addColorStop(1, 'rgba(54, 38, 28, 0)');
    ctx.fillStyle = stGrad;
    ctx.fillRect(sx, toY(heightM - 0.36), sw, sh);
  }

  // Subtle corner pilasters (warm cream edge molding with crisp ink edge)
  const pilW = 0.24 * pxPerM;
  ctx.fillStyle = 'rgba(250, 242, 224, 0.28)';
  ctx.fillRect(0, 0, pilW, H);
  ctx.fillRect(W - pilW, 0, pilW, H);
  ctx.fillStyle = 'rgba(42, 32, 28, 0.32)';
  ctx.fillRect(pilW, 0, 2.5, H);
  ctx.fillRect(W - pilW - 2.5, 0, 2.5, H);

  // === RUSTICATED BEIGE STONE GROUND FLOOR (0..3.4m) ===
  const gfH = 3.4;
  const gfTopY = toY(gfH);
  const gfColors = ['#d9cbb0', '#d1c2a6', '#ddd0b7', '#cabba0'];
  ctx.fillStyle = gfColors[vIdx];
  ctx.fillRect(0, gfTopY, W, H - gfTopY);

  // Subtle vertical ground-floor gradient
  const gfShade = ctx.createLinearGradient(0, gfTopY, 0, H);
  gfShade.addColorStop(0, 'rgba(255, 250, 238, 0.10)');
  gfShade.addColorStop(0.82, 'rgba(70, 52, 36, 0.08)');
  gfShade.addColorStop(1, 'rgba(42, 30, 22, 0.30)');
  ctx.fillStyle = gfShade;
  ctx.fillRect(0, gfTopY, W, H - gfTopY);

  // Ashlar courses every ~0.45m with staggered vertical joints
  const courseM = 0.45;
  const courses = Math.ceil(gfH / courseM);
  for (let row = 0; row < courses; row++) {
    const yBottom = row * courseM;
    const yTop = Math.min(gfH, yBottom + courseM);
    const pyTop = toY(yTop);
    const pyBot = toY(yBottom);
    const bh = pyBot - pyTop;
    const blockCount = 6;
    const bw = W / blockCount;
    const off = (row % 2) * (bw * 0.5);
    for (let b = -1; b <= blockCount; b++) {
      const bx = b * bw + off;
      const hash = Math.sin(row * 31.7 + (b + 5) * 73.1 + vIdx * 11.3) * 4375.5;
      const f = hash - Math.floor(hash);
      ctx.fillStyle = f > 0.5 ? 'rgba(255, 248, 230, 0.09)' : 'rgba(92, 74, 54, 0.085)';
      ctx.fillRect(bx + 1, pyTop + 1, bw - 2, Math.max(1, bh - 2));
      // Staggered vertical groove
      ctx.fillStyle = 'rgba(56, 42, 32, 0.28)';
      ctx.fillRect(bx, pyTop, 2, bh);
    }
    // Horizontal ashlar groove + slight bevel highlight
    ctx.fillStyle = 'rgba(54, 40, 30, 0.34)';
    ctx.fillRect(0, pyBot - 2, W, 2.5);
    ctx.fillStyle = 'rgba(255, 250, 240, 0.22)';
    ctx.fillRect(0, pyBot + 0.5, W, 1.5);
  }

  // Dark plinth base strip right along sidewalk
  const plinthY = toY(0.45);
  ctx.fillStyle = '#978b79';
  ctx.fillRect(0, plinthY, W, H - plinthY);
  ctx.fillStyle = 'rgba(42, 32, 26, 0.45)';
  ctx.fillRect(0, plinthY, W, 3.5);

  const floorStart = 3.65;
  const floorH = 2.7;
  const outlineCol = '#2a201c';

  // Molded cornice & string-course bands with crisp toon ink outline
  const drawCornice = (yM: number, thickM: number): void => {
    const ch = thickM * pxPerM;
    const cy = toY(yM + thickM);
    ctx.fillStyle = trimCol;
    ctx.fillRect(0, cy, W, ch);
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(W, cy);
    ctx.moveTo(0, cy + ch);
    ctx.lineTo(W, cy + ch);
    ctx.stroke();
    ctx.fillStyle = 'rgba(42, 28, 18, 0.30)';
    ctx.fillRect(0, cy + ch + 1, W, 6);
  };

  // Prominent string course above ground floor
  drawCornice(gfH, 0.24);
  for (let f = 1; f < upperFloors; f++) {
    drawCornice(floorStart + f * floorH - 0.14, 0.12);
  }
  // Top roof cornice band
  drawCornice(heightM - 0.38, 0.34);

  // Window columns: 2 for 5m narrow houses, 3 for 6–7m houses
  const cols = widthM <= 5.5 ? [0.29, 0.71] : [0.19, 0.5, 0.81];
  const winWM = widthM <= 5.5 ? 1.06 : 1.08;
  const winHM = 1.72;
  const frameM = 0.1;

  for (let f = 0; f < upperFloors; f++) {
    const centerYM = floorStart + (f + 0.48) * floorH;
    for (let ci = 0; ci < cols.length; ci++) {
      const frac = cols[ci];
      const cx = widthM * frac * pxPerM;
      const ww = winWM * pxPerM;
      const wh = winHM * pxPerM;
      const fw = frameM * pxPerM;
      const left = cx - ww / 2;
      const top = toY(centerYM + winHM / 2);

      // Soft cast shadow beneath sill & right side + faint rain streak under sill
      ctx.fillStyle = 'rgba(42, 26, 18, 0.24)';
      ctx.fillRect(left + 5, top + 7, ww + 2, wh + 7);
      const dripGrad = ctx.createLinearGradient(0, top + wh + 6, 0, top + wh + 36);
      dripGrad.addColorStop(0, 'rgba(54, 38, 28, 0.14)');
      dripGrad.addColorStop(1, 'rgba(54, 38, 28, 0)');
      ctx.fillStyle = dripGrad;
      ctx.fillRect(left - 2, top + wh + 6, ww + 4, 30);

      // Outer window surround in varied warm trim shade with crisp ink outline
      ctx.fillStyle = trimCol;
      ctx.fillRect(left, top, ww, wh);
      ctx.strokeStyle = outlineCol;
      ctx.lineWidth = 3.0;
      ctx.strokeRect(left, top, ww, wh);

      // Dark recessed inner reveal
      const gx = left + fw;
      const gy = top + fw;
      const gw = ww - fw * 2;
      const gh = wh - fw * 2;
      ctx.fillStyle = '#202933';
      ctx.fillRect(gx - 3, gy - 3, gw + 6, gh + 6);

      // Per-pane varied glass: mix cool sky-blue reflections with warm amber-lit interior lower panes
      const paneHash = Math.abs(Math.sin((vIdx + 1) * 43.1 + f * 17.3 + ci * 29.7) * 100);
      const isWarmWindow = paneHash % 3 < 0.9;
      const gGrad = ctx.createLinearGradient(0, gy, 0, gy + gh);
      if (isWarmWindow) {
        gGrad.addColorStop(0, '#4f6d8a');
        gGrad.addColorStop(0.45, '#798994');
        gGrad.addColorStop(0.75, '#c99c62');
        gGrad.addColorStop(1, '#e8bc78');
      } else {
        gGrad.addColorStop(0, '#3e668a');
        gGrad.addColorStop(0.55, '#6893b6');
        gGrad.addColorStop(1, '#9fc2dc');
      }
      ctx.fillStyle = gGrad;
      ctx.fillRect(gx, gy, gw, gh);

      // Subtle per-pane dark curtain/interior depth variation
      if ((vIdx + f + ci) % 2 === 0) {
        ctx.fillStyle = 'rgba(20, 28, 38, 0.20)';
        ctx.fillRect(gx, gy, gw * 0.22, gh);
        ctx.fillRect(gx + gw * 0.78, gy, gw * 0.22, gh);
      }

      // Deeper inner top/left shadow for recessed window depth
      ctx.fillStyle = 'rgba(16, 26, 38, 0.38)';
      ctx.fillRect(gx, gy, gw, 10);
      ctx.fillRect(gx, gy, 8, gh);

      // Diagonal soft glass reflection sheen
      ctx.save();
      ctx.beginPath();
      ctx.rect(gx, gy, gw, gh);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.beginPath();
      ctx.moveTo(gx + gw * 0.08, gy + gh);
      ctx.lineTo(gx + gw * 0.34, gy + gh);
      ctx.lineTo(gx + gw * 0.72, gy);
      ctx.lineTo(gx + gw * 0.46, gy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Cream 2×3 mullions with crisp ink outline
      const mulW = Math.max(4, Math.round(0.06 * pxPerM));
      ctx.fillStyle = trimCol;
      ctx.fillRect(cx - mulW / 2, gy, mulW, gh);
      ctx.fillRect(gx, gy + gh * 0.33 - mulW / 2, gw, mulW);
      ctx.fillRect(gx, gy + gh * 0.67 - mulW / 2, gw, mulW);
      ctx.strokeStyle = outlineCol;
      ctx.lineWidth = 2.0;
      ctx.strokeRect(cx - mulW / 2, gy, mulW, gh);
      ctx.strokeRect(gx, gy + gh * 0.33 - mulW / 2, gw, mulW);
      ctx.strokeRect(gx, gy + gh * 0.67 - mulW / 2, gw, mulW);

      // Molded window sill with crisp ink outline
      const sillW = 1.28 * pxPerM;
      const sillH = 0.1 * pxPerM;
      const sillX = cx - sillW / 2;
      const sillY = top + wh - 1;
      ctx.fillStyle = trimCol;
      ctx.fillRect(sillX, sillY, sillW, sillH);
      ctx.strokeStyle = outlineCol;
      ctx.lineWidth = 3.0;
      ctx.strokeRect(sillX, sillY, sillW, sillH);

      // Floor 1 (first upper floor) pediments alternate triangular & segmental arch
      if (f === 0) {
        const useArch = (pedimentStyle + ci + vIdx) % 2 === 1;
        const pedW = 1.32 * pxPerM;
        const pedH = 0.34 * pxPerM;
        const baseY = top - 2;
        ctx.fillStyle = trimCol;
        ctx.strokeStyle = outlineCol;
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        if (useArch) {
          ctx.moveTo(cx - pedW / 2, baseY);
          ctx.quadraticCurveTo(cx, baseY - pedH * 1.4, cx + pedW / 2, baseY);
          ctx.closePath();
        } else {
          ctx.moveTo(cx - pedW / 2, baseY);
          ctx.lineTo(cx, baseY - pedH);
          ctx.lineTo(cx + pedW / 2, baseY);
          ctx.closePath();
        }
        ctx.fill();
        ctx.stroke();
      } else {
        // Upper floors: clean molded hood + subtle keystone
        const hoodW = 1.28 * pxPerM;
        const hoodH = 0.13 * pxPerM;
        const hx = cx - hoodW / 2;
        const hy = top - hoodH - 2;
        ctx.fillStyle = trimCol;
        ctx.fillRect(hx, hy, hoodW, hoodH);
        ctx.strokeStyle = outlineCol;
        ctx.lineWidth = 3.0;
        ctx.strokeRect(hx, hy, hoodW, hoodH);
        const kw = 0.16 * pxPerM;
        const kh = 0.19 * pxPerM;
        ctx.fillStyle = '#e6dac2';
        ctx.fillRect(cx - kw / 2, hy - (kh - hoodH) * 0.35, kw, kh);
        ctx.strokeRect(cx - kw / 2, hy - (kh - hoodH) * 0.35, kw, kh);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}


export function createAwningTexture(baseColor: string, stripeColor?: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.clearRect(0, 0, 256, 128);
  // Solid or alternating striped canvas fabric body
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 98);
  if (stripeColor) {
    ctx.fillStyle = stripeColor;
    for (let x = 0; x < 256; x += 64) {
      ctx.fillRect(x, 0, 32, 98);
    }
  }

  // Subtle woven panel seam lines
  ctx.fillStyle = 'rgba(55, 38, 22, 0.08)';
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 2, 98);
  }
  // Gentle fold shadow near valance edge
  const g = ctx.createLinearGradient(0, 0, 0, 98);
  g.addColorStop(0, 'rgba(255, 250, 235, 0.18)');
  g.addColorStop(0.85, 'rgba(40, 28, 16, 0.0)');
  g.addColorStop(1, 'rgba(40, 28, 16, 0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 98);

  // Scalloped hanging valance along bottom edge (alpha-tested in world.ts)
  const scallops = 8;
  const sw = 256 / scallops;
  for (let i = 0; i < scallops; i++) {
    ctx.fillStyle = stripeColor && i % 2 === 0 ? stripeColor : baseColor;
    ctx.beginPath();
    ctx.arc(i * sw + sw * 0.5, 98, sw * 0.5, 0, Math.PI, false);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(50, 34, 22, 0.25)';
  ctx.lineWidth = 3;
  for (let i = 0; i < scallops; i++) {
    ctx.beginPath();
    ctx.arc(i * sw + sw * 0.5, 98, sw * 0.5, 0.08, Math.PI - 0.08, false);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAwningTopTexture(baseColor: string, stripeColor: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = stripeColor;
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x, 0, 32, 128);
  }
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(255, 250, 235, 0.12)');
  g.addColorStop(1, 'rgba(40, 28, 16, 0.14)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSwedishFlagTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 160);
  ctx.fillStyle = '#006aa7';
  ctx.fillRect(0, 0, 256, 160);
  ctx.fillStyle = '#fecc00';
  ctx.fillRect(0, 64, 256, 32);
  ctx.fillRect(80, 0, 32, 160);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBarrierStripeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#dc2626';
  for (let x = -128; x < 640; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 48, 0);
    ctx.lineTo(x - 16, 128);
    ctx.lineTo(x - 64, 128);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 120);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTaxDocumentTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 320);
  // Crisp glowing white paper background
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, 256, 320);
  // Crisp navy border so it pops against sunny sky & warm cobbles
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 246, 310);

  // Swedish blue official header bar
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(26, 28, 204, 34);
  ctx.fillStyle = '#fecc00';
  ctx.fillRect(26, 62, 204, 6);

  // Subtle folded top-right corner
  ctx.fillStyle = '#dbeafe';
  ctx.beginPath();
  ctx.moveTo(196, 8);
  ctx.lineTo(248, 60);
  ctx.lineTo(196, 60);
  ctx.closePath();
  ctx.fill();

  // Official form lines
  ctx.fillStyle = '#334155';
  const lines = [
    [28, 96, 198],
    [28, 122, 165],
    [28, 148, 192],
    [28, 174, 148],
    [28, 200, 186],
    [28, 226, 128],
  ];
  for (const [x, y, w] of lines) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, 10, 4);
    ctx.fill();
  }

  // Official gold seal stamp
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(192, 266, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Signature squiggle
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(30, 272);
  ctx.bezierCurveTo(55, 248, 72, 290, 98, 264);
  ctx.bezierCurveTo(112, 252, 122, 278, 144, 268);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkatteverketBackTexture(): THREE.CanvasTexture {
  // Transparent decal printed directly onto the curved vest-back mesh — NO rectangular patch border!
  const [c, ctx] = makeCanvas(512, 160);
  ctx.clearRect(0, 0, 512, 160);

  ctx.font = '900 54px "Arial Black", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(10, 22, 42, 0.92)';
  ctx.lineWidth = 10;
  ctx.strokeText('SKATTEVERKET', 256, 82, 420);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('SKATTEVERKET', 256, 82, 420);

  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createClipboardTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(192, 256);
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, 192, 256);
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(18, 22, 156, 20);
  ctx.fillStyle = '#475569';
  for (let y = 62; y <= 146; y += 22) {
    ctx.fillRect(18, y, 150, 8);
  }
  // Red AUDIT stamp diagonally
  ctx.save();
  ctx.translate(96, 186);
  ctx.rotate(-0.2);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 7;
  ctx.strokeRect(-68, -22, 136, 44);
  ctx.fillStyle = '#dc2626';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AUDIT', 0, 1);
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStorkyrkanClockTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#fefce8';
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2d4a3e';
  ctx.lineWidth = 14;
  ctx.stroke();

  // Hour ticks
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 7;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84);
    ctx.lineTo(128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102);
    ctx.stroke();
  }
  // Clock hands (10:10 iconic pose)
  ctx.strokeStyle = '#111827';
  ctx.lineCap = 'round';
  ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(82, 92); ctx.stroke();
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(128, 128); ctx.lineTo(182, 82); ctx.stroke();
  ctx.fillStyle = '#d97706';
  ctx.beginPath(); ctx.arc(128, 128, 10, 0, Math.PI * 2); ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function getPaperIconSVG(size = 20): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" aria-hidden="true">
    <path d="M6 2h9l5 5v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z" fill="#fffdf7" stroke="#1e3a8a" stroke-width="2"/>
    <path d="M14 2v6h6" fill="#dbeafe" stroke="#1e3a8a" stroke-width="1.6"/>
    <path d="M8 10h8M8 13.5h8M8 17h5" stroke="#334155" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M17.4 1.6l-0.9 4.2a1.5 1.5 0 1 0 2.9 0.6l1.1-4.8" stroke="#f59e0b" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`;
}

export function getSpeakerSVG(muted: boolean): string {
  if (muted) {
    return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
}
