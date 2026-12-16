import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLAT_CENTER_RADIUS,
  PLAYABLE_RADIUS,
  generateScatterPlacements,
  groundHeightAt,
  groundNormalAt,
} from './heightfield';

test('central meadow clearing stays strictly flat at y = 0', () => {
  const seeds = [101, 202, 777];
  for (const seed of seeds) {
    assert.equal(groundHeightAt(0, 0, seed), 0);
    assert.equal(groundHeightAt(3, -2, seed), 0);
    assert.equal(groundHeightAt(-4.5, 4.5, seed), 0);
    assert.equal(groundHeightAt(0, FLAT_CENTER_RADIUS - 2.2, seed), 0);
  }
});

test('surrounding perimeter rises smoothly into convex hills above flat center', () => {
  const seed = 42;
  let maxPerimeterHeight = 0;
  let minOuterHeight = Infinity;

  for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 8) {
    const rMid = 20;
    const x = Math.cos(angle) * rMid;
    const z = Math.sin(angle) * rMid;
    const h = groundHeightAt(x, z, seed);
    maxPerimeterHeight = Math.max(maxPerimeterHeight, h);
    minOuterHeight = Math.min(minOuterHeight, h);
    assert.ok(h > 0.5, `expected convex perimeter height > 0.5 at r=${rMid}, got ${h}`);
  }

  assert.ok(maxPerimeterHeight >= 2.0 && maxPerimeterHeight <= 7.0);
  assert.ok(minOuterHeight > 0.5);
});

test('groundNormalAt points straight up in flat center and tilts smoothly on slopes', () => {
  const centerNormal = groundNormalAt(0, 0, 123);
  assert.equal(centerNormal.nx, 0);
  assert.equal(centerNormal.ny, 1);
  assert.equal(centerNormal.nz, 0);

  const slopeNormal = groundNormalAt(18, 0, 123);
  assert.ok(slopeNormal.ny > 0.6 && slopeNormal.ny <= 1);
  const len = Math.hypot(slopeNormal.nx, slopeNormal.ny, slopeNormal.nz);
  assert.ok(Math.abs(len - 1) < 1e-5);
});

test('generateScatterPlacements is deterministic, grounded, and non-overlapping for rocks', () => {
  const first = generateScatterPlacements(9001);
  const second = generateScatterPlacements(9001);
  const different = generateScatterPlacements(9002);

  assert.deepEqual(first, second);
  assert.notDeepEqual(first.rocks, different.rocks);

  assert.ok(first.rocks.length >= 12);
  assert.ok(first.grassTufts.length >= 250);
  assert.ok(first.flowers.length >= 120);
  assert.ok(first.pebbles.length >= 24);

  // Every prop sits grounded on groundHeightAt(x, z)
  for (const rock of first.rocks) {
    assert.equal(rock.y, groundHeightAt(rock.x, rock.z, 9001));
    assert.ok(Math.hypot(rock.x, rock.z) <= PLAYABLE_RADIUS + 1);
  }

  // Rock clusters keep safe clearance from one another
  for (let i = 0; i < first.rocks.length; i++) {
    for (let j = i + 1; j < first.rocks.length; j++) {
      const a = first.rocks[i];
      const b = first.rocks[j];
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      assert.ok(dist >= a.radius + b.radius + 2.0, `rocks ${i} and ${j} overlapped`);
    }
  }

  for (const tuft of first.grassTufts) {
    assert.equal(tuft.y, groundHeightAt(tuft.x, tuft.z, 9001));
  }

  for (const flower of first.flowers) {
    assert.equal(flower.y, groundHeightAt(flower.x, flower.z, 9001));
  }
});
