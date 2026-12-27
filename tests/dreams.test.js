import test from 'node:test';
import assert from 'node:assert/strict';
import { DREAM_KINDS, DREAM_RATE, DREAM_NAME, FALLER_Y, RUNNER_X, FLYER_X, FENCE_X, MAX_GAIN, comboOf, newDream, stepDream, believable, rankDreamers } from '../shared/dreams.js';

import { MORE_HAND } from '../shared/dreams-more.js';

const seeded = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const beat = (d) => Math.floor(d.t * 10) % 3 === 0; // press and let go again
// A calm player: looks at the next thing coming and reacts, without knowing the future.
const PLAYER = {
  STARS: (d) => { const s = d.stars.filter((x) => !x.thorn && !x.done).sort((a, b) => b.y - a.y)[0]; return s ? { left: s.x < d.x - 30, right: s.x > d.x + 30 } : {}; },
  SHADOW: (d) => ({ up: d.logs.some((l) => l.x > RUNNER_X - 60 && l.x - RUNNER_X < 170) }),
  MOON: (d) => { const r = d.rings.find((x) => x.x > FLYER_X); return { up: d.y + d.vy * .16 > (r?.y ?? 450) }; },
  SHEEP: (d) => ({ up: d.sheep.some((s) => !s.wolf && !s.counted && Math.abs(s.x - FENCE_X) < 55) }),
  CLOUDS: (d) => { const c = d.clouds[d.clouds.findLastIndex((q) => q.h <= d.h + d.vy * Math.abs(d.vy) / 3000 && (d.vy > 0 || q.h <= d.h))]; return c ? { left: c.x < d.x - 30, right: c.x > d.x + 30 } : {}; },
  TROUSERS: (d) => ({ right: d.mood === 'away' }),
  PILLOWS: (d) => ({ up: Math.abs(d.x - (d.tower.at(-1) ?? 800)) < 50 }),
  LANTERNS: (d) => { const n = d.seq[d.pos], on = !d.showing && beat(d); return { left: on && n === 0, up: on && n === 1, right: on && n === 2 }; },
  FALL: (d) => { const b = d.bars.find((x) => x.y > FALLER_Y); return b ? { left: b.x < d.x - 30, right: b.x > d.x + 30 } : {}; },
  EXAM: (d) => { const on = d.pause <= 0 && d.limit - d.left > .8 && beat(d); return { left: on && !d.q.right, right: on && d.q.right }; },
  ...MORE_HAND,
};
/** Plays until the dream is over, `stop` says so, or `limit` seconds have passed. */
const play = (kind, seed, keys, limit, stop = () => false) => { const d = newDream(kind, seeded(seed)); while (!d.over && d.t < limit && !stop(d)) stepDream(d, 1 / 30, keys(d)); return d; };
// What a calm beginner should manage in half a minute.
const START_COUNT = { STARS: 14, SHADOW: 11, MOON: 8, SHEEP: 9, CLOUDS: 10, TROUSERS: 14, PILLOWS: 7, LANTERNS: 14, FALL: 10, EXAM: 10,
  SOCKS: 16, FISH: 9, MOLES: 12, PUMP: 10, RIVER: 12, ROPE: 14, TRAFFIC: 14, JUGGLE: 10, HUNT: 11, ORBIT: 9, FLIP: 14, SNAKE: 8, WALLS: 10, MIRROR: 10, DRUMS: 20 };
const reached = (d) => d.count >= START_COUNT[d.kind];

test('A calm player gets a good start in every dream within half a minute, and doing nothing loses all hearts', () => {
  for (const kind of DREAM_KINDS) {
    let won = 0; for (let s = 1; s <= 200; s++) won += reached(play(kind, s, PLAYER[kind], 30, reached));
    assert.ok(won >= 180, `${kind}: a calm player won ${won} of 200`);
    let idle = 0; for (let s = 1; s <= 200; s++) { const d = play(kind, s, () => ({}), 90); assert.ok(d.over, `${kind}: doing nothing went on for ${d.t} s`); idle += reached(d); }
    assert.ok(idle <= 4, `${kind}: doing nothing won ${idle} of 200`);
  }
});

test('Hammering or holding every key does not win', () => {
  for (const kind of ['SHEEP', 'CLOUDS', 'TROUSERS', 'PILLOWS', 'LANTERNS', 'FALL', 'EXAM', 'SOCKS', 'MOLES', 'RIVER', 'ROPE', 'TRAFFIC', 'JUGGLE', 'HUNT', 'ORBIT', 'FLIP', 'SNAKE', 'WALLS', 'MIRROR', 'DRUMS']) for (const keys of [() => ({ up: true, right: true }), (d) => ({ up: Math.floor(d.t * 8) % 2 === 0, right: true }), (d) => ({ right: Math.floor(d.t * 8) % 2 === 0 })]) {
    let won = 0; for (let s = 1; s <= 200; s++) won += reached(play(kind, s, keys, 60));
    assert.ok(won <= 12, `${kind}: mindless keys won ${won} of 200`);
  }
});

test('Good runs go on far past the start, and never count faster than the server believes', () => {
  for (const kind of DREAM_KINDS) {
    let best = 0; for (let s = 1; s <= 40; s++) {
      const d = newDream(kind, seeded(s)); let sent = { score: 0, count: 0 }, next = 3;
      while (!d.over && d.t < 240) { stepDream(d, 1 / 30, PLAYER[kind](d)); if (d.t > next || d.over) { next += 3; const now = { score: d.score, count: d.count }; assert.ok(believable(kind, sent, now, d.t * 1000), `${kind}: an honest run was turned down at ${d.t} s, count ${d.count}`); sent = now; } }
      best = Math.max(best, d.count);
    }
    assert.ok(best >= START_COUNT[kind] * 3, `${kind}: the best of 40 runs stopped at ${best}`);
  }
});

test('Combos, hearts and what the server believes', () => {
  const d = play('EXAM', 5, PLAYER.EXAM, 60, (x) => x.streak === 10); assert.equal(d.score, 100); assert.equal(comboOf(d), 2);
  const e = Object.assign(newDream('SHADOW', seeded(1)), { lives: 1, count: 24, logs: [{ x: RUNNER_X - 60, w: 60, h: 60 }] }); stepDream(e, 1 / 30); assert.equal(e.count, 25); assert.equal(e.lives, 2, 'every 25 give a heart back');
  const zero = { score: 0, count: 0 }; assert.ok(believable('STARS', zero, { score: 140, count: 14 }, 12000));
  for (const bad of [{ score: 1e9, count: 14 }, { score: 14 * MAX_GAIN + 1, count: 14 }, { score: 9000, count: 900 }, { score: NaN, count: 1 }, { score: '10', count: 1 }, { score: 10 }, { score: -5, count: 0 }, undefined]) assert.ok(!believable('STARS', zero, bad, 12000), JSON.stringify(bad));
  for (const k of DREAM_KINDS) assert.ok(START_COUNT[k] && DREAM_RATE[k] && DREAM_NAME[k], k);
});

test('The leaderboard adds up the best run of every dream and counts records', () => {
  const list = rankDreamers([{ id: 'a', name: 'A', best: { STARS: 100, MOON: 50 } }, { id: 'b', name: 'B', best: { STARS: 300 } }, { id: 'c', name: 'C', best: {} }]);
  assert.deepEqual(list.map((p) => [p.id, p.total, p.crowns]), [['b', 300, 1], ['a', 150, 1]]);
});
