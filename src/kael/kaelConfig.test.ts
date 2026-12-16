import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KAEL_ANIMATIONS,
  KAEL_MODEL_URL,
  KAEL_SHEATH_URL,
  KAEL_SKILLS,
  bakeQuaternionTrackPitchX,
  createInitialKaelState,
  normalizeKaelTrackName,
  stepKaelLocomotion,
} from './kaelConfig';
import { KAEL_WEAPONS, refineKatanaGeometry } from './weaponCatalog';
import { groundHeightAt } from '../terrain/heightfield';
import * as THREE from 'three';

test('normalizeKaelTrackName remaps lowercase head tracks and drops root.position and head_leaf', () => {
  assert.equal(normalizeKaelTrackName('head.quaternion'), 'Head.quaternion');
  assert.equal(normalizeKaelTrackName('Head.quaternion'), 'Head.quaternion');
  assert.equal(normalizeKaelTrackName('head_leaf.quaternion'), null);
  assert.equal(normalizeKaelTrackName('root.position'), null);
  assert.equal(normalizeKaelTrackName('root.quaternion', true), null);
  assert.equal(normalizeKaelTrackName('pelvis.quaternion'), 'pelvis.quaternion');
});

test('bakeQuaternionTrackPitchX rotates identity keyframes cleanly around local X', () => {
  const arr = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1]);
  bakeQuaternionTrackPitchX(arr, -0.2);
  assert.ok(Math.abs(arr[0] - Math.sin(-0.1)) < 1e-6);
  assert.ok(Math.abs(arr[3] - Math.cos(-0.1)) < 1e-6);
  assert.equal(arr[0], arr[4]);
  assert.equal(arr[3], arr[7]);
});

test('all 18 animations (combat + sheath/draw + armed/unarmed walk/run/jump), 6 skills, and 2 modular weapons are configured', () => {
  assert.equal(KAEL_MODEL_URL, '/assets/kael/kael.glb');
  assert.equal(KAEL_SHEATH_URL, '/assets/kael/sheath-sword.fbx');
  assert.equal(KAEL_ANIMATIONS.length, 18);
  const sheath = KAEL_ANIMATIONS.find((a) => a.id === 'sheath');
  const draw = KAEL_ANIMATIONS.find((a) => a.id === 'draw');
  assert.ok(sheath && sheath.timeScale > 0);
  assert.ok(draw && draw.timeScale < 0);
  assert.equal(KAEL_SKILLS.length, 6);
  assert.equal(KAEL_WEAPONS.length, 2);
});

test('walk, run, jump, and sheathe/draw transitions switch between armed and unarmed animations', () => {
  let state = createInitialKaelState(0);
  const sample = (x: number, z: number) => groundHeightAt(x, z, 2026);
  const rocks = [{ x: 6, y: 0, z: 0, radius: 1.2, scaleY: 1, rotationY: 0, variant: 0, subRocks: [] }];
  const noInput = {
    forward: 0,
    right: 0,
    sprint: false,
    jumpPressed: false,
    sheatheTogglePressed: false,
    skillTriggered: null,
  };

  // Armed idle
  state = stepKaelLocomotion(state, noInput, 0, 0.016, sample, rocks, {});
  assert.equal(state.activeAnim, 'idle');

  // Armed walk
  state = stepKaelLocomotion(state, { ...noInput, forward: 1 }, 0, 0.05, sample, rocks, {});
  assert.equal(state.activeAnim, 'walkArmed');

  // Armed run
  for (let i = 0; i < 6; i++) {
    state = stepKaelLocomotion(state, { ...noInput, forward: 1, sprint: true }, 0, 0.05, sample, rocks, {});
  }
  assert.equal(state.activeAnim, 'runArmed');

  // Armed jump
  state = stepKaelLocomotion(state, { ...noInput, jumpPressed: true }, 0, 0.05, sample, rocks, {});
  assert.equal(state.activeAnim, 'jumpArmed');

  // Land back on ground
  for (let i = 0; i < 20; i++) {
    state = stepKaelLocomotion(state, noInput, 0, 0.05, sample, rocks, {});
  }
  assert.equal(state.grounded, true);

  // Toggle sheathe -> plays sheath clip and completes into sheathed unarmed idle
  state = stepKaelLocomotion(state, { ...noInput, sheatheTogglePressed: true }, 0, 0.05, sample, rocks, {});
  assert.equal(state.weaponState, 'sheathing');
  assert.equal(state.activeAnim, 'sheath');
  for (let i = 0; i < 25; i++) {
    state = stepKaelLocomotion(state, noInput, 0, 0.05, sample, rocks, {});
  }
  assert.equal(state.weaponState, 'sheathed');
  assert.equal(state.sheatheProgress, 1);
  assert.equal(state.activeAnim, 'idleUnarmed');

  // Toggle draw -> plays reverse draw clip and completes into armed idle
  state = stepKaelLocomotion(state, { ...noInput, sheatheTogglePressed: true }, 0, 0.05, sample, rocks, {});
  assert.equal(state.weaponState, 'drawing');
  assert.equal(state.activeAnim, 'draw');
  for (let i = 0; i < 20; i++) {
    state = stepKaelLocomotion(state, noInput, 0, 0.05, sample, rocks, {});
  }
  assert.equal(state.weaponState, 'drawn');
  assert.equal(state.sheatheProgress, 0);
  assert.equal(state.activeAnim, 'idle');

  // Re-sheathe for unarmed locomotion checks
  state = stepKaelLocomotion(state, { ...noInput, sheatheTogglePressed: true }, 0, 0.05, sample, rocks, {});
  for (let i = 0; i < 25; i++) {
    state = stepKaelLocomotion(state, noInput, 0, 0.05, sample, rocks, {});
  }

  // Unarmed walk, run, jump
  state = stepKaelLocomotion(state, { ...noInput, forward: 1 }, 0, 0.05, sample, rocks, {});
  assert.equal(state.activeAnim, 'walkUnarmed');

  for (let i = 0; i < 6; i++) {
    state = stepKaelLocomotion(state, { ...noInput, forward: 1, sprint: true }, 0, 0.05, sample, rocks, {});
  }
  assert.equal(state.activeAnim, 'runUnarmed');

  state = stepKaelLocomotion(state, { ...noInput, jumpPressed: true }, 0, 0.05, sample, rocks, {});
  assert.equal(state.activeAnim, 'jumpUnarmed');

  // Triggering a skill while sheathed auto-draws and plays combat skill
  state = stepKaelLocomotion(state, { ...noInput, skillTriggered: 'basicCombo' }, 0, 0.03, sample, rocks, {});
  assert.equal(state.weaponState, 'drawn');
  assert.equal(state.activeAnim, 'comboA');
});

test('refineKatanaGeometry shortens blade and slims grip to fit hand', () => {
  const geo = new THREE.BoxGeometry(0.0254, 1.346, 0.044);
  geo.translate(0, 0.553, 0); // spans [-0.12 .. 1.226]
  const refined = refineKatanaGeometry(geo, KAEL_WEAPONS[0].dimensions);
  refined.geometry.computeBoundingBox();
  const box = refined.geometry.boundingBox!;
  assert.ok(box.max.y < 0.95, `expected shortened blade tip < 0.95, got ${box.max.y}`);
  assert.ok(refined.bladeHalfZ < 0.018);
  geo.dispose();
  refined.geometry.dispose();
});
