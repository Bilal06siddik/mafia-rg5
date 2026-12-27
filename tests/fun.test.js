import test from 'node:test';
import assert from 'node:assert/strict';
import { newBall, stepBall, rolling, kick, goalSpots, BALL_R, FIELD_R, GOAL } from '../shared/ball.js';
import { readBook, listBook, addMatch } from '../server/records.js';
import { createFun } from '../server/fun.js';

test('Football: the ball always comes to rest inside the field, never in the table, whatever is done to it', () => {
  for (let n = 1; n <= 12; n++) for (let i = 0; i < 40; i++) {
    const b = newBall(n), a = i * .37; assert.ok(kick(b, b, Math.sin(a), Math.cos(a), (i % 5) / 4)); let t = 0, side = -1;
    while (rolling(b) && t < 60 && side < 0) { side = stepBall(b, n, .1); t += .1; assert.ok([b.x, b.y, b.z].every(Number.isFinite) && Math.hypot(b.x, b.z) <= FIELD_R + .01 && b.y >= BALL_R - .01); }
    assert.ok(t < 60, `still rolling with ${n} houses`); if (side < 0 && b.y < .7) assert.ok(Math.hypot(b.x, b.z) > 3.6, `stuck in the table with ${n} houses`);
  }
});
test('Football: a straight shot scores in both goals, over or beside them does not, and nobody kicks from afar', () => {
  for (let n = 1; n <= 12; n++) goalSpots(n).forEach((g, side) => {
    const ux = Math.sin(g.a), uz = Math.cos(g.a), at = (k, s = 0) => ({ x: ux * k + uz * s, y: BALL_R, z: uz * k - ux * s, vx: 0, vy: 0, vz: 0 }), run = (b) => { for (let i = 0; i < 80; i++) { const r = stepBall(b, n, .05); if (r >= 0) return r; } return -1; };
    const b = at(9); kick(b, b, ux, uz, .5); assert.equal(run(b), side); const wide = at(9, 2.4); kick(wide, wide, ux, uz, .5); assert.equal(run(wide), -1);
    const high = at(GOAL.at - .3); high.y = 2.4; high.vx = ux * 6; high.vz = uz * 6; assert.equal(run(high), -1);
  });
  const b = newBall(6), before = { ...b }; for (const d of [[1, 0, 1, { x: 30, z: 0 }], [NaN, 0, 1, b], [0, 0, 1, b], [1, 0, NaN, b]]) assert.equal(kick(b, d[3], d[0], d[1], d[2]), false); assert.deepEqual(b, before);
});
const person = (id, more = {}) => ({ id, name: id, bot: false, alive: true, left: false, role: 'CIVILIAN', won: true, points: 4, ...more });
test('Records: wins, best player and Mafia wins add up by name; bots, secret roles and solo matches do not count', () => {
  const book = readBook(null), match = (players, more = {}) => ({ roleReveal: true, players, best: ['Ali'], ...more });
  assert.ok(addMatch(book, match([person('Ali'), person('Omar', { role: 'MAFIA', won: false, alive: false }), person('Bot', { bot: true })])));
  assert.ok(addMatch(book, match([person('ALI', { won: false }), person('Omar', { role: 'MAFIA' })], { best: ['Omar'] })));
  assert.equal(addMatch(book, match([person('Ali')])), false); assert.equal(addMatch(book, match([person('Ali'), person('Omar')], { roleReveal: false })), false);
  const by = Object.fromEntries(listBook(book).map((p) => [p.name, p])); assert.equal(Object.keys(by).length, 2);
  assert.deepEqual([by.ALI.played, by.ALI.won, by.ALI.best, by.ALI.points], [2, 1, 1, 8]); assert.deepEqual([by.Omar.mafia, by.Omar.mafiaWon, by.Omar.best, by.Omar.survived], [2, 1, 1, 1]);
  assert.deepEqual(listBook(readBook(JSON.parse(JSON.stringify({ players: listBook(book) })))), listBook(book));
  for (const junk of [undefined, 5, { players: 'x' }, { players: [null, {}, { name: 7 }, { name: 'A', won: -4, played: 'x' }] }]) assert.doesNotThrow(() => readBook(junk));
});
test('Tomatoes: three at each meeting, none at night, none by or at the dead, and none when switched off', () => {
  const sent = [], fun = createFun({ to: () => ({ emit: (e, d) => sent.push([e, d]) }) }, () => 6), p = (id) => ({ id, connected: true, position: { x: 1, z: 4 } }), players = new Map(['a', 'b', 'c'].map((id) => [id, p(id)])), a = players.get('a');
  const room = { code: 'X', players, game: { phase: 'DISCUSSION', round: 1, settings: { tomatoes: true }, alive: new Set(['a', 'b']) } }, go = (to = 'b', by = a) => { by.tomatoAt = 0; return fun.throwTomato(room, by, to); };
  assert.equal(go('c'), null); assert.equal(go('a'), null); assert.equal(go('nobody'), null); assert.equal(go('b', players.get('c')), null);
  assert.deepEqual([go(), go(), go(), go()], [{ left: 2 }, { left: 1 }, { left: 0 }, { left: 0 }]); assert.equal(sent.length, 3); assert.deepEqual(sent[0], ['tomato', { from: 'a', to: 'b' }]);
  room.game.round = 2; assert.deepEqual(go(), { left: 2 }); assert.equal(fun.throwTomato(room, a, 'b'), null, 'too fast');
  for (const phase of ['NIGHT_ACTIONS', 'RETURN_HOME', 'NIGHT_RESOLUTION', 'MORNING']) { room.game.phase = phase; assert.equal(go(), null, phase); }
  room.game.phase = 'LOBBY'; assert.deepEqual(go('c'), { left: null }); room.game.settings.tomatoes = false; assert.equal(go('c'), null);
});
test('Football: bots join in only while somebody plays, stay out of the table and the houses, and do score', async () => {
  const { canWalk } = await import('../shared/world.js'); let goals = 0, clock = Date.now(); const real = Date.now; Date.now = () => clock;
  try {
    for (const n of [5, 6, 8, 12]) {
      const moved = [], fun = createFun({ to: () => ({ emit: (e, d) => { if (e === 'goal') { goals++; assert.match(d.name, /bot|me/); } } }) }, () => n, { clear: (r, a, b) => canWalk(n, () => false, a, b).ok, seen: (r, id, d) => moved.push(d) });
      const bot = (i) => ({ id: `bot${i}`, name: `bot${i}`, isBot: true, connected: true, position: { x: Math.sin(i * 2) * 9, y: 0, z: Math.cos(i * 2) * 9 } }), me = { id: 'me', name: 'me', connected: true, position: { x: 0, z: 9 } }, players = new Map([['me', me], ...[0, 1, 2, 3].map((i) => [`bot${i}`, bot(i)])]), room = { code: 'X', players, game: { phase: 'LOBBY', settings: {} } };
      for (let i = 0; i < 50; i++) { clock += 100; fun.tick(room, .1); } assert.equal(moved.length, 0, 'bots play alone');
      for (let i = 0; i < 1800; i++) { clock += 100; if (i % 60 === 0) { me.position = { ...room.football.ball }; fun.kickBall(room, me, { dx: Math.sin(i), dz: Math.cos(i), power: .3 }); } fun.tick(room, .1); for (const b of players.values()) if (b.isBot) assert.ok(Math.hypot(b.position.x, b.position.z) > 3 && Math.hypot(b.position.x, b.position.z) < 17.1); }
      assert.ok(moved.length > 500); for (let i = 0; i < 200; i++) { clock += 100; fun.tick(room, .1); } moved.length = 0; for (let i = 0; i < 50; i++) { clock += 100; fun.tick(room, .1); } assert.equal(moved.length, 0, 'bots go on forever'); assert.equal(moved.at(-1)?.moving ?? false, false);
    }
  } finally { Date.now = real; }
  assert.ok(goals > 6, `only ${goals} goals`);
});
