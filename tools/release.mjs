// Collects the built installers for a release and writes latest.json, the file installed apps read to find an update.
// Usage: node tools/release.mjs <folder with the build output> <version> <owner/repo>
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [from, version, repo] = process.argv.slice(2), files = readdirSync(from, { recursive: true }).map(String);
const find = (end) => { const hit = files.filter((f) => f.endsWith(end)); if (hit.length !== 1) throw new Error(`expected one *${end}, found ${hit.length}: ${files.join(', ')}`); return join(from, hit[0]); };
mkdirSync('release', { recursive: true });
for (const [end, name] of [['.exe', 'Mafia-RG5-Windows.exe'], ['.dmg', 'Mafia-RG5-Mac.dmg'], ['.app.tar.gz', 'Mafia-RG5-Mac.app.tar.gz']]) cpSync(find(end), join('release', name));
const part = (name, end) => ({ url: `https://github.com/${repo}/releases/download/v${version}/${name}`, signature: readFileSync(find(`${end}.sig`), 'utf8') });
const mac = part('Mafia-RG5-Mac.app.tar.gz', '.app.tar.gz');
writeFileSync(join('release', 'latest.json'), JSON.stringify({ version, platforms: { 'windows-x86_64': part('Mafia-RG5-Windows.exe', '.exe'), 'darwin-aarch64': mac, 'darwin-x86_64': mac } }, null, 2));
