// Makes the exported pieces small: welded points, 8-bit normals and weights, no unused bones or attributes.
// npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions && node tools/pack-wear.mjs [folder]
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { prune, dedup, quantize, weld } from '@gltf-transform/functions'; import { readdirSync, statSync } from 'node:fs';
const dir = process.argv[2] || 'public/models/wear', io = new NodeIO().registerExtensions(ALL_EXTENSIONS); let a = 0, b = 0;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.glb'))) {
  const p = `${dir}/${f}`, d = await io.read(p), r = d.getRoot(); a += statSync(p).size; for (const m of r.listMaterials()) { m.setName('wear'); }
  for (const s of r.listSkins()) { const joints = s.listJoints(), used = new Set(); for (const mesh of r.listMeshes()) for (const q of mesh.listPrimitives()) { const J = q.getAttribute('JOINTS_0'), W = q.getAttribute('WEIGHTS_0'), j = [], w = []; for (let i = 0; i < J.getCount(); i++) { J.getElement(i, j); W.getElement(i, w); j.forEach((x, k) => { if (w[k] > 0) used.add(x); }); } const list = [...used].sort((x, y) => x - y), map = new Map(list.map((x, i) => [x, i])); for (let i = 0; i < J.getCount(); i++) { J.getElement(i, j); W.getElement(i, w); J.setElement(i, j.map((x, k) => (w[k] > 0 ? map.get(x) : 0))); } joints.forEach((x, i) => { if (!used.has(i)) s.removeJoint(x); }); const ib = s.getInverseBindMatrices(), m = [], out = new Float32Array(list.length * 16); list.forEach((x, i) => out.set(ib.getElement(x, m), i * 16)); s.setInverseBindMatrices(d.createAccessor().setType('MAT4').setArray(out).setBuffer(r.listBuffers()[0])).setSkeleton(null); } }
  await d.transform(weld(), quantize({ quantizeNormal: 8, quantizeTexcoord: 10, quantizeWeight: 8, pattern: /^(NORMAL|TEXCOORD|WEIGHTS)/ }), dedup(), prune({ keepLeaves: false, keepAttributes: true }));
  await io.write(p, d); b += statSync(p).size;
}
console.log(`${(a / 1e6).toFixed(1)} MB -> ${(b / 1e6).toFixed(1)} MB`);
