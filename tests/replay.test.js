import test from 'node:test';
import assert from 'node:assert/strict';
import { addStep, placeAt, tighten } from '../shared/replay.js';

test('Night replay: steps are kept, a pause is not turned into a slow walk, and being put to bed is not walked', () => {
  const p = []; addStep(p, 0, 0, 0, true); addStep(p, 1, .1, 0); assert.equal(p.length, 3, 'too small to keep'); addStep(p, 4, 1, 0); assert.deepEqual(placeAt(p, 2), { x: .5, z: 0 });
  addStep(p, 100, 2, 0); assert.deepEqual(placeAt(p, 90), { x: 1, z: 0 }, 'stood still'); addStep(p, 110, 9, 9, true); assert.deepEqual(placeAt(p, 109), { x: 2, z: 0 }); assert.deepEqual(placeAt(p, 110), { x: 9, z: 9 }); assert.deepEqual(placeAt(p, 999), { x: 9, z: 9 });
  assert.equal(placeAt([], 5), null); assert.equal(placeAt([10, 0, 0], 5), null);
});
test('Night replay: long waits are cut and everything keeps its order', () => {
  const n = tighten({ round: 1, paths: { a: [500, 0, 0, 504, 10, 0] }, marks: [{ t: 490, k: 'TURN' }, { t: 2000, k: 'KILL' }] });
  assert.deepEqual(n.marks.map((m) => m.t), [20, 54]); assert.deepEqual(n.paths.a, [30, 0, 0, 34, 10, 0]); assert.equal(n.end, 74);
});
