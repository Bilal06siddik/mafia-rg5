// Screen-space cinematics: eyelids, narrator voice + subtitles, death effect, a few synthesized sounds.
import { out, narratorLevel } from './audio.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let root, lidTop, lidBot, blurEl, subtitle, shade, flash, deathText, lid = 0;

export function initFx() {
  root = document.createElement('div'); root.id = 'fxLayer';
  root.innerHTML = `<div id="wakeBlur"></div><div class="lid top"></div><div class="lid bottom"></div>
    <div id="deathShade"></div><div id="deathFlash"></div><div id="deathText"><small>THE NIGHT TOOK YOU</small><strong>You were killed</strong><span>You are now a spectator. Watch, but keep the secret.</span></div>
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
  const pref = [/Daniel|George|Ryan|Arthur|Guy|Christopher|Male/i, /en-GB/i];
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
    u.rate = .9; u.pitch = .72; u.volume = narratorLevel(); speechSynthesis.speak(u);
  } catch {}
}

// ---- Sounds ----------------------------------------------------------------------------------
export function heartbeat(ac, count = 3, gap = 700, vol = .5) {
  if (!ac) return; const now = ac.currentTime;
  for (let i = 0; i < count; i++) for (const [off, f] of [[0, 62], [.16, 55]]) {
    const t = now + i * gap / 1000 * (1 - i * .08) + off, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(30, t + .18);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .22);
    o.connect(g).connect(out(ac, 'effects')); o.start(t); o.stop(t + .25);
  }
}
export function hitSound(ac) {
  if (!ac) return; const now = ac.currentTime, len = .5, buf = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  const src = ac.createBufferSource(), lp = ac.createBiquadFilter(), g = ac.createGain(); src.buffer = buf; lp.type = 'lowpass'; lp.frequency.value = 900;
  g.gain.setValueAtTime(.9, now); src.connect(lp).connect(g).connect(out(ac, 'effects')); src.start(now);
  const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(90, now); o.frequency.exponentialRampToValueAtTime(35, now + .35);
  og.gain.setValueAtTime(.7, now); og.gain.exponentialRampToValueAtTime(.001, now + .4); o.connect(og).connect(out(ac, 'effects')); o.start(now); o.stop(now + .45);
}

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
  hitSound(hooks.ac); flash.classList.add('show'); hooks.roll?.(true);
  await W(lidTo(1, 900)); flash.classList.remove('show');
  deathText.classList.add('show'); await W(wait(2600));
  shade.classList.remove('show'); hooks.roll?.(false); deathText.classList.remove('show');
  document.body.classList.add('spectating');
  await lidTo(0, 1200);
  } catch { hooks.roll?.(false); }
}
export function clearNarration() { subQueue.length = 0; subtitle?.classList.remove('show'); try { speechSynthesis.cancel(); } catch {} }
export function clearDeath() { document.body.classList.remove('spectating', 'death-roll'); flash?.classList.remove('show'); shade?.classList.remove('show'); deathText?.classList.remove('show'); }
