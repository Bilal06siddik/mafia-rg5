// MAFIA RG5 characters: one dressed model per look (wear.js) on the CC0 KayKit rig and clips, driven by an AnimationMixer.
// Same interface as the old procedural character (root, label, head, setName, update) so game code is unchanged.
import { DANCES, DANCE_MS, MOVES } from '../shared/emotes.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { buildDanceClips } from './dances.js';
import { buildLook, handItem, wearMaterial } from './wear.js';
import { lookFor, readLook, validLook } from '../shared/wardrobe.js';

export const WORLD_K = 0.77;           // KayKit units -> metres (characters and furniture share it so sit/lie line up)
export const BED_TOP = 0.3;          // height of the mattress the sleeper lies on
const SIT_SHIFT = 0.36;               // the sit clip keeps the hips behind the root; move them onto the seat
const LIE_SHIFT = 0.42;               // lying pose's body sits this far toward the foot of the bed
const loader = new GLTFLoader();
// Characters out of view are skipped. The sphere is wide enough for every pose, dance and bed.
const REACH = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 2.6);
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
/** A new scene graph for one character, dressed in a look. */
export async function loadModel(value) {
  const rig = await loadRig(), { geometry, bed, partial } = await buildLook(value, rig.bones), scene = cloneSkinned(rig.gltf.scene); let seed = null; scene.traverse((o) => { if (o.isSkinnedMesh) seed ||= o; });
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
const SIGNS = new Set(['WAVE', 'POINT', 'RAISE_HAND', 'SHRUG', 'THUMBS_UP', 'NO', 'CLAP', 'LAUGH', 'DAB']); // arms and head only: they work while standing, walking or sitting
const STRIDES = new Set(['Walking_A', 'Walking_C', 'Running_A']);
const GESTURE_CLIPS = { CHEER: 'Cheer',
  FLOSS: 'DANCE_FLOSS', WIGGLE: 'DANCE_WIGGLE', ROBOT: 'DANCE_ROBOT', DISCO: 'DANCE_DISCO', HYPE: 'DANCE_HYPE', TWIST: 'DANCE_TWIST', SHAABI: 'DANCE_SHAABI', BACKFLIP: 'DANCE_BACKFLIP', KEEPUP: 'DANCE_KEEPUP' };
export const DANCE_GESTURES = [...DANCES, ...MOVES];

// ---- Talking ---------------------------------------------------------------------------------------
// The models have no mouth to move, but every face has its mouth in the same place. An open one is laid over it while that person speaks.
const MOUTH = { y: 1.395, w: .14, h: .085, bend: .045 };                // place, half size and how far the corners lie back, in model units
const COVERED = new Set(['beak', 'bandit', 'porcelain', 'ninja', 'keffiyeh', 'greathelm', 'knighthelm']); // the mouth cannot be seen: only the head moves
const mouthMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
let mouthShape = null;
function openMouth() {
  if (mouthShape) return mouthShape; const pos = [], col = [], idx = [];
  for (const [r, sx, y, z, color] of [[1, 1, 0, 0, '#3d0f16'], [.62, 1, -.42, .012, '#c9545f']]) { // the opening, and a tongue low in it
    const c = new THREE.Color(color), at = pos.length / 3, N = 20; pos.push(0, y, z); col.push(c.r, c.g, c.b);
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; const x = Math.cos(a) * r * sx; pos.push(x, y + Math.sin(a) * r * (z ? .72 : 1), z - x * x * MOUTH.bend); col.push(c.r, c.g, c.b); idx.push(at, at + 1 + i, at + 1 + (i + 1) % N); }
  }
  mouthShape = new THREE.BufferGeometry(); mouthShape.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); mouthShape.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); mouthShape.setIndex(idx); mouthShape.computeVertexNormals(); return mouthShape;
}
/** Finds the front of the face and fixes a closed mouth to the head bone. Returns { bone, mesh }; mesh is null when something covers the mouth. */
function giveMouth(model, look) {
  const skins = []; model.traverse((o) => { if (o.isSkinnedMesh && o.visible) skins.push(o); }); const skin = skins[0], n = skin?.skeleton.bones.findIndex((b) => b.name === 'head') ?? -1; if (n < 0) return null;
  const bone = skin.skeleton.bones[n], on = readLook(look); if (on && [on.face, on.head, on.hat].some((x) => COVERED.has(x))) return { bone, mesh: null };
  const ray = new THREE.Raycaster(), still = skins.map((s) => { const m = new THREE.Mesh(s.geometry, s.material); m.matrixAutoUpdate = false; m.matrixWorld.copy(s.bindMatrix); return m; }); // the pose the model was made in
  const depth = (x, y) => { ray.set(new THREE.Vector3(x, MOUTH.y + y, 3), new THREE.Vector3(0, 0, -1)); return ray.intersectObjects(still, false)[0]?.point.z; }, spots = []; // it leans with the face, and lies on its highest spot
  for (const y of [-.07, -.035, 0, .035]) for (const x of [-.1, -.05, 0, .05, .1]) { const z = depth(x, y); if (z !== undefined) spots.push([y, z + (x / MOUTH.w) ** 2 * MOUTH.bend]); } if (spots.length < 20) return { bone, mesh: null };
  const mid = -.0175, lean = THREE.MathUtils.clamp(spots.reduce((a, [y, z]) => a + (y - mid) * z, 0) / spots.reduce((a, [y]) => a + (y - mid) ** 2, 0), -.35, .35), z = Math.max(...spots.map(([y, d]) => d - y * lean));
  const mesh = new THREE.Mesh(openMouth(), mouthMaterial); mesh.name = 'mouth'; mesh.visible = false; mesh.position.set(0, MOUTH.y, z + .008).applyMatrix4(skin.skeleton.boneInverses[n]); mesh.quaternion.setFromRotationMatrix(skin.skeleton.boneInverses[n]).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.atan(lean))); bone.add(mesh);
  return { bone, mesh };
}

let crownCache = null;
function makeCrown() {
  if (!crownCache) {
    crownCache = {
      gold: new THREE.MeshStandardMaterial({ color: 0xffd24a, emissive: 0x6b4500, emissiveIntensity: .38, roughness: .28, metalness: .72 }),
      gem: new THREE.MeshStandardMaterial({ color: 0xe63946, emissive: 0x6b0b16, emissiveIntensity: .45, roughness: .22, metalness: .15 }),
      band: new THREE.CylinderGeometry(.21, .185, .11, 10, 1, false),
      prong: new THREE.ConeGeometry(.058, .15, 4),
      pearl: new THREE.SphereGeometry(.024, 6, 6),
      jewel: new THREE.OctahedronGeometry(.026, 0),
    };
  }
  const { gold, gem, band, prong, pearl, jewel } = crownCache, g = new THREE.Group();
  const b = new THREE.Mesh(band, gold); b.position.y = .055; b.castShadow = true; g.add(b);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5, rx = Math.sin(a) * .175, rz = Math.cos(a) * .175;
    const p = new THREE.Mesh(prong, gold); p.position.set(rx, .165, rz); p.rotation.y = a; p.castShadow = true; g.add(p);
    const tip = new THREE.Mesh(pearl, gold); tip.position.set(rx, .245, rz); g.add(tip);
    const j = new THREE.Mesh(jewel, gem); j.position.set(Math.sin(a) * .202, .055, Math.cos(a) * .202); g.add(j);
  }
  g.rotation.z = -.08;
  return g;
}

export function createCharacter(name = 'Guest', _color, modelName = null) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const labelCanvas = document.createElement('canvas'); labelCanvas.width = 512; labelCanvas.height = 96;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(labelCanvas), transparent: true, depthWrite: false }));
  label.position.y = 2.15; label.scale.set(.82, .154, 1); label.renderOrder = 10; root.add(label);
  const head = { visible: true }; // first-person hides the whole model
  const ch = {
    root, body, label, head, labelCanvas, model: null, mixer: null, actions: {}, current: null, face: null, open: 0, talk: 0, modelName: validLook(modelName) || modelFor(name),
    state: { mode: 'stand', loop: 'idle', oneShot: null, oneShotUntil: 0 }, crouchW: 0, footfalls: 0, hasCrown: false, crown: null,
    setCrown(on) { ch.hasCrown = Boolean(on); if (ch.crown) ch.crown.visible = ch.hasCrown; },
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
    /** @param s { speed, crouched, air, mode:'stand'|'sit'|'sleep'|'dead', gesture, reach, talk } `talk`: how loud they speak, 0 to 1 */
    update(dt, s) {
      if (!ch.mixer) return;
      body.visible = head.visible;
      const st = ch.state, now = performance.now(), mode = s.mode || 'stand'; ch.talk = mode === 'dead' ? 0 : s.talk || 0;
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
        if (ch.actions[clip]) { ch.play(clip, { loop: dance, fade: dance ? .3 : .15 }); st.oneShot = clip; st.oneShotUntil = now + (dance ? DANCE_MS : ch.actions[clip].getClip().duration * 1000 - 100); }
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
      if (ch.crown) ch.crown.visible = ch.hasCrown && key !== 'lie' && key !== 'dead';
      if (ch.hold) ch.hold.visible = key === 'stand' && !st.oneShot && !ch.sign && ch.crouchW < .3;
      if (st.oneShot?.startsWith('DANCE_') && (!s.gesture || s.air || (s.speed || 0) > .4)) st.oneShot = null;
      if (st.oneShot && now < st.oneShotUntil) { pose(dt); placeBody(key, dt); return; }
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
      pose(dt); placeBody(key, dt); if (ch.hold?.visible && body.visible) holdUpright(ch.hold);
      const half = gait ? Math.floor(action.time / action.getClip().duration * 2 + 1 - FOOTFALL[gait]) % 2 : -1; // changes each time a foot lands
      if (gait && ch.gait === gait && half !== ch.half) ch.footfalls++; ch.gait = gait; ch.half = half;
    },
    dispose() {
      if (ch.mixer) { ch.mixer.stopAllAction(); if (ch.model) ch.mixer.uncacheRoot(ch.model); ch.mixer = null; }
      label.material.map?.dispose(); label.material.dispose();
    },
  };
  let said = 0; const still = new THREE.Quaternion();
  function pose(dt) {
    const f = ch.face; if (f?.nodding) { f.bone.quaternion.copy(still); f.nodding = false; } // the clips only write what changes, so take back the last nod first
    ch.mixer.update(dt); if (!f) return;
    ch.open += ((ch.talk ? ch.talk : 0) - ch.open) * (1 - Math.exp(-dt * 18)); if (ch.open < .03) { if (f.mesh) f.mesh.visible = false; return; }
    said += dt; const beat = Math.abs(Math.sin(said * 10.5) * .7 + Math.sin(said * 17.3) * .3), wide = ch.open * (.3 + .7 * beat); // syllables, because the loudness is only known ten times a second
    if (f.mesh) { f.mesh.visible = true; f.mesh.scale.set(MOUTH.w * (.8 + .2 * (1 - beat)), Math.max(.006, MOUTH.h * wide), 1); }
    still.copy(f.bone.quaternion); f.nodding = true; f.bone.rotateX((f.mesh ? .035 : .1) * ch.open * Math.sin(said * 7));
  }
  function placeBody(key, dt = 1 / 60) {
    // Lying happens on top of the mattress; everything else on the floor.
    const ty = key === 'lie' ? BED_TOP : 0, tz = key === 'lie' ? LIE_SHIFT : key === 'sit' ? SIT_SHIFT : 0, k = 1 - Math.exp(-Math.min(dt, .1) * 12);
    body.position.y += (ty - body.position.y) * k; body.position.z += (tz - body.position.z) * k;
  }
  ch.setName(name);
  ch.setModel = (next, tries = 0) => { ch.modelName = next; if (ch.model && ch.loaded === next) return; loadModel(next).then(({ scene, scale, clips, hold, mesh }) => {
    if (ch.modelName !== next || ch.loaded === next) return;
    if (ch.model) { ch.mixer.stopAllAction(); body.remove(ch.model); ch.mixer.uncacheRoot(ch.model); ch.actions = {}; ch.current = ch.sign = ch.signName = null; ch.crouchW = 0; ch.state.mode = 'stand'; ch.state.oneShot = null; } ch.loaded = next;
    const model = scene; ch.hold = hold || null; ch.wear = mesh || null; const topRigY = mesh ? mesh.geometry.boundingBox.max.y : 2.38; label.position.y = Math.max(2.15, topRigY * scale + .14); /* names float above tall hats */ model.scale.setScalar(scale); body.add(model); ch.model = model; ch.face = giveMouth(model, next);
    ch.mixer = new THREE.AnimationMixer(model);
    for (const [n, c] of Object.entries(clips)) ch.actions[n] = ch.mixer.clipAction(c);
    const idle = ch.play('Idle', { fade: 0 }); if (idle) idle.time = Math.random() * idle.getClip().duration; // a crowd does not breathe in step
    ch.mixer.update(0); model.updateMatrixWorld(true);
    const headBone = model.getObjectByName('head') || model;
    const crown = makeCrown(), hp = new THREE.Vector3(); headBone.getWorldPosition(hp); model.worldToLocal(hp);
    crown.position.set(0, Math.max(.46, topRigY - hp.y + .02), 0); crown.visible = ch.hasCrown; headBone.add(crown); ch.crown = crown;
  }).catch((e) => { console.warn('character model failed', e); if (tries < 5) setTimeout(() => { if (ch.modelName === next && ch.loaded !== next) ch.setModel(next, tries + 1); }, 600 * 2 ** tries); }); }; // a piece did not arrive: ask again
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
