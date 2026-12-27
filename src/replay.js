// The night replay after a match: the village from above, everyone's real steps, and what they did. The server records it (shared/replay.js).
import { BED, DOORWAY, FURNITURE, HOUSE, SEAT_R, TABLE_R, houseOrigin, seatCountFor, toWorld, wellSpot } from '../shared/world.js';
import { TICKS, placeAt, tighten } from '../shared/replay.js';
import { ROLE_COLOR, ROLE_ICON, portrait } from './ui.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const SPEEDS = [['1×', 2.5], ['2×', 5], ['4×', 10]], ROLE = { MAFIA: 'Mafia', DOCTOR: 'Doctor', DETECTIVE: 'Detective', BODYGUARD: 'Bodyguard' };
let socket, done = () => {}, result = null, nights = [], night = null, at = 0, playing = false, speed = 5, last = 0, frame = 0, rest = 0, ground = null, view = 31, people = new Map(), lines = [], asked = 0;
const SIZE = 900, px = (m) => SIZE / 2 + m * SIZE / 2 / view;                 // metres to canvas pixels: x to the right, z down
const player = (id) => result.players.find((p) => p.id === id), name = (id) => player(id)?.name || 'Someone', role = (id) => player(id)?.role, color = (id) => ROLE_COLOR[role(id)] || '#8fa3c9';
const and = (names) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

export const replayOpen = () => !$('#replay').classList.contains('hidden');
export function initReplay(s, onClose) {
  socket = s; done = onClose; $('#replayClose').onclick = () => { closeReplay(); done(); };
  $('#replayPlay').onclick = () => { if (at >= (night?.end || 0)) at = 0; play(!playing); };
  $('#replayBar').addEventListener('input', (e) => { at = Number(e.target.value); play(false); show(); });
  for (const [label, times] of SPEEDS) { const b = el('button', times === speed ? 'on' : '', label); b.type = 'button'; b.setAttribute('aria-pressed', String(times === speed)); b.onclick = () => { speed = times; for (const o of $('#replaySpeed').children) { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', String(o === b)); } }; $('#replaySpeed').append(b); }
}
export function closeReplay() { asked++; play(false); $('#replay').classList.add('hidden'); }
/** `r`: the results of the match, with `replay`: the rounds that were recorded. */
export async function openReplay(r) {
  const mine = ++asked; result = r; nights = []; night = null; $('#replayTabs').replaceChildren(); $('#replayLog').replaceChildren(); $('#replayPeople').replaceChildren(); $('#replayBig').textContent = 'Loading the nights…'; $('#replayMap').getContext('2d').clearRect(0, 0, SIZE, SIZE);
  $('#replay').classList.remove('hidden'); if (document.pointerLockElement) document.exitPointerLock();
  for (const round of r.replay) { const n = await new Promise((ok) => socket.timeout(8000).emit('nightReplay', { round }, (err, d) => ok(err ? null : d))); if (mine !== asked) return; if (n) nights.push(tighten(n)); }
  if (!nights.length) { $('#replayBig').textContent = 'The nights are no longer available.'; return; }
  for (const n of nights) {
    const killed = n.marks.some((m) => m.k === 'KILL'), saved = !killed && n.marks.some((m) => m.k === 'SAVED');
    const b = el('button', '', `Night ${n.round}${killed ? ' ☠️' : saved ? ' ✨' : ''}`); b.type = 'button'; b.setAttribute('role', 'tab'); b.onclick = () => start(n); $('#replayTabs').append(b);
  }
  start(nights[0]);
}
function start(n) {
  night = n; at = 0; rest = 0; [...$('#replayTabs').children].forEach((b, i) => { b.classList.toggle('on', nights[i] === n); b.setAttribute('aria-selected', String(nights[i] === n)); });
  view = HOUSE.ring + 6.5; for (const p of Object.values(n.paths)) for (let i = 0; i < p.length; i += 3) view = Math.max(view, Math.abs(p[i + 1]) / 10 + 2, Math.abs(p[i + 2]) / 10 + 2);
  ground = drawGround(n); people = new Map(); $('#replayPeople').replaceChildren(...Object.keys(n.homes).map((id) => { const w = el('div', 'rp-who'), tag = el('span', '', name(id)); w.style.setProperty('--role', color(id)); w.append(portrait(player(id) || { name: name(id) }), tag); people.set(id, w); return w; }));
  lines = n.marks.map((m) => [m, tell(m)]).filter(([, text]) => text).map(([m, text]) => { const b = el('button', m.k === 'KILL' ? 'kill' : m.k === 'TURN' ? 'turn' : '', text); b.type = 'button'; b.style.setProperty('--role', ROLE_COLOR[m.role] || '#8fa3c9'); b.onclick = () => { at = Math.max(0, m.t - 6); rest = 0; play(true); }; return { t: m.t, b }; });
  $('#replayLog').replaceChildren(...lines.map((l) => l.b)); $('#replayBar').max = n.end; play(true);
}
function tell(m) {
  if (m.k === 'TURN') return `${ROLE_ICON[m.role]} ${ROLE[m.role]}: ${and(m.ids.map(name))}`;
  if (m.k === 'KILL') return `☠️ ${name(m.to)} is killed`;
  if (m.k === 'SAVED') return `✨ ${name(m.to)} is attacked, but saved by the ${and(m.by.map((r) => ROLE[r]))}`;
  if (m.k !== 'PICK') return '';
  const self = m.id === m.to; return m.role === 'MAFIA' ? `${name(m.id)} picks ${name(m.to)}` : m.role === 'DETECTIVE' ? `${name(m.id)} checks ${name(m.to)}: ${m.mafia ? 'Mafia!' : 'not Mafia'}` : `${name(m.id)} protects ${self ? 'themselves' : name(m.to)}`;
}
function morning() {
  const kill = night.marks.find((m) => m.k === 'KILL'), vote = result.story?.find((s) => s.kind === 'vote' && s.round === night.round);
  return `${kill ? `${name(kill.to)} never woke up.` : 'Everyone woke up.'}${vote ? vote.out ? ` The village voted out ${vote.out}.` : ' Nobody was voted out.' : ''}`;
}
function play(on) { playing = on && Boolean(night); const b = $('#replayPlay'); b.textContent = playing ? '⏸ Pause' : '▶ Play'; cancelAnimationFrame(frame); last = performance.now(); if (playing) frame = requestAnimationFrame(tick); }
function tick(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  if (at < night.end) { const big = night.marks.some((m) => ['KILL', 'SAVED'].includes(m.k) && at > m.t - 8 && at < m.t + 16); at = Math.min(night.end, at + dt * TICKS * (big ? Math.min(speed, 1) : speed)); rest = 0; } // the attack itself plays in real time
  else if ((rest += dt) > 3.2) { const next = nights[nights.indexOf(night) + 1]; if (next) { start(next); return; } play(false); }
  show(); if (playing) frame = requestAnimationFrame(tick);
}

// ---- drawing -------------------------------------------------------------------------------
function drawGround(n) {
  const cv = document.createElement('canvas'); cv.width = cv.height = SIZE; const c = cv.getContext('2d'), k = SIZE / 2 / view, disc = (x, z, r, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(px(x), px(z), r * k, 0, 7); c.fill(); };
  const g = c.createRadialGradient(SIZE / 2, SIZE / 2, 0, SIZE / 2, SIZE / 2, SIZE * .7); g.addColorStop(0, '#2c4a48'); g.addColorStop(1, '#131f33'); c.fillStyle = g; c.fillRect(0, 0, SIZE, SIZE);
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) disc((rnd() - .5) * 2 * view, (rnd() - .5) * 2 * view, .12 + rnd() * .2, '#ffffff0d');
  c.strokeStyle = '#59606e'; c.lineWidth = 2.2 * k; c.lineCap = 'round'; for (let i = 1; i <= n.houses; i++) { const d = toWorld(i, n.houses, 0, HOUSE.D / 2 + .6); c.beginPath(); c.moveTo(px(0), px(0)); c.lineTo(px(d.x), px(d.z)); c.stroke(); }
  disc(0, 0, 7, '#59606e'); disc(0, 0, 6.6, '#666d7c');
  const seats = seatCountFor(n.houses); for (let i = 0; i < seats; i++) { const a = i * Math.PI * 2 / seats; disc(Math.sin(a) * SEAT_R, Math.cos(a) * SEAT_R, .36, '#6e4a33'); } disc(0, 0, TABLE_R, '#4e3323'); disc(0, 0, TABLE_R - .25, '#7d5438');
  const w = wellSpot(n.houses); disc(w.x, w.z, 1.2, '#8b919c'); disc(w.x, w.z, .8, '#16314f');
  for (let i = 0; i < 90; i++) { const a = rnd() * 7, r = HOUSE.ring + 7.5 + rnd() * 14, x = Math.sin(a) * r, z = Math.cos(a) * r, s = 1 + rnd() * 1.1; disc(x + .3, z + .3, s, '#0007'); disc(x, z, s, '#1c3d35'); disc(x - s * .2, z - s * .2, s * .6, '#26503f'); }
  for (let i = 1; i <= n.houses; i++) {
    const lived = Object.values(n.homes).includes(i); inHouse(c, i, n.houses, () => {
      c.fillStyle = '#0006'; c.fillRect(-3.1 * k, -3.1 * k, 6.5 * k, 6.5 * k); c.fillStyle = lived ? '#7a5a41' : '#3a3a44'; c.fillRect(-3 * k, -3 * k, 6 * k, 6 * k);
      for (const f of FURNITURE.slice(1)) { c.fillStyle = '#0003'; c.fillRect((f.x - f.w / 2) * k, (f.z - f.d / 2) * k, f.w * k, f.d * k); }
      c.fillStyle = lived ? '#e9e2d0' : '#5a5a63'; c.fillRect((BED.x - BED.w / 2) * k, (BED.z - BED.d / 2) * k, BED.w * k, BED.d * k); c.fillStyle = lived ? '#4f74b8' : '#474a57'; c.fillRect((BED.x - BED.w / 2) * k, (BED.z - .4) * k, BED.w * k, (BED.d / 2 + .4) * k);
      c.strokeStyle = lived ? '#d8b98c' : '#62626d'; c.lineWidth = .36 * k; c.lineCap = 'butt'; const s = 2.85 * k, d = DOORWAY.width / 2 * k; c.beginPath(); c.moveTo(d, s); c.lineTo(s, s); c.lineTo(s, -s); c.lineTo(-s, -s); c.lineTo(-s, s); c.lineTo(-d, s); c.stroke();
    });
  }
  return cv;
}
// Canvas y is the world's z, so a house turned by `angle` around the world's y is turned the other way on the map.
function inHouse(c, i, n, f) { const h = houseOrigin(i, n); c.save(); c.translate(px(h.x), px(h.z)); c.rotate(-h.angle); f(); c.restore(); }
function show() {
  const c = $('#replayMap').getContext('2d'), n = night, k = SIZE / 2 / view, calm = document.body.classList.contains('reduce-motion'), bed = (id) => toWorld(n.homes[id], n.houses, BED.x, BED.z), past = n.marks.filter((m) => m.t <= at), open = {}, dead = past.find((m) => m.k === 'KILL')?.to;
  c.drawImage(ground, 0, 0); for (const m of past) if (m.k === 'DOOR') open[m.h] = m.open;
  for (let i = 1; i <= n.houses; i++) inHouse(c, i, n.houses, () => { const w = DOORWAY.width * k; c.translate(-w / 2, DOORWAY.z * k); if (open[i]) { c.rotate(Math.PI / 2); c.fillStyle = '#ffd98a'; } else c.fillStyle = '#5b3a22'; c.fillRect(0, -.12 * k, w, .24 * k); });
  // trails, in the colour of the role
  c.lineCap = c.lineJoin = 'round'; for (const [id, p] of Object.entries(n.paths)) { c.beginPath(); let pen = false; for (let i = 0; i < p.length && p[i] <= at; i += 3) { const leap = i && p[i] === p[i - 3]; if (!i || leap) c.moveTo(px(p[i + 1] / 10), px(p[i + 2] / 10)); else c.lineTo(px(p[i + 1] / 10), px(p[i + 2] / 10)); pen = true; } if (pen && p.at(-3) > at) { const w = placeAt(p, at); if (w) c.lineTo(px(w.x), px(w.z)); } c.strokeStyle = '#0008'; c.lineWidth = 8; c.stroke(); c.strokeStyle = color(id); c.lineWidth = 4.5; c.stroke(); }
  // what they did: a line to whom it was about, and rings
  for (const m of past) {
    const age = at - m.t, ring = (id, col, most) => { const b = bed(id), r = calm ? 1 : Math.min(1, age / 24); c.strokeStyle = col; c.globalAlpha = calm ? .8 : 1 - r; c.lineWidth = 7; c.beginPath(); c.arc(px(b.x), px(b.z), (1 + r * most) * k, 0, 7); c.stroke(); c.globalAlpha = 1; };
    if (m.k === 'PICK' && age < 40 && m.id !== m.to) { const from = placeAt(n.paths[m.id], at) || bed(m.id), b = bed(m.to); c.strokeStyle = ROLE_COLOR[m.role]; c.globalAlpha = 1 - age / 40; c.lineWidth = 4; c.setLineDash([10, 9]); c.beginPath(); c.moveTo(px(from.x), px(from.z)); c.lineTo(px(b.x), px(b.z)); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; ring(m.to, ROLE_COLOR[m.role], 2); }
    if (m.k === 'KILL' && age < 40) ring(m.to, '#ff4438', 9); if (m.k === 'SAVED' && age < 40) ring(m.to, '#ffe27a', 6);
  }
  const turn = past.findLast((m) => m.k === 'TURN');
  for (const [id, w] of people) { const p = placeAt(n.paths[id], at) || bed(id), b = bed(id), home = Math.hypot(p.x - b.x, p.z - b.z) < .3; w.style.left = `${px(p.x) / SIZE * 100}%`; w.style.top = `${px(p.z) / SIZE * 100}%`; w.classList.toggle('dead', id === dead); w.classList.toggle('asleep', home && id !== dead); w.classList.toggle('up', !home || Boolean(turn?.ids.includes(id))); }
  const now = lines.findLast((l) => l.t <= at); for (const l of lines) { l.b.classList.toggle('later', l.t > at); if (l.b.classList.toggle('now', l === now) && playing && $('#replayLog').dataset.at !== String(l.t)) { $('#replayLog').dataset.at = l.t; l.b.scrollIntoView({ block: 'nearest' }); } }
  const text = at >= n.end ? morning() : now && at - now.t < 34 ? now.b.textContent : at < 20 && !now ? `Night ${n.round}` : ''; if ($('#replayBig').textContent !== text) $('#replayBig').textContent = text; $('#replayBar').value = at;
}
