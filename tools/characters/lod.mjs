// Writes public/models/chars/lighter.bin: shorter triangle lists for the characters, used far away and for shadows.
// The models themselves are not touched. Run it after every export: node tools/characters/lod.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';

await MeshoptSimplifier.ready;
const dir = new URL('../../public/models/chars/', import.meta.url), TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const about = {}, lists = []; let at = 0;
for (const name of ['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded']) {
  const b = readFileSync(new URL(`${name}.glb`, dir)), len = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + len)), bin = b.subarray(28 + len);
  const read = (i) => { // -> Float32Array or integers, tightly packed
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], T = TYPES[a.componentType], n = SIZE[a.type], step = v.byteStride || T.BYTES_PER_ELEMENT * n, out = new T(a.count * n);
    for (let k = 0; k < a.count; k++) { const o = (v.byteOffset || 0) + (a.byteOffset || 0) + k * step; new Uint8Array(out.buffer, k * n * T.BYTES_PER_ELEMENT, n * T.BYTES_PER_ELEMENT).set(bin.subarray(o, o + n * T.BYTES_PER_ELEMENT)); }
    return a.normalized ? Float32Array.from(out, (x) => x / (2 ** (T.BYTES_PER_ELEMENT * 8) - 1)) : out;
  };
  about[name] = {}; const total = [0, 0, 0];
  for (const p of g.meshes.flatMap((m) => m.primitives)) {
    const pos = read(p.attributes.POSITION), index = Uint32Array.from(read(p.indices)), normal = read(p.attributes.NORMAL), colour = read(p.attributes.COLOR_0), parts = colour.length / (pos.length / 3), n = pos.length / 3;
    const looks = new Float32Array(n * 6); for (let i = 0; i < n; i++) { looks.set(normal.subarray(i * 3, i * 3 + 3), i * 6); looks.set(colour.subarray(i * parts, i * parts + 3), i * 6 + 3); }
    const first = new Map(), weld = new Uint32Array(n); for (let i = 0; i < n; i++) { const k = `${pos[i * 3]},${pos[i * 3 + 1]},${pos[i * 3 + 2]}`; if (!first.has(k)) first.set(k, i); weld[i] = first.get(k); }
    const goal = (share) => Math.max(36, Math.floor(index.length * share / 3) * 3), eye = g.materials[p.material].name === 'rg5_eye';
    const [far] = MeshoptSimplifier.simplifyWithAttributes(index, pos, 3, looks, 6, [.4, .4, .4, 1, 1, 1], null, goal(eye ? .5 : .28), .03, ['Prune']);
    const [shadow] = MeshoptSimplifier.simplify(index.map((i) => weld[i]), pos, 3, goal(.09), .05, ['Prune']); // only the outline matters here
    about[name][`${g.materials[p.material].name}|${n}`] = [far, shadow].map((list) => { lists.push(Uint16Array.from(list)); const r = [at, list.length]; at += list.length; return r; });
    if (n > 65535) throw new Error(`${name}: more than 65535 points in one part`);
    [index, far, shadow].forEach((l, i) => { total[i] += l.length / 3; });
  }
  console.log(name, total.join(' > '), 'triangles');
}
let head = JSON.stringify(about); while ((head.length + 4) % 4) head += ' ';
const size = Buffer.alloc(4); size.writeUInt32LE(head.length);
writeFileSync(new URL('lighter.bin', dir), Buffer.concat([size, Buffer.from(head), ...lists.map((l) => Buffer.from(l.buffer))]));
