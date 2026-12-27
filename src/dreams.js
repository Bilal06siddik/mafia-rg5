// The dreams a sleeper plays with closed eyes: drawing, sounds and the text around them. The games themselves are in shared/dreams.js.
import { DREAM_NAME, LIVES, DREAM_W as W, DREAM_H as H, GROUND, BASKET_Y, RUNNER_X, FLYER_X, FALLER_Y, FENCE_X, comboOf, newDream, stepDream } from '../shared/dreams.js';
import { DREAM_LEVEL } from '../shared/dreams.js';
import { MORE_HAND } from '../shared/dreams-more.js';
import { MORE_HOW, MORE_KEYS, MORE_SKY, MORE_SPOT, PLAIN, moreScenes } from './dreams-more.js';
import { chime } from './sounds.js';
import { myBest, keepBest, points } from './dreamboard.js';

const HOW = {
  STARS: 'Catch every star. Avoid the red thorns.',
  SHADOW: 'Jump over the logs before the shadow gets you.',
  MOON: 'Fly through every ring.',
  SHEEP: 'Count each sheep as it leaps the fence, but never a wolf.',
  CLOUDS: 'Climb before the mist reaches you.',
  TROUSERS: 'Stop when they turn around. Steps under a “?” count double.',
  PILLOWS: 'Stack the pillows. Dead centre counts double.',
  LANTERNS: 'Watch the lanterns, then repeat their order.',
  FALL: 'Fall through the gaps.',
  EXAM: 'Is the sum right or wrong? Mind the clock.',
  ...MORE_HOW,
};
/** The keys of each dream, shown as buttons in the list and while it runs: [key, what it does]. */
const KEYS = {
  STARS: [['A', 'Left'], ['D', 'Right']], SHADOW: [['Space', 'Jump (hold: higher)']], MOON: [['Hold Space', 'Rise'], ['Let go', 'Sink']], SHEEP: [['Space', 'Count the sheep']], CLOUDS: [['A', 'Left'], ['D', 'Right']],
  TROUSERS: [['Hold D', 'Sneak'], ['Let go', 'Stop and hide']], PILLOWS: [['Space', 'Drop the pillow']], LANTERNS: [['A', 'Left'], ['Space', 'Middle'], ['D', 'Right']], FALL: [['A', 'Left'], ['D', 'Right']], EXAM: [['A', 'Wrong'], ['D', 'Right']],
  ...MORE_KEYS,
};
function showKeys(box, kind) { if (box.dataset.kind === kind) return; box.dataset.kind = kind; box.replaceChildren(...KEYS[kind].map(([key, does]) => { const s = document.createElement('span'), k = document.createElement('kbd'); k.textContent = key; s.append(k, does); return s; })); }
const SKY = { STARS: ['#120c33', '#43307c', '#a5668f'], SHADOW: ['#0a0f22', '#1d2b50', '#4a5f8a'], MOON: ['#07152e', '#14466b', '#5fa3a8'], SHEEP: ['#0d1638', '#2c4a7c', '#7fa0b8'], CLOUDS: ['#1a1446', '#5a4a9c', '#e09ab0'], TROUSERS: ['#1b1238', '#5c3a6e', '#d98a6a'], PILLOWS: ['#1c0f2e', '#54305f', '#b0708a'], LANTERNS: ['#0b1030', '#2a2a5e', '#8a5a78'], FALL: ['#0a0a24', '#2b2260', '#6a4a9a'], EXAM: ['#0e1a24', '#1f4040', '#4a7a68'], ...MORE_SKY };
const $ = (s) => document.querySelector(s), put = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const dot = (i, n) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); }; // the same "random" number every time
const REPORT = 3; // seconds between two reports of a running score

let level = 1; const picks = [0, 0, 0, 0];
let offer = null, dream = null, note = '', readyAt = 0, shown = false, socket = null, audio = () => null;
const paused = new Map(); // kind -> the run that waits to be continued
export function initDreams(io, ensureAudio) { socket = io; audio = ensureAudio; }
/** The server offers tonight's dreams: { kinds, round, match, records }. After a lost connection the same night is offered again. */
export function offerDream(d) {
  const same = offer && offer.match === d.match && offer.round === d.round; if (offer?.match !== d.match) { paused.clear(); dream = null; }
  offer = { ...d, records: d.records || {}, kinds: d.kinds.filter((k) => HOW[k]) }; // the host may run a newer version with dreams this one cannot draw
  if (same) return; if (dream) pauseDream(); picks.fill(0); if (!group().length) level = 1; note = ''; readyAt = 0;
}
export const dreamNow = () => dream; // for the QA hook in main.js
/** One picture of a dream after `seconds` of play by the simple hand, for the visual tests. */
export function paintDream(canvas, kind, seconds) { const d = Object.assign(newDream(kind), { sparks: [] }); for (let i = 0; i < seconds * 30 && !d.over; i++) stepDream(d, 1 / 30, HAND[kind](d)); for (let i = 0; i < 60; i++) paint(canvas.getContext('2d'), canvas.width, canvas.height, d, 0); return d; }
export function forgetDreams() { offer = null; dream = null; note = ''; paused.clear(); }

const group = () => offer.kinds.filter((k) => DREAM_LEVEL[k] === level), kindNow = () => { const g = group(); return g.length ? g[picks[level] % g.length] : offer.kinds[0]; };
function begin() {
  const kind = kindNow(), old = paused.get(kind); paused.delete(kind); dream = old || Object.assign(newDream(kind), { sparks: [] }); note = '';
  dream.ready = old ? 1.6 : .7; dream.beat = myBest(kind); dream.sentAt = dream.t; dream.sent = dream.count; dream.shownAt = performance.now();
  socket.emit('dreamStart', { kind, resume: Boolean(old) });
}
function report(d, extra = {}) {
  d.sentAt = d.t; d.sent = d.count; keepBest(d.kind, d.score);
  socket.emit('dreamScore', { kind: d.kind, score: d.score, count: d.count, ...extra });
}
/** Woken up, dawn, or Q: the run waits exactly as it is. */
function pauseDream() { const d = dream; dream = null; paused.set(d.kind, d); d.held = {}; if (d.pumping) d.pumping = false; report(d, { pause: true }); note = `${DREAM_NAME[d.kind]} waits for you at ${points(d.score)} points.`; }
function finish() {
  const d = dream, best = d.score > d.beat; dream = null; readyAt = performance.now() + 900; report(d, { over: true }); tune(best && d.score ? [523, 659, 784, 1047] : [392, 330, 262]);
  note = `${points(d.score)} points. ${best && d.score ? 'Your new best!' : `Your best is ${points(d.beat)}.`}`;
}
/** A and D choose a dream, Space starts it, Q puts a running one aside. Returns true when the key was used. */
export function dreamKey(e) {
  if (!offer || !shown || !offer.kinds.length) return false;
  if (dream) { if (e.code !== 'KeyQ' || e.repeat) return false; pauseDream(); return true; }
  const side = ['KeyA', 'ArrowLeft'].includes(e.code) ? -1 : ['KeyD', 'ArrowRight'].includes(e.code) ? 1 : 0; if (side) { const n = group().length || 1; picks[level] = (picks[level] + side + n) % n; note = ''; return true; }
  const step = ['KeyW', 'ArrowUp'].includes(e.code) ? 1 : ['KeyS', 'ArrowDown'].includes(e.code) ? -1 : 0; if (step) { do level = (level + step + 2) % 3 + 1; while (!group().length); note = ''; return true; } // harder or easier
  if (e.code !== 'Space' || e.repeat || performance.now() < readyAt) return false; begin(); return true;
}

// ---- sound ---------------------------------------------------------------------------------
// Quiet on purpose: footsteps outside must stay louder than the dream.
const tone = (f, at = 0, gain = .05, length = .9) => chime(audio(), f, { at, gain, length });
const tune = (notes) => notes.forEach((f, i) => tone(f, i * .13, .05, 1.3));
const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319], LAMP = [392, 523, 659];
function happened(d, e) {
  if (e === 'good') { tone(d.kind === 'LANTERNS' ? LAMP[d.pressed] : d.kind === 'DRUMS' ? LAMP[d.hit.indexOf(Math.max(...d.hit))] : SCALE[Math.min(SCALE.length - 1, d.streak % 10)]); burst(d, '#ffe9a3'); if (d.streak && d.streak % 10 === 0 && d.streak <= 40) tune([784, 1047]); }
  else if (e === 'bad') { tone(165, 0, .07, .6); burst(d, '#ff6a5e'); d.hurt = d.t; } else if (e === 'heal') { tune([659, 784, 1047]); burst(d, '#ff8fa8'); } else if (e.startsWith('note')) tone(LAMP[e[4]], 0, .06, .5); else tone(300, 0, .02, .12);
}

// ---- every frame ---------------------------------------------------------------------------
const recordOf = (kind) => { const r = offer.records[kind]; return r ? `Record: ${points(r.score)} by ${r.name}` : 'No record yet'; };
/** `night`: asleep in bed while the others take their turns. `keys`: the keys held down, or null while a menu is open: then the dream stands still. */
export function dreamFrame(dt, night, keys) {
  const veil = $('#sleepVeil'), can = Boolean(offer?.kinds.length && night); if (!can && dream) pauseDream(); // woken up, or the night is over
  shown = can; veil.classList.toggle('dreaming', Boolean(dream)); $('#dreamAsk').classList.toggle('hidden', !can || Boolean(dream)); if (!can || dream) put($('#dreamNote'), '');
  if (!can) return;
  if (!dream) {
    const kind = kindNow(), old = paused.get(kind), best = myBest(kind); put($('#dreamPick'), DREAM_NAME[kind]); const g = group(); $('#dreamLevels').dataset.level = level; put($('#dreamPlace'), `${g.indexOf(kind) + 1} of ${g.length}`); showKeys($('#dreamKeys'), kind); drawPicture(kind, dt); put($('#dreamAskText'), old ? `Go on from ${points(old.score)}` : 'Start this dream');
    put($('#dreamBests'), `${best ? `Your best: ${points(best)}` : 'You have no score here yet'} · ${recordOf(kind)}`); put($('#dreamNote'), note || HOW[kind]); return;
  }
  const d = dream;
  if (keys) { if (d.ready > 0) d.ready -= dt; else stepDream(d, dt, { left: keys.KeyA || keys.ArrowLeft, right: keys.KeyD || keys.ArrowRight, up: keys.Space || keys.KeyW || keys.ArrowUp }); } else if (d.pumping) d.pumping = false; // a menu is open: the balloon waits for a new breath
  for (const e of d.events) happened(d, e); d.events.length = 0;
  const record = offer.records[d.kind]?.score || 0, combo = comboOf(d);
  if (!d.over && d.t - d.sentAt > REPORT && d.count > d.sent) report(d);
  put($('#dreamName'), DREAM_NAME[d.kind]); put($('#dreamHow'), HOW[d.kind]); showKeys($('#dreamKeysNow'), d.kind); put($('#dreamScore'), points(d.score)); put($('#dreamCombo'), combo > 1 ? `×${combo}` : ''); put($('#dreamLives'), '♥'.repeat(d.lives) + '♡'.repeat(LIVES - d.lives));
  put($('#dreamTarget'), record && d.score > record ? 'You are above the record!' : d.beat && d.score > d.beat ? `Your new best! ${recordOf(d.kind)}` : `${d.beat ? `Your best: ${points(d.beat)} · ` : ''}${recordOf(d.kind)}`);
  draw(d, dt); if (d.over) finish();
}

// ---- the picture in the list ----------------------------------------------------------------
// The real game, small and silent, played by a simple hand: it always looks like what you are about to play.
const HAND = {
  STARS: (d) => toward(d, d.stars.filter((s) => !s.thorn && !s.done).sort((a, b) => b.y - a.y)[0]), SHADOW: (d) => ({ up: d.logs.some((l) => l.x > RUNNER_X - 60 && l.x < RUNNER_X + 170) }),
  MOON: (d) => ({ up: d.y + d.vy * .16 > (d.rings.find((r) => r.x > FLYER_X)?.y ?? 450) }), SHEEP: (d) => ({ up: d.sheep.some((s) => !s.wolf && !s.counted && Math.abs(s.x - FENCE_X) < 55) }),
  CLOUDS: (d) => toward(d, d.clouds[d.clouds.findLastIndex((c) => c.h <= d.h + d.vy * Math.abs(d.vy) / 3000 && (d.vy > 0 || c.h <= d.h))]), TROUSERS: (d) => ({ right: d.mood === 'away' }), PILLOWS: (d) => ({ up: Math.abs(d.x - (d.tower.at(-1) ?? 800)) < 50 }),
  LANTERNS: (d) => (d.showing || Math.floor(d.t * 10) % 4 ? {} : { [['left', 'up', 'right'][d.seq[d.pos]]]: true }), FALL: (d) => toward(d, d.bars.find((b) => !b.done)), EXAM: (d) => (d.pause > 0 || d.limit - d.left < 1.3 ? {} : { [d.q.right ? 'right' : 'left']: true }),
  ...MORE_HAND,
};
const toward = (d, to) => (to ? { left: to.x < d.x - 30, right: to.x > d.x + 30 } : {});
let demo = null;
function drawPicture(kind, dt) {
  if (demo?.kind !== kind || demo.over || demo.t > 40) { demo = Object.assign(newDream(kind), { sparks: [] }); while (demo.t < 5 && !demo.over) stepDream(demo, 1 / 30, HAND[kind](demo)); demo.cam = Math.max(0, (demo.h || 0) - 40); demo.lift = Math.max(0, (demo.tower?.length || 0) * 50 - 200); demo.edge = 500; }
  else if (document.body.classList.contains('reduce-motion')) { if (demo.drawn) return; } else stepDream(demo, Math.min(dt, .1), HAND[kind](demo));
  demo.events.length = 0; demo.drawn = true; paint($('#dreamPicture').getContext('2d'), 640, 360, demo, dt);
}

// ---- drawing -------------------------------------------------------------------------------
const SPOT = { STARS: (d) => [d.x, BASKET_Y], MOON: (d) => [FLYER_X, d.y], SHADOW: (d) => [RUNNER_X, d.y - 60], SHEEP: () => [FENCE_X, 470], CLOUDS: (d) => [d.x, cloudY(d, d.h)], TROUSERS: (d) => [homeward(d, d.way), GROUND - 70], PILLOWS: (d) => [d.tower.at(-1) ?? 800, pillowY(d, d.tower.length - 1)], LANTERNS: (d) => [lampX(Math.max(0, d.pressed)), 430], FALL: (d) => [d.x, FALLER_Y], EXAM: () => [800, 480], ...MORE_SPOT };
const spot = (d) => SPOT[d.kind](d);
const cloudY = (d, h) => 600 - h + (d.cam ?? 0); // the camera follows the climber
const homeward = (d, way) => 240 + (way - Math.max(0, d.way - 4)) * 98; // where something stands in the street: it moves along with the dreamer
const lampX = (i) => 430 + i * 370;
const pillowY = (d, n) => 660 - n * 50 + (d.lift ?? 0);
function burst(d, color) { const [x, y] = spot(d); for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; d.sparks.push({ x, y, vx: Math.cos(a) * (120 + dot(i, d.t) * 220), vy: Math.sin(a) * (120 + dot(i, d.t + 1) * 220), life: 1, color }); } }

function star(c, x, y, r, turn, points = 5, inner = .48) { c.beginPath(); for (let i = 0; i < points * 2; i++) { const a = turn + i * Math.PI / points, q = i % 2 ? r * inner : r; c.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } c.closePath(); c.fill(); }
function glow(c, x, y, r, color) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, 'transparent'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
function cloud(c, x, y, s) { c.beginPath(); for (const [dx, dy, r] of [[-70, 8, 34], [-30, -14, 46], [22, -22, 54], [70, 4, 38]]) { c.moveTo(x + (dx + r) * s, y + dy * s); c.arc(x + dx * s, y + dy * s, r * s, 0, 7); } c.rect(x - 74 * s, y, 148 * s, 42 * s); c.fill(); }
function hills(c, base, height, shift, color, width) { c.fillStyle = color; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 20) { const u = (x + shift) / width; c.lineTo(x, base - (Math.sin(u) * .6 + Math.sin(u * 2.3 + 1) * .4) * height); } c.lineTo(W, H); c.fill(); }

/** The sleeper in a nightshirt and a long cap. (x, y) is between the feet. */
function dreamer(c, x, y, { lean = 0, step = 0, air = false, arms = 0, dir = 1 } = {}) {
  c.save(); c.translate(x, y); c.scale(dir, 1); c.rotate(lean); c.lineCap = 'round'; c.lineJoin = 'round';
  const a = air ? .9 : Math.sin(step) * .75, b = air ? -.6 : -a; c.strokeStyle = '#f0c6a0'; c.lineWidth = 13;
  for (const q of [b, a]) { c.beginPath(); c.moveTo(0, -40); c.lineTo(Math.sin(q) * 34, -40 + Math.cos(q) * 34); c.stroke(); }
  c.fillStyle = '#eef1ff'; c.beginPath(); c.moveTo(-17, -98); c.lineTo(17, -98); c.quadraticCurveTo(26, -60, 33, -30); c.quadraticCurveTo(0, -20, -33, -30); c.quadraticCurveTo(-26, -60, -17, -98); c.fill();
  c.strokeStyle = '#dfe5fb'; c.lineWidth = 13; for (const s of [-1, 1]) { const q = arms ? s * .5 : s * .35 + (air ? s * .8 : Math.sin(step) * .8); c.beginPath(); c.moveTo(s * 11, -88); c.lineTo(s * 11 + Math.sin(q) * 40, -88 + Math.cos(q) * 40 * (arms ? -1 : 1)); c.stroke(); }
  c.fillStyle = '#f0c6a0'; c.beginPath(); c.arc(0, -118, 25, 0, 7); c.fill();
  c.strokeStyle = '#3a2a4a'; c.lineWidth = 3.5; c.beginPath(); c.arc(11, -116, 5, .3, 2.8); c.stroke(); // the eyes stay closed
  c.fillStyle = '#d4504a'; c.beginPath(); c.moveTo(-27, -124); c.quadraticCurveTo(-18, -166, 8, -156); c.quadraticCurveTo(24, -146, 27, -126); c.closePath(); c.fill();
  const flop = Math.sin(step * .9) * 8; c.beginPath(); c.moveTo(-8, -156); c.quadraticCurveTo(-46, -160, -62, -122 + flop); c.quadraticCurveTo(-40, -134, -24, -128); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(-62, -118 + flop, 9, 0, 7); c.fill(); c.beginPath(); c.roundRect(-30, -132, 60, 12, 6); c.fill(); c.restore();
}

function sky(c, d) {
  const g = c.createLinearGradient(0, 0, 0, H); SKY[d.kind].forEach((s, i) => g.addColorStop(i / 2, s)); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) { c.globalAlpha = .25 + .55 * Math.abs(Math.sin(d.t * (.5 + dot(i, 3)) + i)); c.fillStyle = '#fff'; c.beginPath(); c.arc(dot(i, 1) * W, dot(i, 2) * H * .7, 1 + dot(i, 4) * 2.2, 0, 7); c.fill(); } c.globalAlpha = 1;
  if (PLAIN.has(d.kind)) return;
  const mx = d.kind === 'SHADOW' ? 1180 : 1240, my = 210; glow(c, mx, my, 330, '#fff3c444'); c.fillStyle = '#fff3cf'; c.beginPath(); c.arc(mx, my, 84, 0, 7); c.fill(); c.fillStyle = '#eadcae'; for (const [x, y, r] of [[-28, -18, 16], [24, 22, 22], [30, -34, 9], [-20, 38, 10]]) { c.beginPath(); c.arc(mx + x, my + y, r, 0, 7); c.fill(); }
}
const SCENE = {
  STARS(c, d) {
    c.fillStyle = '#ffffff14'; for (let i = 0; i < 4; i++) cloud(c, (i * 520 + d.t * 14) % (W + 400) - 200, 190 + dot(i, 9) * 210, 1 + dot(i, 8));
    hills(c, 700, 60, 300, '#2c2058', 260); hills(c, GROUND + 14, 14, 0, '#1a1338', 200);
    for (const s of d.stars) { if (s.thorn) { glow(c, s.x, s.y, 70, '#ff3a3a55'); c.fillStyle = '#c22f3a'; star(c, s.x, s.y, 36, d.t * 3, 9, .5); c.fillStyle = '#5a1020'; c.beginPath(); c.arc(s.x, s.y, 11, 0, 7); c.fill(); }
      else { const g = c.createLinearGradient(0, s.y - 170, 0, s.y); g.addColorStop(0, 'transparent'); g.addColorStop(1, '#ffe08a88'); c.fillStyle = g; c.beginPath(); c.moveTo(s.x, s.y - 170); c.lineTo(s.x + 17, s.y); c.lineTo(s.x - 17, s.y); c.fill(); glow(c, s.x, s.y, 80, '#ffe08a66'); c.fillStyle = '#ffdf6b'; star(c, s.x, s.y, 34, d.t * 1.5 + s.v); } }
    const run = Math.abs(d.vx) > 60; dreamer(c, d.x, GROUND + 6, { step: run ? d.x / 26 : 0, lean: d.vx / 9000, arms: 1, dir: d.vx < -20 ? -1 : 1 });
    c.fillStyle = '#8a5a34'; c.beginPath(); c.moveTo(d.x - 78, BASKET_Y - 32); c.lineTo(d.x + 78, BASKET_Y - 32); c.quadraticCurveTo(d.x + 60, BASKET_Y + 16, d.x, BASKET_Y + 16); c.quadraticCurveTo(d.x - 60, BASKET_Y + 16, d.x - 78, BASKET_Y - 32); c.fill(); c.fillStyle = '#b57b48'; c.beginPath(); c.roundRect(d.x - 84, BASKET_Y - 40, 168, 14, 7); c.fill();
  },
  SHADOW(c, d) {
    hills(c, 620, 70, d.run * .12, '#16213f', 300);
    for (const [k, color, w, top] of [[.3, '#101a33', 46, 130], [.6, '#0b1226', 74, 40]]) { c.fillStyle = color; for (let i = 0; i < 9; i++) { const n = i + Math.floor((d.run * k) / 230), x = i * 230 - (d.run * k) % 230 - 60 + dot(n, k) * 90; c.beginPath(); c.moveTo(x - w * .5, GROUND + 20); c.quadraticCurveTo(x - w * .2, 400, x - w * .28, top); c.lineTo(x + w * .28, top); c.quadraticCurveTo(x + w * .2, 400, x + w * .5, GROUND + 20); c.fill(); c.lineWidth = w * .2; c.strokeStyle = color; c.beginPath(); c.moveTo(x, 420); c.quadraticCurveTo(x + 60, 350, x + 110, 250 + dot(n, 5) * 60); c.moveTo(x, 330); c.quadraticCurveTo(x - 50, 280, x - 90, 200); c.stroke(); } }
    c.fillStyle = '#0a0f1f'; c.fillRect(0, GROUND, W, H - GROUND); c.fillStyle = '#c9d6ff'; c.globalAlpha = .16; c.fillRect(0, GROUND, W, 5); c.globalAlpha = 1;
    for (const l of d.logs) { c.fillStyle = '#6b4a35'; c.beginPath(); c.roundRect(l.x - l.w / 2, GROUND - l.h, l.w, l.h + 6, [12, 12, 0, 0]); c.fill(); c.fillStyle = '#a77f5b'; c.beginPath(); c.ellipse(l.x, GROUND - l.h + 6, l.w / 2, 11, 0, 0, 7); c.fill(); }
    if (!d.safe || Math.floor(d.t * 14) % 2) dreamer(c, RUNNER_X, d.y + 4, { step: d.run / 34, air: d.y < GROUND, lean: .12 });
    // The shadow: a wall of smoke with eyes. It glides to its new place after a stumble.
    const goal = [500, 380, 260, 150][d.lives], edge = d.edge = (d.edge ?? 0) + (goal - (d.edge ?? 0)) * .05;
    c.fillStyle = '#04050c'; c.beginPath(); c.moveTo(-10, -10); for (let y = -10; y <= H + 10; y += 30) c.lineTo(edge + Math.sin(y / 70 + d.t * 4) * 26 + Math.sin(y / 31 - d.t * 6) * 13 - Math.abs(y - 480) * .22, y); c.lineTo(-10, H + 10); c.fill();
    c.fillStyle = '#ff5147'; for (const o of [0, 62]) { c.beginPath(); c.ellipse(edge - 116 + o, 440 + Math.sin(d.t * 3) * 14 - o * .1, 20, 9 + (d.lives < 3 ? 6 : 0), .28 - o * .009, 0, 7); c.fill(); }
  },
  MOON(c, d) {
    for (let i = 0; i < 7; i++) { c.fillStyle = i % 2 ? '#ffffff12' : '#ffffff1f'; const v = 60 + i * 26; cloud(c, W + 200 - (i * 330 + d.t * v) % (W + 400), 160 + dot(i, 6) * 560, 1 + dot(i, 7) * 1.1); }
    hills(c, 850, 40, d.t * 90, '#0c2c46', 240); hills(c, 890, 26, d.t * 170, '#081d31', 170);
    const ring = (r, front) => { const hit = r.done === 'in', col = hit ? '#fff6cf' : r.done ? '#7d93a8' : '#ffd76a'; c.strokeStyle = col; c.lineWidth = hit ? 20 : 15; c.globalAlpha = r.done === 'out' ? .4 : 1; c.beginPath(); c.ellipse(r.x, r.y, 42, r.r + 12, 0, front ? -Math.PI / 2 : Math.PI / 2, front ? Math.PI / 2 : Math.PI * 1.5); c.stroke(); c.globalAlpha = 1; };
    for (const r of d.rings) { if (r.done !== 'out') glow(c, r.x, r.y, 170, '#ffe08a30'); ring(r, false); }
    // Flying in bed, of course.
    c.save(); c.translate(FLYER_X, d.y); c.rotate(d.vy / 2600); c.fillStyle = '#7a4c2c'; c.beginPath(); c.roundRect(-104, -48, 16, 92, 7); c.roundRect(88, -20, 14, 62, 7); c.roundRect(-100, 12, 200, 20, 6); c.fill();
    c.fillStyle = '#f3f5ff'; c.beginPath(); c.roundRect(-90, -10, 180, 26, 10); c.fill(); c.beginPath(); c.roundRect(-86, -26, 52, 24, 11); c.fill(); dreamer(c, -14, 22, { air: true, arms: 1 }); c.fillStyle = '#d4504a'; c.beginPath(); c.moveTo(-44, 20); c.quadraticCurveTo(-30, -30, 20, -26); c.quadraticCurveTo(80, -24, 90, -4); c.lineTo(94, 24 + Math.sin(d.t * 9) * 5); c.quadraticCurveTo(20, 34, -44, 20); c.fill(); c.restore();
    for (const r of d.rings) ring(r, true);
  },
  SHEEP(c, d) {
    hills(c, 660, 60, 100, '#24416a', 280); hills(c, GROUND - 10, 16, 0, '#1c5146', 240);
    const wood = (x, y, w, h) => { c.beginPath(); c.roundRect(x, y, w, h, 6); c.fill(); };
    c.fillStyle = '#c79a68'; wood(FENCE_X - 78, GROUND - 82, 156, 16); wood(FENCE_X - 78, GROUND - 44, 156, 16); c.fillStyle = '#e0b581'; for (const x of [-66, -9, 48]) wood(FENCE_X + x, GROUND - 108, 18, 120);
    for (const s of d.sheep) {
      const u = (s.x - FENCE_X) / 190, air = Math.abs(u) < 1, y = GROUND - 12 - (air ? (1 - u * u) * 190 : 0), q = air ? .7 : Math.sin(s.x / 22) * .6;
      if (Math.abs(s.x - FENCE_X) < 95 && !s.counted) glow(c, s.x, y - 56, 130, s.wolf ? '#ff5a4a44' : '#fff6cf55');
      c.save(); c.translate(s.x, y); c.rotate(air ? u * .3 : 0); c.lineCap = 'round'; c.strokeStyle = s.wolf ? '#59606e' : '#2e2a38'; c.lineWidth = 11; for (const [x, a] of [[-32, q], [-18, -q], [22, q], [36, -q]]) { c.beginPath(); c.moveTo(x, -30); c.lineTo(x + Math.sin(a) * 28, -30 + Math.cos(a) * 28); c.stroke(); }
      if (s.wolf) { c.lineWidth = 17; c.beginPath(); c.moveTo(-54, -58); c.quadraticCurveTo(-92, -66, -104, -34 + Math.sin(d.t * 9) * 8); c.stroke(); } // the tail gives it away
      c.fillStyle = s.wolf ? '#dcd8cc' : '#fbfaf4'; for (const [x, yy, r] of [[-40, -54, 25], [-16, -72, 28], [16, -73, 28], [38, -54, 25], [0, -48, 34]]) { c.beginPath(); c.arc(x, yy, r, 0, 7); c.fill(); }
      c.fillStyle = s.wolf ? '#59606e' : '#2e2a38'; c.beginPath(); c.ellipse(64, -76, s.wolf ? 31 : 23, 17, .3, 0, 7); c.fill();
      if (s.wolf) { c.beginPath(); c.moveTo(42, -84); c.lineTo(46, -118); c.lineTo(60, -90); c.moveTo(58, -88); c.lineTo(68, -116); c.lineTo(76, -84); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(72, -64); c.lineTo(78, -52); c.lineTo(83, -62); c.fill(); } else { c.beginPath(); c.ellipse(46, -84, 14, 7, -.5, 0, 7); c.fill(); }
      c.fillStyle = s.wolf ? '#ffd23f' : '#fff'; c.beginPath(); c.arc(68, -80, 5, 0, 7); c.fill(); c.restore();
      if (s.number) { c.fillStyle = '#fff3cf'; c.font = '400 54px "Lilita One", sans-serif'; c.textAlign = 'center'; c.fillText(s.number, s.x, y - 128); }
    }
  },
  CLOUDS(c, d) {
    d.cam = (d.cam ?? 0) + (Math.max(0, d.h - 40) - (d.cam ?? 0)) * (1 - .93 ** Math.min(60, (d.t - (d.camT ?? d.t)) * 60)); d.camT = d.t;
    c.fillStyle = '#ffffff12'; for (let i = 0; i < 6; i++) cloud(c, dot(i, 5) * W, ((dot(i, 6) * 1100 + d.cam * .3) % 1100) - 100, 1.2 + dot(i, 7));
    hills(c, 760 + d.cam * .5, 60, 0, '#3a2f70', 280);
    const by = cloudY(d, 0); if (by < H + 160) { c.fillStyle = '#2a2050'; c.fillRect(0, by + 80, W, H); c.fillStyle = '#7a4c2c'; c.beginPath(); c.roundRect(570, by - 60, 20, 146, 8); c.roundRect(1010, by - 20, 20, 106, 8); c.roundRect(576, by + 34, 448, 28, 8); c.fill(); c.fillStyle = '#f3f5ff'; c.beginPath(); c.roundRect(590, by, 420, 40, 16); c.fill(); c.fillStyle = '#d4504a'; c.beginPath(); c.roundRect(740, by - 4, 276, 48, 16); c.fill(); }
    d.clouds.forEach((q) => { const y = cloudY(d, q.h), up = q.n <= d.top; if (y < -80 || y > H + 80) return; const squash = q.puff === undefined ? 0 : Math.max(0, 1 - (d.t - q.puff) * 4); if (q.n === d.top + 1) glow(c, q.x, y + 24, 190, '#fff3c455'); c.save(); c.translate(q.x, y + 34); c.scale((1 + squash * .15) * q.r / 108, 1 - squash * .3); c.fillStyle = up ? '#ffe3a8' : '#f6f2ff'; cloud(c, 0, 0, .95); c.fillStyle = '#5b4a86'; c.strokeStyle = '#5b4a86'; c.lineWidth = 4; for (const s of [-1, 1]) { c.beginPath(); if (up) c.arc(s * 20, 4, 6, 0, 7); else c.arc(s * 20, 2, 7, .3, 2.8); up ? c.fill() : c.stroke(); } if (up) { c.beginPath(); c.arc(0, 10, 10, .3, 2.8); c.stroke(); } c.restore(); }); // a cloud wakes up when you land on it
    dreamer(c, d.x, cloudY(d, d.h) + 6, { air: d.vy < 700, arms: d.vy > 0 ? 1 : 0, lean: d.vx / 4000, step: d.t * 8, dir: d.vx < -20 ? -1 : 1 });
    const m = cloudY(d, d.floor); if (m < H + 60) { c.fillStyle = '#cfd6f2'; for (const [a, dy] of [[.35, 0], [.6, 34], [.95, 72]]) { c.globalAlpha = a; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 40) c.lineTo(x, m + dy + Math.sin(x / 90 + d.t * (1 + a)) * 14); c.lineTo(W, H); c.fill(); } c.globalAlpha = 1; } // the mist
  },
  TROUSERS(c, d) {
    hills(c, 640, 50, 200, '#3d2a55', 300);
    const gone = Math.max(0, d.way - 4) * 98, from = Math.floor(gone / 1280);
    for (const block of [from, from + 1, from + 2]) for (const [at, w, h, color] of [[0, 230, 250, '#4a3350'], [310, 250, 300, '#553a52'], [640, 230, 260, '#4a3350'], [950, 220, 290, '#553a52']]) { const x = block * 1280 + at - gone; if (x > W + 30 || x + w < -30) continue; c.fillStyle = color; c.fillRect(x, GROUND - h, w, h); c.fillStyle = '#2f1f3c'; c.beginPath(); c.moveTo(x - 26, GROUND - h); c.lineTo(x + w / 2, GROUND - h - 110); c.lineTo(x + w + 26, GROUND - h); c.fill(); c.fillStyle = '#ffcf7a66'; c.fillRect(x + w / 2 - 24, GROUND - h + 50, 48, 54); }
    c.fillStyle = '#2b1c36'; c.fillRect(0, GROUND, W, H - GROUND);
    const look = d.mood === 'look';
    const FOLK = [['#7d9a5b', '#5a3a22'], ['#b0683f', '#d8a24a'], ['#5b7fa8', '#2e2430'], ['#96588a', '#8a8a92']], first = Math.max(0, Math.floor((gone - 400) / 235));
    Array.from({ length: 9 }, (_, n) => first + n).forEach((n) => {
      const [coat, hair] = FOLK[n % 4], x = 330 + n * 235 - gone, y = GROUND + 12, hop = look ? Math.max(0, .2 - (d.t - d.looked)) * 120 : 0; c.save(); c.translate(x, y - hop);
      c.fillStyle = coat; c.beginPath(); c.moveTo(-26, -92); c.lineTo(26, -92); c.quadraticCurveTo(44, -40, 42, 0); c.lineTo(-42, 0); c.quadraticCurveTo(-44, -40, -26, -92); c.fill();
      c.fillStyle = '#f0c6a0'; c.beginPath(); c.arc(0, -118, 30, 0, 7); c.fill(); c.fillStyle = hair; c.beginPath(); if (look) c.arc(0, -122, 32, Math.PI, 0); else c.arc(0, -120, 32, 0, 7); c.fill();
      if (look) { for (const s of [-1, 1]) { c.fillStyle = '#fff'; c.beginPath(); c.arc(s * 12, -114, 9, 0, 7); c.fill(); c.fillStyle = '#20141c'; c.beginPath(); c.arc(s * 12 + Math.max(-4, Math.min(4, (homeward(d, d.way) - x) / 50)), -112, 4.5, 0, 7); c.fill(); } c.fillStyle = '#8a3a36'; c.beginPath(); c.ellipse(0, -97, 6, d.caught ? 9 : 3, 0, 0, 7); c.fill(); }
      if (d.mood !== 'away') { c.fillStyle = look ? '#ff6a5e' : '#ffe08a'; c.font = '400 62px "Lilita One", sans-serif'; c.textAlign = 'center'; c.fillText(look ? '!' : '?', 0, -166); } c.restore();
    });
    // The dreamer walks in front of them. Standing still, they pretend to be a bush.
    const x = homeward(d, d.way); dreamer(c, x + (d.caught ? Math.sin(d.t * 50) * 4 : 0), GROUND + 62, { step: d.moving ? d.way * 13 : 0, lean: d.moving ? .1 : 0, arms: d.caught ? 1 : 0 });
    if (!d.moving && !d.caught) { c.fillStyle = '#3f7a48'; for (const [dx, dy, r] of [[-38, 34, 30], [0, 22, 38], [38, 34, 30]]) { c.beginPath(); c.arc(x + dx, GROUND + dy, r, 0, 7); c.fill(); } c.fillRect(x - 66, GROUND + 32, 132, 34); c.fillStyle = '#e4566a'; for (const [dx, dy] of [[-34, 26], [8, 6], [34, 40], [-8, 44]]) { c.beginPath(); c.arc(x + dx, GROUND + dy, 5, 0, 7); c.fill(); } }
  },
  PILLOWS(c, d) {
    d.lift = (d.lift ?? 0) + (Math.max(0, d.tower.length * 50 - 200) - (d.lift ?? 0)) * .08;
    const COLOR = ['#f3f5ff', '#ffb8c4', '#b8d8ff', '#ffe2a0', '#c9f0c4', '#dcc4ff'];
    const pillow = (x, y, n, turn = 0) => { c.save(); c.translate(x, y); c.rotate(turn); c.fillStyle = COLOR[n % COLOR.length]; c.beginPath(); c.moveTo(-104, -25); c.quadraticCurveTo(0, -36, 104, -25); c.quadraticCurveTo(92, 0, 104, 25); c.quadraticCurveTo(0, 36, -104, 25); c.quadraticCurveTo(-92, 0, -104, -25); c.fill(); c.strokeStyle = '#0002'; c.lineWidth = 4; c.stroke(); c.restore(); };
    hills(c, 720 + d.lift * .4, 50, 400, '#3a2148', 300); c.fillStyle = '#2a1736'; c.fillRect(0, GROUND + 60 + d.lift, W, H);
    const by = 690 + d.lift; c.fillStyle = '#7a4c2c'; c.beginPath(); c.roundRect(560, by - 70, 22, 190, 8); c.roundRect(1018, by - 20, 22, 140, 8); c.roundRect(566, by + 40, 468, 34, 8); c.fill(); c.fillStyle = '#d4504a'; c.beginPath(); c.roundRect(580, by - 4, 440, 52, 14); c.fill();
    const happy = d.t - d.perfect < 1; if (happy) { c.fillStyle = '#ffe9a3'; c.font = '400 60px "Lilita One", sans-serif'; c.textAlign = 'center'; c.fillText('Perfect!', 1190, pillowY(d, d.tower.length - 1)); }
    dreamer(c, 480, GROUND + 66 + d.lift - (happy ? Math.abs(Math.sin(d.t * 7)) * 34 : 0), { arms: 1, step: happy ? d.t * 9 : 0 });
    d.tower.forEach((x, n) => { if (n > d.tower.length - 16) pillow(x, pillowY(d, n), n, Math.sin(d.t * 1.7 + n * .4) * .012 * Math.min(n, 9)); });
    for (const p of d.lost) { const t = d.t - p.t, s = p.x < 800 ? -1 : 1; pillow(p.x + s * t * 260, pillowY(d, p.n) - 200 * t + 1400 * t * t, p.n, s * t * 4); }
    const n = d.tower.length; if (d.drop) pillow(d.drop.x, 275 + (pillowY(d, n) - 275) * d.drop.f ** 2, n);
    else { c.strokeStyle = '#ffffff66'; c.lineWidth = 4; c.beginPath(); c.moveTo(800, -40); c.lineTo(d.x, 247); c.stroke(); pillow(d.x, 275, n, (800 - d.x) / 2600); }
  },
  LANTERNS(c, d) {
    hills(c, 700, 60, 500, '#1c1d48', 280); c.fillStyle = '#12132f'; c.fillRect(0, GROUND, W, H - GROUND); c.strokeStyle = '#0d0e24'; c.lineWidth = 10; c.beginPath(); c.moveTo(160, 200); c.quadraticCurveTo(800, 330, 1440, 200); c.stroke();
    const COLOR = ['#ff8f6b', '#ffe07a', '#7fd0ff'], KEY = ['A', 'Space', 'D'];
    for (let i = 0; i < 3; i++) {
      const x = lampX(i), lit = d.lit === i || (d.pressed === i && d.t - d.pressedAt < .22), top = i === 1 ? 266 : 244, sway = Math.sin(d.t * 1.4 + i) * .04; c.save(); c.translate(x, top); c.rotate(sway); c.strokeStyle = '#0d0e24'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 70); c.stroke();
      if (lit) glow(c, 0, 170, 330, `${COLOR[i]}99`); c.globalAlpha = lit ? 1 : .32; c.fillStyle = COLOR[i]; c.beginPath(); c.ellipse(0, 170, 96, 112, 0, 0, 7); c.fill(); c.globalAlpha = 1; c.strokeStyle = '#0d0e2466'; c.lineWidth = 5; for (const w of [34, 72]) { c.beginPath(); c.ellipse(0, 170, w, 112, 0, 0, 7); c.stroke(); }
      c.fillStyle = '#7a4c2c'; c.beginPath(); c.roundRect(-46, 54, 92, 20, 6); c.roundRect(-46, 268, 92, 20, 6); c.fill(); c.restore(); c.fillStyle = d.showing ? '#ffffff55' : '#fff'; c.font = '400 40px "Lilita One", sans-serif'; c.textAlign = 'center'; c.fillText(KEY[i], x, 600);
    }
    c.fillStyle = '#fff3cf'; c.font = '400 46px "Lilita One", sans-serif'; c.fillText(d.showing ? 'Watch…' : `Your turn: ${d.pos} of ${d.seq.length}`, 800, 850); dreamer(c, 800, GROUND + 40, { arms: d.t - d.pressedAt < .22 ? 1 : 0, step: d.t * 2 });
  },
  FALL(c, d) {
    for (let i = 0; i < 16; i++) { const far = .3 + dot(i, 12) * .5, y = H + 100 - (dot(i, 11) * 1100 + d.fell * far) % 1100, x = dot(i, 13) * W; c.save(); c.translate(x, y); c.rotate(d.t * (dot(i, 14) - .5) + i); c.globalAlpha = .16 + far * .25; c.fillStyle = '#c8b6ff'; if (i % 3 === 0) { c.beginPath(); c.roundRect(-34, -10, 68, 14, 4); c.roundRect(-34, -64, 12, 110, 4); c.roundRect(22, 0, 12, 46, 4); c.fill(); } else if (i % 3 === 1) { c.beginPath(); c.arc(0, 0, 32, 0, 7); c.fill(); c.fillStyle = '#2b2260'; c.fillRect(-3, -24, 6, 26); c.fillRect(-3, -3, 20, 6); } else { c.beginPath(); c.roundRect(-30, -22, 60, 44, 5); c.fill(); c.fillStyle = '#2b2260'; c.fillRect(-2, -22, 4, 44); } c.restore(); } c.globalAlpha = 1; // chairs, clocks and books fall along
    for (const b of d.bars) { const hit = b.done === 'out', l = b.x - b.w / 2, e = b.x + b.w / 2; c.globalAlpha = b.done ? .45 : 1; c.fillStyle = hit ? '#8a3a4a' : '#7a4c2c'; c.beginPath(); c.roundRect(-20, b.y - 16, l + 20, 34, [0, 12, 12, 0]); c.roundRect(e, b.y - 16, W + 20 - e, 34, [12, 0, 0, 12]); c.fill(); c.fillStyle = hit ? '#c25a6a' : '#b57b48'; c.fillRect(0, b.y - 16, l - 8, 9); c.fillRect(e + 8, b.y - 16, W - e, 9); if (!b.done) glow(c, b.x, b.y, b.w * .6, '#ffe08a33'); c.globalAlpha = 1; }
    c.strokeStyle = '#ffffff44'; c.lineWidth = 4; for (let i = 0; i < 6; i++) { const x = d.x + (i - 2.5) * 26, y = FALLER_Y - 120 - dot(i, Math.floor(d.t * 12)) * 70; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 60); c.stroke(); }
    c.save(); c.translate(d.x, FALLER_Y); c.rotate(d.vx / 2600 + Math.sin(d.t * 5) * .08); dreamer(c, 0, 74, { air: true, arms: 1, step: d.t * 14 }); c.restore();
  },
  EXAM(c, d) {
    c.fillStyle = '#6b4a35'; c.beginPath(); c.roundRect(300, 210, 1000, 400, 18); c.fill(); c.fillStyle = '#1f3d36'; c.beginPath(); c.roundRect(324, 234, 952, 352, 8); c.fill();
    c.textAlign = 'center'; const said = d.t - d.markAt < .7 && d.pause > 0; c.fillStyle = '#eef6ea'; c.font = '400 120px "Lilita One", sans-serif'; if (d.q) c.fillText(d.q.text, 800, 430);
    if (said) { c.fillStyle = d.mark === '✓' ? '#8ff0a0' : '#ff7a6e'; c.font = '400 90px sans-serif'; c.fillText(d.mark, 1190, 330); if (d.mark === '✗') { c.font = '400 38px "Lilita One", sans-serif'; c.fillText(d.q.right ? 'It was right' : 'It was wrong', 800, 300); } }
    const left = Math.max(0, d.left / d.limit); c.fillStyle = '#0005'; c.beginPath(); c.roundRect(420, 510, 760, 24, 12); c.fill(); if (left > 0) { c.fillStyle = left < .3 ? '#ff7a6e' : '#ffe08a'; c.beginPath(); c.roundRect(420, 510, 760 * left, 24, 12); c.fill(); }
    c.fillStyle = '#12241f'; c.fillRect(0, GROUND + 20, W, H); for (const [x, t, color] of [[480, 'A   Wrong', '#ff9a8e'], [1120, 'D   Right', '#9af0aa']]) { c.fillStyle = '#0006'; c.beginPath(); c.roundRect(x - 150, 640, 300, 72, 18); c.fill(); c.fillStyle = color; c.font = '400 40px "Lilita One", sans-serif'; c.fillText(t, x, 690); }
    dreamer(c, 800, GROUND + 60, { arms: said && d.mark === '✗' ? 1 : 0, step: d.t * 2 }); c.fillStyle = '#8a5a34'; c.beginPath(); c.roundRect(690, GROUND + 6, 220, 20, 6); c.roundRect(704, GROUND + 20, 14, 90, 4); c.roundRect(882, GROUND + 20, 14, 90, 4); c.fill(); c.fillStyle = '#fff'; c.fillRect(770, GROUND - 2, 70, 8);
  },
};
Object.assign(SCENE, moreScenes({ W, H, glow, cloud, hills, star, dreamer, dot, comboOf }));
function paint(c, w, h, d, dt) {
  c.setTransform(w / W, 0, 0, h / H, 0, 0); sky(c, d); SCENE[d.kind](c, d);
  for (const s of d.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt * 1.8; c.globalAlpha = Math.max(0, s.life); c.fillStyle = s.color; c.beginPath(); c.arc(s.x, s.y, 7 * Math.max(0, s.life), 0, 7); c.fill(); } c.globalAlpha = 1; d.sparks = d.sparks.filter((s) => s.life > 0);
}
function draw(d, dt) {
  const cv = $('#dreamCanvas'), k = Math.min(innerWidth / W, innerHeight / H), q = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(W * k * q), h = Math.round(H * k * q); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; cv.style.width = `${W * k}px`; cv.style.height = `${H * k}px`; }
  const c = cv.getContext('2d'); paint(c, w, h, d, dt);
  const hurt = d.hurt === undefined ? 0 : Math.max(0, 1 - (d.t - d.hurt) * 3); if (hurt) { c.fillStyle = `rgba(255, 60, 50, ${hurt * .22})`; c.fillRect(0, 0, W, H); }
  if (d.ready > 0) { c.fillStyle = '#0006'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff3cf'; c.textAlign = 'center'; c.font = '400 110px "Lilita One", sans-serif'; c.fillText('Ready?', 800, 480); }
  cv.style.opacity = Math.min(1, (performance.now() - d.shownAt) / 400); // fades in like a dream
}
