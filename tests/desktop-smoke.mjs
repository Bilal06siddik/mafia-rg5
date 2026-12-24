// Opens the real desktop app and plays through it: host here, let a friend in over the network, then join a friend's game.
// `npm run test:app` tests the source; pass a path to test an installed app: node tests/desktop-smoke.mjs "path/to/Mafia RG5.exe"
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io } from 'socket.io-client';
import { lanAddresses, startHost } from '../server/host.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f, ms = 40000) => { const end = Date.now() + ms; for (;;) { const v = await Promise.resolve().then(f).catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`timed out waiting for ${what}`); await wait(200); } };
const debugPort = 9300 + Math.floor(Math.random() * 500), exe = process.argv[2], data = mkdtempSync(join(tmpdir(), 'rg5-app-'));
const flags = [`--remote-debugging-port=${debugPort}`, `--user-data-dir=${data}`, '--enable-unsafe-swiftshader', '--no-proxy-server', ...(process.platform === 'linux' ? ['--no-sandbox'] : [])];
const child = spawn(exe || createRequire(import.meta.url)('electron'), exe ? flags : ['.', ...flags], { stdio: 'inherit' });
let closed = false; child.on('exit', () => closed = true);
let friend, other;
try {
  const page = await until('the app window', async () => (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find((t) => t.type === 'page' && t.url.startsWith('app://rg5')));
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener('open', r)); let id = 0; const open = new Map();
  ws.addEventListener('message', ({ data: d }) => { const m = JSON.parse(d); if (m.id) open.get(m.id)?.(m); else if (m.method === 'Runtime.exceptionThrown') console.log('page error:', m.params.exceptionDetails.exception?.description); else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') console.log('page log:', m.params.entry.text, m.params.entry.url || ''); });
  const cdp = (method, params = {}) => new Promise((r) => { open.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => { const m = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description); return m.result?.result?.value; };
  const shot = async (name) => { if (process.env.SHOTS) writeFileSync(join(process.env.SHOTS, `${name}.png`), Buffer.from((await cdp('Page.captureScreenshot')).result.data, 'base64')); };
  const online = () => run("document.querySelector('#networkStatus').textContent==='Online'");
  await cdp('Runtime.enable'); await cdp('Log.enable');

  await until('the game inside the app', online);
  assert.equal(await run("typeof require + typeof process"), 'undefinedundefined', 'the page must not reach Node');
  const lan = lanAddresses(), note = await run("document.querySelector('#serverNote').textContent"); console.log('menu:', note); await shot('menu');
  await run("document.querySelector('#username').value='Host';document.querySelector('#createRoomBtn').click()");
  const code = await until('a room', () => run("(c=>/^[A-Z0-9]{6}$/.test(c)&&c)(document.querySelector('#roomCodeDisplay').textContent)"));
  const base = lan.length ? `http://${/at (\S+:\d+)\./.exec(note)[1]}` : 'http://127.0.0.1:3001';
  assert.equal((await fetch(`${base}/`)).status, 200, 'a friend can open the page in a browser');
  friend = io(base, { transports: ['websocket'] });
  const joined = await friend.timeout(5000).emitWithAck('joinRoom', { name: 'Friend', code, resumeToken: 'smoke-test-friend-token-000000' }); assert.ok(joined.ok, joined.error);
  await run("document.querySelector('#fillBotsBtn').click()");
  await until('friend and bots in the lobby', () => run("document.querySelector('#lobbyPlayers').textContent.includes('Friend')&&!document.querySelector('#playerCount').textContent.startsWith('2 ')")); await shot('lobby');
  console.log('hosted', code, 'and a friend joined at', base); friend.close(); friend = null;

  await run("document.querySelector('#leaveRoomBtn').click()");
  if (lan.length) {
    other = await startHost({ port: 0, env: {} });
    const guest = io(`http://127.0.0.1:${other.port}`, { transports: ['websocket'] }), made = await guest.timeout(5000).emitWithAck('createRoom', { name: 'Other host', resumeToken: 'smoke-test-other-token-0000000' });
    await run(`(c=>{c.value='friend';c.dispatchEvent(new Event('change'))})(document.querySelector('#serverChoice'));document.querySelector('#friendAddress').value='http://${lan[0]}:${other.port}/?room=${made.room.code}';document.querySelector('#friendConnect').click()`);
    await until("the friend's game", async () => (await run("document.querySelector('#roomCodeInput').value")) === made.room.code && online()); await shot('friend');
    await run("document.querySelector('#joinRoomBtn').click()");
    await until('the app in the friend room', () => [...other.rooms.values()][0]?.players.size === 2);
    console.log("joined a friend's game at", `${lan[0]}:${other.port}`); guest.close();
  }
  await cdp('Page.close').catch(() => {}); ws.close();
  await until('the app to close', () => closed, 15000);
  console.log('ok');
} catch (e) { console.error(e); process.exitCode = 1; } finally { friend?.close(); await other?.close(); if (!closed) child.kill(); }
process.exit();
