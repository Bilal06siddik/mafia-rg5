// Static prop models (CC0 KayKit furniture / nature / props). Placed synchronously as an empty group
// that fills in when the shared model has loaded; clones share geometry and materials.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const cache = new Map();
export function loadProp(path) {
  if (!cache.has(path)) cache.set(path, loader.loadAsync(`/models/${path}.glb`).then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true;
      // The nature pack's greens are very saturated; pull them toward a calmer forest tone.
      if (path.startsWith('nature/tree') && o.material) { o.material = o.material.clone(); o.material.color.setRGB(.62, .7, .6); } } });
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
    add(path, { x = 0, y = 0, z = 0, ry = 0, s = 0.77, shadow = true } = {}) {
      const key = `${path}|${shadow ? 1 : 0}`;
      let list = buckets.get(key);
      if (!list) { list = { path, shadow, items: [] }; buckets.set(key, list); }
      list.items.push({ x, y, z, ry, s });
    },
    build() {
      const mPlacement = new THREE.Matrix4(), mFinal = new THREE.Matrix4();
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
              scl.setScalar(it.s);
              mPlacement.compose(pos, quat, scl);
              mFinal.multiplyMatrices(mPlacement, mesh.matrixWorld);
              inst.setMatrixAt(i, mFinal);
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
