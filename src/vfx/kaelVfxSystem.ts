import * as THREE from 'three';
import { KaelAnimId } from '../kael/kaelConfig';
import { KaelWeaponId } from '../kael/weaponCatalog';

function createSlashArcTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  // Horizontal taper (razor-sharp tips on both ends) x vertical bright edge -> soft trail
  for (let x = 0; x < w; x++) {
    const u = x / (w - 1);
    const tipFade = Math.sin(u * Math.PI);
    const tipPow = Math.pow(tipFade, 0.55);
    const grad = ctx.createLinearGradient(x, 0, x, h);
    grad.addColorStop(0.0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.18, `rgba(255,255,255,${(0.95 * tipPow).toFixed(3)})`);
    grad.addColorStop(0.38, `rgba(255,255,255,${(0.85 * tipPow).toFixed(3)})`);
    grad.addColorStop(0.75, `rgba(220,240,255,${(0.28 * tipPow).toFixed(3)})`);
    grad.addColorStop(1.0, 'rgba(200,230,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, 1, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRadialGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 2, c, c, c);
  grad.addColorStop(0.0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.82)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.25)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGroundCrackTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const center = size * 0.5;
  let seed = 7319;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const strokeCrack = (points: Array<{ x: number; y: number }>, width: number) => {
    if (points.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(39, 30, 36, 0.94)';
    ctx.lineWidth = width;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 54, 75, 0.82)';
    ctx.lineWidth = Math.max(1, width * 0.28);
    ctx.shadowColor = 'rgba(255, 34, 62, 0.7)';
    ctx.shadowBlur = 5;
    ctx.stroke();
    ctx.shadowBlur = 0;
  };

  for (let ray = 0; ray < 11; ray++) {
    const angle = (ray / 11) * Math.PI * 2 + (random() - 0.5) * 0.22;
    const length = 145 + random() * 75;
    const segmentCount = 6 + Math.floor(random() * 3);
    const points = [{ x: center, y: center }];
    const pointAngles = [angle];
    let localAngle = angle;

    for (let step = 1; step <= segmentCount; step++) {
      localAngle += (random() - 0.5) * 0.24;
      const distance = (length * step) / segmentCount;
      points.push({
        x: center + Math.cos(localAngle) * distance,
        y: center + Math.sin(localAngle) * distance,
      });
      pointAngles.push(localAngle);
    }
    strokeCrack(points, 7 + random() * 2);

    for (let branch = 2; branch < segmentCount; branch += 2) {
      if (random() < 0.38) continue;
      const origin = points[branch];
      const branchAngle =
        pointAngles[branch] + (random() < 0.5 ? -1 : 1) * (0.48 + random() * 0.72);
      const branchLength = 28 + random() * 62;
      const branchPoints = [origin];
      let branchTurn = branchAngle;
      const branchSegments = 2 + Math.floor(random() * 2);
      for (let step = 1; step <= branchSegments; step++) {
        branchTurn += (random() - 0.5) * 0.34;
        const distance = (branchLength * step) / branchSegments;
        branchPoints.push({
          x: origin.x + Math.cos(branchTurn) * distance,
          y: origin.y + Math.sin(branchTurn) * distance,
        });
      }
      strokeCrack(branchPoints, 3 + random() * 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Curved crescent ribbon geometry (centered at origin, lying roughly in XZ with outer edge forward +Z).
 */
function createCrescentSlashGeometry(): THREE.BufferGeometry {
  const segs = 32;
  const innerR = 0.72;
  const outerR = 1.38;
  const arcSpan = Math.PI * 1.18;
  const startAngle = -arcSpan * 0.5;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const angle = startAngle + u * arcSpan;
    const taper = Math.sin(u * Math.PI);
    const localOuter = innerR + (outerR - innerR) * (0.3 + 0.7 * taper);
    const sx = Math.sin(angle);
    const cz = Math.cos(angle);

    positions.push(sx * localOuter, 0, cz * localOuter);
    uvs.push(u, 0);

    positions.push(sx * innerR, 0, cz * innerR);
    uvs.push(u, 1);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

interface PooledSlash {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  spinSpeed: number;
  baseOpacity: number;
}

interface PooledRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  vx: number;
  vy: number;
  vz: number;
  baseOpacity: number;
}

interface PooledBeam {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  startScale: THREE.Vector3;
  endScale: THREE.Vector3;
  vx: number;
  vy: number;
  vz: number;
  baseOpacity: number;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

interface DustParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  color: THREE.Color;
}

interface PooledGroundCrack {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
}

interface GroundDebrisParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  groundY: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  color: THREE.Color;
}

export interface KaelVfxSystem {
  triggerSkillVfx: (
    animId: KaelAnimId,
    pulseIdx: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    weaponId: KaelWeaponId,
    sampleGroundY: (x: number, z: number) => number,
  ) => void;
  emitRockImpact: (
    x: number,
    y: number,
    z: number,
    shattered: boolean,
    radius: number,
  ) => void;
  emitEnemyImpact: (x: number, y: number, z: number, colorHex: number, heavy?: boolean) => void;
  updateTrail: (
    active: boolean,
    baseW: THREE.Vector3,
    tipW: THREE.Vector3,
    weaponId: KaelWeaponId,
    activeAnim: KaelAnimId,
  ) => void;
  update: (dt: number, cameraPos: THREE.Vector3) => void;
  dispose: () => void;
}

const SLASH_POOL_SIZE = 12;
const RING_POOL_SIZE = 12;
const BEAM_POOL_SIZE = 12;
const SPARK_POOL_SIZE = 72;
const DUST_POOL_SIZE = 28;
const GROUND_CRACK_POOL_SIZE = 4;
const GROUND_DEBRIS_POOL_SIZE = 48;
const TRAIL_SAMPLES = 9;

export function createKaelVfxSystem(scene: THREE.Scene): KaelVfxSystem {
  const vfxRoot = new THREE.Group();
  vfxRoot.name = 'KaelVfxRoot';
  scene.add(vfxRoot);

  const slashTex = createSlashArcTexture();
  const glowTex = createRadialGlowTexture();
  const groundCrackTex = createGroundCrackTexture();
  const slashGeo = createCrescentSlashGeometry();
  const ringGeo = new THREE.RingGeometry(0.72, 1.0, 44);
  ringGeo.rotateX(-Math.PI / 2);
  const beamGeo = new THREE.CylinderGeometry(0.06, 0.34, 1.0, 10, 1, true);
  beamGeo.translate(0, 0.5, 0);
  const groundCrackGeo = new THREE.PlaneGeometry(1, 1);

  const groundCrackPool: PooledGroundCrack[] = [];
  for (let i = 0; i < GROUND_CRACK_POOL_SIZE; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: groundCrackTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      alphaTest: 0.015,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(groundCrackGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 7;
    mesh.rotation.order = 'YXZ';
    vfxRoot.add(mesh);
    groundCrackPool.push({
      mesh,
      mat,
      active: false,
      life: 0,
      maxLife: 0.8,
      startScale: 0.5,
      endScale: 5.5,
      baseOpacity: 0.92,
    });
  }

  const slashPool: PooledSlash[] = [];
  for (let i = 0; i < SLASH_POOL_SIZE; i++) {
    // First half: NormalBlending cel-anime outer crescent (pops cleanly over bright grass)
    // Second half: AdditiveBlending luminous core highlight
    const isAdditive = i >= SLASH_POOL_SIZE / 2;
    const mat = new THREE.MeshBasicMaterial({
      map: slashTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: isAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(slashGeo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = isAdditive ? 11 : 10;
    vfxRoot.add(mesh);
    slashPool.push({
      mesh,
      mat,
      active: false,
      life: 0,
      maxLife: 0.28,
      startScale: 1,
      endScale: 1.5,
      spinSpeed: 0,
      baseOpacity: 0.94,
    });
  }

  const ringPool: PooledRing[] = [];
  for (let i = 0; i < RING_POOL_SIZE; i++) {
    const isAdditive = i >= RING_POOL_SIZE / 2;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: isAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = isAdditive ? 10 : 9;
    vfxRoot.add(mesh);
    ringPool.push({
      mesh,
      mat,
      active: false,
      life: 0,
      maxLife: 0.38,
      startScale: 0.5,
      endScale: 2.5,
      vx: 0,
      vy: 0,
      vz: 0,
      baseOpacity: 0.9,
    });
  }

  const beamPool: PooledBeam[] = [];
  for (let i = 0; i < BEAM_POOL_SIZE; i++) {
    const isAdditive = i >= BEAM_POOL_SIZE / 2;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: isAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(beamGeo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = isAdditive ? 10 : 9;
    vfxRoot.add(mesh);
    beamPool.push({
      mesh,
      mat,
      active: false,
      life: 0,
      maxLife: 0.34,
      startScale: new THREE.Vector3(1, 1, 1),
      endScale: new THREE.Vector3(1, 1, 1),
      vx: 0,
      vy: 0,
      vz: 0,
      baseOpacity: 0.85,
    });
  }

  // Single InstancedMesh for all sparks (1 draw call for up to 72 glowing particles)
  const sparkQuadGeo = new THREE.PlaneGeometry(0.28, 0.28);
  const sparkInstMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.86,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sparkInst = new THREE.InstancedMesh(sparkQuadGeo, sparkInstMat, SPARK_POOL_SIZE);
  sparkInst.frustumCulled = false;
  sparkInst.renderOrder = 11;
  // Pre-allocate instanceColor buffer BEFORE renderer.compile() so USE_INSTANCING_COLOR compiles cleanly
  const _initColor = new THREE.Color(0xffffff);
  for (let i = 0; i < SPARK_POOL_SIZE; i++) {
    sparkInst.setColorAt(i, _initColor);
  }
  if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;
  sparkInst.count = 0;
  vfxRoot.add(sparkInst);

  const sparks: SparkParticle[] = Array.from({ length: SPARK_POOL_SIZE }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 0.45,
    size: 1,
    color: new THREE.Color(0xffffff),
  }));

  // Single InstancedMesh for stone dust puffs
  const dustQuadGeo = new THREE.PlaneGeometry(0.58, 0.58);
  const dustInstMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const dustInst = new THREE.InstancedMesh(dustQuadGeo, dustInstMat, DUST_POOL_SIZE);
  dustInst.frustumCulled = false;
  dustInst.renderOrder = 8;
  for (let i = 0; i < DUST_POOL_SIZE; i++) {
    dustInst.setColorAt(i, _initColor);
  }
  if (dustInst.instanceColor) dustInst.instanceColor.needsUpdate = true;
  dustInst.count = 0;
  vfxRoot.add(dustInst);

  const dusts: DustParticle[] = Array.from({ length: DUST_POOL_SIZE }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 0.68,
    startScale: 0.7,
    endScale: 2.1,
    color: new THREE.Color(0xd7deea),
  }));

  const groundDebrisGeo = new THREE.DodecahedronGeometry(1, 0);
  const groundDebrisMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    flatShading: true,
    roughness: 1,
    metalness: 0,
  });
  const groundDebrisInst = new THREE.InstancedMesh(
    groundDebrisGeo,
    groundDebrisMat,
    GROUND_DEBRIS_POOL_SIZE,
  );
  groundDebrisInst.frustumCulled = false;
  groundDebrisInst.renderOrder = 7;
  for (let i = 0; i < GROUND_DEBRIS_POOL_SIZE; i++) {
    groundDebrisInst.setColorAt(i, _initColor);
  }
  if (groundDebrisInst.instanceColor) groundDebrisInst.instanceColor.needsUpdate = true;
  groundDebrisInst.count = 0;
  vfxRoot.add(groundDebrisInst);

  const groundDebris: GroundDebrisParticle[] = Array.from(
    { length: GROUND_DEBRIS_POOL_SIZE },
    () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      groundY: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.9,
      scale: 0.12,
      rotationX: 0,
      rotationY: 0,
      rotationZ: 0,
      spinX: 0,
      spinY: 0,
      spinZ: 0,
      color: new THREE.Color(0x76695e),
    }),
  );

  // Sword blade-tip dynamic trail ribbon (shown only during active combat swings)
  const trailPositions = new Float32Array(TRAIL_SAMPLES * 2 * 3);
  const trailUvs = new Float32Array(TRAIL_SAMPLES * 2 * 2);
  const trailIndices: number[] = [];
  for (let i = 0; i < TRAIL_SAMPLES; i++) {
    const u = i / (TRAIL_SAMPLES - 1);
    trailUvs[i * 4] = u;
    trailUvs[i * 4 + 1] = 0;
    trailUvs[i * 4 + 2] = u;
    trailUvs[i * 4 + 3] = 1;
    if (i < TRAIL_SAMPLES - 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      trailIndices.push(a, b, c, b, d, c);
    }
  }
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  trailGeo.setAttribute('uv', new THREE.BufferAttribute(trailUvs, 2));
  trailGeo.setIndex(trailIndices);
  const trailMat = new THREE.MeshBasicMaterial({
    map: slashTex,
    color: 0x7df9c6,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const trailMesh = new THREE.Mesh(trailGeo, trailMat);
  trailMesh.frustumCulled = false;
  trailMesh.visible = false;
  trailMesh.renderOrder = 10;
  vfxRoot.add(trailMesh);

  const trailRingBase: THREE.Vector3[] = Array.from({ length: TRAIL_SAMPLES }, () => new THREE.Vector3());
  const trailRingTip: THREE.Vector3[] = Array.from({ length: TRAIL_SAMPLES }, () => new THREE.Vector3());
  let trailSampleCount = 0;

  // Single pooled dynamic glow light (stays in scene permanently to avoid shader recompilation)
  const impactLight = new THREE.PointLight(0xffffff, 0, 8.5, 1.8);
  vfxRoot.add(impactLight);
  let lightTimer = 0;
  let lightDuration = 0.25;
  let lightPeakIntensity = 0;

  let slashNormCursor = 0;
  let slashAddCursor = 0;
  let ringNormCursor = 0;
  let ringAddCursor = 0;
  let beamNormCursor = 0;
  let beamAddCursor = 0;
  let sparkCursor = 0;
  let dustCursor = 0;
  let groundCrackCursor = 0;
  let groundDebrisCursor = 0;

  const _dummy = new THREE.Object3D();
  const _quat = new THREE.Quaternion();
  const _euler = new THREE.Euler();

  const pulseLight = (x: number, y: number, z: number, colorHex: number, intensity: number, duration: number) => {
    impactLight.position.set(x, y, z);
    impactLight.color.setHex(colorHex);
    lightPeakIntensity = intensity;
    lightDuration = duration;
    lightTimer = duration;
    impactLight.intensity = intensity;
  };

  const spawnSlash = (opts: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch?: number;
    roll?: number;
    colorHex: number;
    startScale: number;
    endScale: number;
    maxLife: number;
    spinSpeed?: number;
    opacity?: number;
    additive?: boolean;
  }) => {
    const half = SLASH_POOL_SIZE / 2;
    const slot = opts.additive
      ? half + (slashAddCursor++ % half)
      : slashNormCursor++ % half;
    const s = slashPool[slot];
    s.active = true;
    s.life = 0;
    s.maxLife = opts.maxLife;
    s.startScale = opts.startScale;
    s.endScale = opts.endScale;
    s.spinSpeed = opts.spinSpeed ?? 0;
    s.baseOpacity = opts.opacity ?? 0.94;
    s.mat.color.setHex(opts.colorHex);
    s.mat.opacity = s.baseOpacity;

    s.mesh.position.set(opts.x, opts.y, opts.z);
    _euler.set(opts.pitch ?? 0, opts.yaw, opts.roll ?? 0, 'YXZ');
    s.mesh.quaternion.setFromEuler(_euler);
    s.mesh.scale.setScalar(opts.startScale);
    s.mesh.visible = true;
  };

  const spawnRing = (opts: {
    x: number;
    y: number;
    z: number;
    pitch?: number;
    yaw?: number;
    colorHex: number;
    startScale: number;
    endScale: number;
    maxLife: number;
    vx?: number;
    vy?: number;
    vz?: number;
    opacity?: number;
    additive?: boolean;
  }) => {
    const half = RING_POOL_SIZE / 2;
    const slot = opts.additive
      ? half + (ringAddCursor++ % half)
      : ringNormCursor++ % half;
    const r = ringPool[slot];
    r.active = true;
    r.life = 0;
    r.maxLife = opts.maxLife;
    r.startScale = opts.startScale;
    r.endScale = opts.endScale;
    r.vx = opts.vx ?? 0;
    r.vy = opts.vy ?? 0;
    r.vz = opts.vz ?? 0;
    r.baseOpacity = opts.opacity ?? 0.9;
    r.mat.color.setHex(opts.colorHex);
    r.mat.opacity = r.baseOpacity;

    r.mesh.position.set(opts.x, opts.y, opts.z);
    _euler.set(opts.pitch ?? 0, opts.yaw ?? 0, 0, 'YXZ');
    r.mesh.quaternion.setFromEuler(_euler);
    r.mesh.scale.setScalar(opts.startScale);
    r.mesh.visible = true;
  };

  const spawnBeam = (opts: {
    x: number;
    y: number;
    z: number;
    pitch?: number;
    yaw?: number;
    roll?: number;
    colorHex: number;
    startScale: THREE.Vector3;
    endScale: THREE.Vector3;
    maxLife: number;
    vx?: number;
    vy?: number;
    vz?: number;
    opacity?: number;
    additive?: boolean;
  }) => {
    const half = BEAM_POOL_SIZE / 2;
    const slot = opts.additive
      ? half + (beamAddCursor++ % half)
      : beamNormCursor++ % half;
    const b = beamPool[slot];
    b.active = true;
    b.life = 0;
    b.maxLife = opts.maxLife;
    b.startScale.copy(opts.startScale);
    b.endScale.copy(opts.endScale);
    b.vx = opts.vx ?? 0;
    b.vy = opts.vy ?? 0;
    b.vz = opts.vz ?? 0;
    b.baseOpacity = opts.opacity ?? 0.85;
    b.mat.color.setHex(opts.colorHex);
    b.mat.opacity = b.baseOpacity;

    b.mesh.position.set(opts.x, opts.y, opts.z);
    _euler.set(opts.pitch ?? 0, opts.yaw ?? 0, opts.roll ?? 0, 'YXZ');
    b.mesh.quaternion.setFromEuler(_euler);
    b.mesh.scale.copy(opts.startScale);
    b.mesh.visible = true;
  };

  const spawnSparkBurst = (
    cx: number,
    cy: number,
    cz: number,
    count: number,
    colorHex: number,
    speed: number,
    size = 1.0,
    biasDirX = 0,
    biasDirZ = 0,
  ) => {
    for (let i = 0; i < count; i++) {
      const sp = sparks[sparkCursor];
      sparkCursor = (sparkCursor + 1) % SPARK_POOL_SIZE;
      const a = Math.random() * Math.PI * 2;
      const h = (0.45 + Math.random() * 0.95) * speed;
      sp.active = true;
      sp.life = 0;
      sp.maxLife = 0.24 + Math.random() * 0.26;
      sp.x = cx + (Math.random() - 0.5) * 0.3;
      sp.y = cy + (Math.random() - 0.5) * 0.3;
      sp.z = cz + (Math.random() - 0.5) * 0.3;
      sp.vx = Math.cos(a) * h + biasDirX * speed * 0.6;
      sp.vy = (0.8 + Math.random() * 2.2) * (speed * 0.35);
      sp.vz = Math.sin(a) * h + biasDirZ * speed * 0.6;
      sp.size = size * (0.65 + Math.random() * 0.85);
      sp.color.setHex(i % 3 === 0 ? 0xffffff : colorHex);
    }
  };

  const spawnDustBurst = (
    cx: number,
    cy: number,
    cz: number,
    count: number,
    spreadRadius: number,
    colors: readonly number[] = [0xd9e1ec, 0xb8c4d6],
  ) => {
    for (let i = 0; i < count; i++) {
      const d = dusts[dustCursor];
      dustCursor = (dustCursor + 1) % DUST_POOL_SIZE;
      const a = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.5;
      const r = spreadRadius * (0.3 + Math.random() * 0.7);
      d.active = true;
      d.life = 0;
      d.maxLife = 0.48 + Math.random() * 0.32;
      d.x = cx + Math.cos(a) * r * 0.4;
      d.y = cy + 0.1 + Math.random() * 0.25;
      d.z = cz + Math.sin(a) * r * 0.4;
      d.vx = Math.cos(a) * (1.2 + Math.random() * 1.4);
      d.vy = 0.5 + Math.random() * 0.9;
      d.vz = Math.sin(a) * (1.2 + Math.random() * 1.4);
      d.startScale = 0.7 + Math.random() * 0.4;
      d.endScale = 2.0 + Math.random() * 0.8;
      d.color.setHex(colors[i % colors.length]);
    }
  };

  const spawnGroundCracks = (
    x: number,
    groundY: number,
    z: number,
    yaw: number,
    endScale: number,
    maxLife: number,
    opacity: number,
  ) => {
    const crack = groundCrackPool[groundCrackCursor];
    groundCrackCursor = (groundCrackCursor + 1) % GROUND_CRACK_POOL_SIZE;
    crack.active = true;
    crack.life = 0;
    crack.maxLife = maxLife;
    crack.startScale = 0.65;
    crack.endScale = endScale;
    crack.baseOpacity = opacity;
    crack.mat.opacity = opacity;
    crack.mesh.position.set(x, groundY + 0.045, z);
    crack.mesh.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ');
    crack.mesh.scale.set(crack.startScale, crack.startScale, 1);
    crack.mesh.visible = true;
  };

  const spawnGroundDebris = (
    cx: number,
    groundY: number,
    cz: number,
    count: number,
    biasDirX = 0,
    biasDirZ = 0,
  ) => {
    const stoneColors = [0x5b5360, 0x77685e, 0x948373, 0x633944];
    for (let i = 0; i < count; i++) {
      const stone = groundDebris[groundDebrisCursor];
      groundDebrisCursor = (groundDebrisCursor + 1) % GROUND_DEBRIS_POOL_SIZE;
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.75 + Math.random() * 2.0;
      stone.active = true;
      stone.life = 0;
      stone.maxLife = 0.72 + Math.random() * 0.42;
      stone.groundY = groundY;
      stone.x = cx + (Math.random() - 0.5) * 0.34;
      stone.y = groundY + 0.12 + Math.random() * 0.12;
      stone.z = cz + (Math.random() - 0.5) * 0.34;
      stone.vx = Math.cos(angle) * speed + biasDirX * (0.45 + Math.random() * 0.55);
      stone.vy = 2.0 + Math.random() * 2.8;
      stone.vz = Math.sin(angle) * speed + biasDirZ * (0.45 + Math.random() * 0.55);
      stone.scale = 0.075 + Math.random() * 0.105;
      stone.rotationX = Math.random() * Math.PI * 2;
      stone.rotationY = Math.random() * Math.PI * 2;
      stone.rotationZ = Math.random() * Math.PI * 2;
      stone.spinX = (Math.random() - 0.5) * 16;
      stone.spinY = (Math.random() - 0.5) * 16;
      stone.spinZ = (Math.random() - 0.5) * 16;
      stone.color.setHex(stoneColors[Math.floor(Math.random() * stoneColors.length)]);
    }
  };

  const spawnGroundRipple = (
    x: number,
    groundY: number,
    z: number,
    colorHex: number,
    endScale: number,
    maxLife: number,
    opacity = 0.78,
    coreColorHex = 0xffffff,
  ) => {
    spawnRing({
      x,
      y: groundY + 0.045,
      z,
      colorHex,
      startScale: 0.18,
      endScale,
      maxLife,
      opacity,
    });
    spawnRing({
      x,
      y: groundY + 0.065,
      z,
      colorHex: coreColorHex,
      startScale: 0.12,
      endScale: endScale * 0.72,
      maxLife: maxLife * 0.78,
      opacity: opacity * 0.72,
      additive: true,
    });
  };

  const getWeaponAccentHex = (weaponId: KaelWeaponId) =>
    weaponId === 'crimsonKatana' ? 0xff5a7a : 0x52f2b8;

  const triggerSkillVfx = (
    animId: KaelAnimId,
    pulseIdx: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    weaponId: KaelWeaponId,
    sampleGroundY: (x: number, z: number) => number,
  ) => {
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const baseColor = getWeaponAccentHex(weaponId);

    switch (animId) {
      case 'comboA': {
        spawnSlash({
          x: x + fwdX * 0.55,
          y: y + 1.08,
          z: z + fwdZ * 0.55,
          yaw: yaw - 0.35,
          pitch: 0.18,
          roll: 0.46,
          colorHex: baseColor,
          startScale: 1.12,
          endScale: 1.82,
          maxLife: 0.3,
          spinSpeed: 3.4,
          opacity: 0.94,
        });
        spawnSlash({
          x: x + fwdX * 0.55,
          y: y + 1.08,
          z: z + fwdZ * 0.55,
          yaw: yaw - 0.35,
          pitch: 0.18,
          roll: 0.46,
          colorHex: 0xffffff,
          startScale: 0.98,
          endScale: 1.56,
          maxLife: 0.24,
          spinSpeed: 3.4,
          opacity: 0.9,
          additive: true,
        });
        spawnSparkBurst(x + fwdX * 1.15, y + 1.1, z + fwdZ * 1.15, 12, baseColor, 3.8, 1.05, fwdX, fwdZ);
        const hitX = x + fwdX * 1.05;
        const hitZ = z + fwdZ * 1.05;
        const hitGroundY = sampleGroundY(hitX, hitZ);
        spawnGroundRipple(hitX, hitGroundY, hitZ, baseColor, 1.35, 0.26, 0.62);
        spawnDustBurst(hitX, hitGroundY + 0.03, hitZ, 4, 0.72, [0xc7d0d7, 0x82909c]);
        pulseLight(x + fwdX * 1.0, y + 1.2, z + fwdZ * 1.0, baseColor, 2.4, 0.2);
        break;
      }

      case 'comboB': {
        spawnSlash({
          x: x + fwdX * 0.58,
          y: y + 1.05,
          z: z + fwdZ * 0.58,
          yaw: yaw + 0.35,
          pitch: -0.14,
          roll: -0.52,
          colorHex: baseColor,
          startScale: 1.18,
          endScale: 1.94,
          maxLife: 0.32,
          spinSpeed: -3.6,
          opacity: 0.94,
        });
        spawnSlash({
          x: x + fwdX * 0.58,
          y: y + 1.05,
          z: z + fwdZ * 0.58,
          yaw: yaw + 0.35,
          pitch: -0.14,
          roll: -0.52,
          colorHex: 0xffffff,
          startScale: 1.02,
          endScale: 1.65,
          maxLife: 0.24,
          spinSpeed: -3.6,
          opacity: 0.9,
          additive: true,
        });
        spawnSparkBurst(x + fwdX * 1.2, y + 1.05, z + fwdZ * 1.2, 13, baseColor, 4.2, 1.1, fwdX, fwdZ);
        const hitX = x + fwdX * 1.12;
        const hitZ = z + fwdZ * 1.12;
        const hitGroundY = sampleGroundY(hitX, hitZ);
        spawnGroundRipple(hitX, hitGroundY, hitZ, baseColor, 1.55, 0.3, 0.68);
        spawnDustBurst(hitX, hitGroundY + 0.03, hitZ, 5, 0.82, [0xc7d0d7, 0x82909c]);
        pulseLight(x + fwdX * 1.0, y + 1.2, z + fwdZ * 1.0, baseColor, 2.6, 0.22);
        break;
      }

      case 'comboC': {
        spawnSlash({
          x: x + fwdX * 0.65,
          y: y + 1.0,
          z: z + fwdZ * 0.65,
          yaw: yaw - 0.5,
          pitch: 0.08,
          roll: 0.16,
          colorHex: baseColor,
          startScale: 1.4,
          endScale: 2.5,
          maxLife: 0.38,
          spinSpeed: 4.5,
          opacity: 0.96,
        });
        spawnSlash({
          x: x + fwdX * 0.65,
          y: y + 1.04,
          z: z + fwdZ * 0.65,
          yaw: yaw - 0.4,
          pitch: -0.08,
          roll: -0.14,
          colorHex: 0xffe696,
          startScale: 1.2,
          endScale: 2.15,
          maxLife: 0.32,
          spinSpeed: 4.8,
          additive: true,
        });
        const hitX = x + fwdX * 1.0;
        const hitZ = z + fwdZ * 1.0;
        const hitGroundY = sampleGroundY(hitX, hitZ);
        spawnGroundRipple(hitX, hitGroundY, hitZ, baseColor, 3.15, 0.42, 0.86, 0xffe696);
        spawnDustBurst(hitX, hitGroundY + 0.03, hitZ, 9, 1.25, [0xc5b4a2, 0x918276]);
        spawnGroundDebris(hitX, hitGroundY, hitZ, 7, fwdX * 0.4, fwdZ * 0.4);
        spawnSparkBurst(x + fwdX * 1.35, y + 1.05, z + fwdZ * 1.35, 20, 0xffe082, 5.2, 1.25, fwdX, fwdZ);
        pulseLight(x + fwdX * 1.2, y + 1.3, z + fwdZ * 1.2, baseColor, 3.8, 0.3);
        break;
      }

      case 'dash': {
        const cyan = 0x1fd4ff;
        spawnRing({
          x: x + fwdX * 0.5,
          y: y + 1.0,
          z: z + fwdZ * 0.5,
          pitch: Math.PI * 0.5,
          yaw,
          colorHex: cyan,
          startScale: 0.5,
          endScale: 2.0,
          maxLife: 0.36,
          vx: fwdX * 2.5,
          vz: fwdZ * 2.5,
          opacity: 0.92,
        });
        spawnRing({
          x: x - fwdX * 0.12,
          y: y + 0.96,
          z: z - fwdZ * 0.12,
          pitch: Math.PI * 0.5,
          yaw,
          colorHex: 0xe8fbff,
          startScale: 0.28,
          endScale: 1.38,
          maxLife: 0.3,
          vx: fwdX * 2.0,
          vz: fwdZ * 2.0,
          opacity: 0.72,
          additive: true,
        });
        spawnBeam({
          x: x + fwdX * 0.2,
          y: y + 0.98,
          z: z + fwdZ * 0.2,
          pitch: Math.PI * 0.5,
          yaw,
          colorHex: 0x52e8ff,
          startScale: new THREE.Vector3(0.62, 1.5, 0.62),
          endScale: new THREE.Vector3(1.25, 3.1, 1.25),
          maxLife: 0.34,
          vx: fwdX * 3.5,
          vz: fwdZ * 3.5,
          opacity: 0.8,
        });
        spawnSlash({
          x: x + fwdX * 0.75,
          y: y + 1.05,
          z: z + fwdZ * 0.75,
          yaw: yaw - 0.3,
          roll: 0.32,
          colorHex: cyan,
          startScale: 1.25,
          endScale: 2.15,
          maxLife: 0.32,
          spinSpeed: 4.2,
          opacity: 0.92,
        });
        spawnSparkBurst(x + fwdX * 0.6, y + 0.95, z + fwdZ * 0.6, 16, cyan, 5.5, 1.2, -fwdX, -fwdZ);
        const dashGroundY = sampleGroundY(x, z);
        spawnDustBurst(x, dashGroundY + 0.03, z, 7, 1.1, [0xcbd5dc, 0x8797a6]);
        spawnGroundDebris(x, dashGroundY, z, 5, -fwdX * 0.55, -fwdZ * 0.55);
        pulseLight(x + fwdX * 0.8, y + 1.1, z + fwdZ * 0.8, cyan, 3.4, 0.28);
        break;
      }

      case 'attack': {
        // Estocada: high-speed azure piercing lance + twin sonic rings
        const azure = 0x16d9c4;
        spawnBeam({
          x: x + fwdX * 0.75,
          y: y + 1.06,
          z: z + fwdZ * 0.75,
          pitch: Math.PI * 0.5,
          yaw,
          colorHex: azure,
          startScale: new THREE.Vector3(0.75, 1.8, 0.75),
          endScale: new THREE.Vector3(0.24, 3.8, 0.24),
          maxLife: 0.34,
          vx: fwdX * 3.2,
          vz: fwdZ * 3.2,
          opacity: 0.92,
        });
        spawnBeam({
          x: x + fwdX * 0.8,
          y: y + 1.06,
          z: z + fwdZ * 0.8,
          pitch: Math.PI * 0.5,
          yaw,
          colorHex: 0xffffff,
          startScale: new THREE.Vector3(0.32, 2.0, 0.32),
          endScale: new THREE.Vector3(0.1, 4.0, 0.1),
          maxLife: 0.28,
          vx: fwdX * 3.6,
          vz: fwdZ * 3.6,
          opacity: 0.96,
          additive: true,
        });
        spawnRing({
          x: x + fwdX * 1.1,
          y: y + 1.06,
          z: z + fwdZ * 1.1,
          pitch: Math.PI * 0.5,
          yaw,
          colorHex: azure,
          startScale: 0.35,
          endScale: 1.85,
          maxLife: 0.34,
          vx: fwdX * 4.5,
          vz: fwdZ * 4.5,
          opacity: 0.92,
        });
        spawnRing({
          x: x + fwdX * 2.0,
          y: y + 1.06,
          z: z + fwdZ * 2.0,
          pitch: Math.PI * 0.5,
          yaw,
          colorHex: 0xc8fff5,
          startScale: 0.18,
          endScale: 1.18,
          maxLife: 0.23,
          vx: fwdX * 1.8,
          vz: fwdZ * 1.8,
          opacity: 0.78,
          additive: true,
        });
        spawnSparkBurst(x + fwdX * 2.0, y + 1.06, z + fwdZ * 2.0, 10, 0xc8fff5, 6.1, 1.0, fwdX, fwdZ);
        spawnSparkBurst(x + fwdX * 1.7, y + 1.06, z + fwdZ * 1.7, 18, azure, 5.4, 1.25, fwdX, fwdZ);
        pulseLight(x + fwdX * 1.5, y + 1.1, z + fwdZ * 1.5, azure, 3.8, 0.26);
        break;
      }

      case 'regularCombo': {
        // Combo Lâmina: golden amber triple rotating wave
        const gold = 0xffa617;
        const rolls = [0.52, -0.48, 0.12];
        const roll = rolls[pulseIdx % rolls.length];
        spawnSlash({
          x: x + fwdX * 0.68,
          y: y + 1.05,
          z: z + fwdZ * 0.68,
          yaw: yaw + (pulseIdx % 2 === 0 ? -0.45 : 0.45),
          pitch: (pulseIdx - 1) * 0.12,
          roll,
          colorHex: gold,
          startScale: 1.28 + pulseIdx * 0.14,
          endScale: 2.25 + pulseIdx * 0.24,
          maxLife: 0.36,
          spinSpeed: pulseIdx % 2 === 0 ? 4.4 : -4.4,
          opacity: 0.95,
        });
        spawnSlash({
          x: x + fwdX * 0.68,
          y: y + 1.05,
          z: z + fwdZ * 0.68,
          yaw: yaw + (pulseIdx % 2 === 0 ? -0.45 : 0.45),
          roll,
          colorHex: 0xfff5c0,
          startScale: 1.1,
          endScale: 1.9,
          maxLife: 0.28,
          spinSpeed: pulseIdx % 2 === 0 ? 4.4 : -4.4,
          additive: true,
        });
        const hitX = x + fwdX * 0.9;
        const hitZ = z + fwdZ * 0.9;
        const hitGroundY = sampleGroundY(hitX, hitZ);
        const rippleScales = [1.5, 2.15, 3.25];
        const rippleLives = [0.28, 0.34, 0.44];
        const rippleOpacities = [0.58, 0.7, 0.88];
        spawnGroundRipple(
          hitX,
          hitGroundY,
          hitZ,
          gold,
          rippleScales[pulseIdx] ?? 1.5,
          rippleLives[pulseIdx] ?? 0.28,
          rippleOpacities[pulseIdx] ?? 0.58,
          0xfff5c0,
        );
        if (pulseIdx === 2) {
          spawnDustBurst(hitX, hitGroundY + 0.03, hitZ, 10, 1.5, [0xd5c09c, 0x98816a]);
          spawnGroundDebris(hitX, hitGroundY, hitZ, 9, fwdX * 0.45, fwdZ * 0.45);
        }
        spawnSparkBurst(x + fwdX * 1.3, y + 1.08, z + fwdZ * 1.3, 16, gold, 4.8, 1.25, fwdX, fwdZ);
        pulseLight(x + fwdX * 1.1, y + 1.2, z + fwdZ * 1.1, gold, 3.6, 0.28);
        break;
      }

      case 'heavyCombo': {
        // Fúria Suprema: crimson-gold explosive cleave + ground shockwave + rising pillars
        const crimson = 0xff2752;
        const gold = 0xffb82e;
        const groundWaveX = x + fwdX * 0.85;
        const groundWaveZ = z + fwdZ * 0.85;
        const groundWaveY = sampleGroundY(groundWaveX, groundWaveZ);
        spawnSlash({
          x: x + fwdX * 0.75,
          y: y + 1.15,
          z: z + fwdZ * 0.75,
          yaw: yaw - 0.55,
          pitch: 0.22,
          roll: pulseIdx === 0 ? 0.62 : -0.25,
          colorHex: crimson,
          startScale: 1.5,
          endScale: 3.0,
          maxLife: 0.44,
          spinSpeed: 4.8,
          opacity: 0.96,
        });
        spawnSlash({
          x: x + fwdX * 0.75,
          y: y + 1.12,
          z: z + fwdZ * 0.75,
          yaw: yaw + 0.45,
          pitch: -0.1,
          roll: -0.58,
          colorHex: gold,
          startScale: 1.3,
          endScale: 2.6,
          maxLife: 0.36,
          spinSpeed: -4.6,
          additive: true,
        });
        spawnGroundCracks(
          groundWaveX,
          groundWaveY,
          groundWaveZ,
          yaw,
          pulseIdx === 0 ? 5.8 : 6.7,
          0.88,
          pulseIdx === 0 ? 0.96 : 0.88,
        );
        spawnRing({
          x: groundWaveX,
          y: groundWaveY + 0.08,
          z: groundWaveZ,
          colorHex: crimson,
          startScale: 0.55,
          endScale: 3.9,
          maxLife: 0.48,
          opacity: 0.94,
        });
        spawnRing({
          x: groundWaveX,
          y: groundWaveY + 0.12,
          z: groundWaveZ,
          colorHex: gold,
          startScale: 0.4,
          endScale: 3.0,
          maxLife: 0.4,
          additive: true,
        });
        for (let p = 0; p < 3; p++) {
          const offsetAngle = yaw + (p - 1) * 0.55;
          const dist = 1.45;
          const pillarX = x + Math.sin(offsetAngle) * dist;
          const pillarZ = z + Math.cos(offsetAngle) * dist;
          const pillarGroundY = sampleGroundY(pillarX, pillarZ);
          spawnBeam({
            x: pillarX,
            y: pillarGroundY + 0.05,
            z: pillarZ,
            colorHex: p === 1 ? gold : crimson,
            startScale: new THREE.Vector3(0.48, 0.5, 0.48),
            endScale: new THREE.Vector3(1.15, 3.2, 1.15),
            maxLife: 0.44,
            opacity: 0.86,
          });
          spawnDustBurst(
            pillarX,
            pillarGroundY + 0.04,
            pillarZ,
            pulseIdx === 0 ? 5 : 4,
            1.15,
            [0xc5b4a2, 0x918276],
          );
          spawnGroundDebris(
            pillarX,
            pillarGroundY,
            pillarZ,
            pulseIdx === 0 ? 8 : 6,
            fwdX * 0.3,
            fwdZ * 0.3,
          );
        }
        spawnSparkBurst(x + fwdX * 1.4, y + 1.0, z + fwdZ * 1.4, 26, crimson, 6.2, 1.4, fwdX, fwdZ);
        spawnDustBurst(
          groundWaveX,
          groundWaveY + 0.04,
          groundWaveZ,
          10,
          1.3,
          [0xc5b4a2, 0x918276],
        );
        pulseLight(x + fwdX * 1.2, y + 1.35, z + fwdZ * 1.2, crimson, 4.8, 0.36);
        break;
      }

      case 'feralSlash': {
        // Garra Sombria: twin crossed violet-magenta X-slashes
        const violet = 0x9b30ff;
        const magenta = 0xff2eb3;
        spawnSlash({
          x: x + fwdX * 0.72,
          y: y + 1.12,
          z: z + fwdZ * 0.72,
          yaw: yaw - 0.32,
          pitch: 0.12,
          roll: 0.78,
          colorHex: violet,
          startScale: 1.35,
          endScale: 2.48,
          maxLife: 0.38,
          spinSpeed: 3.8,
          opacity: 0.95,
        });
        spawnSlash({
          x: x + fwdX * 0.72,
          y: y + 1.12,
          z: z + fwdZ * 0.72,
          yaw: yaw + 0.32,
          pitch: -0.12,
          roll: -0.78,
          colorHex: magenta,
          startScale: 1.35,
          endScale: 2.48,
          maxLife: 0.38,
          spinSpeed: -3.8,
          opacity: 0.92,
        });
        spawnSlash({
          x: x + fwdX * 0.72,
          y: y + 1.12,
          z: z + fwdZ * 0.72,
          yaw: yaw - 0.32,
          pitch: 0.12,
          roll: 0.78,
          colorHex: 0xf4c8ff,
          startScale: 1.15,
          endScale: 2.1,
          maxLife: 0.28,
          spinSpeed: 3.8,
          additive: true,
        });
        const hitX = x + fwdX * 0.95;
        const hitZ = z + fwdZ * 0.95;
        const hitGroundY = sampleGroundY(hitX, hitZ);
        spawnGroundRipple(hitX, hitGroundY, hitZ, violet, 3.25, 0.42, 0.86, 0xf4c8ff);
        spawnDustBurst(hitX, hitGroundY + 0.02, hitZ, 7, 1.05, [0x8d679f, 0x4a365c]);
        spawnSparkBurst(x + fwdX * 1.4, y + 1.1, z + fwdZ * 1.4, 22, magenta, 5.6, 1.35, fwdX, fwdZ);
        spawnSparkBurst(x + fwdX * 1.55, y + 0.9, z + fwdZ * 1.55, 10, violet, 4.7, 0.95, fwdX, fwdZ);
        pulseLight(x + fwdX * 1.2, y + 1.25, z + fwdZ * 1.2, violet, 4.2, 0.3);
        break;
      }

      default:
        break;
    }
  };

  const emitRockImpact = (
    x: number,
    y: number,
    z: number,
    shattered: boolean,
    radius: number,
  ) => {
    const sparkColor = shattered ? 0xffd268 : 0xfff0b3;
    spawnSparkBurst(x, y, z, shattered ? 22 : 10, sparkColor, shattered ? 5.8 : 3.8, shattered ? 1.25 : 0.9);
    const groundY = Math.max(0, y - radius * 0.4);
    spawnDustBurst(x, groundY + 0.03, z, shattered ? 12 : 5, radius);
    if (shattered) {
      spawnGroundRipple(
        x,
        groundY,
        z,
        0xffe4a8,
        radius * 3.1,
        0.42,
        0.85,
        0xffffff,
      );
      spawnGroundDebris(x, groundY, z, 9, 0, 0);
    } else {
      spawnGroundRipple(x, groundY, z, 0xffe4a8, radius * 1.65, 0.28, 0.42);
    }
    pulseLight(x, y + 0.3, z, sparkColor, shattered ? 4.2 : 2.5, shattered ? 0.3 : 0.16);
  };

  const emitEnemyImpact = (
    x: number,
    y: number,
    z: number,
    colorHex: number,
    heavy = false,
  ) => {
    spawnSparkBurst(x, y, z, heavy ? 18 : 10, colorHex, heavy ? 5.0 : 3.5, heavy ? 1.05 : 0.72);
    pulseLight(x, y, z, colorHex, heavy ? 3.4 : 2.1, heavy ? 0.25 : 0.16);
    if (heavy) {
      spawnRing({
        x,
        y,
        z,
        pitch: Math.PI * 0.5,
        colorHex,
        startScale: 0.22,
        endScale: 1.35,
        maxLife: 0.32,
        opacity: 0.68,
        additive: true,
      });
    }
  };

  const updateTrail = (
    active: boolean,
    baseW: THREE.Vector3,
    tipW: THREE.Vector3,
    weaponId: KaelWeaponId,
    activeAnim: KaelAnimId,
  ) => {
    if (!active) {
      trailSampleCount = 0;
      trailMesh.visible = false;
      return;
    }

    // Shift ring history forward
    for (let i = TRAIL_SAMPLES - 1; i > 0; i--) {
      trailRingBase[i].copy(trailRingBase[i - 1]);
      trailRingTip[i].copy(trailRingTip[i - 1]);
    }
    trailRingBase[0].copy(baseW);
    trailRingTip[0].copy(tipW);
    if (trailSampleCount < TRAIL_SAMPLES) trailSampleCount++;

    if (trailSampleCount < 2) {
      trailMesh.visible = false;
      return;
    }

    for (let i = 0; i < TRAIL_SAMPLES; i++) {
      const idx = Math.min(i, trailSampleCount - 1);
      const b = trailRingBase[idx];
      const t = trailRingTip[idx];
      trailPositions[i * 6] = t.x;
      trailPositions[i * 6 + 1] = t.y;
      trailPositions[i * 6 + 2] = t.z;
      trailPositions[i * 6 + 3] = b.x;
      trailPositions[i * 6 + 4] = b.y;
      trailPositions[i * 6 + 5] = b.z;
    }

    const posAttr = trailGeo.attributes.position as THREE.BufferAttribute;
    posAttr.needsUpdate = true;

    let trailHex = getWeaponAccentHex(weaponId);
    if (activeAnim === 'dash') trailHex = 0x4de2ff;
    else if (activeAnim === 'attack') trailHex = 0x38e8d4;
    else if (activeAnim === 'regularCombo') trailHex = 0xffc542;
    else if (activeAnim === 'heavyCombo') trailHex = 0xff4668;
    else if (activeAnim === 'feralSlash') trailHex = 0xc05cff;

    trailMat.color.setHex(trailHex);
    trailMesh.visible = true;
  };

  const update = (dt: number, cameraPos: THREE.Vector3) => {
    const safeDt = Math.min(dt, 0.05);

    if (lightTimer > 0) {
      lightTimer = Math.max(0, lightTimer - safeDt);
      impactLight.intensity = lightPeakIntensity * (lightTimer / Math.max(0.01, lightDuration));
    } else if (impactLight.intensity > 0) {
      impactLight.intensity = 0;
    }

    for (const s of slashPool) {
      if (!s.active) continue;
      s.life += safeDt;
      if (s.life >= s.maxLife) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const t = s.life / s.maxLife;
      const easeOut = 1 - (1 - t) * (1 - t);
      s.mesh.scale.setScalar(THREE.MathUtils.lerp(s.startScale, s.endScale, easeOut));
      if (s.spinSpeed !== 0) {
        s.mesh.rotateY(s.spinSpeed * safeDt);
      }
      s.mat.opacity = s.baseOpacity * (1 - t * t);
    }

    for (const r of ringPool) {
      if (!r.active) continue;
      r.life += safeDt;
      if (r.life >= r.maxLife) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = r.life / r.maxLife;
      const easeOut = 1 - Math.pow(1 - t, 2.2);
      r.mesh.position.x += r.vx * safeDt;
      r.mesh.position.y += r.vy * safeDt;
      r.mesh.position.z += r.vz * safeDt;
      r.mesh.scale.setScalar(THREE.MathUtils.lerp(r.startScale, r.endScale, easeOut));
      r.mat.opacity = r.baseOpacity * (1 - t);
    }

    for (const b of beamPool) {
      if (!b.active) continue;
      b.life += safeDt;
      if (b.life >= b.maxLife) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      const t = b.life / b.maxLife;
      const easeOut = 1 - (1 - t) * (1 - t);
      b.mesh.position.x += b.vx * safeDt;
      b.mesh.position.y += b.vy * safeDt;
      b.mesh.position.z += b.vz * safeDt;
      b.mesh.scale.lerpVectors(b.startScale, b.endScale, easeOut);
      b.mat.opacity = b.baseOpacity * (1 - t);
    }

    for (const crack of groundCrackPool) {
      if (!crack.active) continue;
      crack.life += safeDt;
      if (crack.life >= crack.maxLife) {
        crack.active = false;
        crack.mesh.visible = false;
        continue;
      }
      const t = crack.life / crack.maxLife;
      const easeOut = 1 - Math.pow(1 - t, 2.4);
      const scale = THREE.MathUtils.lerp(crack.startScale, crack.endScale, easeOut);
      crack.mesh.scale.set(scale, scale, 1);
      crack.mat.opacity = crack.baseOpacity * Math.pow(1 - t, 1.25);
    }

    // Billboard sparks toward camera in single InstancedMesh
    let activeSparkCount = 0;
    _dummy.lookAt(cameraPos);
    _quat.copy(_dummy.quaternion);

    for (const sp of sparks) {
      if (!sp.active) continue;
      sp.life += safeDt;
      if (sp.life >= sp.maxLife) {
        sp.active = false;
        continue;
      }
      const t = sp.life / sp.maxLife;
      sp.vy -= 9.5 * safeDt;
      sp.x += sp.vx * safeDt;
      sp.y += sp.vy * safeDt;
      sp.z += sp.vz * safeDt;

      _dummy.position.set(sp.x, sp.y, sp.z);
      _dummy.quaternion.copy(_quat);
      _dummy.scale.setScalar(sp.size * (1 - t * 0.78));
      _dummy.updateMatrix();
      sparkInst.setMatrixAt(activeSparkCount, _dummy.matrix);
      sparkInst.setColorAt(activeSparkCount, sp.color);
      activeSparkCount++;
    }
    sparkInst.count = activeSparkCount;
    if (activeSparkCount > 0) {
      sparkInst.instanceMatrix.needsUpdate = true;
      if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;
    }

    let activeDustCount = 0;
    for (const d of dusts) {
      if (!d.active) continue;
      d.life += safeDt;
      if (d.life >= d.maxLife) {
        d.active = false;
        continue;
      }
      const t = d.life / d.maxLife;
      d.x += d.vx * safeDt;
      d.y += d.vy * safeDt;
      d.z += d.vz * safeDt;
      d.vx *= 0.94;
      d.vz *= 0.94;

      _dummy.position.set(d.x, d.y, d.z);
      _dummy.quaternion.copy(_quat);
      const s = THREE.MathUtils.lerp(d.startScale, d.endScale, t) * (1 - t * 0.35);
      _dummy.scale.setScalar(Math.max(0.05, s));
      _dummy.updateMatrix();
      dustInst.setMatrixAt(activeDustCount, _dummy.matrix);
      dustInst.setColorAt(activeDustCount, d.color);
      activeDustCount++;
    }
    dustInst.count = activeDustCount;
    if (activeDustCount > 0) {
      dustInst.instanceMatrix.needsUpdate = true;
      if (dustInst.instanceColor) dustInst.instanceColor.needsUpdate = true;
    }

    let activeGroundDebrisCount = 0;
    for (const stone of groundDebris) {
      if (!stone.active) continue;
      stone.life += safeDt;
      if (stone.life >= stone.maxLife) {
        stone.active = false;
        continue;
      }
      const t = stone.life / stone.maxLife;
      stone.vy -= 10.5 * safeDt;
      stone.x += stone.vx * safeDt;
      stone.y += stone.vy * safeDt;
      stone.z += stone.vz * safeDt;
      stone.rotationX += stone.spinX * safeDt;
      stone.rotationY += stone.spinY * safeDt;
      stone.rotationZ += stone.spinZ * safeDt;

      const floorY = stone.groundY + stone.scale * 0.3;
      if (stone.y < floorY) {
        stone.y = floorY;
        if (stone.vy < -0.8) {
          stone.vy = -stone.vy * 0.22;
          stone.vx *= 0.72;
          stone.vz *= 0.72;
        } else {
          stone.vy = 0;
          stone.vx *= 0.9;
          stone.vz *= 0.9;
        }
      }

      _dummy.position.set(stone.x, stone.y, stone.z);
      _dummy.rotation.set(stone.rotationX, stone.rotationY, stone.rotationZ);
      const fadeScale = Math.max(0.08, 1 - t * 0.78);
      _dummy.scale.setScalar(stone.scale * fadeScale);
      _dummy.updateMatrix();
      groundDebrisInst.setMatrixAt(activeGroundDebrisCount, _dummy.matrix);
      groundDebrisInst.setColorAt(activeGroundDebrisCount, stone.color);
      activeGroundDebrisCount++;
    }
    groundDebrisInst.count = activeGroundDebrisCount;
    if (activeGroundDebrisCount > 0) {
      groundDebrisInst.instanceMatrix.needsUpdate = true;
      if (groundDebrisInst.instanceColor) groundDebrisInst.instanceColor.needsUpdate = true;
    }
  };

  return {
    triggerSkillVfx,
    emitRockImpact,
    emitEnemyImpact,
    updateTrail,
    update,
    dispose: () => {
      scene.remove(vfxRoot);
      slashTex.dispose();
      glowTex.dispose();
      groundCrackTex.dispose();
      slashGeo.dispose();
      ringGeo.dispose();
      beamGeo.dispose();
      groundCrackGeo.dispose();
      sparkQuadGeo.dispose();
      sparkInstMat.dispose();
      dustQuadGeo.dispose();
      dustInstMat.dispose();
      groundDebrisGeo.dispose();
      groundDebrisMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      for (const s of slashPool) s.mat.dispose();
      for (const r of ringPool) r.mat.dispose();
      for (const b of beamPool) b.mat.dispose();
      for (const crack of groundCrackPool) crack.mat.dispose();
    },
  };
}
