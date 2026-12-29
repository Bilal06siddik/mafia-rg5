// Screen-space cinematics: eyelids, narrator voice + subtitles, death effect.
import { narratorLevel, onNarratorVolume } from './audio.js';
import { heartbeat, hit } from './sounds.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let root, lidTop, lidBot, blurEl, subtitle, shade, flash, deathText, lid = 0;

export function initFx() {
  root = document.createElement('div'); root.id = 'fxLayer';
  root.innerHTML = `<div id="wakeBlur"></div><div class="lid top"></div><div class="lid bottom"></div>
    <div id="deathShade"></div><div id="deathFlash"></div><div id="deathText"><strong>You were killed</strong><span>You are a ghost now. The living cannot see or hear you.</span></div>
    <div id="subtitle"></div>`;
  document.querySelector('#app').appendChild(root);
  lidTop = root.querySelector('.lid.top'); lidBot = root.querySelector('.lid.bottom'); blurEl = root.querySelector('#wakeBlur');
  subtitle = root.querySelector('#subtitle'); shade = root.querySelector('#deathShade'); flash = root.querySelector('#deathFlash'); deathText = root.querySelector('#deathText');
  setLid(0, 0);
  preloadNarrator();
}
function setLid(v, ms) {
  lid = v; for (const el of [lidTop, lidBot, blurEl]) el.style.transitionDuration = `${ms}ms`;
  lidTop.style.transform = `translateY(${(-150 + v * 150).toFixed(1)}%)`; lidBot.style.transform = `translateY(${(150 - v * 150).toFixed(1)}%)`;
  blurEl.style.opacity = String(Math.min(1, v * 1.6));
}
export function lidTo(v, ms = 400) { setLid(v, ms); return wait(ms); }
export const eyesClosed = () => lid > .95;
let run = 0; // a newer eye sequence cancels the older one
export function openEyes(ms = 500) { run++; return lidTo(0, ms); }
/** Groggy wake-up: eyes flutter open, close, open again. */
export async function blinkAwake() {
  const id = ++run;
  for (const [v, ms, hold] of [[1, 0, 200], [.62, 520, 0], [1, 170, 260], [.35, 480, 0], [.8, 150, 120], [0, 750, 0]]) {
    await lidTo(v, ms); if (id !== run) return false;
    if (hold) { await wait(hold); if (id !== run) return false; }
  }
  return true;
}
export function closeEyes(ms = 1300) { run++; return lidTo(1, ms); }

// ---- Narrator --------------------------------------------------------------------------------
const EXACT_CLIPS = {
  'Everyone, go to sleep.': 'everyone_sleep',
  'Everyone, wake up.': 'everyone_wake',
  'Mafia, wake up.': 'mafia_wake',
  'Mafia, go back to sleep.': 'mafia_sleep',
  'Doctor, wake up.': 'doctor_wake',
  'Doctor, go back to sleep.': 'doctor_sleep',
  'Detective, wake up.': 'detective_wake',
  'Detective, go back to sleep.': 'detective_sleep',
  'Bodyguard, wake up.': 'bodyguard_wake',
  'Bodyguard, go back to sleep.': 'bodyguard_sleep',
  'Nobody died last night.': 'nobody_died',
  'Someone was found dead.': 'someone_died',
};
export const NARRATOR_CLIPS = Object.values(EXACT_CLIPS);
export function clipForText(text) {
  if (!text) return null;
  if (EXACT_CLIPS[text]) return EXACT_CLIPS[text];
  if (/was found dead\.$/i.test(text)) return 'someone_died';
  return null;
}
let voiceOn = (() => { try { return localStorage.getItem('rg5.voice') !== 'off'; } catch { return true; } })();
let subBusy = false, speechBusy = false, currentAudio = null, speechGen = 0;
const subQueue = [], speechQueue = [], clipUrls = new Map();
function getClipUrl(name) {
  if (!clipUrls.has(name)) {
    const direct = `/narrator/${name}.mp3`;
    const p = typeof fetch === 'function'
      ? fetch(direct).then((r) => { if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.blob(); }).then((b) => URL.createObjectURL(b)).catch(() => direct)
      : Promise.resolve(direct);
    clipUrls.set(name, p);
  }
  return clipUrls.get(name);
}
function preloadNarrator() {
  if (typeof fetch !== 'function' || typeof URL?.createObjectURL !== 'function') return;
  for (const name of NARRATOR_CLIPS) getClipUrl(name);
}
async function runSubtitles() {
  if (subBusy) return; subBusy = true;
  while (subQueue.length) {
    const text = subQueue.shift(); subtitle.textContent = text; subtitle.classList.add('show');
    await wait(Math.max(1900, text.split(' ').length * 390)); subtitle.classList.remove('show'); await wait(280);
  }
  subBusy = false;
}
function playClip(url, gen) {
  return new Promise((resolve) => {
    if (gen !== speechGen || !voiceOn) return resolve();
    const audio = new Audio(url);
    audio.volume = narratorLevel();
    currentAudio = audio;
    const done = () => {
      audio.onended = audio.onerror = null;
      if (currentAudio === audio) currentAudio = null;
      resolve();
    };
    audio.onended = done;
    audio.onerror = done;
    const started = audio.play();
    if (started && typeof started.catch === 'function') started.catch(done);
  });
}
async function runSpeech() {
  if (speechBusy) return; speechBusy = true;
  const gen = speechGen;
  while (speechQueue.length && gen === speechGen && voiceOn) {
    const clip = speechQueue.shift();
    const url = await getClipUrl(clip);
    if (gen !== speechGen || !voiceOn) break;
    await playClip(url, gen);
    if (speechQueue.length && gen === speechGen && voiceOn) await wait(220);
  }
  if (gen === speechGen) speechBusy = false;
}
onNarratorVolume((level) => { if (currentAudio) currentAudio.volume = level; });
export function stopSpeech() {
  speechGen++;
  speechQueue.length = 0;
  if (currentAudio) {
    currentAudio.onended = currentAudio.onerror = null;
    try { currentAudio.pause(); currentAudio.currentTime = 0; } catch {}
    currentAudio = null;
  }
  speechBusy = false;
}
export function setVoice(on) { voiceOn = on; try { localStorage.setItem('rg5.voice', on ? 'on' : 'off'); } catch {} if (!on) stopSpeech(); }
export const voiceEnabled = () => voiceOn;
export function narrate(text, { speak = true } = {}) {
  if (!text) return;
  subQueue.push(text); if (subQueue.length > 4) subQueue.shift(); runSubtitles();
  if (!speak || !voiceOn || typeof Audio === 'undefined') return;
  const clip = clipForText(text);
  if (!clip) return;
  speechQueue.push(clip); if (speechQueue.length > 4) speechQueue.shift(); runSpeech();
}

// ---- Death -----------------------------------------------------------------------------------
/**
 * The victim's last moments: half-open eyes facing the wall, heartbeat, steps behind, a shadow, the blow.
 * hooks: { ac, step(dist), roll(on) }
 */
export async function deathCinematic(hooks) {
  const id = ++run, W = async (p) => { await p; if (id !== run) throw 0; }; // stops cleanly if the match ends meanwhile
  try {
  await W(lidTo(.5, 1400));
  heartbeat(hooks.ac, 4, 820, .45); await W(wait(1500));
  hooks.step?.(2.2); await W(wait(650)); hooks.step?.(1.2); await W(wait(500));
  shade.classList.add('show'); heartbeat(hooks.ac, 3, 380, .6); await W(wait(900));
  hit(hooks.ac); flash.classList.add('show'); hooks.roll?.(true);
  await W(lidTo(1, 900)); flash.classList.remove('show');
  deathText.classList.add('show'); await W(wait(2600));
  shade.classList.remove('show'); hooks.roll?.(false); deathText.classList.remove('show');
  document.body.classList.add('spectating');
  await lidTo(0, 1200);
  } catch { hooks.roll?.(false); }
}
export function clearNarration() { subQueue.length = 0; subtitle?.classList.remove('show'); stopSpeech(); }
export function clearDeath() { document.body.classList.remove('spectating', 'death-roll'); flash?.classList.remove('show'); shade?.classList.remove('show'); deathText?.classList.remove('show'); }
