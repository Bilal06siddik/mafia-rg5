// Dresses a character: loads only the chosen pieces and joins them into ONE skinned mesh painted with vertex colours,
// so a player costs a single draw call whatever they wear. Pieces are made by tools/blender.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { COLORS, ITEMS, SLOTS, readLook } from '../shared/wardrobe.js';

const loader = new GLTFLoader(), parts = new Map();
const ZONES = ['skin', 'hair', 'main', 'second', 'trim', 'leather', 'steel', 'gold', 'white', 'black', 'eye', 'linen', 'wood', 'red', 'glow', 'pale', 'fur', 'glass', 'green', 'dark', 'rose', 'blue'];
const FIXED = { leather: '#8a5238', steel: '#a3b0b8', gold: '#e2ac3c', white: '#f1efe9', black: '#24242b', eye: '#14181b', linen: '#d8c7a4', wood: '#8a5c3a', red: '#c62f3a', glow: '#46e8ff', pale: '#cfd8dc', fur: '#85705f', glass: '#9adfe8', green: '#5a9a52', dark: '#4a3b3a', rose: '#d9688c', blue: '#4a74b8' };
// What a hat hides: hair above `z` is pressed inside radius `r` and under `top`. `shut`: everything behind this depth is pressed in too (closed helmets).
const RING = { z: 1.86, r: .5, top: 2.32 }, CLOSED = { z: 1.8, r: .485, top: 2.2, shut: .3 };
const HATS = { none: null, neonvisor: null, tiara: RING, laurel: RING, crown: { z: 1.92, r: .43, top: 2.3 }, gogglecap: { z: 1.78, r: .5, top: 2.24 }, bandana: { z: 1.8, r: .49, top: 2.2 }, nemes: CLOSED, jackal: CLOSED, bear: CLOSED, knighthelm: CLOSED, greathelm: { ...CLOSED, shut: 9 } };
const HAT = { z: 1.8, r: .485, top: 2.2 };

const COLLARS = new Set(['ranger', 'viking', 'king', 'traveler', 'desert', 'pharaoh', 'anubis_guard', 'archmage', 'phantom', 'barbarian', 'mage', 'paladin']); // necklaces sit on top of these collars

function loadPart(kind, id) {
  const key = `${kind}_${id}`;
  if (!parts.has(key)) { const p = loader.loadAsync(`/models/wear/${key}.glb`).then((g) => { let mesh = null; g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isMesh) mesh ||= o; }); return mesh; }); p.catch(() => parts.delete(key)); parts.set(key, p); }
  return parts.get(key);
}
/** Fetch every piece of one kind at once, before showing them. */
export const prefetch = (slot) => Promise.allSettled(Object.keys(ITEMS[slot]).filter((id) => id !== 'none').map((id) => loadPart(slot, id)));
const tmp = new THREE.Color(), light = new THREE.Color(), dark = new THREE.Color();
function ramps(look) { // each zone runs from a light to a dark tone, like the original gradient sheet
  const pick = { skin: COLORS.skin[look.skin], hair: COLORS.hair[look.hair], main: COLORS.cloth[look.main], second: COLORS.cloth[look.second], trim: COLORS.cloth[look.trim] };
  return ZONES.map((z) => { tmp.set(pick[z] || FIXED[z]); const soft = z === 'skin' ? .72 : z === 'glow' ? .95 : .42; light.copy(tmp).lerp(dark.set('#ffffff'), z === 'glow' ? .1 : .1); dark.copy(tmp).multiplyScalar(soft); return [light.r, light.g, light.b, dark.r, dark.g, dark.b]; });
}
export const wearMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: 0, side: THREE.DoubleSide });
wearMaterial.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * (1. - vColor.a) * 1.1;'); }; // alpha 0 marks neon

const built = new Map(); // look -> { geometry, users }
/** Resolves to { geometry, hand } for a look. `bones` maps a bone name to its number in the shared skeleton. */
export async function buildLook(value, bones, bindOf) {
  const look = readLook(value); if (!look) return null;
  if (built.has(value)) return built.get(value);
  const job = (async () => {
    let partial = false; const list = (await Promise.all(SLOTS.filter((s) => s !== 'hand' && look[s] !== 'none').map(async (s) => ({ slot: s, mesh: await loadPart(s, look[s]).catch((e) => { if (s === 'head' || s === 'outfit') throw e; partial = true; setTimeout(() => built.delete(value), 0); }) })))).filter((x) => x.mesh); // a missing hat must not cost the whole character
    const LAST = ['back', 'hat']; list.sort((a, b) => LAST.indexOf(a.slot) - LAST.indexOf(b.slot)); // hats and bags come last, so they can be left out in bed
    const ramp = ramps(look), hat = look.hat in HATS ? HATS[look.hat] : HAT; let nv = 0, ni = 0, bed = 0;
    for (const { slot, mesh } of list) { if (!LAST.includes(slot)) bed += mesh.geometry.index.count; nv += mesh.geometry.attributes.position.count; ni += mesh.geometry.index.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Uint8Array(nv * 4), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), v = new THREE.Vector3(), n = new THREE.Vector3(); let a = 0, b = 0;
    for (const { slot, mesh } of list) {
      const g = mesh.geometry, { position: P, normal: N, uv: U, skinIndex: J, skinWeight: W } = g.attributes, map = mesh.skeleton.bones.map((o) => bones.get(o.name)), I = g.index;
      for (let i = 0; i < I.count; i++) idx[b++] = I.getX(i) + a;
      for (let i = 0; i < P.count; i++, a++) {
        v.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix); n.fromBufferAttribute(N, i);
        const zone = Math.min(ZONES.length - 1, Math.floor(U.getX(i) * 32)), t = Math.min(1, Math.max(0, U.getY(i))), c = ramp[zone];
        if (hat && slot === 'head' && v.y > hat.z - .06) { const k = Math.min(1, (v.y - hat.z + .06) / .06), r = Math.hypot(v.x, v.z), top = 1 - Math.max(0, (v.y - hat.z) / (hat.top - hat.z)) ** 2 * .75, lim = hat.r * Math.sqrt(Math.max(.05, top)); if (r > lim) { const q = 1 + (lim / r - 1) * k; v.x *= q; v.z *= q; } if (v.y > hat.top) v.y = hat.top; }
        if (slot === 'neck' && COLLARS.has(look.outfit)) { v.x *= 1.16; v.z = v.z * 1.12 + (v.z > 0 ? .045 : -.03); }
        if (hat?.shut && slot === 'head' && v.z < hat.shut) { const r = Math.hypot(v.x, v.z); if (r > .485) { v.x *= .485 / r; v.z *= .485 / r; } if (v.y < 1.34) v.y = 1.34; }
        v.toArray(pos, a * 3); n.toArray(nor, a * 3);
        for (let k = 0; k < 3; k++) { const x = c[k] + (c[k + 3] - c[k]) * t; tmp.setRGB(x, x, x); col[a * 4 + k] = Math.round(Math.min(1, x) * 255); }
        col[a * 4 + 3] = ZONES[zone] === 'glow' ? 0 : 255;
        let sum = 0; const w = [W.getX(i), W.getY(i), W.getZ(i), W.getW(i)]; for (let k = 0; k < 4; k++) { const bone = map[J.getComponent(i, k)]; si[a * 4 + k] = w[k] > 0 ? bone ?? 0 : 0; const q = Math.round(w[k] * 255); sw[a * 4 + k] = q; sum += q; } sw[a * 4] += 255 - sum;
      }
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geometry.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); geometry.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geometry.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); geometry.setIndex(new THREE.BufferAttribute(idx, 1)); geometry.computeBoundingSphere(); geometry.computeBoundingBox();
    return { geometry, bed, partial };
  })();
  built.set(value, job); job.catch(() => built.delete(value));
  if (built.size > 48) { const [old, p] = built.entries().next().value; built.delete(old); p.then((x) => x?.geometry.dispose()).catch(() => {}); } // three re-uploads it if somebody still wears it
  return job;
}

/** Things held in the right hand are separate, so they can be put away while sitting, sleeping or dancing. */
export async function handItem(look) {
  const src = await loadPart('hand', look.hand), g = src.geometry, ramp = ramps(look), U = g.attributes.uv, n = U.count, col = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const z = Math.floor(U.getX(i) * 32), t = U.getY(i), c = ramp[z]; for (let k = 0; k < 3; k++) col[i * 4 + k] = Math.round((c[k] + (c[k + 3] - c[k]) * t) * 255); col[i * 4 + 3] = ZONES[z] === 'glow' ? 0 : 255; }
  const geo = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) geo.setAttribute(k, g.attributes[k]); geo.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); geo.setIndex(g.index);
  const m = new THREE.Mesh(geo, wearMaterial); m.castShadow = true; m.name = 'hold'; return m;
}
