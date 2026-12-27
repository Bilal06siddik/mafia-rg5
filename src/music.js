// The dance songs: composed for this game and rendered by tools/songs.py. They are only downloaded when somebody is about to dance.
import { out as bus } from './audio.js';
import { DANCES, MOVES, SONG_OF } from '../shared/emotes.js';

export const SONG_NAMES = [...DANCES, ...MOVES]; // every emote that comes with a song
const PAD = .25, LENGTH = { FLOSS: 14.4, WIGGLE: 14.4, ROBOT: 16, DISCO: 16, HYPE: 13.76, TWIST: 18.48, SHAABI: 16 }; // seconds; the file has PAD more at both ends
const songs = new Map();
const song = (ac, name) => { if (!songs.has(name)) songs.set(name, fetch(`/songs/${name.toLowerCase()}.mp3`).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.arrayBuffer(); }).then((b) => ac.decodeAudioData(b)).catch((e) => { songs.delete(name); throw e; })); return songs.get(name); };
/** Call when the emote wheel opens, so that the first dance starts with its song. */
export function fetchSongs(ac) { if (ac) for (const n of DANCES) song(ac, n).catch(() => {}); }

/** Start a dance song; returns { setVolume(0..1), stop() }. */
export function playSong(ac, emote, volume = 1) {
  const name = SONG_OF[emote] || emote;
  if (!ac || !LENGTH[name]) return { setVolume() {}, stop() {} };
  const g = ac.createGain(), asked = ac.currentTime; let source = null, stopped = false; g.gain.value = 0; g.connect(bus(ac, 'music'));
  const level = (v) => Math.max(0, v) * .5; let want = level(volume);
  song(ac, name).then((buffer) => {
    if (stopped) return; source = ac.createBufferSource(); source.buffer = buffer; source.loop = true; source.loopStart = PAD; source.loopEnd = PAD + LENGTH[name]; source.connect(g);
    source.start(0, PAD + (ac.currentTime - asked) % LENGTH[name]); g.gain.setTargetAtTime(want, ac.currentTime, .02); // late, but on the beat of the dance
  }).catch(() => { /* no song: the dance goes on without it */ });
  return { setVolume(v) { want = level(v); if (source) g.gain.setTargetAtTime(want, ac.currentTime, .08); },
    stop() { if (stopped) return; stopped = true; g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0, ac.currentTime, .1); setTimeout(() => { try { source?.stop(); g.disconnect(); } catch { /* it never started */ } }, 600); } };
}
