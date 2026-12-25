// Volume buses and quiet synthesized ambience (wind, rain, crickets, birds, thunder). No sound files.
const load = (k, d) => { try { const v = localStorage.getItem('rg5.vol.' + k); return v === null ? d : Number(v); } catch { return d; } };
export const volume = { master: load('master', .9), effects: load('effects', 1), ambience: load('ambience', .6), music: load('music', .8), voices: load('voices', 1), narrator: load('narrator', 1) };
let ctx = null, buses = null, amb = null, nextBug = 0, nextBird = 0;

function graph(ac) {
  if (ctx === ac && buses) return buses;
  ctx = ac; amb = null; const master = ac.createGain(); master.gain.value = volume.master; master.connect(ac.destination); buses = { master };
  for (const k of ['effects', 'ambience', 'music']) { const g = ac.createGain(); g.gain.value = volume[k]; g.connect(master); buses[k] = g; }
  return buses;
}
/** Where a sound should be plugged in: out(ac, 'effects' | 'ambience' | 'music'). */
export const out = (ac, kind = 'effects') => graph(ac)[kind];
/** The effects bus, heard from one side: -1 is left, 1 is right. */
export function sided(ac, pan = 0) { const to = out(ac, 'effects'); if (!pan || !ac.createStereoPanner) return to; const p = ac.createStereoPanner(); p.pan.value = pan; p.connect(to); return p; }
export const narratorLevel = () => Math.min(1, volume.narrator * volume.master);
export function setVolume(k, v) {
  volume[k] = v; try { localStorage.setItem('rg5.vol.' + k, String(v)); } catch { /* private mode */ }
  if (buses?.[k]) buses[k].gain.setTargetAtTime(v, ctx.currentTime, .05);
}
function noise(ac, seconds, brown) {
  const b = ac.createBuffer(1, ac.sampleRate * seconds, ac.sampleRate), d = b.getChannelData(0); let l = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { l = (l + .02 * w) / 1.02; d[i] = l * 3.5; } else d[i] = w; } return b;
}
function start(ac) {
  const layer = (buf, type, f) => { const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = buf; s.loop = true; fl.type = type; fl.frequency.value = f; g.gain.value = 0; s.connect(fl).connect(g).connect(out(ac, 'ambience')); s.start(); return { g, fl }; };
  amb = { white: noise(ac, 2, false), wind: layer(noise(ac, 6, true), 'lowpass', 420) }; amb.rain = layer(amb.white, 'highpass', 1800);
}
const ease = (p, v, t = 1.2) => p.setTargetAtTime(v, ctx.currentTime, t);
/** Call a few times per second. */
export function updateAmbience(ac, { night, weather, inside, asleep, on }) {
  if (!ac || ac.state !== 'running') return; graph(ac); if (!amb) start(ac); const now = ac.currentTime, damp = inside ? .45 : 1, storm = weather === 'STORM';
  ease(amb.wind.g.gain, on ? (.16 + (storm ? .3 : weather === 'FOG' ? .06 : 0) + Math.sin(now * .23) * .05) * damp : 0); ease(amb.wind.fl.frequency, storm ? 700 : 380 + Math.sin(now * .31) * 90);
  ease(amb.rain.g.gain, on && (storm || weather === 'RAIN') ? (storm ? .1 : .065) * (inside ? .4 : 1) : 0); ease(amb.rain.fl.frequency, inside ? 900 : 1800);
  if (!on) return;
  const tone = (f, t, d, v, f2 = f) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v * damp, t + d * .25); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(out(ac, 'ambience')); o.start(t); o.stop(t + d + .02); };
  const wet = storm || weather === 'RAIN';
  // Night insects stay very quiet while you listen in bed, so footsteps remain clear.
  if (night && !wet && now > nextBug) { const f = 4100 + Math.random() * 500, v = asleep ? .008 : .02; for (let i = 0; i < 4; i++) tone(f, now + .05 + i * .06, .045, v); nextBug = now + .7 + Math.random() * 1.6; }
  if (!night && !wet && now > nextBird) { const f = 2300 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) tone(f, now + .05 + i * .16, .11, .022, f * (1.12 + Math.random() * .25)); nextBird = now + 3 + Math.random() * 7; }
}
export function thunder(ac) {
  if (!ac || ac.state !== 'running') return; graph(ac); if (!amb) start(ac); const t = ac.currentTime + .5 + Math.random(), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = amb.white; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(240, t); f.frequency.exponentialRampToValueAtTime(50, t + 3); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.75, t + .12); g.gain.exponentialRampToValueAtTime(.0001, t + 3.4);
  s.connect(f).connect(g).connect(out(ac, 'ambience')); s.start(t); s.stop(t + 3.5);
}
