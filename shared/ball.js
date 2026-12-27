// The football in the lobby. The server and every browser run this same code, so few messages keep them together.
import { TABLE_R, SEAT_R, WELL_R, wellSpot } from './world.js';

export const BALL_R = .24, GOAL = { at: 12.6, half: 1.7, height: 1.75 }, FIELD_R = 16.3, KICK_REACH = 1.7;
/** The goals stand about a quarter turn left and right of the well, each on a path, so no lamp is in front of them. Side 0 is red, side 1 is blue. */
export function goalSpots(n) {
  const w = wellSpot(n), a = Math.atan2(w.x, w.z), step = Math.PI * 2 / Math.max(n, 4), d = (Math.round(Math.PI / 2 / step - .5) + .5) * step;
  return [a + d, a - d].map((g) => ({ a: g, x: Math.sin(g) * GOAL.at, z: Math.cos(g) * GOAL.at }));
}
/** Kick-off is across the table from the well, as far from one goal as from the other. */
export function newBall(n) { const w = wellSpot(n), k = 8.2 / Math.hypot(w.x, w.z); return { x: -w.x * k, y: BALL_R, z: -w.z * k, vx: 0, vy: 0, vz: 0 }; }
export const rolling = (b) => Math.hypot(b.vx, b.vy, b.vz) > .02 || b.y > BALL_R + .01;

function bounceOff(b, x, z, r) {
  const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz) || 1e-4, min = r + BALL_R; if (d >= min) return;
  const nx = dx / d, nz = dz / d, into = b.vx * nx + b.vz * nz; b.x = x + nx * min; b.z = z + nz * min;
  if (into < 0) { b.vx -= 1.65 * into * nx; b.vz -= 1.65 * into * nz; }
}
function slice(b, n, dt) {
  const was = { x: b.x, z: b.z };
  b.vy -= 13 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  const r = Math.hypot(b.x, b.z), top = r < TABLE_R ? .785 : 0;
  if (b.y < top + BALL_R && was.x ** 2 + was.z ** 2 < TABLE_R ** 2 && top) { b.y = top + BALL_R; if (b.vy < 0) b.vy *= -.55; }
  if (b.y < BALL_R) { b.y = BALL_R; b.vy = b.vy < -1.1 ? -b.vy * .55 : 0; }
  if (b.y < .7 + BALL_R) bounceOff(b, 0, 0, b.y < .39 + BALL_R ? SEAT_R + .25 : TABLE_R);
  const w = wellSpot(n); if (b.y < 1.1) bounceOff(b, w.x, w.z, WELL_R);
  const out = Math.hypot(b.x, b.z); if (out > FIELD_R) { const nx = b.x / out, nz = b.z / out, v = b.vx * nx + b.vz * nz; b.x = nx * FIELD_R; b.z = nz * FIELD_R; if (v > 0) { b.vx -= 1.6 * v * nx; b.vz -= 1.6 * v * nz; } }
  const slow = Math.exp(-dt * (b.y <= BALL_R + .02 ? .85 : .12)); b.vx *= slow; b.vz *= slow;
  if (b.y <= BALL_R + .02 && Math.hypot(b.vx, b.vz) < .15) b.vx = b.vz = 0;
  // A goal is the line between the posts, crossed from the front.
  const spots = goalSpots(n);
  for (let side = 0; side < 2; side++) {
    const g = spots[side], ux = Math.sin(g.a), uz = Math.cos(g.a), before = was.x * ux + was.z * uz, now = b.x * ux + b.z * uz, along = b.x * uz - b.z * ux;
    if (before < GOAL.at && now >= GOAL.at && Math.abs(along) < GOAL.half - .1 && b.y < GOAL.height) return side;
  }
  return -1;
}
/** Moves the ball on. Returns the side whose goal it went into, or -1. */
export function stepBall(b, n, seconds) {
  for (let left = Math.min(seconds, .5); left > 1e-4;) { const dt = Math.min(left, .02); left -= dt; const side = slice(b, n, dt); if (side >= 0) return side; }
  return -1;
}
/** `power` 0 to 1. A soft touch stays on the ground, a hard one lifts off. Returns false when the ball is out of reach. */
export function kick(b, from, dx, dz, power, reach = KICK_REACH) {
  const d = Math.hypot(dx, dz); if (!Number.isFinite(d) || d < .01 || !Number.isFinite(power) || Math.hypot(b.x - from.x, b.z - from.z) > reach) return false;
  const p = Math.max(0, Math.min(1, power)), v = 3 + p * 11; b.vx = dx / d * v; b.vz = dz / d * v; b.vy = p > .5 ? 1.5 + p * 4 : b.vy; return true;
}
