// Tomatoes: they fly in an arc to the spot that was aimed at. The server says who stood there when they landed (server/fun.js).
// A hit wraps around whatever it struck, with pulp, seeds and juice running down. A miss ends on the ground.
import * as THREE from 'three';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import { standHeight } from '../shared/world.js';
import { play } from './sounds.js';

const $ = (id) => document.getElementById(id), OPEN = ['LOBBY', 'RESULTS'], G = 9.5; let h = null, socket = null;
const flying = new Map(), stains = [], drops = []; let kit = null;
const rand = (a, b) => a + Math.random() * (b - a);

// ---- looks ----------------------------------------------------------------------------------------------------------------------
/** Four splats, each as a picture and as a height map, so that light catches the wet edges. */
function drawSplat() {
  const N = 256, make = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; }, a = make(), b = make(), x = a.getContext('2d'), y = b.getContext('2d'); y.fillStyle = '#000'; y.fillRect(0, 0, N, N);
  const blob = (cx, cy, r, dark, high) => { const path = (c) => { c.beginPath(); const n = 7, off = Array.from({ length: n }, () => rand(.82, 1.14)); for (let i = 0; i <= 40; i++) { const t = i / 40 * n, k = t % 1, s = off[Math.floor(t) % n] * (1 - (k * k * (3 - 2 * k))) + off[(Math.floor(t) + 1) % n] * (k * k * (3 - 2 * k)), q = i / 40 * 6.2832; c.lineTo(cx + Math.cos(q) * r * s, cy + Math.sin(q) * r * s); } c.closePath(); c.fill(); };
    const g = x.createRadialGradient(cx - r * .2, cy - r * .2, r * .1, cx, cy, r * 1.1); g.addColorStop(0, dark ? '#c9301c' : '#dd4426'); g.addColorStop(.72, '#b8200f'); g.addColorStop(1, '#8c1208'); x.fillStyle = g; path(x);
    const m = y.createRadialGradient(cx, cy, r * .2, cx, cy, r * 1.08); m.addColorStop(0, `rgba(255,255,255,${high * .55})`); m.addColorStop(.74, `rgba(255,255,255,${high})`); m.addColorStop(1, 'rgba(255,255,255,0)'); y.fillStyle = m; y.beginPath(); y.arc(cx, cy, r * 1.08, 0, 7); y.fill(); };
  const rays = 7 + Math.floor(rand(0, 4)); for (let i = 0; i < rays; i++) { const q = i / rays * 6.2832 + rand(-.25, .25), far = rand(62, 108); for (let k = 0; k < 7; k++) { const u = k / 6; blob(128 + Math.cos(q) * far * u, 128 + Math.sin(q) * far * u, 17 * (1 - u) + rand(5, 9) * (u > .9 ? 1.25 : .8), true, .7); } if (Math.random() < .6) blob(128 + Math.cos(q) * (far + 16), 128 + Math.sin(q) * (far + 16), rand(3, 6), true, .8); }
  blob(128, 128, 50, false, 1); blob(rand(110, 146), rand(110, 146), 26, false, .9);
  for (let i = 0; i < 16; i++) { const q = rand(0, 6.28), r = rand(4, 46), cx = 128 + Math.cos(q) * r, cy = 128 + Math.sin(q) * r, t = rand(0, 3.1); x.fillStyle = '#ff8a4a88'; x.beginPath(); x.ellipse(cx, cy, 7, 5, t, 0, 7); x.fill(); x.fillStyle = '#f2d58c'; x.beginPath(); x.ellipse(cx, cy, 3.6, 2.2, t, 0, 7); x.fill(); y.fillStyle = '#fff'; y.beginPath(); y.ellipse(cx, cy, 4, 2.6, t, 0, 7); y.fill(); }
  return [a, b];
}
function parts() {
  if (kit) return kit;
  const body = new THREE.SphereGeometry(.1, 28, 18), p = body.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), a = Math.atan2(X, Z), r = Math.hypot(X, Z) / .1, k = 1 + Math.cos(a * 5) * .055 * r; p.setXYZ(i, X * k, Y * .8 - (Y > 0 ? (1 - r) * .028 : -(1 - r) * .012), Z * k); } body.computeVertexNormals(); // ribs and a dimple at the top
  const leaf = new THREE.ConeGeometry(.013, .07, 5); leaf.scale(1, 1, .35); leaf.translate(0, .035, 0);
  const looks = [0, 1, 2, 3].map(() => { const [a, b] = drawSplat(), map = new THREE.CanvasTexture(a), bump = new THREE.CanvasTexture(b); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; return { map, bump, picture: a }; });
  return kit = { body, leaf, looks, skin: new THREE.MeshStandardMaterial({ color: 0xd42a18, roughness: .24 }), green: new THREE.MeshStandardMaterial({ color: 0x3d7a2c, roughness: .8 }), pulp: new THREE.MeshStandardMaterial({ color: 0xc92a17, roughness: .18 }), jelly: new THREE.MeshStandardMaterial({ color: 0xe0603a, roughness: .12 }), seed: new THREE.MeshStandardMaterial({ color: 0xf0d58e, roughness: .5 }), ball: new THREE.SphereGeometry(1, 10, 8) };
}
const wet = (look) => new THREE.MeshStandardMaterial({ map: look.map, bumpMap: look.bump, bumpScale: 3.2, roughness: .2, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
function fruit() { const { body, leaf, skin, green } = parts(), g = new THREE.Group(), m = new THREE.Mesh(body, skin); m.castShadow = true; g.add(m); for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(leaf, green); l.position.y = .058; l.rotation.set(0, i * 1.2566, 0); l.rotateX(1.25); g.add(l); } const stem = new THREE.Mesh(leaf, green); stem.position.y = .05; stem.scale.set(.8, .75, 2); g.add(stem); return g; }

// ---- throwing -------------------------------------------------------------------------------------------------------------------
const rootOf = (id) => (id === h.me() ? h.player : h.people.get(id)?.root), poseOf = (id) => (id === h.me() ? h.pose() : h.people.get(id)?.mode);
const hand = (id) => { const r = rootOf(id); return r ? r.position.clone().setY(r.position.y + (poseOf(id) === 'sit' ? 1.05 : 1.4)) : null; };
/** Whoever is closest to the middle of the screen, or else the spot on the ground you look at. */
function aim() {
  const look = h.camera.getWorldDirection(new THREE.Vector3()), from = h.camera.position, to = new THREE.Vector3(); let best = null, top = .968;
  for (const [id, r] of h.people) { if (!r.root.visible || r.eliminated) continue; to.copy(r.root.position); to.y += 1.1; to.sub(from); const far = to.length(); if (far > 26) continue; const k = to.normalize().dot(look); if (k > top) { top = k; best = id; } } if (best) return { targetId: best };
  // Walk along the line of sight until it meets the ground, the table or anything else one can stand on.
  const me = h.player.position, n = h.houses(); let far = 40; for (let s = 1; s < 40; s += .15) if (from.y + look.y * s <= standHeight(n, from.x + look.x * s, from.z + look.z * s) + .02) { far = s; break; } const at = { x: from.x + look.x * far - me.x, z: from.z + look.z * far - me.z }, d = Math.hypot(at.x, at.z) || 1, k = Math.min(1, 16 / d); return { x: me.x + at.x * k, z: me.z + at.z * k };
}
export const canThrow = () => h.inRoom() && h.settings()?.tomatoes !== false && h.alive() && [...OPEN, 'DISCUSSION', 'VOTING'].includes(h.phase());
export function throwAt() {
  if (!canThrow()) { if (h.settings()?.tomatoes !== false && h.inRoom() && h.alive()) h.toast('Tomatoes are for the lobby and the table.'); return; }
  socket.emit('throwTomato', aim(), (r) => { if (r?.left === 0) h.toast('That was your last tomato for this meeting.'); else if (r?.left > 0) h.toast(`${r.left} ${r.left === 1 ? 'tomato' : 'tomatoes'} left for this meeting.`, 1400); });
}
function launch({ n, from, x, z, high, ms }) {
  const a = hand(from); if (!a || ![x, z, high, ms].every(Number.isFinite)) return; const T = ms / 1000, ground = high < .2 ? standHeight(h.houses(), x, z) : 0, b = new THREE.Vector3(x, high + ground, z), dir = b.clone().sub(a).setY(0); if (dir.length() > .5) a.add(dir.normalize().multiplyScalar(.35));
  const m = fruit(), v = b.sub(a).divideScalar(T); v.y += G * T / 2; m.position.copy(a); h.scene.add(m); flying.set(n, { m, a, v, T, t: 0, spin: new THREE.Vector3(rand(5, 11), rand(-3, 3), rand(-6, 6)), said: null }); h.thrown(from); play(h.audio(), 'cloth0', { gain: .3, rate: 1.5, pan: h.side(a) });
}
const drop = (n, f) => { h.scene.remove(f.m); flying.delete(n); };
function fly(dt) {
  for (const [n, f] of flying) {
    f.t += dt; const { m, a, v } = f, was = m.position.clone(); m.position.set(a.x + v.x * f.t, a.y + v.y * f.t - G * f.t * f.t / 2, a.z + v.z * f.t); m.rotation.x += f.spin.x * dt; m.rotation.y += f.spin.y * dt; m.rotation.z += f.spin.z * dt;
    if (f.said?.hit && f.t >= f.T - .03) { drop(n, f); hit(f.said.hit, was, v); continue; } // it struck somebody
    const floor = standHeight(h.houses(), m.position.x, m.position.z) + .07; if (m.position.y <= floor && v.y - G * f.t < 0 && (f.said || f.t > f.T + 1)) { drop(n, f); if (Math.hypot(m.position.x, m.position.z) < 60) onGround(m.position.clone().setY(floor - .055), v); } else if (m.position.y <= floor) m.position.y = floor; else if (f.t > 6) drop(n, f);
  }
}

// ---- landing --------------------------------------------------------------------------------------------------------------------
function noise(at) { const far = 1 / (1 + at.distanceTo(h.player.position) * .15), pan = h.side(at); play(h.audio(), 'punch', { gain: .32 * far, rate: rand(1.55, 1.85), cut: 1400, pan }); play(h.audio(), 'cloth1', { gain: .5 * far, rate: rand(.62, .78), pan }); play(h.audio(), 'thud', { gain: .22 * far, rate: 1.7, cut: 900, pan }); }
function juice(at, out, count = 13) { const { ball, pulp, jelly } = parts(); if (h.reduce()) count = 5; for (let i = 0; i < count; i++) { const m = new THREE.Mesh(ball, i % 3 ? pulp : jelly); m.scale.setScalar(rand(.008, .03)); m.position.copy(at); h.scene.add(m); drops.push({ m, v: out.clone().multiplyScalar(rand(.6, 2.6)).add(new THREE.Vector3(rand(-1.7, 1.7), rand(.4, 2.6), rand(-1.7, 1.7))), t: 0 }); } }
/** Pieces that stick out: a torn half, lumps of pulp and a few seeds. In the space of `g`, whose z axis points away from the surface. */
function chunks(g, size) {
  const { body, ball, skin, pulp, jelly, seed } = parts(), put = (geo, mat, x, y, z, sx, sy, sz, turn = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.z = turn; m.castShadow = true; g.add(m); return m; };
  put(body, skin, rand(-.02, .02), rand(-.01, .03), .004, .62, .62, .3, rand(0, 6)); for (let i = 0; i < 7; i++) { const a = rand(0, 6.28), r = rand(.02, .34) * size; put(ball, i % 2 ? pulp : jelly, Math.cos(a) * r, Math.sin(a) * r, .004, rand(.013, .03), rand(.012, .026), rand(.007, .015), a); } for (let i = 0; i < 6; i++) { const a = rand(0, 6.28), r = rand(.01, .2) * size; put(ball, seed, Math.cos(a) * r, Math.sin(a) * r, .017, .0065, .0042, .003, a); }
}
function onGround(at, v) {
  const look = kitLook(), size = rand(.62, .8), g = new THREE.Group(), flat = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 1.18), wet(look)); flat.receiveShadow = true; flat.rotation.z = Math.atan2(-v.x, -v.z) * -1; g.add(flat); chunks(g, size * .8); g.rotation.x = -Math.PI / 2; g.position.copy(at); h.scene.add(g); keep(g, [flat.material], [flat.geometry], 14000); noise(at); juice(at.clone().setY(at.y + .05), new THREE.Vector3(0, 1, 0), 9);
}
const kitLook = () => { const { looks } = parts(); return looks[Math.floor(Math.random() * looks.length)]; };
function keep(g, materials, geometries, ms, extra = {}) { stains.push({ g, materials, geometries, until: performance.now() + ms, from: performance.now(), ...extra }); while (stains.length > 40) remove(0); }
function remove(i) { const s = stains[i]; s.g.removeFromParent(); s.materials.forEach((m) => m.dispose()); s.geometries.forEach((x) => x.dispose()); stains.splice(i, 1); }

/** The body as it stands right now, as a plain mesh in the world: the splat is wrapped around this. */
function frozen(mesh) {
  const src = mesh.geometry, n = src.attributes.position.count, pos = new Float32Array(n * 3), v = new THREE.Vector3(); mesh.updateWorldMatrix(true, false); mesh.skeleton?.update();
  for (let i = 0; i < n; i++) { mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (src.index) g.setIndex(src.index); g.computeVertexNormals(); return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
}
function hit(id, from, v) {
  const root = rootOf(id); if (!root) return; const sit = poseOf(id) === 'sit', centre = root.position.clone(); centre.y += sit ? 1.02 : 1.24; const dir = centre.clone().sub(from); dir.y = Math.max(-.5, Math.min(.5, dir.y)); dir.normalize(); const aimAt = centre.clone().add(new THREE.Vector3(rand(-.07, .07), rand(-.14, .2), rand(-.07, .07)));
  if (id === h.me()) onScreen(); let body = null; root.traverse((o) => { if (o.isSkinnedMesh && o.name === 'wear') body = o; }); if (!body) { noise(aimAt); juice(aimAt, dir.clone().negate()); return; }
  const shape = frozen(body), ray = new THREE.Raycaster(aimAt.clone().addScaledVector(dir, -1.6), dir, 0, 3.2), at = ray.intersectObject(shape)[0]; noise(aimAt); if (!at) { shape.geometry.dispose(); juice(aimAt, dir.clone().negate()); return; }
  const normal = at.face.normal.clone(); if (normal.dot(dir) > 0) normal.negate(); normal.lerp(dir.clone().negate(), .45).normalize(); const size = rand(.5, .62), pose = new THREE.Object3D(); pose.position.copy(at.point); pose.lookAt(at.point.clone().add(normal)); pose.rotateZ(rand(0, 6.28));
  const skin = new THREE.Mesh(new DecalGeometry(shape, at.point, pose.rotation, new THREE.Vector3(size, size, .5)), wet(kitLook())); skin.receiveShadow = true; const g = new THREE.Group(); g.position.copy(at.point); g.quaternion.copy(pose.quaternion); chunks(g, size * .55);
  // Everything follows the bone that was struck, so it moves with the head or the chest.
  const src = body.geometry.attributes, best = [0, 1, 2, 3].sort((a, b) => src.skinWeight.getComponent(at.face.a, b) - src.skinWeight.getComponent(at.face.a, a))[0], bone = body.skeleton.bones[src.skinIndex.getComponent(at.face.a, best)] || root;
  const all = new THREE.Group(); h.scene.add(all); all.add(skin, g); const runs = []; for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(parts().ball, parts().pulp), p = at.point.clone().add(new THREE.Vector3(rand(-.1, .1), rand(-.1, -.02), 0).applyQuaternion(pose.quaternion).setY(rand(-.13, -.02))), r = new THREE.Raycaster(p.clone().addScaledVector(normal, .5), normal.clone().negate(), 0, 1).intersectObject(shape)[0]; if (!r) continue; m.position.copy(r.point); m.scale.set(.011, .016, .009); m.castShadow = true; all.add(m); runs.push({ m, wait: rand(.2, 1) }); }
  all.updateMatrixWorld(true); bone.attach(all); shape.geometry.dispose(); keep(all, [skin.material], [skin.geometry], 12000, { mine: id === h.me(), runs }); juice(at.point, normal);
}
/** On your own face: the same splat, large, sliding down. */
function onScreen() { const c = $('tomatoFace'), look = kitLook(); c.style.setProperty('--x', `${rand(30, 70)}%`); c.style.setProperty('--y', `${rand(28, 60)}%`); c.style.setProperty('--turn', `${rand(0, 360)}deg`); c.style.backgroundImage = 'none'; const i = c.firstElementChild; i.getContext('2d').clearRect(0, 0, 256, 256); i.getContext('2d').drawImage(look.picture, 0, 0); c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit'); }

export function tomatoFrame(dt) {
  if (flying.size) fly(dt); const now = performance.now();
  for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.t += dt; d.v.y -= G * dt; d.m.position.addScaledVector(d.v, dt); if (d.t > 1.3 || d.m.position.y < 0) { h.scene.remove(d.m); drops.splice(i, 1); } }
  for (let i = stains.length - 1; i >= 0; i--) {
    const s = stains[i], left = s.until - now, k = Math.max(0, Math.min(1, left / 1800)); if (left <= 0 || !s.g.parent) { remove(i); continue; } s.g.visible = !(s.mine && h.firstPerson()); s.materials.forEach((m) => { m.opacity = k; }); if (k < 1) s.g.traverse((o) => { if (o.isMesh && !s.materials.includes(o.material)) o.visible = k > .55; });
    for (const r of s.runs || []) { const u = Math.max(0, Math.min(1, ((now - s.from) / 1000 - r.wait) / 3)); if (u > 0) { r.m.scale.y = .016 + u * .02; } }
  }
}
export function clearTomatoes() { for (const [n, f] of flying) drop(n, f); while (stains.length) remove(0); for (const d of drops) h.scene.remove(d.m); drops.length = 0; }
export function initTomatoes(s, hooks) { socket = s; h = hooks; socket.on('tomato', launch); socket.on('splat', (d) => { const f = flying.get(d?.n); if (f) f.said = d; }); }
