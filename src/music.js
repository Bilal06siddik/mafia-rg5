// Original emote music: tiny step-sequenced loops, played by soft synthesizers over recorded drum hits (no borrowed melodies).
import { out as bus } from './audio.js';
import { sound } from './sounds.js';
const N = (m) => 440 * 2 ** ((m - 69) / 12);
// 16 steps per bar. k=kick c=clap h=hat; bass/lead are MIDI notes (0 = rest).
const SONGS = {
  FLOSS:  { bpm: 128, k: 'x...x...x...x...', c: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', bass: [45,0,0,45, 0,0,48,0, 41,0,0,41, 0,43,0,0], lead: [69,0,72,0, 76,0,74,72, 0,69,0,67, 69,0,0,0], wave: 'square' },
  WIGGLE: { bpm: 112, k: 'x..x..x.x..x..x.', c: '....x.......x..x', h: '..x...x...x...x.', bass: [38,0,38,0, 0,41,0,38, 36,0,36,0, 0,34,0,36], lead: [0,74,0,77, 0,74,72,0, 0,70,0,72, 0,74,0,0], wave: 'sawtooth' },
  ROBOT:  { bpm: 100, k: 'x.......x.......', c: '....x.......x...', h: 'x...x...x...x..x', bass: [33,33,0,33, 0,33,0,0, 36,36,0,36, 0,31,0,0], lead: [81,0,0,0, 78,0,81,0, 0,83,0,0, 81,0,76,0], wave: 'square' },
  DISCO:  { bpm: 120, k: 'x...x...x...x...', c: '....x.......x...', h: '..x...x...x...x.', bass: [40,52,40,52, 40,52,40,52, 43,55,43,55, 38,50,38,50], lead: [0,0,76,0, 79,0,83,0, 81,0,79,0, 76,0,0,0], wave: 'triangle' },
  HYPE:   { bpm: 140, k: 'x..x..x...x.x...', c: '....x.......x...', h: 'x.xxx.x.x.xxx.x.', bass: [36,0,0,36, 0,0,39,0, 34,0,0,34, 0,32,0,34], lead: [72,0,75,0, 79,0,75,0, 77,0,74,0, 70,0,0,72], wave: 'sawtooth' },
  TWIST:  { bpm: 156, k: 'x...x...x...x...', c: '..x...x...x...x.', h: 'x.x.x.x.x.x.x.x.', bass: [41,0,45,0, 48,0,50,0, 51,0,50,0, 48,0,45,0], lead: [65,0,0,69, 0,72,0,0, 74,0,72,0, 69,0,65,0], wave: 'triangle' },
};
export const SONG_NAMES = Object.keys(SONGS);

/** Start a dance loop; returns { setVolume(0..1), stop() }. */
export function playSong(ac, name, volume = 1) {
  const s = SONGS[name]; if (!ac || !s) return { setVolume() {}, stop() {} };
  const out = ac.createGain(); out.gain.value = volume * .22;
  const comp = ac.createDynamicsCompressor(); out.connect(comp).connect(bus(ac, 'music'));
  const delay = ac.createDelay(1), back = ac.createGain(); delay.delayTime.value = 60 / s.bpm * .75; back.gain.value = .28; delay.connect(back).connect(delay); delay.connect(out);
  const step = 60 / s.bpm / 4; let i = 0, next = ac.currentTime + .05, stopped = false;
  const noiseBuf = ac.createBuffer(1, ac.sampleRate * .2, ac.sampleRate); const nd = noiseBuf.getChannelData(0); for (let j = 0; j < nd.length; j++) nd[j] = Math.random() * 2 - 1;
  const env = (node, t, a, d, peak) => { node.gain.setValueAtTime(0.0001, t); node.gain.linearRampToValueAtTime(peak, t + a); node.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
  const kick = (t) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .12); env(g, t, .002, .18, 1.1); o.connect(g).connect(out); o.start(t); o.stop(t + .22); hitOf('thud', t, .5, 1.3); };
  const hitOf = (name, t, v, rate) => { const b = sound(name); if (!b) return; const n = ac.createBufferSource(), g = ac.createGain(); n.buffer = b; n.playbackRate.value = rate; g.gain.value = v; n.connect(g).connect(out); n.start(t); };
  const clap = (t) => { for (const d of [0, .011, .023]) noise(t + d, 1100, d ? .09 : .02, .3); hitOf('tap', t, .35, 1.5); };
  const noise = (t, hp, d, peak) => { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = hp; env(g, t, .001, d, peak); n.connect(f).connect(g).connect(out); n.start(t); n.stop(t + d + .02); };
  // Two slightly different voices and a filter that closes after each note: rounder than one bare wave.
  const tone = (t, f, wave, d, peak, cut, echo) => {
    const g = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(cut, t); lp.frequency.exponentialRampToValueAtTime(cut * .35, t + d); env(g, t, .008, d, peak); lp.connect(g).connect(out); if (echo) g.connect(delay);
    for (const cents of [-6, 6]) { const o = ac.createOscillator(), h = ac.createGain(); h.gain.value = .6; o.type = wave; o.frequency.value = f; o.detune.value = cents; o.connect(h).connect(lp); o.start(t); o.stop(t + d + .05); }
  };
  const tick = () => {
    if (stopped) return;
    while (next < ac.currentTime + .15) {
      const k = i % 16, sw = k % 2 ? step * .12 : 0, t = next + sw;
      if (s.k[k] === 'x') kick(t); if (s.c[k] === 'x') clap(t); if (s.h[k] === 'x') noise(t, 8000, k % 4 ? .03 : .05, k % 4 ? .1 : .15);
      if (s.bass[k]) tone(t, N(s.bass[k]), 'sawtooth', step * 1.6, .55, 420);
      if (s.lead[k]) tone(t, N(s.lead[k]), s.wave, step * 1.8, .2, 2200, true);
      next += step; i++;
    }
    timer = setTimeout(tick, 40);
  };
  let timer = setTimeout(tick, 0);
  return { setVolume(v) { out.gain.setTargetAtTime(Math.max(0, v) * .22, ac.currentTime, .08); },
    stop() { if (stopped) return; stopped = true; clearTimeout(timer); out.gain.setTargetAtTime(0, ac.currentTime, .12); setTimeout(() => { try { out.disconnect(); comp.disconnect(); delay.disconnect(); back.disconnect(); } catch {} }, 700); } };
}
