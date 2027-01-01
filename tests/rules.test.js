import test from 'node:test';
import assert from 'node:assert/strict';
import { adjacentHouses, assignRoles, buildRoles, frameChoiceError, pushRoleHistory, ROLE_HISTORY_MAX, roleWeight, sanitizeRoleHistory, soundSide, mafiaCount, nightChoiceError, resolveMafiaTarget, resolveNight, scoreBets, tallyVotes, visibleTo, winnerOf } from '../server/rules.js';
import { canWalk, standHeight, standInfo, seatCountFor, seatSpot, villageProps, TABLE_TOP, CHAIR_TOP, WELL_TOP, PORCH_STEP, houseAt, houseOrigin, toLocal, toWorld, wellSpot, FURNITURE, HOUSE } from '../shared/world.js';
import { chooseNight, chooseVote, newBrain, sawOpenDoor, sawPlayerAtHouse } from '../server/botbrain.js';

const roles = new Map([['m1', 'MAFIA'], ['m2', 'MAFIA'], ['doc', 'DOCTOR'], ['det', 'DETECTIVE'], ['bg', 'BODYGUARD'], ['c1', 'CIVILIAN'], ['c2', 'CIVILIAN'], ['jes', 'JESTER']]);
const all = () => new Set(roles.keys());
const night = (mafia, doctor = null, guard = null) => resolveNight({ actions: { mafia: new Map(Object.entries(mafia)), doctor: doctor && { playerId: 'doc', targetId: doctor }, bodyguard: guard && { playerId: 'bg', targetId: guard } }, alive: all(), roles });

test('Mafia agreeing kills that one player', () => assert.deepEqual(night({ m1: 'c1', m2: 'c1' }), { target: 'c1', killed: 'c1', savedBy: [] }));
test('Mafia disagreeing kills exactly one of the two picks', () => {
  const seen = new Set(); for (let i = 0; i < 200; i++) { const r = night({ m1: 'c1', m2: 'c2' }); assert.ok(['c1', 'c2'].includes(r.killed)); seen.add(r.killed); }
  assert.equal(seen.size, 2);
});
test('Mafia: one pick is used, no pick kills nobody, invalid picks are discarded', () => {
  assert.equal(night({ m1: 'c2' }).killed, 'c2'); assert.equal(night({}).killed, null);
  assert.equal(resolveMafiaTarget(new Map([['m1', 'gone'], ['m2', 'm1']]), all(), roles), null);
  assert.equal(resolveMafiaTarget(new Map([['m1', 'gone'], ['m2', 'c1']]), all(), roles), 'c1');
});
test('Doctor and Bodyguard block the attack, alone or together', () => {
  assert.equal(night({ m1: 'c1' }, 'c1').killed, null); assert.equal(night({ m1: 'c1' }, 'c2').killed, 'c1');
  assert.deepEqual(night({ m1: 'c1' }, 'c1', 'c1').savedBy, ['DOCTOR', 'BODYGUARD']);
  assert.equal(night({ m1: 'doc' }, 'doc').killed, null); assert.equal(night({ m1: 'bg' }, null, 'c1').killed, 'bg');
});
test('The Detective or Doctor being attacked does not cancel their own action', () => assert.equal(night({ m1: 'doc' }, 'c1').killed, 'doc'));
test('Illegal night choices are refused', () => {
  const e = (o) => nightChoiceError({ role: 'MAFIA', turnRole: 'MAFIA', actorId: 'm1', targetId: 'c1', alive: all(), roles, already: false, ...o });
  assert.equal(e({}), null); assert.ok(e({ targetId: 'm2' })); assert.ok(e({ targetId: 'm1' })); assert.ok(e({ already: true })); assert.ok(e({ turnRole: 'DOCTOR' })); assert.ok(e({ targetId: 'nobody' })); assert.ok(e({ targetId: {} }));
  const d = { role: 'DOCTOR', turnRole: 'DOCTOR', actorId: 'doc', lastProtected: 'c1' };
  assert.equal(e(d), null); assert.equal(e({ ...d, targetId: 'doc' }), null); assert.ok(e({ ...d, targetId: 'doc', doctorSelfUsed: true })); assert.ok(e({ ...d, doctorRepeat: false })); assert.equal(e({ ...d, doctorRepeat: false, targetId: 'c2' }), null);
  assert.ok(e({ role: 'CIVILIAN', turnRole: 'CIVILIAN', actorId: 'c1', targetId: 'c2' }));
});
test('Mafia frame choices validate turn, charges, teammates and kill target', () => {
  const f = (o) => frameChoiceError({ role: 'MAFIA', turnRole: 'MAFIA', actorId: 'm1', targetId: 'c1', alive: all(), roles, framesLeft: 2, alreadyFramed: false, killTarget: null, ...o });
  assert.equal(f({}), null);
  assert.ok(f({ role: 'DOCTOR', turnRole: 'DOCTOR', actorId: 'doc' }));
  assert.ok(f({ turnRole: 'DETECTIVE' }));
  assert.ok(f({ framesLeft: 0 }));
  assert.ok(f({ alreadyFramed: true }));
  assert.ok(f({ targetId: 'm1' }));
  assert.ok(f({ targetId: 'm2' }));
  assert.ok(f({ killTarget: 'c1' }));
  assert.ok(f({ killTargets: ['c2', 'c1'] }));
  assert.equal(f({ killTargets: ['c2'] }), null);
  assert.ok(f({ targetId: 'nobody' }));
});
test('Victory: village, Mafia parity, and nothing in between', () => {
  assert.equal(winnerOf(roles, new Set(['doc', 'c1', 'jes'])), 'TOWN'); assert.equal(winnerOf(roles, new Set(['m1', 'c1'])), 'MAFIA');
  assert.equal(winnerOf(roles, new Set(['m1', 'm2', 'c1', 'jes'])), 'MAFIA'); assert.equal(winnerOf(roles, new Set(['m1', 'c1', 'c2'])), null);
});
test('Votes: majority, tie, all skipped, missing voter, eliminated voter ignored', () => {
  const v = (o) => tallyVotes(new Map(Object.entries(o)), new Set(['m1', 'c1', 'c2', 'doc']));
  assert.equal(v({ m1: 'c1', c1: 'm1', c2: 'm1', doc: null }).out, 'm1'); assert.equal(v({ m1: 'c1', c1: 'm1' }).out, null); assert.equal(v({ m1: 'c1', c1: 'm1' }).tie, true);
  assert.equal(v({ m1: null, c1: null }).out, null); assert.deepEqual(v({ m1: null }).missing, ['c1', 'c2', 'doc']); assert.equal(v({ jes: 'c1' }).out, null);
});
test('Role deals have the right counts for every group size', () => {
  for (let n = 6; n <= 12; n++) for (const preset of ['classic', 'expanded']) { const r = buildRoles(n, preset), c = (x) => r.filter((y) => y === x).length;
    assert.equal(r.length, n); assert.equal(c('MAFIA'), mafiaCount(n)); assert.equal(c('DOCTOR'), 1); assert.equal(c('DETECTIVE'), 1); assert.equal(c('BODYGUARD'), preset === 'expanded' && n >= 8 ? 1 : 0); assert.equal(c('JESTER'), 0); }
  for (let n = 6; n <= 12; n++) for (const preset of ['classic', 'expanded']) for (let m = 0; m <= 5; m++) { const c = (r, x) => r.filter((y) => y === x).length, off = buildRoles(n, preset, Math.random, m), on = buildRoles(n, preset, Math.random, m, true);
    assert.equal(on.length, n); assert.equal(c(on, 'JESTER'), 1); assert.equal(c(on, 'CIVILIAN'), c(off, 'CIVILIAN') - 1); for (const x of ['MAFIA', 'DOCTOR', 'DETECTIVE', 'BODYGUARD']) assert.equal(c(on, x), c(off, x)); assert.ok(c(on, 'MAFIA') * 2 < n); }
  assert.deepEqual(buildRoles(6, 'classic', Math.random, 0, true).sort(), ['CIVILIAN', 'CIVILIAN', 'DETECTIVE', 'DOCTOR', 'JESTER', 'MAFIA']);
});
test('Host picks any Mafia count that starts outnumbered', () => { const c = (n, m) => buildRoles(n, 'classic', Math.random, m).filter((r) => r === 'MAFIA').length; assert.deepEqual([c(6, 3), c(7, 2), c(9, 1), c(10, 3), c(9, 0), c(8, 0)], [2, 2, 1, 3, 2, 1]); assert.deepEqual([c(7, 3), c(9, 4), c(11, 5), c(12, 5), c(8, 5)], [3, 4, 5, 5, 3]); });
test('Log visibility', () => {
  assert.ok(visibleTo({ vis: 'PUBLIC' }, 'a')); assert.ok(visibleTo({ vis: 'PLAYER', to: 'a' }, 'a')); assert.ok(!visibleTo({ vis: 'PLAYER', to: 'a' }, 'b'));
  assert.ok(visibleTo({ vis: 'ROLE', role: 'MAFIA' }, 'a', 'MAFIA')); assert.ok(!visibleTo({ vis: 'ROLE', role: 'MAFIA' }, 'a', 'DOCTOR')); assert.ok(!visibleTo({ vis: 'SERVER' }, 'a', 'MAFIA'));
});
test('Geometry: local/world round trip, walls, doors, furniture, table', () => {
  for (const n of [4, 6, 8, 12]) for (let i = 1; i <= n; i++) {
    const w = toWorld(i, n, .7, -1.1), l = toLocal(i, n, w.x, w.z); assert.ok(Math.abs(l.x - .7) < 1e-9 && Math.abs(l.z + 1.1) < 1e-9); assert.equal(houseAt(n, w.x, w.z), i);
    const out = toWorld(i, n, 0, 3.4), inn = toWorld(i, n, 0, 2.2), side = toWorld(i, n, 1.6, 3.4), sideIn = toWorld(i, n, 1.6, 2.2);
    assert.ok(canWalk(n, () => true, out, inn).ok); assert.equal(canWalk(n, () => false, out, inn).reason, 'door'); assert.equal(canWalk(n, () => true, side, sideIn).reason, 'wall'); assert.equal(canWalk(n, () => true, inn, sideIn).ok, true);
    const f = FURNITURE[3], at = toWorld(i, n, f.x, f.z), from = toWorld(i, n, 1, .9); assert.equal(canWalk(n, () => true, from, at).reason, 'furniture');
  }
  assert.equal(canWalk(6, () => true, { x: 0, z: 4 }, { x: 0, z: 1 }).reason, 'table');
});
test('Only a jump gets you onto the table or a bed, and nothing else', () => {
  const open = () => true, bed = FURNITURE[0], desk = FURNITURE[3];
  assert.ok(canWalk(6, open, { x: 0, z: 4 }, { x: 0, z: 3 }, true).ok); assert.ok(canWalk(6, open, { x: 0, z: 3 }, { x: 0, z: 4 }).ok, 'walking off is fine');
  assert.equal(standHeight(6, 0, 3), TABLE_TOP); assert.equal(standHeight(6, Math.sin(.26) * 3.8, Math.cos(.26) * 3.8), 0); assert.equal(standHeight(6, 0, 3.9), CHAIR_TOP);
  for (let i = 1; i <= 6; i++) {
    const beside = toWorld(i, 6, -.9, -1), on = toWorld(i, 6, bed.x, bed.z), at = toWorld(i, 6, desk.x, desk.z), from = toWorld(i, 6, 1, .9);
    assert.equal(canWalk(6, open, beside, on).reason, 'furniture'); assert.ok(canWalk(6, open, beside, on, true).ok); assert.equal(standHeight(6, on.x, on.z), bed.top); assert.equal(standHeight(6, beside.x, beside.z), 0);
    assert.equal(canWalk(6, open, from, at, true).reason, 'furniture'); assert.equal(canWalk(6, () => false, toWorld(i, 6, 0, 3.4), toWorld(i, 6, 0, 2.2), true).reason, 'door'); assert.equal(canWalk(6, open, toWorld(i, 6, 1.6, 3.4), toWorld(i, 6, 1.6, 2.2), true).reason, 'wall');
  }
});
test('The well never stands on a path to a house', () => { for (let n = 4; n <= 12; n++) { const w = wellSpot(n); for (let i = 1; i <= n; i++) { const h = houseOrigin(i, n), t = (w.x * h.x + w.z * h.z) / HOUSE.ring ** 2; if (t < 0) continue; assert.ok(Math.hypot(w.x - h.x * t, w.z - h.z * t) > 2.8, `n=${n} house ${i}`); } } });
test('Bots: Mafia never vote for or attack a teammate, Doctor respects the no-repeat and 1x self-save rules, clues raise suspicion', () => {
  for (let i = 0; i < 300; i++) {
    const b = newBrain(); assert.ok(!['m1', 'm2'].includes(chooseVote(b, { me: 'm1', role: 'MAFIA', alive: all(), mates: ['m2'] }))); assert.ok(!['m1', 'm2'].includes(chooseNight(b, { me: 'm1', role: 'MAFIA', alive: all(), mates: ['m2'] })));
    assert.notEqual(chooseNight(b, { me: 'doc', role: 'DOCTOR', alive: all(), lastProtected: 'doc', doctorRepeat: false }), 'doc');
    assert.notEqual(chooseNight(b, { me: 'doc', role: 'DOCTOR', alive: all(), doctorSelfUsed: true }), 'doc');
  }
  let hits = 0; for (let i = 0; i < 300; i++) { const b = newBrain(); sawPlayerAtHouse(b, 4, 'm1'); sawOpenDoor(b, 4, 1); if (chooseVote(b, { me: 'c1', role: 'CIVILIAN', alive: all() }) === 'm1') hits++; } assert.ok(hits > 150, String(hits));
});
test('Adjacent houses wrap cleanly around the village ring', () => {
  assert.deepEqual(adjacentHouses(1, 6), { left: 6, right: 2 });
  assert.deepEqual(adjacentHouses(6, 6), { left: 5, right: 1 });
  assert.deepEqual(adjacentHouses(3, 6), { left: 2, right: 4 });
  assert.deepEqual(adjacentHouses(1, 2), { left: 2, right: null });
  assert.deepEqual(adjacentHouses(0, 6), { left: null, right: null });
});
test('Civilian streak increases chance of getting a special role without making it guaranteed', () => {
  const ids = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5'];
  const deal = ['MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN'];
  const streaks = new Map([['p0', 2]]);
  let p0Special = 0, p1Special = 0;
  for (let i = 0; i < 1000; i++) {
    const m = assignRoles(ids, deal, streaks);
    assert.deepEqual([...m.values()].sort(), [...deal].sort());
    if (m.get('p0') !== 'CIVILIAN') p0Special++;
    if (m.get('p1') !== 'CIVILIAN') p1Special++;
  }
  assert.ok(p0Special > p1Special + 200, `expected p0 (${p0Special}) >> p1 (${p1Special})`);
  assert.ok(p0Special < 980, `should stay probabilistic, got ${p0Special}/1000`);
});
test('Role history sanitizes invalid values and stays bounded', () => {
  assert.deepEqual(sanitizeRoleHistory(['MAFIA', 'HACKER', null, 'DETECTIVE', 123]), ['MAFIA', 'DETECTIVE']);
  assert.deepEqual(sanitizeRoleHistory('not-an-array'), []);
  let h = [];
  for (let i = 0; i < ROLE_HISTORY_MAX + 4; i++) h = pushRoleHistory(h, i % 2 ? 'MAFIA' : 'CIVILIAN');
  assert.equal(h.length, ROLE_HISTORY_MAX);
  assert.ok(roleWeight(['MAFIA'], 'MAFIA') >= 0.12 && roleWeight(['MAFIA'], 'MAFIA') < roleWeight(['DOCTOR'], 'MAFIA'));
  assert.ok(roleWeight(['MAFIA', 'MAFIA'], 'MAFIA') < roleWeight(['MAFIA'], 'MAFIA'));
  assert.ok(roleWeight(['CIVILIAN', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN'], 'MAFIA') <= 5.0);
});
test('6-player role history curbs 3x+ Mafia/Detective streaks while keeping 2x repeats plausible', () => {
  const ids = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5'];
  for (const deal of [
    ['MAFIA', 'DOCTOR', 'DETECTIVE', 'JESTER', 'CIVILIAN', 'CIVILIAN'],
    ['MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN'],
  ]) {
    let mafiaRepeat = 0, detRepeat = 0, mafiaTriple = 0, detTriple = 0, zeroMafia = 0;
    const SESSIONS = 500, MATCHES = 6;
    for (let s = 0; s < SESSIONS; s++) {
      const hist = new Map(ids.map((id) => [id, []]));
      const maf = new Map(ids.map((id) => [id, 0]));
      for (let m = 0; m < MATCHES; m++) {
        const res = assignRoles(ids, deal, hist);
        assert.deepEqual([...res.values()].sort(), [...deal].sort());
        for (const id of ids) {
          const r = res.get(id), h = hist.get(id);
          if (r === 'MAFIA') maf.set(id, maf.get(id) + 1);
          if (m >= 1 && r === 'MAFIA' && h.at(-1) === 'MAFIA') mafiaRepeat++;
          if (m >= 1 && r === 'DETECTIVE' && h.at(-1) === 'DETECTIVE') detRepeat++;
          if (m >= 2 && r === 'MAFIA' && h.at(-1) === 'MAFIA' && h.at(-2) === 'MAFIA') mafiaTriple++;
          if (m >= 2 && r === 'DETECTIVE' && h.at(-1) === 'DETECTIVE' && h.at(-2) === 'DETECTIVE') detTriple++;
          hist.set(id, pushRoleHistory(h, r));
        }
      }
      for (const c of maf.values()) if (c === 0) zeroMafia++;
    }
    const pairs = SESSIONS * (MATCHES - 1), triples = SESSIONS * (MATCHES - 2);
    assert.ok(mafiaRepeat / pairs >= 0.03 && mafiaRepeat / pairs <= 0.12, `Mafia 2x rate out of range: ${mafiaRepeat}/${pairs}`);
    assert.ok(detRepeat / pairs >= 0.04 && detRepeat / pairs <= 0.13, `Detective 2x rate out of range: ${detRepeat}/${pairs}`);
    assert.ok(mafiaTriple / triples < 0.005, `Mafia 3x rate too high: ${mafiaTriple}/${triples}`);
    assert.ok(detTriple / triples < 0.008, `Detective 3x rate too high: ${detTriple}/${triples}`);
    assert.ok(zeroMafia / (SESSIONS * 6) < 0.28, `Too many players with 0 Mafia in 6 games: ${zeroMafia}/${SESSIONS * 6}`);
  }
});
test('Night turn length tells nothing about dead roles or how far the Mafia walked', async () => {
  const { turnFloor } = await import('../server/rules.js'); const many = (...a) => Array.from({ length: 4000 }, () => turnFloor(...a)); const alive = many('DOCTOR', true, 45), dead = many('DOCTOR', false, 45), walk = many('MAFIA', true, 45);
  assert.ok(Math.min(...alive) >= 6 && Math.max(...alive) <= 14); assert.ok(dead.filter((s) => s <= 14).length > 2000); assert.ok(Math.min(...walk) >= 33.7 && Math.max(...walk) <= 45); assert.ok(many('MAFIA', true, 45, false).every((s) => s <= 14));
});
test('A night sound comes from the side a sleeper would hear it on', () => {
  const at = (x, z, yaw = 0) => soundSide({ x: 5, z: 5 }, yaw, { x: 5 + x, z: 5 + z }); // yaw 0 looks toward -z, so +x is on the right
  assert.equal(at(3, 0), 'right'); assert.equal(at(-3, 0), 'left'); assert.equal(at(0, -3), 'ahead'); assert.equal(at(0, 3), 'behind');
  assert.equal(at(3, 0, Math.PI), 'left'); assert.equal(at(0, 3, Math.PI), 'ahead'); assert.equal(at(0, -3, Math.PI / 2), 'right');
});
test('In bed, the next house number is on the left and the previous one on the right, as the journal says', () => {
  for (const n of [6, 9, 12]) for (let h = 1; h <= n; h++) { const bed = toWorld(h, n, -2, -1.5), yaw = (h - 1) * Math.PI * 2 / n - Math.PI, nb = adjacentHouses(h, n); assert.equal(soundSide(bed, yaw, houseOrigin(nb.right, n)), 'left'); assert.equal(soundSide(bed, yaw, houseOrigin(nb.left, n)), 'right'); }
});
test('Dynamic chairs match player count, and village props + well rim + porch steps are jumpable with surface types', () => {
  assert.equal(seatCountFor(5), 5); assert.equal(seatCountFor(8), 8); assert.equal(seatCountFor(12), 12);
  const s5 = seatSpot(0, 5); assert.equal(standHeight(5, s5.x, s5.z), CHAIR_TOP);
  const w = wellSpot(6); assert.deepEqual(standInfo(6, w.x, w.z), { top: WELL_TOP, surface: 'STONE_RIM' });
  const porch = toWorld(1, 6, PORCH_STEP.x, PORCH_STEP.z); assert.deepEqual(standInfo(6, porch.x, porch.z), { top: PORCH_STEP.top, surface: 'STONE_RIM' });
  const bench = villageProps(6).find((p) => p.name === 'bench'); assert.ok(bench);
  assert.deepEqual(standInfo(6, bench.collider.x, bench.collider.z), { top: bench.collider.top, surface: 'HOLLOW_WOOD' });
  const barrels = villageProps(6).find((p) => p.name === 'barrels'); assert.ok(barrels);
  assert.deepEqual(standInfo(6, barrels.collider.x, barrels.collider.z), { top: barrels.collider.top, surface: 'HOLLOW_WOOD' });
});
test('Ghost bets: a point for each round on a Mafia member; dead Mafia members do not count', () => {
  const on = (...t) => new Map(t.map((x, i) => [i + 1, x]));
  assert.deepEqual(scoreBets(new Map([['c1', on('doc', 'm1')], ['m2', on('m1')], ['c2', on('m1', 'm2', 'jes')], ['jes', new Map()]]), roles), [{ id: 'c2', right: 2, total: 3 }, { id: 'c1', right: 1, total: 2 }]);
});
