// Fifteen more dreams: five easy, five medium, five hard. Like the first ten in dreams.js, without any drawing. src/dreams-more.js draws them.
export const MORE_NAME = {
  SOCKS: 'Sock sorter', FISH: 'Night fishing', MOLES: 'Monsters under the bed', PUMP: 'Balloon pump', RIVER: 'River hop',
  ROPE: 'Tightrope', TRAFFIC: 'Flying bed traffic', JUGGLE: 'Moon juggler', HUNT: 'Nightmare hunter', ORBIT: 'Planet jump',
  FLIP: 'Upside down', SNAKE: 'Star snake', WALLS: 'Closing walls', MIRROR: 'Two dreamers', DRUMS: 'Dream drums',
};
export const MORE_LEVEL = { SOCKS: 1, FISH: 1, MOLES: 1, PUMP: 1, RIVER: 1, ROPE: 2, TRAFFIC: 2, JUGGLE: 2, HUNT: 2, ORBIT: 2, FLIP: 3, SNAKE: 3, WALLS: 3, MIRROR: 3, DRUMS: 3 };
export const MORE_RATE = { SOCKS: 4, FISH: 2, MOLES: 3, PUMP: 2.2, RIVER: 3, ROPE: 2, TRAFFIC: 2.4, JUGGLE: 4, HUNT: 4, ORBIT: 3, FLIP: 2.4, SNAKE: 4, WALLS: 2, MIRROR: 1.8, DRUMS: 8 };

export const HOOK_TOP = 250, HOOK_LOW = 760, HOOK_V = 1300, BOAT_X = 800;                    // fishing
export const ROW_H = 118, HOP_TIME = .18;                                                    // river
export const JUGGLE_Y = 690, SHIP_Y = 690, LINE_Y = 690, FLIP_X = 420, FLOOR = 730, CEILING = 210; // the lines the dreams are played on
export const SNAKE_W = 22, SNAKE_H = 10, WALL_R = 92, MIRROR_Y = 640, MIRROR_IN = 90, MIRROR_OUT = 640;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), mod = (a, n) => ((a % n) + n) % n;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const newSnake = () => ({ body: Array.from({ length: 4 }, (_, i) => [7 - i, 5]), dir: 0, turn: 0 });
/** Where the pads of one river row are right now: the one closest to x. */
export function padNear(row, x, t) { const at = mod(row.off + row.v * t - x + row.gap / 2, row.gap) - row.gap / 2; return x + at; }
const ballLands = (b) => { const v = b.vy, t = (-v + Math.sqrt(Math.max(0, v * v + 2 * 900 * (JUGGLE_Y - b.y)))) / 900; let x = b.x + b.vx * t; if (x < 200) x = 400 - x; if (x > 1400) x = 2800 - x; return { t, x }; };

export function moreDreams({ STEP, W, H, clamp, ramp, hardness, gain, slip }) {
  const START = {
    SOCKS: () => ({ q: null, left: 0, limit: 1, pause: .4, gone: [], mark: '', markAt: -9 }),
    FISH: () => ({ fish: [], next: .3, made: 0, hook: null, caught: [] }),
    MOLES: () => ({ holes: [null, null, null], next: .8, made: 0, hit: [-9, -9, -9], ok: [true, true, true] }),
    PUMP: () => ({ size: 40, goal: 150, pumping: false, idle: 0, pause: .3, pops: [], n: 0 }),
    RIVER: () => ({ x: 800, n: 0, rows: [], hop: 0, wet: -9, ride: 0 }),
    ROPE: () => ({ a: 0, w: 0, way: 0, wind: 0, gust: 2, fell: -9 }),
    TRAFFIC: () => ({ lane: 1, x: 1, rows: [], next: 1, safe: 0, run: 0 }),
    JUGGLE: () => ({ x: 800, vx: 0, balls: [{ x: 800, y: 200, vx: 60, vy: 0 }], wait: [], served: 1 }),
    HUNT: () => ({ x: 800, vx: 0, shots: [], foes: [], next: .5, made: 0, cool: 0, booms: [] }),
    ORBIT: () => ({ at: { x: 500, y: 460, r: 64 }, to: { x: 960, y: 400, r: 58 }, ang: 2, spin: 1, fly: null, idle: 0, trail: [] }),
    FLIP: () => ({ y: FLOOR, vy: 0, g: 1, spikes: [], next: 1.4, safe: 0, run: 0, last: 1 }),
    SNAKE: (rng) => ({ ...newSnake(), food: [13, 2 + Math.floor(rng() * 6)], tick: 0, hungry: 0, crash: -9 }),
    WALLS: () => ({ ang: -Math.PI / 2, walls: [], next: .3, last: -Math.PI / 2, turn: 0 }),
    MIRROR: () => ({ o: 300, v: 0, rows: [], next: .3, last: 300 }),
    DRUMS: () => ({ notes: [], next: 1, hit: [-9, -9, -9], good: [false, false, false] }),
  };
  const PLAY = {
    // Red socks go left, blue socks go right. After a while striped ones turn up: those go down the middle.
    SOCKS(d, k, rng) {
      d.gone = d.gone.filter((g) => d.t - g.t < .6);
      if (d.pause > 0) { d.pause -= STEP; if (d.pause <= 0) { d.q = { c: Math.floor(rng() * (d.count >= 12 ? 3 : 2)) }; d.left = d.limit = ramp(d, 3, 1.5, .75); } return; }
      d.left -= STEP; const to = k.tapLeft ? 0 : k.tapRight ? 1 : k.tap ? 2 : -1; if (to < 0 && d.left > 0) return;
      const good = to === d.q.c; d.gone.push({ c: d.q.c, to, t: d.t }); d.mark = good ? '✓' : '✗'; d.markAt = d.t; d.pause = good ? .16 : .55; if (good) gain(d); else slip(d);
    },
    // Drop the hook so that it meets the fish. A fish that swims away costs a heart, and so does an old boot.
    FISH(d, k, rng) {
      if (d.t > d.next) { d.next = d.t + ramp(d, 1.9, 1.15, .8) + rng() * .4; d.made++; const right = rng() < .5, boot = d.made > 3 && rng() < .2; d.fish.push({ x: right ? -90 : W + 90, dir: right ? 1 : -1, y: 400 + rng() * 300, v: ramp(d, 240, 420, 640) * (.85 + rng() * .3), boot, c: d.made % 4 }); }
      if (k.tap && !d.hook) { d.hook = { y: HOOK_TOP, dir: 1 }; d.events.push('jump'); }
      if (d.hook) {
        d.hook.y += d.hook.dir * HOOK_V * STEP; if (d.hook.y >= HOOK_LOW) d.hook.dir = -1;
        const f = d.hook.dir > 0 && d.fish.find((q) => !q.done && Math.abs(q.x - BOAT_X) < 62 && Math.abs(q.y - d.hook.y) < 34);
        if (f) { f.done = f.up = true; d.hook.dir = -1; d.hook.load = f; if (f.boot) slip(d); else gain(d); }
        if (d.hook.load) { d.hook.load.y = d.hook.y + 20; d.hook.load.x = BOAT_X; } if (d.hook.y <= HOOK_TOP) { if (d.hook.load) d.hook.load.gone = true; else d.streak = 0; d.hook = null; }
      }
      for (const f of d.fish) { if (!f.up) f.x += f.dir * f.v * STEP; if (!f.done && (f.dir > 0 ? f.x > W + 60 : f.x < -60)) { f.done = f.gone = true; if (!f.boot) slip(d); } }
      d.fish = d.fish.filter((f) => !f.gone);
    },
    // Three holes under the bed. Bonk what comes out, but never the cat.
    MOLES(d, k, rng) {
      if (d.t > d.next) { d.next = d.t + ramp(d, 1.15, .72, .45); const free = [0, 1, 2].filter((i) => !d.holes[i]); if (free.length) { d.made++; d.holes[free[Math.floor(rng() * free.length)]] = { from: d.t, stay: ramp(d, 1.7, .95, .62), cat: d.made > 2 && rng() < .27, look: d.made % 3 }; } }
      [k.tapLeft, k.tap, k.tapRight].forEach((on, i) => { if (!on) return; const m = d.holes[i]; d.hit[i] = d.t; d.ok[i] = Boolean(m && !m.cat); if (!m) { d.streak = 0; d.events.push('jump'); return; } d.holes[i] = null; if (m.cat) slip(d); else gain(d); });
      d.holes.forEach((m, i) => { if (m && d.t > m.from + m.stay) { d.holes[i] = null; if (!m.cat) slip(d); } });
    },
    // Hold to blow the balloon up and let go inside the ring. Too much and it pops.
    PUMP(d, k, rng) {
      d.pops = d.pops.filter((p) => d.t - p.t < .8); const room = ramp(d, 40, 22, 13);
      if (d.pause > 0) { d.pause -= STEP; if (d.pause <= 0) { d.size = 40; d.goal = 130 + rng() * 120; d.idle = 0; d.pumping = false; d.n++; } return; }
      const done = (kind, worth) => { d.pops.push({ t: d.t, r: d.size, kind, n: d.n }); d.pause = .35; if (kind === 'fly') gain(d, worth); else slip(d); };
      if (k.tap) d.pumping = true; if (d.pumping && k.up) { d.size += ramp(d, 125, 230, 340) * STEP; if (d.size > d.goal + room) done('pop'); return; }
      if (d.pumping) { const off = Math.abs(d.size - d.goal); done(off <= room ? 'fly' : 'flat', off < room * .3 ? 2 : 1); return; }
      if ((d.idle += STEP) > 4) done('flat');
    },
    // Hop from leaf to leaf across the river. The leaves drift, and yours carries you away with it.
    RIVER(d, k, rng) {
      while ((d.rows.at(-1)?.n ?? -1) < d.n + 8) { const n = (d.rows.at(-1)?.n ?? -1) + 1; d.rows.push({ n, v: (n % 2 ? 1 : -1) * ramp(d, 110, 210, 330) * (.8 + rng() * .4), gap: ramp(d, 330, 400, 470), off: n ? rng() * 400 : 800, r: ramp(d, 96, 74, 58) }); if (!n) d.rows[0].v = -40; }
      d.rows = d.rows.filter((r) => r.n > d.n - 5); const row = (n) => d.rows.find((r) => r.n === n), here = row(d.n);
      if (d.hop > 0) { d.hop -= STEP; if (d.hop > 0) return; const up = row(d.n + 1), pad = padNear(up, d.x, d.t); if (Math.abs(pad - d.x) < up.r) { d.n++; gain(d); } else { d.wet = d.t; here.off += d.x + (800 - d.x) * .6 - padNear(here, d.x, d.t); d.x += (800 - d.x) * .6; slip(d); } return; } // back on your last leaf
      d.x += here.v * STEP; if (d.x < 150 || d.x > W - 150) { here.off += 800 - d.x; d.x = 800; d.wet = d.t; slip(d); return; }
      if (k.tap) { d.hop = HOP_TIME; d.events.push('jump'); }
    },
    // Keep your balance on the rope. The wind pushes, and leaning pulls you over faster and faster.
    ROPE(d, k, rng) {
      if (d.t > d.gust) { d.gust = d.t + 1.1 + rng() * 1.6; d.wind = (rng() < .5 ? -1 : 1) * ramp(d, .8, 1.9, 3.1) * (.5 + rng() * .5); }
      d.w += (Math.sin(d.a) * ramp(d, 3.2, 5, 7) + d.wind + (k.right - k.left) * 6.6) * STEP; d.w *= .995; d.a += d.w * STEP;
      if (Math.abs(d.a) > .85) { d.fell = d.t; d.a = d.w = d.wind = 0; d.gust = d.t + 1.2; d.way = Math.floor(d.way) + .02; slip(d); return; }
      const was = Math.floor(d.way); d.way += ramp(d, .9, 1.2, 1.5) * STEP * (Math.abs(d.a) < .5 ? 1 : .35); if (Math.floor(d.way) > was) gain(d);
    },
    // Three lanes in the sky. Change lanes before you hit another bed.
    TRAFFIC(d, k, rng) {
      const v = ramp(d, .62, 1, 1.45); d.run += v * STEP; d.safe = Math.max(0, d.safe - STEP); // a row comes from 0, far away, to 1, where you are
      if (k.tapLeft && d.lane > 0) { d.lane--; d.events.push('jump'); } if (k.tapRight && d.lane < 2) { d.lane++; d.events.push('jump'); } d.x += (d.lane - d.x) * .28;
      if (d.t > d.next) { d.next = d.t + ramp(d, 1.2, .82, .56); const two = rng() < ramp(d, .3, .65, .85), pick = rng() < .5 ? d.lane : Math.floor(rng() * 3), open = [0, 1, 2].filter((l) => l !== pick); d.rows.push({ z: 0, block: two ? [pick, open[Math.floor(rng() * 2)]] : [pick], look: Math.floor(rng() * 4) }); }
      for (const r of d.rows) { r.z += v * STEP; if (r.done || r.z < 1) continue; r.done = true; if (!r.block.includes(d.lane)) gain(d); else if (!d.safe) { r.hit = true; d.safe = .7; slip(d); } }
      d.rows = d.rows.filter((r) => r.z < 1.25);
    },
    // Keep the moons in the air with a pillow. After a while there is a second one, then a third.
    JUGGLE(d, k, rng) {
      d.vx += ((k.right - k.left) * ramp(d, 1050, 1250, 1450) - d.vx) * .2; d.x = clamp(d.x + d.vx * STEP, 200, W - 200); const half = d.half = ramp(d, 124, 104, 86);
      if (d.served < 3 && d.count >= [0, 14, 45][d.served]) { d.served++; d.wait.push(d.t + .8); }
      d.wait = d.wait.filter((at) => { if (d.t < at) return true; d.balls.push({ x: 400 + rng() * 800, y: -40, vx: (rng() - .5) * 200, vy: 0, n: d.served }); return false; });
      for (const b of d.balls) {
        b.vy += 900 * STEP; b.x += b.vx * STEP; const was = b.y; b.y += b.vy * STEP; if (b.x < 200) { b.x = 200; b.vx = Math.abs(b.vx); } if (b.x > 1400) { b.x = 1400; b.vx = -Math.abs(b.vx); }
        if (b.vy > 0 && was < JUGGLE_Y && b.y >= JUGGLE_Y && Math.abs(b.x - d.x) < half) { b.y = JUGGLE_Y; b.vy = -(820 + rng() * 130); b.vx = clamp(b.vx * .3 + (b.x - d.x) * 2.2 + (rng() - .5) * ramp(d, 240, 380, 540), -460, 460); b.at = d.t; gain(d); }
        else if (b.y > H + 40) { b.gone = true; d.wait.push(d.t + .7); slip(d); }
      }
      d.balls = d.balls.filter((b) => !b.gone);
    },
    // Nightmares float down on your bed. Aim and throw stars at them.
    HUNT(d, k, rng) {
      d.vx += ((k.right - k.left) * 940 - d.vx) * .2; d.x = clamp(d.x + d.vx * STEP, 180, W - 180); d.cool -= STEP; d.booms = d.booms.filter((b) => d.t - b.t < .5);
      if (k.tap && d.cool <= 0) { d.cool = .2; d.shots.push({ x: d.x, y: SHIP_Y - 90 }); d.events.push('jump'); }
      if (d.t > d.next) { d.next = d.t + ramp(d, 1.5, .85, .5); d.made++; const x = 260 + rng() * (W - 520); d.foes.push({ x, home: x, y: -50, v: ramp(d, 105, 185, 300) * (.85 + rng() * .3), sway: rng() * ramp(d, 30, 110, 170), p: rng() * 6, look: d.made % 3 }); }
      for (const s of d.shots) s.y -= 1350 * STEP;
      for (const f of d.foes) { f.y += f.v * STEP; f.x = clamp(f.home + Math.sin(d.t * 1.6 + f.p) * f.sway, 180, W - 180); const s = d.shots.find((q) => !q.done && Math.abs(q.x - f.x) < 54 && Math.abs(q.y - f.y) < 44); if (s) { s.done = f.done = true; d.booms.push({ x: f.x, y: f.y, t: d.t }); gain(d); } else if (f.y > SHIP_Y - 40) { f.done = true; slip(d); } }
      d.shots = d.shots.filter((s) => !s.done && s.y > -40); d.foes = d.foes.filter((f) => !f.done);
    },
    // You circle a planet. Let go at the right moment to fly to the next one.
    ORBIT(d, k, rng) {
      const next = () => { const from = d.at; for (let i = 0; i < 60; i++) { const a = rng() * Math.PI * 2, far = 340 + rng() * 230, x = from.x + Math.cos(a) * far, y = from.y + Math.sin(a) * far; if (x > 280 && x < W - 280 && y > 230 && y < H - 210 || i === 59) { d.to = i === 59 ? { x: from.x > 800 ? 480 : 1120, y: 460, r: 60 } : { x, y, r: 44 + rng() * 26 }; return; } } };
      d.trail = d.trail.filter((p) => d.t - p.t < .5); const out = d.at.r + 62;
      if (!d.fly) {
        d.ang += d.spin * ramp(d, 2.7, 4.1, 5.6) * STEP; d.idle += STEP; if (d.idle > 6) { d.idle = 0; slip(d); return; }
        if (k.tap) { d.fly = { x: d.at.x + Math.cos(d.ang) * out, y: d.at.y + Math.sin(d.ang) * out, a: d.ang, t: 0 }; d.events.push('jump'); } return;
      }
      const f = d.fly; f.t += STEP; f.x += Math.cos(f.a) * 1000 * STEP; f.y += Math.sin(f.a) * 1000 * STEP; d.trail.push({ x: f.x, y: f.y, t: d.t });
      if (Math.hypot(f.x - d.to.x, f.y - d.to.y) < d.to.r + ramp(d, 74, 48, 30)) { d.at = d.to; d.ang = Math.atan2(f.y - d.at.y, f.x - d.at.x); d.spin = -d.spin; d.fly = null; d.idle = 0; next(); gain(d); }
      else if (f.x < -60 || f.x > W + 60 || f.y < -60 || f.y > H + 60) { d.fly = null; d.idle = 0; slip(d); }
    },
    // Run on the floor or on the ceiling. Every press turns the world upside down.
    FLIP(d, k, rng) {
      const speed = ramp(d, 660, 1050, 1500); d.run += speed * STEP; d.safe = Math.max(0, d.safe - STEP); const ground = d.g > 0 ? d.y >= FLOOR : d.y <= CEILING;
      if (k.tap && ground) { d.g = -d.g; d.vy = 0; d.events.push('jump'); } d.vy += d.g * 6200 * STEP; d.y = clamp(d.y + d.vy * STEP, CEILING, FLOOR); if (d.y === FLOOR || d.y === CEILING) d.vy = 0;
      if (d.t > d.next) { d.next = d.t + ramp(d, .98, .78, .62) + rng() * ramp(d, .45, .25, .12); d.last = rng() < .68 ? -d.last : d.last; d.spikes.push({ x: W + 90, side: d.last, w: 60 + rng() * ramp(d, 40, 110, 170) }); }
      for (const s of d.spikes) { s.x -= speed * STEP; if (s.done) continue; const near = s.side > 0 ? d.y > FLOOR - 74 : d.y < CEILING + 74; if (!d.safe && near && Math.abs(s.x - FLIP_X) < s.w / 2 + 16) { s.done = s.hit = true; d.safe = .8; slip(d); } else if (s.x < FLIP_X - s.w / 2 - 16) { s.done = true; gain(d); } }
      d.spikes = d.spikes.filter((s) => s.x > -200);
    },
    // A snake made of stars. It turns left or right, grows with every star, and must not bite itself or the edge.
    SNAKE(d, k, rng) {
      if (k.tapLeft) d.turn = 3; if (k.tapRight) d.turn = 1; d.hungry += STEP; d.tick += STEP; if (d.hungry > 14) { d.hungry = 0; slip(d); return; } if (d.tick < ramp(d, .17, .11, .075)) return; d.tick = 0;
      d.dir = (d.dir + d.turn) % 4; d.turn = 0; const [dx, dy] = DIRS[d.dir], head = [d.body[0][0] + dx, d.body[0][1] + dy], eats = head[0] === d.food[0] && head[1] === d.food[1];
      if (head[0] < 0 || head[1] < 0 || head[0] >= SNAKE_W || head[1] >= SNAKE_H || d.body.slice(0, eats ? undefined : -1).some(([x, y]) => x === head[0] && y === head[1])) { Object.assign(d, newSnake()); d.crash = d.t; d.hungry = 0; if (d.food[1] === 5 && d.food[0] < 10) d.food = [15, 3]; d.tick = -.5; slip(d); return; }
      d.body.unshift(head); if (!eats || d.body.length > 40) d.body.pop(); if (!eats) return;
      d.hungry = 0; do d.food = [1 + Math.floor(rng() * (SNAKE_W - 2)), 1 + Math.floor(rng() * (SNAKE_H - 2))]; while (d.body.some(([x, y]) => x === d.food[0] && y === d.food[1])); gain(d);
    },
    // Walls close in from all sides. Run around the middle to the one gap.
    WALLS(d, k, rng) {
      d.turn += ((k.right - k.left) * ramp(d, 4.3, 5, 5.8) - d.turn) * .3; d.ang = wrap(d.ang + d.turn * STEP); const v = ramp(d, 235, 330, 450);
      if (d.t > d.next) { d.next = d.t + ramp(d, 1.65, 1.15, .86); d.last = wrap(d.last + (rng() < .5 ? -1 : 1) * (.7 + rng() * 1.9)); d.walls.push({ r: 760, a: d.last, w: ramp(d, 1.35, .98, .72), c: Math.floor(rng() * 3) }); }
      for (const q of d.walls) { q.r -= v * STEP; if (!q.done && q.r <= WALL_R) { q.done = Math.abs(wrap(q.a - d.ang)) < q.w / 2 ? 'in' : 'out'; if (q.done === 'in') gain(d); else slip(d); } }
      d.walls = d.walls.filter((q) => q.r > 30);
    },
    // Two of you, moving like a mirror. Both have to miss the falling furniture.
    MIRROR(d, k, rng) {
      d.v += ((k.right - k.left) * ramp(d, 820, 980, 1150) - d.v) * .22; d.o = clamp(d.o + d.v * STEP, MIRROR_IN, MIRROR_OUT); const v = ramp(d, 330, 500, 720);
      if (d.t > d.next) { d.next = d.t + ramp(d, 1.55, 1.1, .82); const far = 150 + rng() * 260; let o = d.last + (rng() < .5 ? -1 : 1) * far; if (o < 170) o = d.last + far; if (o > 560) o = d.last - far; o = clamp(o, 170, 560); d.last = o; d.rows.push({ y: -60, o, room: ramp(d, 105, 82, 66), swap: rng() < .5, look: Math.floor(rng() * 3) }); }
      for (const r of d.rows) { r.y += v * STEP; if (!r.done && r.y >= MIRROR_Y) { r.done = Math.abs(d.o - r.o) < r.room - 26 ? 'in' : 'out'; if (r.done === 'in') gain(d); else slip(d); } }
      d.rows = d.rows.filter((r) => r.y < H + 80);
    },
    // Hit the right drum when its note reaches the line. Dead on time counts double.
    DRUMS(d, k, rng) {
      const fall = ramp(d, 560, 760, 1050);
      if (d.t > d.next) { d.next = d.t + ramp(d, .72, .46, .3); const lane = Math.floor(rng() * 3); d.notes.push({ lane, at: d.t + 1.3 }); if (hardness(d) > .55 && rng() < .16) d.notes.push({ lane: (lane + 1 + Math.floor(rng() * 2)) % 3, at: d.t + 1.3 }); }
      for (const n of d.notes) n.y = LINE_Y - (n.at - d.t) * fall;
      [k.tapLeft, k.tap, k.tapRight].forEach((on, lane) => { if (!on) return; d.hit[lane] = d.t; const n = d.notes.find((q) => q.lane === lane && !q.done && Math.abs(q.at - d.t) < .15); d.good[lane] = Boolean(n); if (!n) { slip(d); return; } n.done = true; d.events.push(`note${lane}`); gain(d, Math.abs(n.at - d.t) < .045 ? 2 : 1); });
      for (const n of d.notes) if (!n.done && d.t - n.at > .15) { n.done = n.lost = true; slip(d); }
      d.notes = d.notes.filter((n) => d.t - n.at < .5 && !(n.done && !n.lost));
    },
  };
  return { START, PLAY };
}

// ---- a simple hand ---------------------------------------------------------------------------
// It looks at what is coming and reacts, without knowing the future. It plays the small picture in the list, and the tests use it as a calm player.
const go = (d, x, slack = 26) => ({ left: x < d.x - slack, right: x > d.x + slack }), lane = (i) => ({ left: i === 0, up: i === 1, right: i === 2 }), beat = (d, n = 10) => Math.floor(d.t * n) % 3 === 0;
export const MORE_HAND = {
  SOCKS: (d) => (d.pause > 0 || d.limit - d.left < Math.min(.55, d.limit * .4) || !beat(d) ? {} : { left: d.q.c === 0, right: d.q.c === 1, up: d.q.c === 2 }),
  FISH: (d) => { const meet = (f) => { const t = (f.y - HOOK_TOP) / HOOK_V; return f.x + f.dir * f.v * t - BOAT_X; }; return { up: !d.hook && d.fish.some((f) => !f.boot && !f.done && Math.abs(meet(f)) < 34) && !d.fish.some((f) => f.boot && !f.done && Math.abs(meet(f)) < 80) }; },
  MOLES: (d) => { const i = d.holes.findIndex((m) => m && !m.cat && d.t - m.from > .4); return i < 0 || !beat(d) ? {} : lane(i); },
  PUMP: (d) => ({ up: d.pause <= 0 && d.size < d.goal - 3 }),
  RIVER: (d) => { const up = d.rows.find((r) => r.n === d.n + 1); return { up: Boolean(up && d.hop <= 0 && Math.abs(padNear(up, d.x, d.t + HOP_TIME) - d.x) < up.r * .55) }; },
  ROPE: (d) => { const lean = d.a + d.w * .3 + d.wind * .05; return { left: lean > .05, right: lean < -.05 }; },
  TRAFFIC: (d) => { const r = d.rows.find((q) => !q.done && q.z > .3); if (!r || !r.block.includes(d.lane) || !beat(d, 14)) return {}; const free = [0, 1, 2].filter((l) => !r.block.includes(l)).sort((a, b) => Math.abs(a - d.lane) - Math.abs(b - d.lane))[0]; return { left: free < d.lane, right: free > d.lane }; },
  JUGGLE: (d) => { const b = d.balls.map(ballLands).sort((p, q) => p.t - q.t)[0]; return b ? go(d, b.x, 30) : {}; },
  HUNT: (d) => { const f = [...d.foes].sort((p, q) => q.y - p.y)[0]; if (!f) return {}; return { ...go(d, f.x, 20), up: Math.abs(f.x - d.x) < 40 && !d.shots.some((s) => Math.abs(s.x - f.x) < 50 && s.y > f.y) && beat(d) }; },
  ORBIT: (d) => ({ up: !d.fly && Math.abs(wrap(Math.atan2(d.to.y - d.at.y, d.to.x - d.at.x) - d.ang - d.spin * .03)) < .09 }),
  FLIP: (d) => { const s = d.spikes.find((q) => !q.done && q.x > FLIP_X - q.w / 2); return { up: Boolean(s && s.side === d.g && s.x - s.w / 2 - FLIP_X < 330 && beat(d, 20)) }; },
  SNAKE: (d) => {
    if (d.turn || d.held?.left || d.held?.right) return {}; const [hx, hy] = d.body[0], ok = ([x, y]) => x >= 0 && y >= 0 && x < SNAKE_W && y < SNAKE_H && !d.body.slice(0, -1).some(([a, b]) => a === x && b === y);
    const best = [0, 3, 1].map((turn) => { const [dx, dy] = DIRS[(d.dir + turn) % 4], p = [hx + dx, hy + dy], room = DIRS.filter(([a, b]) => ok([p[0] + a, p[1] + b])).length; return { turn, cost: ok(p) ? Math.abs(p[0] - d.food[0]) + Math.abs(p[1] - d.food[1]) + (room ? 0 : 60) : 999 }; }).sort((a, b) => a.cost - b.cost)[0]; return { left: best.turn === 3, right: best.turn === 1 };
  },
  WALLS: (d) => { const q = d.walls.find((x) => !x.done); if (!q) return {}; const off = wrap(q.a - d.ang); return { left: off < -.12, right: off > .12 }; },
  MIRROR: (d) => { const r = d.rows.find((q) => !q.done); return r ? { left: r.o < d.o - 14, right: r.o > d.o + 14 } : {}; },
  DRUMS: (d) => { const on = [0, 1, 2].map((l) => d.notes.some((n) => n.lane === l && !n.done && n.at - d.t < .03)); return { left: on[0], up: on[1], right: on[2] }; },
};
