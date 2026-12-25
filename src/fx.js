// Screen-space cinematics: eyelids, narrator voice + subtitles, death effect.
import { narratorLevel } from './audio.js';
import { heartbeat, hit } from './sounds.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let root, lidTop, lidBot, blurEl, subtitle, shade, flash, deathText, lid = 0;

export function initFx() {
  root = document.createElement('div'); root.id = 'fxLayer';
  root.innerHTML = `<div id="wakeBlur"></div><div class="lid top"></div><div class="lid bottom"></div>
    <div id="deathShade"></div><div id="deathFlash"></div><div id="deathText"><strong>You were killed</strong><span>You can keep watching, but don't tell the others what you see.</span></div>
    <div id="subtitle"></div>`;
  document.querySelector('#app').appendChild(root);
  lidTop = root.querySelector('.lid.top'); lidBot = root.querySelector('.lid.bottom'); blurEl = root.querySelector('#wakeBlur');
  subtitle = root.querySelector('#subtitle'); shade = root.querySelector('#deathShade'); flash = root.querySelector('#deathFlash'); deathText = root.querySelector('#deathText');
  setLid(0, 0);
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
let voiceOn = (() => { try { return localStorage.getItem('rg5.voice') !== 'off'; } catch { return true; } })();
let voice = null, subBusy = false; const subQueue = [];
async function runSubtitles() {
  if (subBusy) return; subBusy = true;
  while (subQueue.length) {
    const text = subQueue.shift(); subtitle.textContent = text; subtitle.classList.add('show');
    await wait(Math.max(1900, text.split(' ').length * 390)); subtitle.classList.remove('show'); await wait(280);
  }
  subBusy = false;
}
function pickVoice() {
  const vs = speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang)); if (!vs.length) return null;
  const pref = [/(Ryan|Thomas|Guy|Christopher|Brian|Andrew).*Natural/i, /Natural/i, /Daniel|George|Ryan|Arthur|Guy|Christopher|\bMale/i, /en-GB/i]; // the natural voices sound far less like a robot
  for (const p of pref) { const v = vs.find((x) => p.test(x.name) || p.test(x.lang)); if (v) return v; }
  return vs[0];
}
if (typeof speechSynthesis !== 'undefined') speechSynthesis.onvoiceschanged = () => { voice = pickVoice(); };
export function setVoice(on) { voiceOn = on; try { localStorage.setItem('rg5.voice', on ? 'on' : 'off'); } catch {} if (!on) speechSynthesis?.cancel(); }
export const voiceEnabled = () => voiceOn;
export function narrate(text, { speak = true } = {}) {
  if (!text) return;
  subQueue.push(text); if (subQueue.length > 4) subQueue.shift(); runSubtitles();
  if (!speak || !voiceOn || typeof speechSynthesis === 'undefined') return;
  try {
    voice ||= pickVoice();
    const u = new SpeechSynthesisUtterance(text); if (voice) u.voice = voice; u.lang = voice?.lang || 'en-GB';
    u.rate = .92; u.pitch = .92; u.volume = narratorLevel(); speechSynthesis.speak(u);
  } catch {}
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
export function clearNarration() { subQueue.length = 0; subtitle?.classList.remove('show'); try { speechSynthesis.cancel(); } catch {} }
export function clearDeath() { document.body.classList.remove('spectating', 'death-roll'); flash?.classList.remove('show'); shade?.classList.remove('show'); deathText?.classList.remove('show'); }
