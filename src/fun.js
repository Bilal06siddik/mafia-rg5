// The football teams, the gramophone, the trampoline and the last letters. None of it changes the rules.
import * as THREE from 'three';
import { BALL_R, GOAL, KICK_REACH, goalSpots, stepBall, rolling, kick } from '../shared/ball.js';
import { gramophoneSpot, trampolineSpot, TRAMPOLINE } from '../shared/world.js';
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
  const on = playing(); if (goals) goals.visible = on; if (ballMesh) ballMesh.visible = shadow.visible = on; $('goalScore').classList.toggle('hidden', !on || !(score[0] + score[1] + sides[0].length + sides[1].length) || !h.started()); rings(on); corner(on, dt);
  if (on) {
    if (!ballMesh) makeBall(); if (goalsFor !== h.houses()) buildGoals(h.houses());
    const fast = Math.hypot(v.x, v.z), p = h.player.position;
    if (free && fast > .8 && p.y < .3 && ball.y < .8 && Math.hypot(ball.x - p.x, ball.z - p.z) < .62) touch(ball.x - p.x + v.x * .16, ball.z - p.z + v.z * .16, Math.max(0, Math.min(.5, (fast * 1.25 - 3) / 11)));
    if (rolling(ball)) { const down = ball.vy; stepBall(ball, h.houses(), dt); if (down < -2 && ball.vy > 0 && performance.now() - bounceAt > 120) { bounceAt = performance.now(); thump(.1, ball); } }
    const was = shown.clone(); shown.lerp(axis.set(ball.x, ball.y, ball.z), 1 - Math.exp(-dt * 18)); const mx = shown.x - was.x, mz = shown.z - was.z, m = Math.hypot(mx, mz);
    if (m > 1e-4) ballMesh.quaternion.premultiply(roll.setFromAxisAngle(axis.set(mz / m, 0, -mx / m), m / BALL_R));
    ballMesh.position.copy(shown); const top = Math.hypot(shown.x, shown.z) < 3.4 ? .79 : .02; shadow.position.set(shown.x, top, shown.z); shadow.material.opacity = .34 / (1 + (shown.y - top) * 1.4);
  }
}
function drawScore() { const s = $('goalScore'), [a, b] = sides.map((x) => x.length); s.replaceChildren(el('b', 'red', `Red ${score[0]}`), ...(a + b ? [el('i', '', `${a} v ${b}`)] : []), el('b', 'blue', `${score[1]} Blue`)); if (sides.some((x) => x.includes(h.me()))) s.append(el('small', '', 'J: change side')); }
// Everybody who plays stands in a ring of their colour.
let sides = [[], []]; const ringOf = new Map(), ringShape = new THREE.RingGeometry(.4, .54, 36), ringPaint = TINT.map((color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .85, depthWrite: false, toneMapped: false }));
function rings(on) {
  const want = new Map(); if (on) sides.forEach((ids, side) => ids.forEach((id) => want.set(id, side)));
  for (const [id, m] of ringOf) if (!want.has(id)) { h.scene.remove(m); ringOf.delete(id); }
  for (const [id, side] of want) { const root = id === h.me() ? h.player : h.people.get(id)?.root; if (!ringOf.has(id)) { const m = new THREE.Mesh(ringShape, ringPaint[side]); m.rotation.x = -Math.PI / 2; h.scene.add(m); ringOf.set(id, m); } const m = ringOf.get(id); m.material = ringPaint[side]; m.visible = Boolean(root?.visible); if (root) m.position.set(root.position.x, .035, root.position.z); }
}

// ---- The gramophone and the trampoline ------------------------------------------------------------------------------------------
let corner_ = null, cornerFor = 0, song = null, sprung = 0;
function buildCorner(n) {
  if (corner_) { h.scene.remove(corner_.all); corner_.all.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); } cornerFor = n; const all = new THREE.Group(), std = (color, roughness = .6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness }), add = (to, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; to.add(m); return m; };
  const g = new THREE.Group(), at = gramophoneSpot(n), wood = std(0x7a4526, .5), brass = std(0xd9a441, .28, .75); g.position.set(at.x, 0, at.z); g.rotation.y = at.a + Math.PI; add(g, new THREE.CylinderGeometry(.34, .4, .62, 8), wood, 0, .31, 0); add(g, new THREE.CylinderGeometry(.44, .44, .06, 8), std(0x5a3018, .5), 0, .65, 0); add(g, new THREE.CylinderGeometry(.36, .38, .16, 8), wood, 0, .76, 0);
  const disc = add(g, new THREE.CylinderGeometry(.27, .27, .02, 32), std(0x15151b, .3), 0, .86, 0); add(disc, new THREE.CylinderGeometry(.09, .09, .024, 24), std(0xc9403a, .6), 0, 0, 0); add(disc, new THREE.BoxGeometry(.05, .026, .016), std(0xf3e7c8), .06, 0, 0);
  const horn = new THREE.Group(); horn.position.set(0, 1.02, -.24); add(horn, new THREE.LatheGeometry([[.02, 0], [.035, .16], [.05, .34], [.09, .5], [.18, .64], [.34, .74], [.36, .75]].map(([x, y]) => new THREE.Vector2(x, y)), 28), Object.assign(brass, { side: THREE.DoubleSide }), 0, 0, 0); horn.rotation.x = .95; g.add(horn); add(g, new THREE.CylinderGeometry(.02, .02, .26, 8), brass, 0, .95, -.28); const arm = add(g, new THREE.BoxGeometry(.02, .02, .3), brass, .1, .9, -.12); arm.rotation.y = .5; all.add(g);
  const t = trampolineSpot(n), tr = new THREE.Group(); tr.position.set(t.x, 0, t.z); add(tr, new THREE.TorusGeometry(TRAMPOLINE.r, .075, 10, 40), std(0x3f7fd8, .5), 0, TRAMPOLINE.top, 0).rotation.x = Math.PI / 2; const mat = add(tr, new THREE.CircleGeometry(TRAMPOLINE.r - .06, 36), std(0x20242e, .85), 0, TRAMPOLINE.top, 0); mat.rotation.x = -Math.PI / 2; const mark = add(tr, new THREE.RingGeometry(.34, .44, 32), std(0xf3f0e6, .8), 0, TRAMPOLINE.top + .008, 0); mark.rotation.x = -Math.PI / 2; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; add(tr, new THREE.CylinderGeometry(.04, .04, TRAMPOLINE.top, 8), std(0x9aa3b2, .4, .6), Math.sin(a) * TRAMPOLINE.r, TRAMPOLINE.top / 2, Math.cos(a) * TRAMPOLINE.r); } all.add(tr);
  h.scene.add(all); corner_ = { all, disc, horn, mat, mark, at, t };
}
function corner(on, dt) {
  const show = on || Boolean(corner_) && OPEN.includes(h.phase()) && h.inRoom(); if (corner_) corner_.all.visible = show; if (!show) return; if (!corner_ || cornerFor !== h.houses()) buildCorner(h.houses());
  if (song) { corner_.disc.rotation.y += dt * 4.6; corner_.horn.scale.setScalar(1 + Math.sin(performance.now() / 110) * .025); } sprung = Math.max(0, sprung - dt * 3.5); const dip = -Math.sin(sprung * Math.PI) * .09; corner_.mat.position.y = TRAMPOLINE.top + dip; corner_.mark.position.y = TRAMPOLINE.top + .008 + dip;
}
/** The song that plays, as something that can be heard: { name, d } or null. */
export function songNear() { if (!song || !corner_?.all.visible) return null; return { name: song, d: Math.hypot(corner_.at.x - h.player.position.x, corner_.at.z - h.player.position.z) * .75 }; }
export const gramophoneNear = () => Boolean(corner_?.all.visible) && Math.hypot(corner_.at.x - h.player.position.x, corner_.at.z - h.player.position.z) < 2.1;
export const gramophoneText = () => (song ? `Next song (now: ${song[0]}${song.slice(1).toLowerCase()})` : 'Play a song');
export function turnGramophone() { socket.emit('nextSong'); play(h.audio(), 'latch', { gain: .5 }); }
/** Is somebody at `at` standing on the trampoline? */
export const onTrampoline = (at) => Boolean(corner_?.all.visible) && Math.hypot(at.x - corner_.t.x, at.z - corner_.t.z) < TRAMPOLINE.r - .1;
export function spring(at) { sprung = 1; const d = Math.hypot(at.x - h.player.position.x, at.z - h.player.position.z); play(h.audio(), 'thud', { gain: .4 / (1 + d * .2), rate: 1.9, pan: h.side(at) }); chime(h.audio(), 190, { gain: .05 / (1 + d * .2), length: .35 }); }

// ---- Last letters -------------------------------------------------------------------------------------------------------------
let mine = '', letterTimer = 0;
export const LETTER_PHASES = ['ROLE_CONFIRMATION', 'RETURN_HOME', 'MORNING', 'DISCUSSION', 'VOTING'];
export function readLetter(letter, wait = 0) {
  clearTimeout(letterTimer); if (!letter) return;
  letterTimer = setTimeout(() => { $('letterFrom').textContent = letter.name; $('letterText').textContent = letter.text; const c = $('letterCard'); c.classList.remove('hidden'); play(h.audio(), 'page', { gain: .4 }); letterTimer = setTimeout(() => c.classList.add('hidden'), 6500 + letter.text.length * 45); }, wait);
}
export const letterShown = () => !$('letterCard').classList.contains('hidden');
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

export function forgetFun() { ball = null; score = [0, 0]; mine = ''; sides = [[], []]; song = null; hideLetter(); rings(false); if (corner_) corner_.all.visible = false; }
export function initFun(s, hooks) {
  socket = s; h = hooks;
  socket.on('ball', (d) => {
    if (![d?.x, d?.y, d?.z, d?.vx, d?.vy, d?.vz].every(Number.isFinite)) return; if (!ball || d.reset) shown.set(d.x, d.y, d.z);
    const own = d.by === h.me(); if (d.by && !own) thump(Math.min(1, Math.hypot(d.vx, d.vz) / 14), d); if (own && ball && Math.hypot(ball.x - d.x, ball.z - d.z) < 1.5) { if (d.score) { score = d.score; drawScore(); } return; } // already drawn here
    ball = { x: d.x, y: d.y, z: d.z, vx: d.vx, vy: d.vy, vz: d.vz }; if (d.score) { score = d.score; drawScore(); }
  });
  socket.on('goal', (d) => { score = d.score; drawScore(); h.toast(d.won ? `🏆 ${SIDE[d.by]} wins ${score[0]} : ${score[1]}! Last goal: ${d.name}.` : d.own ? `🙈 Own goal by ${d.name}! ${score[0]} : ${score[1]}` : `⚽ Goal for ${SIDE[d.by]} by ${d.name}! ${score[0]} : ${score[1]}`, d.won ? 5000 : 3600); if (d.won) h.cheer(); (d.won ? [523, 659, 784, 1047, 1319, 1568] : d.own ? [392, 330, 262] : [523, 659, 784, 1047]).forEach((f, i) => chime(h.audio(), f, { at: i * .1, gain: .1 })); });
  socket.on('teams', (d) => { sides = Array.isArray(d?.[0]) && Array.isArray(d?.[1]) ? d : [[], []]; drawScore(); });
  socket.on('song', (d) => { const was = song; song = d?.name || null; if (d?.by) h.toast(song ? `🎵 ${d.by} plays ${song[0]}${song.slice(1).toLowerCase()}` : was ? `${d.by} turned the music off` : '', 2200); });
  socket.on('myLetter', (d) => { mine = d?.text || ''; });
  $('letterClose').onclick = hideLetter;
}
export const resetLetter = () => { mine = ''; };
