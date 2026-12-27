// Things to do together that never touch the rules: football in teams, tomatoes and the gramophone.
import { newBall, stepBall, rolling, kick, goalSpots, GOAL, KICK_REACH } from '../shared/ball.js';
import { DANCES } from '../shared/emotes.js';

export const TOMATOES = 3, GOALS_TO_WIN = 5;                                  // for each player at each meeting; for a football match
const up = (g, id) => g.phase === 'LOBBY' || g.alive.has(id) || Boolean(g.risen?.has(id)); // on their feet, also those who got up again after the match
const OPEN = ['LOBBY', 'RESULTS'], TALK = ['DISCUSSION', 'VOTING'], HIT = .8;  // how close to the aimed spot somebody has to be, in metres
const r2 = (v) => Math.round(v * 100) / 100, gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** `housesOf(room)`: how many houses stand right now. The goals move with them. `scored(player)`: a person scored for their own team. */
export function createFun(io, housesOf, { clear = () => true, seen = () => {}, scored = () => {}, later = setTimeout } = {}) {
  const all = (room, event, data) => io.to(room.code).emit(event, data);
  const send = (room, extra = {}) => { const f = room.football, b = f.ball; all(room, 'ball', { x: r2(b.x), y: r2(b.y), z: r2(b.z), vx: r2(b.vx), vy: r2(b.vy), vz: r2(b.vz), score: f.score, ...extra }); f.sentAt = Date.now(); };
  function football(room) {
    const n = housesOf(room); if (!room.football) room.football = { ball: newBall(n), score: [0, 0], n, sentAt: 0, goalAt: 0, last: null, side: new Map(), told: '[[],[]]' };
    const f = room.football; if (f.n !== n) { f.n = n; f.ball = newBall(n); f.goalAt = 0; if (f.won) { f.won = false; f.score = [0, 0]; } send(room, { reset: true }); } return f;
  }

  // ---- teams: people first, then bots fill both sides until they are equal -------------------------------------------------------
  const people = (room, f, side) => [...f.side].filter(([id, s]) => s === side && !room.players.get(id)?.isBot).length;
  /** Puts somebody on the side with fewer people, or on `want`. */
  function join(room, f, pl, want = null) { const side = want ?? (people(room, f, 0) <= people(room, f, 1) ? 0 : 1); if (f.side.get(pl.id) === side) return; f.side.set(pl.id, side); pl.ballAt = Date.now(); io.to(pl.id).emit('notice', { message: `You play for ${side ? 'Blue' : 'Red'}. J changes sides.` }); }
  function teams(room, f, now) {
    for (const [id] of f.side) { const p = room.players.get(id); if (p && !p.isBot && p.moving && now - (p.lastMoveAt || 0) < 1500) p.ballAt = now; } // running along counts as playing, also without touching the ball
    const on = room.game.phase === 'LOBBY' && [...f.side].some(([id]) => { const p = room.players.get(id); return p && !p.isBot && p.connected && now - (p.ballAt || 0) < 20000; });
    for (const [id] of f.side) { const p = room.players.get(id); if (!p || !p.connected || !p.isBot && now - (p.ballAt || 0) > 60000 || p.isBot && !on) f.side.delete(id); }
    if (on) {
      const bots = [...room.players.values()].filter((p) => p.isBot && !p.sitting), a = people(room, f, 0), b = people(room, f, 1), each = Math.max(Math.floor((a + b + bots.length) / 2), a, b), need = [each - a, each - b];
      for (const p of bots) { const s = f.side.get(p.id); if (s === undefined) continue; if (need[s] > 0) need[s]--; else f.side.delete(p.id); } // whoever already plays stays on that side
      for (const p of bots) { if (f.side.has(p.id)) continue; const s = need[0] >= need[1] ? 0 : 1; if (need[s] > 0) { need[s]--; f.side.set(p.id, s); } }
    }
    const list = [0, 1].map((s) => [...f.side].filter(([, x]) => x === s).map(([id]) => id)), key = JSON.stringify(list); if (key !== f.told) { f.told = key; all(room, 'teams', list); } return list;
  }
  function stand(room, b) { if (!b.playing) return; b.playing = false; seen(room, b.id, { id: b.id, position: b.position, yaw: b.yaw, facing: b.facing, moving: false }); }
  function walk(room, b, to, dt, speed) {
    const at = b.position; let dx = to.x - at.x, dz = to.z - at.z; const d = Math.hypot(dx, dz); if (d < .25) { if (b.stepping) { b.stepping = false; seen(room, b.id, { id: b.id, position: at, yaw: b.yaw, facing: b.facing, moving: false }); } return; } dx /= d; dz /= d;
    const r = Math.hypot(at.x, at.z); if (r < 5.6 && at.x * dx + at.z * dz < 0) { const k = at.x * dz - at.z * dx > 0 ? 1 : -1, out = r < 4.9 ? .7 : .1; dx = -at.z / r * k + at.x / r * out; dz = at.x / r * k + at.z / r * out; const l = Math.hypot(dx, dz); dx /= l; dz /= l; } // around the table
    const step = Math.min(d, speed * dt), next = { x: at.x + dx * step, y: 0, z: at.z + dz * step }; if (Math.hypot(next.x, next.z) > 17 || !clear(room, at, next)) return;
    b.position = next; b.stepping = true; b.facing = Math.atan2(dx, dz); b.yaw = b.facing - Math.PI; seen(room, b.id, { id: b.id, position: next, yaw: b.yaw, facing: b.facing, moving: true });
  }
  /** Red guards goal 0 and attacks goal 1, Blue the other way round. One bot chases, one keeps the goal, the others stay between the ball and their goal. */
  function botsPlay(room, f, list, dt, now) {
    const ball = f.ball, spots = goalSpots(f.n), playing = new Set();
    if (!f.goalAt) list.forEach((ids, side) => {
      const bots = ids.map((id) => room.players.get(id)).filter((p) => p?.isBot); if (!bots.length) return; const own = spots[side], goal = spots[1 - side];
      const chaser = [...bots].sort((p, q) => gap(p.position, ball) - gap(q.position, ball))[0], rest = bots.filter((b) => b !== chaser), keeper = ids.length > 1 ? rest.sort((p, q) => gap(p.position, own) - gap(q.position, own))[0] : null;
      bots.forEach((b, i) => {
        playing.add(b); b.playing = true; if (b.gesture) { b.gesture = null; all(room, 'playerGesture', { id: b.id, gesture: null }); }
        const at = b.position, gx = goal.x - ball.x, gz = goal.z - ball.z, gd = Math.hypot(gx, gz) || 1, near = gap(ball, at), ahead = ((ball.x - at.x) * gx + (ball.z - at.z) * gz) / (gd * (near || 1));
        if (near < 1.15 && ball.y < 1 && (ahead > .1 || b === keeper) && now - (b.kickedAt || 0) > 1300) { // the table is in the way of some shots: then go around it
          const cross = ball.x * gz - ball.z * gx, mid = Math.abs(cross) / gd < 4.6 && ball.x * gx + ball.z * gz < 0, r = Math.hypot(ball.x, ball.z) || 1, turn = cross > 0 ? 1 : -1, miss = (Math.random() - .5) * .5;
          let dx = mid ? -ball.z / r * turn + ball.x / r * .25 : gx / gd, dz = mid ? ball.x / r * turn + ball.z / r * .25 : gz / gd; const c = Math.cos(miss), s = Math.sin(miss); [dx, dz] = [dx * c - dz * s, dx * s + dz * c];
          if (kick(ball, at, dx, dz, b === keeper ? .6 : mid ? .3 : .4 + Math.random() * .3)) { b.kickedAt = now; f.last = b.id; f.lastSide = side; send(room, { by: b.id }); }
        }
        if (b === keeper) { const ux = Math.sin(own.a), uz = Math.cos(own.a), side_ = Math.max(-1.3, Math.min(1.3, ball.x * uz - ball.z * ux)); return walk(room, b, near < 2 ? ball : { x: ux * (GOAL.at - .8) + uz * side_, z: uz * (GOAL.at - .8) - ux * side_ }, dt, 3.4); }
        if (b === chaser) return walk(room, b, near < 1.2 && ahead > .1 ? ball : { x: ball.x - gx / gd * .8, z: ball.z - gz / gd * .8 }, dt, 3.7);
        const k = .35 + (i % 3) * .18, wide = (i % 2 ? 1 : -1) * 2.6, ox = own.x - ball.x, oz = own.z - ball.z, od = Math.hypot(ox, oz) || 1; walk(room, b, { x: ball.x + ox * k - oz / od * wide, z: ball.z + oz * k + ox / od * wide }, dt, 3);
      });
    });
    for (const b of room.players.values()) if (b.isBot && b.playing && !playing.has(b)) stand(room, b);
  }
  function tick(room, dt) {
    if (!OPEN.includes(room.game?.phase)) { for (const p of room.players?.values() || []) if (p.isBot) p.playing = false; if (room.football) { room.football.side.clear(); room.football.score = [0, 0]; room.football.won = false; } if (room.song) { room.song = null; all(room, 'song', { name: null }); } return; }
    const f = football(room), now = Date.now(); botsPlay(room, f, teams(room, f, now), dt, now);
    if (f.goalAt) { if (now - f.goalAt > (f.won ? 5000 : 2200)) { f.goalAt = 0; if (f.won) { f.won = false; f.score = [0, 0]; } f.ball = newBall(f.n); send(room, { reset: true }); } return; }
    if (!rolling(f.ball)) return;
    const side = stepBall(f.ball, f.n, dt);
    if (side >= 0) {
      const by = 1 - side, who = room.players.get(f.last), own = Boolean(who) && f.lastSide === side; f.goalAt = now; f.score[by]++; f.won = f.score[by] >= GOALS_TO_WIN; f.ball.vx *= .15; f.ball.vz *= .15; if (who && !who.isBot && !own) scored(room, who);
      all(room, 'goal', { by, own, won: f.won, name: who?.name || 'Somebody', score: f.score }); send(room);
    } else if (!rolling(f.ball) || now - f.sentAt > 300) send(room);
  }
  function kickBall(room, pl, d) {
    if (!OPEN.includes(room.game?.phase) || !pl.connected || pl.sitting || pl.sleeping || typeof d !== 'object' || !d) return; const f = football(room), now = Date.now();
    if (f.goalAt || now - (pl.kickedAt || 0) < 180 || !kick(f.ball, pl.position, d.dx, d.dz, d.power, KICK_REACH + 1)) return; // a metre more than in the browser, for the delay on the way
    pl.kickedAt = pl.ballAt = now; f.last = pl.id; if (!f.side.has(pl.id)) join(room, f, pl); f.lastSide = f.side.get(pl.id); send(room, { by: pl.id });
  }
  /** J: join, or change sides, as long as both sides can still be made equal. */
  function changeSide(room, pl) {
    if (!OPEN.includes(room.game?.phase) || pl.sitting || !up(room.game, pl.id) || Date.now() - (pl.sideAt || 0) < 600) return; pl.sideAt = Date.now(); const f = football(room), mine = f.side.get(pl.id); if (mine === undefined) return join(room, f, pl);
    const after = people(room, f, 1 - mine) + 1 - (people(room, f, mine) - 1), bots = room.game.phase === 'LOBBY' ? [...room.players.values()].filter((p) => p.isBot).length : 0; if (after > 1 && bots < after) { io.to(pl.id).emit('notice', { message: 'The sides would not be equal. Somebody has to come over first.' }); return; } join(room, f, pl, 1 - mine);
  }
  const leaveSide = (room, pl) => room.football?.side.delete(pl.id);

  // ---- tomatoes: they fly to a spot, not to a person ------------------------------------------------------------------------------
  /** `aim`: { targetId } or { x, z }. Whoever stands at that spot when it lands gets it. It changes nothing but the mood. */
  function throwTomato(room, pl, aim) {
    const g = room.game, phase = g?.phase, now = Date.now(), living = (p) => g.alive.has(p.id), talk = TALK.includes(phase);
    if (!g || g.settings.tomatoes === false || !pl.connected && !pl.isBot || pl.sleeping || now - (pl.tomatoAt || 0) < 900 || !(OPEN.includes(phase) || talk && living(pl))) return null;
    const target = aim?.targetId === undefined ? null : room.players.get(aim.targetId); if (aim?.targetId !== undefined && (!target || target === pl || talk && !living(target))) return null;
    const to = target ? target.position : aim; if (!Number.isFinite(to?.x) || !Number.isFinite(to?.z)) return null; const far = gap(to, pl.position); if (far > 24) return null;
    let left = null; if (talk) { if (pl.tomatoRound !== g.round) { pl.tomatoRound = g.round; pl.tomatoes = TOMATOES; } if (pl.tomatoes < 1) return { left: 0 }; left = --pl.tomatoes; }
    pl.tomatoAt = now; const n = room.tomatoes = (room.tomatoes || 0) + 1, spot = { x: r2(to.x), z: r2(to.z) }, ms = Math.round(Math.max(420, far * 88));
    all(room, 'tomato', { n, from: pl.id, ...spot, high: target ? (target.sitting ? 1.12 : 1.36) : .05, ms }); later(() => land(room, pl, n, spot, phase, target), ms); return { left };
  }
  function land(room, pl, n, spot, phase, target) {
    const g = room.game; if (g.phase !== phase && !(TALK.includes(g.phase) && TALK.includes(phase))) { all(room, 'splat', { n, hit: null, ...spot }); return; }
    const hit = [...room.players.values()].filter((p) => p !== pl && !p.sleeping && up(g, p.id) && gap(p.position, spot) < HIT).sort((p, q) => gap(p.position, spot) - gap(q.position, spot))[0]; all(room, 'splat', { n, hit: hit?.id || null, ...spot });
    const cross = hit?.isBot ? hit : target?.isBot ? target : null; // bots do not take that sitting down
    if (cross && !pl.isBot && Math.random() < .6) later(() => { if (room.players.has(cross.id) && room.players.has(pl.id) && room.game.phase === phase) throwTomato(room, cross, { targetId: pl.id }); }, 1300 + Math.random() * 900);
  }

  // ---- the gramophone ---------------------------------------------------------------------------------------------------------------
  function nextSong(room, pl) { if (!OPEN.includes(room.game?.phase) || pl.sleeping || Date.now() - (room.songAt || 0) < 500) return; room.songAt = Date.now(); const i = DANCES.indexOf(room.song); room.song = DANCES[i + 1] || null; all(room, 'song', { name: room.song, by: pl.name }); }

  const greet = (room, id) => { if (!OPEN.includes(room.game?.phase)) return; const f = football(room); io.to(id).emit('ball', { ...f.ball, score: f.score, reset: true }); io.to(id).emit('teams', JSON.parse(f.told)); io.to(id).emit('song', { name: room.song || null }); };
  return { tick, kickBall, changeSide, leaveSide, throwTomato, nextSong, greet, goals: goalSpots };
}
