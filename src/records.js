// Who we are: the group's record book, the player card with badges, and the names on the title screen. The server keeps the numbers (server/records.js).
import { badgesOf, dreamPoints } from '../shared/badges.js';
import { DREAM_KINDS, DREAM_NAME } from '../shared/dreams.js';
import { pictureOf } from './avatar.js';
import { points } from './dreamboard.js';

const $ = (id) => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const BOOK_ID_KEY = 'rg5.bookId', BOOKS_KEY = 'rg5.recordBooks', MAX_SAVED_BOOKS = 24;
const bookVolume = (raw) => Array.isArray(raw?.players) ? raw.players.reduce((s, p) => s + (p?.played || 0) + (p?.goals || 0) + Object.keys(p?.dreams || {}).length + (p?.look ? 1 : 0), 0) : 0;
export function getBookId() {
  const make = () => globalThis.crypto?.randomUUID?.() || `bk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  try { let id = localStorage.getItem(BOOK_ID_KEY); if (!id) { id = make(); localStorage.setItem(BOOK_ID_KEY, id); } return id; } catch { return make(); }
}
export function readSavedBooks() {
  try { const parsed = JSON.parse(localStorage.getItem(BOOKS_KEY) || '{}'); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}; } catch { return {}; }
}
export function saveRecordBook(bookId, data) {
  if (typeof bookId !== 'string' || !Array.isArray(data?.players) || !data.players.length) return false;
  try {
    const all = readSavedBooks(), cur = all[bookId];
    const nextVol = bookVolume(data), curVol = cur ? bookVolume(cur) : -1;
    const nextAt = Number.isSafeInteger(data.updatedAt) ? data.updatedAt : 0, curAt = Number.isSafeInteger(cur?.updatedAt) ? cur.updatedAt : 0;
    if (cur && nextVol < curVol) return false;
    if (cur && nextVol === curVol && nextAt <= curAt) return false;
    all[bookId] = { updatedAt: nextAt || Date.now(), players: data.players };
    const entries = Object.entries(all);
    if (entries.length > MAX_SAVED_BOOKS) {
      entries.sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0));
      for (const [oldId] of entries.slice(MAX_SAVED_BOOKS)) delete all[oldId];
    }
    localStorage.setItem(BOOKS_KEY, JSON.stringify(all));
    return true;
  } catch { return false; }
}
function mergeSavedBooks(books) {
  if (!books || typeof books !== 'object') return false;
  let changed = false;
  for (const [bookId, data] of Object.entries(books).slice(0, MAX_SAVED_BOOKS)) if (saveRecordBook(bookId, data)) changed = true;
  return changed;
}
let socket = null, h = null, list = [], askedAt = 0; // hooks: { name(), pick(name, look), resume(), changed() }
export function syncRecords() { if (!socket?.connected) return; socket.emit('syncRecords', { books: readSavedBooks() }); }
const find = (name) => list.find((p) => p.name.toLowerCase() === String(name).trim().toLowerCase());
export const recordOf = (name) => find(name) || null;
export const badges = (name) => badgesOf(find(name), list);
const face = (look, cls = 'face') => { const i = el('i', cls); if (look) pictureOf(look, 'badge', 96, 96).then((url) => { i.style.backgroundImage = `url(${url})`; }).catch(() => {}); return i; };

/** Asks the server for the newest numbers. */
export function loadRecords(done = () => {}) { askedAt = performance.now(); socket.timeout(5000).emit('getRecords', (err, got) => { if (!err && Array.isArray(got)) { list = got; drawNames(); h.changed(); } done(Boolean(err)); }); }
export const freshRecords = () => { if (performance.now() - askedAt > 15000) loadRecords(); };

// ---- the title screen: click your name and you are ready ---------------------------------------------------------------------------
function drawNames() {
  const box = $('knownNames'), known = [...list].sort((a, b) => b.seen - a.seen).slice(0, 40); box.classList.toggle('hidden', !known.length); if (!known.length) return;
  box.replaceChildren(...known.map((p) => { const b = el('button', 'known-name'); b.type = 'button'; b.append(face(p.look), el('span', '', p.name)); if (p.played) b.append(el('small', '', `${p.won} W · ${p.lost} L`)); b.onclick = () => { h.pick(p.name, p.look); mark(); }; return b; })); mark();
}
export function mark() { const name = h.name().trim().toLowerCase(); document.querySelectorAll('.known-name').forEach((b) => b.classList.toggle('on', b.querySelector('span').textContent.toLowerCase() === name)); }

// ---- the table ---------------------------------------------------------------------------------------------------------------------
export const recordsOpen = () => !$('recordsPanel').classList.contains('hidden');
export function closeRecords() { $('recordsPanel').classList.add('hidden'); h.resume(); }
function open() { if (document.pointerLockElement) document.exitPointerLock(); $('recordsPanel').classList.remove('hidden'); $('recordsBody').replaceChildren(el('p', 'j-empty', 'Loading…')); }
function openTable() {
  open(); $('recordsTitle').textContent = 'Group records'; $('recordsHelp').classList.remove('hidden');
  loadRecords((failed) => {
    const body = $('recordsBody'); if (failed) { body.replaceChildren(el('p', 'j-empty', 'The server did not answer. Try again.')); return; } if (!list.length) { body.replaceChildren(el('p', 'j-empty', 'Nobody is in the book yet. Finish a match with at least two real players.')); return; }
    const t = el('table', 'r-table records'), head = el('tr', 'cap'); for (const x of ['', 'Player', 'Matches', 'Wins', 'Losses', 'Best player', 'Mafia wins', 'Dreams', 'Goals']) head.append(el('td', '', x)); t.append(head);
    list.forEach((p, i) => { const r = el('tr', `open-why${find(h.name()) === p ? ' me' : ''}`), who = el('td', 'who'); who.append(face(p.look), document.createTextNode(p.name)); r.append(el('td', '', ['🥇', '🥈', '🥉'][i] || i + 1), who); for (const x of [p.played || '–', p.played ? `${p.won} (${Math.round(p.won / p.played * 100)}%)` : '–', p.lost || '–', p.best || '–', p.mafia ? `${p.mafiaWon} of ${p.mafia}` : '–', dreamPoints(p) ? points(dreamPoints(p)) : '–', p.goals || '–']) r.append(el('td', '', x)); r.onclick = () => openCard(p.name); t.append(r); }); body.replaceChildren(t);
  });
}
/** Everything about one player. `look` is what they wear right now. */
export function openCard(name, look = null) {
  open(); $('recordsTitle').textContent = name; $('recordsHelp').classList.add('hidden');
  const show = () => {
    const p = find(name), body = $('recordsBody'), top = el('div', 'pc-top'), stats = el('div', 'pc-stats'), wear = look || p?.look; const pic = el('i', 'pc-face'); if (wear) pictureOf(wear, 'body', 200, 250).then((url) => { pic.style.backgroundImage = `url(${url})`; }).catch(() => {}); top.append(pic, stats);
    if (!p) { stats.append(el('p', 'j-empty', 'No matches in the book yet.')); body.replaceChildren(top); return; }
    for (const [n, label] of [[p.played, 'Matches'], [p.won, 'Wins'], [p.lost, 'Losses'], [p.played ? `${Math.round(p.won / p.played * 100)}%` : '–', 'Win rate'], [p.best, 'Best player'], [`${p.mafiaWon}/${p.mafia}`, 'Mafia wins'], [p.survived, 'Survived'], [p.goals, 'Goals']]) { const s = el('div'); s.append(el('b', '', n), el('span', '', label)); stats.append(s); }
    const got = badgesOf(p, list), row = el('div', 'pc-badges'); for (const b of got) { const s = el('div'); s.append(el('i', '', b.icon), el('b', '', b.name), el('small', '', b.why)); row.append(s); } if (!got.length) row.append(el('p', 'j-empty', 'No badges yet.'));
    const dreams = DREAM_KINDS.filter((k) => p.dreams[k]).sort((a, b) => p.dreams[b] - p.dreams[a]).slice(0, 5), parts = [top, el('h3', '', 'Badges'), row]; if (dreams.length) { const t = el('table', 'r-table'); for (const k of dreams) { const r = el('tr'); r.append(el('td', '', list.every((q) => (q.dreams[k] || 0) <= p.dreams[k]) ? '👑' : '🌙'), el('td', '', DREAM_NAME[k]), el('td', 'pts', points(p.dreams[k]))); t.append(r); } parts.push(el('h3', '', `Best dreams · ${points(dreamPoints(p))} points`), t); } body.replaceChildren(...parts);
  };
  show(); loadRecords((failed) => { if (!failed && recordsOpen() && $('recordsTitle').textContent === name) show(); });
}
export function initRecords(s, hooks) { socket = s; h = hooks; socket.on('recordBooks', (payload) => { const books = payload?.books && typeof payload.books === 'object' ? payload.books : payload; mergeSavedBooks(books); loadRecords(); }); document.querySelectorAll('.group-records').forEach((b) => b.addEventListener('click', openTable)); $('recordsClose').onclick = closeRecords; }
