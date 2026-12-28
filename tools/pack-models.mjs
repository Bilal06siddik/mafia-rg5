// Rewrites the models of a build so that updates of the game are a smaller download. shared/model-pack.js turns them back while loading.
// Positions keep 1/16384 of the size of the model, far less than a pixel. The files in public/ stay as they are.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptEncoder } from 'meshoptimizer';

const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, READ = { 5120: 'readInt8', 5121: 'readUInt8', 5122: 'readInt16LE', 5123: 'readUInt16LE', 5125: 'readUInt32LE', 5126: 'readFloatLE' };
const LEVELS = { POSITION: 16383, NORMAL: 1023, COLOR_0: 1023 };

export function packModel(glb) {
  const size = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + size)), bin = glb.subarray(28 + size), { accessors, bufferViews = [], meshes = [] } = json;
  const read = (i) => { const a = accessors[i], v = bufferViews[a.bufferView], n = SIZE[a.type], b = BYTES[a.componentType], stride = v.byteStride || n * b, at = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Array(a.count * n); for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = bin[READ[a.componentType]](at + k * stride + c * b); return out; };
  const primitives = meshes.flatMap((m) => m.primitives), used = new Map(); for (const p of primitives) for (const i of [p.indices, ...Object.values(p.attributes)]) used.set(i, (used.get(i) || 0) + 1);
  const list = [], parts = [], done = new Set();
  const write = (entry, values, n) => { const count = values.length / n, low = Buffer.alloc(values.length), high = Buffer.alloc(values.length); for (let c = 0; c < n; c++) for (let i = 0; i < count; i++) { const x = values[i * n + c]; low[c * count + i] = x & 255; high[c * count + i] = x >> 8; } list.push(entry); parts.push(low, high); done.add(entry.a); };
  for (const p of primitives) {
    const ids = p.indices == null ? [] : [p.indices, ...Object.values(p.attributes)], count = ids.length && accessors[p.attributes.POSITION].count;
    if (!ids.length || (p.mode ?? 4) !== 4 || p.targets || p.extensions || count > 65535 || ids.some((i) => used.get(i) > 1 || accessors[i].sparse || accessors[i].bufferView == null || (i !== p.indices && accessors[i].componentType === 5125))) continue;
    const index = Uint32Array.from(read(p.indices)), [moved, unique] = MeshoptEncoder.reorderMesh(index, true, true);
    let seen = 0; write({ a: p.indices, n: 1, index: true }, Array.from(index, (x) => { const z = seen - x; if (!z) seen++; if (z < 0) throw new Error('the vertices are not in order'); return z; }), 1); Object.assign(accessors[p.indices], { componentType: 5123 });
    for (const [name, i] of Object.entries(p.attributes)) {
      const a = accessors[i], n = SIZE[a.type], old = read(i), entry = { a: i, n }; let q = old;
      if (a.componentType === 5126) { let lo = Infinity, hi = -Infinity; for (const x of old) { lo = Math.min(lo, x); hi = Math.max(hi, x); } entry.lo = lo; entry.by = (hi - lo) / (LEVELS[name] || 65535) || 1; q = old.map((x) => Math.round((x - lo) / entry.by)); }
      const now = new Array(unique * n); moved.forEach((to, from) => { if (to !== 0xffffffff) for (let c = 0; c < n; c++) now[to * n + c] = q[from * n + c]; });
      write(entry, now.map((x, k) => { const d = (x - (k < n ? 0 : now[k - n])) << 16 >> 16; return ((d << 1) ^ (d >> 15)) & 0xffff; }), n); a.count = unique;
    }
  }
  if (!list.length) return glb;
  const raw = [...new Set([...accessors.filter((a, i) => !done.has(i) && a.bufferView != null).map((a) => a.bufferView), ...(json.images || []).filter((x) => x.bufferView != null).map((x) => x.bufferView)])];
  for (const i of raw) { const v = bufferViews[i]; parts.push(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)); }
  json.pack = { list, raw }; const text = Buffer.from(JSON.stringify(json)), head = Buffer.alloc(8); head.write('RG5M'); head.writeUInt32LE(text.length, 4); return Buffer.concat([head, text, ...parts]);
}

export async function packFolder(folder) {
  await MeshoptEncoder.ready;
  for (const f of readdirSync(folder, { recursive: true }).map(String).filter((x) => x.endsWith('.glb'))) { const p = join(folder, f); if (statSync(p).isFile()) writeFileSync(p, packModel(readFileSync(p))); }
}
/** For vite.config.js. Only a build is packed; `npm run dev` uses the files in public/. */
export const packModels = () => { let out; return { name: 'pack-models', apply: 'build', configResolved(c) { out = join(c.root, c.build.outDir, 'models'); }, closeBundle: () => packFolder(out) }; };
