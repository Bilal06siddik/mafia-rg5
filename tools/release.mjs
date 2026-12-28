// Collects the files of a release. Installed apps read game.json to find new game files and latest.json to find a new app.
// Usage: node tools/release.mjs <folder with the build output> <version> <app version> <owner/repo>
// When the app was not built this time (the versions differ), its installers and latest.json are already in release/.
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [from, version, app, repo] = process.argv.slice(2), files = readdirSync(from, { recursive: true }).map(String);
const find = (end) => { const hit = files.filter((f) => f.endsWith(end)); if (hit.length !== 1) throw new Error(`expected one *${end}, found ${hit.length}: ${files.join(', ')}`); return join(from, hit[0]); };
const take = (end, name) => { cpSync(find(end), join('release', name)); return { url: `https://github.com/${repo}/releases/download/v${version}/${name}`, signature: readFileSync(find(`${end}.sig`), 'utf8') }; };
const write = (name, about) => writeFileSync(join('release', name), JSON.stringify(about, null, 2));

mkdirSync('release', { recursive: true });
const small = files.some((f) => f.endsWith('game-small.tar.gz')) ? { 'game-small': take('game-small.tar.gz', 'game-small.tar.gz') } : {}; // not when the app is new too
write('game.json', { version, app, platforms: { game: take('game.tar.gz', 'game.tar.gz'), ...small } });
if (app === version) {
  const mac = take('.app.tar.gz', 'Mafia-RG5-Mac.app.tar.gz'); cpSync(find('.dmg'), join('release', 'Mafia-RG5-Mac.dmg'));
  write('latest.json', { version, platforms: { 'windows-x86_64': take('.exe', 'Mafia-RG5-Windows.exe'), 'darwin-aarch64': mac, 'darwin-x86_64': mac } });
}
const have = readdirSync('release'); for (const name of ['latest.json', 'Mafia-RG5-Windows.exe', 'Mafia-RG5-Mac.dmg']) if (!have.includes(name)) throw new Error(`${name} is missing`);
if (JSON.parse(readFileSync('release/latest.json', 'utf8')).version !== app) throw new Error(`latest.json is not for app ${app}`);
