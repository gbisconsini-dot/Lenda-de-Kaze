import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import {
  RockClusterPlacement,
  groundHeightAt,
  isWaterFootprint,
  valueNoise2D,
} from './heightfield';
import {
  SCENERY_ASSETS,
  SCENERY_LANDMARKS,
  SceneryAssetId,
  SceneryPlacement,
  generateNaturalScenery,
} from './sceneryLayout';

export interface AnimeScenerySystem {
  /** Re-evaluates seed-driven placements (forest groves, outcrops) without reloading assets. */
  setSeed: (seed: number) => void;
  /** Solid circles for buildings/ruins so Kael and enemies cannot walk through them. */
  getCollisionPlacements: () => RockClusterPlacement[];
  getLoadedAssetCount: () => number;
  dispose: () => void;
}

interface SceneryInstanceRecord {
  placement: SceneryPlacement;
  object: THREE.Object3D;
}

/**
 * Loads the hand-authored village + crystal ruins landmarks and seed-driven natural scenery
 * (forest groves, rock outcrops) into the expanded Vale Celadon world.
 *
 * Assets stream asynchronously in two waves so the terrain and Kael appear immediately; each
 * template is downloaded once and visual instances are cheap clones sharing geometry/materials.
 */
export function createAnimeScenerySystem(
  scene: THREE.Scene,
  initialSeed: number,
  options: { isSoftwareGl?: boolean } = {},
): AnimeScenerySystem {
  const { isSoftwareGl = false } = options;
  const gltfLoader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('/draco/');
  gltfLoader.setDRACOLoader(dracoLoader);
  const fbxLoader = new FBXLoader();

  const group = new THREE.Group();
  group.name = 'Scenery Landmarks';
  scene.add(group);

  let disposed = false;
  let seed = initialSeed;
  let loadedAssetCount = 0;

  const templates = new Map<SceneryAssetId, THREE.Group>();
  const pendingTimers = new Set<number>();
  const failedAssets = new Set<SceneryAssetId>();
  const loadingAssets = new Set<SceneryAssetId>();
  const instances = new Map<string, SceneryInstanceRecord>();
  let currentPlacements: SceneryPlacement[] = [];

  const computeY = (p: SceneryPlacement): number => {
    const r = Math.max(p.collisionRadius, 0.55);
    let y = groundHeightAt(p.x, p.z, seed);
    for (const [dx, dz] of [
      [r, 0],
      [-r, 0],
      [0, r],
      [0, -r],
    ] as const) {
      y = Math.min(y, groundHeightAt(p.x + dx, p.z + dz, seed));
    }
    return y - (p.sink ?? 0);
  };

  /**
   * Normalizes a freshly loaded model so its bottom-center sits on the holder's origin and its
   * largest dimension matches `targetSize` metres.
   */
  const prepareTemplate = (root: THREE.Object3D, targetSize: number): THREE.Group => {
    const holder = new THREE.Group();
    holder.add(root);
    root.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    root.scale.multiplyScalar(targetSize / maxDim);
    root.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(root);
    const center = scaledBox.getCenter(new THREE.Vector3());
    root.position.x -= center.x;
    root.position.z -= center.z;
    root.position.y -= scaledBox.min.y;
    root.updateMatrixWorld(true);

    root.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = !isSoftwareGl;
        mesh.receiveShadow = !isSoftwareGl;
        mesh.frustumCulled = true;
      }
    });
    return holder;
  };

  const loadTemplate = async (assetId: SceneryAssetId): Promise<void> => {
    if (
      disposed ||
      templates.has(assetId) ||
      loadingAssets.has(assetId) ||
      failedAssets.has(assetId)
    ) {
      return;
    }
    const spec = SCENERY_ASSETS[assetId];
    loadingAssets.add(assetId);
    try {
      const raw: THREE.Object3D =
        spec.loader === 'fbx'
          ? await fbxLoader.loadAsync(spec.url)
          : (await gltfLoader.loadAsync(spec.url)).scene;
      if (disposed) {
        raw.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh) mesh.geometry?.dispose();
        });
        return;
      }
      const template = prepareTemplate(raw, spec.targetSize);
      templates.set(assetId, template);
      loadedAssetCount++;
      instantiatePending();
    } catch (err) {
      failedAssets.add(assetId);
      console.warn(`Scenery asset "${assetId}" failed to load (${spec.url}):`, err);
    } finally {
      loadingAssets.delete(assetId);
    }
  };

  const instantiate = (p: SceneryPlacement): void => {
    const template = templates.get(p.asset);
    if (!template || instances.has(p.id)) return;
    const object = template.clone(true);
    object.name = `Scenery:${p.id}`;
    object.position.set(p.x, computeY(p), p.z);
    object.rotation.y = p.rotationY;
    if (p.scaleMul) object.scale.multiplyScalar(p.scaleMul);
    group.add(object);
    instances.set(p.id, { placement: p, object });
  };

  const instantiatePending = (): void => {
    if (disposed) return;
    for (const p of currentPlacements) {
      if (instances.has(p.id)) continue;
      if (templates.has(p.asset)) {
        instantiate(p);
      } else if (!failedAssets.has(p.asset)) {
        void loadTemplate(p.asset);
      }
    }
  };

  const hash = (a: number, b: number): number => valueNoise2D(a, b, seed);

  const buildPlacements = (): SceneryPlacement[] => {
    const natural = generateNaturalScenery(seed, hash).filter(
      (p) => !isWaterFootprint(p.x, p.z, p.collisionRadius + 0.6),
    );
    return [...SCENERY_LANDMARKS, ...natural];
  };

  const clearInstances = (): void => {
    for (const record of instances.values()) {
      group.remove(record.object);
    }
    instances.clear();
  };

  const rebuild = (): void => {
    clearInstances();
    currentPlacements = buildPlacements();
    instantiatePending();
  };

  rebuild();

  // Wave 2 (heavier props) starts once every wave-1 asset has settled.
  const wave1Ids = (Object.keys(SCENERY_ASSETS) as SceneryAssetId[]).filter(
    (id) => SCENERY_ASSETS[id].wave === 1,
  );
  const wave2Ids = (Object.keys(SCENERY_ASSETS) as SceneryAssetId[]).filter(
    (id) => SCENERY_ASSETS[id].wave === 2,
  );
  void Promise.allSettled(wave1Ids.map((id) => loadTemplate(id))).then(() => {
    if (disposed) return;
    const wave2Timer = window.setTimeout(() => {
      if (disposed) return;
      wave2Ids.forEach((id) => void loadTemplate(id));
    }, 60);
    pendingTimers.add(wave2Timer);
  });

  const setSeed = (nextSeed: number): void => {
    if (disposed || nextSeed === seed) return;
    seed = nextSeed;
    rebuild();
  };

  const getCollisionPlacements = (): RockClusterPlacement[] =>
    currentPlacements
      .filter((p) => p.collisionRadius > 0)
      .map((p) => ({
        x: p.x,
        y: groundHeightAt(p.x, p.z, seed),
        z: p.z,
        radius: p.collisionRadius,
        scaleY: 1,
        rotationY: p.rotationY,
        variant: 0,
        subRocks: [],
      }));

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    pendingTimers.forEach((id) => window.clearTimeout(id));
    pendingTimers.clear();
    clearInstances();
    for (const template of templates.values()) {
      template.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry?.dispose();
          const mat = mesh.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat?.dispose();
        }
      });
    }
    templates.clear();
    group.removeFromParent();
    scene.remove(group);
    dracoLoader.dispose();
  };

  return {
    setSeed,
    getCollisionPlacements,
    getLoadedAssetCount: () => loadedAssetCount,
    dispose,
  };
}
