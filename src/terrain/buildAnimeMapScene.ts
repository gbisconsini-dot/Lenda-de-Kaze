import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  KaelAnimId,
  KaelCooldowns,
  KaelInputState,
  KaelLocomotionState,
  KaelSkillSlotId,
  KaelWeaponState,
  createInitialCooldowns,
  createInitialKaelState,
  stepKaelLocomotion,
} from '../kael/kaelConfig';
import { KaelWeaponId } from '../kael/weaponCatalog';
import {
  LoadedKaelCharacter,
  loadKaelCharacter,
} from '../kael/loadKaelCharacter';
import {
  RockVariantPair,
  createContactShadowTexture,
  createFlowerGeometries,
  createGrassTuftGeometry,
  createPebbleGeometry,
  createRockVariantGeometries,
  createTerrainGeometry,
} from './animeGeometries';
import {
  WindShaderUniforms,
  applyAnimeToonEnhancement,
  createAnimeSkyMaterial,
  createAnimeTextureBundle,
} from './animeMaterials';
import {
  FlowerColorKind,
  RockClusterPlacement,
  ScatterData,
  generateScatterPlacements,
  groundHeightAt,
  waterSurfaceAt,
} from './heightfield';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  LIGHTING_PRESETS,
  LightingPresetId,
} from './lightingPresets';
import {
  SKILL_HIT_PROFILES,
  createDestructibleRocksManager,
} from './destructibleRocks';
import { createKaelVfxSystem } from '../vfx/kaelVfxSystem';
import { AnimeEnemySystem, createAnimeEnemySystem } from './animeEnemies';
import { AnimeWaterSystem, createAnimeWaterSystem } from './animeWater';
import { AnimeScenerySystem, createAnimeScenerySystem } from './animeScenery';

export interface MapStats {
  seed: number;
  grassTufts: number;
  flowers: number;
  rocks: number;
  monsters: number;
}

export interface KaelHudSnapshot {
  activeAnim: KaelAnimId;
  activeSkill: KaelSkillSlotId | null;
  comboStage: 0 | 1 | 2;
  weaponId: KaelWeaponId;
  weaponState: KaelWeaponState;
  cooldowns: KaelCooldowns;
}

export interface AnimeMapCallbacks {
  onWebGLUnavailable?: () => void;
  onKaelLoaded?: () => void;
  onKaelLoadError?: () => void;
  onKaelHudChange?: (hud: KaelHudSnapshot) => void;
  onPlayerHealthChange?: (health: number) => void;
}

export interface AnimeMapController {
  regenerate: (newSeed: number) => MapStats;
  setLighting: (preset: LightingPresetId) => void;
  setCameraPreset: (preset: CameraPresetId) => void;
  triggerKaelSkill: (skillId: KaelSkillSlotId) => void;
  toggleKaelSheathe: () => void;
  setKaelWeapon: (weaponId: KaelWeaponId) => void;
  triggerKaelIdle: () => void;
  dispose: () => void;
}

const FLOWER_COLORS: Record<FlowerColorKind, string[]> = {
  sakura: ['#ff8fb8', '#ffa6c9', '#ff7aa8'],
  sunny: ['#ffd94a', '#ffe36e', '#ffcb2e'],
  periwinkle: ['#88b4ff', '#9ec5ff', '#7ca7fa'],
  cream: ['#fff8ea', '#fffdf5', '#ffefd4'],
  coral: ['#ff946e', '#ffa482', '#ff7f59'],
};

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _camForward = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function mountAnimeMapScene(
  container: HTMLElement,
  initialSeed: number,
  initialLighting: LightingPresetId,
  callbacks: AnimeMapCallbacks = {},
): { controller: AnimeMapController; initialStats: MapStats } | null {
  const isSoftwareGl = detectSoftwareWebGL();

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
  } catch {
    callbacks.onWebGLUnavailable?.();
    return null;
  }

  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  renderer.setSize(width, height);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const initialPreset = LIGHTING_PRESETS[initialLighting];
  scene.background = new THREE.Color(initialPreset.fogColor);
  scene.fog = new THREE.FogExp2(initialPreset.fogColor, initialPreset.fogDensity);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 240);
  const initialCam = CAMERA_PRESETS.overview;
  camera.position.set(...initialCam.position);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...initialCam.target);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.minDistance = 2;
  controls.maxDistance = 100;
  controls.enableRotate = true;
  controls.rotateSpeed = 0.78;
  controls.enableZoom = true;
  controls.zoomSpeed = 1.1;
  controls.minPolarAngle = 0.18;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.enablePan = false;
  controls.mouseButtons = {
    LEFT: THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: THREE.MOUSE.ROTATE,
  };
  controls.update();

  // Soft 3-point anime lighting rig
  const hemiLight = new THREE.HemisphereLight(
    initialPreset.hemiSky,
    initialPreset.hemiGround,
    initialPreset.hemiIntensity,
  );
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(
    initialPreset.sunColor,
    initialPreset.sunIntensity,
  );
  sunLight.position.set(...initialPreset.sunPosition);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 90;
  sunLight.shadow.camera.left = -30;
  sunLight.shadow.camera.right = 30;
  sunLight.shadow.camera.top = 30;
  sunLight.shadow.camera.bottom = -30;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight);

  const fillLight = new THREE.DirectionalLight(
    initialPreset.fillColor,
    initialPreset.fillIntensity,
  );
  fillLight.position.set(-20, 14, 18);
  scene.add(fillLight);

  // Sky dome
  const skyGeo = new THREE.SphereGeometry(140, 32, 20);
  const { material: skyMat, uniforms: skyUniforms } = createAnimeSkyMaterial();
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyDome);

  // Textures & shared cel-shading uniforms
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const textures = createAnimeTextureBundle(maxAnisotropy);
  const contactShadowTex = createContactShadowTexture();

  const sharedWindUniforms: WindShaderUniforms = {
    uTime: { value: 0 },
    uRimColor: { value: new THREE.Color(initialPreset.rimColor) },
    uRimStrength: { value: initialPreset.rimStrength },
  };

  // Materials
  const terrainMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: textures.grassMap,
    gradientMap: textures.gradientMap,
    vertexColors: true,
  });
  applyAnimeToonEnhancement(terrainMat, sharedWindUniforms, {
    windStrength: 0,
    rimMultiplier: 0.4,
  });

  const tuftMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: textures.bladeMap,
    gradientMap: textures.gradientMap,
    side: THREE.DoubleSide,
  });
  applyAnimeToonEnhancement(tuftMat, sharedWindUniforms, {
    windStrength: 0.12,
    rimMultiplier: 0.75,
  });

  const flowerStemMat = new THREE.MeshToonMaterial({
    color: 0x57c454,
    gradientMap: textures.gradientMap,
    side: THREE.DoubleSide,
  });
  applyAnimeToonEnhancement(flowerStemMat, sharedWindUniforms, {
    windStrength: 0.14,
    rimMultiplier: 0.5,
  });

  const flowerPetalMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    gradientMap: textures.gradientMap,
    side: THREE.DoubleSide,
  });
  applyAnimeToonEnhancement(flowerPetalMat, sharedWindUniforms, {
    windStrength: 0.14,
    rimMultiplier: 0.8,
  });

  const flowerCenterMat = new THREE.MeshToonMaterial({
    color: 0xffd23f,
    gradientMap: textures.gradientMap,
  });
  applyAnimeToonEnhancement(flowerCenterMat, sharedWindUniforms, {
    windStrength: 0.14,
    rimMultiplier: 0.4,
  });

  const rockMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    map: textures.rockMap,
    gradientMap: textures.gradientMap,
  });
  applyAnimeToonEnhancement(rockMat, sharedWindUniforms, {
    windStrength: 0,
    rimMultiplier: 1.0,
  });

  const rockOutlineMat = new THREE.MeshBasicMaterial({
    color: 0x3b445e,
    side: THREE.BackSide,
  });

  const pebbleMat = new THREE.MeshToonMaterial({
    color: 0xaab4cc,
    gradientMap: textures.gradientMap,
  });

  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.65,
  });

  const grassTuftGeo = createGrassTuftGeometry();
  const flowerGeos = createFlowerGeometries();
  const pebbleGeo = createPebbleGeometry();
  const contactDiscGeo = new THREE.CircleGeometry(1, 16);
  contactDiscGeo.rotateX(-Math.PI / 2);

  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const vfxGroup = new THREE.Group();
  vfxGroup.name = 'SceneImpactDebris';
  scene.add(vfxGroup);

  const destructibleRocks = createDestructibleRocksManager({
    worldGroup,
    vfxGroup,
    rockMat,
    rockOutlineMat,
    contactDiscGeo,
    contactShadowMat,
    isSoftwareGl,
  });
  const vfxSystem = createKaelVfxSystem(scene);

  let currentSeed = initialSeed;
  let currentTerrainGeo: THREE.BufferGeometry | null = null;
  let currentRockGeos: RockVariantPair[] = [];
  let waterSystem: AnimeWaterSystem | null = null;
  let enemySystem: AnimeEnemySystem | null = null;

  // Landmark village/ruins and seed-driven natural scenery persist across world rebuilds.
  const scenerySystem: AnimeScenerySystem = createAnimeScenerySystem(scene, initialSeed, {
    isSoftwareGl,
  });

  const sampleWalkableGround = (x: number, z: number) =>
    waterSurfaceAt(x, z) ?? groundHeightAt(x, z, currentSeed);

  const clearWorldGroup = () => {
    enemySystem?.dispose();
    enemySystem = null;
    waterSystem?.dispose();
    waterSystem = null;
    while (worldGroup.children.length > 0) {
      const child = worldGroup.children[0];
      worldGroup.remove(child);
    }
    currentTerrainGeo?.dispose();
    currentTerrainGeo = null;
    currentRockGeos.forEach((pair) => {
      pair.meshGeo.dispose();
      pair.outlineGeo.dispose();
    });
    currentRockGeos = [];
  };

  const buildWorldForSeed = (seed: number): MapStats => {
    clearWorldGroup();
    currentSeed = seed;

    currentTerrainGeo = createTerrainGeometry(seed);
    const terrainMesh = new THREE.Mesh(currentTerrainGeo, terrainMat);
    terrainMesh.receiveShadow = !isSoftwareGl;
    terrainMesh.castShadow = false;
    worldGroup.add(terrainMesh);

    const scatter: ScatterData = generateScatterPlacements(seed);

    if (scatter.grassTufts.length > 0) {
      const tuftMesh = new THREE.InstancedMesh(
        grassTuftGeo,
        tuftMat,
        scatter.grassTufts.length,
      );
      tuftMesh.castShadow = false;
      tuftMesh.receiveShadow = !isSoftwareGl;

      scatter.grassTufts.forEach((tuft, idx) => {
        _dummy.position.set(tuft.x, tuft.y - 0.02, tuft.z);
        _dummy.rotation.set(tuft.tiltX, tuft.rotationY, tuft.tiltZ);
        _dummy.scale.setScalar(tuft.scale);
        _dummy.updateMatrix();
        tuftMesh.setMatrixAt(idx, _dummy.matrix);

        _color.setHSL(0.28 + tuft.hueShift * 0.25, 0.22, 0.94 + tuft.hueShift * 0.35);
        tuftMesh.setColorAt(idx, _color);
      });

      tuftMesh.instanceMatrix.needsUpdate = true;
      if (tuftMesh.instanceColor) tuftMesh.instanceColor.needsUpdate = true;
      tuftMesh.computeBoundingSphere();
      worldGroup.add(tuftMesh);
    }

    if (scatter.flowers.length > 0) {
      const count = scatter.flowers.length;
      const stemInst = new THREE.InstancedMesh(flowerGeos.stemGeo, flowerStemMat, count);
      const petalInst = new THREE.InstancedMesh(flowerGeos.petalsGeo, flowerPetalMat, count);
      const centerInst = new THREE.InstancedMesh(
        flowerGeos.centerGeo,
        flowerCenterMat,
        count,
      );

      scatter.flowers.forEach((flower, idx) => {
        _dummy.position.set(flower.x, flower.y - 0.01, flower.z);
        _dummy.rotation.set(flower.tiltX, flower.rotationY, flower.tiltZ);
        _dummy.scale.setScalar(flower.scale);
        _dummy.updateMatrix();

        stemInst.setMatrixAt(idx, _dummy.matrix);
        petalInst.setMatrixAt(idx, _dummy.matrix);
        centerInst.setMatrixAt(idx, _dummy.matrix);

        const palette = FLOWER_COLORS[flower.colorKind];
        const hex = palette[idx % palette.length];
        _color.set(hex);
        petalInst.setColorAt(idx, _color);
      });

      stemInst.instanceMatrix.needsUpdate = true;
      petalInst.instanceMatrix.needsUpdate = true;
      centerInst.instanceMatrix.needsUpdate = true;
      if (petalInst.instanceColor) petalInst.instanceColor.needsUpdate = true;

      stemInst.computeBoundingSphere();
      petalInst.computeBoundingSphere();
      centerInst.computeBoundingSphere();

      worldGroup.add(stemInst, petalInst, centerInst);
    }

    currentRockGeos = createRockVariantGeometries(seed);
    destructibleRocks.populate(scatter.rocks, currentRockGeos, seed);

    if (scatter.pebbles.length > 0) {
      const pebbleInst = new THREE.InstancedMesh(
        pebbleGeo,
        pebbleMat,
        scatter.pebbles.length,
      );
      pebbleInst.receiveShadow = !isSoftwareGl;
      scatter.pebbles.forEach((peb, idx) => {
        _dummy.position.set(peb.x, peb.y - 0.02, peb.z);
        _dummy.rotation.set(0, peb.rotationY, peb.rotationZ);
        _dummy.scale.setScalar(peb.scale);
        _dummy.updateMatrix();
        pebbleInst.setMatrixAt(idx, _dummy.matrix);
      });
      pebbleInst.instanceMatrix.needsUpdate = true;
      pebbleInst.computeBoundingSphere();
      worldGroup.add(pebbleInst);
    }

    waterSystem = createAnimeWaterSystem(worldGroup, skyUniforms, seed);
    scenerySystem.setSeed(seed);
    enemySystem = createAnimeEnemySystem(
      worldGroup,
      seed,
      scatter.rocks,
      () => [
        ...destructibleRocks.getActivePlacements(),
        ...scenerySystem.getCollisionPlacements(),
      ],
    );

    return {
      seed,
      grassTufts: scatter.grassTufts.length,
      flowers: scatter.flowers.length,
      rocks: scatter.rocks.length,
      monsters: enemySystem.getCount(),
    };
  };

  const initialStats = buildWorldForSeed(initialSeed);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // Kael character state & keyboard input tracking
  let disposed = false;
  let kael: LoadedKaelCharacter | null = null;
  let kaelState: KaelLocomotionState = createInitialKaelState(
    groundHeightAt(0, 0, initialSeed),
  );
  let playerHealth = 100;
  let playerHitCooldown = 0;
  let knockoutTimer = 0;
  let wasInWater = false;
  let lastReportedAnim: KaelAnimId = 'idle';
  let lastReportedSkill: KaelSkillSlotId | null = null;
  let lastReportedCombo: 0 | 1 | 2 = 0;
  let lastReportedWeaponState: KaelWeaponState = 'drawn';
  let lastReportedWeaponId: KaelWeaponId = 'celadonKatana';
  let lastCooldownSyncMs = 0;
  let hadActiveCooldowns = false;

  const pressedKeys = new Set<string>();
  let jumpQueued = false;
  let sheatheToggleQueued = false;
  let skillQueued: KaelSkillSlotId | null = null;

  // Quick left-click on canvas triggers basic attack without interfering with click-drag camera orbit
  let leftPointerDown = false;
  let pointerDownX = 0;
  let pointerDownY = 0;

  const onCanvasPointerDown = (e: PointerEvent) => {
    if (e.button === 0) {
      leftPointerDown = true;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    }
  };

  const onCanvasPointerUp = (e: PointerEvent) => {
    if (e.button === 0 && leftPointerDown) {
      leftPointerDown = false;
      const movedDist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (movedDist < 6 && playerHealth > 0) {
        skillQueued = 'basicCombo';
      }
    }
  };

  const onCanvasPointerCancel = () => {
    leftPointerDown = false;
  };

  renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
  renderer.domElement.addEventListener('pointerup', onCanvasPointerUp);
  renderer.domElement.addEventListener('pointercancel', onCanvasPointerCancel);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat || playerHealth <= 0) return;
    pressedKeys.add(e.code);
    if (e.code === 'Space') {
      jumpQueued = true;
    } else if (e.code === 'KeyQ') {
      sheatheToggleQueued = true;
    } else if (e.code === 'KeyJ' || e.code === 'KeyE') {
      skillQueued = 'basicCombo';
    } else if (e.code === 'Digit1' || e.code === 'Numpad1') {
      skillQueued = 'dash';
    } else if (e.code === 'Digit2' || e.code === 'Numpad2') {
      skillQueued = 'attack';
    } else if (e.code === 'Digit3' || e.code === 'Numpad3') {
      skillQueued = 'regularCombo';
    } else if (e.code === 'Digit4' || e.code === 'Numpad4') {
      skillQueued = 'heavyCombo';
    } else if (e.code === 'Digit5' || e.code === 'Numpad5') {
      skillQueued = 'feralSlash';
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    pressedKeys.delete(e.code);
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  let kaelReadyNotified = false;

  loadKaelCharacter({
    gradientMap: textures.gradientMap,
    contactShadowTex,
    sharedUniforms: sharedWindUniforms,
    isSoftwareGl,
  })
    .then((loaded) => {
      if (disposed) {
        loaded.dispose();
        return;
      }
      kael = loaded;
      kael.group.position.set(kaelState.x, kaelState.y, kaelState.z);
      kael.group.rotation.y = kaelState.yaw;
      scene.add(kael.group);
      // Scenery is heavy (some uploaded GLBs are 14-21 MB); only start streaming it once
      // Kael is already on screen so the player never waits on the world to appear.
      window.setTimeout(() => scenerySystem.start(), 350);
    })
    .catch((err) => {
      console.error('Failed to load Kael character:', err);
      callbacks.onKaelLoadError?.();
      window.setTimeout(() => scenerySystem.start(), 350);
    });

  // Smooth lighting & camera transition targets
  let activeLightingTarget = initialPreset;
  let cameraTransitionActive = false;
  let desiredCamPos = new THREE.Vector3(...initialCam.position);
  let desiredCamTarget = new THREE.Vector3(...initialCam.target);

  const onControlsStart = () => {
    cameraTransitionActive = false;
  };
  controls.addEventListener('start', onControlsStart);

  const onContextLost = (e: Event) => {
    e.preventDefault();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);

  let frameId = 0;
  const startTimeMs = performance.now();
  let lastTimeMs = startTimeMs;

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  const applyLightingLerp = (dt: number) => {
    const dampAlpha = 1 - Math.exp(-4.5 * dt);
    const p = activeLightingTarget;

    _color.set(p.skyTop);
    skyUniforms.uTopColor.value.lerp(_color, dampAlpha);
    _color.set(p.skyMid);
    skyUniforms.uMidColor.value.lerp(_color, dampAlpha);
    _color.set(p.skyHorizon);
    skyUniforms.uHorizonColor.value.lerp(_color, dampAlpha);
    _color.set(p.cloudColor);
    skyUniforms.uCloudColor.value.lerp(_color, dampAlpha);
    skyUniforms.uNightAmount.value = THREE.MathUtils.lerp(
      skyUniforms.uNightAmount.value,
      p.nightAmount,
      dampAlpha,
    );

    _color.set(p.fogColor);
    if (scene.background instanceof THREE.Color) {
      scene.background.lerp(_color, dampAlpha);
    }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.lerp(_color, dampAlpha);
      scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, p.fogDensity, dampAlpha);
    }

    _color.set(p.sunColor);
    skyUniforms.uSunGlowColor.value.lerp(_color, dampAlpha);
    sunLight.color.lerp(_color, dampAlpha);
    sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, p.sunIntensity, dampAlpha);
    _targetPos.set(...p.sunPosition);
    sunLight.position.lerp(_targetPos, dampAlpha);
    skyUniforms.uSunDir.value.copy(sunLight.position).normalize();

    _color.set(p.hemiSky);
    hemiLight.color.lerp(_color, dampAlpha);
    _color.set(p.hemiGround);
    hemiLight.groundColor.lerp(_color, dampAlpha);
    hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, p.hemiIntensity, dampAlpha);

    _color.set(p.fillColor);
    fillLight.color.lerp(_color, dampAlpha);
    fillLight.intensity = THREE.MathUtils.lerp(fillLight.intensity, p.fillIntensity, dampAlpha);

    _color.set(p.rimColor);
    sharedWindUniforms.uRimColor.value.lerp(_color, dampAlpha);
    sharedWindUniforms.uRimStrength.value = THREE.MathUtils.lerp(
      sharedWindUniforms.uRimStrength.value,
      p.rimStrength,
      dampAlpha,
    );
  };

  const readKaelInput = (): KaelInputState => {
    const forward =
      (pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp') ? 1 : 0) -
      (pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown') ? 1 : 0);
    const right =
      (pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight') ? 1 : 0) -
      (pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft') ? 1 : 0);
    const sprint =
      pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight');

    const input: KaelInputState = {
      forward,
      right,
      sprint,
      jumpPressed: jumpQueued,
      sheatheTogglePressed: sheatheToggleQueued,
      skillTriggered: skillQueued,
    };
    jumpQueued = false;
    sheatheToggleQueued = false;
    skillQueued = null;
    return input;
  };

  const emitHudSnapshot = (force = false, nowMs = performance.now()) => {
    const anyCooldown = Object.values(kaelState.cooldowns).some((c) => c > 0.005);
    const stateChanged =
      kaelState.activeAnim !== lastReportedAnim ||
      kaelState.activeSkill !== lastReportedSkill ||
      kaelState.comboStage !== lastReportedCombo ||
      kaelState.weaponState !== lastReportedWeaponState ||
      kaelState.weaponId !== lastReportedWeaponId ||
      anyCooldown !== hadActiveCooldowns;

    if (force || stateChanged || (anyCooldown && nowMs - lastCooldownSyncMs >= 80)) {
      lastReportedAnim = kaelState.activeAnim;
      lastReportedSkill = kaelState.activeSkill;
      lastReportedCombo = kaelState.comboStage;
      lastReportedWeaponState = kaelState.weaponState;
      lastReportedWeaponId = kaelState.weaponId;
      hadActiveCooldowns = anyCooldown;
      lastCooldownSyncMs = nowMs;
      callbacks.onKaelHudChange?.({
        activeAnim: kaelState.activeAnim,
        activeSkill: kaelState.activeSkill,
        comboStage: kaelState.comboStage,
        weaponId: kaelState.weaponId,
        weaponState: kaelState.weaponState,
        cooldowns: { ...kaelState.cooldowns },
      });
    }
  };

  const SKILL_VFX_TIMES: Partial<Record<KaelAnimId, number[]>> = {
    comboA: [0.08],
    comboB: [0.08],
    comboC: [0.1],
    dash: [0.06, 0.26],
    attack: [0.08],
    regularCombo: [0.08, 0.34, 0.62],
    heavyCombo: [0.08, 0.42],
    feralSlash: [0.09],
  };

  const firedHitPulses = new Set<number>();
  const firedVfxPulses = new Set<number>();
  const _bladeBaseW = new THREE.Vector3();
  const _bladeTipW = new THREE.Vector3();

  const tick = () => {
    if (disposed) return;

    const nowMs = performance.now();
    const dt = Math.min((nowMs - lastTimeMs) / 1000, 0.05);
    const elapsed = (nowMs - startTimeMs) / 1000;
    lastTimeMs = nowMs;

    sharedWindUniforms.uTime.value = elapsed;
    skyUniforms.uTime.value = elapsed;

    applyLightingLerp(dt);
    playerHitCooldown = Math.max(0, playerHitCooldown - dt);

    if (playerHealth <= 0) {
      knockoutTimer -= dt;
      if (knockoutTimer <= 0) {
        const spawnY = sampleWalkableGround(0, 0);
        const shiftX = -kaelState.x;
        const shiftY = spawnY - kaelState.y;
        const shiftZ = -kaelState.z;
        kaelState = createInitialKaelState(spawnY);
        kael?.group.position.set(0, spawnY, 0);
        camera.position.add(new THREE.Vector3(shiftX, shiftY, shiftZ));
        controls.target.add(new THREE.Vector3(shiftX, shiftY, shiftZ));
        desiredCamPos.add(new THREE.Vector3(shiftX, shiftY, shiftZ));
        desiredCamTarget.add(new THREE.Vector3(shiftX, shiftY, shiftZ));
        cameraTransitionActive = false;
        enemySystem?.resetAggro();
        playerHealth = 100;
        callbacks.onPlayerHealthChange?.(playerHealth);
        knockoutTimer = 0;
      }
    }

    if (kael) {
      const input: KaelInputState = playerHealth > 0
        ? readKaelInput()
        : {
            forward: 0,
            right: 0,
            sprint: false,
            jumpPressed: false,
            sheatheTogglePressed: false,
            skillTriggered: null,
          };
      camera.getWorldDirection(_camForward);
      const camYaw = Math.atan2(-_camForward.x, -_camForward.z);

      const prevX = kaelState.x;
      const prevY = kaelState.y;
      const prevZ = kaelState.z;
      const prevOneShot = kaelState.oneShotAnim;
      const prevOneShotElapsed = kaelState.oneShotElapsed;

      const activeObstacles = [
        ...destructibleRocks.getActivePlacements(),
        ...(enemySystem?.getCollisionPlacements() ?? []),
        ...scenerySystem.getCollisionPlacements(),
      ];
      kaelState = stepKaelLocomotion(
        kaelState,
        input,
        camYaw,
        dt,
        sampleWalkableGround,
        activeObstacles,
        kael.durations,
      );

      // Keep camera smoothly following when Kael moves or lunges across terrain
      const dx = kaelState.x - prevX;
      const dy = kaelState.y - prevY;
      const dz = kaelState.z - prevZ;
      if (Math.abs(dx) > 1e-5 || Math.abs(dy) > 1e-5 || Math.abs(dz) > 1e-5) {
        camera.position.x += dx;
        camera.position.y += dy;
        camera.position.z += dz;
        controls.target.x += dx;
        controls.target.y += dy;
        controls.target.z += dz;
        desiredCamPos.x += dx;
        desiredCamPos.y += dy;
        desiredCamPos.z += dz;
        desiredCamTarget.x += dx;
        desiredCamTarget.y += dy;
        desiredCamTarget.z += dz;
      }

      kael.group.position.set(kaelState.x, kaelState.y, kaelState.z);
      kael.group.rotation.y = kaelState.yaw;

      const forceRestart =
        kaelState.oneShotAnim !== null &&
        (kaelState.oneShotAnim !== prevOneShot || kaelState.oneShotElapsed <= 0.055) &&
        input.skillTriggered !== null;

      if (
        kaelState.oneShotAnim !== prevOneShot ||
        kaelState.oneShotElapsed < prevOneShotElapsed ||
        forceRestart
      ) {
        firedHitPulses.clear();
        firedVfxPulses.clear();
      }

      kael.playAnimation(kaelState.activeAnim, 0.12, forceRestart);
      kael.update(dt, {
        grounded: kaelState.grounded,
        heightAboveGround: kaelState.heightAboveGround,
        strideSpeedRatio: kaelState.strideSpeedRatio,
        landingCompression: kaelState.landingCompression,
        weaponState: kaelState.weaponState,
        sheatheProgress: kaelState.sheatheProgress,
        sampleGroundY: sampleWalkableGround,
      });

      const waterSurface = waterSurfaceAt(kaelState.x, kaelState.z);
      const inWater =
        waterSurface !== null &&
        kaelState.grounded &&
        kaelState.heightAboveGround < 0.32 &&
        Math.abs(kaelState.y - waterSurface) < 0.45;
      if (inWater && !wasInWater) {
        waterSystem?.splash(kaelState.x, kaelState.z, input.sprint ? 1.25 : 1);
      }
      wasInWater = inWater;

      // Trigger skill VFX + destructible rock strikes at synced normalized animation windows
      if (kaelState.oneShotAnim && kaelState.oneShotDuration > 0) {
        const normT = kaelState.oneShotElapsed / kaelState.oneShotDuration;
        const vfxTimes = SKILL_VFX_TIMES[kaelState.oneShotAnim];
        if (vfxTimes) {
          vfxTimes.forEach((tMark, idx) => {
            if (normT >= tMark && !firedVfxPulses.has(idx)) {
              firedVfxPulses.add(idx);
              vfxSystem.triggerSkillVfx(
                kaelState.oneShotAnim!,
                idx,
                kaelState.x,
                kaelState.y,
                kaelState.z,
                kaelState.yaw,
                kaelState.weaponId,
                sampleWalkableGround,
              );
            }
          });
        }

        const hitProfile = SKILL_HIT_PROFILES[kaelState.oneShotAnim];
        if (hitProfile) {
          hitProfile.hitTimes.forEach((tMark, idx) => {
            if (normT >= tMark && !firedHitPulses.has(idx)) {
              firedHitPulses.add(idx);
              const hitEvents = destructibleRocks.applyAttackHit(
                kaelState.x,
                kaelState.z,
                kaelState.yaw,
                hitProfile.reach,
                hitProfile.arcCos,
                hitProfile.damage,
              );
              for (const ev of hitEvents) {
                vfxSystem.emitRockImpact(ev.x, ev.y, ev.z, ev.shattered, ev.radius);
              }
              const enemyHits = enemySystem?.applyAttackHit(
                kaelState.x,
                kaelState.z,
                kaelState.yaw,
                hitProfile.reach,
                hitProfile.arcCos,
                hitProfile.damage,
              ) ?? [];
              for (const ev of enemyHits) {
                vfxSystem.emitEnemyImpact(ev.x, ev.y, ev.z, ev.color, ev.defeated);
              }
            }
          });
        }

        const hasBlade = kael.getBladeWorldSegment(_bladeBaseW, _bladeTipW);
        vfxSystem.updateTrail(
          hasBlade,
          _bladeBaseW,
          _bladeTipW,
          kaelState.weaponId,
          kaelState.oneShotAnim,
        );
      } else {
        vfxSystem.updateTrail(false, _bladeBaseW, _bladeTipW, kaelState.weaponId, kaelState.activeAnim);
      }

      emitHudSnapshot(false, nowMs);
    }

    destructibleRocks.update(dt);
    waterSystem?.update(dt);
    if (kael && playerHealth > 0) {
      const attacksReceived = enemySystem?.update(dt, {
        x: kaelState.x,
        y: kaelState.y,
        z: kaelState.z,
        sprinting: Math.hypot(kaelState.vx, kaelState.vz) > 3.6,
      }) ?? 0;
      if (attacksReceived > 0 && playerHitCooldown <= 0 && kaelState.heightAboveGround < 1.1) {
        playerHealth = Math.max(0, playerHealth - Math.min(22, attacksReceived * 10));
        callbacks.onPlayerHealthChange?.(playerHealth);
        vfxSystem.emitEnemyImpact(
          kaelState.x,
          kaelState.y + 1.0,
          kaelState.z,
          0xff596e,
          attacksReceived > 1,
        );
        playerHitCooldown = 0.82;
        if (playerHealth <= 0) {
          knockoutTimer = 1.25;
          pressedKeys.clear();
          jumpQueued = false;
          sheatheToggleQueued = false;
          skillQueued = null;
          kaelState = {
            ...kaelState,
            vx: 0,
            vz: 0,
            oneShotAnim: null,
            oneShotElapsed: 0,
            oneShotDuration: 0,
            activeSkill: null,
          };
        }
      }
    }
    vfxSystem.update(dt, camera.position);

    if (cameraTransitionActive) {
      const camAlpha = 1 - Math.exp(-5.2 * dt);
      camera.position.lerp(desiredCamPos, camAlpha);
      controls.target.lerp(desiredCamTarget, camAlpha);

      if (
        camera.position.distanceTo(desiredCamPos) < 0.05 &&
        controls.target.distanceTo(desiredCamTarget) < 0.05
      ) {
        camera.position.copy(desiredCamPos);
        controls.target.copy(desiredCamTarget);
        cameraTransitionActive = false;
      }
    }

    controls.update();
    renderer.render(scene, camera);

    if (kael && !kaelReadyNotified) {
      kaelReadyNotified = true;
      callbacks.onKaelLoaded?.();
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  };

  tick();

  const onResize = () => {
    if (disposed) return;
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    renderer.render(scene, camera);
  };
  window.addEventListener('resize', onResize);

  const controller: AnimeMapController = {
    regenerate(newSeed: number) {
      const stats = buildWorldForSeed(newSeed);
      kaelState = createInitialKaelState(groundHeightAt(0, 0, newSeed));
      if (kael) {
        kael.group.position.set(kaelState.x, kaelState.y, kaelState.z);
        kael.group.rotation.y = kaelState.yaw;
        kael.playAnimation('idle', 0.1, true);
      }
      controls.target.set(0, kaelState.y + 0.95, 0);
      emitHudSnapshot(true);
      return stats;
    },
    setLighting(presetId: LightingPresetId) {
      activeLightingTarget = LIGHTING_PRESETS[presetId];
    },
    setCameraPreset(presetId: CameraPresetId) {
      const preset = CAMERA_PRESETS[presetId];
      desiredCamPos
        .set(...preset.position)
        .add(new THREE.Vector3(kaelState.x, kaelState.y, kaelState.z));
      desiredCamTarget
        .set(...preset.target)
        .add(new THREE.Vector3(kaelState.x, kaelState.y, kaelState.z));
      cameraTransitionActive = true;
    },
    triggerKaelSkill(skillId: KaelSkillSlotId) {
      if (!kael || playerHealth <= 0) return;
      skillQueued = skillId;
    },
    toggleKaelSheathe() {
      if (!kael || playerHealth <= 0) return;
      sheatheToggleQueued = true;
    },
    setKaelWeapon(weaponId: KaelWeaponId) {
      if (!kael) return;
      kaelState = { ...kaelState, weaponId };
      kael.setWeapon(weaponId);
      emitHudSnapshot(true);
    },
    triggerKaelIdle() {
      if (!kael) return;
      skillQueued = null;
      const isUnarmed =
        kaelState.weaponState === 'sheathed' || kaelState.weaponState === 'sheathing';
      const idleAnim: KaelAnimId = isUnarmed ? 'idleUnarmed' : 'idle';
      kaelState = {
        ...kaelState,
        vx: 0,
        vz: 0,
        activeAnim: idleAnim,
        activeSkill: null,
        oneShotAnim: null,
        oneShotElapsed: 0,
        oneShotDuration: 0,
        comboStage: 0,
        comboWindowTimer: 0,
        cooldowns: createInitialCooldowns(),
      };
      kael.playAnimation(idleAnim, 0.14, true);
      emitHudSnapshot(true);
    },
    dispose() {
      disposed = true;
    scenerySystem.dispose();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('pointerdown', onCanvasPointerDown);
      renderer.domElement.removeEventListener('pointerup', onCanvasPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onCanvasPointerCancel);
      controls.removeEventListener('start', onControlsStart);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      clearWorldGroup();
      destructibleRocks.dispose();
      vfxSystem.dispose();
      kael?.dispose();

      skyGeo.dispose();
      skyMat.dispose();
      grassTuftGeo.dispose();
      flowerGeos.stemGeo.dispose();
      flowerGeos.petalsGeo.dispose();
      flowerGeos.centerGeo.dispose();
      pebbleGeo.dispose();
      contactDiscGeo.dispose();

      terrainMat.dispose();
      tuftMat.dispose();
      flowerStemMat.dispose();
      flowerPetalMat.dispose();
      flowerCenterMat.dispose();
      rockMat.dispose();
      rockOutlineMat.dispose();
      pebbleMat.dispose();
      contactShadowMat.dispose();

      textures.gradientMap.dispose();
      textures.grassMap.dispose();
      textures.rockMap.dispose();
      textures.bladeMap.dispose();
      contactShadowTex.dispose();
      envTex.dispose();

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };

  return { controller, initialStats };
}
