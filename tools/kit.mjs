// Merges selected Quaternius MegaKit (CC0) pieces into one GLB with shared, downsized WebP textures.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, mergeDocuments, textureCompress, unpartition } from '@gltf-transform/functions';
import sharp from 'sharp'; import fs from 'node:fs'; import path from 'node:path';
const [,, dir, out, ...names] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = new Document(); doc.createBuffer();
for (const n of names) { const src = await io.read(path.join(dir, n + '.gltf')); mergeDocuments(doc, src); }
await doc.transform(unpartition(), dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }));
await io.write(out, doc);
console.log(path.basename(out), (fs.statSync(out).size / 1024 / 1024).toFixed(2) + 'MB', doc.getRoot().listScenes().length, 'scenes', doc.getRoot().listTextures().length, 'textures');
