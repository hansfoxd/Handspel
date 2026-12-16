// Copies Three.js and the MediaPipe runtime out of node_modules and downloads
// the hand model, so the app can run with no network at all.
// Usage: npm run setup   (runs `npm install` first, then this script)
import { copyFile, mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nm = (...p) => path.join(root, 'node_modules', ...p);
const out = (...p) => path.join(root, ...p);
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task';

for (const dir of ['vendor', 'wasm', 'models']) await mkdir(out(dir), { recursive: true });

const copies = [
  [nm('three', 'build', 'three.module.js'), out('vendor', 'three.module.js')],
  [nm('three', 'build', 'three.core.js'), out('vendor', 'three.core.js')],
  [nm('three', 'LICENSE'), out('vendor', 'three.LICENSE')],
  [nm('@mediapipe', 'tasks-vision', 'LICENSE'), out('vendor', 'mediapipe.LICENSE')],
  [nm('@mediapipe', 'tasks-vision', 'wasm', 'vision_wasm_internal.js'), out('wasm', 'vision_wasm_internal.js')],
  [nm('@mediapipe', 'tasks-vision', 'wasm', 'vision_wasm_internal.wasm'), out('wasm', 'vision_wasm_internal.wasm')],
];
for (const [from, to] of copies) {
  await copyFile(from, to);
  console.log('copied  ', path.relative(root, to));
}

// The bundle points at a source map that is not shipped; drop the reference
// so the browser never asks for it.
const bundle = await readFile(nm('@mediapipe', 'tasks-vision', 'vision_bundle.mjs'), 'utf8');
await writeFile(out('vendor', 'vision_bundle.mjs'), bundle.replace(/^\/\/# sourceMappingURL=.*$/m, ''));
console.log('copied  ', 'vendor/vision_bundle.mjs');

const modelPath = out('models', 'hand_landmarker.task');
const have = await stat(modelPath).then((s) => s.size > 1e6, () => false);
if (have && !process.argv.includes('--force')) {
  console.log('kept    ', 'models/hand_landmarker.task (already present; pass --force to re-download)');
} else {
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`Model download failed: ${res.status} ${res.statusText}`);
  await writeFile(modelPath, Buffer.from(await res.arrayBuffer()));
  console.log('fetched ', 'models/hand_landmarker.task');
}
console.log('\nDone. Start a server with: npm start');
