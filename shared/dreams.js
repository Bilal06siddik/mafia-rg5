// The dreams a sleeper can play, without any drawing. The browser runs them; the server only needs the names, the length and the goals.
export const DREAM_SECONDS = 20, DREAM_KINDS = ['STARS', 'SHADOW', 'MOON', 'SHEEP', 'CLOUDS', 'TROUSERS', 'PILLOWS'];
/** Score needed to remember the dream in the morning: stars caught, stumbles left, rings flown through, sheep counted, clouds climbed, steps towards home, pillows stacked. */
export const DREAM_GOAL = { STARS: 14, SHADOW: 1, MOON: 8, SHEEP: 9, CLOUDS: 10, TROUSERS: 10, PILLOWS: 7 };
export const DREAM_W = 1600, DREAM_H = 900, GROUND = 740, BASKET_Y = 575; // every dream is drawn on a stage of this size
export const FENCE_X = 800, CLOUD_GAP = 150, SWING = 320; // the sheep's fence, the height between two clouds, how far the pillow swings
const STEP = 1 / 60, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** A stack of clouds, each within reach of the one below. The higher ones drift. */
function cloudPath(rng) { const list = []; let x = 800; for (let i = 1; i <= 24; i++) { x += (rng() < .5 ? -1 : 1) * (170 + rng() * 190); if (x < 330) x = 660 - x; if (x > DREAM_W - 330) x = 2 * (DREAM_W - 330) - x; list.push({ x, home: x, h: i * CLOUD_GAP }); } return list; }

const START = {
  STARS: () => ({ x: 800, vx: 0, stars: [], next: .6, made: 0, score: 0 }),
  SHADOW: () => ({ y: GROUND, vy: 0, logs: [], next: 1.6, safe: 0, run: 0, score: 3 }),
  MOON: () => ({ y: 450, vy: 0, rings: [], next: .5, last: 450, score: 0 }),
  SHEEP: () => ({ sheep: [], next: .3, made: 0, score: 0 }),
  CLOUDS: (rng) => ({ x: 800, vx: 0, h: 0, vy: 900, clouds: cloudPath(rng), score: 0 }),
  TROUSERS: () => ({ way: 0, best: 0, mood: 'away', until: 2, looked: 0, caught: false, moving: false, score: 0 }),
  PILLOWS: () => ({ phase: 0, x: 800, tower: [], drop: null, lost: [], score: 0 }),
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
  // Count each sheep as it leaps the fence. Some are wolves; counting a wolf, or nothing at all, costs a sheep.
  SHEEP(d, k, rng) {
    if (d.t > d.next && d.t < DREAM_SECONDS - 2.4) { d.next += .95 + rng() * .45; d.made++; d.sheep.push({ x: -100, v: 460 + rng() * 140, wolf: d.made % 5 === 4 }); }
    for (const s of d.sheep) s.x += s.v * STEP;
    if (k.tap && d.t > 1) { const s = d.sheep.filter((q) => !q.counted && Math.abs(q.x - FENCE_X) < 95).sort((a, b) => Math.abs(a.x - FENCE_X) - Math.abs(b.x - FENCE_X))[0], good = s && !s.wolf; if (s) s.counted = true; d.score = Math.max(0, d.score + (good ? 1 : -1)); if (good) s.number = d.score; d.events.push(good ? 'good' : 'bad'); }
    d.sheep = d.sheep.filter((s) => s.x < DREAM_W + 120);
  },
  // Bounce from cloud to cloud. Missing one only means falling back to a lower one, or into bed.
  CLOUDS(d, k) {
    d.vx += ((k.right - k.left) * 760 - d.vx) * .16; d.x = clamp(d.x + d.vx * STEP, 200, DREAM_W - 200);
    const was = d.h; d.vy -= 1500 * STEP; d.h += d.vy * STEP;
    d.clouds.forEach((c, i) => { if (i > 4) c.x = c.home + Math.sin(d.t * 1.3 + i) * 55; if (d.vy < 0 && was >= c.h && d.h < c.h && Math.abs(c.x - d.x) < 108) { d.h = c.h; d.vy = 900; c.puff = d.t; const up = i + 1 > d.score; if (up) d.score = i + 1; d.events.push(up ? 'good' : 'jump'); } });
    if (d.h <= 0) { d.h = 0; d.vy = 900; }
  },
  // Sneak home in a nightshirt while the villagers look away. They grow suspicious first, then turn round.
  TROUSERS(d, k, rng) {
    if (d.t > d.until) { d.mood = { away: 'unsure', unsure: 'look', look: 'away' }[d.mood]; d.until = d.t + { away: 1.1 + rng() * 1.3, unsure: .55, look: .9 + rng() * .5 }[d.mood]; d.caught = false; d.looked = d.t; }
    const home = d.way >= DREAM_GOAL.TROUSERS; d.moving = Boolean(k.right) && !d.caught && !home;
    if (!d.moving) return;
    if (d.mood === 'look') { if (d.t - d.looked > .15) { d.caught = true; d.moving = false; d.way = Math.max(0, d.way - 2); d.events.push('bad'); } }
    else { d.way = Math.min(DREAM_GOAL.TROUSERS, d.way + 1.25 * STEP); if (Math.floor(d.way) > d.best) { d.best = Math.floor(d.way); d.events.push('good'); } }
    d.score = Math.floor(d.way);
  },
  // Drop the swinging pillow onto the tower. A miss knocks the top one off.
  PILLOWS(d, k) {
    d.phase += (2.2 + d.score * .04) * STEP; d.x = 800 + Math.sin(d.phase) * SWING;
    if (k.tap && !d.drop && d.t > 1) { d.drop = { x: d.x, f: 0 }; d.events.push('jump'); }
    if (d.drop && (d.drop.f += STEP / .4) >= 1) {
      const hit = Math.abs(d.drop.x - (d.tower.at(-1) ?? 800)) < 105;
      if (hit) d.tower.push(d.drop.x); else { d.lost.push({ x: d.drop.x, n: d.score, t: d.t }); if (d.tower.length) d.lost.push({ x: d.tower.pop(), n: d.score - 1, t: d.t }); }
      d.drop = null; d.score = d.tower.length; d.events.push(hit ? 'good' : 'bad');
    }
    d.lost = d.lost.filter((p) => d.t - p.t < 1.5);
  },
};
export const RUNNER_X = 560, FLYER_X = 420;

export function newDream(kind, rng = Math.random) { return { kind, t: 0, rest: 0, over: false, events: [], rng, ...START[kind](rng) }; }
/** Moves the dream on by `dt` seconds. `keys`: { left, right, up }. What happened is added to d.events: good, bad, jump. */
export function stepDream(d, dt, keys = {}) {
  const k = { left: Number(Boolean(keys.left)), right: Number(Boolean(keys.right)), up: Boolean(keys.up) };
  // `tap` is only true on the step where the key goes down, so holding it does nothing in the timing dreams.
  for (d.rest += dt; d.rest >= STEP && !d.over; d.rest -= STEP) { d.t += STEP; k.tap = k.up && !d.held; d.held = k.up; PLAY[d.kind](d, k, d.rng); if (d.t >= DREAM_SECONDS) d.over = true; }
  return d;
}
export const dreamWon = (kind, score) => Number.isFinite(score) && score >= DREAM_GOAL[kind];
