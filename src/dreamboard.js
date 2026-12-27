// The dream leaderboard: the best runs of everyone who dreamt in this room, and your own bests on this computer.
import { DREAM_KINDS, DREAM_LEVEL, DREAM_NAME, LEVELS, rankDreamers } from '../shared/dreams.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export const points = (n) => n.toLocaleString('en-US');

// ---- your own bests ------------------------------------------------------------------------
let bests = {}; try { const saved = JSON.parse(localStorage.getItem('rg5.dreams')); if (saved && typeof saved === 'object') bests = saved; } catch { /* private mode, or nothing saved */ }
export const myBest = (kind) => Number(bests[kind]) || 0;
export function keepBest(kind, score) { if (score <= myBest(kind)) return false; bests[kind] = score; try { localStorage.setItem('rg5.dreams', JSON.stringify(bests)); } catch { /* private mode */ } return true; }

// ---- the board -----------------------------------------------------------------------------
let list = [], tab = 'ALL', me = () => null, closed = () => {};
/** The server sends it after every match, and to whoever joins: [{ id, name, best: { kind: score } }] */
export function setBoard(d) { list = Array.isArray(d) ? d : []; if (boardOpen()) draw(); }
export const boardEmpty = () => !list.length;
export const boardOpen = () => !$('#dreamBoard').classList.contains('hidden');
export function openBoard() { draw(); $('#dreamBoard').classList.remove('hidden'); if (document.pointerLockElement) document.exitPointerLock(); }
export function closeBoard() { $('#dreamBoard').classList.add('hidden'); closed(); }
export function initBoard(selfId, onClose) {
  me = selfId; closed = onClose; $('#dreamBoardClose').onclick = closeBoard; document.querySelectorAll('.dream-board').forEach((b) => b.addEventListener('click', openBoard));
  $('#dreamBoardTabs').addEventListener('click', (e) => { if (e.target.dataset.tab) { tab = e.target.dataset.tab; draw(); } });
}
const MEDAL = ['🥇', '🥈', '🥉'];
/** `rows`: [{ id, name, score, note }], best first. Equal scores share a place. */
export function rankTable(rows, selfId) {
  const t = el('table', 'r-table dream-ranks');
  for (const r of rows) { const place = rows.findIndex((x) => x.score === r.score), tr = el('tr', r.id === selfId ? 'me' : ''); tr.append(el('td', '', MEDAL[place] || String(place + 1)), el('td', '', r.name + (r.id === selfId ? ' (you)' : '')), el('td', 'dim', r.note || ''), el('td', 'pts', points(r.score))); t.append(tr); }
  return t;
}
const overall = (from) => rankDreamers(from).map((p) => ({ id: p.id, name: p.name, score: p.total, note: p.crowns ? `👑 ${p.crowns} ${p.crowns === 1 ? 'record' : 'records'}` : '' }));
function draw() {
  const tabs = $('#dreamBoardTabs'), body = $('#dreamBoardBody'); tabs.innerHTML = ''; body.innerHTML = '';
  for (const k of ['ALL', ...[...DREAM_KINDS].sort((p, q) => DREAM_LEVEL[p] - DREAM_LEVEL[q])]) { const lv = DREAM_LEVEL[k]; if (lv && !tabs.querySelector(`[data-lv="${lv}"]`)) { const h = el('span', 'lvl', LEVELS[lv]); h.dataset.lv = lv; tabs.append(h); } const b = el('button', k === tab ? 'on' : '', k === 'ALL' ? 'All dreams' : DREAM_NAME[k]); b.type = 'button'; b.dataset.tab = k; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === tab)); tabs.append(b); }
  const rows = tab === 'ALL' ? overall(list) : list.filter((p) => p.best[tab]).map((p) => ({ id: p.id, name: p.name, score: p.best[tab] })).sort((a, b) => b.score - a.score);
  body.append(rows.length ? rankTable(rows, me()) : el('p', 'j-empty', tab === 'ALL' ? 'No dreams yet. Play one in bed at night. The scores appear here when you die or the match is over.' : 'Nobody has a score in this dream yet.'));
  const mine = tab === 'ALL' ? DREAM_KINDS.reduce((n, k) => n + myBest(k), 0) : myBest(tab); if (mine) body.append(el('p', 'dream-mine', `Your best on this computer: ${points(mine)}`));
}
/** The dreams of the match that just ended, for the results window. */
export function dreamResults(dreams, selfId) {
  const rows = overall(dreams || []); if (!rows.length) return null;
  const box = el('div', 'r-dreams'), all = el('button', 'secondary-btn', 'Leaderboard'), head = el('div'); all.type = 'button'; all.onclick = openBoard;
  for (const r of rows) { const best = dreams.find((p) => p.id === r.id).best, [kind] = Object.entries(best).sort((a, b) => b[1] - a[1])[0]; r.note = `Best: ${DREAM_NAME[kind] || 'a dream'}`; }
  head.append(el('h3', '', `🌙 Dream champion: ${rows[0].name}`), all); box.append(head, rankTable(rows.slice(0, 5), selfId)); return box;
}
