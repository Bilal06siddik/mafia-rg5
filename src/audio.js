// Volume buses. Every sound of the game except the players' voices goes through here.
const load = (k, d) => { try { const v = localStorage.getItem('rg5.vol.' + k); return v === null ? d : Number(v); } catch { return d; } };
export const volume = { master: load('master', .9), effects: load('effects', 1), ambience: load('ambience', .6), music: load('music', .8), voices: load('voices', 1), narrator: load('narrator', 1) };
let ctx = null, buses = null, talking = false;

function graph(ac) {
  if (ctx === ac && buses) return buses;
  // The limiter only catches peaks, so a near step stays louder than a far one.
  ctx = ac; const limit = ac.createDynamicsCompressor(); limit.threshold.value = -4; limit.knee.value = 4; limit.ratio.value = 16; limit.attack.value = .002; limit.release.value = .12; limit.connect(ac.destination);
  const master = ac.createGain(); master.gain.value = volume.master; master.connect(limit);
  const bed = ac.createGain(); bed.gain.value = talking ? .4 : 1; bed.connect(master); buses = { master, bed }; // steps back while somebody talks
  for (const k of ['effects', 'ambience', 'music']) { const g = ac.createGain(); g.gain.value = volume[k]; g.connect(k === 'effects' ? master : bed); buses[k] = g; }
  const echo = ac.createConvolver(), wet = ac.createGain(); echo.buffer = air(ac); wet.gain.value = .5; echo.connect(wet).connect(buses.effects); buses.echo = echo;
  return buses;
}
/** The open air of the village: a short, soft echo. */
export function air(ac, seconds = 1.1) {
  const n = Math.floor(ac.sampleRate * seconds), b = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { l += ((Math.random() * 2 - 1) - l) * (.45 - .35 * i / n); d[i] = l * Math.pow(1 - i / n, 4); } }
  return b;
}
/** Where a sound should be plugged in: out(ac, 'effects' | 'ambience' | 'music' | 'echo'). */
export const out = (ac, kind = 'effects') => graph(ac)[kind];
export const narratorLevel = () => Math.min(1, volume.narrator * volume.master);
const narratorListeners = new Set();
export const onNarratorVolume = (fn) => { narratorListeners.add(fn); };
export function setVolume(k, v) {
  volume[k] = v; try { localStorage.setItem('rg5.vol.' + k, String(v)); } catch { /* private mode */ }
  if (buses?.[k]) buses[k].gain.setTargetAtTime(v, ctx.currentTime, .05);
  if (k === 'narrator' || k === 'master') for (const fn of narratorListeners) fn(narratorLevel());
}
/** Voice chat: ambience and music make room while another player talks. */
export function duck(on) { if (on === talking) return; talking = on; buses?.bed.gain.setTargetAtTime(on ? .4 : 1, ctx.currentTime, on ? .08 : .5); }
