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
  /**
   * Begins streaming scenery models. Called only after Kael has spawned so the heavy scenery
   * downloads/decodes never compete with the player character during the first seconds.
   */
  start: () => void;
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

/** Max concurrent model downloads/decodes; keeps main-thread jank low on weaker machines. */
const MAX_CONCURRENT_LOADS = 2;

/** Very large models that must be streamed last so they never delay gameplay-visible props. */
const HEAVY_SCENERY_ASSETS = new Set<SceneryAssetId>(['treasure_chest', 'witch_pumpkin']);

/**
 * Loads the hand-authored village + crystal ruins landmarks and seed-driven natural scenery
 * (forest groves, rock outcrops) into the expanded Vale Celadon world.
 *
 * Assets stream asynchronously in two throttled waves after `start()` is called; each template
 * is downloaded once and visual instances are cheap clones sharing geometry/materials.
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
  let started = false;
  let seed = initialSeed;
  let loadedAssetCount = 0;
  let activeLoads = 0;

  const templates = new Map<SceneryAssetId, THREE.Group>();
  const pendingTimers = new Set<number>();
  const failedAssets = new Set<SceneryAssetId>();
  const loadingAssets = new Set<SceneryAssetId>();
  const queuedAssets = new Set<SceneryAssetId>();
  const queue: SceneryAssetId[] = [];
  const settleCallbacks = new Map<SceneryAssetId, () => void>();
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
      if (!instances.has(p.id) && templates.has(p.asset)) {
        instantiate(p);
      }
    }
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

  const pumpQueue = (): void => {
    if (disposed || !started) return;
    while (activeLoads < MAX_CONCURRENT_LOADS && queue.length > 0) {
      const id = queue.shift()!;
      queuedAssets.delete(id);
      if (templates.has(id) || loadingAssets.has(id) || failedAssets.has(id)) {
        const skippedCb = settleCallbacks.get(id);
        settleCallbacks.delete(id);
        skippedCb?.();
        continue;
      }
      activeLoads++;
      void loadTemplate(id).finally(() => {
        activeLoads--;
        const cb = settleCallbacks.get(id);
        settleCallbacks.delete(id);
        cb?.();
        pumpQueue();
      });
    }
  };

  const enqueueAsset = (assetId: SceneryAssetId, onSettled?: () => void): void => {
    if (!started || disposed) {
      onSettled?.();
      return;
    }
    if (templates.has(assetId) || failedAssets.has(assetId)) {
      onSettled?.();
      return;
    }
    if (loadingAssets.has(assetId) || queuedAssets.has(assetId)) {
      // Already in flight: chain our callback onto its eventual settlement.
      if (onSettled) {
        const previous = settleCallbacks.get(assetId);
        settleCallbacks.set(assetId, () => {
          previous?.();
          onSettled();
        });
      }
      return;
    }
    queuedAssets.add(assetId);
    queue.push(assetId);
    if (onSettled) settleCallbacks.set(assetId, onSettled);
    pumpQueue();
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

  const later = (fn: () => void, ms: number): void => {
    const timer = window.setTimeout(() => {
      pendingTimers.delete(timer);
      fn();
    }, ms);
    pendingTimers.add(timer);
  };

  const start = (): void => {
    if (started || disposed) return;
    started = true;
    const allIds = Object.keys(SCENERY_ASSETS) as SceneryAssetId[];
    const wave1Ids = allIds.filter((id) => SCENERY_ASSETS[id].wave === 1);
    const wave2Ids = allIds
      .filter((id) => SCENERY_ASSETS[id].wave === 2)
      .sort((a, b) => Number(HEAVY_SCENERY_ASSETS.has(a)) - Number(HEAVY_SCENERY_ASSETS.has(b)));

    let remainingWave1 = wave1Ids.length;
    if (remainingWave1 === 0) {
      later(() => wave2Ids.forEach((id) => enqueueAsset(id)), 600);
      return;
    }
    wave1Ids.forEach((id) => {
      enqueueAsset(id, () => {
        remainingWave1--;
        if (remainingWave1 > 0) return;
        // Give the render loop a quiet moment before streaming the heavier wave-2 props.
        later(() => {
          if (disposed) return;
          wave2Ids.forEach((wave2Id) => enqueueAsset(wave2Id));
        }, 800);
      });
    });
  };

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
    started = false;
    pendingTimers.forEach((id) => window.clearTimeout(id));
    pendingTimers.clear();
    queue.length = 0;
    queuedAssets.clear();
    settleCallbacks.clear();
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
    start,
    setSeed,
    getCollisionPlacements,
    getLoadedAssetCount: () => loadedAssetCount,
    dispose,
  };
}
