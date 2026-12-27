// Fireworks for the winners, reactions over heads and the group photo.
import * as THREE from 'three';
import { play } from './sounds.js';
import { REACTIONS } from '../shared/emotes.js';

const $ = (id) => document.getElementById(id); let h = null, socket = null; // hooks from main.js

// ---- Fireworks ----------------------------------------------------------------------------------------------------------------
const EACH = 110, MOST = 10, COLOURS = [0xff4d4d, 0xffc93c, 0x4dd2ff, 0x8cff66, 0xff7ae0, 0xffffff, 0xff8f3c, 0x9d7bff], bursts = [], rockets = []; let dot = null;
function spark() { if (dot) return dot; const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(.35, '#fffd'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return dot = new THREE.CanvasTexture(c); }
function burst(at, colour) {
  if (bursts.length >= MOST) return; const n = h.reduce() ? 40 : EACH, pos = new Float32Array(n * 3), v = new Float32Array(n * 3), speed = 7 + Math.random() * 4, ring = Math.random() < .25;
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, y = ring ? (Math.random() - .5) * .2 : Math.random() * 2 - 1, r = Math.sqrt(1 - y * y), s = speed * (ring ? 1 : .55 + Math.random() * .45); pos.set([at.x, at.y, at.z], i * 3); v.set([Math.cos(a) * r * s, y * s, Math.sin(a) * r * s], i * 3); }
  const p = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), new THREE.PointsMaterial({ map: spark(), color: colour, size: .75, transparent: true, depthWrite: false, fog: false, toneMapped: false })); p.frustumCulled = false; h.scene.add(p); bursts.push({ p, v, t: 0 });
  const far = 1 / (1 + at.distanceTo(h.camera.position) * .03); play(h.audio(), 'boom', { gain: .55 * far, rate: .85 + Math.random() * .3, pan: h.side(at), echo: .35 });
}
function rocket() {
  const a = Math.random() * 6.283, r = 14 + Math.random() * 16, colour = COLOURS[Math.floor(Math.random() * COLOURS.length)], m = new THREE.Sprite(new THREE.SpriteMaterial({ map: spark(), color: 0xffe2a0, transparent: true, depthWrite: false, fog: false, toneMapped: false })); m.scale.setScalar(.7); m.position.set(Math.sin(a) * r, .5, Math.cos(a) * r); h.scene.add(m); rockets.push({ m, colour, up: 15 + Math.random() * 8, v: 17 });
  play(h.audio(), 'whizz', { gain: .16, rate: .9 + Math.random() * .3, pan: h.side(m.position) });
}
let show = 0, nextRocket = 0;
export function fireworks(ms = 9000) { show = performance.now() + ms; nextRocket = 0; }
function stepFireworks(dt) {
  const now = performance.now(); if (now < show && now > nextRocket) { nextRocket = now + 260 + Math.random() * 520; if (h.started()) rocket(); }
  for (let i = rockets.length - 1; i >= 0; i--) { const r = rockets[i]; r.m.position.y += r.v * dt; if (r.m.position.y < r.up) continue; burst(r.m.position, r.colour); h.scene.remove(r.m); r.m.material.dispose(); rockets.splice(i, 1); }
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i], a = b.p.geometry.attributes.position, drag = Math.exp(-dt * 1.5); b.t += dt; if (b.t > 2.1) { h.scene.remove(b.p); b.p.geometry.dispose(); b.p.material.dispose(); bursts.splice(i, 1); continue; }
    for (let k = 0; k < a.count; k++) { const j = k * 3; b.v[j] *= drag; b.v[j + 1] = b.v[j + 1] * drag - 3.4 * dt; b.v[j + 2] *= drag; a.array[j] += b.v[j] * dt; a.array[j + 1] += b.v[j + 1] * dt; a.array[j + 2] += b.v[j + 2] * dt; }
    a.needsUpdate = true; b.p.material.opacity = Math.min(1, (2.1 - b.t) / 1.1);
  }
}

// ---- Reactions ----------------------------------------------------------------------------------------------------------------
const faces = new Map(), floating = [];
function face(i) { if (!faces.has(i)) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.font = '96px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(REACTIONS[i], 64, 70); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; faces.set(i, t); } return faces.get(i); }
function react({ id, i }) {
  if (!REACTIONS[i]) return; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: face(i), transparent: true, depthWrite: false, fog: false, toneMapped: false })); s.renderOrder = 19; h.scene.add(s); floating.push({ s, id, t: 0, x: (Math.random() - .5) * .3 });
  play(h.audio(), 'pluck', { gain: .3, rate: 1.25 + i * .12 });
}
function stepFaces(dt) {
  for (let k = floating.length - 1; k >= 0; k--) { const f = floating[k], root = h.rootOf(f.id); f.t += dt; if (f.t > 2.4 || !root) { h.scene.remove(f.s); f.s.material.dispose(); floating.splice(k, 1); continue; } const pop = Math.min(1, f.t / .16); f.s.position.set(root.position.x + f.x, root.position.y + 2.35 + f.t * .42, root.position.z); f.s.scale.setScalar(.62 * pop * (1 + .25 * Math.sin(Math.min(1, f.t / .3) * Math.PI))); f.s.material.opacity = Math.min(1, (2.4 - f.t) / .6); }
}

// ---- Group photo --------------------------------------------------------------------------------------------------------------
let snapAt = 0, picture = null, cardTimer = 0;
function countdown({ by }) {
  if (!h.started()) return; const n = $('photoCount'); snapAt = performance.now() + 3200; n.classList.remove('hidden'); h.toast(`📸 ${by} is taking a group photo. Smile!`, 3000);
  for (const [k, ms] of [[3, 0], [2, 1000], [1, 2000]]) setTimeout(() => { n.textContent = k; play(h.audio(), 'tick', { gain: .8 }); }, ms); setTimeout(() => n.classList.add('hidden'), 3000);
}
/** Right after the village has been drawn: the only moment a browser lets the picture be read. */
export function afterDrawing(canvas) {
  if (!snapAt || performance.now() < snapAt) return; snapAt = 0; const w = 1280, k = Math.min(canvas.width / 16, canvas.height / 9), sw = k * 16, sh = k * 9, c = document.createElement('canvas'); c.width = w + 60; c.height = 720 + 130; const x = c.getContext('2d');
  x.fillStyle = '#f7f3e8'; x.fillRect(0, 0, c.width, c.height); x.drawImage(canvas, (canvas.width - sw) / 2, (canvas.height - sh) / 2, sw, sh, 30, 30, w, 720); x.fillStyle = '#2a2622'; x.font = '400 46px "Lilita One", sans-serif'; x.textBaseline = 'middle'; x.fillText('MAFIA RG5', 40, 800); x.textAlign = 'right'; x.font = '700 30px "Nunito", sans-serif'; x.fillText(new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), c.width - 40, 800);
  play(h.audio(), 'latch', { gain: .8, rate: 1.4 }); const f = $('photoFlash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  c.toBlob((b) => { if (!b) return; if (picture) URL.revokeObjectURL(picture); picture = URL.createObjectURL(b); $('photoImage').src = picture; $('photoCard').classList.remove('hidden'); clearTimeout(cardTimer); cardTimer = setTimeout(hidePhoto, 12000); }, 'image/jpeg', .92);
}
export function hidePhoto() { clearTimeout(cardTimer); $('photoCard').classList.add('hidden'); }
export const photoShown = () => !$('photoCard').classList.contains('hidden');
export function savePhoto() { if (!picture) return; const a = document.createElement('a'); a.href = picture; a.download = `MAFIA-RG5-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.jpg`; document.body.append(a); a.click(); a.remove(); h.toast('Picture saved to your downloads.'); hidePhoto(); }
export function askPhoto() { if (photoShown()) { savePhoto(); return; } if (['LOBBY', 'RESULTS'].includes(h.phase())) socket.emit('photo'); else h.toast('Group photos are for the lobby and after a match.'); }

// ---- Keepy-uppy: the ball that goes with the emote -----------------------------------------------------------------------------------
const juggled = new Map(), foot = new THREE.Vector3(); let ballLook = null;
function stepJuggling(dt) {
  for (const id of [h.me(), ...h.people.keys()]) {
    const g = h.gesture(id), on = g?.name === 'KEEPUP'; let b = juggled.get(id); if (!on) { if (b) { h.scene.remove(b); juggled.delete(id); } continue; }
    if (!b) { ballLook ||= { geo: new THREE.IcosahedronGeometry(.13, 3), mat: new THREE.MeshStandardMaterial({ color: 0xf4f2ea, roughness: .5 }), spot: new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: .5 }) }; b = new THREE.Mesh(ballLook.geo, ballLook.mat); b.castShadow = true; const dotGeo = new THREE.SphereGeometry(.045, 10, 8); for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const d = new THREE.Mesh(dotGeo, ballLook.spot); d.position.set(x, y, z).multiplyScalar(.1); b.add(d); } h.scene.add(b); juggled.set(id, b); }
    const act = g.ch.current, t = act?.getClip().name === 'DANCE_KEEPUP' ? act.time / 1.2 * 2 : performance.now() / 600, left = t % 2 < 1, u = t % 1, next = left ? 1 : -1;
    // It leaves one foot at u = 0 and comes down on the other.
    foot.set((left ? 1 : -1) * .16 + (next === 1 ? -.32 : .32) * u, .52 + Math.sin(u * Math.PI) * .95, .42); foot.applyAxisAngle(THREE.Object3D.DEFAULT_UP, g.root.rotation.y); b.position.copy(g.root.position).add(foot); b.rotation.x += dt * 7; b.rotation.y += dt * 3;
  }
}
export function partyFrame(dt) { stepFireworks(dt); stepFaces(dt); stepJuggling(dt); }
export function stopParty() { show = snapAt = 0; $('photoCount').classList.add('hidden'); hidePhoto(); }
export function initParty(s, hooks) { socket = s; h = hooks; socket.on('reaction', react); socket.on('photo', countdown); $('photoSave').onclick = savePhoto; $('photoClose').onclick = hidePhoto; }
