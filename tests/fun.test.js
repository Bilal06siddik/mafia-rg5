import test from 'node:test';
import assert from 'node:assert/strict';
import { newBall, stepBall, rolling, kick, goalSpots, BALL_R, FIELD_R, GOAL } from '../shared/ball.js';
import { createRecords, listBook, readBook, sumBooks } from '../server/records.js';
import { badgesOf } from '../shared/badges.js';
import { PRESETS } from '../shared/wardrobe.js';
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
const person = (id, more = {}) => ({ id, name: id, bot: false, alive: true, left: false, role: 'CIVILIAN', won: true, points: 4, character: PRESETS[2].look, ...more });
test('Records: wins, losses, looks, dreams and goals add up by name, also over the files of several computers', () => {
  let saved = null; const store = (mine, others) => ({ load: () => ({ mine, others }), save: (d) => { saved = JSON.parse(JSON.stringify(d)); } }), match = (players, more = {}) => ({ roleReveal: true, players, best: ['Ali'], ...more });
  const a = createRecords(store(null, [])); assert.ok(a.addMatch(match([person('Ali'), person('Omar', { role: 'MAFIA', won: false, alive: false }), person('Bot', { bot: true })]))); assert.ok(a.addMatch(match([person('ALI', { won: false }), person('Omar', { role: 'MAFIA' })], { best: ['Omar'] })));
  assert.equal(a.addMatch(match([person('Ali')])), false); assert.equal(a.addMatch(match([person('Ali'), person('Omar')], { roleReveal: false })), false); a.addDreams('omar', { STARS: 500, NOPE: 9, MOON: -4 }); a.addDreams('Omar', { STARS: 300 }); a.addGoal('Ali'); a.addLook('Zizo', PRESETS[4].look); a.addLook('Zizo', '<img>');
  const by = (r) => Object.fromEntries(r.list().map((p) => [p.name.toLowerCase(), p])), x = by(a); assert.equal(Object.keys(x).length, 3); assert.deepEqual([x.ali.played, x.ali.won, x.ali.lost, x.ali.best, x.ali.points, x.ali.goals], [2, 1, 1, 1, 8, 1]); assert.deepEqual([x.omar.mafia, x.omar.mafiaWon, x.omar.lost, x.omar.dreams], [2, 1, 1, { STARS: 500 }]); assert.equal(x.zizo.look, PRESETS[4].look); assert.equal(x.ali.look, PRESETS[2].look);
  // A friend hosted elsewhere and shared the file. Playing on here changes only our own.
  a.addMatch(match([person('Ali'), person('Omar')])); const first = saved, b = createRecords(store(null, [first, null, { players: 'x' }])); assert.deepEqual(by(b).omar.won, 2); b.addMatch(match([person('Omar', { character: PRESETS[7].look }), person('Fawzy', { won: false })])); assert.equal(by(b).omar.won, 3); assert.equal(by(b).omar.look, PRESETS[7].look); assert.deepEqual(saved.players.map((p) => p.name).sort(), ['Fawzy', 'Omar']); assert.equal(saved.players.find((p) => p.name === 'Omar').won, 1, 'the friend\'s numbers must not be copied, or they would count twice after the next pull');
  b.addDreams('Omar', { STARS: 400 }); assert.equal(by(b).omar.dreams.STARS, 500); const both = sumBooks([readBook(first), readBook(saved)]); assert.equal(both.get('omar').won, 3); assert.deepEqual(readBook({ players: [{ name: 'Old', played: 5, won: 2 }] }).get('old').lost, 3);
  for (const junk of [undefined, 5, { players: 'x' }, { players: [null, {}, { name: 7 }, { name: 'A', won: -4, played: 'x', look: 3, dreams: 'no', seen: {} }] }]) assert.doesNotThrow(() => listBook(readBook(junk)));
  const list = b.list(), badge = badgesOf(list.find((p) => p.name === 'Omar'), list).map((q) => q.name); assert.ok(badge.includes('Champion') && badge.includes('King of dreams')); assert.deepEqual(badgesOf(null), []);
});
const world = (phase = 'LOBBY', n = 6) => {
  const sent = [], waiting = [], fun = createFun({ to: () => ({ emit: (e, d) => sent.push([e, d]) }) }, () => 6, { later: (f, ms) => waiting.push([f, ms]) }), p = (id, i) => ({ id, name: id, connected: true, position: { x: Math.sin(i) * 9, z: Math.cos(i) * 9 } }), players = new Map('abcdefghijkl'.slice(0, n).split('').map((id, i) => [id, p(id, i)]));
  return { sent, waiting, fun, players, room: { code: 'X', players, game: { phase, round: 1, settings: { tomatoes: true }, alive: new Set(['a', 'b']) } }, last: (e) => sent.filter((x) => x[0] === e).at(-1)?.[1] };
};
test('Tomatoes: they land where they were aimed. Who moved away is missed, who walks into it is hit', () => {
  const { waiting, fun, room, players, last } = world(), a = players.get('a'), b = players.get('b'), c = players.get('c'), go = (aim) => { a.tomatoAt = 0; const r = fun.throwTomato(room, a, aim); return r && waiting.length ? waiting.pop()[0] : r; };
  go({ targetId: 'b' })(); assert.equal(last('splat').hit, 'b'); let land = go({ targetId: 'b' }); const was = { ...b.position }; b.position = { x: was.x + 1.2, z: was.z }; land(); assert.equal(last('splat').hit, null, 'moved away and was still hit'); assert.ok(Math.hypot(last('splat').x - was.x, last('splat').z - was.z) < .02);
  land = go({ targetId: 'b' }); const spot = { ...b.position }; b.position = { x: 0, z: 12 }; c.position = { x: spot.x + .3, z: spot.z }; land(); assert.equal(last('splat').hit, 'c'); go({ x: c.position.x, z: c.position.z })(); assert.equal(last('splat').hit, 'c'); go({ x: a.position.x, z: a.position.z })(); assert.equal(last('splat').hit, null, 'nobody hits themselves');
  land = go({ targetId: 'b' }); room.game.phase = 'NIGHT_ACTIONS'; land(); assert.equal(last('splat').hit, null); room.game.phase = 'LOBBY'; for (const bad of [null, undefined, {}, { x: 'a', z: 1 }, { x: NaN, z: 0 }, { x: 900, z: 0 }, { targetId: 'nobody' }, { targetId: 'a' }, { targetId: {} }, 5]) assert.equal(go(bad), null, JSON.stringify(bad));
});
test('Tomatoes: three at each meeting, none at night, none by or at the dead, and none when switched off', () => {
  const { sent, fun, room, players } = world('DISCUSSION'), a = players.get('a'), go = (to = 'b', by = a) => { by.tomatoAt = 0; return fun.throwTomato(room, by, { targetId: to }); };
  assert.equal(go('c'), null); assert.equal(go('b', players.get('c')), null); assert.deepEqual([go(), go(), go(), go()], [{ left: 2 }, { left: 1 }, { left: 0 }, { left: 0 }]); assert.equal(sent.length, 3); room.game.round = 2; assert.deepEqual(go(), { left: 2 }); assert.equal(fun.throwTomato(room, a, { targetId: 'b' }), null, 'too fast');
  for (const phase of ['NIGHT_ACTIONS', 'RETURN_HOME', 'NIGHT_RESOLUTION', 'MORNING']) { room.game.phase = phase; assert.equal(go(), null, phase); } room.game.phase = 'LOBBY'; assert.deepEqual(go('c'), { left: null }); room.game.settings.tomatoes = false; assert.equal(go('c'), null);
});
test('Football teams: always equal, people first, bots fill up; J changes sides; five goals win', () => {
  for (const [people, bots] of [[1, 5], [2, 4], [3, 3], [6, 0], [1, 1], [2, 1], [5, 7], [1, 0], [4, 2]]) {
    const { fun, room, players, last } = world('LOBBY', people + bots), ids = [...players.keys()]; ids.slice(people).forEach((id) => { players.get(id).isBot = true; }); fun.tick(room, .1);
    for (const id of ids.slice(0, people)) { const p = players.get(id); p.position = { ...room.football.ball }; p.kickedAt = 0; fun.kickBall(room, p, { dx: 1, dz: 0, power: .1 }); } fun.tick(room, .1); const [r, b] = last('teams'), each = Math.floor((people + bots) / 2);
    assert.ok(Math.abs(r.length - b.length) <= (bots ? 0 : 1) || people > bots + 1, `${people} people and ${bots} bots: ${r.length} v ${b.length}`); if (bots >= people) assert.equal(r.length, each); assert.equal(new Set([...r, ...b]).size, r.length + b.length); for (const id of ids.slice(0, people)) assert.ok(r.includes(id) || b.includes(id));
  }
  const { fun, room, players, last } = world('LOBBY', 6), a = players.get('a'); for (const id of 'bcdef') players.get(id).isBot = true; fun.changeSide(room, a); fun.tick(room, .1); assert.ok(last('teams')[0].includes('a')); assert.equal(last('teams')[0].length, 3); a.sideAt = 0; fun.changeSide(room, a); fun.tick(room, .1); assert.ok(last('teams')[1].includes('a')); assert.equal(last('teams')[1].length, 3); fun.leaveSide(room, a); fun.tick(room, .1); assert.ok(!last('teams').flat().includes('a'));
  const f = room.football, [red] = fun.goals(6), real = Date.now; let clock = Date.now(); Date.now = () => clock; try { for (let i = 1; i <= 5; i++) { f.ball = { x: red.x * .95, y: .3, z: red.z * .95, vx: red.x, vy: 0, vz: red.z }; f.last = 'b'; for (let k = 0; k < 10 && !f.goalAt; k++) { clock += 50; fun.tick(room, .05); } assert.equal(last('goal').by, 1); assert.equal(last('goal').won, i === 5); clock += 6000; fun.tick(room, .1); } } finally { Date.now = real; } assert.deepEqual(room.football.score, [0, 0]);
});
test('Football: bots join in only while somebody plays, stay out of the table and the houses, and do score', async () => {
  const { canWalk } = await import('../shared/world.js'); let goals = 0, clock = Date.now(); const real = Date.now; Date.now = () => clock;
  try {
    for (const n of [5, 6, 8, 12]) {
      const moved = [], fun = createFun({ to: () => ({ emit: (e, d) => { if (e === 'goal') { goals++; assert.match(d.name, /bot|me/); } } }) }, () => n, { clear: (r, a, b) => canWalk(n, () => false, a, b).ok, seen: (r, id, d) => moved.push(d) });
      const bot = (i) => ({ id: `bot${i}`, name: `bot${i}`, isBot: true, connected: true, position: { x: Math.sin(i * 2) * 9, y: 0, z: Math.cos(i * 2) * 9 } }), me = { id: 'me', name: 'me', connected: true, position: { x: 0, z: 9 } }, players = new Map([['me', me], ...[0, 1, 2, 3].map((i) => [`bot${i}`, bot(i)])]), room = { code: 'X', players, game: { phase: 'LOBBY', settings: {} } };
      for (let i = 0; i < 50; i++) { clock += 100; fun.tick(room, .1); } assert.equal(moved.length, 0, 'bots play alone');
      for (let i = 0; i < 1800; i++) { clock += 100; if (i % 60 === 0) { me.position = { ...room.football.ball }; fun.kickBall(room, me, { dx: Math.sin(i), dz: Math.cos(i), power: .3 }); } fun.tick(room, .1); for (const b of players.values()) if (b.isBot) assert.ok(Math.hypot(b.position.x, b.position.z) > 3 && Math.hypot(b.position.x, b.position.z) < 17.1); }
      assert.ok(moved.length > 500); for (let i = 0; i < 260; i++) { clock += 100; fun.tick(room, .1); } moved.length = 0; for (let i = 0; i < 50; i++) { clock += 100; fun.tick(room, .1); } assert.equal(moved.length, 0, 'bots go on forever'); assert.equal(moved.at(-1)?.moving ?? false, false);
    }
  } finally { Date.now = real; }
  assert.ok(goals > 6, `only ${goals} goals`);
});
test('Football: a won match starts again even when the village changes size, own goals stay own goals, and J never leaves uneven sides', () => {
  const { fun, room, players, last } = world('LOBBY', 4), ids = [...players.keys()], press = (id) => { players.get(id).sideAt = 0; fun.changeSide(room, players.get(id)); fun.tick(room, .1); return last('teams').map((x) => x.length); };
  for (const id of ids) press(id); assert.deepEqual(last('teams').map((x) => x.length), [2, 2]); assert.deepEqual(press('a'), [2, 2]); const f = room.football; f.score = [5, 0]; f.won = true; f.goalAt = Date.now(); f.n = 5; fun.tick(room, .1); assert.deepEqual(room.football.score, [0, 0]); assert.equal(room.football.won, false);
  const a = players.get('a'), mine = f.side.get('a'), goal = fun.goals(6)[mine]; a.position = { x: goal.x * .9, z: goal.z * .9 }; f.ball = { x: goal.x * .92, y: .3, z: goal.z * .92, vx: 0, vy: 0, vz: 0 }; a.kickedAt = 0; fun.kickBall(room, a, { dx: goal.x, dz: goal.z, power: .4 }); fun.leaveSide(room, a); for (let i = 0; i < 20 && !f.goalAt; i++) fun.tick(room, .05); assert.equal(last('goal').own, true);
});
test('Records: the newest look wins, even when an older computer writes later; leaving after your own death is not a loss', () => {
  const store = (others) => ({ load: () => ({ mine: null, others }), save() {} }), look = (i) => PRESETS[i].look, old = createRecords(store([{ players: [{ name: 'Ali', look: look(5), lookAt: Date.now() + 5000, seen: Date.now() - 5000 }] }])); old.addGoal('Ali'); assert.equal(old.find('ali').look, look(5));
  const r = createRecords(null); r.addMatch({ roleReveal: true, best: [], players: [person('Ali', { alive: false, left: true, quit: false }), person('Omar', { alive: false, left: true, quit: true })] }); assert.deepEqual([r.find('Ali').won, r.find('Omar').won, r.find('Omar').lost], [1, 0, 1]);
});
test('Records: per-host book sync persists across rooms and host changes without double-counting', () => {
  const six = ['Ali', 'Omar', 'Nour', 'Sara', 'Ziad', 'Mona'].map((name, i) => person(name, { won: i < 5, role: i === 5 ? 'MAFIA' : 'CIVILIAN' }));
  const makeHost = (id, saved = {}) => createRecords({ id, load: () => ({ mine: saved[id] || null, others: [], synced: saved }), save(d) { saved[id] = d; }, saveOther(k, d) { saved[k] = d; } });
  const savedA = {}, hostA = makeHost('host-A', savedA);
  assert.ok(hostA.addMatch({ roleReveal: true, best: ['Ali'], players: six }));
  const fromA = hostA.exportBooks();
  // Bob hosts a new room; joining players sync host-A's book to him.
  const savedB = {}, hostB = makeHost('host-B', savedB);
  assert.equal(hostB.mergeBooks(fromA), true);
  assert.equal(hostB.mergeBooks(fromA), false); // identical sync is a no-op, no double-counting
  assert.equal(hostB.find('Ali').played, 1);
  assert.ok(hostB.addMatch({ roleReveal: true, best: ['Omar'], players: six }));
  assert.equal(hostB.find('Ali').played, 2);
  assert.equal(hostB.find('Mona').mafia, 2);
  // Charlie hosts a third room and receives the combined books from any player who was in Bob's room.
  const hostC = makeHost('host-C', {});
  assert.equal(hostC.mergeBooks(hostB.exportBooks()), true);
  assert.equal(hostC.list().length, 6);
  assert.equal(hostC.find('Ali').played, 2);
  assert.equal(hostC.find('Ali').won, 2);
});
