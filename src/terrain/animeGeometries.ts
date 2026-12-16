import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  FLAT_CENTER_RADIUS,
  MAP_RADIUS,
  createSeededRng,
  fbm2D,
  groundHeightAt,
} from './heightfield';

/**
 * Generates the circular/smooth-edged terrain BufferGeometry with:
 * - Strictly flat central clearing
 * - Smooth convex rolling perimeter hills
 * - Painterly vertex colors for anime cel-shaded warmth & depth
 */
export function createTerrainGeometry(seed: number): THREE.BufferGeometry {
  const segments = 188;
  const size = MAP_RADIUS * 2;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const colors = new Float32Array(count * 3);

  const centerColor = new THREE.Color('#fffee8');
  const midSlopeColor = new THREE.Color('#dff8d6');
  const hillCrestColor = new THREE.Color('#c3efc9');
  const outerMistColor = new THREE.Color('#aedfb9');
  const tempColor = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dist = Math.hypot(x, z);

    // Clamp outer square corners gently into a broad continuous horizon skirt
    const h = groundHeightAt(x, z, seed);
    const outerDrop = dist > 52 ? Math.min(2.6, (dist - 52) * 0.12) : 0;
    const y = h - outerDrop;
    pos.setY(i, y);

    // Subtle painterly color variation across flat center vs convex hills
    const patchNoise = fbm2D(x * 0.11, z * 0.11, seed + 503, 2) * 0.5 + 0.5;
    if (dist <= FLAT_CENTER_RADIUS) {
      tempColor.copy(centerColor).lerp(midSlopeColor, patchNoise * 0.32);
    } else if (dist <= 24) {
      const t = Math.min(1, (dist - FLAT_CENTER_RADIUS) / 14);
      tempColor.copy(centerColor).lerp(hillCrestColor, t * 0.68 + patchNoise * 0.22);
    } else {
      const t = Math.min(1, (dist - 24) / 18);
      tempColor.copy(hillCrestColor).lerp(outerMistColor, t * 0.78);
    }

    colors[i * 3] = tempColor.r;
    colors[i * 3 + 1] = tempColor.g;
    colors[i * 3 + 2] = tempColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createSingleBladeGeometry(
  width: number,
  height: number,
  curveAmount: number,
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 1, 3);
  // Shift pivot to bottom center (y = 0)
  geo.translate(0, height * 0.5, 0);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / height));

    // Taper width cleanly toward pointed anime tip
    const taper = 1 - Math.pow(t, 1.35) * 0.92;
    pos.setX(i, x * taper);

    // Gentle outward arch
    pos.setZ(i, Math.pow(t, 1.8) * curveAmount);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Multi-blade lush anime grass tuft cluster (bottom-centered at y = 0).
 */
export function createGrassTuftGeometry(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  const specs = [
    { w: 0.13, h: 0.56, curve: 0.16, rotY: 0.0, tiltX: 0.12, ox: 0.0, oz: 0.0 },
    { w: 0.12, h: 0.48, curve: 0.18, rotY: 0.95, tiltX: 0.22, ox: 0.07, oz: 0.03 },
    { w: 0.115, h: 0.6, curve: 0.17, rotY: 1.9, tiltX: 0.17, ox: -0.06, oz: 0.04 },
    { w: 0.12, h: 0.45, curve: 0.2, rotY: 2.85, tiltX: 0.27, ox: -0.05, oz: -0.06 },
    { w: 0.11, h: 0.52, curve: 0.16, rotY: 3.8, tiltX: 0.2, ox: 0.06, oz: -0.05 },
    { w: 0.105, h: 0.42, curve: 0.15, rotY: 4.75, tiltX: 0.25, ox: 0.02, oz: 0.07 },
    { w: 0.1, h: 0.38, curve: 0.14, rotY: 5.65, tiltX: 0.3, ox: -0.07, oz: -0.01 },
  ];

  for (const s of specs) {
    const blade = createSingleBladeGeometry(s.w, s.h, s.curve);
    blade.rotateX(s.tiltX);
    blade.rotateY(s.rotY);
    blade.translate(s.ox, 0, s.oz);
    blades.push(blade);
  }

  const merged = mergeGeometries(blades, false);
  blades.forEach((b) => b.dispose());
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

export interface FlowerGeometrySet {
  stemGeo: THREE.BufferGeometry;
  petalsGeo: THREE.BufferGeometry;
  centerGeo: THREE.BufferGeometry;
}

/**
 * Builds 3-part wildflower geometry set (stems+leaves, 5-petal blossom, center bud),
 * bottom-centered at y = 0.
 */
export function createFlowerGeometries(): FlowerGeometrySet {
  // 1. Stem + 2 basal leaves
  const stem = new THREE.CylinderGeometry(0.019, 0.026, 0.4, 5, 2);
  stem.translate(0, 0.2, 0);

  const leafA = createSingleBladeGeometry(0.1, 0.22, 0.09);
  leafA.rotateX(0.68);
  leafA.rotateY(0.5);
  leafA.translate(0.02, 0.03, 0);

  const leafB = createSingleBladeGeometry(0.095, 0.2, 0.09);
  leafB.rotateX(0.72);
  leafB.rotateY(3.6);
  leafB.translate(-0.02, 0.04, 0);

  const stemGeo = mergeGeometries([stem, leafA, leafB], false);
  stem.dispose();
  leafA.dispose();
  leafB.dispose();
  stemGeo.computeVertexNormals();

  // 2. Five-petal stylized anime blossom at y = 0.40
  const petals: THREE.BufferGeometry[] = [];
  const petalCount = 5;
  for (let i = 0; i < petalCount; i++) {
    const angle = (i / petalCount) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.088, 6, 5);
    petal.scale(0.86, 0.34, 1.38);
    petal.translate(0, 0, 0.096);
    petal.rotateX(-0.24);
    petal.rotateY(angle);
    petal.translate(0, 0.405, 0);
    petals.push(petal);
  }
  const petalsGeo = mergeGeometries(petals, false);
  petals.forEach((p) => p.dispose());
  petalsGeo.computeVertexNormals();

  // 3. Sunny flower center bud
  const centerGeo = new THREE.SphereGeometry(0.06, 7, 5);
  centerGeo.scale(1, 0.65, 1);
  centerGeo.translate(0, 0.42, 0);
  centerGeo.computeVertexNormals();

  return { stemGeo, petalsGeo, centerGeo };
}

export interface RockVariantPair {
  meshGeo: THREE.BufferGeometry;
  outlineGeo: THREE.BufferGeometry;
}

/**
 * Generates faceted, stylized anime rock variants with smooth-normal extruded
 * cel-shading outlines (preventing seam gaps on sharp facets).
 */
export function createRockVariantGeometries(seed: number): RockVariantPair[] {
  const variants: RockVariantPair[] = [];

  for (let v = 0; v < 3; v++) {
    const geo = new THREE.IcosahedronGeometry(1, 1);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const rng = createSeededRng(seed + v * 733 + 17);

    const vertexOffsets = new Map<string, number>();
    const dirs: Array<{ dx: number; dy: number; dz: number; amp: number; freq: number }> = [];
    for (let d = 0; d < 5; d++) {
      const theta = rng() * Math.PI * 2;
      const phi = rng() * Math.PI;
      dirs.push({
        dx: Math.sin(phi) * Math.cos(theta),
        dy: Math.cos(phi),
        dz: Math.sin(phi) * Math.sin(theta),
        amp: 0.14 + rng() * 0.16,
        freq: 1.5 + rng() * 1.4,
      });
    }

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const key = `${vx.toFixed(3)},${vy.toFixed(3)},${vz.toFixed(3)}`;

      let scale = vertexOffsets.get(key);
      if (scale === undefined) {
        scale = 1.0;
        for (const d of dirs) {
          const dot = vx * d.dx + vy * d.dy + vz * d.dz;
          scale += Math.sin(dot * d.freq) * d.amp;
        }
        scale = Math.max(0.64, Math.min(1.28, scale));
        vertexOffsets.set(key, scale);
      }

      const nx = vx * scale * (1.05 + (v === 1 ? 0.18 : 0));
      let ny = vy * scale;
      const nz = vz * scale * (0.92 + (v === 2 ? 0.2 : 0));

      if (ny < -0.28) {
        ny = -0.28 + (ny + 0.28) * 0.2;
      }

      pos.setXYZ(i, nx, ny + 0.32, nz);
    }

    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    // Build smooth-normal extruded outline shell so BackSide edges stay gap-free
    const outlineGeo = geo.clone();
    const oPos = outlineGeo.attributes.position as THREE.BufferAttribute;
    const smoothNormals = new Map<string, THREE.Vector3>();
    const oNorm = outlineGeo.attributes.normal as THREE.BufferAttribute;

    for (let i = 0; i < oPos.count; i++) {
      const key = `${oPos.getX(i).toFixed(3)},${oPos.getY(i).toFixed(3)},${oPos.getZ(i).toFixed(3)}`;
      let acc = smoothNormals.get(key);
      if (!acc) {
        acc = new THREE.Vector3();
        smoothNormals.set(key, acc);
      }
      acc.x += oNorm.getX(i);
      acc.y += oNorm.getY(i);
      acc.z += oNorm.getZ(i);
    }

    for (let i = 0; i < oPos.count; i++) {
      const x = oPos.getX(i);
      const y = oPos.getY(i);
      const z = oPos.getZ(i);
      const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
      const dir = smoothNormals.get(key)!.clone().normalize();
      oPos.setXYZ(i, x + dir.x * 0.032, y + dir.y * 0.032, z + dir.z * 0.032);
    }
    outlineGeo.computeBoundingSphere();

    variants.push({ meshGeo: geo, outlineGeo });
  }

  return variants;
}

export function createPebbleGeometry(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(1, 0);
  geo.scale(1.15, 0.58, 0.92);
  geo.translate(0, 0.25, 0);
  geo.computeVertexNormals();
  return geo;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.5,
  );
  grad.addColorStop(0, 'rgba(34, 72, 54, 0.42)');
  grad.addColorStop(0.6, 'rgba(42, 84, 62, 0.18)');
  grad.addColorStop(1, 'rgba(42, 84, 62, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
