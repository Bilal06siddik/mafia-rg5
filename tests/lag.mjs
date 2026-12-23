// Simulated internet lag: a TCP proxy delays and stalls traffic while a client runs around legally, then one tries to speed-hack.
// Usage: start `npm run server`, then `node tests/lag.mjs`
import net from 'node:net'; import { io } from 'socket.io-client';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let stallUntil = 0; const stall = setInterval(() => { if (Math.random() < .25) stallUntil = Date.now() + 250 + Math.random() * 500; }, 1000);
// TCP never reorders, so data waits in one queue and leaves in the order it arrived.
const pipe = (a, b) => { const q = []; a.on('data', (d) => q.push([Date.now() + 70 + Math.random() * 60, d])); const t = setInterval(() => { while (q.length && Date.now() >= q[0][0] && Date.now() >= stallUntil) { const d = q.shift()[1]; if (b.writable) b.write(d); } }, 4); a.on('close', () => { clearInterval(t); b.destroy(); }); a.on('error', () => {}); };
const proxy = net.createServer((c) => { const s = net.connect(Number(process.env.PORT) || 3001, '127.0.0.1'); pipe(c, s); pipe(s, c); }).listen(Number(process.env.PROXY) || 3999);
const s = io(`http://127.0.0.1:${process.env.PROXY || 3999}`, { transports: ['websocket'] }); await new Promise((r) => s.on('connect', r)); let fixes = 0; s.on('positionCorrection', () => fixes++);
await new Promise((r) => s.emit('createRoom', { name: 'Lag', resumeToken: 'lag-test-token-1234567890-' + Math.random() }, r));
let a = Math.PI / 2, sent = 0; await wait(500); 
const start = await new Promise((r) => { s.once('roomUpdated', (x) => r(x.players[0].position)); s.emit('setReady', true); }); let p = { ...start };
for (let t = 0; t < 370; t++) { a += .06; const r0 = Math.hypot(p.x, p.z); let q = { x: p.x + Math.sin(a) * .42, z: p.z + Math.cos(a) * .42 }; if (Math.hypot(q.x, q.z) < 4 || Math.hypot(q.x, q.z) > 17) { const g = Math.atan2(p.x, p.z) + .4 / r0; q = { x: Math.sin(g) * r0, z: Math.cos(g) * r0 }; } p = q; s.emit('playerMove', { position: { ...p, y: 0 }, yaw: 0, moving: true, sprinting: true }); sent++; await wait(65); }
await wait(1500); console.log(`${fixes === 0 ? 'PASS' : 'FAIL'}  honest player with lag: ${sent} updates, ${fixes} corrections`);
fixes = 0; for (let t = 0; t < 150; t++) { const r = Math.hypot(p.x, p.z), g = Math.atan2(p.x, p.z) + 1.3 / r; p = { x: Math.sin(g) * r, z: Math.cos(g) * r }; s.emit('playerMove', { position: { ...p, y: 0 }, yaw: 0, moving: true, sprinting: true }); await wait(65); }
await wait(1500); console.log(`${fixes > 5 ? 'PASS' : 'FAIL'}  speed hack at three times running speed: ${fixes} corrections`); clearInterval(stall); process.exit();
