import { PLAYABLE_RADIUS, RockClusterPlacement } from '../terrain/heightfield';
import { KaelWeaponId } from './weaponCatalog';

export type KaelAnimId =
  | 'idle'
  | 'idleUnarmed'
  | 'walkArmed'
  | 'runArmed'
  | 'jumpArmed'
  | 'walkUnarmed'
  | 'runUnarmed'
  | 'jumpUnarmed'
  | 'sheath'
  | 'draw'
  | 'dash'
  | 'comboA'
  | 'comboB'
  | 'comboC'
  | 'attack'
  | 'regularCombo'
  | 'heavyCombo'
  | 'feralSlash';

export type KaelSkillSlotId =
  | 'basicCombo'
  | 'dash'
  | 'attack'
  | 'regularCombo'
  | 'heavyCombo'
  | 'feralSlash';

export type KaelWeaponState = 'drawn' | 'sheathing' | 'sheathed' | 'drawing';

export interface KaelAnimSpec {
  id: KaelAnimId;
  /** Embedded clip name in Novo KAEL.glb, or external Remix URL */
  clipName?: string;
  externalUrl?: string;
  label: string;
  loop: boolean;
  timeScale: number;
  durationHint: number;
  /** Whether animation belongs to Novo KAEL's native IK skeleton or external Remix clips */
  usesIkHand: boolean;
  /** Optional armed sword-carry posture tweak applied on top of Remix locomotion */
  armedCarryPose?: 'walk' | 'run' | 'jump';
  /** Relax right hand fingers & arm (for unarmed/sheathed animations) */
  unarmedRightHand?: boolean;
  /** Relax right arm down from sword_idle_fit for unarmed idle */
  relaxRightArmToIdle?: boolean;
  /** Physical forward distance covered during the active lunge window (meters, scaled) */
  forwardDistance: number;
  /** Normalized clip window [start, end] during which forward lunge impulse applies */
  lungeWindow: [number, number];
  /** Upward pitch baked into neck_01 & Head tracks (rad, negative tilts face up) */
  headPitch: { neck: number; head: number };
}

export interface KaelSkillSpec {
  id: KaelSkillSlotId;
  label: string;
  shortDesc: string;
  keybind: string;
  cooldownSec: number;
  animId: KaelAnimId;
  accent: 'emerald' | 'sky' | 'amber' | 'rose' | 'violet' | 'teal';
}

export const KAEL_MODEL_URL = '/kael/Novo%20KAEL.glb';
export const KAEL_WALK_URL = '/kael/Walk_Walk_Remix.glb';
export const KAEL_RUN_URL = '/kael/Run_Anime_Run_Anime_Remix.glb';
export const KAEL_JUMP_URL = '/kael/Jump_2_Jump_2_Remix.glb';
export const KAEL_SHEATH_URL = '/kael/Sheath%20Sword%201.fbx';

export const KAEL_WALK_SPEED = 2.35;
export const KAEL_RUN_SPEED = 5.15;

export const KAEL_SHEATHE_DURATION = 1.1;
export const KAEL_DRAW_DURATION = 0.87;

export const KAEL_ANIMATIONS: KaelAnimSpec[] = [
  {
    id: 'idle',
    clipName: 'sword_idle_fit',
    label: 'Guarda',
    loop: true,
    timeScale: 1.0,
    durationHint: 1.667,
    usesIkHand: true,
    forwardDistance: 0,
    lungeWindow: [0, 0],
    headPitch: { neck: -0.11, head: -0.2 },
  },
  {
    id: 'idleUnarmed',
    clipName: 'sword_idle_fit',
    label: 'Livre',
    loop: true,
    timeScale: 1.0,
    durationHint: 1.667,
    usesIkHand: false,
    unarmedRightHand: true,
    relaxRightArmToIdle: true,
    forwardDistance: 0,
    lungeWindow: [0, 0],
    headPitch: { neck: -0.11, head: -0.2 },
  },
  {
    id: 'walkArmed',
    externalUrl: KAEL_WALK_URL,
    label: 'Andando',
    loop: true,
    timeScale: 1.08,
    durationHint: 1.625,
    usesIkHand: false,
    armedCarryPose: 'walk',
    forwardDistance: 0,
    lungeWindow: [0, 0],
    headPitch: { neck: -0.05, head: -0.08 },
  },
  {
    id: 'runArmed',
    externalUrl: KAEL_RUN_URL,
    label: 'Correndo',
    loop: true,
    timeScale: 1.12,
    durationHint: 0.708,
    usesIkHand: false,
    armedCarryPose: 'run',
    forwardDistance: 0,
    lungeWindow: [0, 0],
    headPitch: { neck: -0.07, head: -0.12 },
  },
  {
    id: 'jumpArmed',
    externalUrl: KAEL_JUMP_URL,
    label: 'Pulando',
    loop: false,
    timeScale: 1.35,
    durationHint: 1.667,
    usesIkHand: false,
    armedCarryPose: 'jump',
    forwardDistance: 0,
    lungeWindow: [0, 0],
    headPitch: { neck: -0.04, head: -0.06 },
  },
  {
    id: 'walkUnarmed',
    externalUrl: KAEL_WALK_URL,
    label: 'Andando (Livre)',
    loop: true,
    timeScale: 1.08,
    durationHint: 1.625,
    usesIkHand: false,
    unarmedRightHand: true,
    forwardDistance: 0,
    lungeWindow: [0, 0],
    headPitch: { neck: -0.05, head: -0.08 },
  },
  {
    id: 'runUnarmed',
    externalUrl: KAEL_RUN_URL,
    label: 'Correndo (Livre)',
    loop: true,
    timeScale: 1.12,
    durationHint: 0.708,
    usesIkHand: false,
    unarmedRightHand: true,
    forwardDistance: 0,
    lungeWindow: [0, 0],
    headPitch: { neck: -0.07, head: -0.12 },
  },
  {
    id: 'jumpUnarmed',
    externalUrl: KAEL_JUMP_URL,
    label: 'Pulando (Livre)',
    loop: false,
    timeScale: 1.35,
    durationHint: 1.667,
    usesIkHand: false,
    unarmedRightHand: true,
    forwardDistance: 0,
    lungeWindow: [0, 0],
    headPitch: { neck: -0.04, head: -0.06 },
  },
  {
    id: 'sheath',
    externalUrl: KAEL_SHEATH_URL,
    label: 'Guardando',
    loop: false,
    timeScale: 1.15,
    durationHint: 1.1,
    usesIkHand: false,
    forwardDistance: 0,
    lungeWindow: [0, 0],
    headPitch: { neck: -0.08, head: -0.14 },
  },
  {
    id: 'draw',
    externalUrl: KAEL_SHEATH_URL,
    label: 'Sacando',
    loop: false,
    timeScale: -1.45,
    durationHint: 0.87,
    usesIkHand: false,
    forwardDistance: 0,
    lungeWindow: [0, 0],
    headPitch: { neck: -0.08, head: -0.14 },
  },
  {
    id: 'dash',
    clipName: 'sword_dash_fit',
    label: 'Dash Cortante',
    loop: false,
    timeScale: 1.1,
    durationHint: 1.567,
    usesIkHand: true,
    forwardDistance: 2.5,
    lungeWindow: [0.02, 0.42],
    headPitch: { neck: -0.06, head: -0.1 },
  },
  {
    id: 'comboA',
    clipName: 'sword_regular_a_fit',
    label: 'Corte I',
    loop: false,
    timeScale: 1.15,
    durationHint: 0.433,
    usesIkHand: true,
    forwardDistance: 0.55,
    lungeWindow: [0.1, 0.85],
    headPitch: { neck: -0.06, head: -0.1 },
  },
  {
    id: 'comboB',
    clipName: 'sword_regular_b_fit',
    label: 'Corte II',
    loop: false,
    timeScale: 1.15,
    durationHint: 0.533,
    usesIkHand: true,
    forwardDistance: 0.2,
    lungeWindow: [0.1, 0.75],
    headPitch: { neck: -0.05, head: -0.09 },
  },
  {
    id: 'comboC',
    clipName: 'sword_regular_c_fit',
    label: 'Corte III',
    loop: false,
    timeScale: 1.1,
    durationHint: 2.0,
    usesIkHand: true,
    forwardDistance: 1.05,
    lungeWindow: [0.08, 0.45],
    headPitch: { neck: -0.05, head: -0.09 },
  },
  {
    id: 'attack',
    clipName: 'sword_attack_fit',
    label: 'Estocada',
    loop: false,
    timeScale: 1.1,
    durationHint: 1.533,
    usesIkHand: true,
    forwardDistance: 1.05,
    lungeWindow: [0.12, 0.58],
    headPitch: { neck: -0.08, head: -0.14 },
  },
  {
    id: 'regularCombo',
    clipName: 'sword_regular_combo_fit',
    label: 'Combo Lâmina',
    loop: false,
    timeScale: 1.1,
    durationHint: 3.0,
    usesIkHand: true,
    forwardDistance: 1.55,
    lungeWindow: [0.08, 0.62],
    headPitch: { neck: -0.05, head: -0.09 },
  },
  {
    id: 'heavyCombo',
    clipName: 'sword_heavy_combo_fit',
    label: 'Fúria Suprema',
    loop: false,
    timeScale: 1.08,
    durationHint: 4.333,
    usesIkHand: true,
    forwardDistance: 3.3,
    lungeWindow: [0.06, 0.72],
    headPitch: { neck: -0.05, head: -0.09 },
  },
  {
    id: 'feralSlash',
    clipName: 'zombie_scratch_fit',
    label: 'Garra Sombria',
    loop: false,
    timeScale: 1.1,
    durationHint: 1.8,
    usesIkHand: true,
    forwardDistance: 0.25,
    lungeWindow: [0.2, 0.65],
    headPitch: { neck: -0.06, head: -0.1 },
  },
];

export const KAEL_ANIM_MAP: Record<KaelAnimId, KaelAnimSpec> = KAEL_ANIMATIONS.reduce(
  (acc, spec) => {
    acc[spec.id] = spec;
    return acc;
  },
  {} as Record<KaelAnimId, KaelAnimSpec>,
);

export const KAEL_SKILLS: KaelSkillSpec[] = [
  {
    id: 'basicCombo',
    label: 'Corte Rápido',
    shortDesc: 'Combo 3 golpes (I → II → III)',
    keybind: 'Clique',
    cooldownSec: 0.25,
    animId: 'comboA',
    accent: 'emerald',
  },
  {
    id: 'dash',
    label: 'Dash',
    shortDesc: 'Avanço relâmpago com katana',
    keybind: '1',
    cooldownSec: 1.5,
    animId: 'dash',
    accent: 'sky',
  },
  {
    id: 'attack',
    label: 'Estocada',
    shortDesc: 'Investida perfurante rápida',
    keybind: '2',
    cooldownSec: 2.0,
    animId: 'attack',
    accent: 'teal',
  },
  {
    id: 'regularCombo',
    label: 'Combo Lâmina',
    shortDesc: 'Sequência tripla contínua',
    keybind: '3',
    cooldownSec: 3.2,
    animId: 'regularCombo',
    accent: 'amber',
  },
  {
    id: 'heavyCombo',
    label: 'Fúria Suprema',
    shortDesc: 'Combo pesado devastador',
    keybind: '4',
    cooldownSec: 4.6,
    animId: 'heavyCombo',
    accent: 'rose',
  },
  {
    id: 'feralSlash',
    label: 'Garra Sombria',
    shortDesc: 'Corte feroz de curto alcance',
    keybind: '5',
    cooldownSec: 2.4,
    animId: 'feralSlash',
    accent: 'violet',
  },
];

export const KAEL_SKILL_MAP: Record<KaelSkillSlotId, KaelSkillSpec> = KAEL_SKILLS.reduce(
  (acc, spec) => {
    acc[spec.id] = spec;
    return acc;
  },
  {} as Record<KaelSkillSlotId, KaelSkillSpec>,
);

/**
 * Normalizes animation track names from Novo KAEL.glb & Remix clips:
 * - Drops `root.position` (world locomotion is physics-driven)
 * - Drops `head_leaf.*`
 * - Drops `root.quaternion` / `root.scale` on external Remix clips (Novo KAEL root already carries Z-up->Y-up)
 * - Unifies `head.*` -> `Head.*`
 */
export function normalizeKaelTrackName(
  trackName: string,
  isExternalRemix = false,
): string | null {
  if (trackName === 'root.position' || trackName.startsWith('head_leaf.')) {
    return null;
  }
  if (isExternalRemix && trackName.startsWith('root.')) {
    return null;
  }
  if (trackName.startsWith('head.')) {
    return `Head.${trackName.slice('head.'.length)}`;
  }
  return trackName;
}

/**
 * Multiplies every quaternion keyframe [x, y, z, w] in-place by a local X-axis pitch
 * offset so bone pitch is owned cleanly by AnimationMixer without per-frame drift.
 */
export function bakeQuaternionTrackPitchX(
  values: ArrayLike<number> & { [index: number]: number },
  angleRad: number,
): void {
  if (Math.abs(angleRad) < 1e-6) return;
  const half = angleRad * 0.5;
  const px = Math.sin(half);
  const pw = Math.cos(half);

  for (let i = 0; i + 3 < values.length; i += 4) {
    const qx = values[i];
    const qy = values[i + 1];
    const qz = values[i + 2];
    const qw = values[i + 3];
    values[i] = qx * pw + qw * px;
    values[i + 1] = qy * pw + qz * px;
    values[i + 2] = qz * pw - qy * px;
    values[i + 3] = qw * pw - qx * px;
  }
}

export type KaelCooldowns = Record<KaelSkillSlotId, number>;

export interface KaelLocomotionState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  velocityY: number;
  grounded: boolean;
  heightAboveGround: number;
  landingCompression: number;
  strideSpeedRatio: number;
  activeAnim: KaelAnimId;
  activeSkill: KaelSkillSlotId | null;
  oneShotAnim: KaelAnimId | null;
  oneShotElapsed: number;
  oneShotDuration: number;
  comboStage: 0 | 1 | 2;
  comboWindowTimer: number;
  weaponId: KaelWeaponId;
  weaponState: KaelWeaponState;
  /** 0 = drawn in right hand, 1 = seated inside hip scabbard */
  sheatheProgress: number;
  cooldowns: KaelCooldowns;
}

export interface KaelInputState {
  forward: number; // +1 W/Up, -1 S/Down
  right: number; // +1 D/Right, -1 A/Left
  sprint: boolean; // Shift held
  jumpPressed: boolean;
  sheatheTogglePressed: boolean;
  skillTriggered: KaelSkillSlotId | null;
}

export function createInitialCooldowns(): KaelCooldowns {
  return {
    basicCombo: 0,
    dash: 0,
    attack: 0,
    regularCombo: 0,
    heavyCombo: 0,
    feralSlash: 0,
  };
}

export function createInitialKaelState(groundY = 0): KaelLocomotionState {
  return {
    x: 0,
    y: groundY,
    z: 0,
    vx: 0,
    vz: 0,
    yaw: 0.45,
    velocityY: 0,
    grounded: true,
    heightAboveGround: 0,
    landingCompression: 0,
    strideSpeedRatio: 1,
    activeAnim: 'idle',
    activeSkill: null,
    oneShotAnim: null,
    oneShotElapsed: 0,
    oneShotDuration: 0,
    comboStage: 0,
    comboWindowTimer: 0,
    weaponId: 'celadonKatana',
    weaponState: 'drawn',
    sheatheProgress: 0,
    cooldowns: createInitialCooldowns(),
  };
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function stepKaelLocomotion(
  state: KaelLocomotionState,
  input: KaelInputState,
  cameraYaw: number,
  dt: number,
  sampleHeight: (x: number, z: number) => number,
  rocks: RockClusterPlacement[],
  clipDurations: Partial<Record<KaelAnimId, number>>,
): KaelLocomotionState {
  const next: KaelLocomotionState = {
    ...state,
    cooldowns: { ...state.cooldowns },
  };
  const safeDt = Math.min(Math.max(dt, 0), 0.05);

  // Decay cooldowns
  (Object.keys(next.cooldowns) as KaelSkillSlotId[]).forEach((skillId) => {
    if (next.cooldowns[skillId] > 0) {
      next.cooldowns[skillId] = Math.max(0, next.cooldowns[skillId] - safeDt);
    }
  });

  if (next.landingCompression > 0) {
    next.landingCompression = Math.max(0, next.landingCompression - safeDt * 5.5);
  }

  if (next.comboWindowTimer > 0) {
    next.comboWindowTimer = Math.max(0, next.comboWindowTimer - safeDt);
    if (next.comboWindowTimer === 0 && next.oneShotAnim === null) {
      next.comboStage = 0;
    }
  }

  if (next.oneShotAnim) {
    next.oneShotElapsed += safeDt;
    if (next.oneShotElapsed >= next.oneShotDuration) {
      next.oneShotAnim = null;
      next.oneShotElapsed = 0;
      next.oneShotDuration = 0;
      next.activeSkill = null;
    }
  }

  // Handle sheathe / unsheathe toggle (R)
  if (input.sheatheTogglePressed && !next.oneShotAnim) {
    if (next.weaponState === 'drawn' || next.weaponState === 'drawing') {
      next.weaponState = 'sheathing';
    } else {
      next.weaponState = 'drawing';
    }
  }

  // Advance sheathe / draw progress
  if (next.weaponState === 'sheathing') {
    next.sheatheProgress = Math.min(1, next.sheatheProgress + safeDt / KAEL_SHEATHE_DURATION);
    if (next.sheatheProgress >= 1) {
      next.weaponState = 'sheathed';
    }
  } else if (next.weaponState === 'drawing') {
    next.sheatheProgress = Math.max(0, next.sheatheProgress - safeDt / KAEL_DRAW_DURATION);
    if (next.sheatheProgress <= 0) {
      next.weaponState = 'drawn';
    }
  }

  // Compute camera-relative directional intent
  const rawLen = Math.hypot(input.forward, input.right);
  let moveDirX = 0;
  let moveDirZ = 0;
  if (rawLen > 0.01) {
    const f = input.forward / rawLen;
    const r = input.right / rawLen;
    const sinY = Math.sin(cameraYaw);
    const cosY = Math.cos(cameraYaw);
    moveDirX = -sinY * f + cosY * r;
    moveDirZ = -cosY * f - sinY * r;
  }

  // Trigger jump
  if (input.jumpPressed && next.grounded) {
    next.velocityY = 7.4;
    next.grounded = false;
    next.landingCompression = 0;
  }

  // Trigger requested combat skill (auto-draws weapon immediately if sheathed)
  if (input.skillTriggered) {
    const skillId = input.skillTriggered;
    const skill = KAEL_SKILL_MAP[skillId];
    const onCooldown = next.cooldowns[skillId] > 0.01;
    const isSameSkillPlaying =
      next.activeSkill === skillId &&
      next.oneShotAnim !== null &&
      skillId !== 'basicCombo';

    if (!onCooldown && !isSameSkillPlaying) {
      next.weaponState = 'drawn';
      next.sheatheProgress = 0;

      if (rawLen > 0.01) {
        next.yaw = Math.atan2(moveDirX, moveDirZ);
      }

      let animToPlay: KaelAnimId = skill.animId;
      if (skillId === 'basicCombo') {
        const stageAnims: [KaelAnimId, KaelAnimId, KaelAnimId] = ['comboA', 'comboB', 'comboC'];
        const canChain =
          next.oneShotAnim === 'comboA' ||
          next.oneShotAnim === 'comboB' ||
          next.comboWindowTimer > 0;
        const stage: 0 | 1 | 2 = canChain ? (((next.comboStage + 1) % 3) as 0 | 1 | 2) : 0;
        animToPlay = stageAnims[stage];
        next.comboStage = stage;
        next.comboWindowTimer =
          (clipDurations[animToPlay] ?? KAEL_ANIM_MAP[animToPlay].durationHint) + 0.55;
      } else {
        next.comboStage = 0;
        next.comboWindowTimer = 0;
      }

      next.oneShotAnim = animToPlay;
      next.oneShotElapsed = 0;
      next.oneShotDuration =
        clipDurations[animToPlay] ?? KAEL_ANIM_MAP[animToPlay].durationHint;
      next.activeSkill = skillId;
      next.cooldowns[skillId] = skill.cooldownSec;
    }
  }

  // Determine horizontal velocity: either active skill lunge impulse or WASD walk/run
  let targetVx = 0;
  let targetVz = 0;
  let isLunging = false;
  const maxMoveSpeed = input.sprint ? KAEL_RUN_SPEED : KAEL_WALK_SPEED;

  if (next.oneShotAnim && next.oneShotDuration > 0) {
    const spec = KAEL_ANIM_MAP[next.oneShotAnim];
    const normT = next.oneShotElapsed / next.oneShotDuration;
    if (
      spec.forwardDistance > 0 &&
      normT >= spec.lungeWindow[0] &&
      normT <= spec.lungeWindow[1]
    ) {
      const windowSpanSec =
        (spec.lungeWindow[1] - spec.lungeWindow[0]) * next.oneShotDuration;
      const lungeSpeed = windowSpanSec > 0.05 ? spec.forwardDistance / windowSpanSec : 0;
      targetVx = Math.sin(next.yaw) * lungeSpeed;
      targetVz = Math.cos(next.yaw) * lungeSpeed;
      isLunging = true;
    }
  } else if (rawLen > 0.01) {
    const hHere = sampleHeight(next.x, next.z);
    const hAhead = sampleHeight(next.x + moveDirX * 0.35, next.z + moveDirZ * 0.35);
    const slopeGrade = (hAhead - hHere) / 0.35;
    const slopeFactor =
      slopeGrade > 0
        ? Math.max(0.68, 1 - slopeGrade * 0.45)
        : Math.min(1.08, 1 - slopeGrade * 0.14);

    targetVx = moveDirX * maxMoveSpeed * slopeFactor;
    targetVz = moveDirZ * maxMoveSpeed * slopeFactor;

    const targetYaw = Math.atan2(moveDirX, moveDirZ);
    const turnAlpha = 1 - Math.exp(-13 * safeDt);
    next.yaw += shortestAngleDiff(next.yaw, targetYaw) * turnAlpha;
  }

  const accel = isLunging ? 38.0 : next.grounded ? (rawLen > 0.01 ? 18.0 : 16.0) : 6.0;
  const dvx = targetVx - next.vx;
  const dvz = targetVz - next.vz;
  const dvLen = Math.hypot(dvx, dvz);
  const maxStep = accel * safeDt;
  if (dvLen <= maxStep) {
    next.vx = targetVx;
    next.vz = targetVz;
  } else if (dvLen > 1e-5) {
    next.vx += (dvx / dvLen) * maxStep;
    next.vz += (dvz / dvLen) * maxStep;
  }

  next.x += next.vx * safeDt;
  next.z += next.vz * safeDt;

  // Clamp inside playable terrain radius
  const maxDist = PLAYABLE_RADIUS - 1.5;
  const distFromCenter = Math.hypot(next.x, next.z);
  if (distFromCenter > maxDist) {
    const nx = next.x / distFromCenter;
    const nz = next.z / distFromCenter;
    next.x = nx * maxDist;
    next.z = nz * maxDist;
    const outward = next.vx * nx + next.vz * nz;
    if (outward > 0) {
      next.vx -= nx * outward;
      next.vz -= nz * outward;
    }
  }

  // Smooth rock cluster collision push-out
  const kaelRadius = 0.48;
  for (const rock of rocks) {
    const minSep = rock.radius * 0.92 + kaelRadius;
    const dx = next.x - rock.x;
    const dz = next.z - rock.z;
    const d = Math.hypot(dx, dz);
    if (d < minSep) {
      const nx = d > 0.0001 ? dx / d : 1;
      const nz = d > 0.0001 ? dz / d : 0;
      next.x = rock.x + nx * minSep;
      next.z = rock.z + nz * minSep;
      const intoRock = next.vx * nx + next.vz * nz;
      if (intoRock < 0) {
        next.vx -= nx * intoRock;
        next.vz -= nz * intoRock;
      }
    }
  }

  // Vertical gravity & crisp terrain grounding
  const floorY = sampleHeight(next.x, next.z);
  if (!next.grounded) {
    next.velocityY -= 23.0 * safeDt;
    next.y += next.velocityY * safeDt;
    if (next.y <= floorY) {
      const impactSpeed = Math.abs(next.velocityY);
      next.y = floorY;
      next.velocityY = 0;
      next.grounded = true;
      next.heightAboveGround = 0;
      next.landingCompression = Math.min(1, impactSpeed / 9.5);
    } else {
      next.heightAboveGround = Math.max(0, next.y - floorY);
    }
  } else {
    next.y = floorY;
    next.heightAboveGround = 0;
  }

  // Resolve active animation (armed vs unarmed locomotion + sheath/draw + jump + combat skills)
  const horizontalSpeed = Math.hypot(next.vx, next.vz);
  const isUnarmed = next.weaponState === 'sheathed' || next.weaponState === 'sheathing';

  if (next.oneShotAnim) {
    next.activeAnim = next.oneShotAnim;
    next.strideSpeedRatio = 1;
  } else if (next.weaponState === 'sheathing') {
    next.activeAnim = 'sheath';
    next.strideSpeedRatio = 1;
  } else if (next.weaponState === 'drawing') {
    next.activeAnim = 'draw';
    next.strideSpeedRatio = 1;
  } else if (!next.grounded) {
    next.activeAnim = isUnarmed ? 'jumpUnarmed' : 'jumpArmed';
    next.strideSpeedRatio = 1;
  } else if (rawLen > 0.01 || horizontalSpeed > 0.28) {
    const isRunning = input.sprint || horizontalSpeed > KAEL_WALK_SPEED + 0.65;
    if (isRunning) {
      next.activeAnim = isUnarmed ? 'runUnarmed' : 'runArmed';
      next.strideSpeedRatio = Math.max(0.55, Math.min(1.25, horizontalSpeed / KAEL_RUN_SPEED));
    } else {
      next.activeAnim = isUnarmed ? 'walkUnarmed' : 'walkArmed';
      next.strideSpeedRatio = Math.max(0.5, Math.min(1.25, horizontalSpeed / KAEL_WALK_SPEED));
    }
  } else {
    next.activeAnim = isUnarmed ? 'idleUnarmed' : 'idle';
    next.strideSpeedRatio = 1;
  }

  return next;
}
