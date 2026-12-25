// The dead, as only the dead see them: floating sheets with a name, and the panel where they bet and whisper.
import * as THREE from 'three';
import { BET_PHASES, WHISPER_MAX, WHISPER_PHASES, isGhost } from '../shared/ghosts.js';
import { damp, wrapAngle } from './avatar.js';
import { portrait } from './ui.js';

const $ = (id) => document.getElementById(id), ghosts = new Map(); // player id -> figure
let scene = null, send = null, makeLabel = null, dropLabel = null, view = { room: null, state: null, selfId: null }, mine = { round: 0, bet: null, whisper: null }, sentAt = 0, sentPose = '', drawn = '';

// ---- Figures -------------------------------------------------------------------------------------------------------------------
let parts = null;
function figureParts() {
  if (parts) return parts;
  const outline = [[.001, 1.72], [.16, 1.69], [.29, 1.58], [.35, 1.42], [.36, 1.2], [.4, .8], [.47, .4], [.55, .12]].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
  const sheet = new THREE.LatheGeometry(outline, 30), p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = Math.max(0, 1 - y / .8), a = Math.atan2(p.getX(i), p.getZ(i)), r = 1 + Math.sin(a * 6) * .16 * k; p.setX(i, p.getX(i) * r); p.setZ(i, p.getZ(i) * r); p.setY(i, y + Math.cos(a * 6) * .09 * k); }
  sheet.computeVertexNormals();
  parts = { sheet, eye: new THREE.SphereGeometry(.05, 12, 10), cloth: new THREE.MeshLambertMaterial({ color: 0xbfd6ff, emissive: 0x6f8fd0, emissiveIntensity: .55, transparent: true, opacity: .62, depthWrite: false, side: THREE.DoubleSide }), dark: new THREE.MeshBasicMaterial({ color: 0x141a2c }) };
  return parts;
}
function figure(id) {
  const { sheet, eye, cloth, dark } = figureParts(), root = new THREE.Group(), body = new THREE.Mesh(sheet, cloth); body.renderOrder = 5; root.add(body);
  for (const [x, y, s] of [[-.12, 1.42, 1], [.12, 1.42, 1], [0, 1.24, .8]]) { const e = new THREE.Mesh(eye, dark); e.position.set(x, y, .32); e.scale.set(s, s * 1.5, .5); e.renderOrder = 6; root.add(e); }
  scene.add(root); const g = { root, name: '', label: null, to: new THREE.Vector3(), yaw: 0, phase: Math.random() * 6 }; ghosts.set(id, g); return g;
}
function remove(id) { const g = ghosts.get(id); if (!g) return; scene.remove(g.root); if (g.label) dropLabel(g.label); ghosts.delete(id); }
function place(d) {
  if (!d || d.id === view.selfId || ![d.x, d.y, d.z, d.yaw].every(Number.isFinite)) return; const fresh = !ghosts.has(d.id), g = ghosts.get(d.id) || figure(d.id);
  g.to.set(d.x, Math.max(0, d.y - 1.4), d.z); g.yaw = d.yaw + Math.PI; if (fresh) { g.root.position.copy(g.to); g.root.rotation.y = g.yaw; }
}
/** Every frame. `camera` is this ghost's own eye; it is what the other ghosts see. */
export function ghostFrame(dt, camera, yaw) {
  const on = isGhost(view.state, view.selfId); if (!on) { if (ghosts.size) for (const id of [...ghosts.keys()]) remove(id); return; }
  const now = performance.now();
  for (const [id, g] of ghosts) {
    const p = view.room?.players?.find((x) => x.id === id); if (!p || p.connected === false || !isGhost(view.state, id)) { remove(id); continue; }
    if (g.name !== p.name) { g.name = p.name; if (g.label) dropLabel(g.label); g.label = makeLabel(p.name); }
    const r = g.root; for (const k of ['x', 'y', 'z']) r.position[k] = damp(r.position[k], g.to[k] + (k === 'y' ? Math.sin(now / 700 + g.phase) * .08 : 0), 9, dt); r.rotation.y += wrapAngle(g.yaw - r.rotation.y) * (1 - Math.exp(-dt * 9));
    g.label.position.set(r.position.x, r.position.y + 2.05, r.position.z); g.label.visible = true;
  }
  if (!camera || now - sentAt < 100) return; const q = camera.position, pose = { x: +q.x.toFixed(2), y: +Math.max(0, q.y).toFixed(2), z: +q.z.toFixed(2), yaw: +yaw.toFixed(2) }, key = Object.values(pose).join();
  if (key !== sentPose || now - sentAt > 4000) { sentAt = now; sentPose = key; send('ghostMove', pose); }
}

// ---- Panel: bets and the whisper -------------------------------------------------------------------------------------------------
export const ghostPanelOpen = () => !$('ghostPanel').classList.contains('hidden');
export function toggleGhostPanel(on = !ghostPanelOpen()) { const show = on && isGhost(view.state, view.selfId); $('ghostPanel').classList.toggle('hidden', !show); if (show && document.pointerLockElement) document.exitPointerLock(); draw(); return show; }
const put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
function draw() {
  const { state, room, selfId } = view; if (!ghostPanelOpen()) return; if (!isGhost(state, selfId)) { $('ghostPanel').classList.add('hidden'); return; }
  const s = state.settings || {}, now = mine.round === state.round ? mine : { bet: null, whisper: null }, open = s.roleReveal !== false && BET_PHASES.includes(state.phase);
  put('ghostBetNote', s.roleReveal === false ? 'Roles stay secret in this room, so there is nothing to bet on.' : !open ? 'Bets are closed. They open again in the evening.' : now.bet ? 'You can change your bet until the vote is over.' : 'One bet each round, a point for every right one.');
  const living = s.roleReveal === false ? [] : state.players.filter((p) => p.alive), key = JSON.stringify([living.map((p) => [p.id, p.name]), now.bet, open]);
  if (key !== drawn) {
    drawn = key; $('ghostBets').replaceChildren(...living.map((p) => { const b = document.createElement('button'), t = document.createElement('span'); b.type = 'button'; b.className = 'game-target' + (p.id === now.bet ? ' sel' : ''); b.disabled = !open; b.setAttribute('aria-pressed', p.id === now.bet); t.textContent = p.name; b.append(portrait(room?.players?.find((x) => x.id === p.id) || p), t); b.onclick = () => send('ghostBet', { targetId: p.id }); return b; }));
  }
  const night = WHISPER_PHASES.includes(state.phase); $('ghostWhisper').classList.toggle('hidden', !s.medium); $('ghostText').disabled = $('ghostSend').disabled = !night;
  $('ghostText').placeholder = night ? 'A few words…' : 'Opens again in the evening';
  put('ghostWhisperNote', night && now.whisper ? `Tonight you whisper: “${now.whisper}”. Send again to change it.` : 'At dawn the Medium hears one whisper, picked at random. They are not told who sent it.');
}
/** Call with every new room or game state. */
export function syncGhosts(room, state, selfId) { view = { room, state, selfId }; draw(); }
export function initGhosts(socket, hooks) {
  ({ scene, send, makeLabel, dropLabel } = hooks); $('ghostText').maxLength = WHISPER_MAX;
  socket.on('ghostState', (d) => { mine = { round: d.round, bet: d.bet, whisper: d.whisper }; sentPose = ''; for (const g of d.ghosts || []) place(g); draw(); });
  socket.on('ghostMoved', place);
  for (const e of ['ghostBet', 'ghostWhisper']) socket.on(e, (d) => { mine = { ...(mine.round === d.round ? mine : { bet: null, whisper: null }), ...d }; draw(); });
  $('ghostClose').onclick = () => { toggleGhostPanel(false); hooks.closed(); };
  $('ghostForm').addEventListener('submit', (e) => { e.preventDefault(); const text = $('ghostText').value.trim(); if (!text) return; send('ghostWhisper', { text }); $('ghostText').value = ''; });
}
