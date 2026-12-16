import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import {
  WindShaderUniforms,
  applyAnimeToonEnhancement,
} from '../terrain/animeMaterials';
import {
  KAEL_ANIMATIONS,
  KAEL_ANIM_MAP,
  KAEL_JUMP_URL,
  KAEL_MODEL_URL,
  KAEL_RUN_URL,
  KAEL_SHEATH_URL,
  KAEL_WALK_URL,
  KaelAnimId,
  KaelWeaponState,
  bakeQuaternionTrackPitchX,
  normalizeKaelTrackName,
} from './kaelConfig';
import {
  KAEL_WEAPON_MAP,
  KaelWeaponDimensions,
  KaelWeaponId,
  ModularWeaponBundle,
  createModularWeaponBundle,
} from './weaponCatalog';

export interface KaelUpdateParams {
  grounded: boolean;
  heightAboveGround: number;
  strideSpeedRatio: number;
  landingCompression: number;
  weaponState: KaelWeaponState;
  sheatheProgress: number;
  sampleGroundY: (worldX: number, worldZ: number) => number;
}

export interface LoadedKaelCharacter {
  group: THREE.Group;
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  durations: Partial<Record<KaelAnimId, number>>;
  getActiveAnim: () => KaelAnimId;
  getWeaponId: () => KaelWeaponId;
  setWeapon: (weaponId: KaelWeaponId) => void;
  getBladeWorldSegment: (outBaseW: THREE.Vector3, outTipW: THREE.Vector3) => boolean;
  playAnimation: (id: KaelAnimId, fadeDuration?: number, forceRestart?: boolean) => void;
  update: (dt: number, params?: KaelUpdateParams) => void;
  dispose: () => void;
}

const LEFT_FINGER_TRACK_PREFIXES = [
  'index_01_l.',
  'index_02_l.',
  'index_03_l.',
  'middle_01_l.',
  'middle_02_l.',
  'middle_03_l.',
  'ring_01_l.',
  'ring_02_l.',
  'ring_03_l.',
  'pinky_01_l.',
  'pinky_02_l.',
  'pinky_03_l.',
  'thumb_01_l.',
  'thumb_02_l.',
  'thumb_03_l.',
];

const RIGHT_FINGER_TRACK_PREFIXES = [
  'index_01_r.',
  'index_02_r.',
  'index_03_r.',
  'middle_01_r.',
  'middle_02_r.',
  'middle_03_r.',
  'ring_01_r.',
  'ring_02_r.',
  'ring_03_r.',
  'pinky_01_r.',
  'pinky_02_r.',
  'pinky_03_r.',
  'thumb_01_r.',
  'thumb_02_r.',
  'thumb_03_r.',
];

function isLeftFingerTrack(trackName: string): boolean {
  return LEFT_FINGER_TRACK_PREFIXES.some((prefix) => trackName.startsWith(prefix));
}

function isRightFingerTrack(trackName: string): boolean {
  return RIGHT_FINGER_TRACK_PREFIXES.some((prefix) => trackName.startsWith(prefix));
}

function addSmoothOutlineNormalAttribute(geo: THREE.BufferGeometry): void {
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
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

  geo.setAttribute('aOutlineNormal', new THREE.BufferAttribute(outArray, 3));
}

function createAnimeOutlineMaterial(
  outlineWidth: number,
  isSkinned: boolean,
): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x161822,
    side: THREE.BackSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOutlineWidth = { value: outlineWidth };

    if (isSkinned) {
      shader.vertexShader =
        `attribute vec3 aOutlineNormal;\nuniform float uOutlineWidth;\n` +
        shader.vertexShader
          .replace(
            '#include <beginnormal_vertex>',
            `
            #include <beginnormal_vertex>
            objectNormal = aOutlineNormal;
            `,
          )
          .replace(
            '#include <skinning_vertex>',
            `
            #include <skinning_vertex>
            float outlineNLen = length(objectNormal);
            vec3 safeOutlineDir = outlineNLen > 0.0001 ? (objectNormal / outlineNLen) : vec3(0.0, 1.0, 0.0);
            transformed += safeOutlineDir * uOutlineWidth;
            `,
          );
    } else {
      shader.vertexShader =
        `attribute vec3 aOutlineNormal;\nuniform float uOutlineWidth;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          float outlineNLen = length(aOutlineNormal);
          vec3 safeOutlineDir = outlineNLen > 0.0001 ? (aOutlineNormal / outlineNLen) : vec3(0.0, 1.0, 0.0);
          vec3 transformed = vec3( position ) + safeOutlineDir * uOutlineWidth;
          `,
        );
    }
  };
  mat.customProgramCacheKey = () =>
    `kael-outline-${isSkinned ? 'skinned' : 'static'}-${outlineWidth.toFixed(5)}`;
  return mat;
}

function convertToAnimeToonMaterial(
  sourceMat: THREE.Material,
  gradientMap: THREE.DataTexture,
  sharedUniforms: WindShaderUniforms,
  disposables: Array<{ dispose: () => void }>,
): THREE.MeshToonMaterial {
  const std = sourceMat as THREE.MeshStandardMaterial;
  if (std.map) {
    std.map.colorSpace = THREE.SRGBColorSpace;
    std.map.needsUpdate = true;
  }

  const toon = new THREE.MeshToonMaterial({
    color: std.color ? std.color.clone() : new THREE.Color(0xffffff),
    map: std.map ?? null,
    gradientMap,
    transparent: std.transparent ?? false,
    opacity: std.opacity ?? 1,
    alphaTest: std.alphaTest ?? 0,
    side: std.side ?? THREE.FrontSide,
    vertexColors: std.vertexColors ?? false,
  });

  applyAnimeToonEnhancement(toon, sharedUniforms, {
    windStrength: 0,
    rimMultiplier: 0.85,
  });

  disposables.push(toon);
  return toon;
}

function createFootContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(16, 44, 26, 0.82)');
  grad.addColorStop(0.5, 'rgba(20, 54, 32, 0.44)');
  grad.addColorStop(1, 'rgba(20, 54, 32, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRelaxedLeftFingerTracks(): THREE.QuaternionKeyframeTrack[] {
  const deg = Math.PI / 180;
  const makeTrack = (boneName: string, rx: number, ry: number, rz: number) => {
    const q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(rx * deg, ry * deg, rz * deg, 'XYZ'),
    );
    return new THREE.QuaternionKeyframeTrack(
      `${boneName}.quaternion`,
      [0, 0.1],
      [q.x, q.y, q.z, q.w, q.x, q.y, q.z, q.w],
    );
  };

  return [
    makeTrack('index_01_l', 92, 42, -90),
    makeTrack('index_02_l', 46, 0, 0),
    makeTrack('index_03_l', 36, 0, 0),
    makeTrack('middle_01_l', 91, 36, -89),
    makeTrack('middle_02_l', 50, 0, 0),
    makeTrack('middle_03_l', 40, 0, 0),
    makeTrack('ring_01_l', 89, 32, -90),
    makeTrack('ring_02_l', 54, 0, 0),
    makeTrack('ring_03_l', 42, 0, 0),
    makeTrack('pinky_01_l', 92, 28, -88),
    makeTrack('pinky_02_l', 56, 0, 0),
    makeTrack('pinky_03_l', 44, 0, 0),
    makeTrack('thumb_01_l', -170, 12, -172),
    makeTrack('thumb_02_l', 24, 0, 0),
    makeTrack('thumb_03_l', 30, 0, 0),
  ];
}

function buildRelaxedRightFingerTracks(): THREE.QuaternionKeyframeTrack[] {
  const deg = Math.PI / 180;
  const makeTrack = (boneName: string, rx: number, ry: number, rz: number) => {
    const q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(rx * deg, ry * deg, rz * deg, 'XYZ'),
    );
    return new THREE.QuaternionKeyframeTrack(
      `${boneName}.quaternion`,
      [0, 0.1],
      [q.x, q.y, q.z, q.w, q.x, q.y, q.z, q.w],
    );
  };

  return [
    makeTrack('index_01_r', 92, -42, 90),
    makeTrack('index_02_r', 36, 0, 0),
    makeTrack('index_03_r', 28, 0, 0),
    makeTrack('middle_01_r', 91, -36, 89),
    makeTrack('middle_02_r', 40, 0, 0),
    makeTrack('middle_03_r', 30, 0, 0),
    makeTrack('ring_01_r', 89, -32, 90),
    makeTrack('ring_02_r', 44, 0, 0),
    makeTrack('ring_03_r', 32, 0, 0),
    makeTrack('pinky_01_r', 92, -28, 88),
    makeTrack('pinky_02_r', 46, 0, 0),
    makeTrack('pinky_03_r', 34, 0, 0),
    makeTrack('thumb_01_r', -170, -12, 172),
    makeTrack('thumb_02_r', 20, 0, 0),
    makeTrack('thumb_03_r', 24, 0, 0),
  ];
}

// Natural relaxed right arm hanging down & slightly forward beside Kael's right hip for `idleUnarmed`
const RELAXED_RIGHT_ARM_POSE = {
  upperarm: new THREE.Quaternion(-0.4857, -0.1321, 0.6921, 0.5174).normalize(),
  lowerarm: new THREE.Quaternion(0, 0, 0.1395, 0.9902).normalize(),
  hand: new THREE.Quaternion(0.04, 0, 0, 0.9992).normalize(),
};

function makeConstantQuatTrack(
  trackName: string,
  q: THREE.Quaternion,
): THREE.QuaternionKeyframeTrack {
  return new THREE.QuaternionKeyframeTrack(
    trackName,
    [0, 0.1],
    [q.x, q.y, q.z, q.w, q.x, q.y, q.z, q.w],
  );
}

function makeBasisQuat(
  x: [number, number, number],
  y: [number, number, number],
  z: [number, number, number],
): THREE.Quaternion {
  const m = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(...x).normalize(),
    new THREE.Vector3(...y).normalize(),
    new THREE.Vector3(...z).normalize(),
  );
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

const MIXAMO_TO_KAEL_BONES: Array<
  [string, string, THREE.Quaternion, THREE.Quaternion]
> = [
  ['mixamorigHips', 'pelvis', makeBasisQuat([1, 0, 0], [0, 1, 0], [0, 0, 1]), makeBasisQuat([1, 0, 0], [0, 1, 0], [0, 0, 1])],
  ['mixamorigSpine', 'spine_01', makeBasisQuat([1, 0, 0], [0, 1, 0], [0, 0, 1]), makeBasisQuat([1, 0, 0], [0, 1, 0], [0, 0, 1])],
  ['mixamorigSpine1', 'spine_02', makeBasisQuat([1, 0, 0], [0, 1, 0], [0, 0, 1]), makeBasisQuat([1, 0, 0], [0, 1, 0], [0, 0, 1])],
  ['mixamorigSpine2', 'spine_03', makeBasisQuat([1, 0, 0], [0, 1, 0], [0, 0, 1]), makeBasisQuat([1, 0, 0], [0, 1, 0], [0, 0, 1])],
  ['mixamorigNeck', 'neck_01', makeBasisQuat([1, 0, 0], [0, 1, 0], [0, 0, 1]), makeBasisQuat([1, 0, 0], [0, 1, 0], [0, 0, 1])],
  ['mixamorigHead', 'Head', makeBasisQuat([1, 0, 0], [0, 1, 0], [0, 0, 1]), makeBasisQuat([1, 0, 0], [0, 1, 0], [0, 0, 1])],
  ['mixamorigRightShoulder', 'clavicle_r', makeBasisQuat([0, 0, 1], [-1, 0, 0], [0, -1, 0]), makeBasisQuat([0, 0, -1], [-1, 0, 0], [0, 1, 0])],
  ['mixamorigRightArm', 'upperarm_r', makeBasisQuat([0, 0, 1], [-1, 0, 0], [0, -1, 0]), makeBasisQuat([0, 1, 0], [-1, 0, 0], [0, 0, 1])],
  ['mixamorigRightForeArm', 'lowerarm_r', makeBasisQuat([0, 0, 1], [-1, 0, 0], [0, -1, 0]), makeBasisQuat([0, 1, 0], [-1, 0, 0], [0, 0, 1])],
  ['mixamorigRightHand', 'hand_r', makeBasisQuat([0, 0, 1], [-1, 0, 0], [0, -1, 0]), makeBasisQuat([0, 1, 0], [-1, 0, 0], [0, 0, 1])],
  ['mixamorigLeftShoulder', 'clavicle_l', makeBasisQuat([0, 0, -1], [1, 0, 0], [0, -1, 0]), makeBasisQuat([0, 0, 1], [1, 0, 0], [0, 1, 0])],
  ['mixamorigLeftArm', 'upperarm_l', makeBasisQuat([0, 0, -1], [1, 0, 0], [0, -1, 0]), makeBasisQuat([0, -1, 0], [1, 0, 0], [0, 0, 1])],
  ['mixamorigLeftForeArm', 'lowerarm_l', makeBasisQuat([0, 0, -1], [1, 0, 0], [0, -1, 0]), makeBasisQuat([0, -1, 0], [1, 0, 0], [0, 0, 1])],
  ['mixamorigLeftHand', 'hand_l', makeBasisQuat([0, 0, -1], [1, 0, 0], [0, -1, 0]), makeBasisQuat([0, -1, 0], [1, 0, 0], [0, 0, 1])],
  ['mixamorigRightUpLeg', 'thigh_r', makeBasisQuat([-1, 0, 0], [0, -1, 0], [0, 0, 1]), makeBasisQuat([1, 0, 0], [0, -1, 0], [0, 0, -1])],
  ['mixamorigRightLeg', 'calf_r', makeBasisQuat([-1, 0, 0], [0, -1, 0], [0, 0, 1]), makeBasisQuat([1, 0, 0], [0, -1, 0], [0, 0, -1])],
  ['mixamorigRightFoot', 'foot_r', makeBasisQuat([-1, 0, 0], [0, -0.632, 0.775], [0, 0.775, 0.632]), makeBasisQuat([1, 0, 0], [0, -0.632, 0.775], [0, -0.775, -0.632])],
  ['mixamorigLeftUpLeg', 'thigh_l', makeBasisQuat([-1, 0, 0], [0, -1, 0], [0, 0, 1]), makeBasisQuat([1, 0, 0], [0, -1, 0], [0, 0, -1])],
  ['mixamorigLeftLeg', 'calf_l', makeBasisQuat([-1, 0, 0], [0, -1, 0], [0, 0, 1]), makeBasisQuat([1, 0, 0], [0, -1, 0], [0, 0, -1])],
  ['mixamorigLeftFoot', 'foot_l', makeBasisQuat([-1, 0, 0], [0, -0.632, 0.775], [0, 0.775, 0.632]), makeBasisQuat([1, 0, 0], [0, -0.632, 0.775], [0, -0.775, -0.632])],
];

function cloneSkeletonHierarchy(root: THREE.Object3D): Map<string, THREE.Object3D> {
  const map = new Map<string, THREE.Object3D>();
  const walk = (src: THREE.Object3D): THREE.Object3D | null => {
    if ((src as THREE.Mesh).isMesh) return null;
    const copy = new THREE.Object3D();
    copy.name = src.name;
    copy.position.copy(src.position);
    copy.quaternion.copy(src.quaternion);
    copy.scale.copy(src.scale);
    if (copy.name) map.set(copy.name, copy);
    for (const child of src.children) {
      const childCopy = walk(child);
      if (childCopy) copy.add(childCopy);
    }
    return copy;
  };
  const rootCopy = walk(root);
  rootCopy?.updateMatrixWorld(true);
  return map;
}

/**
 * World-space orthonormal T-pose retargeting from Mixamo FBX (`Sheath Sword 1.fbx`) onto
 * Novo KAEL's UE skeleton so shoulders, elbows, wrists, and legs match 1:1 without axial roll.
 */
function retargetMixamoClipToKael(
  fbxRoot: THREE.Object3D,
  fbxClip: THREE.AnimationClip,
  kaelRestModel: THREE.Object3D,
  idleRefClip: THREE.AnimationClip | undefined,
): THREE.AnimationClip {
  const kMirror = cloneSkeletonHierarchy(kaelRestModel);
  fbxRoot.updateMatrixWorld(true);

  const restDeltas = new Map<string, THREE.Quaternion>();
  const activeMap: Array<[string, string]> = [];

  for (const [mName, kName, qMixamoT, qKaelT] of MIXAMO_TO_KAEL_BONES) {
    const mBone = fbxRoot.getObjectByName(mName);
    const kBone = kMirror.get(kName);
    if (!mBone || !kBone) continue;

    restDeltas.set(kName, qMixamoT.clone().invert().multiply(qKaelT).normalize());
    activeMap.push([mName, kName]);
  }

  const sampleCount = 48;
  const times = new Float32Array(sampleCount);
  const trackBuckets = new Map<string, Float32Array>();
  for (const [, kName] of activeMap) {
    trackBuckets.set(kName, new Float32Array(sampleCount * 4));
  }

  const fbxMixer = new THREE.AnimationMixer(fbxRoot);
  const fbxAction = fbxMixer.clipAction(fbxClip);
  fbxAction.setLoop(THREE.LoopOnce, 1);
  fbxAction.clampWhenFinished = true;
  fbxAction.play();

  const qMW = new THREE.Quaternion();
  const qKW = new THREE.Quaternion();
  const qParentW = new THREE.Quaternion();

  for (let s = 0; s < sampleCount; s++) {
    const t = (s / (sampleCount - 1)) * fbxClip.duration;
    times[s] = t;
    fbxMixer.setTime(t);
    fbxRoot.updateMatrixWorld(true);

    for (const [mName, kName] of activeMap) {
      const mBone = fbxRoot.getObjectByName(mName)!;
      const kBone = kMirror.get(kName)!;
      mBone.getWorldQuaternion(qMW);
      qKW.copy(qMW).multiply(restDeltas.get(kName)!);

      if (kBone.parent) {
        kBone.parent.updateMatrixWorld(true);
        kBone.parent.getWorldQuaternion(qParentW);
        kBone.quaternion.copy(qParentW.invert().multiply(qKW).normalize());
      } else {
        kBone.quaternion.copy(qKW);
      }
      kBone.updateMatrixWorld(true);

      const arr = trackBuckets.get(kName)!;
      if (s > 0) {
        const prevDot =
          arr[(s - 1) * 4] * kBone.quaternion.x +
          arr[(s - 1) * 4 + 1] * kBone.quaternion.y +
          arr[(s - 1) * 4 + 2] * kBone.quaternion.z +
          arr[(s - 1) * 4 + 3] * kBone.quaternion.w;
        if (prevDot < 0) {
          kBone.quaternion.set(
            -kBone.quaternion.x,
            -kBone.quaternion.y,
            -kBone.quaternion.z,
            -kBone.quaternion.w,
          );
        }
      }
      arr[s * 4] = kBone.quaternion.x;
      arr[s * 4 + 1] = kBone.quaternion.y;
      arr[s * 4 + 2] = kBone.quaternion.z;
      arr[s * 4 + 3] = kBone.quaternion.w;
    }
  }

  fbxMixer.stopAllAction();

  // Smoothly release right hand from docked hilt back to idleUnarmed side rest over tNorm 0.82..1.00
  // (and naturally reverse this into reach-for-hilt when drawing in reverse!)
  const idleTargets = new Map<string, THREE.Quaternion>([
    ['upperarm_r', RELAXED_RIGHT_ARM_POSE.upperarm.clone()],
    ['lowerarm_r', RELAXED_RIGHT_ARM_POSE.lowerarm.clone()],
    ['hand_r', RELAXED_RIGHT_ARM_POSE.hand.clone()],
  ]);
  if (idleRefClip) {
    const clavTrack = idleRefClip.tracks.find((tr) => tr.name === 'clavicle_r.quaternion');
    if (clavTrack && clavTrack.values.length >= 4) {
      idleTargets.set(
        'clavicle_r',
        new THREE.Quaternion(
          clavTrack.values[0],
          clavTrack.values[1],
          clavTrack.values[2],
          clavTrack.values[3],
        ).normalize(),
      );
    }
  }

  const qSample = new THREE.Quaternion();
  const qTarget = new THREE.Quaternion();
  for (const [kName, targetQ] of idleTargets.entries()) {
    const arr = trackBuckets.get(kName);
    if (!arr) continue;
    for (let s = 0; s < sampleCount; s++) {
      const norm = s / (sampleCount - 1);
      if (norm <= 0.82) continue;
      const u = (norm - 0.82) / 0.18;
      const ease = u * u * (3 - 2 * u);
      qSample.set(arr[s * 4], arr[s * 4 + 1], arr[s * 4 + 2], arr[s * 4 + 3]);
      qTarget.copy(targetQ);
      if (qSample.dot(qTarget) < 0) {
        qTarget.set(-qTarget.x, -qTarget.y, -qTarget.z, -qTarget.w);
      }
      qSample.slerp(qTarget, ease).normalize();
      arr[s * 4] = qSample.x;
      arr[s * 4 + 1] = qSample.y;
      arr[s * 4 + 2] = qSample.z;
      arr[s * 4 + 3] = qSample.w;
    }
  }

  const tracks: THREE.KeyframeTrack[] = [];
  for (const [kName, values] of trackBuckets.entries()) {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${kName}.quaternion`, times, values));
  }

  // Anchor pelvis position and blend right-hand grip curl -> relaxed fingers after hilt release
  if (idleRefClip) {
    const pelvisTrack = idleRefClip.tracks.find((tr) => tr.name === 'pelvis.position');
    if (pelvisTrack && pelvisTrack.values.length >= 3) {
      const px = pelvisTrack.values[0];
      const py = pelvisTrack.values[1];
      const pz = pelvisTrack.values[2];
      tracks.push(
        new THREE.VectorKeyframeTrack('pelvis.position', [0, fbxClip.duration], [px, py, pz, px, py, pz]),
      );
    }
    const relaxedRightMap = new Map<string, THREE.QuaternionKeyframeTrack>();
    for (const rt of buildRelaxedRightFingerTracks()) {
      relaxedRightMap.set(rt.name, rt);
    }
    for (const tr of idleRefClip.tracks) {
      if (isRightFingerTrack(tr.name) && tr.values.length >= 4) {
        const qGrip = new THREE.Quaternion(
          tr.values[0],
          tr.values[1],
          tr.values[2],
          tr.values[3],
        ).normalize();
        const relaxedTrack = relaxedRightMap.get(tr.name);
        const qRel = relaxedTrack
          ? new THREE.Quaternion(
              relaxedTrack.values[0],
              relaxedTrack.values[1],
              relaxedTrack.values[2],
              relaxedTrack.values[3],
            ).normalize()
          : qGrip.clone();
        if (qGrip.dot(qRel) < 0) {
          qRel.set(-qRel.x, -qRel.y, -qRel.z, -qRel.w);
        }
        const fTimes = [0, fbxClip.duration * 0.8, fbxClip.duration];
        const fVals = [
          qGrip.x, qGrip.y, qGrip.z, qGrip.w,
          qGrip.x, qGrip.y, qGrip.z, qGrip.w,
          qRel.x, qRel.y, qRel.z, qRel.w,
        ];
        tracks.push(new THREE.QuaternionKeyframeTrack(tr.name, fTimes, fVals));
      }
    }
  }

  return new THREE.AnimationClip('retargeted_sheath', fbxClip.duration, tracks);
}

export async function loadKaelCharacter(options: {
  gradientMap: THREE.DataTexture;
  contactShadowTex: THREE.CanvasTexture;
  sharedUniforms: WindShaderUniforms;
  isSoftwareGl: boolean;
  initialWeaponId?: KaelWeaponId;
}): Promise<LoadedKaelCharacter> {
  const {
    gradientMap,
    contactShadowTex,
    sharedUniforms,
    isSoftwareGl,
    initialWeaponId = 'celadonKatana',
  } = options;
  const loader = new GLTFLoader();
  const fbxLoader = new FBXLoader();

  const [modelGltf, walkGltf, runGltf, jumpGltf] = await Promise.all([
    loader.loadAsync(KAEL_MODEL_URL),
    loader.loadAsync(KAEL_WALK_URL),
    loader.loadAsync(KAEL_RUN_URL),
    loader.loadAsync(KAEL_JUMP_URL),
  ]);

  // The sheath/draw FBX is optional. It used to be part of the Promise.all above, so a
  // missing or unreadable file rejected the whole loader and Kael never spawned at all.
  let sheathFbx: (THREE.Group & { animations: THREE.AnimationClip[] }) | null = null;
  try {
    sheathFbx = await fbxLoader.loadAsync(KAEL_SHEATH_URL);
  } catch (err) {
    console.warn('Kael sheath clip unavailable, continuing without it:', err);
  }

  const idleRefClip = modelGltf.animations.find((c) => c.name === 'sword_idle_fit');
  const sheathClip = sheathFbx?.animations[0]
    ? retargetMixamoClipToKael(sheathFbx, sheathFbx.animations[0], modelGltf.scene, idleRefClip)
    : undefined;

  const externalClipsByUrl: Record<string, THREE.AnimationClip | undefined> = {
    [KAEL_WALK_URL]: walkGltf.animations[0],
    [KAEL_RUN_URL]: runGltf.animations[0],
    [KAEL_JUMP_URL]: jumpGltf.animations[0],
    [KAEL_SHEATH_URL]: sheathClip,
  };

  const group = new THREE.Group();
  group.name = 'KaelRoot';

  const model = modelGltf.scene;
  const baseScale = 1.45;
  model.scale.setScalar(baseScale);
  group.add(model);

  const disposables: Array<{ dispose: () => void }> = [];
  const footShadowTex = createFootContactShadowTexture();
  disposables.push(footShadowTex);

  const makeContactDisc = (
    radius: number,
    opacity: number,
    tex: THREE.CanvasTexture,
  ) => {
    const geo = new THREE.CircleGeometry(radius, 20);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity,
    });
    disposables.push(geo, mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 1;
    group.add(mesh);
    return { mesh, mat };
  };

  const bodyShadow = makeContactDisc(0.46, 0.32, contactShadowTex);
  bodyShadow.mesh.position.set(0, 0.012, 0);
  const leftFootShadow = makeContactDisc(0.24, 0.85, footShadowTex);
  const rightFootShadow = makeContactDisc(0.24, 0.85, footShadowTex);

  const bodyOutlineMat = createAnimeOutlineMaterial(0.0046, true);
  const propOutlineMat = createAnimeOutlineMaterial(0.0018, false);
  disposables.push(bodyOutlineMat, propOutlineMat);

  const originalMeshes: THREE.Mesh[] = [];
  let rawKatanaMesh: THREE.Mesh | null = null;
  let pelvisBone: THREE.Object3D | null = null;
  let handRBone: THREE.Object3D | null = null;
  let ballLBone: THREE.Object3D | null = null;
  let ballRBone: THREE.Object3D | null = null;

  model.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      originalMeshes.push(child as THREE.Mesh);
    }
    if (child.name === 'katana' && (child as THREE.Mesh).isMesh) {
      rawKatanaMesh = child as THREE.Mesh;
    } else if (child.name === 'pelvis') pelvisBone = child;
    else if (child.name === 'hand_r') handRBone = child;
    else if (child.name === 'ball_l') ballLBone = child;
    else if (child.name === 'ball_r') ballRBone = child;
  });

  // Extract raw katana geometry as modular template and remove raw untextured mesh
  let rawKatanaGeometry: THREE.BufferGeometry;
  if (rawKatanaMesh) {
    const km = rawKatanaMesh as THREE.Mesh;
    rawKatanaGeometry = km.geometry.clone();
    km.parent?.remove(km);
    km.geometry.dispose();
    if (Array.isArray(km.material)) km.material.forEach((m) => m.dispose());
    else km.material?.dispose();
  } else {
    rawKatanaGeometry = new THREE.BoxGeometry(0.015, 1.0, 0.03);
  }
  disposables.push(rawKatanaGeometry);

  for (const mesh of originalMeshes) {
    if (mesh === rawKatanaMesh) continue;
    mesh.castShadow = !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    mesh.frustumCulled = false;

    if (Array.isArray(mesh.material)) {
      const converted = mesh.material.map((m) =>
        convertToAnimeToonMaterial(m, gradientMap, sharedUniforms, disposables),
      );
      mesh.material.forEach((m) => m.dispose());
      mesh.material = converted;
    } else if (mesh.material) {
      const oldMat = mesh.material;
      mesh.material = convertToAnimeToonMaterial(
        oldMat,
        gradientMap,
        sharedUniforms,
        disposables,
      );
      oldMat.dispose();
    }

    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh && mesh.parent) {
      const skinned = mesh as THREE.SkinnedMesh;
      const outlineGeo = skinned.geometry.clone();
      addSmoothOutlineNormalAttribute(outlineGeo);
      disposables.push(outlineGeo);

      const outlineMesh = new THREE.SkinnedMesh(outlineGeo, bodyOutlineMat);
      outlineMesh.name = `${skinned.name || 'KaelMesh'}_Outline`;
      outlineMesh.bind(skinned.skeleton, skinned.bindMatrix);
      outlineMesh.frustumCulled = false;
      outlineMesh.castShadow = false;
      outlineMesh.receiveShadow = false;
      outlineMesh.renderOrder = -1;
      mesh.parent.add(outlineMesh);
    }
  }

  // Modular weapon sockets:
  // 1) handRGripSocket  -> anchored directly to hand_r bone across all combat & locomotion clips
  // 2) scabbardHipMount -> attached to pelvis left waist, dynamically follows blade when sheathing
  const handRGripSocket = new THREE.Group();
  handRGripSocket.name = 'WeaponHandRSocket';
  if (handRBone) {
    const handRMount = new THREE.Group();
    handRMount.position.set(-0.0273, 0.0706, -0.0162);
    handRMount.quaternion.set(0.7071068, 0, 0, 0.7071068);
    (handRBone as THREE.Object3D).add(handRMount);
    handRMount.add(handRGripSocket);
  }

  const scabbardHipMount = new THREE.Group();
  scabbardHipMount.name = 'ScabbardHipMount';
  // Left waist/hip position in pelvis local space (+X = Kael's left side, +Y = up, +Z = front)
  const HIP_REST_POS = new THREE.Vector3(0.088, 0.015, 0.018);
  const HIP_REST_QUAT = new THREE.Quaternion(0.7679, -0.1286, -0.043, -0.626).normalize();
  scabbardHipMount.position.copy(HIP_REST_POS);
  scabbardHipMount.quaternion.copy(HIP_REST_QUAT);

  // Offset pivot so the upper sageo cord band sits flush against Kael's left waist belt
  const scabbardPivot = new THREE.Group();
  scabbardPivot.name = 'ScabbardPivot';
  scabbardPivot.position.set(0, -0.17, 0);
  scabbardHipMount.add(scabbardPivot);

  const scabbardDockedSocket = new THREE.Group();
  scabbardDockedSocket.name = 'ScabbardDockedSocket';
  scabbardPivot.add(scabbardDockedSocket);

  if (pelvisBone) {
    (pelvisBone as THREE.Object3D).add(scabbardHipMount);
  } else {
    model.add(scabbardHipMount);
  }

  // Active modular weapon + compatible scabbard bundle
  let currentWeaponId: KaelWeaponId = initialWeaponId;
  let activeWeaponBundle: ModularWeaponBundle | null = null;
  let currentMountTarget: 'handR' | 'scabbard' | 'transition' = 'handR';

  const applyGripOffsetForWeapon = (specDims: KaelWeaponDimensions) => {
    handRGripSocket.position.set(...specDims.gripOffsetPos);
    handRGripSocket.rotation.set(specDims.gripOffsetRotX, 0, 0);
  };

  const attachWeaponBundle = (weaponId: KaelWeaponId) => {
    if (activeWeaponBundle) {
      activeWeaponBundle.weaponGroup.parent?.remove(activeWeaponBundle.weaponGroup);
      activeWeaponBundle.scabbardGroup.parent?.remove(activeWeaponBundle.scabbardGroup);
      activeWeaponBundle.dispose();
    }
    const spec = KAEL_WEAPON_MAP[weaponId];
    activeWeaponBundle = createModularWeaponBundle({
      spec,
      rawKatanaGeometry,
      gradientMap,
      sharedUniforms,
      outlineMaterial: propOutlineMat,
      isSoftwareGl,
    });
    currentWeaponId = weaponId;
    applyGripOffsetForWeapon(spec.dimensions);
    scabbardPivot.add(activeWeaponBundle.scabbardGroup);

    if (currentMountTarget === 'scabbard') {
      scabbardDockedSocket.add(activeWeaponBundle.weaponGroup);
    } else {
      handRGripSocket.add(activeWeaponBundle.weaponGroup);
    }
    activeWeaponBundle.weaponGroup.position.set(0, 0, 0);
    activeWeaponBundle.weaponGroup.quaternion.identity();
  };

  attachWeaponBundle(initialWeaponId);

  // Measure pelvis rest Z height from Novo KAEL's bind pose for Remix pelvis translation scaling
  const NOVO_PELVIS_Z = pelvisBone ? (pelvisBone as THREE.Object3D).position.z : 0.6015;

  const cleanLeftFingerTracks = buildRelaxedLeftFingerTracks();
  const cleanRightFingerTracks = buildRelaxedRightFingerTracks();

  const clipByName = new Map<string, THREE.AnimationClip>();
  for (const clip of modelGltf.animations) {
    clipByName.set(clip.name, clip);
  }

  // Natural relaxed right arm hanging down & slightly forward beside Kael's right hip for `idleUnarmed`
  const relaxedRightArmPose = RELAXED_RIGHT_ARM_POSE;

  // Natural trailing katana carry poses (computed relative to clavicle_r without wrist twist)
  const armedCarryPoses = {
    run: {
      upperarm: new THREE.Quaternion(-0.4902, 0.6168, -0.2845, 0.5462).normalize(),
      lowerarm: new THREE.Quaternion(0, 0, 0.0899, 0.996).normalize(),
      hand: new THREE.Quaternion(-0.2715, 0, 0, 0.9624).normalize(),
    },
    walk: {
      upperarm: new THREE.Quaternion(-0.5309, 0.3949, -0.318, 0.679).normalize(),
      lowerarm: new THREE.Quaternion(0, 0, 0.0699, 0.9976).normalize(),
      hand: new THREE.Quaternion(-0.1741, 0, 0, 0.9847).normalize(),
    },
  };

  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map<KaelAnimId, THREE.AnimationAction>();
  const durations: Partial<Record<KaelAnimId, number>> = {};

  for (const spec of KAEL_ANIMATIONS) {
    const isExternal = Boolean(spec.externalUrl);
    const isFbxRetargeted = spec.externalUrl === KAEL_SHEATH_URL;
    const sourceClip = spec.externalUrl
      ? externalClipsByUrl[spec.externalUrl]
      : spec.clipName
        ? clipByName.get(spec.clipName)
        : undefined;

    if (!sourceClip) {
      console.warn(`Missing animation clip for "${spec.id}"`);
      continue;
    }

    // Compute pelvis vertical scale factor for external Remix GLB clips
    let pelvisScaleFactor = 1;
    if (isExternal && !isFbxRetargeted) {
      const pelvisPosTrack = sourceClip.tracks.find((t) => t.name === 'pelvis.position');
      if (pelvisPosTrack && pelvisPosTrack.values.length >= 3) {
        const z0 = pelvisPosTrack.values[2];
        if (Math.abs(z0) > 0.1) {
          pelvisScaleFactor = NOVO_PELVIS_Z / z0;
        }
      }
    }

    const remappedTracks: THREE.KeyframeTrack[] = [];
    for (const track of sourceClip.tracks) {
      const targetName = normalizeKaelTrackName(track.name, isExternal && !isFbxRetargeted);
      if (!targetName) continue;
      if (isLeftFingerTrack(targetName)) continue;
      if (spec.unarmedRightHand && isRightFingerTrack(targetName)) continue;
      if (
        (spec.relaxRightArmToIdle || spec.armedCarryPose) &&
        (targetName === 'upperarm_r.quaternion' ||
          targetName === 'lowerarm_r.quaternion' ||
          targetName === 'hand_r.quaternion')
      ) {
        continue;
      }

      const cloned = track.clone();
      cloned.name = targetName;

      if (isExternal && !isFbxRetargeted && targetName === 'pelvis.position' && pelvisScaleFactor !== 1) {
        for (let i = 0; i < cloned.values.length; i++) {
          cloned.values[i] *= pelvisScaleFactor;
        }
      }

      if (targetName === 'neck_01.quaternion') {
        bakeQuaternionTrackPitchX(cloned.values, spec.headPitch.neck);
      } else if (targetName === 'Head.quaternion') {
        bakeQuaternionTrackPitchX(cloned.values, spec.headPitch.head);
      }

      remappedTracks.push(cloned);
    }

    for (const cleanTrack of cleanLeftFingerTracks) {
      remappedTracks.push(cleanTrack.clone());
    }

    if (spec.unarmedRightHand) {
      for (const cleanRTrack of cleanRightFingerTracks) {
        remappedTracks.push(cleanRTrack.clone());
      }
    }

    if (spec.relaxRightArmToIdle) {
      remappedTracks.push(
        makeConstantQuatTrack('upperarm_r.quaternion', relaxedRightArmPose.upperarm),
        makeConstantQuatTrack('lowerarm_r.quaternion', relaxedRightArmPose.lowerarm),
        makeConstantQuatTrack('hand_r.quaternion', relaxedRightArmPose.hand),
      );
    }

    if (spec.armedCarryPose) {
      const carry = spec.armedCarryPose === 'run' ? armedCarryPoses.run : armedCarryPoses.walk;
      remappedTracks.push(
        makeConstantQuatTrack('upperarm_r.quaternion', carry.upperarm),
        makeConstantQuatTrack('lowerarm_r.quaternion', carry.lowerarm),
        makeConstantQuatTrack('hand_r.quaternion', carry.hand),
      );
    }

    const clip = new THREE.AnimationClip(spec.id, sourceClip.duration, remappedTracks);
    const action = mixer.clipAction(clip);
    action.setLoop(spec.loop ? THREE.LoopRepeat : THREE.LoopOnce, spec.loop ? Infinity : 1);
    action.clampWhenFinished = !spec.loop;
    action.timeScale = spec.timeScale;

    actions.set(spec.id, action);
    durations[spec.id] = clip.duration / Math.abs(spec.timeScale);
  }

  let activeAnim: KaelAnimId = 'idle';
  const idleAction = actions.get('idle');
  if (idleAction) {
    idleAction.play();
  }

  const playAnimation = (
    id: KaelAnimId,
    fadeDuration = 0.14,
    forceRestart = false,
  ) => {
    const nextAction = actions.get(id);
    if (!nextAction) return;
    if (id === activeAnim && !forceRestart && nextAction.isRunning()) return;

    const prevAction = actions.get(activeAnim);
    const timeScale = KAEL_ANIM_MAP[id].timeScale;
    nextAction.enabled = true;
    nextAction.reset();
    nextAction.setEffectiveTimeScale(timeScale);
    if (timeScale < 0) {
      // Play reverse clips (e.g. draw from Sheath Sword 1.fbx) from end to start
      nextAction.time = nextAction.getClip().duration;
    }
    nextAction.setEffectiveWeight(1);
    nextAction.play();

    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeDuration, false);
    }

    activeAnim = id;
  };

  let currentGroundOffsetY = 0;
  let hasInitialGroundSnap = false;
  const _footPosL = new THREE.Vector3();
  const _footPosR = new THREE.Vector3();
  const _handPosW = new THREE.Vector3();
  const _handQuatW = new THREE.Quaternion();
  const _mouthPosW = new THREE.Vector3();
  const _mouthQuatW = new THREE.Quaternion();
  const _weaponPosW = new THREE.Vector3();
  const _weaponQuatW = new THREE.Quaternion();
  const _hipTargetPos = new THREE.Vector3();
  const _hipTargetQuat = new THREE.Quaternion();
  const _bladeDirW = new THREE.Vector3();
  const _bladeBaseW = new THREE.Vector3();
  const _pelvisQuatW = new THREE.Quaternion();
  const _restHipPosW = new THREE.Vector3();
  const _restHipQuatW = new THREE.Quaternion();
  const _restDirW = new THREE.Vector3();
  const _restMouthOffsetW = new THREE.Vector3();
  const _restMouthPosW = new THREE.Vector3();
  const _alignSwingQ = new THREE.Quaternion();
  const _scabAlignQuatW = new THREE.Quaternion();
  const _targetBladePtW = new THREE.Vector3();
  const _mouthAlignedOffsetW = new THREE.Vector3();
  const _desiredHipOriginW = new THREE.Vector3();
  const _desiredLocalPos = new THREE.Vector3();
  const _desiredLocalDelta = new THREE.Vector3();
  const _invPelvisMat = new THREE.Matrix4();
  const _invModelMat = new THREE.Matrix4();
  const _localMat = new THREE.Matrix4();
  const _localScale = new THREE.Vector3();

  const SOLE_OFFSET_WORLD = 0.015 * baseScale;
  const SCABBARD_MOUTH_Y_IN_MOUNT = -0.17 + 0.112;

  const smoothstep = (edge0: number, edge1: number, x: number) => {
    const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  const update = (dt: number, params?: KaelUpdateParams) => {
    const activeAction = actions.get(activeAnim);
    if (
      activeAction &&
      params &&
      (activeAnim === 'walkArmed' ||
        activeAnim === 'runArmed' ||
        activeAnim === 'walkUnarmed' ||
        activeAnim === 'runUnarmed')
    ) {
      const baseRate = KAEL_ANIM_MAP[activeAnim].timeScale;
      const syncMult = Math.max(0.5, Math.min(1.25, params.strideSpeedRatio));
      activeAction.setEffectiveTimeScale(baseRate * syncMult);
    }

    // Lock sheath/draw clip frame directly to sheatheProgress so hands & scabbard never drift
    const sheatheProgress = params?.sheatheProgress ?? 0;
    if (
      activeAction &&
      params &&
      (activeAnim === 'sheath' || activeAnim === 'draw')
    ) {
      activeAction.setEffectiveTimeScale(0);
      activeAction.time =
        THREE.MathUtils.clamp(sheatheProgress, 0, 1) * activeAction.getClip().duration;
    }

    mixer.update(dt);

    // Subtle landing knee-absorb compression
    const compress = params?.landingCompression ?? 0;
    model.scale.set(
      baseScale * (1 + compress * 0.035),
      baseScale * (1 - compress * 0.06),
      baseScale * (1 + compress * 0.035),
    );

    // Measure foot-ball world positions and ground soles cleanly
    model.position.y = currentGroundOffsetY;
    group.updateMatrixWorld(true);

    if (ballLBone && ballRBone) {
      (ballLBone as THREE.Object3D).getWorldPosition(_footPosL);
      (ballRBone as THREE.Object3D).getWorldPosition(_footPosR);

      if (!params || params.grounded) {
        const groupY = group.position.y;
        const lowestSoleWorldY = Math.min(_footPosL.y, _footPosR.y) - SOLE_OFFSET_WORLD;
        const desiredOffset = THREE.MathUtils.clamp(
          groupY - (lowestSoleWorldY - currentGroundOffsetY),
          -0.55,
          0.35,
        );

        if (!hasInitialGroundSnap) {
          currentGroundOffsetY = desiredOffset;
          hasInitialGroundSnap = true;
        } else {
          const groundAlpha = 1 - Math.exp(-22 * Math.min(dt, 0.1));
          currentGroundOffsetY += (desiredOffset - currentGroundOffsetY) * groundAlpha;
        }
        model.position.y = currentGroundOffsetY;
        group.updateMatrixWorld(true);

        (ballLBone as THREE.Object3D).getWorldPosition(_footPosL);
        (ballRBone as THREE.Object3D).getWorldPosition(_footPosR);
      }

      const updateFootShadow = (
        footWorld: THREE.Vector3,
        shadow: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial },
      ) => {
        const groundYAtFoot = params
          ? params.sampleGroundY(footWorld.x, footWorld.z)
          : group.position.y;
        const heightOffGround = Math.max(0, footWorld.y - SOLE_OFFSET_WORLD - groundYAtFoot);
        const fade = Math.max(0.08, 1 - heightOffGround * 1.45);
        shadow.mesh.position.set(
          footWorld.x - group.position.x,
          groundYAtFoot - group.position.y + 0.018,
          footWorld.z - group.position.z,
        );
        shadow.mesh.scale.setScalar(0.85 + Math.min(0.45, heightOffGround * 0.35));
        shadow.mat.opacity = 0.68 * fade;
      };

      updateFootShadow(_footPosL, leftFootShadow);
      updateFootShadow(_footPosR, rightFootShadow);
    }

    // Dynamic scabbard blade-tip alignment + clean entry/exit + return to hip rest pose
    if (activeWeaponBundle) {
      const wg = activeWeaponBundle.weaponGroup;
      const preferredHandSocket = handRGripSocket;

      const catchWeight =
        sheatheProgress > 0.34 && sheatheProgress < 0.94
          ? smoothstep(0.34, 0.5, sheatheProgress) *
            (1 - smoothstep(0.76, 0.94, sheatheProgress))
          : 0;

      _hipTargetPos.copy(HIP_REST_POS);
      _hipTargetQuat.copy(HIP_REST_QUAT);

      if (catchWeight > 0.001 && pelvisBone) {
        const pelvisObj = pelvisBone as THREE.Object3D;
        pelvisObj.updateMatrixWorld(true);
        pelvisObj.getWorldQuaternion(_pelvisQuatW);

        preferredHandSocket.getWorldPosition(_handPosW);
        preferredHandSocket.getWorldQuaternion(_handQuatW);
        _bladeDirW.set(0, 1, 0).applyQuaternion(_handQuatW).normalize();
        const bladeLenW = activeWeaponBundle.bladeLength * baseScale;
        _bladeBaseW.copy(_handPosW).addScaledVector(_bladeDirW, 0.112 * baseScale);

        _restHipPosW.copy(HIP_REST_POS).applyMatrix4(pelvisObj.matrixWorld);
        _restHipQuatW.copy(_pelvisQuatW).multiply(HIP_REST_QUAT);
        _restDirW.set(0, 1, 0).applyQuaternion(_restHipQuatW).normalize();
        _restMouthOffsetW
          .set(0, SCABBARD_MOUTH_Y_IN_MOUNT * baseScale, 0)
          .applyQuaternion(_restHipQuatW);
        _restMouthPosW.copy(_restHipPosW).add(_restMouthOffsetW);

        // Coaxial rotation aligning scabbard axis directly to incoming blade vector
        _alignSwingQ.setFromUnitVectors(_restDirW, _bladeDirW);
        _scabAlignQuatW.copy(_alignSwingQ).multiply(_restHipQuatW).normalize();
        const _desiredLocalQuat = _pelvisQuatW.clone().invert().multiply(_scabAlignQuatW).normalize();
        if (HIP_REST_QUAT.dot(_desiredLocalQuat) < 0) {
          _desiredLocalQuat.set(
            -_desiredLocalQuat.x,
            -_desiredLocalQuat.y,
            -_desiredLocalQuat.z,
            -_desiredLocalQuat.w,
          );
        }
        _hipTargetQuat.copy(HIP_REST_QUAT).slerp(_desiredLocalQuat, catchWeight).normalize();

        // Project scabbard mouth onto blade line, starting near the blade tip so it meets & guides it in
        const projS = THREE.MathUtils.clamp(
          _targetBladePtW.copy(_restMouthPosW).sub(_bladeBaseW).dot(_bladeDirW),
          0,
          bladeLenW,
        );
        const tipBiasT = smoothstep(0.38, 0.56, sheatheProgress);
        const targetS = THREE.MathUtils.lerp(bladeLenW * 0.85, projS, tipBiasT);
        _targetBladePtW.copy(_bladeBaseW).addScaledVector(_bladeDirW, targetS);

        _mouthAlignedOffsetW
          .set(0, SCABBARD_MOUTH_Y_IN_MOUNT * baseScale, 0)
          .applyQuaternion(_pelvisQuatW.clone().multiply(_hipTargetQuat));
        _desiredHipOriginW.copy(_targetBladePtW).sub(_mouthAlignedOffsetW);

        _invPelvisMat.copy(pelvisObj.matrixWorld).invert();
        _desiredLocalPos.copy(_desiredHipOriginW).applyMatrix4(_invPelvisMat);
        _desiredLocalDelta.copy(_desiredLocalPos).sub(HIP_REST_POS);
        const maxHipAdjust = 0.135;
        if (_desiredLocalDelta.length() > maxHipAdjust) {
          _desiredLocalDelta.setLength(maxHipAdjust);
        }
        _hipTargetPos.copy(HIP_REST_POS).addScaledVector(_desiredLocalDelta, catchWeight);
      }

      const scabAlpha = 1 - Math.exp(-22 * Math.min(dt, 0.05));
      scabbardHipMount.position.lerp(_hipTargetPos, scabAlpha);
      scabbardHipMount.quaternion.slerp(_hipTargetQuat, scabAlpha).normalize();
      scabbardHipMount.updateMatrixWorld(true);

      if (sheatheProgress <= 0.7) {
        // Keep katana anchored in Kael's right hand while sliding straight into aligned scabbard
        if (wg.parent !== preferredHandSocket) {
          preferredHandSocket.add(wg);
          wg.position.set(0, 0, 0);
          wg.quaternion.identity();
          wg.scale.setScalar(1);
        }
        currentMountTarget = 'handR';
      } else if (sheatheProgress >= 0.78) {
        // Seated cleanly inside waist scabbard while hand releases hilt & scabbard returns to rest
        if (wg.parent !== scabbardDockedSocket) {
          scabbardDockedSocket.add(wg);
          wg.position.set(0, 0, 0);
          wg.quaternion.identity();
          wg.scale.setScalar(1);
        }
        currentMountTarget = 'scabbard';
      } else {
        // Gentle final handoff from right palm into docked socket (0.70..0.78)
        if (wg.parent !== model) {
          model.add(wg);
          wg.scale.setScalar(1);
        }
        currentMountTarget = 'transition';

        preferredHandSocket.getWorldPosition(_handPosW);
        preferredHandSocket.getWorldQuaternion(_handQuatW);
        scabbardDockedSocket.getWorldPosition(_mouthPosW);
        scabbardDockedSocket.getWorldQuaternion(_mouthQuatW);

        const alignT = smoothstep(0.7, 0.78, sheatheProgress);
        _weaponPosW.lerpVectors(_handPosW, _mouthPosW, alignT);
        _weaponQuatW.copy(_handQuatW).slerp(_mouthQuatW, alignT);

        _invModelMat.copy(model.matrixWorld).invert();
        _localMat.compose(_weaponPosW, _weaponQuatW, _localScale.set(baseScale, baseScale, baseScale));
        _localMat.premultiply(_invModelMat);
        _localMat.decompose(wg.position, wg.quaternion, _localScale);
        wg.scale.setScalar(1);
      }
    }

    const airHeight = params?.heightAboveGround ?? 0;
    const bodyFade = Math.max(0.18, 1 - airHeight * 0.45);
    bodyShadow.mesh.position.y = -airHeight + 0.014;
    bodyShadow.mesh.scale.setScalar(1 + Math.min(0.4, airHeight * 0.25));
    bodyShadow.mat.opacity = 0.34 * bodyFade;
  };

  const getBladeWorldSegment = (
    outBaseW: THREE.Vector3,
    outTipW: THREE.Vector3,
  ): boolean => {
    if (!activeWeaponBundle) return false;
    activeWeaponBundle.weaponGroup.updateMatrixWorld(true);
    outBaseW.set(0, 0.112, 0).applyMatrix4(activeWeaponBundle.weaponGroup.matrixWorld);
    outTipW
      .set(0, 0.112 + activeWeaponBundle.bladeLength, 0)
      .applyMatrix4(activeWeaponBundle.weaponGroup.matrixWorld);
    return currentMountTarget !== 'scabbard';
  };

  return {
    group,
    model,
    mixer,
    durations,
    getActiveAnim: () => activeAnim,
    getWeaponId: () => currentWeaponId,
    setWeapon: (weaponId: KaelWeaponId) => {
      if (weaponId === currentWeaponId) return;
      attachWeaponBundle(weaponId);
    },
    getBladeWorldSegment,
    playAnimation,
    update,
    dispose: () => {
      mixer.stopAllAction();
      activeWeaponBundle?.dispose();
      disposables.forEach((d) => d.dispose());
      model.traverse((child) => {
        const m = child as THREE.Mesh;
        if (m.isMesh) {
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
    },
  };
}
