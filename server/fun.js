// Things to do together that never touch the rules: the football in the lobby and the tomatoes.
import { newBall, stepBall, rolling, kick, goalSpots, KICK_REACH } from '../shared/ball.js';

export const TOMATOES = 3;                                                    // for each player at each meeting
const OPEN = ['LOBBY', 'RESULTS'], TALK = ['DISCUSSION', 'VOTING'];
const r2 = (v) => Math.round(v * 100) / 100;

/** `housesOf(room)`: how many houses stand right now. The goals move with them. */
export function createFun(io, housesOf) {
  const send = (room, extra = {}) => { const f = room.football, b = f.ball; io.to(room.code).emit('ball', { x: r2(b.x), y: r2(b.y), z: r2(b.z), vx: r2(b.vx), vy: r2(b.vy), vz: r2(b.vz), score: f.score, ...extra }); f.sentAt = Date.now(); };
  function football(room) {
    const n = housesOf(room); if (!room.football) room.football = { ball: newBall(n), score: [0, 0], n, sentAt: 0, goalAt: 0, last: null };
    const f = room.football; if (f.n !== n) { f.n = n; f.ball = newBall(n); f.goalAt = 0; send(room, { reset: true }); } return f;
  }
  function tick(room, dt) {
    if (!OPEN.includes(room.game?.phase)) return; const f = football(room), now = Date.now();
    if (f.goalAt) { if (now - f.goalAt > 2200) { f.goalAt = 0; f.ball = newBall(f.n); send(room, { reset: true }); } return; }
    if (!rolling(f.ball)) return;
    const side = stepBall(f.ball, f.n, dt);
    if (side >= 0) { f.goalAt = now; const by = 1 - side; f.score[by]++; f.ball.vx *= .15; f.ball.vz *= .15; io.to(room.code).emit('goal', { by, name: room.players.get(f.last)?.name || 'Somebody', score: f.score }); send(room); }
    else if (!rolling(f.ball) || now - f.sentAt > 300) send(room);
  }
  function kickBall(room, pl, d) {
    if (!OPEN.includes(room.game?.phase) || !pl.connected || pl.sitting || pl.sleeping || typeof d !== 'object' || !d) return; const f = football(room), now = Date.now();
    if (f.goalAt || now - (pl.kickedAt || 0) < 180 || !kick(f.ball, pl.position, d.dx, d.dz, d.power, KICK_REACH + 1)) return; // a metre more than in the browser, for the delay on the way
    pl.kickedAt = now; f.last = pl.id; send(room, { by: pl.id });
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
