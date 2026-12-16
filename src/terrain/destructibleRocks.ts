import * as THREE from 'three';
import { KaelAnimId } from '../kael/kaelConfig';
import { RockVariantPair } from './animeGeometries';
import { RockClusterPlacement, groundHeightAt } from './heightfield';

export type RockDamageStage = 0 | 1 | 2 | 3;

export interface SkillHitProfile {
  damage: number;
  reach: number;
  /** Minimum cos(angle) from attacker's forward vector (-1 = full 360, 0.2 = wide front arc) */
  arcCos: number;
  /** Normalized clip timestamps [0..1] when strikes land */
  hitTimes: number[];
}

export const SKILL_HIT_PROFILES: Partial<Record<KaelAnimId, SkillHitProfile>> = {
  comboA: { damage: 24, reach: 3.6, arcCos: 0.05, hitTimes: [0.18] },
  comboB: { damage: 26, reach: 3.7, arcCos: 0.05, hitTimes: [0.18] },
  comboC: { damage: 38, reach: 4.1, arcCos: -0.2, hitTimes: [0.2] },
  dash: { damage: 30, reach: 3.9, arcCos: 0.15, hitTimes: [0.16, 0.36] },
  attack: { damage: 34, reach: 4.4, arcCos: 0.25, hitTimes: [0.18] },
  regularCombo: { damage: 26, reach: 4.0, arcCos: -0.05, hitTimes: [0.16, 0.44] },
  heavyCombo: { damage: 38, reach: 4.7, arcCos: -0.35, hitTimes: [0.16, 0.48] },
  feralSlash: { damage: 48, reach: 4.2, arcCos: -0.05, hitTimes: [0.18] },
};

export function computeRockDamageStage(hp: number, maxHp: number): RockDamageStage {
  if (hp <= 0) return 3;
  const ratio = hp / Math.max(1, maxHp);
  if (ratio <= 0.38) return 2;
  if (ratio <= 0.74) return 1;
  return 0;
}

export interface TargetableRock {
  id: number;
  placement: RockClusterPlacement;
  destroyed: boolean;
}

export function findRocksInAttackArc<T extends TargetableRock>(
  attackerX: number,
  attackerZ: number,
  attackerYaw: number,
  rocks: T[],
  reach: number,
  arcCos: number,
): T[] {
  const fwdX = Math.sin(attackerYaw);
  const fwdZ = Math.cos(attackerYaw);
  const hits: Array<{ rock: T; dist: number }> = [];

  for (const rock of rocks) {
    if (rock.destroyed) continue;
    const dx = rock.placement.x - attackerX;
    const dz = rock.placement.z - attackerZ;
    const centerDist = Math.hypot(dx, dz);
    const surfaceDist = Math.max(0, centerDist - rock.placement.radius * 0.92);
    if (surfaceDist > reach) continue;

    if (centerDist > 0.01 && arcCos > -0.99) {
      const dot = (dx * fwdX + dz * fwdZ) / centerDist;
      if (dot < arcCos) continue;
    }
    hits.push({ rock, dist: surfaceDist });
  }

  hits.sort((a, b) => a.dist - b.dist);
  return hits.map((h) => h.rock);
}

export function createRockCrackTexture(stage: 1 | 2): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const drawCrackBranch = (
    sx: number,
    sy: number,
    angle: number,
    steps: number,
    stepLen: number,
    width: number,
    seedOffset: number,
  ) => {
    let x = sx;
    let y = sy;
    let a = angle;

    ctx.beginPath();
    ctx.moveTo(x + 4, y + 4);
    const pts: Array<[number, number]> = [[x, y]];
    for (let i = 0; i < steps; i++) {
      const n = Math.sin((i + 1) * 3.7 + seedOffset) * 0.68;
      a += n;
      x += Math.cos(a) * stepLen;
      y += Math.sin(a) * stepLen;
      pts.push([x, y]);
      ctx.lineTo(x + 4, y + 4);
    }
    // Bright cel chipped rim
    ctx.strokeStyle = stage === 2 ? 'rgba(255, 240, 196, 0.94)' : 'rgba(232, 244, 255, 0.78)';
    ctx.lineWidth = width + 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Deep dark ink fracture core
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.strokeStyle = stage === 2 ? 'rgba(10, 14, 24, 1.0)' : 'rgba(18, 24, 38, 0.96)';
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  };

  const mainClusters =
    stage === 1
      ? [
          [90, 110, 0.4, 9, 28, 11, 1.1],
          [320, 190, 2.3, 9, 28, 10.5, 4.2],
          [210, 380, -1.1, 8, 26, 10, 7.8],
          [420, 95, 2.7, 8, 25, 9.5, 10.5],
          [60, 350, -0.45, 7, 24, 9, 13.1],
        ]
      : [
          [95, 120, 0.35, 11, 30, 18, 1.1],
          [95, 120, 1.65, 9, 28, 14, 2.4],
          [335, 210, 2.35, 11, 30, 18, 4.2],
          [335, 210, -2.5, 9, 26, 14, 5.6],
          [220, 365, -1.1, 10, 29, 17, 7.8],
          [220, 365, 0.55, 9, 26, 13.5, 9.1],
          [45, 315, -0.3, 9, 28, 15, 11.3],
          [415, 85, 2.6, 9, 26, 14, 13.7],
          [255, 70, 1.25, 9, 28, 14.5, 15.9],
          [430, 410, -2.1, 9, 27, 15, 18.2],
        ];

  for (const [sx, sy, a, st, sl, w, so] of mainClusters) {
    drawCrackBranch(sx, sy, a, st, sl, w, so);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

function createRockShardGeometry(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(0.24, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const skew = 0.78 + 0.36 * Math.abs(Math.sin(x * 11 + z * 7));
    pos.setXYZ(i, x * 1.18 * skew, y * 0.78, z * 0.96 * skew);
  }
  geo.computeVertexNormals();
  return geo;
}

interface DestructibleRockInstance extends TargetableRock {
  group: THREE.Group;
  crackOverlays: THREE.Mesh[];
  hp: number;
  maxHp: number;
  stage: RockDamageStage;
  shakeTimer: number;
  flashTimer: number;
  baseX: number;
  baseY: number;
  baseZ: number;
}

interface ActiveShard {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

export interface RockHitEvent {
  x: number;
  y: number;
  z: number;
  shattered: boolean;
  stage: RockDamageStage;
  radius: number;
}

export interface DestructibleRocksManager {
  populate: (
    placements: RockClusterPlacement[],
    rockGeos: RockVariantPair[],
    seed: number,
  ) => void;
  getActivePlacements: () => RockClusterPlacement[];
  applyAttackHit: (
    attackerX: number,
    attackerZ: number,
    attackerYaw: number,
    reach: number,
    arcCos: number,
    damage: number,
  ) => RockHitEvent[];
  update: (dt: number) => void;
  dispose: () => void;
}

export function createDestructibleRocksManager(options: {
  worldGroup: THREE.Group;
  vfxGroup: THREE.Group;
  rockMat: THREE.Material;
  rockOutlineMat: THREE.Material;
  contactDiscGeo: THREE.BufferGeometry;
  contactShadowMat: THREE.Material;
  isSoftwareGl: boolean;
}): DestructibleRocksManager {
  const {
    worldGroup,
    vfxGroup,
    rockMat,
    rockOutlineMat,
    contactDiscGeo,
    contactShadowMat,
    isSoftwareGl,
  } = options;

  const crackTex1 = createRockCrackTexture(1);
  const crackTex2 = createRockCrackTexture(2);
  const crackMat1 = new THREE.MeshBasicMaterial({
    map: crackTex1,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const crackMat2 = new THREE.MeshBasicMaterial({
    map: crackTex2,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xfff3d1,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });

  const shardGeo = createRockShardGeometry();
  const SHARD_POOL_SIZE = 48;
  const shardPool: ActiveShard[] = [];
  for (let i = 0; i < SHARD_POOL_SIZE; i++) {
    const mesh = new THREE.Mesh(shardGeo, rockMat);
    mesh.visible = false;
    mesh.castShadow = false;
    mesh.receiveShadow = !isSoftwareGl;
    vfxGroup.add(mesh);
    shardPool.push({
      mesh,
      active: false,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      life: 0,
      maxLife: 1.4,
      baseScale: 1,
    });
  }

  let currentSeed = 2026;
  let rocks: DestructibleRockInstance[] = [];
  let activePlacementsCache: RockClusterPlacement[] = [];
  let nextShardCursor = 0;

  const spawnShardBurst = (
    cx: number,
    cy: number,
    cz: number,
    count: number,
    speedScale: number,
    sizeScale: number,
  ) => {
    for (let i = 0; i < count; i++) {
      const shard = shardPool[nextShardCursor];
      nextShardCursor = (nextShardCursor + 1) % SHARD_POOL_SIZE;

      const angle = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.6;
      const horiz = (1.6 + Math.random() * 3.8) * speedScale;
      shard.active = true;
      shard.life = 0;
      shard.maxLife = 1.05 + Math.random() * 0.65;
      shard.baseScale = sizeScale * (0.55 + Math.random() * 0.85);

      shard.mesh.position.set(
        cx + Math.cos(angle) * 0.25,
        cy + 0.25 + Math.random() * 0.5,
        cz + Math.sin(angle) * 0.25,
      );
      shard.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      shard.mesh.scale.setScalar(shard.baseScale);
      shard.mesh.visible = true;

      shard.vx = Math.cos(angle) * horiz;
      shard.vy = (3.4 + Math.random() * 4.4) * speedScale;
      shard.vz = Math.sin(angle) * horiz;
      shard.rx = (Math.random() - 0.5) * 14;
      shard.ry = (Math.random() - 0.5) * 14;
      shard.rz = (Math.random() - 0.5) * 14;
    }
  };

  const populate = (
    placements: RockClusterPlacement[],
    rockGeos: RockVariantPair[],
    seed: number,
  ) => {
    currentSeed = seed;
    rocks = [];
    for (const shard of shardPool) {
      shard.active = false;
      shard.mesh.visible = false;
    }

    placements.forEach((cluster, idx) => {
      const group = new THREE.Group();
      const baseY = cluster.y - 0.06;
      group.position.set(cluster.x, baseY, cluster.z);

      const shadowDisc = new THREE.Mesh(contactDiscGeo, contactShadowMat);
      shadowDisc.position.set(0, 0.08, 0);
      shadowDisc.scale.setScalar(cluster.radius * 1.45);
      group.add(shadowDisc);

      const crackOverlays: THREE.Mesh[] = [];

      const pair = rockGeos[cluster.variant % rockGeos.length];
      const mainRock = new THREE.Mesh(pair.meshGeo, rockMat);
      mainRock.scale.set(cluster.radius, cluster.radius * cluster.scaleY, cluster.radius);
      mainRock.rotation.y = cluster.rotationY;
      mainRock.castShadow = !isSoftwareGl;
      mainRock.receiveShadow = !isSoftwareGl;
      group.add(mainRock);

      const mainOutline = new THREE.Mesh(pair.outlineGeo, rockOutlineMat);
      mainOutline.scale.copy(mainRock.scale);
      mainOutline.rotation.y = cluster.rotationY;
      group.add(mainOutline);

      const mainCrack = new THREE.Mesh(pair.meshGeo, crackMat1);
      mainCrack.scale.copy(mainRock.scale).multiplyScalar(1.022);
      mainCrack.rotation.y = cluster.rotationY;
      mainCrack.renderOrder = 2;
      mainCrack.visible = false;
      group.add(mainCrack);
      crackOverlays.push(mainCrack);

      for (const sub of cluster.subRocks) {
        const subPair = rockGeos[(cluster.variant + 1) % rockGeos.length];
        const subMesh = new THREE.Mesh(subPair.meshGeo, rockMat);
        const r = cluster.radius * sub.scale;
        subMesh.position.set(sub.offsetX, -0.03, sub.offsetZ);
        subMesh.scale.set(r, r * 0.85, r);
        subMesh.rotation.set(sub.rotationX, sub.rotationY, 0);
        subMesh.castShadow = !isSoftwareGl;
        subMesh.receiveShadow = !isSoftwareGl;
        group.add(subMesh);

        const subOutline = new THREE.Mesh(subPair.outlineGeo, rockOutlineMat);
        subOutline.position.copy(subMesh.position);
        subOutline.scale.copy(subMesh.scale);
        subOutline.rotation.copy(subMesh.rotation);
        group.add(subOutline);

        const subCrack = new THREE.Mesh(subPair.meshGeo, crackMat1);
        subCrack.position.copy(subMesh.position);
        subCrack.scale.copy(subMesh.scale).multiplyScalar(1.022);
        subCrack.rotation.copy(subMesh.rotation);
        subCrack.renderOrder = 2;
        subCrack.visible = false;
        group.add(subCrack);
        crackOverlays.push(subCrack);
      }

      worldGroup.add(group);
      const maxHp = Math.round(52 + cluster.radius * 24);
      rocks.push({
        id: idx,
        placement: cluster,
        destroyed: false,
        group,
        crackOverlays,
        hp: maxHp,
        maxHp,
        stage: 0,
        shakeTimer: 0,
        flashTimer: 0,
        baseX: cluster.x,
        baseY,
        baseZ: cluster.z,
      });
    });

    activePlacementsCache = rocks.map((r) => r.placement);
  };

  const applyAttackHit = (
    attackerX: number,
    attackerZ: number,
    attackerYaw: number,
    reach: number,
    arcCos: number,
    damage: number,
  ): RockHitEvent[] => {
    const targets = findRocksInAttackArc(
      attackerX,
      attackerZ,
      attackerYaw,
      rocks,
      reach,
      arcCos,
    );
    if (targets.length === 0) return [];

    const events: RockHitEvent[] = [];
    let shatteredAny = false;

    for (const rock of targets) {
      rock.hp = Math.max(0, rock.hp - damage);
      const nextStage = computeRockDamageStage(rock.hp, rock.maxHp);
      rock.stage = nextStage;
      rock.shakeTimer = 0.24;
      rock.flashTimer = 0.095;

      const hitY = rock.placement.y + rock.placement.radius * rock.placement.scaleY * 0.55;

      if (nextStage === 3) {
        rock.destroyed = true;
        rock.group.visible = false;
        shatteredAny = true;
        spawnShardBurst(
          rock.placement.x,
          rock.placement.y + 0.15,
          rock.placement.z,
          14,
          1.18,
          Math.max(0.85, rock.placement.radius * 0.95),
        );
      } else {
        const crackMat = nextStage === 2 ? crackMat2 : crackMat1;
        for (const overlay of rock.crackOverlays) {
          overlay.visible = true;
          overlay.material = crackMat;
        }
        if (nextStage === 2) {
          rock.group.scale.set(1.01, 0.96, 1.01);
        }
        // Impact chips on surface facing Kael
        const dx = attackerX - rock.placement.x;
        const dz = attackerZ - rock.placement.z;
        const d = Math.hypot(dx, dz) || 1;
        const hitX = rock.placement.x + (dx / d) * rock.placement.radius * 0.72;
        const hitZ = rock.placement.z + (dz / d) * rock.placement.radius * 0.72;
        spawnShardBurst(hitX, hitY, hitZ, 4, 0.72, 0.45);
      }

      events.push({
        x: rock.placement.x,
        y: hitY,
        z: rock.placement.z,
        shattered: nextStage === 3,
        stage: nextStage,
        radius: rock.placement.radius,
      });
    }

    if (shatteredAny) {
      activePlacementsCache = rocks.filter((r) => !r.destroyed).map((r) => r.placement);
    }

    return events;
  };

  const update = (dt: number) => {
    const safeDt = Math.min(dt, 0.05);

    for (const rock of rocks) {
      if (rock.destroyed) continue;
      if (rock.shakeTimer > 0) {
        rock.shakeTimer = Math.max(0, rock.shakeTimer - safeDt);
        const amp = (rock.shakeTimer / 0.24) * 0.075;
        const phase = rock.shakeTimer * 78;
        rock.group.position.set(
          rock.baseX + Math.sin(phase) * amp,
          rock.baseY + Math.abs(Math.cos(phase * 0.7)) * amp * 0.35,
          rock.baseZ + Math.cos(phase * 1.1) * amp,
        );
      } else {
        rock.group.position.set(rock.baseX, rock.baseY, rock.baseZ);
      }

      if (rock.flashTimer > 0) {
        rock.flashTimer = Math.max(0, rock.flashTimer - safeDt);
        for (const overlay of rock.crackOverlays) {
          overlay.visible = true;
          overlay.material = flashMat;
        }
      } else if (rock.stage === 1 || rock.stage === 2) {
        const targetMat = rock.stage === 2 ? crackMat2 : crackMat1;
        for (const overlay of rock.crackOverlays) {
          if (overlay.material !== targetMat || !overlay.visible) {
            overlay.visible = true;
            overlay.material = targetMat;
          }
        }
      } else {
        for (const overlay of rock.crackOverlays) {
          if (overlay.visible) overlay.visible = false;
        }
      }
    }

    for (const shard of shardPool) {
      if (!shard.active) continue;
      shard.life += safeDt;
      if (shard.life >= shard.maxLife) {
        shard.active = false;
        shard.mesh.visible = false;
        continue;
      }

      shard.vy -= 16.5 * safeDt;
      shard.mesh.position.x += shard.vx * safeDt;
      shard.mesh.position.y += shard.vy * safeDt;
      shard.mesh.position.z += shard.vz * safeDt;

      const floorY = groundHeightAt(
        shard.mesh.position.x,
        shard.mesh.position.z,
        currentSeed,
      );
      if (shard.mesh.position.y < floorY + 0.06) {
        shard.mesh.position.y = floorY + 0.06;
        if (shard.vy < -1.2) {
          shard.vy = -shard.vy * 0.38;
          shard.vx *= 0.65;
          shard.vz *= 0.65;
        } else {
          shard.vy = 0;
          shard.vx *= 0.85;
          shard.vz *= 0.85;
        }
      }

      shard.mesh.rotation.x += shard.rx * safeDt;
      shard.mesh.rotation.y += shard.ry * safeDt;
      shard.mesh.rotation.z += shard.rz * safeDt;

      const fadeStart = shard.maxLife * 0.65;
      if (shard.life > fadeStart) {
        const t = 1 - (shard.life - fadeStart) / (shard.maxLife - fadeStart);
        shard.mesh.scale.setScalar(Math.max(0.01, shard.baseScale * t));
      }
    }
  };

  return {
    populate,
    getActivePlacements: () => activePlacementsCache,
    applyAttackHit,
    update,
    dispose: () => {
      crackTex1.dispose();
      crackTex2.dispose();
      crackMat1.dispose();
      crackMat2.dispose();
      flashMat.dispose();
      shardGeo.dispose();
    },
  };
}
