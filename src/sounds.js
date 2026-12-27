// The game's recorded sounds (public/sounds, made by tools/sounds.mjs) and how each moment uses them.
import { out } from './audio.js';
const six = (n) => [0, 1, 2, 3, 4, 5].map((i) => n + i);
export const FILES = [...six('grass'), ...six('stone'), ...six('wood'), ...six('gravel'), 'door_open0', 'door_open1', 'door_close0', 'door_close1', 'creak', 'shutter', 'knock', 'tap', 'latch', 'punch', 'thud', 'knife', 'bell', 'page', 'cloth0', 'cloth1', 'click', 'pluck', 'tick', 'bird0', 'bird1', 'bird2', 'wind', 'rain', 'roof', 'thunder0', 'thunder1', 'applause', 'cheer', 'laugh', 'whizz', 'boom'];
const bytes = new Map(), ready = new Map(); let decodedFor = null;
const fetched = (name) => { if (!bytes.has(name)) bytes.set(name, fetch(`/sounds/${name}.mp3`).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.arrayBuffer(); })); return bytes.get(name); };
/** Downloads everything early. A browser only lets a page make sound after the first click, so decoding waits for loadSounds. */
export function fetchSounds() { for (const n of FILES) fetched(n).catch(() => bytes.delete(n)); }
export function loadSounds(ac) {
  if (decodedFor === ac) return; decodedFor = ac;
  for (const n of FILES) fetched(n).catch(() => { bytes.delete(n); return fetched(n); }).then((b) => ac.decodeAudioData(b.slice(0))).then((b) => ready.set(n, b)).catch((e) => console.warn('sound not loaded', n, e));
}
export const sound = (name) => ready.get(name);

/** Plays one recording. pan: -1 left to 1 right; cut: muffled above this many Hz; echo: 0 to 1; at: seconds from now. */
export function play(ac, name, { gain = 1, pan = 0, rate = 1, cut = 0, echo = 0, at = 0, bus = 'effects', fade = 0 } = {}) {
  const buffer = ready.get(name); if (!ac || !buffer) return;
  const t = ac.currentTime + at, s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buffer; s.playbackRate.value = rate; g.gain.value = gain; let end = s;
  if (cut) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = .5; end = end.connect(f); }
  end = end.connect(g); if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; end = end.connect(p); }
  end.connect(out(ac, bus)); if (echo) { const e = ac.createGain(); e.gain.value = echo; end.connect(e).connect(out(ac, 'echo')); }
  s.start(t); if (fade) { g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + fade); s.stop(t + fade); }
}
const near = (v, by) => v * (1 + (Math.random() * 2 - 1) * by); // no two steps or doors are exactly the same
const last = {};
/** One of the recordings of a kind, never the same one twice in a row. */
export function pick(kind, n) { let i = Math.floor(Math.random() * (n - 1)); if (i >= (last[kind] ?? n)) i++; last[kind] = i; return kind + i; }

const GROUND = { GRASS: 'grass', STONE: 'stone', WOOD: 'wood', GRAVEL: 'gravel', HOLLOW_WOOD: 'wood', STONE_RIM: 'stone' };
/** A step you hear while awake. `distance` is 0 for your own. */
export function footstep(ac, { distance = 0, sprinting = false, crouched = false, surface = 'GRASS', occluded = false, pan = 0 } = {}) {
  const kind = GROUND[surface] || GROUND.GRASS, far = 1 / (1 + distance * .22);
  const gain = near(.4 * (crouched ? .3 : sprinting ? 1.35 : 1) * far * (occluded ? .35 : 1), .08);
  const cut = occluded ? 750 : distance > 1 ? Math.max(1800, 12000 * far) : 0, echo = distance > 1 ? .12 : 0;
  play(ac, pick(kind, 6), { gain, rate: near(surface === 'HOLLOW_WOOD' ? .84 : surface === 'STONE_RIM' ? 1.18 : 1, .04), pan, cut, echo });
  if (surface === 'HOLLOW_WOOD') play(ac, 'knock', { gain: gain * .55, rate: near(.78, .06), pan, cut: cut || 1800, echo });
  if (surface === 'STONE_RIM') play(ac, 'tap', { gain: gain * .42, rate: near(1.28, .05), pan, cut, echo });
}
/** Both feet hitting the ground after a jump. */
export function landing(ac, { distance = 0, ...where } = {}) {
  footstep(ac, { ...where, distance, sprinting: true });
  const far = 1 / (1 + distance * .22) * (where.occluded ? .35 : 1), pan = where.pan || 0;
  if (where.surface === 'HOLLOW_WOOD') {
    play(ac, 'knock', { gain: near(.48 * far, .07), rate: near(.72, .05), pan, cut: 1400, echo: .18 });
    play(ac, 'thud', { gain: near(.3 * far, .08), rate: near(.92, .05), pan, cut: 580 });
  } else if (where.surface === 'STONE_RIM') {
    play(ac, 'tap', { gain: near(.5 * far, .07), rate: near(1.32, .05), pan, echo: .16 });
    play(ac, 'thud', { gain: near(.18 * far, .08), rate: near(1.35, .05), pan, cut: 1200 });
  } else {
    play(ac, 'thud', { gain: near(.22 * far, .08), rate: near(1.15, .05), pan, cut: 700 });
  }
}
// What sleepers hear comes in three distances only (4, 10 and 24). Each one is clearly quieter and duller than the one before, even when it runs.
export const fromBed = (distance) => (distance <= 4 ? [1, 5200, .12] : distance <= 10 ? [.42, 1900, .3] : [.17, 900, .45]);
export const stepLevel = (distance, running) => fromBed(distance)[0] * (running ? .8 : .6);
/** One step heard from your bed; the server sends every step by itself. */
export function stepFromBed(ac, { distance, running, pan }) {
  const [v, cut, echo] = fromBed(distance); play(ac, pick('gravel', 6), { gain: near(stepLevel(distance, running), .05), rate: near(1, .04), pan, cut, echo: echo * v });
}
/** A door heard from your bed. It never tells whether the door opened or closed. */
export function doorFromBed(ac, { distance, pan }) {
  const [v, cut, echo] = fromBed(distance); play(ac, 'creak', { gain: v * .6, rate: near(.85, .06), pan, cut, echo: echo * v }); play(ac, 'door_open0', { gain: v * .75, rate: near(.92, .04), pan, cut, echo: echo * v, at: .55 });
}
/** A door while awake: thrown open or shut, or moved slowly so that nobody wakes up. */
export function door(ac, { open = true, quiet = false, gain = 1, pan = 0 } = {}) {
  if (quiet) { play(ac, 'creak', { gain: gain * .16, rate: near(.62, .06), pan, cut: 2600 }); return; }
  play(ac, pick(open ? 'door_open' : 'door_close', 2), { gain: gain * .8, rate: near(.97, .04), pan, echo: .2 }); if (open) play(ac, 'creak', { gain: gain * .22, rate: near(1.05, .08), pan, at: .12 });
}
export function shutters(ac, { open = true, gain = 1, pan = 0 } = {}) { play(ac, 'creak', { gain: gain * .2, rate: near(1.3, .08), pan }); play(ac, 'shutter', { gain: gain * .5, rate: near(open ? 1.05 : .9, .04), pan, at: open ? .3 : .38, echo: .15 }); }
export const lamp = (ac) => play(ac, 'latch', { gain: .35, rate: near(1.1, .05) });
export const cloth = (ac, gain = .35) => play(ac, pick('cloth', 2), { gain, rate: near(.95, .05) });
export const page = (ac) => play(ac, 'page', { gain: .3, rate: near(1, .05) });
/** The sound that goes with a hand sign, if it has one. */
export function gesture(ac, name, { distance = 0, pan = 0 } = {}) { const s = { CLAP: ['applause', .5], CHEER: ['cheer', .55], LAUGH: ['laugh', .5] }[name]; if (s && distance < 24) play(ac, s[0], { gain: s[1] / (1 + distance * .18), rate: near(1, .07), pan, echo: .12 }); }
export const click = (ac) => play(ac, 'click', { gain: .5 });
export const tick = (ac) => play(ac, 'tick', { gain: .9 });
export const chatPing = (ac) => play(ac, 'pluck', { gain: .45 });
export function hit(ac) { play(ac, 'knife', { gain: .4, cut: 5000 }); play(ac, 'punch', { gain: .95, rate: .85, at: .1 }); play(ac, 'thud', { gain: .9, rate: .7, at: .12, echo: .3 }); }
/** `gap` is the time between beats in milliseconds; the beats come a little faster each time. */
export function heartbeat(ac, count = 3, gap = 700, gain = .5) { for (let i = 0; i < count; i++) { const at = i * gap / 1000 * (1 - i * .04); play(ac, 'thud', { gain, rate: .62, cut: 180, at }); play(ac, 'thud', { gain: gain * .7, rate: .74, cut: 180, at: at + .2 }); } }

// ---- The village speaks: the same bell and wood for every turn of the match ----
const bell = (ac, at, gain, rate) => play(ac, 'bell', { gain, rate, at, echo: .5 });
export const dusk = (ac) => { bell(ac, 0, .42, .56); bell(ac, 1.5, .36, .56); };
export const dawn = (ac) => { bell(ac, 0, .34, .84); bell(ac, .8, .34, .84); };
export const voteOpens = (ac) => { play(ac, 'knock', { gain: .6, echo: .4 }); play(ac, 'knock', { gain: .6, echo: .4, at: .28, rate: .97 }); };
export const voteCast = (ac) => play(ac, 'tap', { gain: .45, echo: .1 });
export function voteEnds(ac, someoneOut) { if (!someoneOut) { play(ac, 'knock', { gain: .4, rate: .9, echo: .3 }); return; } play(ac, 'thud', { gain: .7, rate: .8, echo: .4 }); bell(ac, .12, .4, .5); }
export function matchEnds(ac, winner) { chord(ac, winner === 'MAFIA' ? [220, 261.6, 329.6, 311.1] : winner === 'JESTER' ? [392, 370, 440, 523.3] : [261.6, 329.6, 392, 523.3]); if (winner === 'MAFIA') bell(ac, .8, .35, .5); }

/** A music box: used by the dreams and at the end of a match. */
export function chime(ac, f, { at = 0, gain = .05, length = .9, echo = .5 } = {}) {
  if (!ac || ac.state !== 'running') return; const t = ac.currentTime + at, g = ac.createGain(), e = ac.createGain(); e.gain.value = echo; g.connect(out(ac, 'effects')); g.connect(e).connect(out(ac, 'echo'));
  for (const [ratio, level, d] of [[1, 1, 1], [2.01, .22, .55], [5.4, .07, .16]]) { const o = ac.createOscillator(), a = ac.createGain(); o.frequency.value = f * ratio; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(gain * level, t + .006); a.gain.exponentialRampToValueAtTime(.00005, t + length * d); o.connect(a).connect(g); o.start(t); o.stop(t + length * d + .02); }
}
const chord = (ac, notes) => notes.forEach((f, i) => chime(ac, f, { at: i * .2, gain: .13, length: 2.4, echo: .8 }));
