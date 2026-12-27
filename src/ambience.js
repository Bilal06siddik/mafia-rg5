// The village around you: a low wind, rain, thunder, and now and then a bird by day. Steps, doors and voices matter more, so all of it stays far below them.
import { out } from './audio.js';
import { pick, play, sound } from './sounds.js';
const LAYERS = ['wind', 'rain', 'roof'], FADE = 1.5; let ctx = null, layers = {}, nextBird = 0;

/** The end of the recording melts into its start, so the loop has no gap or click. */
function seamless(ac, b) {
  const x = b.getChannelData(0), f = Math.floor(FADE * b.sampleRate), n = b.length - f, r = ac.createBuffer(1, n, b.sampleRate), y = r.getChannelData(0); y.set(x.subarray(0, n));
  for (let i = 0; i < f; i++) { const k = i / f * Math.PI / 2; y[i] = x[i] * Math.sin(k) + x[n + i] * Math.cos(k); } return r;
}
function layer(ac, name) {
  if (layers[name] || !sound(name)) return layers[name];
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = seamless(ac, sound(name)); s.loop = true; f.type = 'lowpass'; f.frequency.value = 9000; g.gain.value = 0;
  s.connect(f).connect(g).connect(out(ac, 'ambience')); s.start(0, Math.random() * s.buffer.duration); return layers[name] = { g: g.gain, f: f.frequency };
}
/** How loud each layer is. In bed everything steps back, so that footsteps outside stay clear. */
export function ambienceLevels({ night, weather, inside, asleep, on }) {
  if (!on) return { wind: 0, rain: 0, roof: 0, birds: 0 };
  const storm = weather === 'STORM', wet = storm || weather === 'RAIN', k = asleep ? .3 : inside ? .6 : 1, rain = storm ? .25 : .16;
  return { wind: (storm ? .22 : weather === 'FOG' || weather === 'SNOW' ? .18 : .12) * k, rain: !wet ? 0 : inside ? rain * (asleep ? .06 : .15) : rain, roof: wet && inside ? rain * (asleep ? .25 : .55) : 0, birds: !night && !wet && !asleep ? (inside ? .06 : .15) : 0 };
}
/** Call a few times per second. */
export function updateAmbience(ac, now) {
  if (!ac || ac.state !== 'running') return; if (ctx !== ac) { ctx = ac; layers = {}; nextBird = 0; }
  const want = ambienceLevels(now), t = ac.currentTime;
  if (want.birds && t > nextBird) { if (nextBird) play(ac, pick('bird', 3), { gain: want.birds, rate: .94 + Math.random() * .12, pan: Math.random() * 1.4 - .7, cut: now.inside ? 3500 : 0, echo: .1, bus: 'ambience' }); nextBird = t + 6 + Math.random() * 12; }
  for (const n of LAYERS) { const l = layer(ac, n); if (!l) continue; l.g.setTargetAtTime(want[n] * (n === 'wind' ? 1 + Math.sin(t * .23) * .3 : 1), t, 1.2); l.f.setTargetAtTime(now.inside && n !== 'roof' ? 1400 : 9000, t, .5); }
}
let clap = 0;
/** The flash comes first, the thunder rolls in after it. */
export function thunder(ac, { asleep = false, inside = false } = {}) { if (ac?.state === 'running') play(ac, `thunder${clap++ % 2}`, { gain: asleep ? .15 : .4, cut: inside ? 700 : 5000, at: .5 + Math.random() * 1.2, rate: .92 + Math.random() * .12, bus: 'ambience' }); }
