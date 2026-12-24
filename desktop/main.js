// The desktop app: a window with the built game (dist/), and the normal game server inside for hosting a match on this computer.
import { app, BrowserWindow, Menu, dialog, ipcMain, powerSaveBlocker, protocol, session, shell } from 'electron';
import { createSocket } from 'node:dgram';
import { readFile } from 'node:fs/promises';
import { join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TYPES, lanAddresses, startHost } from '../server/host.js';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
// The page has its own fixed address, so saved settings survive restarts and never mix with a website.
const ORIGIN = 'app://rg5';
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self' data: blob: http: https: ws: wss:; object-src 'none'; base-uri 'none'; frame-src 'none'";
const ALLOWED = new Set(['pointerLock', 'fullscreen', 'clipboard-sanitized-write', 'local-network', 'local-network-access', 'loopback-network']);

let win = null, hosting = null, awake = null;
const fromGame = (event) => event.senderFrame?.url.startsWith(`${ORIGIN}/`);
const friendsHere = async () => { const h = await hosting?.catch(() => null); return h ? [...h.rooms.values()].reduce((n, room) => n + Math.max(0, [...room.players.values()].filter((p) => !p.isBot && p.connected).length - 1), 0) : 0; };

/** The address friends should use: the one this computer reaches other networks from, before virtual adapters. Nothing is sent. */
const mainAddress = () => new Promise((done) => { const s = createSocket('udp4'), end = (v) => { s.close(); done(v); }; s.once('error', () => end(null)); s.connect(53, '192.0.2.1', () => end(s.address().address)); });

function host() {
  hosting ??= startHost({ env: {} }).catch((e) => { if (e.code !== 'EADDRINUSE' && e.code !== 'EACCES') throw e; return startHost({ port: 0, env: {} }); });
  hosting.then(() => { awake ??= powerSaveBlocker.start('prevent-app-suspension'); }, () => { hosting = null; });
  return hosting;
}
async function stopHosting() {
  const h = await hosting?.catch(() => null); if (!h || h.rooms.size) return; // someone is still playing: keep it until the app closes
  hosting = null; if (awake !== null) { powerSaveBlocker.stop(awake); awake = null; } await h.close();
}

async function servePage(request) {
  const path = decodeURIComponent(new URL(request.url).pathname), file = normalize(join(DIST, path === '/' ? 'index.html' : path));
  if (!file.startsWith(DIST)) return new Response('Not found', { status: 404 });
  try { return new Response(await readFile(file), { headers: { 'content-type': TYPES[file.split('.').pop()] || 'application/octet-stream', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff' } }); } catch { return new Response('Not found', { status: 404 }); }
}

function createWindow() {
  win = new BrowserWindow({ width: 1280, height: 800, minWidth: 900, minHeight: 600, show: false, backgroundColor: '#1d2233', title: 'Mafia RG5', webPreferences: { preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false } });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (event, url) => { if (!url.startsWith(`${ORIGIN}/`)) event.preventDefault(); });
  win.webContents.on('before-input-event', (event, input) => { if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); event.preventDefault(); } });
  let sure = false;
  win.on('close', (event) => {
    if (sure || !hosting) return; event.preventDefault();
    friendsHere().then(async (n) => {
      if (n) { const { response } = await dialog.showMessageBox(win, { type: 'warning', buttons: ['Keep playing', 'Close the game'], defaultId: 0, cancelId: 0, message: 'Close the game for everyone?', detail: `The match runs on this computer. ${n === 1 ? '1 friend is' : `${n} friends are`} connected and will be disconnected.` }); if (response !== 1) return; }
      sure = true; win.close();
    });
  });
  win.loadURL(`${ORIGIN}/`);
}

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win?.isMinimized()) win.restore(); win?.focus(); });
  app.on('window-all-closed', () => app.quit());
  ipcMain.handle('host', async (event) => {
    if (!fromGame(event)) throw new Error('not allowed');
    const { port } = await host(), main = await mainAddress(), all = lanAddresses().filter((a) => !a.startsWith('169.254.'));
    return { port, addresses: all.sort((a, b) => (b === main) - (a === main)) };
  });
  ipcMain.on('stop-hosting', (event) => { if (fromGame(event)) stopHosting(); });
  app.whenReady().then(() => {
    protocol.handle('app', servePage);
    session.defaultSession.setPermissionRequestHandler((_, permission, done) => done(ALLOWED.has(permission)));
    session.defaultSession.setPermissionCheckHandler((_, permission) => ALLOWED.has(permission));
    // Windows shows no menu bar. macOS always has one, and needs it for Cmd+Q and copy and paste.
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { label: 'View', submenu: [{ role: 'togglefullscreen' }] }]) : null);
    createWindow();
  });
}
