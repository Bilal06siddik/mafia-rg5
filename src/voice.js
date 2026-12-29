// Voice chat. Every two players have their own direct WebRTC connection that carries only sound; the game server just passes on the
// short texts needed to set it up (voiceSignal). Who may be heard is decided by the match (shared/voice.js), not by the players.
import { RTC } from '../shared/ice.js';
import { silentReason } from '../shared/voice.js';
import { isGhost, voiceFromAbove } from '../shared/ghosts.js';
import { duck, volume } from './audio.js';
import { formatMicDiag, micHelp, micNote, whereAmI, whyNot } from './mic-help.js';

const $ = (id) => document.getElementById(id);
const store = { get(k) { try { return localStorage.getItem('rg5.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('rg5.' + k, v); } catch { /* private mode */ } } };
const LOUD = .012; // below this it is room noise
const NOTHING = .00003; // below this there is not even room noise: a mute switch, a blocked or a wrong microphone
const peers = new Map(); // player id -> connection
const ignored = new Set(); // players this player does not want to hear
let hooks = null, room = null, state = null, selfId = null, soundOn = true;
let key = null; // names this page's part in the voice chat; a new one means "connect to me again"
let lobby = true; // the last state was the lobby
let mic = null, asking = false, muted = true /* everybody enters muted */, meter = null, announcedAt = 0;
let heard = false, silentFor = 0, levelAt = 0, noSignal = true, warned = false; // did any sound come from this microphone, and how many seconds has the game listened in vain; `noSignal`: not even room noise; `warned`: the panel about it was shown
let peakLevel = 0, lastLevel = 0, lastMicError = '', lastPerm = '', knownMics = [], autoTriedRaw = false;
const isRaw = () => store.get('micRaw') === '1';
function syncRawToggles() { const on = isRaw(); for (const el of document.querySelectorAll('.mic-raw-toggle')) el.checked = on; }
function diagText() {
  const s = mic?.getSettings?.() || {};
  return formatMicDiag({ label: mic?.label, readyState: mic?.readyState, trackMuted: mic?.muted, raw: isRaw(), sampleRate: s.sampleRate, channels: s.channelCount, acState: meter?.ac?.state, level: lastLevel, peak: peakLevel, permission: lastPerm, error: lastMicError, devices: knownMics });
}

const inVoice = () => key !== null;
const voiceOf = (id) => room?.players?.find((p) => p.id === id)?.voice;
const micState = () => (!mic ? 'none' : muted ? 'muted' : 'on');
function announce() { announcedAt = performance.now(); hooks.send('voiceState', { key, mic: micState() }); }

// ---- Connections ---------------------------------------------------------------------------------------------------------------
function open(peer, n) {
  peer.pc?.close(); peer.n = n; peer.live = false; peer.work = Promise.resolve();
  const pc = peer.pc = new RTCPeerConnection(RTC); peer.sender = null; peer.sent = undefined; peer.receiver = null;
  pc.onicecandidate = ({ candidate }) => { if (candidate) signal(peer, { type: 'ice', candidate }); };
  pc.ontrack = ({ track, receiver }) => { if (peer.pc !== pc) return; peer.receiver = receiver; peer.audio.srcObject = new MediaStream([track]); play(peer); apply(); };
  pc.onconnectionstatechange = () => {
    if (peer.pc !== pc) return; const now = performance.now(); peer.live = pc.connectionState === 'connected';
    if (peer.live) { peer.tries = 0; peer.retryAt = Infinity; } else if (pc.connectionState === 'failed') peer.retryAt = now + 2000 * peer.tries; else if (pc.connectionState === 'disconnected') peer.retryAt = now + 10000;
  };
  return pc;
}
const signal = (peer, message) => hooks.send('voiceSignal', { to: peer.id, data: JSON.stringify({ ...message, from: key, to: peer.key, n: peer.n }) });
/** Steps of one connection happen in order; a step for a connection that was replaced meanwhile is dropped. */
function step(peer, run) { const pc = peer.pc; peer.work = peer.work.then(() => (peer.pc === pc && pc.signalingState !== 'closed' ? run(pc) : null)).catch((e) => console.warn(`voice: ${e.message}`)); }
const play = (peer) => peer.audio.play().catch(() => {}); // refused before the first click: the click handler below tries again
async function attach(peer, transceiver) {
  transceiver.direction = 'sendrecv'; peer.sender = transceiver.sender; peer.sent = trackFor(peer); await peer.sender.replaceTrack(peer.sent); route(peer);
}
// A ghost's voice is not even sent to the living: their connection carries no microphone at all until the results.
const trackFor = (peer) => (silentReason(state, selfId, peer.id) === 'out' ? null : mic);
let routing = 0; // connections that are changing over; the microphone stays shut until they have
function route(peer) {
  const track = trackFor(peer); if (!peer.sender || peer.sent === track) return;
  peer.sent = track; routing++; peer.sender.replaceTrack(track).catch(() => {}).finally(() => { routing--; apply(); });
}
async function limit(sender) { try { const p = sender.getParameters(); if (!p.encodings?.length) return; p.encodings[0].maxBitrate = 32000; await sender.setParameters(p); } catch { /* the default is fine too */ } }

/** One side of each pair calls, the other answers. The caller also tries again when it does not work. */
function call(peer) {
  peer.tries++; peer.retryAt = performance.now() + 15000 + Math.min(45000, peer.tries * 5000); open(peer, peer.n + 1);
  step(peer, async (pc) => { await attach(peer, pc.addTransceiver('audio', { direction: 'sendrecv' })); await pc.setLocalDescription(await pc.createOffer()); signal(peer, { type: 'offer', sdp: pc.localDescription.sdp }); });
}
function receive({ from, data }) {
  let m; try { m = JSON.parse(data); } catch { return; } const peer = peers.get(from);
  if (!peer || m.to !== key || m.from !== peer.key) return;
  if (m.type === 'offer' && !peer.caller && m.n > peer.n) {
    peer.tries++; open(peer, m.n);
    step(peer, async (pc) => { await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp }); await attach(peer, pc.getTransceivers()[0]); await pc.setLocalDescription(await pc.createAnswer()); signal(peer, { type: 'answer', sdp: pc.localDescription.sdp }); await limit(peer.sender); });
  } else if (m.n !== peer.n || !peer.pc) return;
  else if (m.type === 'answer' && peer.caller) step(peer, async (pc) => { await pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }); await limit(peer.sender); });
  else if (m.type === 'ice') step(peer, (pc) => pc.addIceCandidate(m.candidate));
}
function drop(id) { const peer = peers.get(id); if (!peer) return; peers.delete(id); const pc = peer.pc; peer.pc = null; pc?.close(); peer.audio.srcObject = null; muffle(peer, false); }

// ---- Microphone ----------------------------------------------------------------------------------------------------------------
const where = whereAmI(navigator.userAgent, Boolean(globalThis.__TAURI_INTERNALS__));
const inLobby = () => (state?.phase || 'LOBBY') === 'LOBBY';
let panel = null, answerLater = false; // which step the microphone panel shows; the player closed it while the question was still open
function showPanel(kind) {
  const h = micHelp(kind, where); panel = kind; $('micTitle').textContent = h.title; $('micText').textContent = h.text;
  $('micSteps').replaceChildren(...(h.steps || []).map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
  for (const [id, label] of [['micGo', h.go], ['micLater', h.later]]) { $(id).textContent = label || ''; $(id).classList.toggle('hidden', !label); }
  $('micPick').classList.toggle('hidden', !h.pick); $('micDiagWrap').classList.toggle('hidden', !h.diag); $('micSystem').classList.toggle('hidden', !(h.system && where.app)); $('micPanel').classList.toggle('corner', Boolean(h.corner)); $('micPanel').classList.remove('hidden');
  if (h.diag) { syncRawToggles(); fillMics().then(() => { if (panel) $('micDiag').textContent = diagText(); }); permission().then((p) => { lastPerm = p; if (panel) $('micDiag').textContent = diagText(); }); $('micDiag').textContent = diagText(); }
  if (document.pointerLockElement) document.exitPointerLock(); // after the panel opens, so the game does not take it for a pause
}
/** Returns false when it was not open. */
export function closePanel() {
  if (!panel) return false; answerLater = asking; panel = null; $('micPanel').classList.add('hidden'); hooks.closed?.(); return true;
}
/** The chosen microphone, or the computer's usual one when that is gone. Chromium ignores a choice that is only `ideal`, so it must be `exact`. */
async function openMic(wanted, raw = isRaw()) {
  const proc = !raw;
  const ask = (more) => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: proc, noiseSuppression: proc, autoGainControl: proc, ...more } });
  if (!wanted) return ask();
  try { return await ask({ deviceId: { exact: wanted } }); } catch (e) { if (!['OverconstrainedError', 'NotFoundError'].includes(e.name)) throw e; return ask(); }
}
/** Asks for the microphone. `quiet`: the player did not press anything, the game remembers that they talked last time. */
async function startMic(quiet = false, resetAuto = true) {
  if (asking) { if (!quiet) showPanel('waiting'); return; }
  if (!navigator.mediaDevices?.getUserMedia) { if (!quiet) showPanel('insecure'); return; }
  if (resetAuto) autoTriedRaw = false;
  asking = true; answerLater = false; draw(); const began = performance.now();
  const waiting = setTimeout(() => showPanel('waiting'), panel ? 250 : 600); // no answer yet, so there is a question on the screen
  try {
    const got = await openMic(store.get('micId'));
    clearTimeout(waiting); const track = got.getAudioTracks()[0]; closePanel(); if (!inVoice()) { track.stop(); return; } // left while the question was open
    const first = !mic; stopMic(); mic = track; track.enabled = false; heard = false; silentFor = 0; noSignal = true; peakLevel = 0; lastLevel = 0; lastMicError = ''; if (!quiet) warned = false; store.set('mic', '1');
    track.onended = () => { if (mic === track) { stopMic(); swapMic(); announce(); startMic(true); } }; // unplugged: go on with another one
    listenToSelf(track); swapMic(); announce(); fillMics(); if (first && !quiet) hooks.toast(muted ? 'Your microphone is ready. You are muted: press M to talk.' : 'Your microphone is on. Press M to mute.', 5000);
  } catch (e) {
    clearTimeout(waiting); lastPerm = await permission(); lastMicError = `${e.name}${e.message ? `: ${e.message}` : ''}`; const kind = whyNot(e, lastPerm, performance.now() - began < 300, where); if (e.name === 'NotAllowedError') store.set('mic', '');
    if (!inVoice() || answerLater) closePanel(); else if (!quiet || panel || inLobby()) { if (panel === kind) hooks.toast('Still not working. Please check the steps.', 3500); showPanel(kind); } else hooks.toast(`${micHelp(kind, where).title}. Press M for help.`, 7000);
  } finally { asking = false; apply(); }
}
/** 'granted', 'denied' or 'prompt'; '' where the browser does not tell. */
async function permission() { try { return (await navigator.permissions.query({ name: 'microphone' })).state; } catch { return ''; } }
function stopMic() { const old = mic; mic = null; old?.stop(); meter?.source?.disconnect(); meter?.ear?.stop(); if (meter) meter.source = meter.ear = null; }
function swapMic() { for (const p of peers.values()) route(p); }
/** Listens to a copy of the microphone that never leaves this computer, so the level also shows while the player is muted. */
function listenToSelf(track) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!meter) { const ac = new AC(), node = ac.createAnalyser(); node.fftSize = 512; meter = { ac, node, data: new Float32Array(512) }; }
    meter.ac.resume(); meter.ear = track.clone(); meter.ear.enabled = true; meter.source = meter.ac.createMediaStreamSource(new MediaStream([meter.ear])); meter.source.connect(meter.node);
  } catch { meter = null; }
}
function ownLevel() { if (!mic || !meter?.source) return 0; meter.node.getFloatTimeDomainData(meter.data); let sum = 0; for (const v of meter.data) sum += v * v; return Math.sqrt(sum / meter.data.length); }

/** The level bar and the line next to it, so that a player sees a silent or wrong microphone before the others miss them. */
function showLevel(level) {
  const now = performance.now(), passed = Math.min(1, (now - levelAt) / 1000); levelAt = now;
  lastLevel = level; if (level > peakLevel) peakLevel = level;
  if (level > NOTHING) noSignal = false;
  if (level > LOUD) { heard = true; if (panel === 'silent') { closePanel(); hooks.toast('Your microphone works.'); } }
  else if (mic && meter?.source && meter.ac.state === 'running') silentFor += passed;
  for (const bar of document.querySelectorAll('.mic-level i')) bar.style.transform = `scaleX(${Math.min(1, Math.sqrt(level) * 1.8).toFixed(2)})`;
  if (panel && !$('micDiagWrap').classList.contains('hidden')) $('micDiag').textContent = diagText();
  // Some Windows headset/Realtek drivers feed pure zeros when Chromium echoCancellation/noiseSuppression is on: try raw mode automatically once.
  if (noSignal && !heard && !isRaw() && !autoTriedRaw && silentFor >= 4 && mic && !mic.muted && meter?.ac.state === 'running') {
    autoTriedRaw = true; store.set('micRaw', '1'); syncRawToggles(); startMic(true, false); return;
  }
  const on = inVoice() && Boolean(mic) && inLobby(); $('micCheck').classList.toggle('hidden', !on); if (!on) return;
  if ((noSignal || mic.muted) && !heard && silentFor >= 8 && !warned && !panel) { warned = true; showPanel('silent'); } // not even room noise, so this is not just a quiet player
  const note = micNote({ muted, cut: mic.muted, heard, seconds: silentFor }, where); put($('micNote'), note.text); $('micCheck').classList.toggle('silent', Boolean(note.silent)); $('micFix').classList.toggle('hidden', !note.silent);
}

/** The mute button: turns the microphone on the first time, then mutes and unmutes it. */
function toggle() {
  if (!inVoice()) return; if (!mic) { muted = false; return startMic(); }
  muted = !muted; announce(); apply(); hooks.toast(muted ? 'Microphone muted' : 'Microphone on');
}

// ---- How the living sound to a ghost: normal close by, quieter and muffled from far away. Ghosts hear each other clearly. ----
let beyond = null; // the audio context of these voices
/** Sends one player's voice through the filter, or takes it out again. */
function muffle(peer, on) {
  const stream = on ? peer.audio.srcObject : null; if ((peer.farOf || null) === stream) return;
  for (const n of Object.values(peer.far || {})) n.disconnect(); peer.far = null; peer.farOf = stream; if (!stream) return;
  try {
    beyond ??= new (window.AudioContext || window.webkitAudioContext)(); const ac = beyond, source = ac.createMediaStreamSource(stream), filter = ac.createBiquadFilter(), gain = ac.createGain();
    filter.type = 'lowpass'; filter.Q.value = .5; gain.gain.value = 0; source.connect(filter).connect(gain).connect(ac.destination);
    ac.resume(); peer.far = { source, filter, gain };
  } catch { /* only quieter, then */ }
}
/** Follows the ghost as it flies. The voice comes from the filter; where that does not run, the plain voice is only made quieter. */
function place(peer) {
  const loud = Math.min(1, volume.voices * volume.master); if (!peer.farOf) { peer.audio.volume = loud; return; }
  const v = voiceFromAbove(hooks.distance(peer.id)), e = peer.far, runs = Boolean(e) && beyond.state === 'running'; peer.audio.volume = runs ? 0 : loud * v.gain; if (!runs) return;
  for (const [param, value] of [[e.gain.gain, loud * v.gain], [e.filter.frequency, v.cut]]) param.setTargetAtTime(value, beyond.currentTime, .1);
}

// ---- What is heard, and what is shown --------------------------------------------------------------------------------------------
function apply() {
  swapMic(); if (mic) mic.enabled = inVoice() && !muted && !routing && !silentReason(state, selfId);
  const dead = isGhost(state, selfId);
  for (const [id, p] of peers) {
    p.audio.muted = !soundOn || ignored.has(id) || Boolean(silentReason(state, id, selfId));
    muffle(p, dead && !isGhost(state, id) && !p.audio.muted); place(p);
  }
  draw();
}
const talkingUntil = new Map(), levels = new Map();
function hear(now) {
  const loud = (id, level) => { levels.set(id, level); if (level > LOUD) talkingUntil.set(id, now + 300); };
  const own = ownLevel(); loud(selfId, mic?.enabled ? own : 0); showLevel(own); for (const [id, p] of peers) if (p.live && !p.audio.muted) loud(id, p.receiver?.getSynchronizationSources?.()[0]?.audioLevel || 0);
  duck([...peers.keys()].some(isTalking));
}
const isTalking = (id) => (talkingUntil.get(id) || 0) > performance.now() && !silentReason(state, id, selfId);
/** How far somebody's mouth is open: 0 while silent, up to 1 when loud. Only for people you can hear yourself. */
export const mouthOf = (id) => (inVoice() && isTalking(id) ? Math.min(1, .4 + (levels.get(id) || 0) * 4) : 0);
function markOf(id) {
  const v = voiceOf(id), p = peers.get(id);
  if (!v) return ['', '']; if (id !== selfId && ignored.has(id)) return ['🔕', 'You do not hear this player. Click to hear them again.'];
  if (id !== selfId && p && !p.live && p.tries > 1) return ['⚠️', 'No voice connection to this player yet. Still trying.'];
  const tip = id === selfId ? '' : ' Click to stop hearing them.';
  return v.mic === 'on' ? ['🎤', `Microphone on.${tip}`] : v.mic === 'muted' ? ['🔇', `Muted.${tip}`] : ['🎧', `Listening only.${tip}`];
}
const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };
function draw() {
  const on = inVoice(), why = on && silentReason(state, selfId);
  const [face, label] = asking ? ['🎤', 'Press Allow…'] : !mic ? ['🎤', 'Turn on microphone'] : muted ? ['🔇', 'Muted'] : why === 'asleep' ? ['💤', 'Silent while asleep'] : why === 'out' ? ['🤫', 'Watching: only listening'] : isGhost(state, selfId) ? ['👻', 'Only ghosts hear you'] : ['🎤', 'Microphone on'];
  for (const b of document.querySelectorAll('.voice-btn')) {
    b.classList.toggle('hidden', !on); b.classList.toggle('muted', Boolean(mic) && muted); b.classList.toggle('ask', !mic); b.classList.toggle('talking', on && isTalking(selfId));
    put(b.querySelector('i'), face); put(b.querySelector('span'), label); b.setAttribute('aria-pressed', String(Boolean(mic) && !muted));
  }
  for (const m of document.querySelectorAll('[data-voice]')) { const id = m.dataset.voice, [icon, tip] = on ? markOf(id) : ['', '']; put(m, icon); if (m.title !== tip) { m.title = tip; m.setAttribute('aria-label', tip); } m.classList.toggle('talking', on && isTalking(id)); }
  const names = on ? (room?.players || []).filter((p) => p.id !== selfId && isTalking(p.id)).map((p) => p.name) : [];
  const box = $('talking'); if (box.dataset.names !== names.join('\n')) { box.dataset.names = names.join('\n'); box.replaceChildren(...names.map((n) => { const e = document.createElement('span'); e.textContent = `🎤 ${n}`; return e; })); }
}
function tick() {
  if (!inVoice()) { duck(false); return; } const now = performance.now();
  for (const p of peers.values()) if (p.caller && now > p.retryAt) call(p);
  for (const p of peers.values()) if (p.farOf) place(p);
  hear(now); draw();
}

// ---- For the rest of the game ----------------------------------------------------------------------------------------------------
/** Call with every new room or game state. Joins, leaves and silences by itself. */
export function sync(r, s, id) {
  if (!hooks.online()) return; room = r; state = s; selfId = id;
  if (!r || !(s?.settings || r.game?.settings)?.voice) { if (inVoice()) leave(); return; }
  if (!inVoice()) {
    key = globalThis.crypto?.randomUUID?.() || `v${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`; announce();
    if (mic || asking) { /* back after a lost connection */ } else if (store.get('mic') === '1') startMic(true);
    else if (inLobby() && store.get('mic') !== 'no' && navigator.mediaDevices?.getUserMedia) showPanel('ask'); else hooks.toast('Voice chat is on. You are only listening: press M to talk.', 5000);
  } else if (voiceOf(id)?.key !== key && performance.now() - announcedAt > 1500) announce(); // the server lost track of us
  if (panel && lobby && !inLobby() && !asking) closePanel(); lobby = inLobby(); // the match starts: do not cover the role card
  const there = new Map(r.players.filter((p) => p.id !== id && p.voice && p.connected !== false).map((p) => [p.id, p.voice.key]));
  for (const [pid, p] of peers) if (there.get(pid) !== p.key) drop(pid);
  for (const [pid, k] of there) if (!peers.has(pid)) { const peer = { id: pid, key: k, caller: key < k, n: 0, tries: 0, retryAt: Infinity, live: false, pc: null, audio: new Audio(), work: Promise.resolve() }; peers.set(pid, peer); if (peer.caller) call(peer); }
  apply();
}
/** The connection to the game is gone, so nobody can tell who is asleep: be silent until it is back. */
export function pause() { key = null; for (const id of [...peers.keys()]) drop(id); apply(); }
export function leave() { pause(); stopMic(); muted = true; closePanel(); room = state = null; ignored.clear(); talkingUntil.clear(); levels.clear(); showLevel(0); draw(); }
export function setSound(on) { soundOn = on; apply(); }

async function fillMics() {
  const list = (await navigator.mediaDevices?.enumerateDevices?.().catch(() => []) || []).filter((d) => d.kind === 'audioinput' && d.label && d.deviceId);
  knownMics = list.map((d) => d.label);
  const now = mic?.getSettings?.().deviceId || store.get('micId');
  for (const pick of document.querySelectorAll('.mic-select')) {
    pick.closest('label').classList.toggle('hidden', !list.length); pick.replaceChildren(...list.map((d) => new Option(d.label, d.deviceId)));
    if (list.some((d) => d.deviceId === now)) pick.value = now;
  }
}
/** hooks: send(event, data), toast(text, ms), online(), distance(id) from this player's ears, closed() after the microphone panel closes */
export function initVoice(h, socket) {
  hooks = h; socket.on('voiceSignal', receive); socket.on('disconnect', pause); setInterval(tick, 100);
  for (const b of document.querySelectorAll('.voice-btn')) b.addEventListener('click', () => { b.blur(); toggle(); });
  document.addEventListener('click', (e) => {
    if (mic && meter?.ac.state === 'suspended') meter.ac.resume(); // a remembered microphone starts before the first click
    for (const p of peers.values()) if (p.audio.srcObject && p.audio.paused) play(p);
    const id = e.target.closest?.('[data-voice]')?.dataset.voice; if (!id || id === selfId || !voiceOf(id)) return;
    if (!ignored.delete(id)) ignored.add(id); apply();
  });
  $('micGo').addEventListener('click', () => startMic());
  $('micLater').addEventListener('click', () => { if (panel === 'ask') store.set('mic', 'no'); closePanel(); }); // the green button stays
  $('micFix').addEventListener('click', () => showPanel('silent'));
  $('micSystem').addEventListener('click', () => globalThis.__TAURI_INTERNALS__.invoke('open_mic_settings').catch(() => $('micSystem').classList.add('hidden'))); // apps up to 0.20 cannot
  $('micCopyDiag').addEventListener('click', () => navigator.clipboard?.writeText(diagText()).then(() => hooks.toast('Mic info copied. Paste it in chat to troubleshoot.', 3500), () => hooks.toast('Could not copy automatically. Select the text above.', 3500)));
  syncRawToggles();
  for (const rawToggle of document.querySelectorAll('.mic-raw-toggle')) rawToggle.addEventListener('change', () => { store.set('micRaw', rawToggle.checked ? '1' : ''); syncRawToggles(); if (mic) startMic(false, false); });
  addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName)) toggle(); });
  document.querySelectorAll('.open-settings').forEach((b) => b.addEventListener('click', fillMics));
  for (const pick of document.querySelectorAll('.mic-select')) pick.addEventListener('change', () => { store.set('micId', pick.value); if (mic) startMic(); });
  navigator.mediaDevices?.addEventListener?.('devicechange', fillMics);
  $('vol-voices').addEventListener('input', () => queueMicrotask(apply)); $('vol-master').addEventListener('input', () => queueMicrotask(apply));
  draw();
}
