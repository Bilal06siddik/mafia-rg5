// Looks, clothes files, house styles and village props.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { ALL_LOOKS, COLORS, ITEMS, PRESETS, SLOTS, lookFor, readLook, validLook, writeLook } from '../shared/wardrobe.js';

const root = resolve(import.meta.dirname, '..'), models = (f) => resolve(root, 'public/models', f);
function glb(file) { const b = readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)); return { j, bin: b.subarray(28 + n) }; }
function points(file) { // every vertex of a model without node transforms
  const { j, bin } = glb(file), out = []; for (const m of j.meshes) for (const p of m.primitives) { const a = j.accessors[p.attributes.POSITION], v = j.bufferViews[a.bufferView], at = (v.byteOffset || 0) + (a.byteOffset || 0), step = v.byteStride || 12; assert.equal(a.componentType, 5126); for (let i = 0; i < a.count; i++) out.push([0, 4, 8].map((o) => bin.readFloatLE(at + i * step + o))); } return out;
}

test('Every ready-made look is valid, and every look survives reading and writing', () => {
  assert.equal(PRESETS.length, 25); assert.equal(new Set(ALL_LOOKS).size, 25);
  for (const l of ALL_LOOKS) assert.equal(validLook(l), l); for (const p of PRESETS) assert.equal(writeLook(readLook(p.look)), p.look);
  for (const old of ['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded']) { const now = validLook(old); assert.ok(ALL_LOOKS.includes(now), `${old} was saved by older versions`); assert.ok(readLook(old)); }
  for (const p of PRESETS) assert.doesNotMatch(p.name, /mafia|doctor|detective|bodyguard|jester|civilian/i);
  for (const n of ['', 'Bilal', 'أحمد', undefined]) assert.ok(validLook(lookFor(n)));
});

test('Unknown clothes, colours and tricks are refused', () => {
  const ok = PRESETS[0].look; const bad = [null, undefined, 5, {}, [], '', 'w:', 'Knight ', 'constructor', ok + '.', ok + ':1', ok.replace('nemes', 'nope'), ok.replace('nemes', 'constructor'), ok.replace('nemes', '__proto__'), ok.replace('nemes', '../x'), ok.replace(/:\d+/, ':99'), ok.replace(/:\d+/, ':08'), ok.replace(/:\d+/, ':-1'), 'w:' + 'a.'.repeat(100), ok.replace(/\.[^.:]+:/, ':')];
  for (const b of bad) assert.equal(validLook(b), null, String(b));
});

test('Every piece of clothing has its model, and no model is left over', () => {
  const want = SLOTS.flatMap((s) => Object.keys(ITEMS[s]).filter((i) => i !== 'none').map((i) => `${s}_${i}.glb`)).sort(); assert.deepEqual(readdirSync(models('wear')).sort(), want);
  const rig = new Set(glb(models('chars/rig.glb')).j.nodes.map((n) => n.name));
  for (const f of want) { const { j } = glb(models(`wear/${f}`)); assert.equal(j.meshes.length, 1, f); assert.ok(statSync(models(`wear/${f}`)).size < 700e3, `${f} is too heavy`); if (!f.startsWith('hand_')) for (const s of j.skins) for (const k of s.joints) assert.ok(rig.has(j.nodes[k].name), `${f}: ${j.nodes[k].name}`); }
  for (const list of Object.values(COLORS)) for (const c of list) assert.match(c, /^#[0-9a-f]{6}$/);
});

test('House styles leave the door, the plaque and the windows clear', () => {
  const src = readFileSync(resolve(root, 'src/house.js'), 'utf8'), names = [...src.matchAll(/^ {2}ST\('(\w+)'/gm)].map((m) => m[1]), items = [...src.matchAll(/item: '(\w+)'/g)].map((m) => m[1]); assert.equal(names.length, 10); assert.equal(new Set(names).size, 10); assert.doesNotMatch(src, /gable: false/, 'a house without a gable looks smaller than the others');
  for (const n of names) if (!new RegExp(`ST\\('${n}'.*model: false`).test(src)) for (const [x, y, z] of points(models(`style/${n}.glb`))) {
    assert.ok(!(y > .07 && z > 2.6 && (y < 1.81 ? Math.abs(x) : Math.hypot(x, y - 1.81)) < .56), `${n}: something in the doorway at ${[x, y, z]}`);
    assert.ok(!(Math.abs(x) < .4 && y > 2.56 && y < 2.88 && z > 3.12), `${n}: something over the plaque at ${[x, y, z]}`);
    assert.ok(!(Math.abs(Math.abs(x) - 2) < .5 && y > 1.2 && y < 2.6 && Math.abs(z) > 2.9 && z < 4.6), `${n}: something over a window at ${[x, y, z]}`);
    assert.ok(!(Math.abs(x) < 2.6 && Math.abs(z) < 2.6 && y < 2.9), `${n}: something inside the room at ${[x, y, z]}`);
    assert.ok(!(y < 1.7 && (Math.abs(x) > 3.85 || Math.abs(z) > 3.95)), `${n}: something to trip over at ${[x, y, z]}`);
  }
  for (const i of items) for (const [x, , z] of points(models(`village/${i}.glb`))) assert.ok(Math.hypot(x, z) < .56, `${i} is wider than its collision circle`);
  for (const m of readFileSync(resolve(root, 'src/main.js'), 'utf8').matchAll(/'village\/(\w+)'/g)) assert.ok(existsSync(models(`village/${m[1]}.glb`)), m[1]);
});

test('The table decoration is too low to hide anybody', () => { for (const [x, y, z] of points(models('village/centrepiece.glb'))) assert.ok(y < .34 && Math.hypot(x, z) < 1.7); });
