// Checks game updates in the real desktop app: a signed new game is fetched, used and kept; anything else is refused.
// Usage: node tests/update-check.mjs <app built with `VITE_CHECK=1 npx tauri build --debug --features check --config tests/check.conf.json`>
import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { sendSlowly } from './send-slowly.mjs';

const exe = resolve(process.argv[2]), work = mkdtempSync(join(tmpdir(), 'rg5-')), cli = resolve('node_modules/@tauri-apps/cli/tauri.js'), key = join(work, 'key'), folder = join(work, 'kept');
const run = (...args) => execFileSync(process.execPath, [cli, 'signer', ...args], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' } });
run('generate', '--ci', '-w', key);
cpSync('dist', join(work, 'dist'), { recursive: true });
const page = join(work, 'dist/index.html'); writeFileSync(page, readFileSync(page, 'utf8').replace('<head>', '<head><meta name="game" content="99.0.0">'));
execFileSync('tar', ['-czf', 'game.tar.gz', '-C', 'dist', '.'], { cwd: work });
run('sign', '-f', key, '--app-version', '99.0.0', join(work, 'game.tar.gz'));
const good = readFileSync(join(work, 'game.tar.gz')), signature = readFileSync(join(work, 'game.tar.gz.sig'), 'utf8'), bad = Buffer.from(good); bad[bad.length >> 1] ^= 1;

// The small download, with one sound that is new and everything else of that kind from the app.
const sound = readdirSync(join(work, 'dist/sounds'), { recursive: true }).map(String).find((f) => f.endsWith('.mp3')); appendFileSync(join(work, 'dist/sounds', sound), 'new');
const small = (built, name) => { const out = join(work, name); execFileSync(process.execPath, ['tools/small-game.mjs', join(work, 'dist'), built, out], { stdio: 'inherit' }); run('sign', '-f', key, '--app-version', '99.0.0', out); return { file: readFileSync(out), signature: readFileSync(`${out}.sig`, 'utf8') }; };
const little = small('dist', 'little.tar.gz'), wrong = small(join(work, 'dist'), 'wrong.tar.gz'); // wrong: expects the new sound in the app, which has the old one
let extra = null; const served = [];

let about = null, file = good, asked = 0, slow = false, hideFor = 0; // hideFor: how many times to answer "nothing new" first
const web = createServer((req, res) => {
  if (process.env.VERBOSE) { const at = Date.now(); console.log(`     asked for ${req.url}`); res.on('close', () => console.log(`     ${req.url} took ${Date.now() - at} ms, complete: ${res.writableFinished}`)); }
  if (req.url === '/latest.json' || (req.url === '/game.json' && asked++ < hideFor)) return res.writeHead(204).end();
  if (!about) return res.writeHead(404).end(); if (req.url === '/game.json') return res.end(JSON.stringify(about));
  served.push(req.url); if (req.url === '/small.tar.gz') return res.end(extra.file);
  if (!slow) return res.end(file); res.writeHead(200, { 'content-length': file.length }); sendSlowly(res, file);
}); await new Promise((r) => web.listen(47610, '127.0.0.1', r));
const url = 'http://127.0.0.1:47610', publish = (version, app) => ({ version, app, platforms: { game: { url: `${url}/game.tar.gz`, signature } } });
const app = (extra) => new Promise((done) => {
  let out = ''; const p = spawn(exe, { env: { ...process.env, RG5_GAME_ENDPOINT: `${url}/game.json`, RG5_GAME_KEY: readFileSync(`${key}.pub`, 'utf8'), RG5_GAME_FOLDER: folder, ...extra } }), late = setTimeout(() => p.kill(), 120000);
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); p.on('close', () => { clearTimeout(late); done(out); });
});
let failed = 0;
const expect = async (what, game, loads) => { if (process.env.ONLY && !what.includes(process.env.ONLY)) return; const out = await app(), ok = out.includes(`game: ${game}, page loads: ${loads}, script ran: true`) && out.includes('errors: none'); if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok || process.env.VERBOSE) console.log(out); };

await expect('nothing published: the built-in game', 'built-in', 1);
about = publish('99.0.0', '999.0.0'); await expect('a game that needs a newer app is left alone', 'built-in', 1);
about = publish('100.0.0', '0.0.1'); await expect('a game signed as another version is refused', 'built-in', 1);
about = publish('99.0.0', '0.0.1'); file = bad; await expect('a changed download is refused', 'built-in', 1);
file = good; await expect('a new game is fetched and used without a restart', '99.0.0', 2);
about = null; await expect('it is still there on the next start, without internet', '99.0.0', 1);
mkdirSync(folder, { recursive: true }); writeFileSync(join(folder, 'game.tar.gz'), bad); await expect('changed files on the disk are refused', 'built-in', 1);
rmSync(folder, { recursive: true, force: true }); about = publish('99.0.0', '0.0.1'); asked = 0; hideFor = 2; // the app and the page both look at the start
await expect('an open app finds a new game by itself', '99.0.0', 2);
rmSync(folder, { recursive: true, force: true }); asked = 0; hideFor = 3; slow = true; // the same two, and the first press
{ const out = await app({ RG5_PRESS_BUTTON: '1' }), ok = out.includes('BUTTON OK'); if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} the button finds a new game and the bar follows the download`); console.log(out); }
slow = false; hideFor = 0;
const withSmall = (pack) => { rmSync(folder, { recursive: true, force: true }); extra = pack; served.length = 0; about = publish('99.0.0', '0.0.1'); about.platforms['game-small'] = { url: `${url}/small.tar.gz`, signature: pack.signature }; };
const downloads = (what, ...urls) => { const ok = served.join() === urls.join(); if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${what} (${served.join(', ') || 'no downloads'})`); };
withSmall(little); await expect('the small download is enough', '99.0.0', 2); downloads('nothing else is downloaded', '/small.tar.gz');
about = null; await expect('it is still there on the next start too', '99.0.0', 1);
withSmall(wrong); await expect('a small download that does not fit the app', '99.0.0', 2); downloads('the full one follows', '/small.tar.gz', '/game.tar.gz');
withSmall({ ...little, file: wrong.file }); await expect('a changed small download', '99.0.0', 2); downloads('the full one follows', '/small.tar.gz', '/game.tar.gz');
web.close(); rmSync(work, { recursive: true, force: true }); console.log(failed ? 'UPDATE CHECK FAILED' : 'UPDATE CHECK OK'); process.exit(failed ? 1 : 0);
