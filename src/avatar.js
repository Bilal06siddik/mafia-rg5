// MAFIA RG5 characters: original models (tools/characters) on the CC0 KayKit rig and clips, driven by an AnimationMixer.
// Same interface as the old procedural character (root, label, head, setName, update) so game code is unchanged.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { buildDanceClips } from './dances.js';
import { buildLook, handItem, wearMaterial } from './wear.js';
import { CLASSICS, lookFor, readLook } from '../shared/wardrobe.js';

export const MODELS = CLASSICS;
export const WORLD_K = 0.77;           // KayKit units -> metres (characters and furniture share it so sit/lie line up)
export const BED_TOP = 0.3;          // height of the mattress the sleeper lies on
const SIT_SHIFT = 0.36;               // the sit clip keeps the hips behind the root; move them onto the seat
const LIE_SHIFT = 0.42;               // lying pose's body sits this far toward the foot of the bed
const loader = new GLTFLoader();
const cache = new Map();
// Characters out of view are skipped. The sphere is wide enough for every pose, dance and bed.
const REACH = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 2.6);
let lighterPromise = null;
/** Shorter triangle lists for characters far away and for their shadows (tools/characters/lod.mjs). Up close the full model is drawn. */
function loadLighter() {
  if (!lighterPromise) lighterPromise = new THREE.FileLoader().setResponseType('arraybuffer').loadAsync('/models/chars/lighter.bin').then((buf) => {
    const len = new DataView(buf).getUint32(0, true); return { about: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))), lists: new Uint16Array(buf, 4 + len) };
  }).catch((e) => { console.warn('lighter characters unavailable', e); return null; });
  return lighterPromise;
}
export const detail = { distance: 7.5 }; // metres up to which a character is drawn in full
/** Puts the three triangle lists behind each other in one buffer, so switching costs nothing. */
function addLighter(mesh, about, lists) {
  const g = mesh.geometry, parts = about?.[`${mesh.material.name}|${g.attributes.position.count}`]; if (!parts || !g.index) return;
  const full = g.index.array, all = new (g.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(full.length + parts[0][1] + parts[1][1]); all.set(full);
  let at = full.length; g.userData.lists = [[0, full.length]]; for (const [from, count] of parts) { all.set(lists.subarray(from, from + count), at); g.userData.lists.push([at, count]); at += count; }
  g.setIndex(new THREE.BufferAttribute(all, 1)); g.setDrawRange(0, full.length);
}
function useLighter(model) {
  model.traverse((o) => {
    const lists = o.geometry?.userData.lists; if (!lists) return; const pick = (geometry, i) => geometry.setDrawRange(lists[i][0], lists[i][1]);
    o.onBeforeRender = (_r, _s, camera, geometry) => { const e = o.matrixWorld.elements, c = camera.matrixWorld.elements; pick(geometry, Math.hypot(e[12] - c[12], e[13] - c[13], e[14] - c[14]) > detail.distance ? 1 : 0); };
    o.onBeforeShadow = (_r, _o, _c, _sc, geometry) => pick(geometry, 2);
  });
}
// One skeleton and one set of movements for everybody (public/models/chars/rig.glb).
let rigJob = null;
export function loadRig() {
  rigJob ||= loader.loadAsync('/models/chars/rig.glb').then((gltf) => {
    let seed = null; gltf.scene.traverse((o) => { if (o.isSkinnedMesh) { seed ||= o; o.visible = false; } });
    const dances = buildDanceClips(gltf.scene), bones = new Map(seed.skeleton.bones.map((b, i) => [b.name, i]));
    return { gltf, bones, scale: WORLD_K, clips: { ...Object.fromEntries(gltf.animations.map((c) => [c.name, c])), ...Object.fromEntries(Object.values(dances).map((c) => [c.name, c])) } };
  });
  return rigJob;
}
/** A new scene graph for one character: an original model by name, or a dressed one from a look. */
export async function loadModel(name) {
  const rig = await loadRig(); if (!CLASSICS.includes(name)) return dressed(name, rig);
  if (!cache.has(name)) { const job = Promise.all([loader.loadAsync(`/models/chars/${name}.glb`), loadLighter()]).then(([gltf, lighter]) => {
    gltf.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (o.isSkinnedMesh) o.boundingSphere = REACH.clone(); else o.frustumCulled = false; if (lighter) addLighter(o, lighter.about[name], lighter.lists); } });
    return gltf;
  }); job.catch(() => cache.delete(name)); cache.set(name, job); }
  const scene = cloneSkinned((await cache.get(name)).scene); useLighter(scene); return { scene, scale: rig.scale, clips: rig.clips };
}
async function dressed(value, rig) {
  const { geometry, bed, partial } = await buildLook(value, rig.bones), scene = cloneSkinned(rig.gltf.scene); let seed = null; scene.traverse((o) => { if (o.isSkinnedMesh) seed ||= o; });
  const mesh = new THREE.SkinnedMesh(geometry, wearMaterial); mesh.name = 'wear'; mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = REACH.clone();
  mesh.bind(seed.skeleton, seed.bindMatrix); seed.parent.add(mesh); seed.removeFromParent();
  mesh.onBeforeRender = mesh.onBeforeShadow = () => { geometry.drawRange.count = mesh.userData.inBed ? bed : Infinity; }; // the geometry is shared, so this is set for each drawing
  const look = readLook(value), hold = look.hand !== 'none' ? await handItem(look).catch(() => null) : null;
  if (hold) { hold.userData.grip = seed.skeleton.bones[rig.bones.get('handslotr')]; scene.add(hold); }
  return { scene, scale: rig.scale, clips: rig.clips, hold, mesh, partial };
}
export const preloadModels = loadRig;
export const modelFor = lookFor;

// Where in half a cycle a foot touches the ground (0 to 1), measured from the clips. Steps are heard at that moment.
const FOOTFALL = { walk: .95, sneak: .95, run: .26 };
const LOOPS = {
  idle: 'Idle', walk: 'Walking_A', sneak: 'Walking_C', run: 'Running_A', air: 'Jump_Idle', back: 'Walking_Backwards',
  sit: 'Sit_Chair_Idle', lie: 'Lie_Idle', dead: 'Death_A_Pose',
};
const INTROS = { sit: 'Sit_Chair_Down', lie: 'Lie_Down', dead: 'Death_A' };
const OUTROS = { sit: 'Sit_Chair_StandUp', lie: 'Lie_StandUp' };
const SIGNS = new Set(['WAVE', 'POINT', 'RAISE_HAND', 'SHRUG', 'THUMBS_UP', 'NO']); // arms and head only: they work while standing, walking or sitting
const STRIDES = new Set(['Walking_A', 'Walking_C', 'Running_A']);
const GESTURE_CLIPS = { CHEER: 'Cheer',
  FLOSS: 'DANCE_FLOSS', WIGGLE: 'DANCE_WIGGLE', ROBOT: 'DANCE_ROBOT', DISCO: 'DANCE_DISCO', HYPE: 'DANCE_HYPE', TWIST: 'DANCE_TWIST' };
export const DANCE_GESTURES = ['FLOSS', 'WIGGLE', 'ROBOT', 'DISCO', 'HYPE', 'TWIST'];

export function createCharacter(name = 'Guest', _color, modelName = null) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const labelCanvas = document.createElement('canvas'); labelCanvas.width = 512; labelCanvas.height = 96;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(labelCanvas), transparent: true, depthWrite: false }));
  label.position.y = 2.15; label.scale.set(.82, .154, 1); label.renderOrder = 10; root.add(label);
  const head = { visible: true }; // first-person hides the whole model
  const ch = {
    root, body, label, head, labelCanvas, model: null, mixer: null, actions: {}, current: null, modelName: modelName || modelFor(name),
    state: { mode: 'stand', loop: 'idle', oneShot: null, oneShotUntil: 0 }, crouchW: 0, footfalls: 0,
    setName(n) {
      const ctx = labelCanvas.getContext('2d'); const W = 512, H = 96, text = String(n).slice(0, 30);
      ctx.clearRect(0, 0, W, H); ctx.font = '600 40px "Nunito", system-ui, sans-serif'; const wide = ctx.measureText(text).width; if (wide > W - 60) ctx.font = `600 ${Math.floor(40 * (W - 60) / wide)}px "Nunito", system-ui, sans-serif`;
      const tw = Math.min(W - 8, ctx.measureText(text).width + 52), x0 = (W - tw) / 2;
      ctx.fillStyle = 'rgba(8,12,11,.62)'; ctx.beginPath(); ctx.roundRect(x0, 14, tw, H - 28, (H - 28) / 2); ctx.fill();
      ctx.fillStyle = '#efe6d0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, W / 2, H / 2 + 1);
      label.material.map.colorSpace = THREE.SRGBColorSpace; label.material.map.needsUpdate = true;
    },
    play(clipName, { loop = true, fade = .22, timeScale = 1 } = {}) {
      const a = ch.actions[clipName]; if (!a) return null;
      if (ch.current === a && loop) { a.timeScale = timeScale; return a; }
      const from = ch.current; a.reset(); a.enabled = true; if (STRIDES.has(clipName) && STRIDES.has(from?.getClip().name)) a.time = from.time / from.getClip().duration * a.getClip().duration; // keep the same foot forward
      a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.timeScale = timeScale;
      a.fadeIn(fade).play(); if (ch.current && ch.current !== a) ch.current.fadeOut(fade);
      ch.current = a; return a;
    },
    /** @param s { speed, crouched, air, mode:'stand'|'sit'|'sleep'|'dead', gesture, reach } */
    update(dt, s) {
      if (!ch.mixer) return;
      body.visible = head.visible;
      const st = ch.state, now = performance.now(), mode = s.mode || 'stand';
      // Pose transitions play their intro/outro clip once, then settle into the loop.
      const key = mode === 'sleep' ? 'lie' : mode === 'sit' ? 'sit' : mode === 'dead' ? 'dead' : 'stand';
      if (key !== st.mode) {
        const prev = st.mode; st.mode = key;
        const clip = key !== 'stand' ? INTROS[key] : OUTROS[prev];
        if (clip && ch.actions[clip]) { ch.play(clip, { loop: false, fade: .18 }); st.oneShot = clip; st.oneShotUntil = now + ch.actions[clip].getClip().duration * 1000 - 120; }
        else st.oneShot = null;
      }
      if (s.gesture && GESTURE_CLIPS[s.gesture] && key === 'stand' && !s.air && (s.speed || 0) < .3 && st.oneShot !== GESTURE_CLIPS[s.gesture]) {
        const clip = GESTURE_CLIPS[s.gesture], dance = DANCE_GESTURES.includes(s.gesture);
        if (ch.actions[clip]) { ch.play(clip, { loop: dance, fade: dance ? .3 : .15 }); st.oneShot = clip; st.oneShotUntil = now + (dance ? 6000 : ch.actions[clip].getClip().duration * 1000 - 100); }
      }
      if (s.reach && key === 'stand' && st.oneShot !== 'Interact' && (s.speed || 0) < 1.5) {
        ch.play('Interact', { loop: false, fade: .1, timeScale: 1.6 }); st.oneShot = 'Interact'; st.oneShotUntil = now + 600;
      }
      // Crouch: bent knees and a lean, added on top of the walk or the idle.
      const cw = key === 'stand' && s.crouched && !st.oneShot ? 1 : 0; ch.crouchW += (cw - ch.crouchW) * (1 - Math.exp(-dt * 11));
      const ca = ch.actions.CROUCH; if (ca) { if (ch.crouchW > .01) { if (!ca.isRunning()) ca.reset().play(); ca.setEffectiveWeight(ch.crouchW); } else if (ca.isRunning()) ca.stop(); }
      // Hand signs lie over whatever the body is doing. A heavy weight lets them win on the bones they move.
      const sign = SIGNS.has(s.gesture) && (key === 'stand' || key === 'sit') ? `SIGN_${s.gesture}` : null;
      if (sign && ch.signName !== sign) { if (ch.sign) ch.sign.stop(); ch.sign = ch.actions[sign]; ch.signName = sign; ch.signW = 0; ch.sign?.reset().play(); }
      if (ch.sign) { ch.signW += ((sign ? 1 : 0) - ch.signW) * (1 - Math.exp(-dt * 12)); if (!sign && ch.signW < .02) { ch.sign.stop(); ch.sign = ch.signName = null; } else ch.sign.setEffectiveWeight(ch.signW / (1.02 - ch.signW)); }
      if (ch.wear) ch.wear.userData.inBed = key === 'lie';
      if (ch.hold) ch.hold.visible = key === 'stand' && !st.oneShot && !ch.sign && ch.crouchW < .3;
      if (st.oneShot?.startsWith('DANCE_') && (!s.gesture || s.air || (s.speed || 0) > .4)) st.oneShot = null;
      if (st.oneShot && now < st.oneShotUntil) { ch.mixer.update(dt); placeBody(key, dt); return; }
      st.oneShot = null;
      let loop, gait = null, action = null;
      if (key === 'stand') {
        const sp = s.speed || 0;
        if (s.air) loop = 'air';
        else if (sp < .25) loop = 'idle';
        else if (s.crouched) loop = 'sneak';
        else if (sp > 4.8) loop = 'run';
        else loop = 'walk';
        const ts = loop === 'walk' ? THREE.MathUtils.clamp(sp / 3.4, .6, 1.4) : loop === 'run' ? THREE.MathUtils.clamp(sp / 6.2, .8, 1.3) : loop === 'sneak' ? THREE.MathUtils.clamp(sp / 1.7, .6, 1.3) : 1;
        const a = ch.play(LOOPS[loop], { timeScale: ts, fade: s.air ? .1 : .22 }); if (FOOTFALL[loop] && a) { gait = loop; action = a; }
      } else ch.play(LOOPS[key], { fade: .3 });
      ch.mixer.update(dt); placeBody(key, dt); if (ch.hold?.visible && body.visible) holdUpright(ch.hold);
      const half = gait ? Math.floor(action.time / action.getClip().duration * 2 + 1 - FOOTFALL[gait]) % 2 : -1; // changes each time a foot lands
      if (gait && ch.gait === gait && half !== ch.half) ch.footfalls++; ch.gait = gait; ch.half = half;
    },
    dispose() {
      if (ch.mixer) { ch.mixer.stopAllAction(); if (ch.model) ch.mixer.uncacheRoot(ch.model); ch.mixer = null; }
      label.material.map?.dispose(); label.material.dispose();
    },
  };
  function placeBody(key, dt = 1 / 60) {
    // Lying happens on top of the mattress; everything else on the floor.
    const ty = key === 'lie' ? BED_TOP : 0, tz = key === 'lie' ? LIE_SHIFT : key === 'sit' ? SIT_SHIFT : 0, k = 1 - Math.exp(-Math.min(dt, .1) * 12);
    body.position.y += (ty - body.position.y) * k; body.position.z += (tz - body.position.z) * k;
  }
  ch.setName(name);
  ch.setModel = (next) => { ch.modelName = next; if (ch.model && ch.loaded === next) return; loadModel(next).then(({ scene, scale, clips, hold, mesh }) => {
    if (ch.modelName !== next || ch.loaded === next) return;
    if (ch.model) { ch.mixer.stopAllAction(); body.remove(ch.model); ch.mixer.uncacheRoot(ch.model); ch.actions = {}; ch.current = ch.sign = ch.signName = null; ch.crouchW = 0; ch.state.mode = 'stand'; ch.state.oneShot = null; } ch.loaded = next;
    const model = scene; ch.hold = hold || null; ch.wear = mesh || null; label.position.y = Math.max(2.15, mesh ? mesh.geometry.boundingBox.max.y * scale + .14 : 0); /* names float above tall hats */ model.scale.setScalar(scale); body.add(model); ch.model = model;
    ch.mixer = new THREE.AnimationMixer(model);
    for (const [n, c] of Object.entries(clips)) ch.actions[n] = ch.mixer.clipAction(c);
    const idle = ch.play('Idle', { fade: 0 }); if (idle) idle.time = Math.random() * idle.getClip().duration; // a crowd does not breathe in step
  }).catch((e) => { console.warn('character model failed', e); if (ch.modelName === next && !CLASSICS.includes(next)) setTimeout(() => { if (ch.modelName === next && ch.loaded !== next) ch.setModel('Rogue'); }, 300); }); };
  ch.setModel(ch.modelName);
  return ch;
}

export function disposeCharacter(ch) {
  ch.mixer?.stopAllAction();
  ch.label.material.map.dispose(); ch.label.material.dispose();
}
export const damp = (a, b, l, dt) => b + (a - b) * Math.exp(-l * dt);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const grip = new THREE.Vector3();
/** Canes, staffs and lanterns stay upright at the hand instead of swinging with the wrist. */
export function holdUpright(hold) { hold.userData.grip.getWorldPosition(grip); hold.parent.worldToLocal(grip); hold.position.copy(grip); }

// ---- Pictures of looks ---------------------------------------------------------------------------
// One small off-screen renderer draws every portrait, wardrobe thumbnail and the large preview.
let studio = null; const SW = 520, SH = 640;
function getStudio() {
  if (studio) return studio; const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }); r.setSize(SW, SH, false); r.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight(0xfff2dc, 0x3a4038, 2.2)); const k = new THREE.DirectionalLight(0xffe2b0, 3); k.position.set(2, 3, 3); const b = new THREE.DirectionalLight(0x9fb8ff, 1.2); b.position.set(-3, 2, -3); scene.add(k, b);
  r.domElement.addEventListener('webglcontextlost', () => { studio = null; }); return (studio = { r, scene, cam: new THREE.PerspectiveCamera(26, 1, .1, 20) });
}
export const VIEWS = { body: [1.02, 4.6], head: [1.38, 2.75], face: [1.3, 1.9], badge: [1.36, 2.3], torso: [.78, 2.6] }; // look-at height and distance
/** Draws a model on a 2D canvas. */
export function drawModel(canvas, model, view = VIEWS.body) {
  const { r, scene, cam } = getStudio(), k = Math.min(1, SW / canvas.width, SH / canvas.height), w = Math.round(canvas.width * k), h = Math.round(canvas.height * k);
  scene.add(model); cam.aspect = w / h; cam.position.set(0, view[0] + view[1] * .06, view[1]); cam.lookAt(0, view[0], 0); cam.updateProjectionMatrix(); r.setViewport(0, 0, w, h); r.setScissor(0, 0, w, h); r.setScissorTest(true); r.render(scene, cam); scene.remove(model);
  const c = canvas.getContext('2d'); c.clearRect(0, 0, canvas.width, canvas.height); c.drawImage(r.domElement, 0, SH - h, w, h, 0, 0, canvas.width, canvas.height);
}
/** A posed model for pictures: { model, tick(dt), dispose() }. */
export async function poseModel(look) {
  const { scene, scale, clips, hold, partial } = await loadModel(look), model = new THREE.Group(), mix = new THREE.AnimationMixer(scene); scene.scale.setScalar(scale); model.add(scene); mix.clipAction(clips.Idle).play();
  const tick = (dt) => { mix.update(dt); if (hold) { model.updateMatrixWorld(true); holdUpright(hold); } }; tick(.4); return { model, tick, partial, dispose: () => { mix.stopAllAction(); mix.uncacheRoot(scene); } };
}
const pictures = new Map(); let line = Promise.resolve();
/** A picture of a look as a data URL. Kept, and made one at a time so the page stays smooth. */
export function pictureOf(look, view = 'head', w = 132, h = 168, turn = -.35) {
  const key = `${look}|${view}|${w}|${turn}`; if (pictures.has(key)) return pictures.get(key);
  const job = line.then(async () => { const p = await poseModel(look), c = document.createElement('canvas'); c.width = w; c.height = h; p.model.rotation.y = turn; drawModel(c, p.model, VIEWS[view]); p.dispose(); if (p.partial) pictures.delete(key); /* a piece did not load: try again next time */ const url = c.toDataURL(); await new Promise((ok) => setTimeout(ok, 0)); return url; });
  line = job.catch(() => {}); pictures.set(key, job); job.catch(() => pictures.delete(key)); if (pictures.size > 400) pictures.delete(pictures.keys().next().value); return job;
}
