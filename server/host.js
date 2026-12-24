import { createServer } from 'node:http';
import { createReadStream, existsSync, readFile, statSync } from 'node:fs';
import { gzip } from 'node:zlib';
import { networkInterfaces } from 'node:os';
import { join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { createGame } from './game.js';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
export const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', glb: 'model/gltf-binary', gltf: 'model/gltf+json', bin: 'application/octet-stream', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', woff2: 'font/woff2', woff: 'font/woff', json: 'application/json', ico: 'image/x-icon' };

/** This computer's addresses on the local network, the ones friends on the same Wi-Fi can open. */
export const lanAddresses = () => Object.values(networkInterfaces()).flat().filter((n) => n?.family === 'IPv4' && !n.internal).map((n) => n.address);

/**
 * Starts the game server. It also serves the built game (npm run build) from the same port, so one address is enough to play.
 * Used by server.js (a normal server) and desktop/main.js (inside the app). Rejects if the port is taken.
 */
export async function startHost({ port = 3001, env = process.env } = {}) {
  const zipped = new Map();
  const httpServer = createServer((req, res) => {
    let path; try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    if (path === '/health') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify({ ok: true, service: 'mafia-rg5-server', rooms: rooms.size, uptime: Math.floor(process.uptime()) })); return; }
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
    const file = normalize(join(DIST, path === '/' ? 'index.html' : path));
    if (!file.startsWith(DIST) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end(existsSync(join(DIST, 'index.html')) ? 'Not found' : 'The game is not built yet. Run: npm run play'); return; }
    // Compressed once, kept in memory: about half the download. Browsers keep models for a week, so later visits are quick.
    const st = statSync(file), ext = file.split('.').pop(), tag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`, zip = ['html', 'js', 'css', 'glb', 'gltf', 'json', 'svg', 'bin'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    const head = { 'content-type': TYPES[ext] || 'application/octet-stream', etag: tag, vary: 'Accept-Encoding', 'x-content-type-options': 'nosniff', 'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : path.startsWith('/models/') ? 'public, max-age=604800' : 'no-cache' };
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, head).end(); return; }
    if (!zip) { res.writeHead(200, { ...head, 'content-length': st.size }); if (req.method === 'HEAD') res.end(); else createReadStream(file).on('error', () => res.destroy()).pipe(res); return; }
    const key = file + tag; if (!zipped.has(key)) zipped.set(key, new Promise((ok, no) => readFile(file, (e, d) => (e ? no(e) : gzip(d, { level: 6 }, (e2, z) => (e2 ? no(e2) : ok(z)))))));
    zipped.get(key).then((z) => { res.writeHead(200, { ...head, 'content-encoding': 'gzip', 'content-length': z.length }); res.end(req.method === 'HEAD' ? undefined : z); }, () => { zipped.delete(key); res.writeHead(500).end(); });
  });
  const io = new Server(httpServer, {
    cors: { origin: env.CLIENT_ORIGIN?.split(',') ?? '*', methods: ['GET', 'POST'] },
    pingInterval: 10000,
    pingTimeout: 8000,
    maxHttpBufferSize: 1e5
  });

  const { rooms, tick } = createGame(io, env);
  const clock = setInterval(tick, 100);
  try { await new Promise((ok, no) => { httpServer.once('error', no); httpServer.listen(port, '0.0.0.0', () => { httpServer.off('error', no); ok(); }); }); } catch (e) { clearInterval(clock); io.close(); throw e; }
  return { port: httpServer.address().port, rooms, built: existsSync(join(DIST, 'index.html')), close: () => { clearInterval(clock); return io.close(); } };
}
