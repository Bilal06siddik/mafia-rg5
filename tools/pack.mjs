// Converts selected CC0 KayKit assets into compact .glb files for the game.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, quantize } from '@gltf-transform/functions';
import fs from 'node:fs'; import path from 'node:path';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const [,, inFile, outFile, keep] = process.argv;
const doc=await io.read(inFile);
if(keep){const set=new Set(keep.split(','));for(const a of doc.getRoot().listAnimations()){if(!set.has(a.getName()))a.dispose();}}
await doc.transform(prune(),dedup(),weld());
fs.mkdirSync(path.dirname(outFile),{recursive:true});
await io.write(outFile,doc);
console.log(path.basename(outFile),(fs.statSync(outFile).size/1024).toFixed(0)+'KB');
