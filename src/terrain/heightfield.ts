import { isSceneryClearedByLandmarks } from './sceneryLayout';

export const MAP_RADIUS = 66;
export const PLAYABLE_RADIUS = 50;
export const FLAT_CENTER_RADIUS = 9.0;

export const LAKE = {
  centerX: 12,
  centerZ: 9,
  radiusX: 8.4,
  radiusZ: 7.0,
  surfaceY: 2.12,
  depth: 2.25,
} as const;

export const RIVER_START_Z = 16;
export const RIVER_END_Z = MAP_RADIUS - 3;
export const RIVER_HALF_WIDTH = 0.68;
export const RIVER_DEPTH = 0.92;

export function riverCenterX(z: number): number {
  const distance = z - RIVER_START_Z;
  return LAKE.centerX + 0.15 + Math.sin(distance * 0.16) * 1.35 + distance * 0.047;
}

export function riverSurfaceHeightAt(z: number): number {
  return Math.max(-0.3, LAKE.surfaceY - Math.max(0, z - RIVER_START_Z) * 0.042);
}

export function waterSurfaceAt(x: number, z: number): number | null {
  const lakeMetric = Math.hypot(
    (x - LAKE.centerX) / LAKE.radiusX,
    (z - LAKE.centerZ) / LAKE.radiusZ,
  );
  if (lakeMetric <= 1) return LAKE.surfaceY;
  if (
    z >= RIVER_START_Z &&
    z <= RIVER_END_Z &&
    Math.abs(x - riverCenterX(z)) <= RIVER_HALF_WIDTH
  ) {
    return riverSurfaceHeightAt(z);
  }
  return null;
}

/** Includes a controllable land margin, useful to keep rocks and foliage off the banks. */
export function isWaterFootprint(x: number, z: number, margin = 0): boolean {
  const lakeMetric = Math.hypot(
    (x - LAKE.centerX) / LAKE.radiusX,
    (z - LAKE.centerZ) / LAKE.radiusZ,
  );
  const lakeMargin = margin / Math.min(LAKE.radiusX, LAKE.radiusZ);
  if (lakeMetric <= 1 + lakeMargin) return true;
  return (
    z >= RIVER_START_Z - margin &&
    z <= RIVER_END_Z + margin &&
    Math.abs(x - riverCenterX(z)) <= RIVER_HALF_WIDTH + margin
  );
}

export type FlowerColorKind = 'sakura' | 'sunny' | 'periwinkle' | 'cream' | 'coral';

export interface GrassTuftPlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotationY: number;
  tiltX: number;
  tiltZ: number;
  hueShift: number;
}

export interface FlowerPlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotationY: number;
  tiltX: number;
  tiltZ: number;
  colorKind: FlowerColorKind;
}

export interface RockClusterPlacement {
  x: number;
  y: number;
  z: number;
  radius: number;
  scaleY: number;
  rotationY: number;
  variant: number;
  subRocks: Array<{
    offsetX: number;
    offsetZ: number;
    scale: number;
    rotationY: number;
    rotationX: number;
  }>;
}

export interface PebblePlacement {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotationY: number;
  rotationZ: number;
}

export interface ScatterData {
  grassTufts: GrassTuftPlacement[];
  flowers: FlowerPlacement[];
  rocks: RockClusterPlacement[];
  pebbles: PebblePlacement[];
}

export function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2D(ix: number, iz: number, seed: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;

  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x: number, z: number, seed: number, octaves = 3): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    value += amplitude * (valueNoise2D(x * frequency, z * frequency, seed + i * 97) * 2 - 1);
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2.03;
  }

  return value / norm;
}

/**
 * Computes terrain height at (x, z) for a given seed.
 * - Center clearing (within ~FLAT_CENTER_RADIUS) is strictly flat (y = 0).
 * - Surrounding ring rises smoothly into rounded, convex anime rolling hills.
 */
export function groundHeightAt(x: number, z: number, seed: number): number {
  const dist = Math.hypot(x, z);

  // Subtle organic boundary wobble so the flat meadow feels hand-crafted, not geometric
  const angle = Math.atan2(z, x);
  const seedPhase = (seed % 360) * 0.01745;
  const edgeWobble =
    Math.sin(angle * 3 + seedPhase) * 0.65 +
    Math.cos(angle * 5 - seedPhase * 1.3) * 0.35;

  const flatEnd = FLAT_CENTER_RADIUS + edgeWobble * 0.6;
  let terrainY = 0;
  if (dist > flatEnd) {
    // Smooth transition from flat center onto the convex rolling hills.
    const riseBlend = smoothstep(flatEnd, flatEnd + 11.5, dist);
    const peakCenter = 24.5;
    const halfSpan = 21.5;
    const normalizedOffset = (dist - peakCenter) / halfSpan;
    const convexArch = Math.max(0.18, 1 - normalizedOffset * normalizedOffset * 0.78);

    const hillNoise = fbm2D(x * 0.058, z * 0.058, seed + 13, 3);
    const directionalLobe =
      0.55 +
      0.28 * Math.sin(angle * 2 + seedPhase * 0.7) +
      0.17 * Math.cos(angle * 3 - seedPhase * 1.1);
    const hillAmplitude = 3.25 + directionalLobe * 1.45 + hillNoise * 1.35;
    const baseHeight = riseBlend * convexArch * Math.max(1.2, hillAmplitude);
    const microRoll = riseBlend * fbm2D(x * 0.14, z * 0.14, seed + 71, 2) * 0.32;
    terrainY = Math.max(0, baseHeight + microRoll);
  }

  // Cut a deeper bowl below the lake so its surface reads as water with a real bed.
  const lakeMetric = Math.hypot(
    (x - LAKE.centerX) / LAKE.radiusX,
    (z - LAKE.centerZ) / LAKE.radiusZ,
  );
  const lakeBasin = 1 - smoothstep(1.0, 1.42, lakeMetric);
  const lakeFloor = LAKE.surfaceY - LAKE.depth;
  const lakeShore = smoothstep(0.38, 0.98, lakeMetric);
  const lakeBedProfile = lakeFloor + (LAKE.surfaceY - lakeFloor) * lakeShore;
  terrainY += (lakeBedProfile - terrainY) * lakeBasin;

  // A narrow, sloped channel feeds out of the lake and follows the procedural hillside.
  if (z >= RIVER_START_Z - 0.4 && z <= RIVER_END_Z + 3) {
    const riverDistance = Math.abs(x - riverCenterX(z));
    const riverBed = 1 - smoothstep(RIVER_HALF_WIDTH + 0.12, 2.55, riverDistance);
    const riverFloor = riverSurfaceHeightAt(z) - RIVER_DEPTH;
    const riverShore = smoothstep(0, RIVER_HALF_WIDTH + 0.12, riverDistance);
    const riverBedProfile = riverFloor + (riverSurfaceHeightAt(z) - riverFloor) * riverShore;
    terrainY += (riverBedProfile - terrainY) * riverBed;
  }

  return terrainY;
}

export function groundNormalAt(
  x: number,
  z: number,
  seed: number,
): { nx: number; ny: number; nz: number } {
  const eps = 0.25;
  const hL = groundHeightAt(x - eps, z, seed);
  const hR = groundHeightAt(x + eps, z, seed);
  const hD = groundHeightAt(x, z - eps, seed);
  const hU = groundHeightAt(x, z + eps, seed);

  const dx = (hR - hL) / (2 * eps);
  const dz = (hU - hD) / (2 * eps);

  const nx = -dx || 0;
  const ny = 1;
  const nz = -dz || 0;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { nx: nx / len || 0, ny: ny / len, nz: nz / len || 0 };
}

export function generateScatterPlacements(seed: number): ScatterData {
  const rng = createSeededRng(seed);
  const rocks: RockClusterPlacement[] = [];
  const grassTufts: GrassTuftPlacement[] = [];
  const flowers: FlowerPlacement[] = [];
  const pebbles: PebblePlacement[] = [];

  // 1. Place scattered rock clusters (avoiding overlapping each other and leaving center clear)
  const targetRocks = 42;
  let rockAttempts = 0;
  while (rocks.length < targetRocks && rockAttempts < 1000) {
    rockAttempts++;
    const angle = rng() * Math.PI * 2;
    // Place some near the edge of the flat meadow and others across the convex hills
    const ringPick = rng();
    const dist =
      ringPick < 0.28
        ? 6.2 + rng() * 5.0
        : 11.2 + rng() * (PLAYABLE_RADIUS - 11.2);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const radius = 0.68 + rng() * 0.92;

    let overlaps = false;
    for (const existing of rocks) {
      const minSep = existing.radius + radius + 2.4;
      if (Math.hypot(x - existing.x, z - existing.z) < minSep) {
        overlaps = true;
        break;
      }
    }
    if (
      overlaps ||
      isWaterFootprint(x, z, radius + 2.2) ||
      isSceneryClearedByLandmarks(x, z, radius + 1.4)
    ) {
      continue;
    }

    const y = groundHeightAt(x, z, seed);
    const subCount = 1 + Math.floor(rng() * 3);
    const subRocks: RockClusterPlacement['subRocks'] = [];
    for (let s = 0; s < subCount; s++) {
      const subAngle = rng() * Math.PI * 2;
      const offsetDist = radius * (0.62 + rng() * 0.45);
      subRocks.push({
        offsetX: Math.cos(subAngle) * offsetDist,
        offsetZ: Math.sin(subAngle) * offsetDist,
        scale: 0.34 + rng() * 0.36,
        rotationY: rng() * Math.PI * 2,
        rotationX: (rng() - 0.5) * 0.35,
      });
    }

    rocks.push({
      x,
      y,
      z,
      radius,
      scaleY: 0.65 + rng() * 0.55,
      rotationY: rng() * Math.PI * 2,
      variant: Math.floor(rng() * 3),
      subRocks,
    });
  }

  const isBlockedByRock = (x: number, z: number, pad = 0.45): boolean => {
    for (const rock of rocks) {
      if (Math.hypot(x - rock.x, z - rock.z) < rock.radius + pad) {
        return true;
      }
    }
    return false;
  };

  // 2. Place pebbles around rock clusters and hillside paths
  for (const rock of rocks) {
    const pebbleCount = 2 + Math.floor(rng() * 3);
    for (let i = 0; i < pebbleCount; i++) {
      const a = rng() * Math.PI * 2;
      const d = rock.radius * (0.95 + rng() * 0.85);
      const px = rock.x + Math.cos(a) * d;
      const pz = rock.z + Math.sin(a) * d;
      pebbles.push({
        x: px,
        y: groundHeightAt(px, pz, seed),
        z: pz,
        scale: 0.14 + rng() * 0.18,
        rotationY: rng() * Math.PI * 2,
        rotationZ: (rng() - 0.5) * 0.4,
      });
    }
  }

  // 3. Place clustered grass tufts across meadow & convex hills
  const tuftPatchCenters: Array<{ x: number; z: number }> = [];
  for (let p = 0; p < 72; p++) {
    const a = rng() * Math.PI * 2;
    const d = 1.6 + Math.sqrt(rng()) * (PLAYABLE_RADIUS - 1.6);
    tuftPatchCenters.push({ x: Math.cos(a) * d, z: Math.sin(a) * d });
  }

  const targetTufts = 900;
  let tuftAttempts = 0;
  while (grassTufts.length < targetTufts && tuftAttempts < 2800) {
    tuftAttempts++;
    let x: number;
    let z: number;

    if (rng() < 0.76) {
      const center = tuftPatchCenters[Math.floor(rng() * tuftPatchCenters.length)];
      const a = rng() * Math.PI * 2;
      const r = rng() * 3.2;
      x = center.x + Math.cos(a) * r;
      z = center.z + Math.sin(a) * r;
    } else {
      const a = rng() * Math.PI * 2;
      const r = 1.2 + Math.sqrt(rng()) * (PLAYABLE_RADIUS - 1.2);
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    }

    if (
      Math.hypot(x, z) > PLAYABLE_RADIUS + 2 ||
      isBlockedByRock(x, z, 0.35) ||
      isWaterFootprint(x, z, 0.8) ||
      isSceneryClearedByLandmarks(x, z, 0.25)
    ) {
      continue;
    }

    const y = groundHeightAt(x, z, seed);
    const normal = groundNormalAt(x, z, seed);

    grassTufts.push({
      x,
      y,
      z,
      scale: 0.92 + rng() * 0.68,
      rotationY: rng() * Math.PI * 2,
      tiltX: normal.nz * 0.35 + (rng() - 0.5) * 0.14,
      tiltZ: -normal.nx * 0.35 + (rng() - 0.5) * 0.14,
      hueShift: (rng() - 0.5) * 0.14,
    });
  }

  // 4. Place colorful anime wildflowers
  const flowerKinds: FlowerColorKind[] = [
    'sakura',
    'sunny',
    'periwinkle',
    'cream',
    'coral',
  ];

  const targetFlowers = 420;
  let flowerAttempts = 0;
  while (flowers.length < targetFlowers && flowerAttempts < 1200) {
    flowerAttempts++;
    let x: number;
    let z: number;

    if (grassTufts.length > 0 && rng() < 0.65) {
      const tuft = grassTufts[Math.floor(rng() * grassTufts.length)];
      const a = rng() * Math.PI * 2;
      const r = 0.25 + rng() * 1.4;
      x = tuft.x + Math.cos(a) * r;
      z = tuft.z + Math.sin(a) * r;
    } else {
      const a = rng() * Math.PI * 2;
      const r = 1.2 + Math.sqrt(rng()) * (PLAYABLE_RADIUS - 2.0);
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
    }

    if (
      Math.hypot(x, z) > PLAYABLE_RADIUS + 1 ||
      isBlockedByRock(x, z, 0.4) ||
      isWaterFootprint(x, z, 0.42) ||
      isSceneryClearedByLandmarks(x, z, 0.2)
    ) {
      continue;
    }

    const y = groundHeightAt(x, z, seed);
    const normal = groundNormalAt(x, z, seed);

    flowers.push({
      x,
      y,
      z,
      scale: 0.8 + rng() * 0.48,
      rotationY: rng() * Math.PI * 2,
      tiltX: normal.nz * 0.4 + (rng() - 0.5) * 0.14,
      tiltZ: -normal.nx * 0.4 + (rng() - 0.5) * 0.14,
      colorKind: flowerKinds[Math.floor(rng() * flowerKinds.length)],
    });
  }

  return { grassTufts, flowers, rocks, pebbles };
}
