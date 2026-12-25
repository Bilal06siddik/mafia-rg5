// Builds one player house from the Quaternius Medieval Village MegaKit (CC0) modular pieces.
// House-local space: 6 m x 6 m footprint centred on the origin, +z is the front (door) side facing the plaza.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FURNITURE } from '../shared/world.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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
function shaded(material, roof) {
  const key = `${material.uuid}|${roof}`; if (shadedCache.has(key)) return shadedCache.get(key);
  const m = material.clone(); shadedCache.set(key, m); if (/tiles/i.test(m.name)) m.color.multiply(new THREE.Color(...ROOFS[roof]));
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
const ROOFS = [[1, 1, 1], [.7, .62, .62], [.95, .86, .62]]; // red, brown and straw-coloured roofs
const shellCache = new Map(); // variant -> merged parts, shared by every house of that variant

/**
 * Adds the visual shell of a house to group `g`. Returns handles for interactive parts.
 * Wall modules are authored with their outer face toward +z, spanning z -0.31..0.09 and x -1..1.
 */
export function buildHouseVisual(g, kit, index) {
  const brick = index % 2 === 0;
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
  put('Roof_RoundTiles_6x6', 0, WALL_H, 0, 0);
  put('Roof_Front_Brick6', 0, WALL_H, H - .09, 0); put('Roof_Front_Brick6', 0, WALL_H, -H + .09, Math.PI);
  put('Prop_Chimney', -1.6, WALL_H + 1.2, -1.2);
  // Front door on a hinge group so the game can swing it
  const hinge = new THREE.Group(); hinge.position.set(DOOR.hingeX, 0, DOOR.z); g.add(hinge);
  put('Door_1_Round', 0, 0, 0, 0, hinge);
  if (index % 3 === 0) put('Prop_Vine1', 2, 3.0, H + .02);
  let glass = null; const variant = `${brick}|${index % 3 === 0}`;
  if (!shellCache.has(variant)) shellCache.set(variant, mergeStatic(shell));
  for (const part of shellCache.get(variant)) {
    const m = new THREE.Mesh(part.geometry, part.material); if (!part.material.transparent) m.material = shaded(part.material, index % 3); if (/glass/i.test(part.material.name)) { m.material = glass = part.material.clone(); glass.emissive.setHex(0xffa850); glass.emissiveIntensity = 0; }
    m.castShadow = part.cast; m.receiveShadow = true; g.add(m);
  }
  return { hinge, backWindows, glass }; // glass: this house's own panes, so lit rooms glow at night
}
