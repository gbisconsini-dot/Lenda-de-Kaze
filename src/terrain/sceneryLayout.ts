/**
 * Hand-authored layout for the expanded Vale Celadon world.
 *
 * All coordinates were chosen on the flat plateaus of the procedural heightfield so buildings and
 * ruins sit level on the ground:
 *  - village plateau around (-20, -24), ground ~3.1..3.4
 *  - crystal ruins plateau around (17, -21), ground ~4.6..4.9
 *
 * This module is intentionally free of three.js / heightfield imports so the scatter generator can
 * cheaply ask which spots are reserved for landmarks.
 */

export type SceneryCategory = 'village' | 'ruins' | 'nature' | 'weapon';

export type SceneryAssetId =
  | 'village_cottage'
  | 'village_inn'
  | 'village_shop'
  | 'village_windmill'
  | 'village_market_stall'
  | 'tavern_sign'
  | 'blacksmith_forge'
  | 'wooden_barrel'
  | 'bundle_of_logs'
  | 'forest_props'
  | 'rock_cluster'
  | 'crystal_cluster'
  | 'crystal_portal'
  | 'runic_archway'
  | 'stone_arch'
  | 'stone_doorway'
  | 'treasure_chest'
  | 'witch_pumpkin'
  | 'jeweled_battle_axe';

export interface SceneryAssetSpec {
  id: SceneryAssetId;
  label: string;
  category: SceneryCategory;
  /** Public URL served by Vite */
  url: string;
  loader: 'gltf' | 'fbx';
  /** Target size in metres for the asset's largest dimension */
  targetSize: number;
  /** Load order wave: 1 = light/essential, 2 = heavier props loaded after wave 1 */
  wave: 1 | 2;
}

export const SCENERY_ASSETS: Record<SceneryAssetId, SceneryAssetSpec> = {
  village_cottage: {
    id: 'village_cottage',
    label: 'Casa camponesa',
    category: 'village',
    url: '/assets/scenery/village/cottage.glb',
    loader: 'gltf',
    targetSize: 7.6,
    wave: 1,
  },
  village_inn: {
    id: 'village_inn',
    label: 'Estalagem',
    category: 'village',
    url: '/assets/scenery/village/inn.glb',
    loader: 'gltf',
    targetSize: 9.4,
    wave: 1,
  },
  village_shop: {
    id: 'village_shop',
    label: 'Loja',
    category: 'village',
    url: '/assets/scenery/village/shop.glb',
    loader: 'gltf',
    targetSize: 8.4,
    wave: 1,
  },
  village_windmill: {
    id: 'village_windmill',
    label: 'Moinho',
    category: 'village',
    url: '/assets/scenery/village/windmill.glb',
    loader: 'gltf',
    targetSize: 8.4,
    wave: 1,
  },
  village_market_stall: {
    id: 'village_market_stall',
    label: 'Banca de mercado',
    category: 'village',
    url: '/assets/scenery/village/market-stall.glb',
    loader: 'gltf',
    targetSize: 3.4,
    wave: 1,
  },
  tavern_sign: {
    id: 'tavern_sign',
    label: 'Placa da taverna',
    category: 'village',
    url: '/assets/scenery/village/tavern-sign.glb',
    loader: 'gltf',
    targetSize: 2.3,
    wave: 2,
  },
  blacksmith_forge: {
    id: 'blacksmith_forge',
    label: 'Forja do ferreiro',
    category: 'village',
    url: '/assets/scenery/village/blacksmith-forge.glb',
    loader: 'gltf',
    targetSize: 2.4,
    wave: 1,
  },
  wooden_barrel: {
    id: 'wooden_barrel',
    label: 'Barril de madeira',
    category: 'village',
    url: '/assets/scenery/village/wooden-barrel.glb',
    loader: 'gltf',
    targetSize: 1.0,
    wave: 1,
  },
  bundle_of_logs: {
    id: 'bundle_of_logs',
    label: 'Feixe de toras',
    category: 'village',
    url: '/assets/scenery/village/bundle-of-logs.glb',
    loader: 'gltf',
    targetSize: 1.9,
    wave: 2,
  },
  forest_props: {
    id: 'forest_props',
    label: 'Moita da floresta',
    category: 'nature',
    url: '/assets/scenery/nature/forest-props.glb',
    loader: 'gltf',
    targetSize: 4.4,
    wave: 1,
  },
  rock_cluster: {
    id: 'rock_cluster',
    label: 'Afloramento rochoso',
    category: 'nature',
    url: '/assets/scenery/nature/rock-cluster/rock_cluster.fbx',
    loader: 'fbx',
    targetSize: 2.6,
    wave: 2,
  },
  crystal_cluster: {
    id: 'crystal_cluster',
    label: 'Aglomerado de cristais',
    category: 'ruins',
    url: '/assets/scenery/ruins-magic/crystal-cluster.glb',
    loader: 'gltf',
    targetSize: 2.1,
    wave: 1,
  },
  crystal_portal: {
    id: 'crystal_portal',
    label: 'Portal de cristal',
    category: 'ruins',
    url: '/assets/scenery/ruins-magic/crystal-portal.glb',
    loader: 'gltf',
    targetSize: 3.6,
    wave: 2,
  },
  runic_archway: {
    id: 'runic_archway',
    label: 'Arco rúnico',
    category: 'ruins',
    url: '/assets/scenery/ruins-magic/runic-archway.glb',
    loader: 'gltf',
    targetSize: 3.4,
    wave: 1,
  },
  stone_arch: {
    id: 'stone_arch',
    label: 'Arco de pedra',
    category: 'ruins',
    url: '/assets/scenery/ruins-magic/stone-arch.glb',
    loader: 'gltf',
    targetSize: 3.2,
    wave: 1,
  },
  stone_doorway: {
    id: 'stone_doorway',
    label: 'Portal de pedra',
    category: 'ruins',
    url: '/assets/scenery/ruins-magic/stone-doorway.glb',
    loader: 'gltf',
    targetSize: 3.5,
    wave: 2,
  },
  treasure_chest: {
    id: 'treasure_chest',
    label: 'Baú do tesouro',
    category: 'ruins',
    url: '/assets/scenery/ruins-magic/treasure-chest.glb',
    loader: 'gltf',
    targetSize: 1.5,
    wave: 2,
  },
  witch_pumpkin: {
    id: 'witch_pumpkin',
    label: 'Abóbora da bruxa',
    category: 'ruins',
    url: '/assets/scenery/ruins-magic/witch-pumpkin.glb',
    loader: 'gltf',
    targetSize: 1.6,
    wave: 2,
  },
  jeweled_battle_axe: {
    id: 'jeweled_battle_axe',
    label: 'Machado de batalha cravejado',
    category: 'weapon',
    url: '/assets/scenery/weapons/jeweled-battle-axe.glb',
    loader: 'gltf',
    targetSize: 1.35,
    wave: 2,
  },
};

export interface SceneryPlacement {
  /** Unique instance id */
  id: string;
  asset: SceneryAssetId;
  x: number;
  z: number;
  rotationY: number;
  /** Solid collision radius offered to locomotion (0 = walk-through decor) */
  collisionRadius: number;
  /** Radius kept free of procedural grass/flowers/rocks */
  clearanceRadius: number;
  /** Extra vertical sink in metres so foundations never float on slopes */
  sink?: number;
  /** Multiplier applied on top of the asset target size */
  scaleMul?: number;
}

/** Fixed landmarks. Landmarks are placed the same way for every seed. */
export const SCENERY_LANDMARKS: SceneryPlacement[] = [
  // ----------------------------- Village plateau -----------------------------
  {
    id: 'village-inn',
    asset: 'village_inn',
    x: -19.6,
    z: -24.8,
    rotationY: 0.42,
    collisionRadius: 4.1,
    clearanceRadius: 5.4,
    sink: 0.18,
  },
  {
    id: 'village-cottage',
    asset: 'village_cottage',
    x: -23.6,
    z: -19.0,
    rotationY: 1.12,
    collisionRadius: 3.5,
    clearanceRadius: 4.8,
    sink: 0.22,
  },
  {
    id: 'village-shop',
    asset: 'village_shop',
    x: -13.2,
    z: -27.4,
    rotationY: -0.62,
    collisionRadius: 3.9,
    clearanceRadius: 5.2,
    sink: 0.2,
  },
  {
    id: 'village-windmill',
    asset: 'village_windmill',
    x: -26.4,
    z: -25.6,
    rotationY: 0.7,
    collisionRadius: 2.3,
    clearanceRadius: 3.6,
    sink: 0.3,
  },
  {
    id: 'village-forge',
    asset: 'blacksmith_forge',
    x: -17.2,
    z: -20.0,
    rotationY: 0.55,
    collisionRadius: 1.3,
    clearanceRadius: 2.2,
  },
  {
    id: 'village-stall',
    asset: 'village_market_stall',
    x: -15.2,
    z: -23.3,
    rotationY: 0.2,
    collisionRadius: 1.7,
    clearanceRadius: 2.6,
  },
  {
    id: 'village-barrel',
    asset: 'wooden_barrel',
    x: -16.7,
    z: -24.7,
    rotationY: 0.4,
    collisionRadius: 0.45,
    clearanceRadius: 0.9,
  },
  {
    id: 'village-logs',
    asset: 'bundle_of_logs',
    x: -21.5,
    z: -21.3,
    rotationY: 1.25,
    collisionRadius: 1.0,
    clearanceRadius: 1.6,
  },
  {
    id: 'village-sign',
    asset: 'tavern_sign',
    x: -16.0,
    z: -26.8,
    rotationY: 0.3,
    collisionRadius: 0.3,
    clearanceRadius: 0.9,
  },
  {
    id: 'village-axe',
    asset: 'jeweled_battle_axe',
    x: -18.9,
    z: -22.3,
    rotationY: 0.95,
    collisionRadius: 0,
    clearanceRadius: 0.8,
  },
  // ----------------------------- Crystal ruins plateau ----------------------
  {
    id: 'ruins-portal',
    asset: 'crystal_portal',
    x: 17.4,
    z: -20.2,
    rotationY: -0.42,
    collisionRadius: 1.4,
    clearanceRadius: 2.4,
  },
  {
    id: 'ruins-runic-arch',
    asset: 'runic_archway',
    x: 12.4,
    z: -21.7,
    rotationY: 1.15,
    collisionRadius: 1.25,
    clearanceRadius: 2.1,
  },
  {
    id: 'ruins-stone-arch',
    asset: 'stone_arch',
    x: 20.9,
    z: -23.4,
    rotationY: 0.75,
    collisionRadius: 1.05,
    clearanceRadius: 1.9,
  },
  {
    id: 'ruins-doorway',
    asset: 'stone_doorway',
    x: 14.5,
    z: -24.7,
    rotationY: -0.35,
    collisionRadius: 1.15,
    clearanceRadius: 2.0,
  },
  {
    id: 'ruins-crystals',
    asset: 'crystal_cluster',
    x: 22.0,
    z: -19.0,
    rotationY: 0.2,
    collisionRadius: 0.7,
    clearanceRadius: 1.3,
  },
  {
    id: 'ruins-chest',
    asset: 'treasure_chest',
    x: 18.6,
    z: -22.5,
    rotationY: 2.45,
    collisionRadius: 0.55,
    clearanceRadius: 1.2,
  },
  {
    id: 'ruins-pumpkin',
    asset: 'witch_pumpkin',
    x: 10.6,
    z: -18.2,
    rotationY: 0.25,
    collisionRadius: 0.5,
    clearanceRadius: 1.1,
  },
];

/**
 * Deterministic seed-driven scatter for natural scenery: forest groves on the hillside ring and
 * rock outcrops in the outer valley. Returns placements (without ids, added at runtime).
 */
export function generateNaturalScenery(
  seed: number,
  hash: (x: number, z: number) => number,
): SceneryPlacement[] {
  const result: SceneryPlacement[] = [];
  const blocked = (x: number, z: number, pad: number): boolean =>
    isSceneryClearedByLandmarks(x, z, pad);

  // Forest groves: 16 trees clusters spread around the hill ring and outer valley
  const forestTarget = 16;
  let attempts = 0;
  while (
    result.filter((p) => p.asset === 'forest_props').length < forestTarget &&
    attempts < 240
  ) {
    attempts++;
    const angle = hash(attempts * 1.7 + seed * 0.013, seed * 0.71 + attempts) * Math.PI * 2;
    // More trees on the outer slopes / valley rim, fewer on the central hills
    const outerBias = hash(attempts * 2.3, seed + 19);
    const dist = outerBias < 0.35 ? 27 + outerBias * 40 : 38 + hash(attempts, seed) * 9;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    // Keep the spawn meadow and the river/lake clear
    if (Math.hypot(x, z) < 26) continue;
    if (blocked(x, z, 1.6)) continue;
    if (result.some((p) => Math.hypot(p.x - x, p.z - z) < 4.6)) continue;
    result.push({
      id: `forest-${attempts}`,
      asset: 'forest_props',
      x,
      z,
      rotationY: hash(attempts * 3.1, seed) * Math.PI * 2,
      collisionRadius: 1.0,
      clearanceRadius: 0,
      scaleMul: 0.85 + hash(attempts * 5.3, seed + 3) * 0.4,
    });
  }

  // Rock outcrops: 4 larger boulders on the outer valley floor
  const rockAngles = [0.6, 2.15, 3.7, 5.2];
  rockAngles.forEach((baseAngle, idx) => {
    for (let attempt = 0; attempt < 12; attempt++) {
      const jitter = (hash(idx * 13.1 + attempt, seed * 0.37) - 0.5) * 0.55;
      const angle = baseAngle + jitter + (seed % 17) * 0.004;
      const dist = 38 + hash(idx * 7.7 + attempt, seed + 11) * 8;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (blocked(x, z, 2.0)) continue;
      if (result.some((p) => p.asset === 'rock_cluster' && Math.hypot(p.x - x, p.z - z) < 6)) continue;
      result.push({
        id: `outcrop-${idx}`,
        asset: 'rock_cluster',
        x,
        z,
        rotationY: hash(idx * 4.3, seed) * Math.PI * 2,
        collisionRadius: 1.05,
        clearanceRadius: 0,
        sink: 0.12,
        scaleMul: 0.9 + hash(idx * 9.1, seed + 5) * 0.35,
      });
      break;
    }
  });

  return result;
}

/** True when (x, z) falls inside a fixed landmark clearing (+ optional pad). */
export function isSceneryClearedByLandmarks(x: number, z: number, pad = 0): boolean {
  for (const p of SCENERY_LANDMARKS) {
    if (p.clearanceRadius <= 0) continue;
    if (Math.hypot(x - p.x, z - p.z) < p.clearanceRadius + pad) return true;
  }
  return false;
}

/** Collision circles for all fixed landmarks. */
export function landmarkCollisionCircles(): Array<{ x: number; z: number; radius: number }> {
  return SCENERY_LANDMARKS.filter((p) => p.collisionRadius > 0).map((p) => ({
    x: p.x,
    z: p.z,
    radius: p.collisionRadius,
  }));
}
