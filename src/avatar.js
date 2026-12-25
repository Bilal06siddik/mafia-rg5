// MAFIA RG5 characters: original models (tools/characters) on the CC0 KayKit rig and clips, driven by an AnimationMixer.
// Same interface as the old procedural character (root, label, head, setName, update) so game code is unchanged.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { buildDanceClips } from './dances.js';

export const MODELS = ['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded'];
export const WORLD_K = 0.77;           // KayKit units -> metres (characters and furniture share it so sit/lie line up)
export const BED_TOP = 0.3;          // height of the mattress the sleeper lies on
const SIT_SHIFT = 0.36;               // the sit clip keeps the hips behind the root; move them onto the seat
const LIE_SHIFT = 0.42;               // lying pose's body sits this far toward the foot of the bed
const loader = new GLTFLoader();
const cache = new Map();
let animPromise = null, lighterPromise = null;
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
function loadAnimations() {
  if (!animPromise) animPromise = loader.loadAsync('/models/chars/animations.glb').then((g) => Object.fromEntries(g.animations.map((c) => [c.name, c])));
  return animPromise;
}
export function loadModel(name) {
  if (!cache.has(name)) cache.set(name, Promise.all([loader.loadAsync(`/models/chars/${name}.glb`), loadAnimations(), loadLighter()]).then(([gltf, sharedClips, lighter]) => {
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true;
      // Skip characters that are out of view. The sphere is wide enough for every pose, dance and bed.
      if (o.isSkinnedMesh) o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.1, 0), 2.6); else o.frustumCulled = false; if (lighter) addLighter(o, lighter.about[name], lighter.lists); } });
    // Weapons/shields that ship attached to the rig do not belong in a village of townsfolk.
    gltf.scene.traverse((o) => { if (/sword|shield|axe|staff|wand|crossbow|dagger|knife|spellbook|arrow|quiver|mug|throwable/i.test(o.name)) o.visible = false; });
    const dances = buildDanceClips(gltf.scene);
    return { gltf, scale: WORLD_K, clips: { ...sharedClips, ...Object.fromEntries(gltf.animations.map((c) => [c.name, c])), ...Object.fromEntries(Object.values(dances).map((c) => [c.name, c])) } };
  }));
  return cache.get(name);
}
export function preloadModels() { return Promise.all(MODELS.map(loadModel)); }
export function modelFor(name = '') { let h = 0; for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return MODELS[h % MODELS.length]; }

// Where in half a cycle a foot touches the ground (0 to 1), measured from the clips. Steps are heard at that moment.
const FOOTFALL = { walk: .95, sneak: .95, run: .26 };
const LOOPS = {
  idle: 'Idle', walk: 'Walking_A', sneak: 'Walking_C', run: 'Running_A', back: 'Walking_Backwards',
  sit: 'Sit_Chair_Idle', lie: 'Lie_Idle', dead: 'Death_A_Pose',
};
const INTROS = { sit: 'Sit_Chair_Down', lie: 'Lie_Down', dead: 'Death_A' };
const OUTROS = { sit: 'Sit_Chair_StandUp', lie: 'Lie_StandUp' };
const GESTURE_CLIPS = { WAVE: 'Cheer', POINT: 'Throw', RAISE_HAND: 'Interact', SHRUG: 'Hit_A', CHEER: 'Cheer', THUMBS_UP: 'Use_Item', NO: 'Hit_A',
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
      a.reset(); a.enabled = true; a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.timeScale = timeScale;
      a.fadeIn(fade).play(); if (ch.current && ch.current !== a) ch.current.fadeOut(fade);
      ch.current = a; return a;
    },
    /** @param s { speed, crouched, mode:'stand'|'sit'|'sleep'|'dead', gesture, reach } */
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
      if (s.gesture && GESTURE_CLIPS[s.gesture] && key === 'stand' && (s.speed || 0) < .3 && st.oneShot !== GESTURE_CLIPS[s.gesture]) {
        const clip = GESTURE_CLIPS[s.gesture], dance = DANCE_GESTURES.includes(s.gesture);
        if (ch.actions[clip]) { ch.play(clip, { loop: dance, fade: dance ? .3 : .15 }); st.oneShot = clip; st.oneShotUntil = now + (dance ? 6000 : ch.actions[clip].getClip().duration * 1000 - 100); }
      }
      if (s.reach && key === 'stand' && st.oneShot !== 'Interact' && (s.speed || 0) < 1.5) {
        ch.play('Interact', { loop: false, fade: .1, timeScale: 1.6 }); st.oneShot = 'Interact'; st.oneShotUntil = now + 600;
      }
      // Crouch: the KayKit rig has no crouch clip, so half of the chair pose is blended in (bent knees, lowered hips).
      const cw = key === 'stand' && s.crouched && !st.oneShot ? .5 : 0; ch.crouchW += (cw - ch.crouchW) * (1 - Math.exp(-dt * 10));
      const ca = ch.actions.Sit_Chair_Pose || ch.actions.Sit_Chair_Idle;
      if (ca) { if (ch.crouchW > .01) { if (!ca.isRunning()) { ca.reset(); ca.setLoop(THREE.LoopRepeat, Infinity); ca.play(); } ca.setEffectiveWeight(ch.crouchW); } else if (ca.isRunning() && ca !== ch.current) ca.stop(); }
      if (st.oneShot?.startsWith('DANCE_') && (!s.gesture || (s.speed || 0) > .4)) st.oneShot = null;
      if (st.oneShot && now < st.oneShotUntil) { ch.mixer.update(dt); placeBody(key, dt); return; }
      st.oneShot = null;
      let loop, gait = null, action = null;
      if (key === 'stand') {
        const sp = s.speed || 0;
        if (sp < .25) loop = 'idle';
        else if (s.crouched) loop = 'sneak';
        else if (sp > 4.8) loop = 'run';
        else loop = 'walk';
        const ts = loop === 'walk' ? THREE.MathUtils.clamp(sp / 3.4, .6, 1.4) : loop === 'run' ? THREE.MathUtils.clamp(sp / 6.2, .8, 1.3) : loop === 'sneak' ? THREE.MathUtils.clamp(sp / 1.7, .6, 1.3) : 1;
        const a = ch.play(LOOPS[loop], { timeScale: ts }); if (FOOTFALL[loop] && a) { gait = loop; action = a; }
      } else ch.play(LOOPS[key], { fade: .3 });
      ch.mixer.update(dt); placeBody(key, dt);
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
  ch.setModel = (next) => { if (ch.model && ch.loaded === next) return; ch.modelName = next; loadModel(next).then(({ gltf, scale, clips }) => {
    if (ch.modelName !== next || ch.loaded === next) return;
    if (ch.model) { ch.mixer.stopAllAction(); body.remove(ch.model); ch.actions = {}; ch.current = null; ch.state.mode = 'stand'; ch.state.oneShot = null; } ch.loaded = next;
    const model = cloneSkinned(gltf.scene); model.scale.setScalar(scale); useLighter(model); body.add(model); ch.model = model;
    ch.mixer = new THREE.AnimationMixer(model);
    for (const [n, c] of Object.entries(clips)) ch.actions[n] = ch.mixer.clipAction(c);
    ch.play('Idle', { fade: 0 });
  }).catch((e) => console.error('character model failed', e)); };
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

/** Small portraits for the lobby, rendered once from the real models. */
export async function renderPortraits(w = 132, h = 168) {
  const out = {}, r = new THREE.WebGLRenderer({ alpha: true, antialias: true }); r.setSize(w, h, false); r.outputColorSpace = THREE.SRGBColorSpace;
  try {
    for (const name of MODELS) {
      const { gltf, scale, clips } = await loadModel(name), sc = new THREE.Scene(), m = cloneSkinned(gltf.scene); m.scale.setScalar(scale); m.rotation.y = -.35; sc.add(m);
      const mix = new THREE.AnimationMixer(m); if (clips.Idle) { mix.clipAction(clips.Idle).play(); mix.update(.4); }
      sc.add(new THREE.HemisphereLight(0xfff2dc, 0x3a4038, 2.2)); const k = new THREE.DirectionalLight(0xffe2b0, 3); k.position.set(2, 3, 3); sc.add(k);
      const cam = new THREE.PerspectiveCamera(26, w / h, .1, 20); cam.position.set(0, 1.3, 3.1); cam.lookAt(0, 1.08, 0); r.render(sc, cam); out[name] = r.domElement.toDataURL();
    }
  } finally { r.dispose(); r.forceContextLoss(); }
  return out;
}
