import * as THREE from 'three';

export const curveUniforms = {
  uCurveX: { value: -0.00115 },
  uCurveY: { value: -0.00038 },
};

let sharedGradientMap: THREE.DataTexture | null = null;

export function getToonGradient(): THREE.DataTexture {
  if (sharedGradientMap) return sharedGradientMap;
  // Crisp 3-band Subway Surfers style cel ramp (warm dark shadow -> mid -> bright highlight)
  const data = new Uint8Array([
    138, 138, 138, 255,
    208, 208, 208, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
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
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  side?: THREE.Side;
  transparent?: boolean;
  opacity?: number;
  curved?: boolean;
}

export function makeToon(opts: ToonOpts): THREE.MeshToonMaterial {
  const mat = new THREE.MeshToonMaterial({
    color: opts.color ?? 0xffffff,
    map: opts.map ?? null,
    gradientMap: getToonGradient(),
    emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    side: opts.side ?? THREE.FrontSide,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
  if (opts.curved !== false) {
    applyWorldCurve(mat, opts.map ? 'toon_map' : 'toon_solid');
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

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

export function createCobbleTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  // Warm, softly contrasting mortar so glowing white docs & barriers pop cleanly
  ctx.fillStyle = '#6e6254';
  ctx.fillRect(0, 0, 512, 512);

  const rows = 12;
  const rowH = 512 / rows;
  const shades = ['#a89580', '#9c8b78', '#b3a08a', '#8f7f6e', '#a6927c', '#bba892'];

  for (let r = 0; r < rows; r++) {
    const cols = 8;
    const colW = 512 / cols;
    const shift = (r % 2) * (colW * 0.5);
    for (let k = -1; k <= cols; k++) {
      const x = k * colW + shift + 3;
      const y = r * rowH + 3;
      const w = colW - 6;
      const h = rowH - 6;
      ctx.fillStyle = shades[(r * 7 + (k + 10) * 3) % shades.length];
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 7);
      ctx.fill();
      // Soft top highlight on each stone
      ctx.fillStyle = 'rgba(255, 248, 235, 0.16)';
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, w - 4, h * 0.36, 4);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPaverTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#d9d0c2';
  ctx.fillRect(0, 0, 256, 256);

  const grid = 4;
  const cell = 256 / grid;
  const shades = ['#dcd3c5', '#d5ccbe', '#e0d7c9', '#d1c7b8', '#dad1c3'];
  for (let r = 0; r < grid; r++) {
    for (let k = 0; k < grid; k++) {
      ctx.fillStyle = shades[(r * 5 + k * 3) % shades.length];
      ctx.fillRect(k * cell + 2, r * cell + 2, cell - 4, cell - 4);
    }
  }
  ctx.strokeStyle = '#a89e8f';
  ctx.lineWidth = 3;
  for (let i = 0; i <= grid; i++) {
    const p = i * cell;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(256, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.2, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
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
  floors: number,
  widthM: number,
  heightM: number
): THREE.CanvasTexture {
  const W = 512;
  const H = Math.round((512 * heightM) / widthM);
  const pxPerM = 512 / widthM;
  const toY = (yM: number): number => H - yM * pxPerM;

  const [c, ctx] = makeCanvas(W, H);
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, W, H);

  // Soft vertical warmth gradient matching createStuccoTexture
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(255, 248, 225, 0.14)');
  shade.addColorStop(0.7, 'rgba(255, 248, 225, 0)');
  shade.addColorStop(1, 'rgba(40, 20, 10, 0.12)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

  // Corner pilasters (left & right, symmetric)
  const pilW = 0.28 * pxPerM;
  ctx.fillStyle = 'rgba(255, 250, 238, 0.28)';
  ctx.fillRect(0, 0, pilW, H);
  ctx.fillRect(W - pilW, 0, pilW, H);
  ctx.fillStyle = 'rgba(42, 32, 28, 0.18)';
  ctx.fillRect(pilW, 0, 2, H);
  ctx.fillRect(W - pilW - 2, 0, 2, H);

  const floorStart = 2.9;
  const floorH = 2.6;

  // Floor cornice bands between floors
  const drawCornice = (yM: number, thickM: number): void => {
    const ch = thickM * pxPerM;
    const cy = toY(yM + thickM);
    ctx.fillStyle = '#fbf6ea';
    ctx.fillRect(0, cy, W, ch);
    ctx.fillStyle = '#2a201c';
    ctx.fillRect(0, cy, W, 2);
    ctx.fillStyle = 'rgba(60, 30, 20, 0.35)';
    ctx.fillRect(0, cy + ch, W, 4);
  };

  for (let f = 0; f < floors; f++) {
    drawCornice(floorStart + f * floorH - 0.09, 0.18);
  }
  drawCornice(floorStart + floors * floorH - 0.15, 0.3);

  // 3 symmetric window columns per floor
  const cols = [0.2, 0.5, 0.8];
  const winWM = 1.1;
  const winHM = 1.55;
  const frameM = 0.11;

  for (let f = 0; f < floors; f++) {
    const centerYM = floorStart + (f + 0.5) * floorH;
    for (const frac of cols) {
      const cx = widthM * frac * pxPerM;
      const ww = winWM * pxPerM;
      const wh = winHM * pxPerM;
      const fw = frameM * pxPerM;
      const left = cx - ww / 2;
      const top = toY(centerYM + winHM / 2);

      // Subtle shutter shadow strips flanking each window
      ctx.fillStyle = 'rgba(42, 32, 28, 0.09)';
      ctx.fillRect(left - fw * 0.65, top, fw * 0.65, wh);
      ctx.fillRect(left + ww, top, fw * 0.65, wh);

      // Outer dark outline & white frame
      ctx.fillStyle = '#fdfaf2';
      ctx.fillRect(left, top, ww, wh);
      ctx.strokeStyle = '#2a201c';
      ctx.lineWidth = 3;
      ctx.strokeRect(left, top, ww, wh);

      // Glass recess with vertical sky gradient
      const gx = left + fw;
      const gy = top + fw;
      const gw = ww - fw * 2;
      const gh = wh - fw * 2;
      const gGrad = ctx.createLinearGradient(0, gy, 0, gy + gh);
      gGrad.addColorStop(0, '#4f86b3');
      gGrad.addColorStop(1, '#9fcbe8');
      ctx.fillStyle = gGrad;
      ctx.fillRect(gx, gy, gw, gh);

      // Diagonal white reflection sheen (clipped inside glass)
      ctx.save();
      ctx.beginPath();
      ctx.rect(gx, gy, gw, gh);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.moveTo(gx + gw * 0.08, gy + gh);
      ctx.lineTo(gx + gw * 0.36, gy + gh);
      ctx.lineTo(gx + gw * 0.72, gy);
      ctx.lineTo(gx + gw * 0.44, gy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // White cross mullions (vertical center, horizontal at 60% down from top)
      const mulW = Math.max(4, Math.round(0.065 * pxPerM));
      ctx.fillStyle = '#fdfaf2';
      ctx.fillRect(cx - mulW / 2, gy, mulW, gh);
      ctx.fillRect(gx, gy + gh * 0.4 - mulW / 2, gw, mulW);

      // Window sill below
      const sillW = 1.3 * pxPerM;
      const sillH = 0.1 * pxPerM;
      const sillX = cx - sillW / 2;
      const sillY = top + wh - 1;
      ctx.fillStyle = '#fdfaf2';
      ctx.fillRect(sillX, sillY, sillW, sillH);
      ctx.strokeStyle = '#2a201c';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(sillX, sillY, sillW, sillH);

      // Pediment above: triangle on floor 0, flat hood with keystone on other floors
      if (f === 0) {
        const pedW = 1.35 * pxPerM;
        const pedH = 0.38 * pxPerM;
        const baseY = top - 2;
        ctx.fillStyle = '#fdfaf2';
        ctx.beginPath();
        ctx.moveTo(cx - pedW / 2, baseY);
        ctx.lineTo(cx, baseY - pedH);
        ctx.lineTo(cx + pedW / 2, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#2a201c';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        const hoodW = 1.3 * pxPerM;
        const hoodH = 0.14 * pxPerM;
        const hx = cx - hoodW / 2;
        const hy = top - hoodH - 2;
        ctx.fillStyle = '#fdfaf2';
        ctx.fillRect(hx, hy, hoodW, hoodH);
        ctx.strokeStyle = '#2a201c';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(hx, hy, hoodW, hoodH);
        // Keystone center accent
        const kw = 0.18 * pxPerM;
        const kh = 0.2 * pxPerM;
        ctx.fillStyle = '#f5eee0';
        ctx.fillRect(cx - kw / 2, hy - (kh - hoodH) * 0.4, kw, kh);
        ctx.strokeRect(cx - kw / 2, hy - (kh - hoodH) * 0.4, kw, kh);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}


export function createAwningTexture(stripeColor: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 128);
  const count = 8;
  const sw = 256 / count;
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = i % 2 === 0 ? stripeColor : '#fffdf5';
    ctx.fillRect(i * sw, 0, sw + 1, 128);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 108, 256, 20);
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
  // Wide aspect with generous horizontal padding so ALL 12 letters are razor sharp!
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#1b3557';
  ctx.fillRect(0, 0, 512, 256);
  // Subtle vest seam trim
  ctx.strokeStyle = '#0f223b';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 248);

  // Subtle horizontal reflection band
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(28, 76, 456, 86);

  // Crisp padded text — ALL 12 letters large & razor-sharp!
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 58px "Arial Black", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SKATTEVERKET', 256, 128);

  const tex = new THREE.CanvasTexture(c);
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
