// Loads the 3D models, packed (a build) or not (npm run dev).
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { unpackModel } from '../shared/model-pack.js';

const loader = new GLTFLoader();
export async function loadModel(url) {
  const answer = await fetch(url); if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  return loader.parseAsync(unpackModel(await answer.arrayBuffer()), '');
}
