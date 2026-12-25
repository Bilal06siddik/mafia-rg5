// The dreams a sleeper plays with closed eyes: drawing, sounds and the text around them. The games themselves are in shared/dreams.js.
import { DREAM_SECONDS, DREAM_GOAL, DREAM_W as W, DREAM_H as H, GROUND, BASKET_Y, RUNNER_X, FLYER_X, newDream, stepDream, dreamWon } from '../shared/dreams.js';
import { out } from './audio.js';

const ABOUT = {
  STARS: { name: 'Falling stars', how: 'Move with A and D. Catch the stars, avoid the red thorns.', count: (d) => `${d.score} of ${DREAM_GOAL.STARS} stars` },
  SHADOW: { name: 'The shadow', how: 'Jump with Space. Hold it to jump higher. Do not let it reach you.', count: (d) => (d.score > 2 ? 'It is far behind' : d.score > 1 ? 'It is getting closer' : d.score ? 'It is right behind you!' : 'It caught you') },
  MOON: { name: 'Moon rings', how: 'Hold Space to rise, let go to sink. Fly through the rings.', count: (d) => `${d.score} of ${DREAM_GOAL.MOON} rings` },
};
const SKY = { STARS: ['#120c33', '#43307c', '#a5668f'], SHADOW: ['#0a0f22', '#1d2b50', '#4a5f8a'], MOON: ['#07152e', '#14466b', '#5fa3a8'] };
const $ = (s) => document.querySelector(s), put = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const dot = (i, n) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); }; // the same "random" number every time

let offer = null, dream = null, turn = 0, note = '', readyAt = 0, shown = 0, best = null, socket = null, audio = () => null;
export function initDreams(io, ensureAudio) { socket = io; audio = ensureAudio; }
/** The server offers tonight's dreams: { kinds, done, clue }. */
export function offerDream(d) { offer = d; dream = null; turn = 0; note = ''; readyAt = 0; }
export const dreamNow = () => dream; // for the QA hook in main.js
export function forgetDreams() { offer = null; dream = null; note = ''; }

const kindNow = () => offer.kinds[turn % offer.kinds.length];
function begin() { dream = newDream(kindNow()); dream.sparks = []; dream.forFun = offer.done; note = ''; if (!offer.done) socket.emit('dreamStart', { kind: dream.kind }); }
function finish() {
  const d = dream, mine = offer, won = dreamWon(d.kind, d.score); dream = null; turn++; readyAt = performance.now() + 900; tune(won ? [523, 659, 784, 1047] : [392, 330, 262]);
  if (d.forFun) { note = won ? 'A lovely dream.' : 'The dream slipped away.'; return; }
  note = won ? 'You hold on to the dream…' : 'The dream slipped away.';
  socket.timeout(5000).emit('dreamEnd', { kind: d.kind, score: d.score }, (err, r) => {
    if (err || mine !== offer) return; if (r?.counted) offer.done = true; else if (!won) return;
    if (!r?.counted) note = 'The dream slipped away.'; else if (won) note = !r.won ? 'The dream slipped away.' : offer.clue ? 'You will remember this dream in the morning.' : 'A lovely dream.';
  });
}
/** Space starts a dream. Returns true when the key was used. */
export function dreamKey(e) { if (e.code !== 'Space' || e.repeat || !offer || dream || !shown || performance.now() < readyAt) return false; begin(); return true; }

// ---- sound ---------------------------------------------------------------------------------
// Quiet on purpose: footsteps outside must stay louder than the dream.
function tone(f, at = 0, v = .05, d = .35) {
  const ac = audio(); if (!ac || ac.state !== 'running') return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(out(ac, 'effects')); o.start(t); o.stop(t + d + .02);
}
const tune = (notes) => notes.forEach((f, i) => tone(f, i * .13, .05, .5));
const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319];

// ---- every frame ---------------------------------------------------------------------------
/** `night`: asleep in bed while the others take their turns. `keys`: the keys held down. */
export function dreamFrame(dt, night, keys) {
  const veil = $('#sleepVeil'), can = Boolean(offer && night); if (!can) dream = null; // woken up, or the night is over
  shown = can ? 1 : 0; veil.classList.toggle('dreaming', Boolean(dream));
  put($('#dreamNote'), can && !dream ? note : ''); $('#dreamAsk').classList.toggle('hidden', !can || Boolean(dream));
  if (!can) return;
  if (!dream) { put($('#dreamAskText'), offer.done ? 'Dream again, just for fun' : 'Start dreaming'); return; }
  stepDream(dream, dt, { left: keys.KeyA || keys.ArrowLeft, right: keys.KeyD || keys.ArrowRight, up: keys.Space || keys.KeyW || keys.ArrowUp });
  for (const e of dream.events) { if (e === 'good') { tone(SCALE[Math.min(SCALE.length - 1, Math.floor(dream.score / 2))]); burst(dream, '#ffe9a3'); } else if (e === 'bad') { tone(150, 0, .07, .4); burst(dream, '#ff6a5e'); } else tone(300, 0, .02, .12); }
  dream.events.length = 0;
  const a = ABOUT[dream.kind]; put($('#dreamName'), a.name); put($('#dreamHow'), a.how); put($('#dreamScore'), a.count(dream)); $('#dreamTime').style.transform = `scaleX(${Math.max(0, 1 - dream.t / DREAM_SECONDS)})`;
  draw(dream, dt); if (dream.over) finish();
}

// ---- drawing -------------------------------------------------------------------------------
const spot = (d) => (d.kind === 'STARS' ? [d.x, BASKET_Y] : d.kind === 'MOON' ? [FLYER_X, d.y] : [RUNNER_X, d.y - 60]);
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
    const goal = [500, 380, 260, 150][d.score], edge = d.edge = (d.edge ?? 0) + (goal - (d.edge ?? 0)) * .05;
    c.fillStyle = '#04050c'; c.beginPath(); c.moveTo(-10, -10); for (let y = -10; y <= H + 10; y += 30) c.lineTo(edge + Math.sin(y / 70 + d.t * 4) * 26 + Math.sin(y / 31 - d.t * 6) * 13 - Math.abs(y - 480) * .22, y); c.lineTo(-10, H + 10); c.fill();
    c.fillStyle = '#ff5147'; for (const o of [0, 62]) { c.beginPath(); c.ellipse(edge - 116 + o, 440 + Math.sin(d.t * 3) * 14 - o * .1, 20, 9 + (d.score < 3 ? 6 : 0), .28 - o * .009, 0, 7); c.fill(); }
  },
  MOON(c, d) {
    for (let i = 0; i < 7; i++) { c.fillStyle = i % 2 ? '#ffffff12' : '#ffffff1f'; const v = 60 + i * 26; cloud(c, W + 200 - (i * 330 + d.t * v) % (W + 400), 160 + dot(i, 6) * 560, 1 + dot(i, 7) * 1.1); }
    hills(c, 850, 40, d.t * 90, '#0c2c46', 240); hills(c, 890, 26, d.t * 170, '#081d31', 170);
    const ring = (r, front) => { const hit = r.done === 'in', col = hit ? '#fff6cf' : r.done ? '#7d93a8' : '#ffd76a'; c.strokeStyle = col; c.lineWidth = hit ? 20 : 15; c.globalAlpha = r.done === 'out' ? .4 : 1; c.beginPath(); c.ellipse(r.x, r.y, 42, 116, 0, front ? -Math.PI / 2 : Math.PI / 2, front ? Math.PI / 2 : Math.PI * 1.5); c.stroke(); c.globalAlpha = 1; };
    for (const r of d.rings) { if (r.done !== 'out') glow(c, r.x, r.y, 170, '#ffe08a30'); ring(r, false); }
    // Flying in bed, of course.
    c.save(); c.translate(FLYER_X, d.y); c.rotate(d.vy / 2600); c.fillStyle = '#7a4c2c'; c.beginPath(); c.roundRect(-104, -48, 16, 92, 7); c.roundRect(88, -20, 14, 62, 7); c.roundRect(-100, 12, 200, 20, 6); c.fill();
    c.fillStyle = '#f3f5ff'; c.beginPath(); c.roundRect(-90, -10, 180, 26, 10); c.fill(); c.beginPath(); c.roundRect(-86, -26, 52, 24, 11); c.fill(); dreamer(c, -14, 22, { air: true, arms: 1 }); c.fillStyle = '#d4504a'; c.beginPath(); c.moveTo(-44, 20); c.quadraticCurveTo(-30, -30, 20, -26); c.quadraticCurveTo(80, -24, 90, -4); c.lineTo(94, 24 + Math.sin(d.t * 9) * 5); c.quadraticCurveTo(20, 34, -44, 20); c.fill(); c.restore();
    for (const r of d.rings) ring(r, true);
  },
};
function draw(d, dt) {
  const cv = $('#dreamCanvas'), k = Math.min(innerWidth / W, innerHeight / H), q = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(W * k * q), h = Math.round(H * k * q); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; cv.style.width = `${W * k}px`; cv.style.height = `${H * k}px`; }
  const c = cv.getContext('2d'); c.setTransform(w / W, 0, 0, h / H, 0, 0); sky(c, d); SCENE[d.kind](c, d);
  for (const s of d.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt * 1.8; c.globalAlpha = Math.max(0, s.life); c.fillStyle = s.color; c.beginPath(); c.arc(s.x, s.y, 7 * Math.max(0, s.life), 0, 7); c.fill(); } c.globalAlpha = 1; d.sparks = d.sparks.filter((s) => s.life > 0);
  cv.style.opacity = Math.min(1, d.t * 2.5, (DREAM_SECONDS - d.t) * 2 + .15); // fades in and out like a dream
}
