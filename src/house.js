// Builds one player house from the Quaternius Medieval Village MegaKit (CC0) modular pieces.
// House-local space: 6 m x 6 m footprint centred on the origin, +z is the front (door) side facing the plaza.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FURNITURE } from '../shared/world.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { place } from './props.js';

export const HOUSE_SIZE = 6;            // outer footprint (3 wall modules of 2 m)
export const WALL_H = 3.0;
export const WALL_IN = 2.69;            // distance from centre to the inner wall face
export const DOOR = { hingeX: -0.54, width: 1.08, height: 2.35, z: 2.84 };

let kitPromise = null;
export function loadHouseKit() {
  if (!kitPromise) kitPromise = new GLTFLoader().loadAsync('/models/house_kit.glb').then((gltf) => {
    const map = new Map();
    for (const sc of gltf.scenes) sc.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
      if (o.name && !map.has(o.name) && (o.isMesh || o.children.length)) map.set(o.name, o);
    });
    // Walls and roofs are dull, so the simple light model looks the same and is much cheaper to draw.
    const dull = new Map();
    for (const o of map.values()) o.traverse((m) => {
      if (!m.isMesh) return; const from = m.material;
      if (!dull.has(from)) {
        const glass = /glass/i.test(from.name), to = new THREE.MeshLambertMaterial({ name: from.name, map: from.map, color: from.color, normalMap: from.normalMap, normalScale: from.normalScale, side: from.side, alphaTest: from.alphaTest, transparent: from.transparent });
        if (glass) Object.assign(to, { transparent: true, opacity: .45, depthWrite: false }); // warm light from inside leaks through
        dull.set(from, to); dull.set(to, to);
      }
      m.material = dull.get(from); if (/glass/i.test(from.name)) m.castShadow = false;
    });
    return map;
  });
  return kitPromise;
}

const plain = (attr, n) => { const out = new Float32Array(attr.count * n); for (let i = 0; i < attr.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = attr.getComponent(i, k); return new THREE.BufferAttribute(out, n); };
/** Collapse a static group into one mesh per material. */
function mergeStatic(src) {
  src.updateMatrixWorld(true); const byMat = new Map();
  src.traverse((m) => {
    if (!m.isMesh) return; const g = m.geometry, out = new THREE.BufferGeometry();
    out.setAttribute('position', plain(g.attributes.position, 3)); out.setAttribute('normal', plain(g.attributes.normal, 3));
    out.setAttribute('uv', g.attributes.uv ? plain(g.attributes.uv, 2) : new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    out.setIndex(g.index ? Array.from(g.index.array) : [...Array(g.attributes.position.count).keys()]);
    out.applyMatrix4(m.matrixWorld);
    if (!byMat.has(m.material)) byMat.set(m.material, { list: [], cast: m.castShadow }); byMat.get(m.material).list.push(out);
  });
  return [...byMat].map(([material, { list, cast }]) => ({ geometry: mergeGeometries(list), material, cast }));
}
// Soft shade where surfaces meet: room corners, under the eaves, along the ground and around furniture. Worked out from the
// position in the house, so it needs no extra textures or passes.
const shadedCache = new Map();
function shaded(material) {
  const key = material.uuid; if (shadedCache.has(key)) return shadedCache.get(key);
  const m = material.clone(); shadedCache.set(key, m);
  const boxes = FURNITURE.map((f) => `b=min(b,max(abs(vHouse.x-(${f.x.toFixed(2)}))-${(f.w / 2).toFixed(2)},abs(vHouse.z-(${f.z.toFixed(2)}))-${(f.d / 2).toFixed(2)}));`).join('');
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHouse;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHouse=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHouse;').replace('#include <map_fragment>', `#include <map_fragment>
    {vec2 a=abs(vHouse.xz);float y=max(vHouse.y,0.),k;
      if(max(a.x,a.y)<${(WALL_IN + .06).toFixed(2)}){vec3 e=exp(-3.2*vec3(max(${WALL_IN.toFixed(2)}-a,0.),y));k=1.-.42*min(e.x*e.y+e.x*e.z+e.y*e.z,1.);
        if(y<.08){float b=9.;${boxes}k*=mix(.5,1.,smoothstep(-.1,.4,b));}}
      else k=mix(.6,1.,smoothstep(0.,.8,y))*(y<3.?mix(1.,.6,smoothstep(1.9,3.,y)*step(2.6,a.x)*step(a.x,3.04)):1.);
      diffuseColor.rgb*=k;}`);
  };
  return m;
}
// Ten house looks. Each keeps the same walls, door and windows; it changes the materials and adds one model made in
// Blender (tools/blender/village.py). `gray` recolours the roof tiles instead of only darkening the orange ones.
const ST = (name, wall, tint, more = {}) => ({ name, wall, tint, roof: true, gable: true, chimney: true, ...more });
export const HOUSE_STYLES = [
  ST('cottage', 'plaster', { MI_Plaster: '#fff3dc', MI_WoodTrim: '#b98a62', door: '#7fa06a' }, { roof: false, chimney: false, item: 'door_pots' }),
  ST('darktimber', 'plaster', { MI_Plaster: '#f3e6cc', MI_WoodTrim: '#6e4c3c', MI_RoundTiles: '#5d6a7c' }, { gray: true, item: 'door_barrels' }),
  ST('oasis', 'plaster', { MI_Plaster: '#f4d6a2', MI_WoodTrim: '#c08a55', MI_RoundTiles: '#4fb3a2', MI_Brick: '#e8c793', MI_RockTrim: '#d9b988', door: '#3f8f86' }, { gray: true, model: false, item: 'door_jars' }), // colours alone: the same roof and size as the others
  ST('stonetimber', 'brick', { MI_RoundTiles: '#8b7768', MI_WoodTrim: '#b58c68' }, { gray: true, item: 'door_crates' }),
  ST('snowy', 'brick', { MI_UnevenBrick: '#c9d8e6', MI_Brick: '#c9d8e6', MI_RoundTiles: '#7f93ab', MI_WoodTrim: '#94755e', MI_Plaster: '#e9f0f5', door: '#a8423a' }, { gray: true, item: 'door_snow' }),
  ST('lighttimber', 'plaster', { MI_Plaster: '#ffffff', MI_WoodTrim: '#ffdc9f' }, { item: 'door_barrels' }),
  ST('medieval', 'brick', { MI_UnevenBrick: '#b9ab9a', MI_RoundTiles: '#b06a5a', MI_WoodTrim: '#80573f', MI_Plaster: '#e2cfa8' }, { gray: true, item: 'door_logs' }),
  ST('elegant', 'plaster', { MI_Plaster: '#ffffff', MI_WoodTrim: '#e9dfd0', MI_RoundTiles: '#6f96c4', door: '#4f78a8' }, { gray: true, grayWood: true, item: 'door_urn' }),
  ST('rustic', 'brick', { MI_UnevenBrick: '#c3bd9c', MI_RoundTiles: '#a59a72', MI_WoodTrim: '#a08a70' }, { gray: true, item: 'door_logs' }),
  ST('darkmystery', 'plaster', { MI_Plaster: '#9a90aa', MI_WoodTrim: '#4a4152', MI_RoundTiles: '#5a4a76', MI_Brick: '#8a8398', MI_RockTrim: '#8a8398', door: '#6a4a6a' }, { gray: true, grayWood: true, item: 'door_cauldron' }),
];
export const styleOf = (index) => HOUSE_STYLES[(index - 1) % HOUSE_STYLES.length];
const grays = new Map(), tinted = new Map();
function grayMap(map) { // the same tiles without their colour, so any colour can be put on them
  if (grays.has(map)) return grays.get(map);
  const c = document.createElement('canvas'), w = c.width = map.image.width, h = c.height = map.image.height, x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(map.image, 0, 0); const d = x.getImageData(0, 0, w, h);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.min(255, Math.max(d.data[i], d.data[i + 1], d.data[i + 2]) * 1.06); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; }
  x.putImageData(d, 0, 0); const t = map.clone(); t.source = new THREE.Source(c); t.needsUpdate = true; grays.set(map, t); return t;
}
function styled(style, mat, part = mat.name) {
  const color = style.tint[part] || style.tint[mat.name], key = `${style.name}|${mat.uuid}|${part}`; if (!color) return mat;
  if (!tinted.has(key)) { const m = mat.clone(); m.color.set(color); const gray = (style.gray && mat.name === 'MI_RoundTiles') || (style.grayWood && mat.name === 'MI_WoodTrim') || part === 'door'; if (gray && m.map) m.map = grayMap(m.map); tinted.set(key, m); }
  return tinted.get(key);
}
const paint = (o, style, part) => o?.traverse((m) => { if (m.isMesh) m.material = styled(style, m.material, style.tint[part] ? part : m.material.name); });
const shellCache = new Map(); // style -> merged parts, shared by every house of that style

/**
 * Adds the visual shell of a house to group `g`. Returns handles for interactive parts.
 * Wall modules are authored with their outer face toward +z, spanning z -0.31..0.09 and x -1..1.
 */
export function buildHouseVisual(g, kit, index) {
  const style = styleOf(index), brick = style.wall === 'brick';
  const W = (kind) => (brick ? { straight: 'Wall_UnevenBrick_Straight', door: 'Wall_UnevenBrick_Door_Round', window: 'Wall_UnevenBrick_Window_Wide_Round', thin: 'Wall_Plaster_Window_Thin_Round' }
                             : { straight: 'Wall_Plaster_Straight', door: 'Wall_Plaster_Door_Round', window: 'Wall_Plaster_Window_Wide_Round', thin: 'Wall_Plaster_Window_Thin_Round' })[kind];
  const shell = new THREE.Group();
  const put = (name, x, y, z, ry = 0, parent = shell) => { const n = kit.get(name); if (!n) return null; const m = n.clone(); m.position.set(x, y, z); m.rotation.set(0, ry, 0); parent.add(m); return m; };
  const H = HOUSE_SIZE / 2, off = H - 0.09; // wall origin so the outer face sits on the footprint edge
  // Floor
  for (const fx of [-2, 0, 2]) for (const fz of [-2, 0, 2]) put('Floor_WoodDark', fx, 0.01, fz);
  // Walls: [slot offsets along the wall] -> module kind
  const sides = [
    { ry: 0, at: (s) => [s, 0, off], slots: [['window', -2], ['door', 0], ['window', 2]] },               // front
    { ry: Math.PI, at: (s) => [-s, 0, -off], slots: [['window', -2], ['straight', 0], ['window', 2]] },   // back (interactive shutters)
    { ry: -Math.PI / 2, at: (s) => [-off, 0, -s], slots: [['straight', -2], ['window', 0], ['straight', 2]] }, // left
    { ry: Math.PI / 2, at: (s) => [off, 0, s], slots: [['straight', -2], ['window', 0], ['straight', 2]] },    // right
  ];
  const backWindows = [];
  for (const side of sides) for (const [kind, s] of side.slots) {
    const [x, y, z] = side.at(s); put(W(kind), x, y, z, side.ry);
    if (kind === 'window') {
      put('Window_Wide_Round1', x, y, z, side.ry);
      if (side.ry === Math.PI) {
        const open = put('WindowShutters_Wide_Round_Open', x, y, z, side.ry, g), closed = put('WindowShutters_Wide_Round_Closed', x, y, z, side.ry, g);
        if (open) open.visible = false;
        backWindows.push({ localX: x, open, closed });
      } else put('WindowShutters_Wide_Round_Open', x, y, z, side.ry);
    }
  }
  for (const cx of [-1, 1]) for (const cz of [-1, 1]) put(brick ? 'Corner_Exterior_Brick' : 'Corner_Exterior_Wood', cx * H, 0, cz * H, Math.atan2(cx, cz) - Math.PI / 4);
  // Stone border around the base
  for (const s of [-2, 0, 2]) { put('Prop_ExteriorBorder_Straight1', s, 0, H, 0); put('Prop_ExteriorBorder_Straight1', -s, 0, -H, Math.PI); put('Prop_ExteriorBorder_Straight1', -H, 0, -s, -Math.PI / 2); put('Prop_ExteriorBorder_Straight1', H, 0, s, Math.PI / 2); }
  // Roof (ridge runs front-to-back so the gables face the plaza) and chimney
  if (style.roof) put('Roof_RoundTiles_6x6', 0, WALL_H, 0, 0);
  if (style.gable) { put('Roof_Front_Brick6', 0, WALL_H, H - .09, 0); put('Roof_Front_Brick6', 0, WALL_H, -H + .09, Math.PI); }
  if (style.chimney) put('Prop_Chimney', -1.6, WALL_H + 1.2, -1.2);
  // Front door on a hinge group so the game can swing it
  const hinge = new THREE.Group(); hinge.position.set(DOOR.hingeX, 0, DOOR.z); g.add(hinge);
  paint(put('Door_1_Round', 0, 0, 0, 0, hinge), style, 'door'); for (const w of backWindows) { paint(w.open, style); paint(w.closed, style); }
  if (!shellCache.has(style.name)) { for (const o of shell.children) if (!o.name.startsWith('Floor_')) paint(o, style); shellCache.set(style.name, mergeStatic(shell)); }
  if (style.model !== false) place(g, `style/${style.name}`, { s: 1 }); let glass = null;
  for (const part of shellCache.get(style.name)) {
    const m = new THREE.Mesh(part.geometry, part.material); if (!part.material.transparent) m.material = shaded(part.material); if (/glass/i.test(part.material.name)) { m.material = glass = part.material.clone(); glass.emissive.setHex(0xffa850); glass.emissiveIntensity = 0; }
    m.castShadow = part.cast; m.receiveShadow = true; g.add(m);
  }
  return { hinge, backWindows, glass }; // glass: this house's own panes, so lit rooms glow at night
}
