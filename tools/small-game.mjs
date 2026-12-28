// Makes the small download of a new game. Models and sounds are most of a game and rarely change, and every installed app already has
// the ones it was built with. So this leaves out what is the same in that app, and lists it with its hash in from-app.json. The app
// (src-tauri/src/game.rs) fills the gaps with its own files, and takes the full download if one of them is not what the list says.
// Usage: node tools/small-game.mjs <folder of the new game> <folder of the game the app was built with> <output .tar.gz>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const [game, built, out] = process.argv.slice(2).map((p) => resolve(p)), work = mkdtempSync(join(tmpdir(), 'rg5-small-')), fromApp = {};
for (const name of readdirSync(game, { recursive: true }).map((f) => String(f).replaceAll('\\', '/'))) {
  if (!statSync(join(game, name)).isFile()) continue;
  // Only models and sounds: Tauri changes the page's own files when it builds them into the app.
  if (/\.(glb|mp3)$/.test(name) && existsSync(join(built, name))) {
    const data = readFileSync(join(game, name)); if (data.equals(readFileSync(join(built, name)))) { fromApp[`/${name}`] = createHash('sha256').update(data).digest('hex'); continue; }
  }
  mkdirSync(dirname(join(work, 'game', name)), { recursive: true }); cpSync(join(game, name), join(work, 'game', name));
}
writeFileSync(join(work, 'game/from-app.json'), JSON.stringify(fromApp));
execFileSync('tar', ['-czf', 'small.tar.gz', '-C', 'game', '.'], { cwd: work }); cpSync(join(work, 'small.tar.gz'), out); rmSync(work, { recursive: true, force: true });
console.log(`${out}: ${(statSync(out).size / 1e6).toFixed(2)} MB, ${Object.keys(fromApp).length} files come from the app`);
