// Checks on Windows that an installed app replaces itself: installs the check build (version 0.0.1), which presses the button and
// takes the update, and then expects the new installer's version to be installed and running.
// Usage: node tests/app-update-check.mjs <installer of the check build> <new installer>. It leaves the new app installed.
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { sendSlowly } from './send-slowly.mjs';

const [old, fresh] = process.argv.slice(2).map((f) => resolve(f)), { version } = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8'));
const work = mkdtempSync(join(tmpdir(), 'rg5-')), key = join(work, 'key'), setup = join(work, 'setup.exe'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const sign = (...args) => execFileSync(process.execPath, [resolve('node_modules/@tauri-apps/cli/tauri.js'), 'signer', ...args], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' } });
copyFileSync(fresh, setup); sign('generate', '--ci', '-w', key); sign('sign', '-f', key, '--app-version', version, setup);
const file = readFileSync(setup), about = { version, platforms: { 'windows-x86_64': { url: 'http://127.0.0.1:47610/setup.exe', signature: readFileSync(`${setup}.sig`, 'utf8') } } };

let asked = 0; // nothing new for the look at the start and the first press
const web = createServer((req, res) => {
  if (req.url === '/setup.exe') { res.writeHead(200, { 'content-length': file.length }); sendSlowly(res, file); } else if (req.url === '/latest.json' && ++asked > 2) res.end(JSON.stringify(about)); else res.writeHead(204).end();
}); await new Promise((r) => web.listen(47610, '127.0.0.1', r));

const ps = (command) => { try { return execFileSync('powershell', ['-NoProfile', '-Command', command], { encoding: 'utf8' }).trim(); } catch { return ''; } };
const installed = () => ps("(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Mafia RG5').DisplayVersion"), exe = join(process.env.LOCALAPPDATA, 'Mafia RG5', 'mafia-rg5.exe');
execFileSync(old, ['/S']); console.log(`installed: ${installed()}`); if (installed() !== '0.0.1') throw new Error('the old app did not install');
const app = spawn(exe, { env: { ...process.env, RG5_PRESS_BUTTON: '1', RG5_GAME_ENDPOINT: 'http://127.0.0.1:47610/game.json', RG5_GAME_KEY: readFileSync(`${key}.pub`, 'utf8'), RG5_GAME_FOLDER: join(work, 'kept') } });
for (const out of [app.stdout, app.stderr]) out.on('data', (d) => process.stdout.write(d));
const running = () => ps("(Get-Process mafia-rg5 -ErrorAction SilentlyContinue | Where-Object Id -ne " + app.pid + ").Path");
let ok = false; for (const end = Date.now() + 120000; !ok && Date.now() < end; await wait(1000)) ok = installed() === version && running().toLowerCase() === exe.toLowerCase();
console.log(`installed: ${installed()}, running: ${running() || 'nothing'}, asked ${asked} times`); console.log(ok ? 'APP UPDATE OK' : 'APP UPDATE FAILED');
process.exit(ok ? 0 : 1);
