// Checks game updates in the real desktop app: a signed new game is fetched, used and kept; anything else is refused.
// Usage: node tests/update-check.mjs <app built with `VITE_CHECK=1 npx tauri build --debug --no-bundle --features check`>
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const exe = resolve(process.argv[2]), work = mkdtempSync(join(tmpdir(), 'rg5-')), cli = resolve('node_modules/@tauri-apps/cli/tauri.js'), key = join(work, 'key'), folder = join(work, 'kept');
const run = (...args) => execFileSync(process.execPath, [cli, 'signer', ...args], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' } });
run('generate', '--ci', '-w', key);
cpSync('dist', join(work, 'dist'), { recursive: true });
const page = join(work, 'dist/index.html'); writeFileSync(page, readFileSync(page, 'utf8').replace('<head>', '<head><meta name="game" content="99.0.0">'));
execFileSync('tar', ['-czf', 'game.tar.gz', '-C', 'dist', '.'], { cwd: work });
run('sign', '-f', key, '--app-version', '99.0.0', join(work, 'game.tar.gz'));
const good = readFileSync(join(work, 'game.tar.gz')), signature = readFileSync(join(work, 'game.tar.gz.sig'), 'utf8'), bad = Buffer.from(good); bad[bad.length >> 1] ^= 1;

let about = null, file = good;
const web = createServer((req, res) => { if (!about) res.writeHead(404).end(); else res.end(req.url === '/game.json' ? JSON.stringify(about) : file); }); await new Promise((r) => web.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${web.address().port}`, publish = (version, app) => ({ version, app, platforms: { game: { url: `${url}/game.tar.gz`, signature } } });
const app = () => new Promise((done) => {
  let out = ''; const p = spawn(exe, { env: { ...process.env, RG5_GAME_ENDPOINT: `${url}/game.json`, RG5_GAME_KEY: readFileSync(`${key}.pub`, 'utf8'), RG5_GAME_FOLDER: folder } }), late = setTimeout(() => p.kill(), 60000);
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); p.on('close', () => { clearTimeout(late); done(out); });
});
let failed = 0;
const expect = async (what, game, loads) => { if (process.env.ONLY && !what.includes(process.env.ONLY)) return; const out = await app(), ok = out.includes(`game: ${game}, page loads: ${loads}, script ran: true`); if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok || process.env.VERBOSE) console.log(out); };

await expect('nothing published: the built-in game', 'built-in', 1);
about = publish('99.0.0', '999.0.0'); await expect('a game that needs a newer app is left alone', 'built-in', 1);
about = publish('100.0.0', '0.0.1'); await expect('a game signed as another version is refused', 'built-in', 1);
about = publish('99.0.0', '0.0.1'); file = bad; await expect('a changed download is refused', 'built-in', 1);
file = good; await expect('a new game is fetched and used without a restart', '99.0.0', 2);
about = null; await expect('it is still there on the next start, without internet', '99.0.0', 1);
writeFileSync(join(folder, 'game.tar.gz'), bad); await expect('changed files on the disk are refused', 'built-in', 1);
web.close(); rmSync(work, { recursive: true, force: true }); console.log(failed ? 'UPDATE CHECK FAILED' : 'UPDATE CHECK OK'); process.exit(failed ? 1 : 0);
