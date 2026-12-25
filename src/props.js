// Static prop models (CC0 KayKit furniture / nature / props). Placed synchronously as an empty group
// that fills in when the shared model has loaded; clones share geometry and materials.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const cache = new Map();
export const glowMaterials = new Set(); // lantern glass and candle flames; the village dims them by day
// Every model file carries its own copy of its pack's colours. Sharing one saves a lot of graphics memory.
const shared = new Map();
function lookOf(m, tree) {
  if (m.name === 'glow') { glowMaterials.add(m); return m; } // our own Blender models have no picture: their colours are in the points
  const key = `${m.name}|${m.map?.name}|${tree}`; if (shared.has(key)) { m.map?.dispose(); m.map?.source?.data?.close?.(); return shared.get(key); }
  const out = new THREE.MeshLambertMaterial({ name: m.name, map: m.map, color: m.color, vertexColors: m.vertexColors }); shared.set(key, out);
  // The nature pack's greens are a cold emerald; turn the leaves into forest green, darker near the ground.
  if (tree) out.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHigh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHigh=position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHigh;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n{float g=diffuseColor.g;float leaf=smoothstep(1.05,1.6,g/max(diffuseColor.r,.001));diffuseColor.rgb=mix(diffuseColor.rgb*.8,vec3(.42,.62,.2)*g*1.15,leaf)*mix(.5,1.15,smoothstep(.05,.9,vHigh));}');
  };
  return out;
}
export function loadProp(path) {
  if (!cache.has(path)) cache.set(path, loader.loadAsync(`/models/${path}.glb`).then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.material = lookOf(o.material, path.startsWith('nature/tree')); if (o.material.name === 'glow') o.castShadow = false; } });
    return g.scene;
  }));
  return cache.get(path);
}
/** place(parent, 'furniture/bed_single_A', {x,y,z,ry,s}) -> Group (filled asynchronously) */
export function place(parent, path, { x = 0, y = 0, z = 0, ry = 0, s = 0.77, shadow = true } = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); parent.add(g);
  loadProp(path).then((src) => { const m = src.clone(true); if (!shadow) m.traverse((o) => { if (o.isMesh) o.castShadow = false; }); g.add(m); })
    .catch((e) => console.warn('prop failed', path, e));
  return g;
}
export function preloadProps(paths) { return Promise.all(paths.map(loadProp)); }

/**
 * Batches many static placements of the same prop GLB into one THREE.InstancedMesh per sub-mesh.
 * Cuts hundreds of tree, rock, chair and house-furniture draw calls down to a handful.
 */
export function createPropBatch(parent) {
  const group = new THREE.Group();
  parent.add(group);
  const buckets = new Map();
  let disposed = false;
  return {
    group,
    add(path, { x = 0, y = 0, z = 0, ry = 0, s = 0.77, sx = s, shadow = true } = {}) {
      const key = `${path}|${shadow ? 1 : 0}`;
      let list = buckets.get(key);
      if (!list) { list = { path, shadow, items: [] }; buckets.set(key, list); }
      list.items.push({ x, y, z, ry, s, sx });
    },
    build() {
      const tint = new THREE.Color(), mPlacement = new THREE.Matrix4(), mFinal = new THREE.Matrix4();
      const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3(), eul = new THREE.Euler();
      for (const { path, shadow, items } of buckets.values()) {
        if (!items.length) continue;
        loadProp(path).then((src) => {
          if (disposed) return;
          src.updateMatrixWorld(true);
          const meshes = [];
          src.traverse((o) => { if (o.isMesh) meshes.push(o); });
          for (const mesh of meshes) {
            const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, items.length);
            inst.castShadow = shadow && mesh.castShadow;
            inst.receiveShadow = mesh.receiveShadow;
            for (let i = 0; i < items.length; i++) {
              const it = items[i];
              pos.set(it.x, it.y, it.z);
              eul.set(0, it.ry, 0);
              quat.setFromEuler(eul);
              scl.set(it.sx, it.s, it.s);
              mPlacement.compose(pos, quat, scl);
              mFinal.multiplyMatrices(mPlacement, mesh.matrixWorld);
              inst.setMatrixAt(i, mFinal);
              // No two trees have quite the same green.
              if (path.startsWith('nature/tree')) { const v = Math.abs(Math.sin(it.x * 12.9 + it.z * 78.2)); inst.setColorAt(i, tint.setRGB(.8 + v * .5, .84 + v * .3, .85)); }
            }
            inst.instanceMatrix.needsUpdate = true;
            inst.computeBoundingSphere();
            group.add(inst);
          }
        }).catch((e) => console.warn('prop batch failed', path, e));
      }
    },
    dispose() {
      disposed = true;
      group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
      parent.remove(group);
    }
  };
}
