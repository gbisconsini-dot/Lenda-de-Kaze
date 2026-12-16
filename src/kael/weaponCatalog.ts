import * as THREE from 'three';
import {
  WindShaderUniforms,
  applyAnimeToonEnhancement,
} from '../terrain/animeMaterials';

export type KaelWeaponId = 'celadonKatana' | 'crimsonKatana';

export interface KaelWeaponDimensions {
  /** Uniform scale multiplier for the blade length past the guard */
  bladeLengthScale: number;
  /** Cross-sectional scale for grip (cabo) thickness so fingers wrap snugly */
  gripScaleX: number;
  gripScaleZ: number;
  /** Guard (tsuba) scale */
  guardScaleX: number;
  guardScaleZ: number;
  /** Blade width/thickness scale */
  bladeScaleX: number;
  bladeScaleZ: number;
  /** Katana curvature (sori) offset along +Z at tip */
  curveZ: number;
  /** Local grip offset inside hand socket to center handle in palm & match finger angle */
  gripOffsetPos: [number, number, number];
  gripOffsetRotX: number;
}

export interface KaelWeaponPalette {
  gripBase: string;
  gripWrap: string;
  metalAccent: string;
  guardDark: string;
  bladeSpine: string;
  bladeBody: string;
  bladeEdge: string;
  scabbardBody: string;
  scabbardShade: string;
  scabbardCord: string;
}

export interface KaelWeaponSpec {
  id: KaelWeaponId;
  label: string;
  scabbardLabel: string;
  dimensions: KaelWeaponDimensions;
  palette: KaelWeaponPalette;
}

export const KAEL_WEAPONS: KaelWeaponSpec[] = [
  {
    id: 'celadonKatana',
    label: 'Katana Celadon',
    scabbardLabel: 'Bainha Índigo',
    dimensions: {
      bladeLengthScale: 0.48,
      gripScaleX: 0.54,
      gripScaleZ: 0.38,
      guardScaleX: 0.62,
      guardScaleZ: 0.52,
      bladeScaleX: 0.84,
      bladeScaleZ: 0.74,
      curveZ: 0.016,
      gripOffsetPos: [0.002, -0.022, 0.012],
      gripOffsetRotX: 0.15,
    },
    palette: {
      gripBase: '#1f263b',
      gripWrap: '#9e2a3b',
      metalAccent: '#ebba52',
      guardDark: '#2b3248',
      bladeSpine: '#46546e',
      bladeBody: '#b6c9e4',
      bladeEdge: '#ffffff',
      scabbardBody: '#1e2740',
      scabbardShade: '#13192b',
      scabbardCord: '#9e2a3b',
    },
  },
  {
    id: 'crimsonKatana',
    label: 'Lâmina Carmesim',
    scabbardLabel: 'Bainha Carmesim',
    dimensions: {
      bladeLengthScale: 0.51,
      gripScaleX: 0.52,
      gripScaleZ: 0.36,
      guardScaleX: 0.65,
      guardScaleZ: 0.55,
      bladeScaleX: 0.86,
      bladeScaleZ: 0.78,
      curveZ: 0.02,
      gripOffsetPos: [0.002, -0.022, 0.012],
      gripOffsetRotX: 0.15,
    },
    palette: {
      gripBase: '#1a151b',
      gripWrap: '#d48d2f',
      metalAccent: '#f2c864',
      guardDark: '#361620',
      bladeSpine: '#2f293b',
      bladeBody: '#d97a86',
      bladeEdge: '#fff1f3',
      scabbardBody: '#751c2b',
      scabbardShade: '#4a101b',
      scabbardCord: '#e6b44c',
    },
  },
];

export const KAEL_WEAPON_MAP: Record<KaelWeaponId, KaelWeaponSpec> = KAEL_WEAPONS.reduce(
  (acc, spec) => {
    acc[spec.id] = spec;
    return acc;
  },
  {} as Record<KaelWeaponId, KaelWeaponSpec>,
);

const RAW_POMMEL_END_Y = -0.105;
const RAW_GRIP_END_Y = 0.077;
const RAW_GUARD_END_Y = 0.112;
const RAW_MIN_Y = -0.12;
const RAW_MAX_Y = 1.226;

export interface RefinedKatanaResult {
  geometry: THREE.BufferGeometry;
  bladeStartY: number;
  bladeTipY: number;
  bladeHalfX: number;
  bladeHalfZ: number;
}

/**
 * Refines Novo KAEL's embedded katana mesh geometry:
 * - Shortens blade length proportionally to Kael's anime stature
 * - Thins the grip (cabo) so Kael's curled fingers wrap cleanly around it
 * - Compacts the tsuba crossguard & adds subtle katana curvature (sori)
 * - Re-projects UVs cleanly for cel-shaded weapon texturing
 */
export function refineKatanaGeometry(
  sourceGeometry: THREE.BufferGeometry,
  dims: KaelWeaponDimensions,
): RefinedKatanaResult {
  const geo = sourceGeometry.clone();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const rawBladeSpan = RAW_MAX_Y - RAW_GUARD_END_Y;
  const newMaxY = RAW_GUARD_END_Y + rawBladeSpan * dims.bladeLengthScale;
  const newSpanY = newMaxY - RAW_MIN_Y;

  const uvs = new Float32Array(pos.count * 2);
  let bladeHalfX = 0.005;
  let bladeHalfZ = 0.015;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    if (y <= RAW_GRIP_END_Y) {
      // Narrow handle & pommel to match closed hand grip
      x *= dims.gripScaleX;
      z *= dims.gripScaleZ;
      if (y < RAW_POMMEL_END_Y) {
        y = RAW_POMMEL_END_Y + (y - RAW_POMMEL_END_Y) * 0.85;
      }
    } else if (y <= RAW_GUARD_END_Y) {
      // Compact tsuba crossguard & habaki collar
      const isGuardPlate = Math.abs(x) > 0.014 || Math.abs(z) > 0.024;
      if (isGuardPlate) {
        x *= dims.guardScaleX;
        z *= dims.guardScaleZ;
      } else {
        x *= dims.bladeScaleX;
        z *= dims.bladeScaleZ;
      }
    } else {
      // Shorten blade and add subtle katana curvature (sori) toward +Z spine
      const t = THREE.MathUtils.clamp((y - RAW_GUARD_END_Y) / rawBladeSpan, 0, 1);
      y = RAW_GUARD_END_Y + t * rawBladeSpan * dims.bladeLengthScale;
      x *= dims.bladeScaleX;
      z = z * dims.bladeScaleZ + Math.pow(t, 1.7) * dims.curveZ;
      bladeHalfX = Math.max(bladeHalfX, Math.abs(x));
      bladeHalfZ = Math.max(bladeHalfZ, Math.abs(z - Math.pow(t, 1.7) * dims.curveZ));
    }

    pos.setXYZ(i, x, y, z);

    const u = THREE.MathUtils.clamp((y - RAW_MIN_Y) / newSpanY, 0.002, 0.998);
    let v: number;
    if (y >= 0.076 && y <= 0.112 && (Math.abs(x) > 0.012 || Math.abs(z) > 0.018)) {
      const radial = Math.min(1, Math.hypot(x / 0.036, z / 0.056));
      v = THREE.MathUtils.clamp(0.15 + radial * 0.7, 0.05, 0.95);
    } else {
      v = THREE.MathUtils.clamp((z + 0.018) / 0.036, 0.05, 0.95);
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  pos.needsUpdate = true;
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.computeBoundingBox();

  return {
    geometry: geo,
    bladeStartY: RAW_GUARD_END_Y,
    bladeTipY: newMaxY,
    bladeHalfX,
    bladeHalfZ,
  };
}

export function createWeaponTexture(palette: KaelWeaponPalette): THREE.CanvasTexture {
  const width = 512;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const uToX = (u: number) => Math.round(u * width);
  const xPommelEnd = uToX(0.02);
  const xGripEnd = uToX(0.195);
  const xGuardEnd = uToX(0.228);
  const xHabakiEnd = uToX(0.246);

  // 1. Pommel cap (kashira)
  const pommelGrad = ctx.createLinearGradient(0, 0, 0, height);
  pommelGrad.addColorStop(0, palette.metalAccent);
  pommelGrad.addColorStop(0.55, '#c78f2e');
  pommelGrad.addColorStop(1, '#6e4914');
  ctx.fillStyle = pommelGrad;
  ctx.fillRect(0, 0, xPommelEnd, height);

  // 2. Wrapped grip (tsuka)
  ctx.fillStyle = palette.gripBase;
  ctx.fillRect(xPommelEnd, 0, xGripEnd - xPommelEnd, height);

  ctx.strokeStyle = palette.gripWrap;
  ctx.lineWidth = 7;
  const stepX = 11;
  for (let x = xPommelEnd - 10; x < xGripEnd + 10; x += stepX) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + stepX * 1.4, height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(x + stepX * 1.4, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  ctx.fillStyle = palette.metalAccent;
  for (let gx = xPommelEnd + 16; gx < xGripEnd - 10; gx += 22) {
    ctx.beginPath();
    ctx.arc(gx, height * 0.5, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Tsuba crossguard
  const guardGrad = ctx.createLinearGradient(0, 0, 0, height);
  guardGrad.addColorStop(0, '#59411b');
  guardGrad.addColorStop(0.25, palette.metalAccent);
  guardGrad.addColorStop(0.55, palette.guardDark);
  guardGrad.addColorStop(0.82, palette.metalAccent);
  guardGrad.addColorStop(1, '#4a3514');
  ctx.fillStyle = guardGrad;
  ctx.fillRect(xGripEnd, 0, xGuardEnd - xGripEnd, height);

  // 4. Habaki blade collar
  const habakiGrad = ctx.createLinearGradient(0, 0, 0, height);
  habakiGrad.addColorStop(0, '#ffe394');
  habakiGrad.addColorStop(0.5, palette.metalAccent);
  habakiGrad.addColorStop(1, '#7d5518');
  ctx.fillStyle = habakiGrad;
  ctx.fillRect(xGuardEnd, 0, xHabakiEnd - xGuardEnd, height);

  // 5. Blade body + hamon temper line
  const bladeGrad = ctx.createLinearGradient(0, 0, 0, height);
  bladeGrad.addColorStop(0.0, palette.bladeSpine);
  bladeGrad.addColorStop(0.36, palette.bladeBody);
  bladeGrad.addColorStop(0.68, palette.bladeBody);
  bladeGrad.addColorStop(0.82, palette.bladeEdge);
  bladeGrad.addColorStop(1.0, '#ffffff');
  ctx.fillStyle = bladeGrad;
  ctx.fillRect(xHabakiEnd, 0, width - xHabakiEnd, height);

  ctx.beginPath();
  const baseHamonY = height * 0.72;
  ctx.moveTo(xHabakiEnd, height);
  ctx.lineTo(xHabakiEnd, baseHamonY);
  for (let x = xHabakiEnd; x <= width; x += 6) {
    const wave =
      Math.sin((x - xHabakiEnd) * 0.14) * 9 + Math.cos((x - xHabakiEnd) * 0.06) * 4;
    ctx.lineTo(x, baseHamonY + wave);
  }
  ctx.lineTo(width, height);
  ctx.closePath();

  ctx.fillStyle = palette.bladeEdge;
  ctx.globalAlpha = 0.88;
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#eef5ff';
  ctx.fillRect(xHabakiEnd, Math.round(height * 0.41), width - xHabakiEnd, 3);

  ctx.fillStyle = '#252c40';
  ctx.fillRect(xHabakiEnd - 2, 0, 3, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createStaticSmoothOutlineGeometry(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const outGeo = geo.clone();
  if (!outGeo.attributes.normal) {
    outGeo.computeVertexNormals();
  }
  const pos = outGeo.attributes.position as THREE.BufferAttribute;
  const norm = outGeo.attributes.normal as THREE.BufferAttribute;
  const accum = new Map<string, THREE.Vector3>();

  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
    let vec = accum.get(key);
    if (!vec) {
      vec = new THREE.Vector3();
      accum.set(key, vec);
    }
    vec.x += norm.getX(i);
    vec.y += norm.getY(i);
    vec.z += norm.getZ(i);
  }

  const outArray = new Float32Array(pos.count * 3);
  const tmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
    tmp.copy(accum.get(key)!);
    if (tmp.lengthSq() > 1e-8) {
      tmp.normalize();
    } else {
      tmp.set(0, 1, 0);
    }
    outArray[i * 3] = tmp.x;
    outArray[i * 3 + 1] = tmp.y;
    outArray[i * 3 + 2] = tmp.z;
  }

  outGeo.setAttribute('aOutlineNormal', new THREE.BufferAttribute(outArray, 3));
  return outGeo;
}

/**
 * Generates a swept curved scabbard (saya) geometry tailored parametrically
 * to the weapon's blade length, cross-section, and curvature (sori).
 */
function createCurvedScabbardTubeGeometry(
  bladeStartY: number,
  bladeTipY: number,
  halfX: number,
  halfZ: number,
  curveZ: number,
): THREE.BufferGeometry {
  const yStart = bladeStartY - 0.003;
  const yEnd = bladeTipY + 0.036;
  const spanY = yEnd - yStart;
  const segmentsY = 18;
  const ringPts = 12;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segmentsY; iy++) {
    const v = iy / segmentsY;
    const y = yStart + v * spanY;
    const curveT = THREE.MathUtils.clamp((y - bladeStartY) / (bladeTipY - bladeStartY), 0, 1.05);
    const zOffset = Math.pow(curveT, 1.7) * curveZ;
    // Slight taper toward the kojiri tip
    const taper = 1 - Math.max(0, v - 0.72) * 0.42;
    const rx = (halfX + 0.0068) * taper;
    const rz = (halfZ + 0.0055) * taper;

    for (let ir = 0; ir <= ringPts; ir++) {
      const a = (ir / ringPts) * Math.PI * 2;
      const px = Math.cos(a) * rx;
      const pz = Math.sin(a) * rz + zOffset;
      positions.push(px, y, pz);
      uvs.push(ir / ringPts, v);
    }
  }

  const rowStride = ringPts + 1;
  for (let iy = 0; iy < segmentsY; iy++) {
    for (let ir = 0; ir < ringPts; ir++) {
      const a = iy * rowStride + ir;
      const b = a + 1;
      const c = (iy + 1) * rowStride + ir;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Cap tip end cleanly
  const tipCenterIdx = positions.length / 3;
  const tipCurveZ = Math.pow(1.05, 1.7) * curveZ;
  positions.push(0, yEnd + 0.006, tipCurveZ);
  uvs.push(0.5, 1);
  const lastRowStart = segmentsY * rowStride;
  for (let ir = 0; ir < ringPts; ir++) {
    indices.push(lastRowStart + ir, tipCenterIdx, lastRowStart + ir + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface ModularWeaponBundle {
  id: KaelWeaponId;
  spec: KaelWeaponSpec;
  /** Group holding the refined weapon mesh + grip alignment offset */
  weaponGroup: THREE.Group;
  /** Group holding the compatible multi-part scabbard (bainha) aligned in identical local coordinates */
  scabbardGroup: THREE.Group;
  /** Total length of the blade portion for sheathing slide animation */
  bladeLength: number;
  dispose: () => void;
}

/**
 * Builds a complete modular weapon + matching scabbard (bainha) pair.
 * Swapping weapons swaps both `weaponGroup` and `scabbardGroup` seamlessly
 * because both share the exact same blade coordinate space (y=guard -> y=tip).
 */
export function createModularWeaponBundle(options: {
  spec: KaelWeaponSpec;
  rawKatanaGeometry: THREE.BufferGeometry;
  gradientMap: THREE.DataTexture;
  sharedUniforms: WindShaderUniforms;
  outlineMaterial: THREE.MeshBasicMaterial;
  isSoftwareGl: boolean;
}): ModularWeaponBundle {
  const { spec, rawKatanaGeometry, gradientMap, sharedUniforms, outlineMaterial, isSoftwareGl } =
    options;
  const disposables: Array<{ dispose: () => void }> = [];

  const refined = refineKatanaGeometry(rawKatanaGeometry, spec.dimensions);
  const weaponTex = createWeaponTexture(spec.palette);
  disposables.push(refined.geometry, weaponTex);

  const weaponMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: weaponTex,
    gradientMap,
  });
  applyAnimeToonEnhancement(weaponMat, sharedUniforms, {
    windStrength: 0,
    rimMultiplier: 1.05,
  });
  disposables.push(weaponMat);

  const weaponGroup = new THREE.Group();
  weaponGroup.name = `Weapon_${spec.id}`;

  const weaponMesh = new THREE.Mesh(refined.geometry, weaponMat);
  weaponMesh.name = `KatanaMesh_${spec.id}`;
  weaponMesh.castShadow = !isSoftwareGl;
  weaponMesh.receiveShadow = !isSoftwareGl;
  weaponMesh.frustumCulled = false;

  const weaponOutlineGeo = createStaticSmoothOutlineGeometry(refined.geometry);
  disposables.push(weaponOutlineGeo);
  const weaponOutline = new THREE.Mesh(weaponOutlineGeo, outlineMaterial);
  weaponOutline.frustumCulled = false;
  weaponOutline.castShadow = false;
  weaponOutline.receiveShadow = false;
  weaponOutline.renderOrder = -1;

  weaponGroup.add(weaponMesh, weaponOutline);

  // Build 5-part compatible scabbard (bainha) in matching blade coordinates
  const scabbardGroup = new THREE.Group();
  scabbardGroup.name = `Scabbard_${spec.id}`;

  const sayaGeo = createCurvedScabbardTubeGeometry(
    refined.bladeStartY,
    refined.bladeTipY,
    refined.bladeHalfX,
    refined.bladeHalfZ,
    spec.dimensions.curveZ,
  );
  const sayaOutlineGeo = createStaticSmoothOutlineGeometry(sayaGeo);
  disposables.push(sayaGeo, sayaOutlineGeo);

  const sayaMat = new THREE.MeshToonMaterial({
    color: spec.palette.scabbardBody,
    gradientMap,
  });
  applyAnimeToonEnhancement(sayaMat, sharedUniforms, {
    windStrength: 0,
    rimMultiplier: 0.9,
  });

  const metalMat = new THREE.MeshToonMaterial({
    color: spec.palette.metalAccent,
    gradientMap,
  });
  applyAnimeToonEnhancement(metalMat, sharedUniforms, {
    windStrength: 0,
    rimMultiplier: 1.1,
  });

  const cordMat = new THREE.MeshToonMaterial({
    color: spec.palette.scabbardCord,
    gradientMap,
  });
  applyAnimeToonEnhancement(cordMat, sharedUniforms, {
    windStrength: 0,
    rimMultiplier: 0.75,
  });

  const mouthSlotMat = new THREE.MeshBasicMaterial({
    color: 0x0b0d14,
  });
  disposables.push(sayaMat, metalMat, cordMat, mouthSlotMat);

  // 1. Primary scabbard body (saya) + outline
  const sayaMesh = new THREE.Mesh(sayaGeo, sayaMat);
  sayaMesh.castShadow = !isSoftwareGl;
  sayaMesh.receiveShadow = !isSoftwareGl;
  sayaMesh.frustumCulled = false;

  const sayaOutline = new THREE.Mesh(sayaOutlineGeo, outlineMaterial);
  sayaOutline.frustumCulled = false;
  sayaOutline.renderOrder = -1;
  scabbardGroup.add(sayaMesh, sayaOutline);

  // 2. Koiguchi mouth collar + dark interior slot where blade enters
  const mouthCollarGeo = new THREE.CylinderGeometry(1, 1, 0.022, 12);
  mouthCollarGeo.scale(refined.bladeHalfX + 0.0085, 1, refined.bladeHalfZ + 0.0072);
  const mouthCollar = new THREE.Mesh(mouthCollarGeo, metalMat);
  mouthCollar.position.set(0, refined.bladeStartY + 0.005, 0);
  mouthCollar.castShadow = !isSoftwareGl;

  const mouthSlotGeo = new THREE.BoxGeometry(
    refined.bladeHalfX * 2.1,
    0.006,
    refined.bladeHalfZ * 2.1,
  );
  const mouthSlot = new THREE.Mesh(mouthSlotGeo, mouthSlotMat);
  mouthSlot.position.set(0, refined.bladeStartY - 0.002, 0);

  // 3. Sageo cord wrap band near hip attachment
  const cordBandGeo = new THREE.CylinderGeometry(1, 1, 0.056, 12);
  cordBandGeo.scale(refined.bladeHalfX + 0.0092, 1, refined.bladeHalfZ + 0.008);
  const cordBand = new THREE.Mesh(cordBandGeo, cordMat);
  cordBand.position.set(0, refined.bladeStartY + 0.095, 0.0015);
  cordBand.castShadow = !isSoftwareGl;

  // 4. Kojiri metallic tip cap at bottom of scabbard
  const tipCapGeo = new THREE.CylinderGeometry(
    0.58,
    0.8,
    0.048,
    12,
  );
  tipCapGeo.scale(refined.bladeHalfX + 0.007, 1, refined.bladeHalfZ + 0.0058);
  const tipCurveZ = Math.pow(1.02, 1.7) * spec.dimensions.curveZ;
  const tipCap = new THREE.Mesh(tipCapGeo, metalMat);
  tipCap.position.set(0, refined.bladeTipY + 0.02, tipCurveZ);
  tipCap.rotation.x = -0.04;
  tipCap.castShadow = !isSoftwareGl;

  disposables.push(mouthCollarGeo, mouthSlotGeo, cordBandGeo, tipCapGeo);
  scabbardGroup.add(mouthCollar, mouthSlot, cordBand, tipCap);

  return {
    id: spec.id,
    spec,
    weaponGroup,
    scabbardGroup,
    bladeLength: refined.bladeTipY - refined.bladeStartY,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
