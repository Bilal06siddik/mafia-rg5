import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';
import { packModel } from '../tools/pack-models.mjs';
import { unpackModel } from '../shared/model-pack.js';

const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, C = { 5120: ['getInt8', 1], 5121: ['getUint8', 1], 5122: ['getInt16', 2], 5123: ['getUint16', 2], 5125: ['getUint32', 4], 5126: ['getFloat32', 4] };
function open(file) {
  const bytes = new Uint8Array(file), v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), size = v.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + size))), start = 28 + size;
  assert.equal(v.getUint32(8, true), bytes.length); assert.equal(start + json.buffers[0].byteLength <= bytes.length, true);
  const read = (i) => { const a = json.accessors[i], w = json.bufferViews[a.bufferView], n = N[a.type], [get, b] = C[a.componentType], out = []; for (let k = 0; k < a.count; k++) { const at = start + (w.byteOffset || 0) + (a.byteOffset || 0) + k * (w.byteStride || n * b); assert.ok(at + n * b <= start + (w.byteOffset || 0) + w.byteLength); out.push(Array.from({ length: n }, (_, c) => v[get](at + c * b, true))); } return out; };
  const view = (i) => { const w = json.bufferViews[i]; return Buffer.from(bytes.subarray(start + (w.byteOffset || 0), start + (w.byteOffset || 0) + w.byteLength)); };
  return { json, read, view };
}
const middle = (list) => { const s = list[0].map(() => 0); for (const p of list) p.forEach((x, i) => { s[i] += x / list.length; }); return s; };

test('Packed models come back with the same triangles, bones, movements and pictures', async () => {
  await MeshoptEncoder.ready; const dir = new URL('../public/models/', import.meta.url); let before = 0, after = 0;
  for (const f of readdirSync(dir, { recursive: true }).map(String).filter((x) => x.endsWith('.glb'))) {
    const old = readFileSync(new URL(f.replaceAll('\\', '/'), dir)), packed = packModel(old); before += gzipSync(old).length; after += gzipSync(packed).length;
    const a = open(old), b = open(unpackModel(new Uint8Array(packed).buffer)); assert.deepEqual(b.json.nodes, a.json.nodes, f);
    const inMesh = new Set(a.json.meshes.flatMap((m) => m.primitives.flatMap((p) => [p.indices, ...Object.values(p.attributes)])));
    a.json.accessors.forEach((x, i) => { if (!inMesh.has(i)) assert.deepEqual(b.read(i), a.read(i), `${f}: accessor ${i}`); });
    (a.json.images || []).forEach((x, i) => assert.ok(b.view(b.json.images[i].bufferView).equals(a.view(x.bufferView)), `${f}: picture ${i}`));
    a.json.meshes.forEach((m, k) => m.primitives.forEach((p, j) => {
      const q = b.json.meshes[k].primitives[j], ia = a.read(p.indices).flat(), ib = b.read(q.indices).flat(); assert.equal(ib.length, ia.length, f);
      for (const name of Object.keys(p.attributes)) { // the triangles may be in another order, so compare what they add up to, and the outline
        const va = a.read(p.attributes[name]), vb = b.read(q.attributes[name]), ta = ia.map((i) => va[i]), tb = ib.map((i) => vb[i]), all = ta.flat(), low = all.reduce((x, y) => Math.min(x, y)), wide = all.reduce((x, y) => Math.max(x, y)) - low || 1;
        const sort = (t) => t.map((x) => x[0]).sort((x, y) => x - y), sa = sort(ta), sb = sort(tb); sa.forEach((x, i) => assert.ok(Math.abs(x - sb[i]) <= wide / 1000, `${f}: ${name}`));
        middle(ta).forEach((x, i) => assert.ok(Math.abs(x - middle(tb)[i]) <= wide / 1000, `${f}: ${name}`));
      }
    }));
  }
  assert.ok(after < before * .65, `packed ${after}, before ${before}`); console.log(`models: ${(before / 1e6).toFixed(2)} MB -> ${(after / 1e6).toFixed(2)} MB in a download`);
});
test('A model that is not packed is left alone', () => { const plain = new ArrayBuffer(40); assert.equal(unpackModel(plain), plain); });
