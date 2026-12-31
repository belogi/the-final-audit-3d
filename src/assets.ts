import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { makeToon } from './toon';

export type ObstacleModelKey = 'van' | 'bike' | 'barrier' | 'tram';
export type BuildingModelKey =
  | 'House_Terracotta'
  | 'House_Ochre'
  | 'House_BrickRed'
  | 'House_Cream'
  | 'House_Salmon'
  | 'House_Mustard'
  | 'StreetLantern'
  | 'CafeSet'
  | 'StorkyrkanTower';

export interface AnimatedModelAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const obstacleTemplates = new Map<ObstacleModelKey, THREE.Group>();
const buildingTemplates = new Map<BuildingModelKey, THREE.Group>();
let characterPartsScene: THREE.Group | null = null;
let animatedRunnerAsset: AnimatedModelAsset | null = null;
let animatedOfficerAsset: AnimatedModelAsset | null = null;
let loadPromise: Promise<void> | null = null;

function convertToCurvedToon(root: THREE.Group, curved: boolean, isBuilding = false): void {
  const matCache = new Map<THREE.Material, THREE.Material>();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const lowerName = obj.name.toLowerCase();
    const isDetailPlane =
      lowerName.includes('glass') ||
      lowerName.includes('clock') ||
      lowerName.includes('awning') ||
      lowerName.includes('core');
    obj.castShadow = isBuilding ? !isDetailPlane && !lowerName.startsWith('st_') : true;
    obj.receiveShadow = false;
    if (curved) {
      obj.frustumCulled = false;
    }

    const convertOne = (srcMat: THREE.Material): THREE.Material => {
      const cached = matCache.get(srcMat);
      if (cached) return cached;

      if (srcMat instanceof THREE.MeshStandardMaterial || srcMat instanceof THREE.MeshPhysicalMaterial) {
        const isGlassOrShop =
          srcMat.name === 'MatShopInterior' ||
          srcMat.name === 'MatGlassWarm' ||
          srcMat.name === 'MatGlassCool';
        const hasEmissive =
          !isGlassOrShop &&
          srcMat.emissive &&
          (srcMat.emissive.r > 0.01 || srcMat.emissive.g > 0.01 || srcMat.emissive.b > 0.01) &&
          (srcMat.emissiveIntensity ?? 0) > 0.05;

        if (srcMat.map) {
          srcMat.map.colorSpace = THREE.SRGBColorSpace;
          srcMat.map.minFilter = THREE.LinearMipmapLinearFilter;
          srcMat.map.anisotropy = 8;
        }
        if (srcMat.normalMap) {
          srcMat.normalMap.minFilter = THREE.LinearMipmapLinearFilter;
          srcMat.normalMap.anisotropy = 8;
        }

        const isAwning = srcMat.name.toLowerCase().includes('awning');
        const toon = makeToon({
          color: srcMat.map ? 0xffffff : srcMat.color,
          map: srcMat.map ?? null,
          normalMap: srcMat.normalMap ?? null,
          normalScale: srcMat.normalMap
            ? new THREE.Vector2(isBuilding ? 0.45 : 0.72, isBuilding ? 0.45 : 0.72)
            : undefined,
          emissive: hasEmissive ? srcMat.emissive : 0x000000,
          emissiveIntensity: hasEmissive ? Math.min(1.5, srcMat.emissiveIntensity) : 0,
          side: isAwning || isGlassOrShop ? THREE.DoubleSide : THREE.FrontSide,
          curved,
        });
        toon.name = srcMat.name;
        matCache.set(srcMat, toon);
        return toon;
      }

      return srcMat;
    };

    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map(convertOne);
    } else if (obj.material) {
      obj.material = convertOne(obj.material);
    }
  });
}

export function preloadGameModels(): Promise<void> {
  if (loadPromise) return loadPromise;

  const loader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('./draco/');
  loader.setDRACOLoader(dracoLoader);
  const loadGLB = (url: string): Promise<THREE.Group> =>
    new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => resolve(gltf.scene),
        undefined,
        (err) => reject(err)
      );
    });

  const loadGLTF = (url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> =>
    new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => resolve({ scene: gltf.scene, animations: gltf.animations }),
        undefined,
        (err) => reject(err)
      );
    });

  const obstacleEntries: [ObstacleModelKey, string][] = [
    ['van', './models/van.glb'],
    ['bike', './models/bike.glb'],
    ['barrier', './models/barrier.glb'],
    ['tram', './models/tram.glb'],
  ];

  loadPromise = Promise.all([
    ...obstacleEntries.map(([key, url]) =>
      loadGLB(url)
        .then((scene) => {
          convertToCurvedToon(scene, true);
          obstacleTemplates.set(key, scene);
        })
        .catch((err) => {
          console.warn(`Obstacle model ${key} fallback active:`, err);
        })
    ),
    loadGLTF('./models/runner_anim.glb')
      .then((gltf) => {
        animatedRunnerAsset = gltf;
      })
      .catch((err) => {
        console.warn('Runner animated model fallback active:', err);
      }),
    loadGLTF('./models/officer_anim.glb')
      .then((gltf) => {
        animatedOfficerAsset = gltf;
      })
      .catch((err) => {
        console.warn('Officer animated model fallback active:', err);
      }),
    loadGLB('./models/buildings.glb')
      .then((scene) => {
        const keys: BuildingModelKey[] = [
          'House_Terracotta',
          'House_Ochre',
          'House_BrickRed',
          'House_Cream',
          'House_Salmon',
          'House_Mustard',
          'StreetLantern',
          'CafeSet',
          'StorkyrkanTower',
        ];
        for (const k of keys) {
          const node = scene.getObjectByName(k);
          if (!node) continue;
          const tpl = node.clone(true) as THREE.Group;
          tpl.position.set(0, 0, 0);
          tpl.rotation.set(0, 0, 0);
          tpl.scale.set(1, 1, 1);
          convertToCurvedToon(tpl, k !== 'StorkyrkanTower', true);
          buildingTemplates.set(k, tpl);
        }
      })
      .catch((err) => {
        console.warn('Buildings model fallback active:', err);
      }),
  ]).then(() => {
    dracoLoader.dispose();
  });

  return loadPromise;
}

export function getAnimatedRunner(): AnimatedModelAsset | null {
  return animatedRunnerAsset;
}

export function getAnimatedOfficer(): AnimatedModelAsset | null {
  return animatedOfficerAsset;
}

export function cloneBuildingModel(key: BuildingModelKey): THREE.Group | null {
  const tpl = buildingTemplates.get(key);
  if (!tpl) return null;
  return tpl.clone(true);
}

export function cloneObstacleModel(key: ObstacleModelKey): THREE.Group | null {
  const tpl = obstacleTemplates.get(key);
  if (!tpl) return null;
  // Shallow-clone hierarchy while sharing BufferGeometries and curved MeshToonMaterials!
  return tpl.clone(true);
}

export function cloneCharacterPart(
  partName: string,
  materialBindings: Record<string, THREE.Material>,
  outlineThickness = 1.035,
  curved = false,
  addOutlineFn?: (mesh: THREE.Mesh, thickness: number, curved: boolean) => void
): THREE.Group | null {
  if (!characterPartsScene) return null;
  const src = characterPartsScene.getObjectByName(partName);
  if (!src) return null;

  const cloned = src.clone(true) as THREE.Group;
  cloned.position.set(0, 0, 0);

  const meshes: THREE.Mesh[] = [];
  cloned.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      meshes.push(obj);
    }
  });

  for (const obj of meshes) {
    const isDecal =
      obj.name.includes('O_BackPatch') ||
      obj.name.includes('O_ClipSheet');
    obj.castShadow = !isDecal;
    obj.receiveShadow = false;
    const srcMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const matName = srcMat?.name;
    if (matName && materialBindings[matName]) {
      const bound = materialBindings[matName];
      if (
        (srcMat instanceof THREE.MeshStandardMaterial || srcMat instanceof THREE.MeshPhysicalMaterial) &&
        srcMat.map &&
        bound instanceof THREE.MeshToonMaterial &&
        !bound.map
      ) {
        srcMat.map.colorSpace = THREE.SRGBColorSpace;
        srcMat.map.anisotropy = 4;
        bound.map = srcMat.map;
        bound.needsUpdate = true;
      }
      obj.material = bound;
    }
    // Skip hull outlines on tiny eye glints/irises/teeth/decals/glasses/buttons/laces so details stay razor-sharp
    const skipOutline =
      matName === 'mat_white' ||
      matName === 'mat_iris' ||
      matName === 'mat_dark' ||
      matName === 'mat_mouth' ||
      matName === 'mat_skatt' ||
      matName === 'mat_clip_sheet' ||
      obj.name.includes('Glint') ||
      obj.name.includes('Pupil') ||
      obj.name.includes('Iris') ||
      obj.name.includes('Sclera') ||
      obj.name.includes('Teeth') ||
      obj.name.includes('Lace') ||
      obj.name.includes('Lid') ||
      obj.name.includes('O_BackPatch') ||
      obj.name.includes('O_ClipSheet') ||
      obj.name.includes('O_Gl') ||
      obj.name.includes('O_Button') ||
      obj.name.includes('R_Button') ||
      obj.name.includes('R_Belt') ||
      obj.name.includes('R_Pocket') ||
      obj.name.includes('R_BackSeam') ||
      obj.name.includes('R_BackVent') ||
      obj.name.includes('R_Lace') ||
      obj.name.includes('R_ShoeStripe') ||
      obj.name.includes('R_ShirtCuff') ||
      obj.name.includes('R_Collar') ||
      obj.name.includes('R_ShirtV') ||
      obj.name.includes('R_TieKnot') ||
      obj.name.includes('R_TieBlade') ||
      obj.name.includes('R_Lapel') ||
      obj.name.includes('O_ShirtCollar') ||
      obj.name.includes('O_ShirtV') ||
      obj.name.includes('O_TieKnot') ||
      obj.name.includes('O_TieBlade') ||
      obj.name.includes('O_LanyardCord') ||
      obj.name.includes('O_WeltPocket') ||
      obj.name.includes('O_BadgeStrip');
    if (!skipOutline && addOutlineFn && outlineThickness > 1.0) {
      addOutlineFn(obj, outlineThickness, curved);
    }
  }

  return cloned;
}
