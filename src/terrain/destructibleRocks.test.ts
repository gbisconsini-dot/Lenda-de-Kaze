import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SKILL_HIT_PROFILES,
  TargetableRock,
  computeRockDamageStage,
  findRocksInAttackArc,
} from './destructibleRocks';

test('computeRockDamageStage transitions cleanly from intact -> stage 1 -> stage 2 -> shattered', () => {
  assert.equal(computeRockDamageStage(100, 100), 0);
  assert.equal(computeRockDamageStage(75, 100), 0);
  assert.equal(computeRockDamageStage(74, 100), 1);
  assert.equal(computeRockDamageStage(40, 100), 1);
  assert.equal(computeRockDamageStage(38, 100), 2);
  assert.equal(computeRockDamageStage(1, 100), 2);
  assert.equal(computeRockDamageStage(0, 100), 3);
  assert.equal(computeRockDamageStage(-12, 100), 3);
});

test('findRocksInAttackArc hits boulders in forward arc within reach and skips behind or destroyed rocks', () => {
  const mkRock = (id: number, x: number, z: number, destroyed = false): TargetableRock => ({
    id,
    destroyed,
    placement: {
      x,
      y: 0,
      z,
      radius: 1.0,
      scaleY: 0.9,
      rotationY: 0,
      variant: 0,
      subRocks: [],
    },
  });

  const rocks = [
    mkRock(0, 0, 2.2),      // directly ahead (+Z for yaw = 0)
    mkRock(1, 0, -2.2),     // directly behind
    mkRock(2, 0, 1.8, true), // already shattered
    mkRock(3, 0, 6.5),      // out of reach
  ];

  const hits = findRocksInAttackArc(0, 0, 0, rocks, 2.8, 0.2);
  assert.deepEqual(
    hits.map((r) => r.id),
    [0],
  );

  // 360-degree heavy slam (arcCos <= -0.99) catches nearby boulders even behind
  const slamHits = findRocksInAttackArc(0, 0, 0, rocks, 2.8, -1);
  assert.deepEqual(
    slamHits.map((r) => r.id),
    [0, 1],
  );
});

test('all combat attack & skill animations have valid hit profiles', () => {
  const combatIds = [
    'comboA',
    'comboB',
    'comboC',
    'dash',
    'attack',
    'regularCombo',
    'heavyCombo',
    'feralSlash',
  ] as const;
  for (const id of combatIds) {
    const profile = SKILL_HIT_PROFILES[id];
    assert.ok(profile, `Missing hit profile for ${id}`);
    assert.ok(profile.damage > 0);
    assert.ok(profile.reach >= 2.5);
    assert.ok(profile.hitTimes.length >= 1);
  }
});
