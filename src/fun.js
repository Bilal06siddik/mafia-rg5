// The football in the lobby, the tomatoes, last letters and the group's record book. None of it changes the rules.
import * as THREE from 'three';
import { BALL_R, GOAL, KICK_REACH, goalSpots, stepBall, rolling, kick } from '../shared/ball.js';
import { play, chime } from './sounds.js';

const $ = (id) => document.getElementById(id), OPEN = ['LOBBY', 'RESULTS'];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let h = null, socket = null; // hooks from main.js: { scene, camera, audio, me, player, people, houses, phase, settings, alive, toast, side, resume, reduce }

// ---- Football -----------------------------------------------------------------------------------------------------------------
let ball = null, ballMesh = null, shadow = null, goals = null, goalsFor = 0, score = [0, 0], shown = new THREE.Vector3(), touchedAt = 0, bounceAt = 0;
const SIDE = ['Red', 'Blue'], TINT = [0xd8483f, 0x3f7fd8];
function ballTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#f4f2ea'; x.fillRect(0, 0, 512, 256); x.fillStyle = '#23262e'; x.strokeStyle = '#b9b6ab'; x.lineWidth = 3;
  for (let row = 0; row < 3; row++) for (let i = 0; i < 5; i++) { const cx = (i + (row % 2) * .5) * 102.4 + 51, cy = 50 + row * 78, wide = row === 1 ? 1 : 1.35; x.beginPath(); for (let k = 0; k < 5; k++) { const a = k * Math.PI * .4 - Math.PI / 2; x.lineTo(cx + Math.cos(a) * 21 * wide, cy + Math.sin(a) * 21); } x.closePath(); x.fill(); for (let k = 0; k < 5; k++) { const a = k * Math.PI * .4 - Math.PI / 2; x.beginPath(); x.moveTo(cx + Math.cos(a) * 21 * wide, cy + Math.sin(a) * 21); x.lineTo(cx + Math.cos(a) * 40 * wide, cy + Math.sin(a) * 40); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildGoals(n) {
  if (goals) { h.scene.remove(goals); goals.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
  goals = new THREE.Group(); goalsFor = n;
  goalSpots(n).forEach((g, side) => {
    const one = new THREE.Group(), post = new THREE.MeshStandardMaterial({ color: TINT[side], roughness: .6 }), net = new THREE.LineBasicMaterial({ color: 0xe9edf2, transparent: true, opacity: .5 });
    const bar = (x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), post); m.position.set(x, y, z); m.castShadow = true; one.add(m); };
    for (const s of [-1, 1]) { bar(s * GOAL.half, GOAL.height / 2, 0, .12, GOAL.height, .12); bar(s * GOAL.half, .05, .5, .08, .08, 1); } bar(0, GOAL.height, 0, GOAL.half * 2 + .12, .12, .12);
    const p = [], back = (y) => .35 + (1 - y / GOAL.height) * .65;
    for (let i = 0; i <= 12; i++) { const x = -GOAL.half + i * GOAL.half / 6; p.push(x, 0, back(0), x, GOAL.height, back(GOAL.height), x, GOAL.height, back(GOAL.height), x, GOAL.height, 0); }
    for (let i = 0; i <= 6; i++) { const y = i * GOAL.height / 6; p.push(-GOAL.half, y, back(y), GOAL.half, y, back(y)); for (const s of [-1, 1]) p.push(s * GOAL.half, y, 0, s * GOAL.half, y, back(y)); }
    one.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)), net)); one.position.set(g.x, 0, g.z); one.rotation.y = g.a; goals.add(one);
  });
  h.scene.add(goals);
}
function makeBall() {
  ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 28, 18), new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: .55 })); ballMesh.castShadow = true;
  shadow = new THREE.Mesh(new THREE.CircleGeometry(BALL_R * .95, 20), new THREE.MeshBasicMaterial({ color: 0x05070a, transparent: true, opacity: .32, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; h.scene.add(ballMesh, shadow);
}
const playing = () => Boolean(ball) && OPEN.includes(h.phase()) && h.inRoom();
export const ballNear = () => playing() && Math.hypot(ball.x - h.player.position.x, ball.z - h.player.position.z) < KICK_REACH && ball.y < 1.5;
export function shoot(yaw) { touch(-Math.sin(yaw), -Math.cos(yaw), 1); }
function touch(dx, dz, power) {
  const now = performance.now(); if (now - touchedAt < 220 || !kick(ball, h.player.position, dx, dz, power)) return; touchedAt = now;
  socket.emit('kickBall', { dx, dz, power }); thump(power, h.player.position);
}
const thump = (power, at) => { const d = Math.hypot(at.x - h.player.position.x, at.z - h.player.position.z), far = 1 / (1 + d * .16); play(h.audio(), 'punch', { gain: (.12 + power * .4) * far, rate: 1.35 - power * .25, cut: 2200, pan: h.side(at) }); play(h.audio(), 'thud', { gain: (.1 + power * .3) * far, rate: 1.5, pan: h.side(at) }); };
const roll = new THREE.Quaternion(), axis = new THREE.Vector3();
/** Every frame. `v` is how fast this player walks, in world directions. */
export function funFrame(dt, v, free) {
  const on = playing(); if (goals) goals.visible = on; if (ballMesh) ballMesh.visible = shadow.visible = on; $('goalScore').classList.toggle('hidden', !on || !(score[0] + score[1]) || !h.started());
  if (on) {
    if (!ballMesh) makeBall(); if (goalsFor !== h.houses()) buildGoals(h.houses());
    const fast = Math.hypot(v.x, v.z), p = h.player.position;
    if (free && fast > .8 && p.y < .3 && ball.y < .8 && Math.hypot(ball.x - p.x, ball.z - p.z) < .62) touch(ball.x - p.x + v.x * .16, ball.z - p.z + v.z * .16, Math.max(0, Math.min(.5, (fast * 1.25 - 3) / 11)));
    if (rolling(ball)) { const down = ball.vy; stepBall(ball, h.houses(), dt); if (down < -2 && ball.vy > 0 && performance.now() - bounceAt > 120) { bounceAt = performance.now(); thump(.1, ball); } }
    const was = shown.clone(); shown.lerp(axis.set(ball.x, ball.y, ball.z), 1 - Math.exp(-dt * 18)); const mx = shown.x - was.x, mz = shown.z - was.z, m = Math.hypot(mx, mz);
    if (m > 1e-4) ballMesh.quaternion.premultiply(roll.setFromAxisAngle(axis.set(mz / m, 0, -mx / m), m / BALL_R));
    ballMesh.position.copy(shown); const top = Math.hypot(shown.x, shown.z) < 3.4 ? .79 : .02; shadow.position.set(shown.x, top, shown.z); shadow.material.opacity = .34 / (1 + (shown.y - top) * 1.4);
  }
  flyTomatoes(dt);
}
function drawScore() { const s = $('goalScore'); s.replaceChildren(el('b', 'red', `Red ${score[0]}`), el('b', 'blue', `${score[1]} Blue`)); }

// ---- Tomatoes -----------------------------------------------------------------------------------------------------------------
const flying = [], stains = [], ray = new THREE.Raycaster(); let fruit = null, splatMap = null;
function parts() {
  if (fruit) return fruit; const g = new THREE.SphereGeometry(.095, 14, 10); g.scale(1, .86, 1);
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#c9281e'; x.beginPath();
  for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 2, r = 36 + Math.sin(a * 5 + 1) * 8 + Math.sin(a * 3) * 6 + Math.sin(a * 8 + 2) * 4; x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } x.fill(); for (const [a, b, d] of [[16, 40, 6], [108, 30, 7], [100, 106, 6], [30, 110, 5], [118, 74, 4]]) { x.beginPath(); x.arc(a, b, d, 0, 7); x.fill(); } x.fillStyle = '#e8583a'; x.beginPath(); x.arc(58, 58, 17, 0, 7); x.fill(); x.fillStyle = '#f3d27a'; for (const [a, b] of [[50, 52], [66, 50], [60, 68], [74, 64], [46, 70]]) { x.beginPath(); x.ellipse(a, b, 4, 2.4, a, 0, 7); x.fill(); }
  splatMap = new THREE.CanvasTexture(c); splatMap.colorSpace = THREE.SRGBColorSpace;
  return fruit = { g, red: new THREE.MeshStandardMaterial({ color: 0xd6321f, roughness: .35 }), leaf: new THREE.MeshStandardMaterial({ color: 0x3f7a32 }), star: new THREE.ConeGeometry(.05, .03, 5) };
}
const rootOf = (id) => (id === h.me() ? h.player : h.people.get(id)?.root), chest = (id, out) => { const r = rootOf(id); if (!r) return null; const mode = id === h.me() ? h.pose() : h.people.get(id).mode; return out.copy(r.position).setY(r.position.y + (mode === 'sit' ? 1.12 : 1.42)); };
/** Whoever is closest to the middle of the screen. */
function aimed() {
  const look = h.camera.getWorldDirection(new THREE.Vector3()), to = new THREE.Vector3(); let best = null, top = .965;
  for (const [id, r] of h.people) { if (!r.root.visible || r.eliminated || !chest(id, to)) continue; const d = to.sub(h.camera.position), far = d.length(); if (far > 24) continue; const k = d.normalize().dot(look); if (k > top) { top = k; best = id; } }
  return best;
}
export const canThrow = () => h.inRoom() && h.settings()?.tomatoes !== false && h.alive() && [...OPEN, 'DISCUSSION', 'VOTING'].includes(h.phase());
export function throwAt() {
  if (!canThrow()) { if (h.settings()?.tomatoes !== false && h.inRoom() && h.alive()) h.toast('Tomatoes are for the lobby and the table.'); return; }
  const id = aimed(); if (!id) { h.toast('Look at somebody first, then press X.'); return; }
  socket.emit('throwTomato', { targetId: id }, (r) => { if (r?.left === 0) h.toast('That was your last tomato for this meeting.'); else if (r?.left > 0) h.toast(`${r.left} ${r.left === 1 ? 'tomato' : 'tomatoes'} left for this meeting.`, 1400); });
}
function launch({ from, to }) {
  const a = chest(from, new THREE.Vector3()), b = chest(to, new THREE.Vector3()); if (!a || !b) return; const { g, red, leaf, star } = parts(), m = new THREE.Mesh(g, red), s = new THREE.Mesh(star, leaf); s.position.y = .085; m.add(s); m.castShadow = true;
  a.add(new THREE.Vector3().subVectors(b, a).setY(0).normalize().multiplyScalar(.35)); m.position.copy(a); h.scene.add(m); flying.push({ m, a, to, t: 0, long: Math.max(.35, a.distanceTo(b) / 13) }); h.thrown(from);
  play(h.audio(), 'cloth0', { gain: .3, rate: 1.5, pan: h.side(a) });
}
function flyTomatoes(dt) {
  const to = new THREE.Vector3();
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i]; f.t += dt / f.long; const end = chest(f.to, to), k = Math.min(1, f.t); if (!end) { h.scene.remove(f.m); flying.splice(i, 1); continue; }
    f.m.position.lerpVectors(f.a, end, k); f.m.position.y += Math.sin(k * Math.PI) * Math.min(1.6, f.long * 1.1); f.m.rotation.x += dt * 9; f.m.rotation.z += dt * 6;
    if (k >= 1) { h.scene.remove(f.m); flying.splice(i, 1); splat(f); }
  }
  const now = performance.now(); for (let i = stains.length - 1; i >= 0; i--) { const s = stains[i], left = s.until - now; s.m.material.opacity = Math.min(1, left / 1500); s.m.visible = !(s.mine && h.firstPerson()); if (left <= 0 || !s.m.parent?.parent) { s.m.removeFromParent(); s.m.material.dispose(); stains.splice(i, 1); } }
}
function splat({ to, a }) {
  const root = rootOf(to); if (!root) return; const at = chest(to, new THREE.Vector3()), d = new THREE.Vector3().subVectors(a, at).setY(0).normalize(), m = new THREE.Mesh(new THREE.PlaneGeometry(.5, .5), new THREE.MeshBasicMaterial({ map: splatMap, color: 0xd8d0d0, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 }));
  at.y += (Math.random() - .5) * .16;
  // Where the fruit really touches them: heads, hats and seated bodies all stick out differently.
  ray.set(at.clone().addScaledVector(d, 1.6), d.clone().negate()); ray.far = 1.7; ray.camera = h.camera; const hit = ray.intersectObject(root, true).find((x) => x.object.isMesh && x.object.visible); m.position.copy(at).addScaledVector(d, hit ? 1.6 - hit.distance + .03 : .5); m.lookAt(m.position.clone().add(d)); m.rotateZ(Math.random() * 6); h.scene.attach(m); root.attach(m); stains.push({ m, mine: to === h.me(), until: performance.now() + 9000 });
  const far = 1 / (1 + at.distanceTo(h.player.position) * .15); play(h.audio(), 'punch', { gain: .4 * far, rate: 1.7, cut: 1500, pan: h.side(at) }); play(h.audio(), 'cloth1', { gain: .5 * far, rate: .7, pan: h.side(at) });
  if (to === h.me()) { const s = $('tomatoFace'); s.style.setProperty('--x', `${32 + Math.random() * 36}%`); s.style.setProperty('--y', `${26 + Math.random() * 34}%`); s.classList.remove('hit'); void s.offsetWidth; s.classList.add('hit'); }
}

// ---- Last letters -------------------------------------------------------------------------------------------------------------
let mine = '', letterTimer = 0;
export const LETTER_PHASES = ['ROLE_CONFIRMATION', 'RETURN_HOME', 'MORNING', 'DISCUSSION', 'VOTING'];
export function readLetter(letter, wait = 0) {
  clearTimeout(letterTimer); if (!letter) return;
  letterTimer = setTimeout(() => { $('letterFrom').textContent = letter.name; $('letterText').textContent = letter.text; const c = $('letterCard'); c.classList.remove('hidden'); play(h.audio(), 'page', { gain: .4 }); letterTimer = setTimeout(() => c.classList.add('hidden'), 6500 + letter.text.length * 45); }, wait);
}
export function hideLetter() { clearTimeout(letterTimer); $('letterCard').classList.add('hidden'); }
/** The journal's Letter tab. */
export function drawLetters(body, { state, selfId, history }) {
  const on = state?.settings?.letters, me = state?.players?.find((p) => p.id === selfId), can = on && me?.alive && !me.sleeping && LETTER_PHASES.includes(state.phase);
  if (!on) { body.append(el('p', 'j-empty', 'Last letters are switched off in this room. The host can switch them on in the lobby.')); return; }
  body.append(el('div', 'j-round', 'Your last letter'), el('p', 'dim', 'Everyone reads it if you die, and nobody before that. You can change it until you go to sleep.'));
  const box = el('textarea', 'letter-box'), row = el('div', 'letter-row'), note = el('small', 'dim'), save = el('button', 'secondary-btn', 'Save letter'); box.maxLength = 180; box.rows = 4; box.value = mine; box.disabled = save.disabled = !can; box.placeholder = 'If you are reading this…'; box.setAttribute('aria-label', 'Your last letter');
  note.textContent = !me?.alive ? 'You are dead. It has been read.' : !can ? 'You can write by day.' : mine ? 'Saved.' : ''; box.oninput = () => { note.textContent = box.value.trim() === mine ? 'Saved.' : `Not saved yet. ${180 - box.value.length} left.`; };
  save.type = 'button'; save.onclick = () => socket.emit('writeLetter', { text: box.value }, (r) => { if (!r?.ok) { note.textContent = 'You can only write by day.'; return; } mine = r.text; note.textContent = mine ? 'Saved.' : 'Your letter is empty.'; }); row.append(note, save); body.append(box, row);
  const read = history.flatMap((r) => (r.letters || []).map((l) => ({ ...l, round: r.round }))); if (read.length) body.append(el('div', 'j-round', 'Letters of the dead'));
  for (const l of read.reverse()) { const i = el('div', 'j-item'), t = el('div', 'j-top'); t.append(el('b', '', l.name), el('span', '', `Round ${l.round}`)); i.append(t, el('p', '', l.text)); body.append(i); }
}

// ---- The group's record book -----------------------------------------------------------------------------------------------------
export const recordsOpen = () => !$('recordsPanel').classList.contains('hidden');
export function closeRecords() { $('recordsPanel').classList.add('hidden'); h.resume(); }
function openRecords() {
  if (document.pointerLockElement) document.exitPointerLock(); $('recordsPanel').classList.remove('hidden'); $('recordsBody').replaceChildren(el('p', 'j-empty', 'Loading…'));
  socket.timeout(5000).emit('getRecords', (err, list) => {
    const body = $('recordsBody'); if (err) { body.replaceChildren(el('p', 'j-empty', 'The server did not answer. Try again.')); return; }
    if (!list.length) { body.replaceChildren(el('p', 'j-empty', 'No matches yet. Finish one with at least two real players.')); return; }
    const t = el('table', 'r-table records'), head = el('tr', 'cap'); for (const x of ['', 'Player', 'Matches', 'Wins', 'Best player', 'Mafia wins', 'Survived']) head.append(el('td', '', x)); t.append(head);
    const name = h.name().toLowerCase(); list.forEach((p, i) => { const r = el('tr', p.name.toLowerCase() === name ? 'me' : ''); const rate = Math.round(p.won / Math.max(1, p.played) * 100); for (const x of [['🥇', '🥈', '🥉'][i] || i + 1, p.name, p.played, `${p.won} (${rate}%)`, p.best || '–', p.mafia ? `${p.mafiaWon} of ${p.mafia}` : '–', p.survived || '–']) r.append(el('td', '', x)); t.append(r); }); body.replaceChildren(t);
  });
}

export function forgetFun() { ball = null; score = [0, 0]; mine = ''; hideLetter(); for (const f of flying) h.scene.remove(f.m); flying.length = 0; }
export function initFun(s, hooks) {
  socket = s; h = hooks;
  socket.on('ball', (d) => {
    if (![d?.x, d?.y, d?.z, d?.vx, d?.vy, d?.vz].every(Number.isFinite)) return; if (!ball || d.reset) shown.set(d.x, d.y, d.z);
    const own = d.by === h.me(); if (d.by && !own) thump(Math.min(1, Math.hypot(d.vx, d.vz) / 14), d); if (own && ball && Math.hypot(ball.x - d.x, ball.z - d.z) < 1.5) { if (d.score) { score = d.score; drawScore(); } return; } // already drawn here
    ball = { x: d.x, y: d.y, z: d.z, vx: d.vx, vy: d.vy, vz: d.vz }; if (d.score) { score = d.score; drawScore(); }
  });
  socket.on('goal', (d) => { score = d.score; drawScore(); h.toast(`⚽ Goal for ${SIDE[d.by]}! Last touch: ${d.name}. ${score[0]} : ${score[1]}`, 3600); [523, 659, 784, 1047].forEach((f, i) => chime(h.audio(), f, { at: i * .1, gain: .1 })); });
  socket.on('tomato', launch); socket.on('myLetter', (d) => { mine = d?.text || ''; });
  document.querySelectorAll('.group-records').forEach((b) => b.addEventListener('click', openRecords)); $('recordsClose').onclick = closeRecords; $('letterClose').onclick = hideLetter;
}
export const resetLetter = () => { mine = ''; };
