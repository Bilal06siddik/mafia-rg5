// The dreams a sleeper can play, without any drawing. The browser runs them; the server only needs the names, the length and the goals.
export const DREAM_SECONDS = 20, DREAM_KINDS = ['STARS', 'SHADOW', 'MOON'];
/** Score needed to remember the dream in the morning: stars caught, stumbles left, rings flown through. */
export const DREAM_GOAL = { STARS: 14, SHADOW: 1, MOON: 8 };
export const DREAM_W = 1600, DREAM_H = 900, GROUND = 740, BASKET_Y = 575; // every dream is drawn on a stage of this size
const STEP = 1 / 60, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const START = {
  STARS: () => ({ x: 800, vx: 0, stars: [], next: .6, made: 0, score: 0 }),
  SHADOW: () => ({ y: GROUND, vy: 0, logs: [], next: 1.6, safe: 0, run: 0, score: 3 }),
  MOON: () => ({ y: 450, vy: 0, rings: [], next: .5, last: 450, score: 0 }),
};
const PLAY = {
  // Run left and right under the falling stars. Every fifth thing that falls is a thorn, which costs a star.
  STARS(d, k, rng) {
    d.vx += ((k.right - k.left) * 980 - d.vx) * .16; d.x = clamp(d.x + d.vx * STEP, 200, DREAM_W - 200);
    if (d.t > d.next && d.t < DREAM_SECONDS - 2.2) { d.next += .72; d.made++; d.stars.push({ x: clamp((d.stars.at(-1)?.x ?? 800) + (rng() * 2 - 1) * 520, 250, DREAM_W - 250), y: -40, v: 400 + rng() * 90, thorn: d.made % 5 === 0 }); }
    for (const s of d.stars) { s.y += s.v * STEP; if (!s.hit && Math.abs(s.y - BASKET_Y) < 50 && Math.abs(s.x - d.x) < 88) { s.hit = true; d.score = Math.max(0, d.score + (s.thorn ? -1 : 1)); d.events.push(s.thorn ? 'bad' : 'good'); } }
    d.stars = d.stars.filter((s) => !s.hit && s.y < DREAM_H + 60);
  },
  // Jump over the logs. Each stumble lets the shadow come closer; the third one ends the dream.
  SHADOW(d, k, rng) {
    const speed = 640 + d.t * 13; d.run += speed * STEP; d.safe = Math.max(0, d.safe - STEP);
    if (k.up && d.y >= GROUND) { d.vy = -1260; d.events.push('jump'); }
    d.vy += (k.up && d.vy < 0 ? 3000 : 4300) * STEP; d.y += d.vy * STEP; if (d.y >= GROUND) { d.y = GROUND; d.vy = 0; } // holding the key jumps higher
    if (d.t > d.next && d.t < DREAM_SECONDS - 2) { d.next += 1.05 + rng() * .75; d.logs.push({ x: DREAM_W + 80, w: 54 + rng() * 40, h: 62 + rng() * 48 }); }
    for (const l of d.logs) { l.x -= speed * STEP; if (!d.safe && !l.hit && Math.abs(l.x - RUNNER_X) < l.w / 2 + 20 && d.y > GROUND - l.h + 12) { l.hit = true; d.safe = .9; d.score--; d.events.push('bad'); if (!d.score) d.over = true; } }
    d.logs = d.logs.filter((l) => l.x > -120);
  },
  // Hold to rise, let go to sink, and fly through the moon rings.
  MOON(d, k, rng) {
    d.vy = clamp(d.vy + (k.up ? -1700 : 1250) * STEP, -560, 520); d.y = clamp(d.y + d.vy * STEP, 70, DREAM_H - 90); if (d.y <= 70 || d.y >= DREAM_H - 90) d.vy = 0;
    if (d.t > d.next && d.t < DREAM_SECONDS - 3.2) { d.next += 1.35; d.last = clamp(d.last + (rng() * 2 - 1) * 330, 330, DREAM_H - 210); d.rings.push({ x: DREAM_W + 90, y: d.last }); }
    for (const r of d.rings) { r.x -= 470 * STEP; if (!r.done && r.x <= FLYER_X) { r.done = Math.abs(r.y - d.y) < 104 ? 'in' : 'out'; if (r.done === 'in') { d.score++; d.events.push('good'); } } }
    d.rings = d.rings.filter((r) => r.x > -120);
  },
};
export const RUNNER_X = 560, FLYER_X = 420;

export function newDream(kind, rng = Math.random) { return { kind, t: 0, rest: 0, over: false, events: [], rng, ...START[kind]() }; }
/** Moves the dream on by `dt` seconds. `keys`: { left, right, up }. What happened is added to d.events: good, bad, jump. */
export function stepDream(d, dt, keys = {}) {
  const k = { left: Number(Boolean(keys.left)), right: Number(Boolean(keys.right)), up: Boolean(keys.up) };
  for (d.rest += dt; d.rest >= STEP && !d.over; d.rest -= STEP) { d.t += STEP; PLAY[d.kind](d, k, d.rng); if (d.t >= DREAM_SECONDS) d.over = true; }
  return d;
}
export const dreamWon = (kind, score) => Number.isFinite(score) && score >= DREAM_GOAL[kind];
