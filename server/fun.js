// Things to do together that never touch the rules: the football in the lobby and the tomatoes.
import { newBall, stepBall, rolling, kick, goalSpots, KICK_REACH } from '../shared/ball.js';

export const TOMATOES = 3;                                                    // for each player at each meeting
const OPEN = ['LOBBY', 'RESULTS'], TALK = ['DISCUSSION', 'VOTING'];
const r2 = (v) => Math.round(v * 100) / 100;

/** `housesOf(room)`: how many houses stand right now. The goals move with them. */
export function createFun(io, housesOf, { clear = () => true, seen = () => {} } = {}) {
  const send = (room, extra = {}) => { const f = room.football, b = f.ball; io.to(room.code).emit('ball', { x: r2(b.x), y: r2(b.y), z: r2(b.z), vx: r2(b.vx), vy: r2(b.vy), vz: r2(b.vz), score: f.score, ...extra }); f.sentAt = Date.now(); };
  function football(room) {
    const n = housesOf(room); if (!room.football) room.football = { ball: newBall(n), score: [0, 0], n, sentAt: 0, goalAt: 0, last: null };
    const f = room.football; if (f.n !== n) { f.n = n; f.ball = newBall(n); f.goalAt = 0; send(room, { reset: true }); } return f;
  }
  /** One bot a side joins in while somebody is playing. It runs around the ball and shoots at the goal it attacks. */
  function botsPlay(room, f, dt, now) {
    const on = room.game.phase === 'LOBBY' && !f.goalAt && now - (f.playedAt || 0) < 14000, bots = [...room.players.values()].filter((p) => p.isBot && !p.sitting), team = [null, null];
    if (on) bots.forEach((b, i) => { const d = Math.hypot(b.position.x - f.ball.x, b.position.z - f.ball.z), side = i % 2; if (!team[side] || d < team[side].d) team[side] = { b, d }; });
    for (const b of bots) if (b.playing && !team.some((t) => t?.b === b)) { b.playing = false; seen(room, b.id, { id: b.id, position: b.position, yaw: b.yaw, facing: b.facing, moving: false }); }
    team.forEach((t, side) => {
      if (!t) return; const b = t.b, at = b.position, ball = f.ball, goal = goalSpots(f.n)[side]; b.playing = true; if (b.gesture) { b.gesture = null; io.to(room.code).emit('playerGesture', { id: b.id, gesture: null }); }
      const gx = goal.x - ball.x, gz = goal.z - ball.z, gd = Math.hypot(gx, gz) || 1, behind = { x: ball.x - gx / gd * .8, z: ball.z - gz / gd * .8 };
      const near = Math.hypot(ball.x - at.x, ball.z - at.z), ahead = ((ball.x - at.x) * gx + (ball.z - at.z) * gz) / (gd * (near || 1));
      if (near < 1.15 && ball.y < 1 && ahead > .1 && now - (b.kickedAt || 0) > 1300) { // the table is in the way of some shots: then go around it
        const mid = Math.abs(ball.x * gz - ball.z * gx) / gd < 4.6 && ball.x * gx + ball.z * gz < 0, r = Math.hypot(ball.x, ball.z) || 1, turn = ball.x * gz - ball.z * gx > 0 ? 1 : -1, miss = (Math.random() - .5) * .5;
        let dx = mid ? -ball.z / r * turn + ball.x / r * .25 : gx / gd, dz = mid ? ball.x / r * turn + ball.z / r * .25 : gz / gd; const c = Math.cos(miss), s = Math.sin(miss); [dx, dz] = [dx * c - dz * s, dx * s + dz * c];
        if (kick(ball, at, dx, dz, mid ? .3 : .4 + Math.random() * .3)) { b.kickedAt = now; f.last = b.id; send(room, { by: b.id }); }
      }
      const goto = near < 1.2 && ahead > .1 ? ball : behind; let dx = goto.x - at.x, dz = goto.z - at.z; const d = Math.hypot(dx, dz); if (d < .25) return; dx /= d; dz /= d;
      const r = Math.hypot(at.x, at.z); if (r < 5.6 && at.x * dx + at.z * dz < 0) { const k = at.x * dz - at.z * dx > 0 ? 1 : -1, out = r < 4.9 ? .7 : .1; dx = -at.z / r * k + at.x / r * out; dz = at.x / r * k + at.z / r * out; const l = Math.hypot(dx, dz); dx /= l; dz /= l; }
      const step = Math.min(d, 3.7 * dt), to = { x: at.x + dx * step, y: 0, z: at.z + dz * step }; if (Math.hypot(to.x, to.z) > 17 || !clear(room, at, to)) return;
      b.position = to; b.facing = Math.atan2(dx, dz); b.yaw = b.facing - Math.PI; seen(room, b.id, { id: b.id, position: to, yaw: b.yaw, facing: b.facing, moving: true });
    });
  }
  function tick(room, dt) {
    if (!OPEN.includes(room.game?.phase)) { for (const p of room.players?.values() || []) if (p.isBot) p.playing = false; return; } const f = football(room), now = Date.now(); botsPlay(room, f, dt, now);
    if (f.goalAt) { if (now - f.goalAt > 2200) { f.goalAt = 0; f.ball = newBall(f.n); send(room, { reset: true }); } return; }
    if (!rolling(f.ball)) return;
    const side = stepBall(f.ball, f.n, dt);
    if (side >= 0) { f.goalAt = now; const by = 1 - side; f.score[by]++; f.ball.vx *= .15; f.ball.vz *= .15; io.to(room.code).emit('goal', { by, name: room.players.get(f.last)?.name || 'Somebody', score: f.score }); send(room); }
    else if (!rolling(f.ball) || now - f.sentAt > 300) send(room);
  }
  function kickBall(room, pl, d) {
    if (!OPEN.includes(room.game?.phase) || !pl.connected || pl.sitting || pl.sleeping || typeof d !== 'object' || !d) return; const f = football(room), now = Date.now();
    if (f.goalAt || now - (pl.kickedAt || 0) < 180 || !kick(f.ball, pl.position, d.dx, d.dz, d.power, KICK_REACH + 1)) return; // a metre more than in the browser, for the delay on the way
    pl.kickedAt = now; f.playedAt = now; f.last = pl.id; send(room, { by: pl.id });
  }
  /** A tomato changes nothing but the mood. Everybody sees who threw it. */
  function throwTomato(room, pl, targetId) {
    const g = room.game, phase = g?.phase, at = room.players.get(targetId), now = Date.now(), living = (p) => g.alive.has(p.id);
    if (!g || g.settings.tomatoes === false || !at || at === pl || !pl.connected && !pl.isBot || pl.sleeping || now - (pl.tomatoAt || 0) < 900) return null;
    if (!OPEN.includes(phase) && !(TALK.includes(phase) && living(pl) && living(at))) return null;
    if (Math.hypot(at.position.x - pl.position.x, at.position.z - pl.position.z) > 22) return null;
    let left = null;
    if (TALK.includes(phase)) { if (pl.tomatoRound !== g.round) { pl.tomatoRound = g.round; pl.tomatoes = TOMATOES; } if (pl.tomatoes < 1) return { left: 0 }; left = --pl.tomatoes; }
    pl.tomatoAt = now; io.to(room.code).emit('tomato', { from: pl.id, to: at.id });
    // Bots do not take that sitting down.
    if (at.isBot && Math.random() < .6) setTimeout(() => { if (room.players.has(at.id) && room.players.has(pl.id) && room.game.phase === phase) throwTomato(room, at, pl.id); }, 1300 + Math.random() * 900);
    return { left };
  }
  const greet = (room, id) => { if (!OPEN.includes(room.game?.phase)) return; const f = football(room), b = f.ball; io.to(id).emit('ball', { ...b, score: f.score, reset: true }); };
  return { tick, kickBall, throwTomato, greet, goals: goalSpots };
}
