import * as THREE from 'three';
import { createToonGradientMap } from './animeMaterials';
import {
  PLAYABLE_RADIUS,
  RockClusterPlacement,
  createSeededRng,
  groundHeightAt,
  isWaterFootprint,
  waterSurfaceAt,
} from './heightfield';
import { isSceneryClearedByLandmarks } from './sceneryLayout';

export interface EnemyPlayerState {
  x: number;
  y: number;
  z: number;
  sprinting: boolean;
}

export interface EnemyHitEvent {
  x: number;
  y: number;
  z: number;
  color: number;
  defeated: boolean;
}

export interface AnimeEnemySystem {
  getCount: () => number;
  getCollisionPlacements: () => RockClusterPlacement[];
  applyAttackHit: (
    attackerX: number,
    attackerZ: number,
    attackerYaw: number,
    reach: number,
    arcCos: number,
    damage: number,
  ) => EnemyHitEvent[];
  update: (dt: number, player: EnemyPlayerState) => number;
  resetAggro: () => void;
  dispose: () => void;
}

type EnemyKind = 'slime' | 'wolf';
type EnemyMode = 'roam' | 'chase' | 'attack' | 'return';

interface EnemyAgent {
  kind: EnemyKind;
  group: THREE.Group;
  body: THREE.Mesh;
  head: THREE.Mesh | null;
  jaw: THREE.Mesh | null;
  legs: THREE.Group[];
  tail: THREE.Group | null;
  alert: THREE.Mesh;
  bodyMaterial: THREE.MeshToonMaterial;
  healthBar: THREE.Group;
  healthFill: THREE.Sprite;
  placement: RockClusterPlacement;
  homeX: number;
  homeZ: number;
  roamX: number;
  roamZ: number;
  roamTimer: number;
  mode: EnemyMode;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  yaw: number;
  attackTimer: number;
  attackCooldown: number;
  didAttackHit: boolean;
  hitFlash: number;
  barTimer: number;
  alive: boolean;
  phase: number;
}

const BODY_GEO = new THREE.SphereGeometry(1, 20, 14);
const SMALL_GEO = new THREE.SphereGeometry(1, 12, 9);
const LEG_GEO = new THREE.CylinderGeometry(0.085, 0.12, 0.38, 8, 1, false);
const EAR_GEO = new THREE.ConeGeometry(0.15, 0.42, 5, 1);
const COLLAR_GEO = new THREE.TorusGeometry(0.245, 0.055, 6, 16);
const ALERT_GEO = new THREE.OctahedronGeometry(0.14, 0);

function toon(color: number | string, gradient: THREE.DataTexture, emissive?: number): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: gradient,
    emissive: emissive ?? 0x000000,
  });
}

function makeHealthBar(y: number): { group: THREE.Group; fill: THREE.Sprite } {
  const group = new THREE.Group();
  group.position.y = y;
  group.visible = false;
  const background = new THREE.Sprite(
    new THREE.SpriteMaterial({
      color: '#321b2d',
      depthTest: false,
      transparent: true,
      opacity: 0.9,
    }),
  );
  background.scale.set(0.86, 0.105, 1);
  group.add(background);

  const fill = new THREE.Sprite(
    new THREE.SpriteMaterial({
      color: '#ff5269',
      depthTest: false,
      transparent: true,
      opacity: 1,
    }),
  );
  fill.scale.set(0.78, 0.055, 1);
  fill.position.z = 0.01;
  group.add(fill);
  return { group, fill };
}

function addSphere(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: [number, number, number],
  scale: [number, number, number],
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createSlimeModel(
  group: THREE.Group,
  bodyMaterial: THREE.MeshToonMaterial,
  materials: THREE.MeshToonMaterial[],
  ownedGeometries: THREE.BufferGeometry[],
): THREE.Mesh {
  const eyeWhite = toon('#fff4de', bodyMaterial.gradientMap as THREE.DataTexture);
  const pupil = toon('#351c2b', bodyMaterial.gradientMap as THREE.DataTexture);
  const shine = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: bodyMaterial.gradientMap });
  const spot = toon('#ff8b96', bodyMaterial.gradientMap as THREE.DataTexture, 0x50101b);
  materials.push(eyeWhite, pupil, shine, spot);

  const body = addSphere(group, BODY_GEO, bodyMaterial, [0, 0.58, 0], [0.76, 0.61, 0.73]);
  for (const side of [-1, 1]) {
    addSphere(group, SMALL_GEO, eyeWhite, [side * 0.225, 0.82, -0.48], [0.105, 0.13, 0.065]);
    addSphere(group, SMALL_GEO, pupil, [side * 0.22, 0.81, -0.535], [0.047, 0.071, 0.03]);
    addSphere(group, SMALL_GEO, shine, [side * 0.235 - 0.016, 0.842, -0.558], [0.018, 0.024, 0.012]);
    addSphere(group, SMALL_GEO, spot, [side * 0.37, 0.59, -0.39], [0.105, 0.055, 0.03]);
  }

  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.12, 0.59, -0.526),
    new THREE.Vector3(-0.055, 0.555, -0.558),
    new THREE.Vector3(0.025, 0.55, -0.562),
    new THREE.Vector3(0.12, 0.59, -0.526),
  ]);
  const smileGeo = new THREE.TubeGeometry(smileCurve, 12, 0.018, 5, false);
  ownedGeometries.push(smileGeo);
  const smile = new THREE.Mesh(smileGeo, pupil);
  group.add(smile);

  const glintCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.97, -0.37),
    new THREE.Vector3(-0.22, 1.06, -0.39),
    new THREE.Vector3(-0.08, 1.08, -0.39),
  ]);
  const glintGeo = new THREE.TubeGeometry(glintCurve, 10, 0.026, 5, false);
  ownedGeometries.push(glintGeo);
  group.add(new THREE.Mesh(glintGeo, shine));
  addSphere(group, SMALL_GEO, spot, [0.03, 0.88, -0.15], [0.11, 0.075, 0.08]);
  addSphere(group, SMALL_GEO, spot, [-0.25, 0.56, 0.16], [0.08, 0.055, 0.08]);
  return body;
}

function createWolfModel(
  group: THREE.Group,
  bodyMaterial: THREE.MeshToonMaterial,
  materials: THREE.MeshToonMaterial[],
): { body: THREE.Mesh; head: THREE.Mesh; jaw: THREE.Mesh; legs: THREE.Group[]; tail: THREE.Group } {
  const gradient = bodyMaterial.gradientMap as THREE.DataTexture;
  const furLight = toon('#c3c7c9', gradient);
  const furDark = toon('#656d75', gradient);
  const muzzleMat = toon('#9da5aa', gradient);
  const earInside = toon('#b46f73', gradient);
  const eyeMat = toon('#d9aa55', gradient, 0x4a2c08);
  const pupil = toon('#191c22', gradient);
  const nose = toon('#25272c', gradient);
  const collarMat = toon('#4c8793', gradient);
  const medalMat = toon('#f0c56c', gradient, 0x49300b);
  materials.push(furLight, furDark, muzzleMat, earInside, eyeMat, pupil, nose, collarMat, medalMat);

  const body = addSphere(group, BODY_GEO, bodyMaterial, [0, 0.79, 0.04], [0.75, 0.39, 0.4]);
  addSphere(group, BODY_GEO, furLight, [0, 0.78, -0.25], [0.42, 0.46, 0.37]);
  addSphere(group, BODY_GEO, furDark, [0, 0.99, 0.22], [0.65, 0.23, 0.24]);

  for (let i = 0; i < 5; i++) {
    const tuft = new THREE.Mesh(EAR_GEO, i % 2 ? furLight : furDark);
    tuft.position.set((i - 2) * 0.19, 1.12 + Math.sin(i * 1.4) * 0.07, -0.22 + Math.abs(i - 2) * 0.05);
    tuft.scale.set(0.78, 0.7, 0.74);
    tuft.rotation.z = (i - 2) * -0.22;
    group.add(tuft);
  }

  const head = addSphere(group, BODY_GEO, furLight, [0, 1.08, -0.58], [0.34, 0.31, 0.35]);
  addSphere(group, BODY_GEO, muzzleMat, [0, 0.95, -0.83], [0.235, 0.16, 0.31]);
  const jaw = addSphere(group, BODY_GEO, furDark, [0, 0.84, -0.82], [0.19, 0.085, 0.23]);
  addSphere(group, SMALL_GEO, nose, [0, 1.01, -1.1], [0.085, 0.065, 0.075]);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(EAR_GEO, furDark);
    ear.position.set(side * 0.235, 1.36, -0.58);
    ear.rotation.z = side * -0.23;
    group.add(ear);
    addSphere(group, SMALL_GEO, earInside, [side * 0.237, 1.385, -0.655], [0.072, 0.13, 0.045]);
    addSphere(group, SMALL_GEO, eyeMat, [side * 0.225, 1.13, -0.865], [0.073, 0.061, 0.035]);
    addSphere(group, SMALL_GEO, pupil, [side * 0.226, 1.13, -0.895], [0.026, 0.046, 0.018]);
  }

  const collar = new THREE.Mesh(COLLAR_GEO, collarMat);
  collar.position.set(0, 0.97, -0.38);
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1.18, 1.12, 0.82);
  group.add(collar);
  addSphere(group, SMALL_GEO, medalMat, [0, 0.81, -0.58], [0.105, 0.11, 0.045]);

  const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    for (const front of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * 0.28, 0.52, front < 0 ? -0.25 : 0.27);
      const shin = new THREE.Mesh(LEG_GEO, front < 0 ? furLight : furDark);
      shin.position.y = -0.19;
      shin.castShadow = true;
      leg.add(shin);
      addSphere(leg, SMALL_GEO, furDark, [0, -0.39, -0.055], [0.135, 0.095, 0.16]);
      group.add(leg);
      legs.push(leg);
    }
  }

  const tail = new THREE.Group();
  tail.position.set(0, 0.9, 0.35);
  const tailBase = addSphere(tail, BODY_GEO, furDark, [0, 0.08, 0.18], [0.16, 0.17, 0.32]);
  tailBase.rotation.x = -0.48;
  addSphere(tail, BODY_GEO, furLight, [0, 0.2, 0.34], [0.13, 0.14, 0.23]);
  group.add(tail);
  return { body, head, jaw, legs, tail };
}

function createAgent(
  kind: EnemyKind,
  x: number,
  z: number,
  phase: number,
  gradient: THREE.DataTexture,
  ownedGeometries: THREE.BufferGeometry[],
): EnemyAgent {
  const group = new THREE.Group();
  group.name = kind === 'slime' ? 'Red patrol slime' : 'Silver-gray patrol wolf';
  group.position.set(x, groundHeightAt(x, z, 0), z);

  const bodyMaterial = kind === 'slime'
    ? toon(phase % 2 < 1 ? '#d6334f' : '#e54b58', gradient, 0x330811)
    : toon('#879199', gradient, 0x10151a);
  bodyMaterial.emissiveIntensity = 0.03;
  const materials: THREE.MeshToonMaterial[] = [bodyMaterial];
  const model = kind === 'slime'
    ? { body: createSlimeModel(group, bodyMaterial, materials, ownedGeometries), head: null, jaw: null, legs: [], tail: null }
    : createWolfModel(group, bodyMaterial, materials);

  const alert = new THREE.Mesh(
    ALERT_GEO,
    new THREE.MeshBasicMaterial({ color: kind === 'wolf' ? '#ffd080' : '#ff8292' }),
  );
  alert.position.set(0, kind === 'wolf' ? 1.94 : 1.38, 0);
  alert.visible = false;
  group.add(alert);

  const bar = makeHealthBar(kind === 'wolf' ? 2.2 : 1.52);
  group.add(bar.group);

  const maxHp = kind === 'wolf' ? 152 : 112;
  const radius = kind === 'wolf' ? 0.66 : 0.57;
  const placement: RockClusterPlacement = {
    x,
    y: 0,
    z,
    radius,
    scaleY: 1,
    rotationY: 0,
    variant: 0,
    subRocks: [],
  };
  const agent: EnemyAgent = {
    kind,
    group,
    body: model.body,
    head: model.head,
    jaw: model.jaw,
    legs: model.legs,
    tail: model.tail,
    alert,
    bodyMaterial,
    healthBar: bar.group,
    healthFill: bar.fill,
    placement,
    homeX: x,
    homeZ: z,
    roamX: x,
    roamZ: z,
    roamTimer: 0.8 + (phase % 4) * 0.37,
    mode: 'roam',
    hp: maxHp,
    maxHp,
    radius,
    speed: 0,
    yaw: phase * 1.7,
    attackTimer: 0,
    attackCooldown: 1.0 + (phase % 3) * 0.45,
    didAttackHit: false,
    hitFlash: 0,
    barTimer: 0,
    alive: true,
    phase,
  };
  group.rotation.y = agent.yaw;
  return agent;
}

export function createAnimeEnemySystem(
  worldGroup: THREE.Group,
  seed: number,
  rocks: RockClusterPlacement[],
  getCurrentObstacles: () => RockClusterPlacement[] = () => rocks,
): AnimeEnemySystem {
  const rng = createSeededRng(seed ^ 0x4b415a45);
  const gradient = createToonGradientMap();
  const agents: EnemyAgent[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];
  let elapsed = 0;
  const totalEnemies = 7;

  for (let i = 0; i < totalEnemies; i++) {
    const kind: EnemyKind = i < 4 ? 'slime' : 'wolf';
    let x = 0;
    let z = 0;
    let placed = false;
    for (let attempt = 0; attempt < 360 && !placed; attempt++) {
      const angle = rng() * Math.PI * 2;
      const distance = 17 + rng() * (PLAYABLE_RADIUS - 21);
      const candidateX = Math.cos(angle) * distance;
      const candidateZ = Math.sin(angle) * distance;
      if (isWaterFootprint(candidateX, candidateZ, 3.2)) continue;
      if (isSceneryClearedByLandmarks(candidateX, candidateZ, 1.5)) continue;
      if (rocks.some((rock) => Math.hypot(candidateX - rock.x, candidateZ - rock.z) < rock.radius + 2.0)) continue;
      if (agents.some((agent) => Math.hypot(candidateX - agent.homeX, candidateZ - agent.homeZ) < 8.0)) continue;
      x = candidateX;
      z = candidateZ;
      placed = true;
    }
    if (!placed) continue;

    const agent = createAgent(kind, x, z, i + rng(), gradient, ownedGeometries);
    agent.placement.y = groundHeightAt(x, z, seed);
    agent.group.position.y = agent.placement.y;
    agents.push(agent);
    worldGroup.add(agent.group);
  }

  const getCollisionPlacements = () =>
    agents.filter((agent) => agent.alive).map((agent) => agent.placement);

  const applyAttackHit = (
    attackerX: number,
    attackerZ: number,
    attackerYaw: number,
    reach: number,
    arcCos: number,
    damage: number,
  ): EnemyHitEvent[] => {
    const fwdX = Math.sin(attackerYaw);
    const fwdZ = Math.cos(attackerYaw);
    const hits: Array<{ agent: EnemyAgent; distance: number }> = [];
    for (const agent of agents) {
      if (!agent.alive) continue;
      const dx = agent.placement.x - attackerX;
      const dz = agent.placement.z - attackerZ;
      const distance = Math.hypot(dx, dz);
      if (Math.max(0, distance - agent.radius) > reach) continue;
      if (distance > 0.01 && (dx * fwdX + dz * fwdZ) / distance < arcCos) continue;
      hits.push({ agent, distance });
    }
    hits.sort((a, b) => a.distance - b.distance);

    return hits.map(({ agent }) => {
      agent.hp = Math.max(0, agent.hp - damage);
      agent.hitFlash = 0.16;
      agent.barTimer = 3.4;
      agent.healthBar.visible = true;
      const ratio = agent.hp / agent.maxHp;
      agent.healthFill.scale.x = Math.max(0.001, 0.78 * ratio);
      agent.healthFill.position.x = -0.39 * (1 - ratio);
      agent.healthFill.material.color.set(ratio < 0.33 ? '#ff364d' : '#ff7280');
      const defeated = agent.hp <= 0;
      if (defeated) {
        agent.alive = false;
        agent.group.visible = false;
      } else if (agent.mode === 'roam' || agent.mode === 'return') {
        agent.mode = 'chase';
      }
      return {
        x: agent.placement.x,
        y: agent.placement.y + (agent.kind === 'wolf' ? 0.95 : 0.58),
        z: agent.placement.z,
        color: agent.kind === 'wolf' ? 0xd4e0e8 : 0xff536d,
        defeated,
      };
    });
  };

  const update = (dt: number, player: EnemyPlayerState): number => {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    elapsed += safeDt;
    const obstacles = getCurrentObstacles();
    let playerHits = 0;
    for (const agent of agents) {
      if (!agent.alive) continue;
      const toPlayerX = player.x - agent.group.position.x;
      const toPlayerZ = player.z - agent.group.position.z;
      const playerDistance = Math.hypot(toPlayerX, toPlayerZ);
      const homeDistance = Math.hypot(agent.group.position.x - agent.homeX, agent.group.position.z - agent.homeZ);
      agent.attackCooldown = Math.max(0, agent.attackCooldown - safeDt);
      agent.barTimer = Math.max(0, agent.barTimer - safeDt);
      agent.healthBar.visible = agent.barTimer > 0 || agent.mode === 'attack';

      if (agent.mode === 'roam' && playerDistance < 10.5) agent.mode = 'chase';
      if ((agent.mode === 'chase' || agent.mode === 'attack') && playerDistance > 18) {
        agent.mode = 'return';
        agent.attackTimer = 0;
      }
      if (agent.mode === 'return' && playerDistance < 10.5) agent.mode = 'chase';

      if (agent.mode === 'roam') {
        agent.roamTimer -= safeDt;
        const targetDistance = Math.hypot(agent.roamX - agent.group.position.x, agent.roamZ - agent.group.position.z);
        if (agent.roamTimer <= 0 || targetDistance < 0.55) {
          const angle = rng() * Math.PI * 2;
          const radius = 1.5 + rng() * 4.4;
          agent.roamX = agent.homeX + Math.cos(angle) * radius;
          agent.roamZ = agent.homeZ + Math.sin(angle) * radius;
          if (isWaterFootprint(agent.roamX, agent.roamZ, 1.1)) {
            agent.roamX = agent.homeX;
            agent.roamZ = agent.homeZ;
          }
          agent.roamTimer = 2.3 + rng() * 3.8;
        }
      }

      if (agent.mode === 'chase' && playerDistance <= (agent.kind === 'wolf' ? 2.0 : 1.8) && agent.attackCooldown <= 0) {
        agent.mode = 'attack';
        agent.attackTimer = 0;
        agent.didAttackHit = false;
      }

      let targetX = agent.roamX;
      let targetZ = agent.roamZ;
      let targetSpeed = agent.kind === 'wolf' ? 1.12 : 0.72;
      let stopDistance = 0.42;
      if (agent.mode === 'chase') {
        targetX = player.x;
        targetZ = player.z;
        targetSpeed = agent.kind === 'wolf'
          ? (player.sprinting ? 5.65 : 3.7)
          : (player.sprinting ? 4.45 : 3.0);
        stopDistance = agent.kind === 'wolf' ? 1.75 : 1.58;
      } else if (agent.mode === 'return') {
        targetX = agent.homeX;
        targetZ = agent.homeZ;
        targetSpeed = agent.kind === 'wolf' ? 2.7 : 2.05;
        stopDistance = 0.52;
        if (homeDistance < 0.7) {
          agent.mode = 'roam';
          agent.roamX = agent.homeX;
          agent.roamZ = agent.homeZ;
          agent.roamTimer = 1.6;
        }
      } else if (agent.mode === 'attack') {
        agent.attackTimer += safeDt;
        targetX = player.x;
        targetZ = player.z;
        targetSpeed = agent.attackTimer < 0.24 ? (agent.kind === 'wolf' ? 2.4 : 1.5) : 0;
        stopDistance = 0.55;
        if (!agent.didAttackHit && agent.attackTimer >= 0.28 && agent.attackTimer <= 0.46 && playerDistance <= 2.55) {
          playerHits++;
          agent.didAttackHit = true;
        }
        if (agent.attackTimer > 0.68) {
          agent.mode = 'chase';
          agent.attackCooldown = agent.kind === 'wolf' ? 1.52 : 1.86;
        }
      }

      const dx = targetX - agent.group.position.x;
      const dz = targetZ - agent.group.position.z;
      const distance = Math.hypot(dx, dz);
      const shouldMove = distance > stopDistance && agent.mode !== 'attack';
      const moveAlpha = 1 - Math.exp(-(agent.kind === 'wolf' ? 5.8 : 4.4) * safeDt);
      const desiredSpeed = shouldMove ? targetSpeed : 0;
      agent.speed = THREE.MathUtils.lerp(agent.speed, desiredSpeed, moveAlpha);
      if (distance > 0.001 && (shouldMove || agent.mode === 'chase' || agent.mode === 'attack')) {
        const targetYaw = Math.atan2(-dx, -dz);
        let angleDelta = ((targetYaw - agent.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        agent.yaw += angleDelta * (1 - Math.exp(-8 * safeDt));
      }

      const tryMove = (moveX: number, moveZ: number): boolean => {
        const nextX = agent.group.position.x + moveX;
        const nextZ = agent.group.position.z + moveZ;
        if (Math.hypot(nextX, nextZ) > PLAYABLE_RADIUS - 1.2) return false;
        if (Math.hypot(nextX - player.x, nextZ - player.z) < agent.radius + 0.42) return false;
        if (obstacles.some((rock) => Math.hypot(nextX - rock.x, nextZ - rock.z) < agent.radius + rock.radius * 0.92)) {
          return false;
        }
        if (agents.some((other) =>
          other !== agent &&
          other.alive &&
          Math.hypot(nextX - other.group.position.x, nextZ - other.group.position.z) < agent.radius + other.radius,
        )) {
          return false;
        }
        agent.group.position.x = nextX;
        agent.group.position.z = nextZ;
        return true;
      };

      if (agent.speed > 0.015 && shouldMove) {
        const step = agent.speed * safeDt;
        const dirX = dx / (distance || 1);
        const dirZ = dz / (distance || 1);
        if (!tryMove(dirX * step, dirZ * step)) {
          const sideX = -dirZ;
          const sideZ = dirX;
          const canLeft = tryMove((dirX * 0.35 + sideX * 0.94) * step, (dirZ * 0.35 + sideZ * 0.94) * step);
          if (!canLeft) {
            tryMove((dirX * 0.35 - sideX * 0.94) * step, (dirZ * 0.35 - sideZ * 0.94) * step);
          }
        }
      } else if (agent.mode === 'attack' && agent.attackTimer < 0.24 && playerDistance > 0.7) {
        const step = targetSpeed * safeDt;
        tryMove((toPlayerX / (playerDistance || 1)) * step, (toPlayerZ / (playerDistance || 1)) * step);
      }

      const x = agent.group.position.x;
      const z = agent.group.position.z;
      const waterY = waterSurfaceAt(x, z);
      const floorY = waterY ?? groundHeightAt(x, z, seed);
      const locomotion = agent.kind === 'slime'
        ? Math.min(1, agent.speed / 2.8)
        : Math.min(1, agent.speed / 4.3);
      const phase = agent.phase + elapsed * (1.4 + locomotion * 4.0);
      const stride = Math.sin(phase * 6.0);
      const attackProgress = agent.mode === 'attack' ? agent.attackTimer : 0;
      const attackLunge = agent.mode === 'attack'
        ? Math.sin(Math.min(1, attackProgress / 0.24) * Math.PI) * 0.2
        : 0;
      const idleBreath = Math.sin(phase * 2.1) * 0.025;
      const hop = agent.mode === 'roam'
        ? Math.max(0, Math.sin(phase * 1.7)) * (agent.kind === 'slime' ? 0.08 : 0.015)
        : locomotion * Math.max(0, stride) * (agent.kind === 'wolf' ? 0.1 : 0.11);
      agent.group.position.y = floorY + hop + idleBreath + attackLunge;
      agent.group.rotation.y = agent.yaw;
      agent.bodyMaterial.emissiveIntensity = agent.hitFlash > 0 ? 0.72 : 0.03;
      agent.hitFlash = Math.max(0, agent.hitFlash - safeDt);
      agent.placement.x = x;
      agent.placement.y = floorY;
      agent.placement.z = z;

      if (agent.kind === 'slime') {
        const squash = agent.mode === 'attack' && attackProgress < 0.24 ? 0.78 : 1;
        const pulse = 1 + idleBreath * 0.5 + locomotion * 0.06 * Math.sin(phase * 6);
        agent.body.scale.set(0.76 * pulse, 0.61 * (1 / squash) * pulse, 0.73 * pulse);
        agent.body.position.y = 0.58 + hop * 0.2;
      } else {
        agent.body.scale.set(0.75, 0.39 + idleBreath, 0.4);
        if (agent.head) agent.head.rotation.x = agent.mode === 'attack' ? -0.17 : Math.sin(phase * 1.4) * 0.025;
        if (agent.jaw) agent.jaw.rotation.x = agent.mode === 'attack' && attackProgress < 0.4 ? -0.23 : 0;
        agent.legs.forEach((leg, index) => {
          const legPhase = phase * 6 + (index === 0 || index === 3 ? 0 : Math.PI);
          leg.rotation.x = locomotion > 0.03 ? Math.sin(legPhase) * 0.46 * locomotion : Math.sin(phase * 1.5 + index) * 0.018;
        });
        if (agent.tail) {
          agent.tail.rotation.y = Math.sin(phase * 2.2) * 0.3;
          agent.tail.rotation.x = Math.sin(phase * 1.7) * 0.17;
        }
      }

      agent.alert.visible = agent.mode === 'chase' || agent.mode === 'attack';
      agent.alert.position.y = (agent.kind === 'wolf' ? 1.94 : 1.38) + Math.sin(phase * 3) * 0.035;
    }
    return playerHits;
  };

  const resetAggro = () => {
    for (const agent of agents) {
      if (!agent.alive) continue;
      agent.mode = 'return';
      agent.attackTimer = 0;
      agent.attackCooldown = 1.2;
    }
  };

  const dispose = () => {
    for (const agent of agents) {
      agent.group.removeFromParent();
      agent.group.traverse((object) => {
        const renderable = object as THREE.Mesh | THREE.Sprite;
        if (!(renderable as THREE.Mesh).isMesh && !(renderable as THREE.Sprite).isSprite) return;
        const material = renderable.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else if (material) material.dispose();
      });
    }
    ownedGeometries.forEach((geometry) => geometry.dispose());
    gradient.dispose();
  };

  return {
    getCount: () => agents.length,
    getCollisionPlacements,
    applyAttackHit,
    update,
    resetAggro,
    dispose,
  };
}
