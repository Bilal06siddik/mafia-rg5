import { createServer } from 'node:http';
import { createReadStream, existsSync, readdirSync, mkdirSync, readFile, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { gzip } from 'node:zlib';
import { hostname, networkInterfaces } from 'node:os';
import { createHash } from 'node:crypto';
import { join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { createGame } from './server/game.js';

// Serves the built game (npm run build) from the same port as the multiplayer server, so one address is enough to play.
const DIST = fileURLToPath(new URL('./dist/', import.meta.url));
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', glb: 'model/gltf-binary', gltf: 'model/gltf+json', bin: 'application/octet-stream', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', woff2: 'font/woff2', woff: 'font/woff', json: 'application/json', ico: 'image/x-icon', mp3: 'audio/mpeg' };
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
  cors: { origin: process.env.CLIENT_ORIGIN?.split(',') ?? '*', methods: ['GET', 'POST'] },
  pingInterval: 10000,
  pingTimeout: 8000,
  maxHttpBufferSize: 1e5
});

// The group's record book: one file for each computer that hosts, all in data/records. The folder is shared through GitHub; two computers never write the same file.
// A broken or read-only file never stops a match: the records then last until the server closes.
const BOOKS = process.env.RECORDS_DIR || (process.env.NODE_ENV === 'test' ? '' : fileURLToPath(new URL('./data/records/', import.meta.url)));
const MINE = `${createHash('sha256').update(process.env.RECORDS_HOST || hostname()).digest('hex').slice(0, 8)}.json`; // the same after every restart, without telling the computer's name
const RECORDS = !BOOKS ? null : {
  read(file) { try { return JSON.parse(readFileSync(file, 'utf8')); } catch (e) { console.error(`The records in ${file} could not be read and are left out.`, e.message); return null; } },
  load() {
    const names = existsSync(BOOKS) ? readdirSync(BOOKS).filter((f) => f.endsWith('.json')) : [], old = join(BOOKS, '..', 'records.json'); let mine = null;
    if (names.includes(MINE)) { mine = this.read(join(BOOKS, MINE)); if (!mine) try { renameSync(join(BOOKS, MINE), join(BOOKS, `${MINE}.broken`)); } catch { /* nothing more to do */ } } else if (existsSync(old)) mine = this.read(old); // from version 0.25
    return { mine, others: names.filter((f) => f !== MINE).map((f) => this.read(join(BOOKS, f))) };
  },
  save(data) { try { mkdirSync(BOOKS, { recursive: true }); const file = join(BOOKS, MINE), lines = data.players.map((p) => JSON.stringify(p)).join(',\n'); writeFileSync(`${file}.new`, `{"players":[\n${lines}\n]}\n`); renameSync(`${file}.new`, file); } catch (e) { console.error('The group records could not be saved.', e.message); } }
};
const { rooms, tick } = createGame(io, { ...process.env, RECORDS });
setInterval(tick, 100);

const port = Number(process.env.PORT) || 3001;
httpServer.listen(port, '0.0.0.0', () => {
  console.log(`MAFIA RG5 multiplayer server listening on 0.0.0.0:${port}`);
  if (!existsSync(join(DIST, 'index.html'))) return;
  console.log(`\n  On this PC:        http://localhost:${port}`);
  for (const list of Object.values(networkInterfaces())) for (const n of list || []) if (n.family === 'IPv4' && !n.internal) console.log(`  Same Wi-Fi/LAN:    http://${n.address}:${port}`);
});
