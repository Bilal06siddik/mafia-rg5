import test from 'node:test';
import assert from 'node:assert/strict';
import { DREAM_KINDS, DREAM_SECONDS, RUNNER_X, FLYER_X, newDream, stepDream, dreamWon } from '../shared/dreams.js';
import { dreamClue, noteStir } from '../server/rules.js';

const seeded = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
// A calm player: looks at the next thing coming and reacts, without knowing the future.
const PLAYER = {
  STARS: (d) => { const s = d.stars.filter((x) => !x.thorn && x.y < 600).sort((a, b) => b.y - a.y)[0]; return s ? { left: s.x < d.x - 30, right: s.x > d.x + 30 } : {}; },
  SHADOW: (d) => ({ up: d.logs.some((l) => l.x > RUNNER_X - 60 && l.x - RUNNER_X < 170) }),
  MOON: (d) => { const r = d.rings.find((x) => x.x > FLYER_X); return { up: d.y + d.vy * .16 > (r?.y ?? 450) }; },
};
const play = (kind, seed, keys) => { const d = newDream(kind, seeded(seed)); while (!d.over) stepDream(d, 1 / 30, keys(d)); return d; };

test('Every dream can be won by a calm player, is lost by doing nothing, and never runs longer than its time', () => {
  for (const kind of DREAM_KINDS) {
    let won = 0; for (let s = 1; s <= 200; s++) { const d = play(kind, s, PLAYER[kind]); won += dreamWon(kind, d.score); assert.ok(d.t <= DREAM_SECONDS + .02); }
    assert.ok(won >= 180, `${kind}: a calm player won ${won} of 200`);
    let idle = 0; for (let s = 1; s <= 200; s++) idle += dreamWon(kind, play(kind, s, () => ({})).score);
    assert.ok(idle <= 4, `${kind}: doing nothing won ${idle} of 200`);
  }
});

test('Dream clues are vague, true, and never about the dreamer', () => {
  const stirs = new Map();
  noteStir(stirs, 'mafia', 'STEP', { x: 0, z: 7 }, { x: 15, z: 0 }); noteStir(stirs, 'mafia', 'CREEP', { x: 15, z: 1 }, { x: 15, z: 0 }); noteStir(stirs, 'doctor', 'QUIET_DOOR');
  const seen = (id) => new Set(Array.from({ length: 200 }, () => dreamClue(stirs, id)));
  assert.equal(seen('sleeper').size, 3); assert.deepEqual([...seen('mafia')], ['In your dream, someone opened a door very softly.']);
  for (const c of seen('sleeper')) assert.doesNotMatch(c, /\d|mafia|doctor|house \d/i);
  assert.match(dreamClue(new Map(), 'x'), /nothing stirred/);
});
