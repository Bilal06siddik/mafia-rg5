// The dreams a sleeper can play, without any drawing. The browser runs them; the server only needs the names and how fast points can come.
// A dream has no end of its own: it speeds up until three hearts are lost. `count` is what was caught, cleared or answered; `score` is the points for it.
import { MORE_LEVEL, MORE_NAME, MORE_RATE, moreDreams } from './dreams-more.js';

export const DREAM_NAME = { STARS: 'Falling stars', SHADOW: 'The shadow', MOON: 'Moon rings', SHEEP: 'Counting sheep', CLOUDS: 'Up in the clouds', TROUSERS: 'No trousers!', PILLOWS: 'Pillow tower', LANTERNS: 'Follow the lanterns', FALL: 'The endless fall', EXAM: 'Surprise exam', ...MORE_NAME };
export const DREAM_KINDS = Object.keys(DREAM_NAME);
export const DREAM_LEVEL = { STARS: 1, SHEEP: 1, MOON: 1, TROUSERS: 1, SHADOW: 2, CLOUDS: 2, PILLOWS: 2, EXAM: 2, LANTERNS: 3, FALL: 3, ...MORE_LEVEL }, LEVELS = ['', 'Easy', 'Medium', 'Hard'];
/** The most that can be counted in a second, with room to spare. The server turns down anything faster. */
export const DREAM_RATE = { STARS: 2.4, SHADOW: 1.6, MOON: 1.6, SHEEP: 2.6, CLOUDS: 1.6, TROUSERS: 3.2, PILLOWS: 2.6, LANTERNS: 9, FALL: 1.8, EXAM: 4, ...MORE_RATE };
export const LIVES = 3, MAX_COMBO = 5, HEAL_EVERY = 25, POINTS = 10, MAX_GAIN = POINTS * MAX_COMBO * 2; // MAX_GAIN: the most points one count can give
export const DREAM_W = 1600, DREAM_H = 900, GROUND = 740, BASKET_Y = 575; // every dream is drawn on a stage of this size
export const RUNNER_X = 560, FLYER_X = 420, FALLER_Y = 330;
export const FENCE_X = 800, CLOUD_GAP = 150, SWING = 320; // the sheep's fence, the height between two clouds, how far the pillow swings
const STEP = 1 / 60, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Every ten in a row without a mistake adds one to the combo, up to five times the points. */
export const comboOf = (d) => Math.min(MAX_COMBO, 1 + Math.floor(d.streak / 10));
/** 0 at the start, about 1 after three minutes. It never stops growing, so every run ends some day. */
export const hardness = (d) => 1 - Math.exp(-d.t / 70) + d.t / 1500;
/** From `a` at the start to `b` at hardness 1 and further, but never past `end`. */
const ramp = (d, a, b, end) => { const v = a + (b - a) * hardness(d); return b > a ? Math.min(v, end) : Math.max(v, end); };
function gain(d, worth = 1) { d.score += POINTS * comboOf(d) * worth; d.count++; d.streak++; d.events.push('good'); if (d.count % HEAL_EVERY === 0 && d.lives < LIVES) { d.lives++; d.events.push('heal'); } }
function slip(d) { d.streak = 0; d.lives--; d.events.push('bad'); if (d.lives <= 0) d.over = true; }

/** The next cloud up, always within reach of the one below. The higher ones drift. */
function addCloud(d, rng) { const n = (d.clouds.at(-1)?.n ?? 0) + 1; let x = (d.clouds.at(-1)?.home ?? 800) + (rng() < .5 ? -1 : 1) * (170 + rng() * 190); if (x < 330) x = 660 - x; if (x > DREAM_W - 330) x = 2 * (DREAM_W - 330) - x; d.clouds.push({ n, x, home: x, h: n * CLOUD_GAP, r: ramp(d, 108, 80, 62) }); }

/** One line of the exam: a sum that is right or slightly wrong. */
function question(d, rng) {
  const h = hardness(d), big = Math.round(8 + h * 30), n = (m) => 1 + Math.floor(rng() * m), kind = rng(); let a = n(big), b = n(big), sign = '+', answer = a + b;
  if (h > .12 && kind > .7) { a = 1 + n(Math.round(4 + h * 6)); b = 1 + n(8); sign = '×'; answer = a * b; } else if (kind > .4) { if (b > a) [a, b] = [b, a]; sign = '−'; answer = a - b; }
  const right = rng() < .5; if (!right) { const off = h > .35 && rng() < .35 ? 10 : n(3); answer += rng() < .5 && answer >= off ? -off : off; }
  return { text: `${a} ${sign} ${b} = ${answer}`, right };
}

const START = {
  STARS: () => ({ x: 800, vx: 0, stars: [], next: .6, made: 0 }),
  SHADOW: () => ({ y: GROUND, vy: 0, logs: [], next: 1.6, safe: 0, run: 0 }),
  MOON: () => ({ y: 450, vy: 0, rings: [], next: .5, last: 450 }),
  SHEEP: () => ({ sheep: [], next: .3, made: 0 }),
  CLOUDS: () => ({ x: 800, vx: 0, h: 0, vy: 900, clouds: [], top: 0, floor: -200 }),
  TROUSERS: () => ({ way: 0, best: 0, mood: 'away', until: 2, looked: 0, caught: false, moving: false, still: 0 }),
  PILLOWS: () => ({ phase: 0, x: 800, tower: [], drop: null, lost: [], wait: 0, perfect: -9 }),
  LANTERNS: (rng) => ({ seq: [Math.floor(rng() * 3), Math.floor(rng() * 3)], pos: 0, showing: true, clock: -.6, lit: -1, pressed: -1, pressedAt: -9 }),
  FALL: () => ({ x: 800, vx: 0, bars: [], next: .4, last: 800, fell: 0 }),
  EXAM: () => ({ q: null, left: 0, limit: 1, pause: .4, mark: '', markAt: -9 }),
};
const PLAY = {
  // Run left and right under the falling stars. Every fifth thing that falls is a thorn. Catching a thorn or dropping a star costs a heart.
  STARS(d, k, rng) {
    d.vx += ((k.right - k.left) * ramp(d, 980, 1250, 1500) - d.vx) * .16; d.x = clamp(d.x + d.vx * STEP, 200, DREAM_W - 200);
    if (d.t > d.next) { d.next = d.t + ramp(d, .78, .56, .42); d.made++; d.stars.push({ x: clamp((d.stars.at(-1)?.x ?? 800) + (rng() * 2 - 1) * 480, 250, DREAM_W - 250), y: -40, v: ramp(d, 400, 640, 1000) + rng() * 40, thorn: d.made % 5 === 0 }); }
    for (const s of d.stars) { s.y += s.v * STEP; if (s.done) continue; if (Math.abs(s.y - BASKET_Y) < 50 && Math.abs(s.x - d.x) < 88) { s.done = s.hit = true; if (s.thorn) slip(d); else gain(d); } else if (s.y > BASKET_Y + 60) { s.done = true; if (!s.thorn) slip(d); } }
    d.stars = d.stars.filter((s) => !s.hit && s.y < DREAM_H + 60);
  },
  // Jump over the logs. Each stumble lets the shadow come closer; the third one ends the dream.
  SHADOW(d, k, rng) {
    const speed = ramp(d, 640, 1100, 1700); d.run += speed * STEP; d.safe = Math.max(0, d.safe - STEP);
    if (k.up && d.y >= GROUND) { d.vy = -1260; d.events.push('jump'); }
    d.vy += (k.up && d.vy < 0 ? 3000 : 4300) * STEP; d.y += d.vy * STEP; if (d.y >= GROUND) { d.y = GROUND; d.vy = 0; } // holding the key jumps higher
    if (d.t > d.next) { d.next = d.t + ramp(d, 1.05, .92, .85) + rng() * ramp(d, .75, .45, .2); d.logs.push({ x: DREAM_W + 80, w: 54 + rng() * 40, h: 62 + rng() * 48 }); }
    for (const l of d.logs) { l.x -= speed * STEP; if (l.done) continue; if (!d.safe && Math.abs(l.x - RUNNER_X) < l.w / 2 + 20 && d.y > GROUND - l.h + 12) { l.done = true; d.safe = .9; slip(d); } else if (l.x < RUNNER_X - l.w / 2 - 20) { l.done = true; gain(d); } }
    d.logs = d.logs.filter((l) => l.x > -120);
  },
  // Hold to rise, let go to sink, and fly through the moon rings. A missed ring costs a heart.
  MOON(d, k, rng) {
    d.vy = clamp(d.vy + (k.up ? -1700 : 1250) * STEP, -560, 520); d.y = clamp(d.y + d.vy * STEP, 70, DREAM_H - 90); if (d.y <= 70 || d.y >= DREAM_H - 90) d.vy = 0;
    if (d.t > d.next) { d.next = d.t + ramp(d, 1.35, 1.05, .85); d.last = clamp(d.last + (rng() * 2 - 1) * 310, 330, DREAM_H - 210); d.rings.push({ x: DREAM_W + 90, y: d.last, r: ramp(d, 104, 84, 62) }); }
    for (const r of d.rings) { r.x -= ramp(d, 470, 700, 1100) * STEP; if (!r.done && r.x <= FLYER_X) { r.done = Math.abs(r.y - d.y) < r.r ? 'in' : 'out'; if (r.done === 'in') gain(d); else slip(d); } }
    d.rings = d.rings.filter((r) => r.x > -120);
  },
  // Count each sheep as it leaps the fence. Some are wolves. Counting a wolf or nothing at all, or missing a sheep, costs a heart.
  SHEEP(d, k, rng) {
    if (d.t > d.next) { d.next = d.t + ramp(d, .95, .7, .5) + rng() * ramp(d, .45, .35, .25); d.made++; d.sheep.push({ x: -100, v: ramp(d, 460, 700, 1100) + rng() * 120, wolf: d.made > 2 && rng() < .24 }); }
    for (const s of d.sheep) { s.x += s.v * STEP; if (!s.wolf && !s.counted && s.x > FENCE_X + 95) { s.counted = true; slip(d); } }
    if (k.tap && d.t > 1) { const s = d.sheep.filter((q) => !q.counted && Math.abs(q.x - FENCE_X) < 95).sort((a, b) => Math.abs(a.x - FENCE_X) - Math.abs(b.x - FENCE_X))[0]; if (s) s.counted = true; if (s && !s.wolf) { gain(d); s.number = d.count; } else slip(d); }
    d.sheep = d.sheep.filter((s) => s.x < DREAM_W + 120);
  },
  // Bounce from cloud to cloud while the mist rises from below. Falling into it costs a heart and puts you back on your highest cloud.
  CLOUDS(d, k, rng) {
    while ((d.clouds.at(-1)?.n ?? 0) < d.top + 9) addCloud(d, rng);
    d.vx += ((k.right - k.left) * 760 - d.vx) * .16; d.x = clamp(d.x + d.vx * STEP, 200, DREAM_W - 200);
    const was = d.h; d.vy -= 1500 * STEP; d.h += d.vy * STEP; d.floor = Math.max(d.floor + ramp(d, 45, 85, 125) * STEP, d.top * CLOUD_GAP - 620);
    for (const c of d.clouds) { if (c.n > 5) c.x = c.home + Math.sin(d.t * 1.3 + c.n) * ramp(d, 50, 100, 130); if (d.vy < 0 && was >= c.h && d.h < c.h && Math.abs(c.x - d.x) < c.r) { d.h = c.h; d.vy = 900; c.puff = d.t; if (c.n > d.top) { d.top = c.n; gain(d); } else d.events.push('jump'); } }
    if (d.h <= 0 && d.floor < 0) { d.h = 0; d.vy = 900; } // the bed, until the mist covers it
    if (d.h < d.floor) { const c = d.clouds.find((q) => q.n === Math.max(1, d.top)); d.x = c.x; d.vx = 0; d.h = c.h; d.vy = 900; d.floor = Math.min(d.floor, c.h - 330); slip(d); }
    d.clouds = d.clouds.filter((c) => c.n > d.top - 6);
  },
  // Sneak down the street in a nightshirt while the villagers look away. They grow suspicious first, then turn round. Steps while they are suspicious count double.
  TROUSERS(d, k, rng) {
    if (d.t > d.until) { d.mood = { away: 'unsure', unsure: 'look', look: 'away' }[d.mood]; d.until = d.t + { away: ramp(d, 1.1, .7, .45) + rng() * 1.3, unsure: ramp(d, .55, .36, .24), look: .8 + rng() * .5 }[d.mood]; d.caught = false; d.looked = d.t; }
    d.moving = Boolean(k.right) && !d.caught; d.still = d.moving || d.caught ? 0 : d.still + STEP;
    if (d.still > 5) { d.still = 0; slip(d); return; } // cold knees: nobody can stand there all night
    if (!d.moving) return;
    if (d.mood === 'look') { if (d.t - d.looked > .15) { d.caught = true; d.moving = false; slip(d); } return; }
    d.way += ramp(d, 1.3, 2, 2.8) * STEP; if (Math.floor(d.way) > d.best) { d.best = Math.floor(d.way); gain(d, d.mood === 'unsure' ? 2 : 1); }
  },
  // Drop the swinging pillow onto the tower. A miss costs a heart; landing it dead centre is worth double.
  PILLOWS(d, k) {
    d.phase += ramp(d, 2.2, 3.6, 5.5) * STEP; d.x = 800 + Math.sin(d.phase) * SWING; if (!d.drop) d.wait += STEP;
    if (!d.drop && ((k.tap && d.t > .6) || d.wait > 6)) { d.drop = { x: d.x, f: 0 }; d.wait = 0; d.events.push('jump'); } // wait too long and it slips
    if (d.drop && (d.drop.f += STEP / .4) >= 1) {
      const off = Math.abs(d.drop.x - (d.tower.at(-1) ?? 800)), perfect = off < 22;
      if (off < ramp(d, 105, 80, 55)) { d.tower.push(d.drop.x); if (perfect) d.perfect = d.t; gain(d, perfect ? 2 : 1); } else { d.lost.push({ x: d.drop.x, n: d.tower.length, t: d.t }); slip(d); }
      d.drop = null;
    }
    d.lost = d.lost.filter((p) => d.t - p.t < 1.5);
  },
  // Three lanterns light up in an order; play it back. The order grows by one every time.
  LANTERNS(d, k, rng) {
    d.clock += STEP;
    if (d.showing) {
      const beat = ramp(d, .58, .4, .28), i = Math.floor(d.clock / beat), was = d.lit; d.lit = d.clock >= 0 && i < d.seq.length && d.clock % beat < beat * .72 ? d.seq[i] : -1; if (d.lit >= 0 && was < 0) d.events.push(`note${d.lit}`);
      if (i >= d.seq.length) { d.showing = false; d.pos = 0; d.clock = 0; d.lit = -1; } return;
    }
    const again = () => { d.showing = true; d.clock = -.8; }, press = k.tapLeft ? 0 : k.tap ? 1 : k.tapRight ? 2 : -1;
    if (press < 0) { if (d.clock > 4) { slip(d); again(); } return; }
    d.pressed = press; d.pressedAt = d.t; d.clock = 0; if (press !== d.seq[d.pos]) { slip(d); again(); return; }
    gain(d); if (++d.pos === d.seq.length) { d.seq.push(Math.floor(rng() * 3)); again(); }
  },
  // Falling, falling: steer through the gaps between the floors.
  FALL(d, k, rng) {
    const speed = ramp(d, 430, 720, 1150); d.fell += speed * STEP; d.vx += ((k.right - k.left) * ramp(d, 900, 1150, 1400) - d.vx) * .16; d.x = clamp(d.x + d.vx * STEP, 230, DREAM_W - 230);
    if (d.t > d.next) { d.next = d.t + ramp(d, 1.3, .98, .78); d.last = clamp(d.last + (rng() < .5 ? -1 : 1) * (180 + rng() * 330), 380, DREAM_W - 380); d.bars.push({ x: d.last, y: DREAM_H + 60, w: ramp(d, 330, 230, 165) }); }
    for (const b of d.bars) { b.y -= speed * STEP; if (!b.done && b.y <= FALLER_Y) { b.done = Math.abs(b.x - d.x) < b.w / 2 - 16 ? 'in' : 'out'; if (b.done === 'in') gain(d); else slip(d); } }
    d.bars = d.bars.filter((b) => b.y > -60);
  },
  // You forgot to study. Is the sum right or wrong? The bell gives less time for every page.
  EXAM(d, k, rng) {
    if (d.pause > 0) { d.pause -= STEP; if (d.pause <= 0) { d.q = question(d, rng); d.left = d.limit = ramp(d, 4.5, 2.6, 1.3); } return; }
    d.left -= STEP; const said = k.tapRight ? true : k.tapLeft ? false : null; if (said === null && d.left > 0) return;
    const good = said === d.q.right; d.mark = good ? '✓' : '✗'; d.markAt = d.t; d.pause = good ? .22 : .7; if (good) gain(d); else slip(d);
  },
};

{ const more = moreDreams({ STEP, W: DREAM_W, H: DREAM_H, clamp, ramp, hardness, gain, slip }); Object.assign(START, more.START); Object.assign(PLAY, more.PLAY); }

export function newDream(kind, rng = Math.random) { return { kind, t: 0, rest: 0, over: false, events: [], rng, score: 0, count: 0, streak: 0, lives: LIVES, held: {}, ...START[kind](rng) }; }
/** Moves the dream on by `dt` seconds. `keys`: { left, right, up }. What happened is added to d.events: good, bad, jump, heal, and note0 to note2 for the lanterns. */
export function stepDream(d, dt, keys = {}) {
  const k = { left: Number(Boolean(keys.left)), right: Number(Boolean(keys.right)), up: Boolean(keys.up) };
  // The taps are only true on the step where the key goes down, so holding it does nothing in the timing dreams.
  for (d.rest += dt; d.rest >= STEP && !d.over; d.rest -= STEP) { d.t += STEP; k.tap = k.up && !d.held.up; k.tapLeft = Boolean(k.left) && !d.held.left; k.tapRight = Boolean(k.right) && !d.held.right; d.held = { up: k.up, left: k.left, right: k.right }; PLAY[d.kind](d, k, d.rng); }
  return d;
}

// ---- keeping score -------------------------------------------------------------------------
const whole = (v) => Number.isSafeInteger(v) && v >= 0;
/** Can this run have come from `before` to `now` ({ score, count }), after `ms` of dreaming in all? */
export function believable(kind, before, now, ms) {
  return whole(now?.score) && whole(now?.count) && now.count >= before.count && now.score - before.score >= (now.count - before.count) * POINTS && now.score - before.score <= (now.count - before.count) * MAX_GAIN && now.count <= DREAM_RATE[kind] * ms / 1000 + 3;
}
/** The leaderboard over all dreams: the sum of a player's best runs, and how many records they hold. `list`: [{ id, name, best: { kind: score } }] */
export function rankDreamers(list) {
  const top = (k) => Math.max(0, ...list.map((p) => p.best[k] || 0));
  return list.map((p) => ({ ...p, total: DREAM_KINDS.reduce((n, k) => n + (p.best[k] || 0), 0), crowns: DREAM_KINDS.filter((k) => p.best[k] && p.best[k] === top(k)).length })).filter((p) => p.total).sort((a, b) => b.total - a.total || b.crowns - a.crowns);
}
