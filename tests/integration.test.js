// Plays real matches: a real server process and real Socket.IO clients. Roles are fixed and timers shortened with NODE_ENV=test.
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { io } from 'socket.io-client';
import { toWorld, HOUSE } from '../shared/world.js';
import { DREAM_KINDS } from '../shared/dreams.js';
import { PRESETS, validLook } from '../shared/wardrobe.js';

// Matches mostly wait for timers, so they are all played at the same time, each on its own server. See the end of this file.
const matches = [], test = (name, play) => matches.push([name, play]);
/** For the matches that take longest: they start first, so that no single one is left running at the end. */
const longTest = (name, play) => matches.unshift([name, play]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Waits at least this long, and until the server has handled everything the players of this match sent and they have all received the results. So a busy computer makes a test slower, but does not fail it. */
const wait = async (ms) => { await sleep(ms); await settled(); await settled(); };
const settled = () => Promise.all([...(players.getStore() || [])].filter((c) => c.s.connected).map((c) => c.handled()));
const players = new AsyncLocalStorage();
const procs = []; after(() => procs.forEach((p) => p.kill()));
let nextPort = Number(process.env.TEST_PORT) || 3400 + Math.floor(Math.random() * 300);
async function server(roles, env = {}) {
  const port = nextPort++, p = spawn(process.execPath, ['server.js'], { env: { ...process.env, NODE_ENV: 'test', PORT: port, TEST_ROLES: roles.join(','), MIN_PLAYERS: '4', TEST_GRACE: '1500', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  procs.push(p); p.errors = ''; p.stderr.on('data', (d) => p.errors += d); await new Promise((r) => p.stdout.once('data', r)); return { port, p };
}
class Client {
  constructor(port, name) { this.port = port; this.name = name; this.token = `token-${name}-${Math.random().toString(36).repeat(3)}`; this.log = []; this.journal = new Map(); players.getStore()?.add(this); this.open(); }
  open() {
    const s = this.s = io(`http://127.0.0.1:${this.port}`, { transports: ['websocket'], forceNew: true, reconnection: false });
    s.onAny((e, d) => this.log.push({ e, d, phase: this.st?.phase, at: Date.now() }));
    s.on('gameState', (d) => this.st = d); s.on('roomUpdated', (d) => { this.room = d; this.st = d.game; }); s.on('privateRole', (d) => this.role = d.role); s.on('history', (d) => this.history = d);
    s.on('privateEvidence', (d) => this.journal.set(d.id, d)); s.on('matchResults', (d) => this.results = d); s.on('privateHome', (d) => this.home = d);
    s.on('positionCorrection', (d) => { this.pos = { x: d.position.x, z: d.position.z }; });
    this.ready = new Promise((r) => s.on('connect', r));
  }
  ask(e, d) { return new Promise((r) => this.s.emit(e, d, r)); }
  got(e) { return this.log.filter((x) => x.e === e).map((x) => x.d); }
  /** Resolves once the server has handled everything this player sent before. */
  handled() { const s = this.s; return new Promise((r) => { s.once('disconnect', r); s.emit('testSync', () => { s.off('disconnect', r); r(); }); }); }
  me() { return this.room.players.find((p) => p.id === this.id); }
  async until(f, ms = 15000) { const t = Date.now(); while (!f(this)) { if (Date.now() - t > ms) throw new Error(`${this.name}: timed out in ${this.st?.phase} waiting for ${f}`); await sleep(15); } if (this.s.connected) await this.handled(); }
}
const FAST = { gatherSeconds: 1, nightSeconds: 3, returnSeconds: 1, discussionSeconds: 1, votingSeconds: 3, weather: false, infiltration: false };
async function match(roles, settings = {}, env) {
  const srv = await server(roles, env), cs = roles.map((_, i) => new Client(srv.port, `P${i}`)); await Promise.all(cs.map((c) => c.ready));
  const made = await cs[0].ask('createRoom', { name: 'P0', resumeToken: cs[0].token }); cs[0].id = made.selfId; const code = made.room.code;
  for (const c of cs.slice(1)) { const r = await c.ask('joinRoom', { name: c.name, code, resumeToken: c.token }); assert.ok(r.ok, r.error); c.id = r.selfId; }
  cs[0].s.emit('updateSettings', { ...FAST, ...settings }); await wait(60); cs[0].s.emit('startMatch');
  for (const c of cs) await c.until((x) => x.role); cs.forEach((c, i) => assert.equal(c.role, roles[i])); cs.forEach((c) => c.s.emit('confirmRole'));
  const alive = () => cs.filter((c) => cs[0].st.players.find((p) => p.id === c.id)?.alive);
  const timeUp = async (role) => { await settled(); cs.find((c) => c.s.connected)?.s.emit('testTimeUp', role); };
  /** The host skips a phase in which this test does nothing. */
  const skip = async (phase) => { const host = cs.find((c) => c.s.connected && c.room.hostId === c.id); if (host?.st.phase !== phase) return; host.s.emit('hostSkip'); await host.until((c) => c.st.phase !== phase); };
  /** choices: {ROLE: target index | [indexes for each holder]}. sitOut: let every turn run until its timer ends. */
  const night = async (choices = {}, onTurn, sitOut = false) => {
    if (!sitOut) await skip('RETURN_HOME'); for (const c of cs) if (c.s.connected) await c.until((x) => x.st.phase === 'NIGHT_ACTIONS'); let last = null;
    while (cs[0].st.phase === 'NIGHT_ACTIONS') { const role = cs.find((c) => c.st?.nightTurn)?.st.nightTurn || null;
      if (role && role !== last) { last = role; await wait(40); await onTurn?.(role); const holders = alive().filter((c) => c.role === role && c.s.connected), pick = choices[role];
        holders.forEach((c, i) => { const t = Array.isArray(pick) ? pick[i] : pick; if (t != null) c.s.emit('submitNightAction', { targetId: typeof t === 'string' ? t : cs[t].id }); }); await wait(60); holders.forEach((c) => c.s.emit('sleepAtHome')); if (!sitOut) await timeUp(role); }
      await sleep(15); }
    await cs[0].until((x) => ['MORNING', 'RESULTS'].includes(x.st.phase)); await settled();
  };
  const vote = async (map) => { await skip('MORNING'); await skip('DISCUSSION'); for (const c of cs) if (c.s.connected) await c.until((x) => ['VOTING', 'RESULTS'].includes(x.st.phase)); if (cs[0].st.phase === 'RESULTS') return; for (const [v, t] of Object.entries(map)) cs[v].s.emit('submitVote', { targetId: t === null ? null : cs[t].id }); await timeUp(); await cs[0].until((x) => x.st.phase !== 'VOTING'); await settled(); };
  const close = () => { cs.forEach((c) => c.s.close()); assert.equal(srv.p.errors, '', srv.p.errors); srv.p.kill(); };
  return { srv, cs, code, night, vote, alive, close };
}
const six = ['MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN'];
const isAlive = (m, i) => m.alive().includes(m.cs[i]);

test('A. Mafia wins after enough kills; results, history and stats are correct', async () => {
  const m = await match(six); await m.night({ MAFIA: 3, DOCTOR: 1, DETECTIVE: 0 });
  assert.equal(isAlive(m, 3), false); assert.equal(m.cs[2].got('privateInvestigation')[0].result, 'MAFIA');
  for (const c of m.cs) for (const o of m.cs) assert.equal(c.room.players.find((p) => p.id === o.id).house, o.home.house, 'everyone sees who owns each house, also after a death');
  const log = async (i) => JSON.stringify(await new Promise((r) => m.cs[i].s.emit('matchLog', r))); assert.match(await log(2), /NIGHT_ACTION/); assert.doesNotMatch(await log(4), /NIGHT_ACTION|NIGHT_RESOLVED|MAFIA/);
  for (const i of [0, 1, 3, 4, 5]) assert.equal(m.cs[i].got('privateInvestigation').length, 0, 'investigation leaked');
  await m.vote({ 0: 4, 1: 4, 2: 4, 4: 0, 5: null }); assert.equal(isAlive(m, 4), false);
  const h = m.cs[5].history[0]; assert.equal(h.night.died, 'P3'); assert.equal(h.vote.out, 'P4'); assert.equal(h.vote.skipped, 1); assert.equal(h.vote.votes.find((v) => v.voter === 'P4').target, 'P0'); assert.equal(h.meeting.present.length, 5);
  await m.night({ MAFIA: 5 }); { const ghost = m.cs[3].log.filter((x) => x.e === 'roomUpdated' && x.d.game.phase === 'NIGHT_ACTIONS' && x.d.game.round === 2).at(-1).d; assert.ok(ghost.players.every((p) => p.position && (!p.alive || p.sleeping)), 'spectators see everyone in bed'); }
  await m.vote({ 0: 1, 1: 0, 2: 1 }); await m.cs[2].until((c) => c.results); const r = m.cs[2].results;
  assert.equal(r.winner, 'MAFIA'); assert.equal(r.kills.length, 2); assert.equal(r.players.length, 6); assert.equal(r.players[0].won, true); m.close();
});
test('B. Village wins by voting out the Mafia, and the last vote is still announced', async () => {
  const m = await match(six); await m.night({ MAFIA: 3, DOCTOR: 3 }); assert.equal(m.alive().length, 6, 'Doctor save'); await m.cs[0].until((c) => c.got('morningResult').length); assert.equal(m.cs[0].got('morningResult')[0].nobodyDied, true);
  await m.vote({ 0: 1, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }); assert.equal(m.cs[1].got('voteResult')[0].final, true); await m.cs[0].until((c) => c.results); assert.equal(m.cs[0].results.winner, 'TOWN'); assert.equal(m.cs[0].results.doctorSaves, 1);
  const r = m.cs[0].results; assert.deepEqual(r.best, [m.cs[1].id], 'the Doctor saved a player who then voted the Mafia out'); assert.deepEqual(r.players.map((p) => p.points), [0, 15, 10, 11, 11, 11]);
  for (const c of m.cs) for (const x of c.log) if (x.e !== 'matchResults' && x.d?.phase !== 'RESULTS' && x.d?.game?.phase !== 'RESULTS') assert.doesNotMatch(JSON.stringify(x.d) || '', /"(points|earned|best|plays)"/, `points leaked in ${x.e}`); m.close();
});
test('C. Two Mafia disagree: exactly one of the picks dies; teammates see each other\'s pick, others do not', async () => {
  const m = await match(['MAFIA', 'MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN']); await m.night({ MAFIA: [4, 5] });
  assert.equal([4, 5].filter((i) => !isAlive(m, i)).length, 1); assert.equal(m.cs[1].got('mafiaPick')[0].targetName, 'P4'); for (const i of [2, 3, 4, 5, 6]) assert.equal(m.cs[i].got('mafiaPick').length, 0); m.close();
});
test('D. Bodyguard and Doctor on the same target; Bodyguard cannot pick self', async () => {
  const m = await match(['MAFIA', 'DOCTOR', 'BODYGUARD', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN']); await m.night({ MAFIA: 4, DOCTOR: 4, BODYGUARD: 4 }); assert.equal(m.alive().length, 6);
  await m.vote({ 0: null, 1: null, 2: null, 3: null, 4: null, 5: null }); await m.night({ BODYGUARD: 2 }); assert.ok(m.cs[2].got('actionRejected').some((r) => /yourself/.test(r.message))); m.close();
});
test('E. Jester wins only by being voted out, not by being killed', async () => {
  const roles = ['MAFIA', 'DOCTOR', 'DETECTIVE', 'JESTER', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN'];
  const a = await match(roles); await a.night({ MAFIA: 3 }); assert.equal(isAlive(a, 3), false); assert.notEqual(a.cs[0].st.phase, 'RESULTS'); a.close();
  const b = await match(roles, { roleReveal: false }); await b.night({}); await b.vote({ 0: 3, 1: 3, 2: 3, 3: null, 4: 3 }); await b.cs[0].until((c) => c.results);
  const r = b.cs[0].results; assert.equal(r.winner, 'JESTER'); assert.equal(r.jester, 'P3'); assert.equal(r.players.filter((p) => p.role).length, 1, 'other roles stay hidden'); assert.equal(r.investigations, undefined); assert.equal(r.best, undefined); assert.ok(r.players.every((p) => p.points === undefined && p.earned === undefined), 'points would tell the roles'); b.close();
});
test('F. Ties and missing votes eliminate nobody; votes cannot be changed', async () => {
  const m = await match(six); await m.night({}); await m.cs[1].until((c) => c.st.phase === 'VOTING');
  m.cs[1].s.emit('submitVote', { targetId: m.cs[4].id }); await wait(30); m.cs[1].s.emit('submitVote', { targetId: m.cs[5].id }); m.cs[4].s.emit('submitVote', { targetId: m.cs[1].id }); m.cs[2].s.emit('submitVote', { targetId: { evil: 1 } });
  assert.equal(m.cs[0].got('history').at(-1).at(-1).vote, null, 'votes stay secret while voting');
  await m.cs[0].until((c) => c.st.phase !== 'VOTING'); const v = m.cs[0].history[0].vote; assert.equal(v.out, null); assert.equal(v.tie, true); assert.equal(v.votes.find((x) => x.voter === 'P1').target, 'P4'); assert.deepEqual(v.missing, ['P0', 'P2', 'P3', 'P5']); m.close();
});
test('G. Reconnect: same identity, submitted action kept, no second action; and host moves on', async () => {
  const m = await match(six, { nightSeconds: 4 }); const doc = m.cs[1], oldId = doc.id;
  await m.night({ MAFIA: 3 }, async (role) => { if (role !== 'DOCTOR') return;
    doc.s.emit('submitNightAction', { targetId: m.cs[3].id }); await wait(60); doc.s.close(); await wait(100); doc.log = []; doc.open(); await doc.ready;
    const r = await doc.ask('resumeSession', { code: m.code, resumeToken: doc.token }); assert.ok(r.ok, r.error); assert.equal(r.selfId, oldId); await wait(60);
    assert.equal(doc.role, 'DOCTOR'); assert.equal(doc.got('actionState')[0].submitted, true); doc.s.emit('submitNightAction', { targetId: m.cs[4].id }); await wait(60); assert.match(doc.got('actionRejected')[0].message, /already|not your turn/); });
  assert.equal(isAlive(m, 3), true, 'protection survived the reconnect'); m.close();
});
test('H. A Mafia player who leaves for good: village wins, role stays hidden until results', async () => {
  const m = await match(six); await m.cs[1].until((c) => c.st.phase === 'NIGHT_ACTIONS'); m.cs[0].s.close(); await m.cs[1].until((c) => c.results, 8000);
  assert.equal(m.cs[1].results.winner, 'TOWN'); assert.equal(m.cs[1].results.players[0].fate, 'Left the game'); assert.notEqual(m.cs[1].room.hostId, m.cs[0].id); assert.ok(!JSON.stringify(m.cs[1].got('notice')).includes('MAFIA')); m.close();
});
longTest('I. Night privacy: nobody else learns who woke up, which door moved or where the Mafia went', async () => {
  const m = await match(['MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN'], { infiltration: true, nightSeconds: 25, returnSeconds: 1, gatherSeconds: 30 }), [maf] = m.cs, n = 6; let nightStart = 0, victim, other;
  // The victim lives at most two houses from the Mafia and from the Detective: a short walk, and the straight line between the two front doors misses the table.
  const far = (a, b) => { const d = Math.abs(a.home.house - b.home.house); return Math.min(d, n - d); };
  await m.night({}, async (role) => { nightStart ||= Date.now(); if (role !== 'MAFIA') return;
    [victim, other] = m.cs.slice(3).sort((a, b) => Math.max(far(a, maf), far(a, m.cs[2])) - Math.max(far(b, maf), far(b, m.cs[2])));
    const mine = maf.home.house, vh = victim.home.house, go = async (p) => { maf.pos ||= p; for (;;) { const dx = p.x - maf.pos.x, dz = p.z - maf.pos.z, d = Math.hypot(dx, dz); if (d < .02) return; const k = Math.min(1, .34 / d); maf.pos = { x: maf.pos.x + dx * k, z: maf.pos.z + dz * k }; maf.s.emit('playerMove', { position: { ...maf.pos, y: 0 }, yaw: Math.atan2(-dx, -dz), facing: 0, moving: true, sprinting: true }); await wait(50); } };
    const L = (h, x, z) => toWorld(h, n, x, z); maf.pos = { ...maf.me().position }; const start = { ...maf.pos };
    maf.s.emit('playerMove', { position: { ...L(mine, 0, 3.6), y: 0 }, yaw: 0, moving: true }); await wait(80); assert.deepEqual(maf.pos, { x: start.x, z: start.z }, 'cannot jump through a closed door');
    await go(L(mine, 0, 1.4)); maf.s.emit('doorState', { house: mine, open: true }); await wait(60); await go(L(mine, 0, 5));
    await go(L(vh, 0, 6));
    await go(L(vh, 0, 4.4)); maf.s.emit('submitNightAction', { targetId: victim.id }); await wait(80); assert.match(maf.got('actionRejected').at(-1).message, /inside/, 'no kill through the wall');
    maf.s.emit('doorState', { house: vh, open: true }); await wait(60); await go(L(vh, 0, 1.2)); await go(L(vh, -.7, -.6)); maf.s.emit('submitNightAction', { targetId: victim.id }); await wait(80); });
  assert.equal(m.alive().includes(victim), false, 'Mafia kill by walking there');
  const seen = maf.got('nightView').at(-1).players.find((p) => p.id === victim.id), vb = toWorld(victim.home.house, n, -2, -1.5); assert.ok(seen.position && seen.sleeping && Math.hypot(seen.position.x - vb.x, seen.position.z - vb.z) < .6, 'the victim is in bed for the Mafia'); assert.ok(m.cs.slice(1).every((c) => !c.got('nightView').length));
  for (const c of m.cs.slice(1)) { const at = c.log.filter((x) => x.phase === 'NIGHT_ACTIONS' && x.at > nightStart && x.at < (c.log.find((y) => y.e === 'hostAnnouncement' && y.d.phase === 'MORNING')?.at ?? Infinity)); assert.equal(at.filter((x) => ['doorState', 'worldObjectState'].includes(x.e)).length, 0, 'door leak');
    assert.equal(at.filter((x) => x.e === 'playerMoved' && x.d.id === maf.id).length, 0, 'movement leak'); assert.equal(at.filter((x) => x.e === 'playerSleep' && x.d.id !== c.id).length, 0, 'sleep leak');
    for (const r of at.filter((x) => x.e === 'roomUpdated')) { const p = r.d.players.find((q) => q.id === maf.id), home = toWorld(maf.home.house, n, -2, -1.5); assert.ok(!p.position || Math.hypot(p.position.x - home.x, p.position.z - home.z) < .8, 'position leak'); assert.ok(Object.values(r.d.doors).every((o) => !o), 'door snapshot leak'); assert.equal(p.awake, undefined); }
    assert.ok(c.log.every((x) => x.e === 'privateRole' ? x.d.role !== 'MAFIA' : x.e !== 'roomUpdated' || x.d.players.every((p) => p.role === undefined)), 'role leak'); }
  assert.ok(m.cs.slice(1).every((c) => ![...c.journal.values()].some((e) => e.source === 'heard')), 'sounds are a gimmick and never written to the journal');
  // Morning: the open door is still physically visible, though there are no evidence clues or R inspect.
  const det = m.cs[2], vh = victim.home.house; await det.until((c) => c.st.phase === 'MORNING'); await wait(80); assert.equal(det.room.doors[vh], true, 'the open door is visible in the morning');
  m.close();
});
test('J. Late joiner is a spectator and plays the next match; names are unique; second match starts clean', async () => {
  const m = await match(six); const late = new Client(m.srv.port, 'P3'); await late.ready; const r = await late.ask('joinRoom', { name: 'P3', code: m.code, resumeToken: late.token }); late.id = r.selfId; assert.ok(r.ok && r.spectator);
  await wait(60); assert.equal(late.me().name, 'P3 2'); assert.equal(late.role, undefined); late.s.emit('submitVote', { targetId: m.cs[0].id });
  await m.night({ MAFIA: 3 }); await m.vote({ 1: 0, 2: 0, 4: 0, 5: 0, 0: null }); await m.cs[0].until((c) => c.results); m.cs[0].s.emit('nextRound'); await late.until((c) => c.st.phase === 'LOBBY');
  assert.equal(late.me().spectator, false); m.close(); late.s.close();
});

test('J2. Five players can start; Mafia and Detective sleep through night one only, and Doctor self-save on night one is free', async () => {
  const m = await match(['MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN'], { doctorRepeat: true }, { MIN_PLAYERS: '', TEST_QUIET: '1' }), turns = [];
  assert.equal(m.cs[0].room.minPlayers, 5);
  await m.night({ DOCTOR: 1, DETECTIVE: 0 }, (r) => { turns.push(r); assert.equal(m.cs[3].st.quietNight, true); });
  assert.ok(!turns.includes('MAFIA') && !turns.includes('DETECTIVE') && turns.includes('DOCTOR'), 'Mafia and Detective sleep on quiet night 1');
  assert.equal(m.alive().length, 5);
  assert.equal(m.cs[2].got('privateInvestigation').length, 0, 'Detective got no check on quiet night 1');
  await m.vote({ 0: null }); turns.length = 0;
  // Night 2: Doctor self-protect must STILL work (quiet night 1 didn't spend it)
  await m.night({ MAFIA: 1, DOCTOR: 1, DETECTIVE: 0 }, (r) => { turns.push(r); assert.equal(m.cs[4].st.quietNight, false); });
  assert.ok(turns.includes('MAFIA') && turns.includes('DETECTIVE'));
  assert.equal(m.cs[1].got('actionRejected').some((r) => /once per match/i.test(r.message)), false, 'Doctor self-protect still available on night 2');
  assert.equal(isAlive(m, 1), true, 'Doctor saved themselves on night 2');
  assert.equal(m.cs[2].got('privateInvestigation')[0].result, 'MAFIA');
  // Night 3: Doctor self-protect IS now spent
  await m.vote({ 0: null });
  await m.night({ MAFIA: 3, DOCTOR: 1 }, async (role) => {
    if (role !== 'DOCTOR') return;
    m.cs[1].s.emit('submitNightAction', { targetId: m.cs[1].id }); await wait(50);
    assert.ok(m.cs[1].got('actionRejected').some((r) => /once per match/i.test(r.message)), 'Doctor self-protect spent after night 2');
  });
  m.close();
});

test('J4. With six or more players the Mafia can kill on the first night', async () => {
  const m = await match(six, {}, { TEST_QUIET: '1' }), turns = []; await m.night({ MAFIA: 3 }, (r) => { turns.push(r); assert.equal(m.cs[4].st.quietNight, false); });
  assert.ok(turns.includes('MAFIA')); assert.equal(isAlive(m, 3), false); m.close();
  const close = await match(['MAFIA', 'MAFIA', 'MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN'], {}, { TEST_QUIET: '1' }); await close.night({ MAFIA: 5 }); assert.equal(close.alive().length, 7, 'one kill would win it before the first vote'); close.close();
});
test('J3. With "Doctor may repeat a target" off, no player is protected two nights in a row, night one included', async () => {
  const play = async (doctorRepeat) => {
    const m = await match(['MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN'], { doctorRepeat }, { MIN_PLAYERS: '', TEST_QUIET: '1' }), doc = m.cs[1], refused = [];
    const night = (first, then) => m.night({ MAFIA: then, DOCTOR: then }, async (role) => { if (role !== 'DOCTOR' || first == null) return; const had = doc.got('actionRejected').length; doc.s.emit('submitNightAction', { targetId: m.cs[first].id }); await wait(60); refused.push(doc.got('actionRejected').slice(had).some((x) => /two nights in a row/.test(x.message))); });
    await night(null, 4); await m.vote({ 0: null }); await night(4, 3); await m.vote({ 0: null }); if (!doctorRepeat) await night(3, 4);
    const alive = m.alive().length; m.close(); return { refused, alive };
  };
  const [off, on] = await Promise.all([play(false), play(true)]);
  assert.deepEqual(off.refused, [true, true], 'refused on nights two and three'); assert.equal(off.alive, 5, 'a player from two nights ago may be protected again');
  assert.deepEqual(on.refused, [false], 'allowed when the option is on');
});

// ---- Bugs found by the play-testing agents, kept as tests ----
test('K. Malformed messages never crash the server', async () => {
  const m = await match(six); const evil = m.cs[5]; for (const e of ['resumeSession', 'joinRoom', 'playerMove', 'doorState', 'worldInteraction', 'playerSeat', 'playerGesture', 'updateSettings', 'submitNightAction', 'submitVote', 'shareEvidence', 'answerSeat', 'setCharacter', 'hostSkip', 'matchLog']) { for (const bad of [null, 5, 'x', [], { toString: 1 }, { position: null }, { code: { toString: 1 } }]) evil.s.emit(e, bad, 'not a function'); await wait(120); }
  await wait(200); assert.equal(m.srv.p.exitCode, null, 'server still runs'); m.cs.forEach((c) => c.s.close()); m.srv.p.kill();
});
test('L. Awake and sleeping players look the same from a bed; sounds have three steps only', async () => {
  const m = await match(['MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN'], { nightSeconds: 3 }); await m.night({ MAFIA: 3 });
  const n = 6, me = m.cs[4], bed = (c) => toWorld(c.home.house, n, -2, -1.5), mine = bed(me); let seen = 0;
  for (const x of me.log.filter((y) => y.e === 'roomUpdated' && y.d.game.phase === 'NIGHT_ACTIONS')) for (const c of m.cs) { if (c === me) continue; const p = x.d.players.find((q) => q.id === c.id), b = bed(c), far = Math.hypot(b.x - mine.x, b.z - mine.z) > 16; assert.equal(p.position === null, far, `${c.name} differs`); seen++; }
  assert.ok(seen > 10); assert.ok(m.cs.every((c) => c.got('nightSound').every((s) => [4, 10, 24].includes(s.distance)))); m.close();
});
test('M. New link: two players let someone back into their own seat and role; the old key still wins', async () => {
  const m = await match(six, { discussionSeconds: 6 }, { TEST_GRACE: '20000' }); await m.cs[0].until((c) => c.st.phase === 'NIGHT_ACTIONS'); m.cs[2].s.close(); await wait(150);
  const back = new Client(m.srv.port, 'P2'); await back.ready; const r = await back.ask('joinRoom', { name: 'p2', code: m.code, resumeToken: back.token }); assert.ok(r.pending); await wait(80); const q = m.cs[0].got('seatRequest')[0]; assert.equal(q.name, 'P2');
  m.cs[1].s.emit('answerSeat', { id: q.id, ok: true }); await wait(80); m.cs[1].s.emit('answerSeat', { id: q.id, ok: true }); await wait(60); assert.equal(back.got('seatGranted').length, 0, 'one player is not enough'); m.cs[0].s.emit('answerSeat', { id: q.id, ok: true }); await back.until((c) => c.got('seatGranted').length);
  const s = await back.ask('resumeSession', { resumeToken: back.token }); assert.ok(s.ok); assert.equal(s.selfId, m.cs[2].id); await back.until((c) => c.role); assert.equal(back.role, 'DETECTIVE');
  const owner = new Client(m.srv.port, 'P2'); await owner.ready; assert.ok((await owner.ask('resumeSession', { resumeToken: m.cs[2].token })).ok); await back.until((c) => c.got('replaced').length); owner.s.close();
  const no = new Client(m.srv.port, 'P5'); await no.ready; const t = await no.ask('joinRoom', { name: 'P5', code: m.code, resumeToken: no.token }); assert.ok(!t.pending && t.spectator, 'a connected player cannot be claimed'); back.s.close(); no.s.close(); m.close();
});
longTest('N. The last night kill is announced, and a victim who leaves still has a name', async () => {
  const a = await match(['MAFIA', 'DOCTOR', 'CIVILIAN', 'CIVILIAN']); await a.night({ MAFIA: 2 }); if (a.cs[0].st.phase !== 'RESULTS') { await a.vote({}); await a.night({ MAFIA: 3 }); } await a.cs[0].until((c) => c.results); const last = a.cs[0].got('morningResult').at(-1); assert.ok(last.eliminated.name); assert.equal(a.cs[1].history.at(-1).night.died, last.eliminated.name); a.close();
  const b = await match(six, {}, { TEST_PAUSE: '.2' }); await b.cs[3].until((c) => c.st.phase === 'NIGHT_ACTIONS'); const nightOver = b.night({ MAFIA: 3 }).catch(() => {}); await b.cs[3].until((c) => c.got('youWereKilled').length); b.cs[3].s.emit('leaveRoom'); await nightOver; await b.cs[1].until((c) => c.got('morningResult').length); assert.equal(b.cs[1].got('morningResult')[0].eliminated.name, 'P3'); b.close();
});
longTest('O. A flood of moves cannot swallow a vote', async () => {
  const m = await match(six, { nightSeconds: 1 }); await m.night({}, null, true); await m.cs[1].until((c) => c.st.phase === 'VOTING'); for (let i = 0; i < 400; i++) m.cs[1].s.emit('playerMove', { position: { x: 0, y: 0, z: 9 } }); m.cs[1].s.emit('submitVote', { targetId: m.cs[4].id }); await m.cs[0].until((c) => c.st.phase !== 'VOTING'); assert.equal(m.cs[0].history[0].vote.votes[0].voter, 'P1'); m.close();
});

test('P. The dead see one blurred shadow moving across the village and in other houses, hidden near its own home; the living see nothing', async () => {
  const m = await match(['MAFIA', 'MAFIA', 'CIVILIAN', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN'], { infiltration: true, nightSeconds: 4 }, { QA_NO_SPEEDCHECK: '1' }); const n = 8, [a, b, dead] = m.cs;
  const at = (c, h, x, z) => c.s.emit('playerMove', { position: { ...toWorld(h, n, x, z), y: 0 }, moving: true });
  const kill = async (c, v) => { at(c, v.home.house, -.9, -1); await wait(40); c.s.emit('submitNightAction', { targetId: v.id }); };
  await m.night({}, async (r) => { if (r === 'MAFIA') { await kill(a, dead); await kill(b, dead); } }); assert.equal(isAlive(m, 2), false); assert.ok(m.cs.every((c) => !c.got('shadow').length), 'nobody was dead yet');
  await m.vote(Object.fromEntries([0, 1, 3, 4, 5, 6, 7].map((i) => [i, null]))); const own = a.home.house, victim = m.cs[5], other = m.cs[6];
  await m.night({}, async (r) => { if (r !== 'MAFIA') return;
    for (const z of [0, 2, 4, 6]) { at(a, own, 0, z); at(b, b.home.house, 0, z); await wait(20); }
    assert.equal(dead.got('shadow').length, 0, 'hidden near own house');
    b.s.emit('playerMove', { position: { x: 2, y: 0, z: 6 }, moving: true }); await wait(140);
    at(b, other.home.house, 0, 1); await wait(40); at(a, victim.home.house, 0, 1); await wait(200);
    await kill(b, victim); await kill(a, victim); await wait(40);
    at(b, b.home.house, 0, 4); await wait(40);
  });
  const seen = dead.got('shadow'); assert.ok(seen.length >= 3);
  for (const s of seen) { assert.ok(Object.keys(s).every((k) => ['house', 'x', 'z', 'act', 'hide'].includes(k))); assert.notEqual(s.house, b.home.house); assert.notEqual(s.house, own); if (s.hide) assert.deepEqual(s, { house: 0, hide: true }); }
  assert.ok(seen.some((s) => s.house === 0 && !s.hide && Number.isFinite(s.x)), 'outdoor movement is streamed live');
  assert.ok(seen.some((s) => s.house === other.home.house));
  assert.ok(seen.some((s) => s.act && s.house === victim.home.house));
  assert.deepEqual(seen.at(-1), { house: 0, hide: true });
  assert.equal(seen.filter((s) => s.act).length, 1, 'only one Mafia member is ever shown');
  for (const c of m.cs) if (c !== dead) assert.equal(c.got('shadow').filter(() => m.cs.indexOf(c) !== 5).length, 0, `${c.name} is alive and saw it`); m.close();
});
test('Q. Jester option: off by default, ties and doctor saves keep them in, loses to Mafia and Town', async () => {
  const srv = await server([], { TEST_ROLES: '', MIN_PLAYERS: '6' }), cs = Array.from({ length: 6 }, (_, i) => new Client(srv.port, `P${i}`)); await Promise.all(cs.map((c) => c.ready)); const made = await cs[0].ask('createRoom', { name: 'P0', resumeToken: cs[0].token });
  assert.equal(made.room.game.settings.jester, false); for (const c of cs.slice(1)) await c.ask('joinRoom', { name: c.name, code: made.room.code, resumeToken: c.token }); cs[1].s.emit('updateSettings', { jester: true }); await wait(60); assert.equal(cs[0].room.game.settings.jester, false, 'host only');
  cs[0].s.emit('updateSettings', { ...FAST, jester: true }); await wait(60); cs[0].s.emit('startMatch'); for (const c of cs) await c.until((x) => x.role); assert.deepEqual(cs.map((c) => c.role).sort(), ['CIVILIAN', 'CIVILIAN', 'DETECTIVE', 'DOCTOR', 'JESTER', 'MAFIA']);
  const maf = cs.find((c) => c.role === 'MAFIA'), jes = cs.find((c) => c.role === 'JESTER'); assert.ok(!JSON.stringify(maf.log).includes('JESTER'), 'the Mafia is not told'); assert.ok(cs.every((c) => c === jes || !JSON.stringify(c.log).includes('JESTER'))); cs.forEach((c) => c.s.close()); srv.p.kill();
  const roles = ['MAFIA', 'DOCTOR', 'DETECTIVE', 'JESTER', 'CIVILIAN', 'CIVILIAN'];
  const m = await match(roles, { jester: true }); await m.night({ MAFIA: 3, DOCTOR: 3, DETECTIVE: 3 }); assert.ok(isAlive(m, 3), 'the Doctor can save the Jester'); assert.equal(m.cs[2].got('privateInvestigation')[0].result, 'NOT_MAFIA');
  await m.vote({ 0: 3, 1: 3, 2: 0, 3: 0 }); assert.ok(isAlive(m, 3) && isAlive(m, 0), 'a tie removes nobody'); await m.night({ MAFIA: 3 }); assert.ok(!isAlive(m, 3)); assert.notEqual(m.cs[0].st.phase, 'RESULTS'); assert.ok(!JSON.stringify(m.cs[4].log).includes('JESTER'), 'role not revealed');
  await m.vote({ 1: 0, 2: 0, 4: 0, 5: 0 }); await m.cs[0].until((c) => c.results); assert.equal(m.cs[0].results.winner, 'TOWN'); assert.equal(m.cs[0].results.players[3].won, false); m.close();
});
test('R. Host drops for a moment: nobody else becomes host or gets the seat alone', async () => {
  const m = await match(six, {}, { TEST_GRACE: '20000' }); await m.cs[0].until((c) => c.st.phase === 'NIGHT_ACTIONS'); m.cs[0].s.close(); await wait(100);
  const spy = new Client(m.srv.port, 'P0'); await spy.ready; await spy.ask('joinRoom', { name: 'P0', code: m.code, resumeToken: spy.token }); await wait(60); const q = m.cs[1].got('seatRequest')[0]; m.cs[1].s.emit('answerSeat', { id: q.id, ok: true }); await m.cs[1].ask('resumeSession', { resumeToken: m.cs[1].token }); await wait(80);
  assert.equal(spy.got('seatGranted').length, 0); assert.equal(m.cs[1].room.hostId, m.cs[0].id, 'still the host'); assert.equal(m.cs[2].got('playerReconnected').length, 0);
  const me = new Client(m.srv.port, 'P0'); await me.ready; const r = await me.ask('resumeSession', { resumeToken: m.cs[0].token }); assert.ok(r.ok); assert.equal(r.room.hostId, m.cs[0].id); me.s.close(); spy.s.close(); m.close();
});
test('S. Doctor, Detective and Bodyguard walk freely at night, leave doors open and make noise right outside a sleeper; holding E keeps a door silent', async () => {
  const roles = ['MAFIA', 'DOCTOR', 'DETECTIVE', 'BODYGUARD', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN'], m = await match(roles, { infiltration: true, nightSeconds: 4, rolePreset: 'expanded' }, { QA_NO_SPEEDCHECK: '1' }), n = 8, walkers = { DOCTOR: 1, DETECTIVE: 2, BODYGUARD: 3 }, spot = {};
  await m.night({}, async (r) => { const c = m.cs[walkers[r]]; if (!c) return; const h = c.home.house, target = m.cs[4], th = target.home.house, go = async (house, x, z) => { c.s.emit('playerMove', { position: { ...toWorld(house, n, x, z), y: 0 }, moving: true, sprinting: true }); await wait(120); };
    const doors = () => target.got('nightSound').filter((s) => s.kind === 'DOOR').length, before = doors(); await go(th, 0, HOUSE.D / 2 + 1.2); c.s.emit('doorState', { house: th, open: true, quiet: true }); await wait(60); assert.equal(doors(), before, `${r}: holding E is silent`);
    c.s.emit('doorState', { house: th, open: false }); await wait(60); assert.ok(doors() > before, `${r}: a normal door right outside is heard`); await go(h, 0, 1.5); c.s.emit('doorState', { house: h, open: true }); for (const z of [3, 4.5, 6, 7.5]) await go(h, 0, z); assert.equal(c.got('positionCorrection').length, 0, `${r} was held back`); spot[r] = h; });
  assert.equal(Object.keys(spot).length, 3); const view = m.cs[5]; await view.until((c) => c.room.game.phase === 'MORNING'); for (const h of Object.values(spot)) assert.equal(view.room.doors[h], true, 'the door is still open at dawn');
  assert.ok(m.cs.every((c) => c.st.players.find((p) => p.id === c.id).alive)); m.close();
});

test('T. When a suspect leaves during the vote, their voters may choose again', async () => {
  const m = await match(six, { votingSeconds: 2 }); await m.night({}); await m.cs[1].until((c) => c.st.phase === 'VOTING'); for (const i of [0, 1, 2]) m.cs[i].s.emit('submitVote', { targetId: m.cs[5].id }); m.cs[3].s.emit('submitVote', { targetId: m.cs[4].id }); await wait(80);
  m.cs[5].s.emit('leaveRoom'); await m.cs[0].until((c) => c.got('actionState').some((a) => !a.submitted)); for (const i of [0, 1, 2]) m.cs[i].s.emit('submitVote', { targetId: m.cs[3].id }); await m.cs[1].until((c) => c.st.phase !== 'VOTING'); await wait(60); assert.ok(!isAlive(m, 3)); assert.ok(isAlive(m, 4)); m.close();
});
test('U. Hidden night turns, Doctor & Detective porch visits, Detective-last 3D trails, and no heard journal clues', async () => {
  const m = await match(['MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN'], { infiltration: true, footprints: true, nightSeconds: 6, returnSeconds: 1, gatherSeconds: 1 }, { QA_NO_SPEEDCHECK: '1' });
  const [maf, doc, det] = m.cs, victim = m.cs[3], n = 6, order = [];
  const moveTo = (c, h, x, z) => c.s.emit('playerMove', { position: { ...toWorld(h, n, x, z), y: 0 }, moving: true, sprinting: true });
  await m.night({}, async (role) => {
    order.push(role);
    for (const c of m.cs) if (c.role !== role) assert.equal(c.st.nightTurn, null, `${c.name} should not know ${role} is awake`);
    if (role === 'MAFIA') {
      moveTo(maf, maf.home.house, 0, 4); await wait(50);
      moveTo(maf, victim.home.house, -0.9, -1); await wait(50);
      maf.s.emit('submitNightAction', { targetId: victim.id }); await wait(60);
      moveTo(maf, maf.home.house, -1, -1); await wait(50);
    } else if (role === 'DOCTOR') {
      doc.s.emit('submitNightAction', { targetId: victim.id }); await wait(60);
      assert.ok(doc.got('actionRejected').some((r) => /porch|door/i.test(r.message)), 'Doctor must walk to porch');
      moveTo(doc, victim.home.house, 0, HOUSE.D / 2 + 1.2); await wait(50);
      doc.s.emit('submitNightAction', { targetId: victim.id }); await wait(60);
      moveTo(doc, doc.home.house, -1, -1); await wait(50);
    } else if (role === 'DETECTIVE') {
      det.s.emit('submitNightAction', { targetId: maf.id }); await wait(60);
      assert.ok(det.got('actionRejected').some((r) => /porch|door/i.test(r.message)), 'Detective must walk to porch');
      moveTo(det, maf.home.house, 0, HOUSE.D / 2 + 1.2); await wait(50);
      det.s.emit('submitNightAction', { targetId: maf.id }); await wait(60); det.s.emit('submitNightAction', { targetId: victim.id }); await wait(60);
      assert.equal(det.me().sleeping, false, 'the Detective may still follow the trails after checking a player');
    }
  });
  assert.equal(order.at(-1), 'DETECTIVE', 'Detective must wake last');
  assert.equal(isAlive(m, 3), true, 'Doctor porch protection saved the victim');
  assert.deepEqual(det.got('privateInvestigation').map((r) => [r.targetId, r.result]), [[maf.id, 'MAFIA']], 'one check a night, Mafia or not');
  for (const c of m.cs) if (c !== det) assert.equal(c.got('privateInvestigation').length, 0, 'investigation leaked');
  const notes = (c) => c.got('privateEvidence').filter((e) => e.kind === 'INVESTIGATION').map((e) => [e.targetId, e.result, e.round]); assert.deepEqual(notes(det), [[maf.id, 'MAFIA', 1]], 'the journal keeps the check for the list'); for (const c of m.cs) if (c !== det) assert.deepEqual(notes(c), []);
  assert.ok(det.got('detectiveTrails').length === 1 && det.got('detectiveTrails')[0].footprints.length > 0, 'Detective received 3D night trails');
  for (const c of m.cs) if (c !== det) assert.equal(c.got('detectiveTrails').length, 0, `${c.name} must not receive detectiveTrails`);
  for (const c of m.cs) for (const e of c.journal.values()) assert.notEqual(e.source, 'heard', 'heard sounds must not be written to the journal');
  m.close();
});
test('U3. Killing the framed player refunds the frame; 2 Mafia checks all teammates kill picks; mafiaFrameCount supports 1 or 2', async () => {
  // Default mafiaFrameCount is 2; test setting mafiaFrameCount: 1 and refunding when framed player is killed
  const m = await match(['MAFIA', 'MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN'], { mafiaFrame: true, mafiaFrameCount: 1 });
  const [m1, m2, , det, civA, civB] = m.cs;
  // Night 1: m1 frames civA (framesLeft -> 0). Both m1 and m2 kill civA -> strike refunds frame (framesLeft -> 1)!
  await m.night({}, async (role) => {
    if (role === 'MAFIA') {
      m1.s.emit('submitMafiaFrame', { targetId: civA.id }); await wait(50);
      assert.equal(m1.got('mafiaFrameSet').at(-1).framesLeft, 0);
      m1.s.emit('submitNightAction', { targetId: civA.id });
      m2.s.emit('submitNightAction', { targetId: civA.id }); await wait(60);
      assert.equal(m1.got('mafiaFrameRefunded').at(-1).framesLeft, 1, 'framer refunded when framed target killed');
      assert.equal(m2.got('mafiaFrameRefunded').at(-1).framesLeft, 1, 'teammate notified of refund');
    }
  });
  await m.vote({ 0: null, 1: null, 2: null, 3: null, 5: null, 6: null });
  // Night 2: m2 picks to kill civB first -> m1 CANNOT frame civB (teammate's kill pick!). Then m1 frames m.cs[6] instead.
  await m.night({}, async (role) => {
    if (role === 'MAFIA') {
      m2.s.emit('submitNightAction', { targetId: civB.id }); await wait(50);
      m1.s.emit('submitMafiaFrame', { targetId: civB.id }); await wait(50);
      assert.ok(m1.got('actionRejected').some((r) => /attacking tonight/i.test(r.message)), 'cannot frame teammate kill target');
      m1.s.emit('submitMafiaFrame', { targetId: m.cs[6].id }); await wait(50);
      assert.equal(m1.got('mafiaFrameSet').at(-1).framesLeft, 0, 'frame used on non-kill target');
      m1.s.emit('submitNightAction', { targetId: civB.id }); await wait(50);
    } else if (role === 'DETECTIVE') {
      det.s.emit('submitNightAction', { targetId: m.cs[6].id }); await wait(50);
    }
  });
  assert.equal(det.got('privateInvestigation').at(-1).result, 'MAFIA', 're-used refunded frame flipped Detective check');
  m.close();
});
test('U2. Doctor self-protect works only once per match; optional Mafia frame flips Detective result for that night', async () => {
  const m = await match(['MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN'], { mafiaFrame: true, doctorRepeat: true });
  const [maf, doc, det, civ] = m.cs;
  // Night 1: Doctor self-protects (ok), Mafia frames civ & kills P4, Detective checks civ -> reads MAFIA
  await m.night({}, async (role) => {
    if (role === 'DOCTOR') { doc.s.emit('submitNightAction', { targetId: doc.id }); await wait(50); }
    else if (role === 'MAFIA') {
      maf.s.emit('submitMafiaFrame', { targetId: civ.id }); await wait(50);
      assert.equal(maf.got('mafiaFrameSet').at(-1).framesLeft, 1);
      maf.s.emit('submitNightAction', { targetId: m.cs[4].id }); await wait(50);
    } else if (role === 'DETECTIVE') {
      det.s.emit('submitNightAction', { targetId: civ.id }); await wait(50);
    }
  });
  assert.equal(det.got('privateInvestigation').at(-1).result, 'MAFIA', 'framed villager reads as Mafia');
  assert.equal(isAlive(m, 4), false);
  await m.vote({ 0: null, 1: null, 2: null, 3: null, 5: null });
  // Night 2: Doctor self-protect is refused (even with doctorRepeat: true). Frame expired so Detective re-check reads NOT_MAFIA.
  await m.night({}, async (role) => {
    if (role === 'DOCTOR') {
      doc.s.emit('submitNightAction', { targetId: doc.id }); await wait(50);
      assert.ok(doc.got('actionRejected').some((r) => /once per match/i.test(r.message)), 'second self-protect refused');
      doc.s.emit('submitNightAction', { targetId: civ.id }); await wait(50);
    } else if (role === 'DETECTIVE') {
      det.s.emit('submitNightAction', { targetId: civ.id }); await wait(50);
    }
  });
  assert.equal(det.got('privateInvestigation').at(-1).result, 'NOT_MAFIA', 'frame only lasted that night');
  m.close();
});
test('V. Sleepers hear close-range sounds with direction; far sounds stay silent; the vote opens early when everyone is ready', async () => {
  const m = await match(six, { infiltration: true, nightSeconds: 3, discussionSeconds: 8 }, { QA_NO_SPEEDCHECK: '1' }), c = m.cs[3];
  await m.night({}, async (r) => {
    if (r !== 'MAFIA') return; const w = m.cs[0], h = w.home.house, th = c.home.house;
    const pFar = toWorld(h, 6, 0, HOUSE.D / 2 - .9);
    w.s.emit('playerMove', { position: { x: pFar.x, y: 0, z: pFar.z }, yaw: 0, facing: 0, moving: true }); await wait(80); w.s.emit('doorState', { house: h, open: true }); await wait(80);
    assert.equal(m.cs.slice(1).flatMap((x) => x.got('nightSound')).length, 0, 'far doors are not heard across the village');
    const pNear = toWorld(th, 6, 0, HOUSE.D / 2 + .8);
    w.s.emit('playerMove', { position: { x: pNear.x, y: 0, z: pNear.z }, yaw: 0, facing: 0, moving: true }); await wait(80); w.s.emit('doorState', { house: th, open: true }); await wait(80);
  });
  const heard = c.got('nightSound'); assert.ok(heard.length); assert.ok(heard.every((s) => ['left', 'right', 'ahead', 'behind'].includes(s.side) && Object.keys(s).length === 3));
  await c.until((x) => x.st.phase === 'DISCUSSION'); const t = Date.now(); m.cs.slice(0, 5).forEach((x) => x.s.emit('readyToVote', true)); m.cs[1].s.emit('readyToVote', false); await wait(300);
  assert.equal(c.st.phase, 'DISCUSSION', 'one person can keep talking'); assert.equal(c.st.readyToVote.length, 4);
  m.cs[1].s.emit('readyToVote', true); m.cs[5].s.close(); await c.until((x) => x.st.phase === 'VOTING'); assert.ok(Date.now() - t < 4000, 'someone who lost connection does not hold it up');
  m.close();
});
test('W. Every sleeper is offered the same dreams, impossible scores are turned down, and a dream never leaves a clue', async () => {
  const m = await match(six, { infiltration: true, nightSeconds: 3 }, { QA_NO_SPEEDCHECK: '1' }), [maf, doc, , good, bad, cheat] = m.cs, n = 6; const said = {}, stars = (score, count, over = false) => ({ kind: 'STARS', score, count, over });
  await m.night({}, async (r) => {
    if (r !== 'MAFIA') return;
    maf.s.emit('dreamStart', { kind: 'STARS' }); assert.equal((await maf.ask('dreamScore', stars(200, 20))).counted, false, 'nobody dreams while awake');
    for (const c of [good, bad]) c.s.emit('dreamStart', { kind: 'STARS' });
    const p = toWorld(maf.home.house, n, 0, HOUSE.D / 2 + 4); maf.s.emit('playerMove', { position: { x: p.x, y: 0, z: p.z }, yaw: 0, facing: 0, moving: true, crouched: true }); await wait(350);
    said.cheat = await cheat.ask('dreamScore', stars(200, 20)); said.fake = await good.ask('dreamScore', stars(9e9, 20)); said.fast = await good.ask('dreamScore', stars(90000, 9000)); said.good = await good.ask('dreamScore', stars(300, 20)); said.over = await bad.ask('dreamScore', stars(30, 3, true)); said.ended = await bad.ask('dreamScore', stars(60, 6));
    bad.s.emit('dreamStart', { kind: 'STARS' }); await wait(250); said.again = await bad.ask('dreamScore', stars(300, 20));
  });
  const no = { counted: false }, yes = { counted: true }; assert.deepEqual(said, { cheat: no, fake: no, fast: no, good: yes, over: yes, ended: no, again: yes });
  for (const c of m.cs) { const offers = c.got('dream'); assert.equal(offers.length, 1, `${c.name}: every role gets the same offer`); assert.deepEqual([...offers[0].kinds].sort(), [...DREAM_KINDS].sort()); }
  assert.ok(m.cs.every((c) => ![...c.journal.values()].some((e) => e.kind === 'DREAM'))); assert.ok(doc);
  m.close();
});
test('A dream goes on another night, and its score reaches the leaderboard only after the match', async () => {
  const m = await match(six, { nightSeconds: 3 }), [, , , a, b] = m.cs; let night = 0;
  const dream = async (r) => {
    if (r !== 'MAFIA') return; night++; a.s.emit('dreamStart', { kind: 'MOON', resume: true }); b.s.emit('dreamStart', { kind: 'MOON', resume: night === 1 }); await wait(250);
    if (night === 1) { assert.ok((await a.ask('dreamScore', { kind: 'MOON', score: 100, count: 10, pause: true })).counted); assert.ok((await b.ask('dreamScore', { kind: 'MOON', score: 70, count: 7 })).counted); return; }
    assert.ok((await a.ask('dreamScore', { kind: 'MOON', score: 260, count: 18 })).counted, 'the run of last night goes on');
    assert.ok((await b.ask('dreamScore', { kind: 'MOON', score: 20, count: 2, over: true })).counted, 'a new run starts from nothing');
  };
  await m.night({ MAFIA: 5 }, dream); await m.vote({}); await m.night({ MAFIA: 5 }, dream);
  for (const c of m.cs.slice(0, 5)) { assert.ok(c.got('dreamBoard').every((x) => !x.length), 'nobody alive learns during the match who was asleep'); assert.ok(c.got('dream').every((x) => !Object.keys(x.records).length)); }
  await m.vote({ 0: 1, 1: 0, 2: 0, 3: 0, 4: 0 }); await a.until((x) => x.results);
  assert.ok((await a.ask('dreamScore', { kind: 'MOON', score: 280, count: 19, pause: true })).counted, 'the last points of a run that the end cut off'); await wait(80); assert.equal(m.cs[2].got('matchDreams').at(-1).find((x) => x.name === 'P3').best.MOON, 280);
  const board = m.cs[1].got('dreamBoard').at(-1); assert.deepEqual(board.map((x) => [x.name, x.best]).sort(), [['P3', { MOON: 280 }], ['P4', { MOON: 70 }]]); assert.deepEqual(a.results.dreams.map((x) => x.name).sort(), ['P3', 'P4']); assert.doesNotMatch(JSON.stringify(board), /token/);
  const late = new Client(m.srv.port, 'Late'); await late.ready; assert.ok((await late.ask('joinRoom', { name: 'Late', code: m.code, resumeToken: late.token })).ok); await wait(100); assert.equal(late.got('dreamBoard').at(-1).length, 2, 'a newcomer sees the records of the room'); late.s.close();
  m.close();
});
test('The dead see the dream scores of the match, and the living do not', async () => {
  const m = await match(six, { nightSeconds: 3 }), [, , , ghost, sleeper, voted] = m.cs, best = (c, name) => c.got('dreamBoard').at(-1)?.find((x) => x.name === name)?.best.MOON, dream = async (c, count) => { c.s.emit('dreamStart', { kind: 'MOON' }); await wait(200); assert.ok((await c.ask('dreamScore', { kind: 'MOON', score: count * 10, count })).counted); };
  await m.night({ DOCTOR: 1, MAFIA: 3 }, async (r) => { if (r === 'MAFIA') { await dream(ghost, 5); await dream(sleeper, 9); } if (r === 'DETECTIVE') { assert.equal(best(ghost, 'P3'), 50, 'the victim sees their own score at once'); assert.equal(best(ghost, 'P4'), undefined, 'but not who dreamt tonight'); } });
  await wait(100); assert.equal(best(ghost, 'P4'), 90); for (const c of m.cs) if (c !== ghost) assert.ok(c.got('dreamBoard').every((x) => !x.length), c.name);
  await m.vote({ 0: 5, 1: 5, 2: 5, 4: 5, 5: 0 }); await wait(100); assert.equal(best(voted, 'P4'), 90, 'also after being voted out'); for (const i of [0, 1, 2, 4]) assert.ok(m.cs[i].got('dreamBoard').every((x) => !x.length)); m.close();
});
test('Ghosts talk, fly and bet among themselves; the living learn nothing', async () => {
  const m = await match(['MAFIA', 'DOCTOR', 'CIVILIAN', 'CIVILIAN', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN']), [maf, doc, ghost, second, alive] = m.cs, spy = new Client(m.srv.port, 'Spy'); await spy.ready; assert.ok((await spy.ask('joinRoom', { name: 'Spy', code: m.code, resumeToken: spy.token })).spectator);
  const at = { x: 1, y: 9, z: 2, yaw: 0 }, haunt = (c) => { c.s.emit('ghostMove', at); c.s.emit('ghostBet', { targetId: maf.id }); };
  await m.night({ MAFIA: 2 }, async (r) => { if (r === 'MAFIA') for (const c of [alive, spy]) haunt(c); });
  await ghost.until((c) => c.got('ghostState').length); ghost.s.emit('chatMessage', { text: 'LEAK day' });
  await m.vote({ 0: null, 1: null, 3: null, 4: null, 5: null, 6: null }); let asleep = false;
  await m.night({ MAFIA: 3 }, async () => { if (asleep) return; asleep = true;
    ghost.s.emit('chatMessage', { text: 'LEAK night' }); alive.s.emit('chatMessage', { text: 'from bed' }); ghost.s.emit('ghostMove', { ...at, y: 900 });
    haunt(ghost); ghost.s.emit('ghostBet', { targetId: doc.id }); ghost.s.emit('ghostBet', { targetId: ghost.id }); ghost.s.emit('ghostBet', { targetId: maf.id }); await wait(60); });
  assert.deepEqual(ghost.got('chatMessage').map((x) => x.text), ['LEAK day', 'LEAK night'], 'nobody else spoke, and a sleeper cannot');
  await second.until((c) => c.got('ghostState').length); await wait(60); assert.deepEqual(second.got('ghostState')[0].ghosts, [{ id: ghost.id, ...at }]); assert.deepEqual(second.got('chatHistory').at(-1).map((x) => x.text), ['LEAK day', 'LEAK night'], 'a new ghost can read back');
  second.s.emit('ghostMove', at); await ghost.until((c) => c.got('ghostMoved').length); assert.equal(ghost.got('ghostMoved')[0].id, second.id);
  second.s.close(); await wait(60); second.log = []; second.open(); await second.ready; assert.ok((await second.ask('resumeSession', { resumeToken: second.token })).ok); await second.until((c) => c.got('chatHistory').at(-1)?.length === 2);
  second.s.emit('ghostBet', { targetId: doc.id }); await wait(60); const before = JSON.stringify(m.cs.filter((c) => ![ghost, second].includes(c)).concat(spy).map((c) => c.log));
  for (const word of ['LEAK', 'ghostState', 'ghostMoved', 'ghostBet']) assert.ok(!before.includes(word), `${word} reached someone who is not a ghost`);
  await m.vote({ 0: 4, 1: 0, 4: 0, 5: 0, 6: 0 }); await maf.until((c) => c.results); assert.deepEqual(maf.results.bets, [{ id: ghost.id, right: 1, total: 1, name: 'P2' }, { id: second.id, right: 0, total: 1, name: 'P3' }]); spy.s.close(); m.close();
});

longTest('A victim is a ghost at once, while the night goes on; the living see no change, and a saved player is told nothing', async () => {
  const m = await match(six, { voice: true }), [, doc, det, victim, other, third] = m.cs, alive = (c, who) => c.st.players.find((p) => p.id === who.id).alive, seen = (c, who) => c.room.players.find((p) => p.id === who.id); let checked = false;
  victim.s.emit('voiceState', { key: 'key-victim', mic: 'on' }); await other.until((c) => seen(c, victim).voice);
  await m.night({ DOCTOR: 1, MAFIA: 3 }, async (role) => {
    if (role !== 'DETECTIVE') { assert.equal(victim.got('youWereKilled').length, 0); return; }
    checked = true; assert.equal(victim.got('youWereKilled').length, 1); assert.equal(victim.st.phase, 'NIGHT_ACTIONS'); assert.equal(alive(victim, victim), false); assert.equal(victim.got('ghostState').length, 1);
    victim.s.emit('chatMessage', { text: 'BOO' }); victim.s.emit('voiceState', { key: 'key-victim', mic: 'muted' }); await wait(60); assert.equal(victim.got('chatMessage').at(-1).text, 'BOO');
    for (const c of m.cs) if (c !== victim) { const p = seen(c, victim); assert.ok(alive(c, victim) && p.alive && p.sleeping && !p.body, `${c.name} can tell`); assert.equal(p.voice.mic, 'on'); assert.ok(!JSON.stringify(c.log).includes('BOO')); }
  });
  assert.ok(checked); assert.equal(alive(other, victim), false); assert.equal(other.got('morningResult')[0].eliminated.name, 'P3');
  await m.vote({ 0: null, 1: null, 2: null, 4: null, 5: null }); await m.night({ DOCTOR: 4, MAFIA: 4 }); assert.equal(other.got('youWereKilled').length, 0); assert.ok(isAlive(m, 4)); assert.ok(other.got('morningResult')[1].nobodyDied);
  await m.vote({ 0: null, 1: null, 2: null, 4: null, 5: null }); await m.night({ DOCTOR: 5, MAFIA: 2 }); assert.equal(det.got('privateWake').length, 2, 'a killed Detective does not wake'); assert.equal(isAlive(m, 2), false); assert.ok(alive(third, doc)); m.close();
});
test('Looks: checked by the server, the same for everybody, kept after a reconnect, and locked during a match', async () => {
  const srv = await server(['CIVILIAN', 'MAFIA'], { MIN_PLAYERS: '4', TEST_GRACE: '6000' }), a = new Client(srv.port, 'A'), b = new Client(srv.port, 'B'); await a.ready; await b.ready; const look = (c, id) => c.room.players.find((p) => p.id === id)?.character;
  const made = await a.ask('createRoom', { name: 'A', resumeToken: a.token, character: PRESETS[3].look }), code = made.room.code; a.id = made.selfId; a.room = made.room; assert.equal(look(a, a.id), PRESETS[3].look);
  const joined = await b.ask('joinRoom', { name: 'B', code, resumeToken: b.token, character: 'w:nobody.none.king.none.none.none.none:0.0.0.0.0' }); b.id = joined.selfId; b.room = joined.room; assert.equal(look(b, b.id), null); assert.equal(look(b, a.id), PRESETS[3].look);
  const mine = 'w:curls.tophat.samurai.monocle.wings.scarf.lantern:4.8.11.2.19'; b.s.emit('setCharacter', mine); await a.until((c) => look(c, b.id) === mine);
  for (const bad of ['Knight2', '<img>', 7, null, {}, mine + '0000']) b.s.emit('setCharacter', bad); await wait(150); assert.equal(look(a, b.id), mine);
  for (let i = 0; i < 6; i++) a.s.emit('addBot'); await a.until((c) => c.room.players.length === 8); const bots = a.room.players.filter((p) => p.isBot); assert.ok(bots.every((p) => validLook(p.character))); assert.equal(new Set(bots.map((p) => p.character)).size, 6, 'bots should look different');
  b.s.close(); await wait(200); const again = new Client(srv.port, 'B2'); await again.ready; const r = await again.ask('resumeSession', { resumeToken: b.token }); assert.ok(r.ok, r.error); await again.until((c) => c.room || r.room); assert.equal(look({ room: again.room || r.room }, b.id), mine);
  a.s.emit('updateSettings', FAST); again.s.emit('setReady', true); await wait(80); a.s.emit('startMatch'); await a.until((c) => c.role); again.s.emit('setCharacter', PRESETS[0].look); await wait(150); assert.equal(look(a, b.id), mine, 'no changing clothes during a match');
  a.s.close(); again.s.close(); assert.equal(srv.p.errors, ''); srv.p.kill();
});

test('Narrator calls: everyone hears whose turn it is, dead roles are still called, and the host can switch it off', async () => {
  const calls = (c, from = 0) => c.log.slice(from).filter((x) => x.d?.phase === 'NIGHT_ACTIONS').map((x) => x.d.calledRole).filter((r, i, a) => r && r !== a[i - 1]).sort();
  const m = await match(six), quiet = await match(six, { callRoles: false });
  await m.night({}); for (const c of m.cs) assert.deepEqual(calls(c), ['DETECTIVE', 'DOCTOR', 'MAFIA'], c.name); assert.equal(m.cs[4].st.calledRole, null, 'nobody is called by day');
  const doctor = six.indexOf('DOCTOR'), from = m.cs[4].log.length; await m.vote(Object.fromEntries(m.cs.map((_, i) => [i, i === doctor ? null : doctor]))); await m.night({}); assert.ok(!isAlive(m, doctor)); assert.deepEqual(calls(m.cs[4], from), ['DETECTIVE', 'DOCTOR', 'MAFIA'], 'a missing Doctor is not given away');
  await quiet.night({}); for (const c of quiet.cs) assert.deepEqual(calls(c), [], c.name); m.close(); quiet.close();
});

test('Agent finds: far doors stay private, late spectators may watch, one tab per player', async () => {
  // one browser key, one seat
  const m = await match(six, { infiltration: true, nightSeconds: 4, gatherSeconds: 3 }, { QA_NO_SPEEDCHECK: '1' }), n = 6, twin = new Client(m.srv.port, 'Twin'); await twin.ready;
  const no = await twin.ask('joinRoom', { name: 'Twin', code: m.code, resumeToken: m.cs[3].token }); assert.equal(no.ok, false); assert.match(no.error, /another tab/); assert.equal((await twin.ask('createRoom', { name: 'Twin', resumeToken: m.cs[3].token })).ok, false);
  const maf = m.cs[six.indexOf('MAFIA')], doc = m.cs[six.indexOf('DOCTOR')], out = (c, house) => { for (let i = 0; i < 2; i++) { const p = toWorld(house, n, 0, HOUSE.D / 2 + 4 + i); c.s.emit('playerMove', { position: { x: p.x, y: 0, z: p.z }, yaw: 0, facing: 0, moving: true, sprinting: true }); } };
  await m.night({}, async (role) => { if (role === 'MAFIA') { out(maf, maf.home.house); await wait(60); } if (role === 'DOCTOR') { const before = doc.got('doorState').length; for (let h = 1; h <= n; h++) if (h !== doc.home.house) doc.s.emit('doorState', { house: h, open: true }); await wait(80); assert.ok(doc.got('doorState').length - before <= 2, 'far doors are not told'); } });
  const late = new Client(m.srv.port, 'Late'); await late.ready; assert.ok((await late.ask('joinRoom', { name: 'Late', code: m.code, resumeToken: late.token })).spectator); late.s.close(); twin.s.close(); m.close();
});

test('Footprints: none by default, and the option gives only the Detective trails of whoever ran', async () => {
  const play = async (settings, sprinting) => {
    const m = await match(six, { infiltration: true, nightSeconds: 4, ...settings }, { QA_NO_SPEEDCHECK: '1' }), maf = m.cs[six.indexOf('MAFIA')], det = m.cs[six.indexOf('DETECTIVE')], sleeper = m.cs[3];
    await m.night({}, async (role) => { if (role !== 'MAFIA') return; const h = sleeper.home.house; for (const z of [1.2, 0.8]) { const p = toWorld(h, 6, 0, HOUSE.D / 2 + z); maf.s.emit('playerMove', { position: { x: p.x, y: 0, z: p.z }, yaw: 0, facing: 0, moving: true, sprinting }); } await wait(80); });
    await det.until((c) => c.st.phase === 'MORNING'); await wait(60);
    const others = m.cs.filter((c) => c !== det), out = { told: det.got('detectiveTrails').length, trail: det.got('detectiveTrails')[0]?.footprints.length || 0, leaked: others.flatMap((c) => c.got('detectiveTrails')).length, dawn: m.cs.flatMap((c) => c.got('dawnClues')).length, notes: m.cs.flatMap((c) => [...c.journal.values()]).filter((e) => /steps|footprint/i.test(e.clue)).length, heard: sleeper.got('nightSound').length };
    m.close(); return out;
  };
  const [byDefault, walked, ran] = await Promise.all([play({}, true), play({ footprints: true }, false), play({ footprints: true }, true)]);
  assert.equal(byDefault.told, 0, 'no trails by default, not even for the Detective'); assert.ok(byDefault.heard > 0, 'sleeper hears steps right outside');
  assert.equal(walked.told, 1); assert.equal(walked.trail, 0, 'walking leaves no trail'); assert.ok(ran.trail > 0, 'running leaves a trail');
  for (const x of [byDefault, walked, ran]) { assert.equal(x.leaked, 0, 'only the Detective sees trails'); assert.equal(x.dawn, 0, 'the village sees no prints'); assert.equal(x.notes, 0, 'no footstep notes'); }
});

test('Agent finds: in the lobby a new house never lands on somebody', async () => {
  const srv = await server(['CIVILIAN'], { QA_NO_SPEEDCHECK: '1' }), a = new Client(srv.port, 'A'), b = new Client(srv.port, 'B'); await a.ready; await b.ready; const made = await a.ask('createRoom', { name: 'A', resumeToken: a.token }); const at = toWorld(2, 2, 0, 0);
  a.s.emit('playerMove', { position: { x: at.x, y: 0, z: at.z }, yaw: 0, facing: 0, moving: true }); await wait(80); const r = await b.ask('joinRoom', { name: 'B', code: made.room.code, resumeToken: b.token }); assert.ok(r.ok); await a.until((c) => c.got('positionCorrection').some((x) => x.force)); const p = a.got('positionCorrection').at(-1).position; assert.ok(Math.hypot(p.x, p.z) < 9);
  a.s.close(); b.s.close(); assert.equal(srv.p.errors, ''); srv.p.kill();
});
longTest('Whoever jumped onto the table or a bed can walk around on it, from the very edge; walking in from the ground is refused', async () => {
  const srv = await server(['MAFIA']), c = new Client(srv.port, 'Hop'), n = 5; await c.ready; const made = await c.ask('createRoom', { name: 'Hop', resumeToken: c.token }); c.id = made.selfId; c.room = made.room; c.pos = { ...c.me().position };
  const send = async (x, z, jumping = false) => { c.pos = { x, z }; c.s.emit('playerMove', { position: { x, y: 0, z }, yaw: 0, facing: 0, moving: true, sprinting: true, jumping }); await wait(42); };
  const go = async (x, z) => { for (let i = 0; i < 200; i++) { const dx = x - c.pos.x, dz = z - c.pos.z, d = Math.hypot(dx, dz); if (d < .02) return; const k = Math.min(1, .24 / d); await send(c.pos.x + dx * k, c.pos.z + dz * k); } }, refused = () => c.got('positionCorrection').length;
  const path = (at) => [Math.sin(.26) * at, Math.cos(.26) * at];
  await go(...path(5)); await go(...path(3.8)); assert.equal(refused(), 0); await send(...path(3)); assert.equal(refused(), 1, 'from the ground');
  await go(...path(3.8)); await send(...path(3.6), true); await send(...path(3.4)); await go(...path(2.5)); await go(-2, -1); await go(...path(3.45)); await go(...path(2.9)); assert.equal(refused(), 1, 'on the table');
  await go(...path(4)); await send(...path(3)); assert.equal(refused(), 2, 'back on the ground');
  const W = (x, z) => { const p = toWorld(1, n, x, z); return [p.x, p.z]; }; await go(...path(6)); await go(...W(0, 5)); await go(...W(0, 3.8)); c.s.emit('doorState', { house: 1, open: true }); await wait(100); await go(...W(0, 1)); await go(...W(-.9, -1)); assert.equal(refused(), 2);
  await send(...W(-1.6, -1)); assert.equal(refused(), 3, 'into the bed from the floor'); await go(...W(-.95, -1)); await send(...W(-1.2, -1), true); await send(...W(-1.3, -1)); await go(...W(-2, -1.5)); await go(...W(-2.2, -.6)); await go(...W(-1.3, -1)); await go(...W(-1.8, -1)); assert.equal(refused(), 3, 'on the bed'); c.s.close();
});
test('Night replay: secret during the match, complete after it, and never there with role reveal off', async () => {
  const ask = (c, round) => new Promise((r) => c.s.emit('nightReplay', { round }, r));
  for (const roleReveal of [true, false]) {
    const m = await match(['MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN'], { roleReveal, infiltration: true, nightSeconds: 4 }, { QA_NO_SPEEDCHECK: '1' }), maf = m.cs[0], victim = m.cs[3];
    await m.night({ DOCTOR: 1 }, async (role) => { if (role !== 'MAFIA') return; const h = victim.home.house, p = toWorld(h, 4, -.9, -1); for (const at of [{ x: 0, z: 8 }, p]) { maf.s.emit('playerMove', { position: { x: at.x, y: 0, z: at.z }, yaw: 0, facing: 0, moving: true }); await wait(70); } maf.s.emit('submitNightAction', { targetId: victim.id }); await wait(60); });
    assert.equal(isAlive(m, 3), false); assert.equal(await ask(maf, 1), null, 'not during the match');
    await m.vote({ 0: 1, 1: 0, 2: 0 }); await maf.until((c) => c.results); const n = await ask(m.cs[2], 1);
    if (!roleReveal) { assert.equal(maf.results.replay, undefined); assert.equal(n, null); m.close(); continue; }
    assert.deepEqual(maf.results.replay, [1]); assert.equal(n.homes[victim.id], victim.home.house); assert.ok(n.paths[maf.id].length >= 9); assert.equal(n.paths[victim.id], undefined, 'slept');
    assert.ok(n.marks.some((x) => x.k === 'PICK' && x.role === 'MAFIA' && x.to === victim.id)); assert.ok(n.marks.some((x) => x.k === 'KILL' && x.to === victim.id)); assert.equal(await ask(maf, 9), null); m.close();
  }
});

test('Dynamic seats, Last Words spotlight, and wearable Last Match MVP Crown', async () => {
  const m = await match(['MAFIA', 'DOCTOR', 'DETECTIVE', 'CIVILIAN', 'CIVILIAN'], { lastWords: true }, { TEST_LAST_WORDS: '600' }), [maf, doc, det, c1, c2] = m.cs;
  const seats = m.cs.map((c) => c.room.players.find((p) => p.id === c.id).homeSeat).sort((a, b) => a - b);
  assert.deepEqual(seats, [0, 1, 2, 3, 4], 'every player gets one seat matching player count');
  await m.night({ DOCTOR: 1, MAFIA: 4 });
  await m.vote({ 0: 1, 1: 0, 2: 0, 3: 0 });
  const vr = doc.got('voteResult').at(-1);
  assert.equal(vr.lastWordsMs, 600); assert.equal(vr.eliminated.id, maf.id);
  maf.s.emit('chatMessage', { text: 'WAIT NO' }); await wait(80);
  assert.ok(doc.got('chatMessage').some((x) => x.text === 'WAIT NO'), 'doomed player can speak during Last Words');
  await doc.until((c) => c.results);
  const mvpId = doc.results.best[0]; assert.ok(mvpId);
  const mvpClient = m.cs.find((c) => c.id === mvpId);
  const inResults = doc.room.players.find((p) => p.id === mvpId);
  assert.equal(inResults.mvp, true); assert.equal(inResults.wearingCrown, true);
  m.cs[0].s.emit('nextRound'); await doc.until((c) => c.st.phase === 'LOBBY');
  assert.equal(doc.room.players.find((p) => p.id === mvpId).wearingCrown, true, 'crown stays on in lobby');
  mvpClient.s.emit('setCrown', false); await doc.until((c) => c.room.players.find((p) => p.id === mvpId).wearingCrown === false);
  assert.equal(doc.room.players.find((p) => p.id === mvpId).mvp, true);
  m.close();
});

test('Fun: a last letter is read only after death and only when switched on; the ball rolls for everybody; records are kept in a file', async () => {
  const { mkdtempSync, readFileSync, readdirSync } = await import('node:fs'), { tmpdir } = await import('node:os'), dir = `${mkdtempSync(`${tmpdir()}/rg5-`)}/data/records`;
  const m = await match(six, { letters: true }, { RECORDS_DIR: dir }), secret = 'It was P0 and I knew it', write = (i, text) => m.cs[i].ask('writeLetter', { text });
  assert.deepEqual(await write(3, `  ${secret}\u0000 `), { ok: true, text: secret }); assert.equal((await write(1, 'Still here')).ok, true);
  await m.night({ MAFIA: 3 }, async () => assert.equal((await write(3, 'Changed at night')).ok, false));
  for (const c of m.cs) await c.until((x) => x.got('morningResult').length); const dawn = m.cs[0].log.findIndex((x) => x.e === 'history' && x.d.length);
  for (const c of m.cs) { const at = c.log.findIndex((x) => x.e === 'morningResult'), h = c.log.findIndex((x) => x.e === 'history' && x.d?.[0]?.letters?.length); c.log.slice(0, Math.min(at, h)).forEach((x) => assert.ok(!JSON.stringify(x.d ?? '').includes(secret), `letter leaked in ${x.e}`)); assert.deepEqual(c.got('morningResult')[0].letter, { name: 'P3', text: secret }); }
  assert.ok(dawn > 0); assert.deepEqual(m.cs[0].history[0].letters, [{ name: 'P3', text: secret }]); assert.equal((await write(3, 'From beyond')).ok, false);
  await m.vote({ 0: 1, 1: 0, 2: 0, 4: 0, 5: 0 }); assert.equal(m.cs[1].got('voteResult')[0].letter, null, 'the Mafia wrote nothing');
  for (const c of m.cs) assert.ok(!JSON.stringify(c.log).includes('Still here'), 'a survivor\'s letter was sent');
  await m.cs[1].until((c) => c.results); const files = readdirSync(dir); assert.equal(files.length, 1); assert.match(files[0], /^[0-9a-f]{8}\.json$/); const saved = JSON.parse(readFileSync(`${dir}/${files[0]}`, 'utf8')).players; assert.equal(saved.length, 6); assert.equal(saved.find((p) => p.name === 'P0').won, 0); assert.equal(saved.find((p) => p.name === 'P0').lost, 1); assert.equal(saved.find((p) => p.name === 'P1').won, 1);
  assert.deepEqual(await new Promise((r) => m.cs[2].s.emit('getRecords', r)), saved);
  m.cs[0].s.emit('nextRound'); await m.cs[1].until((c) => c.st.phase === 'LOBBY' && c.got('ball').length); const b = m.cs[1].got('ball').at(-1), me = m.cs[1].me().position, n = m.cs[1].got('ball').length;
  m.cs[1].s.emit('kickBall', { dx: 1, dz: 0, power: 1 }); await wait(250); if (Math.hypot(b.x - me.x, b.z - me.z) > 2.7) assert.equal(m.cs[2].got('ball').length, m.cs[2].got('ball').filter((x) => !x.by).length, 'kicked from too far away');
  for (const bad of [null, 5, {}, { dx: 'a' }, { targetId: {} }]) { m.cs[1].s.emit('kickBall', bad); m.cs[1].s.emit('throwTomato', bad); m.cs[1].s.emit('writeLetter', bad); } m.cs[1].s.emit('getRecords'); m.cs[1].s.emit('getRecords', 'x'); await wait(100);
  assert.ok(m.cs[1].got('ball').length >= n); const thrown = await m.cs[1].ask('throwTomato', { targetId: m.cs[2].id }); assert.deepEqual(thrown, { left: null }); await m.cs[4].until((c) => c.got('splat').length); assert.equal(m.cs[4].got('splat')[0].hit, m.cs[2].id); for (const e of ['changeSide', 'leaveSide', 'nextSong']) for (const bad of [undefined, null, 5, {}]) m.cs[3].s.emit(e, bad); await wait(80); m.close();
});
test('Secret votes: only the numbers are told, in every message, and the vote still counts; reactions, photos and new emotes reach everybody', async () => {
  const m = await match(six, { secretVotes: true }); m.cs[2].s.emit('react', { i: 1 }); for (const bad of [null, {}, { i: 9 }, { i: '__proto__' }]) m.cs[3].s.emit('react', bad); m.cs[1].s.emit('photo'); await m.night({ MAFIA: 3, DOCTOR: 3 });
  await m.vote({ 0: 1, 1: 0, 2: 0, 3: 0, 4: 0, 5: null }); await m.cs[1].until((c) => c.results); const v = m.cs[1].got('voteResult')[0]; assert.equal(v.secret, true); assert.deepEqual(v.votes, []); assert.deepEqual(v.totals, [{ name: 'P0', n: 4 }, { name: 'P1', n: 1 }]); assert.equal(v.eliminated.name, 'P0'); assert.equal(v.skipped, 1);
  for (const c of m.cs) { assert.ok(!JSON.stringify(c.log.filter((x) => x.e !== 'matchResults')).includes('"voter"'), 'a vote leaked'); assert.equal(c.history[0].vote.secret, true); assert.ok(!JSON.stringify(await new Promise((r) => c.s.emit('matchLog', r))).includes('"voter"')); assert.equal(c.got('photo').length, 0, 'no photos during a match'); }
  assert.deepEqual(m.cs[4].got('reaction').filter((x) => x.i !== 1), []); assert.equal(m.cs[1].results.votes, 5); m.cs[1].s.emit('photo'); m.cs[2].s.emit('playerGesture', { gesture: 'SHAABI' }); m.cs[3].s.emit('playerGesture', { gesture: 'NOPE' }); await wait(120);
  assert.equal(m.cs[5].got('photo').length, 1); assert.ok(m.cs[5].got('playerGesture').some((x) => x.gesture === 'SHAABI') || !isAlive(m, 2)); assert.ok(!m.cs[5].got('playerGesture').some((x) => x.gesture === 'NOPE')); m.close();
});

test('Records in files: old, damaged and pulled files, and closing the window right after a change', async () => {
  const { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } = await import('node:fs'), { tmpdir } = await import('node:os'), data = mkdtempSync(`${tmpdir()}/rg5-`), dir = `${data}/records`; mkdirSync(dir); writeFileSync(`${data}/records.json`, JSON.stringify({ players: [{ name: 'Ali', played: 10, won: 6 }] }));
  const start = async (host) => { const srv = await server(['MAFIA'], { RECORDS_DIR: dir, RECORDS_HOST: host }), c = new Client(srv.port, 'Ali'); await c.ready; return { srv, c, list: async () => Object.fromEntries((await new Promise((r) => c.s.emit('getRecords', r))).map((p) => [p.name, p])) }; };
  const stop = (x) => new Promise((r) => { x.srv.p.on('exit', r); x.c.s.close(); x.srv.p.kill('SIGINT'); }), look = PRESETS[6].look;
  let a = await start('one'); assert.equal((await a.list()).Ali.won, 6); const made = await a.c.ask('createRoom', { name: 'Ali', resumeToken: a.c.token }); assert.ok(made.ok); a.c.s.emit('setCharacter', look); await wait(150); await stop(a); const mine = readdirSync(dir).filter((f) => f.endsWith('.json')); assert.equal(mine.length, 1, 'closed at once: nothing was saved'); assert.ok(!existsSync(`${data}/records.json`));
  a = await start('two'); assert.equal((await a.list()).Ali.won, 6, 'the old file counted twice'); assert.equal((await a.list()).Ali.look, look); writeFileSync(`${dir}/friend00.json`, JSON.stringify({ players: [{ name: 'Fawzy', played: 3, won: 1 }] })); await wait(5300); assert.equal((await a.list()).Fawzy.won, 1, 'a file pulled while the game runs'); await stop(a);
  const text = readFileSync(`${dir}/${mine[0]}`, 'utf8'); writeFileSync(`${dir}/${mine[0]}`, `<<<<<<< HEAD\n${text}=======\n{"name":"Zizo","played":2,"won":2},\n>>>>>>> main\n{"name":"half`); a = await start('one'); const saved = await a.list(); assert.equal(saved.Ali.won, 6); assert.equal(saved.Zizo.won, 2); assert.ok(readdirSync(dir).some((f) => f.endsWith('.broken'))); await stop(a);
});
test('A killed player who leaves before dawn is still heard: the last letter is read, and the match counts for them', async () => {
  const m = await match(six, { letters: true }); await m.cs[3].ask('writeLetter', { text: 'Look at P0' }); await m.night({ MAFIA: 3 }, async (role) => { if (role === 'DETECTIVE') { m.cs[3].s.emit('leaveRoom'); await wait(60); m.cs[3].s.close(); } });
  await m.cs[1].until((c) => c.got('morningResult').length); assert.deepEqual(m.cs[1].got('morningResult')[0].letter, { name: 'P3', text: 'Look at P0' }); await m.vote({ 0: 1, 1: 0, 2: 0, 4: 0, 5: 0 }); await m.cs[1].until((c) => c.results); const p = m.cs[1].results.players.find((x) => x.name === 'P3'); assert.equal(p.left, true); assert.equal(p.quit, false); assert.equal(p.won, true); m.close();
});

longTest('After the match the dead get up again and can walk, wave and play; the music and the score do not come back', async () => {
  const m = await match(['MAFIA', 'CIVILIAN', 'CIVILIAN', 'CIVILIAN']), [a, b] = m.cs; await m.night({}); await m.vote({ 0: 1, 1: 0, 2: 1, 3: 1 }); await a.until((c) => c.st.phase === 'NIGHT_ACTIONS' || c.results); if (!a.results) await m.night({ MAFIA: 2 }); await a.until((c) => c.results);
  const seen = () => a.st.players.find((p) => p.id === b.id).alive; assert.equal(seen(), false); b.s.emit('playerGesture', { gesture: 'WAVE' }); await wait(200); assert.equal(a.got('playerGesture').some((g) => g.id === b.id), false); await a.until((c) => seen() && c.got('playersPlaced').length, 6000); const spot = a.got('playersPlaced').at(-1).find((p) => p.id === b.id).position; assert.ok(Math.abs(Math.hypot(spot.x, spot.z) - 6.3) < .01);
  assert.equal(a.results.players.find((p) => p.id === b.id).alive, false, 'the report still says who died'); await wait(900); b.s.emit('playerGesture', { gesture: 'WAVE' }); b.s.emit('changeSide');
  // The server may drop a single step while the connection is busy, so P1 keeps walking, as a browser does.
  for (let k = 1.05; k < 1.3 && !a.got('playerMoved').some((p) => p.id === b.id); k += .02) { b.s.emit('playerMove', { position: { x: spot.x * k, y: 0, z: spot.z * k }, yaw: 0, moving: true }); await wait(60); }
  await a.until((c) => c.got('playerGesture').some((g) => g.id === b.id) && c.got('playerMoved').some((p) => p.id === b.id) && c.got('teams').at(-1).flat().includes(b.id));
  a.s.emit('endMatch'); await a.until((c) => c.st.phase === 'LOBBY'); await wait(100); assert.equal(a.got('playersPlaced').at(-1).length, 4); m.close();
});

describe('Matches', { concurrency: Math.min(24, availableParallelism() * 6) }, () => { for (const [name, play] of matches) it(name, () => players.run(new Set(), play)); });
