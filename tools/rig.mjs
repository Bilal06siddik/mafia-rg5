// Splits the shared skeleton and its animations out of the character packs: the same 2.4 MB of movement was stored five times.
// npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions && node tools/rig.mjs <folder with the original packs>
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { prune, dedup, resample } from '@gltf-transform/functions'; import { mkdirSync } from 'node:fs';
const src = process.argv[2], io = new NodeIO().registerExtensions(ALL_EXTENSIONS), out = 'public/models/chars'; mkdirSync(out, { recursive: true });
for (const n of ['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded']) {
  const d = await io.read(`${src}/${n}.glb`), r = d.getRoot(); r.listAnimations().forEach((a) => { a.listChannels().forEach((c) => c.dispose()); a.listSamplers().forEach((s) => s.dispose()); a.dispose(); });
  for (const o of r.listNodes()) if (/sword|shield|axe|staff|wand|crossbow|dagger|knife|spellbook|arrow|quiver|mug|throwable|icosphere/i.test(o.getName())) o.setMesh(null);
  await d.transform(prune({ keepLeaves: true }), dedup()); await io.write(`${out}/${n}.glb`, d);
}
const d = await io.read(`${src}/Mage.glb`), r = d.getRoot(); let kept = false;
for (const o of r.listNodes()) if (o.getMesh()) { if (o.getSkin() && !kept && /Leg/.test(o.getName())) { kept = true; o.setName('seed'); } else o.setMesh(null).setSkin(null); }
for (const m of r.listMaterials()) m.setBaseColorTexture(null);
for (const t of r.listTextures()) t.dispose();
await d.transform(resample({ tolerance: 1e-4 }), prune({ keepLeaves: true }), dedup()); await io.write(`${out}/rig.glb`, d);
