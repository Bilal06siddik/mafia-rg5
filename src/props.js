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
