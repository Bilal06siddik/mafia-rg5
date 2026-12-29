// The record book of the friend group: name, look, wins, losses, dreams and goals. Every host keeps a file of its own in data/records/, so files
// from different computers can be shared through GitHub without ever clashing. All of them are read and added up.
import { validLook } from '../shared/wardrobe.js';
import { DREAM_KINDS } from '../shared/dreams.js';

const FIELDS = ['played', 'won', 'lost', 'best', 'survived', 'mafia', 'mafiaWon', 'points', 'goals'], MOST = 200, MAX_BOOKS = 24, whole = (v) => Number.isSafeInteger(v) && v >= 0;
export const MIN_HUMANS = 2;
const keyOf = (name) => String(name).trim().toLowerCase();
const blank = (name) => ({ name, ...Object.fromEntries(FIELDS.map((f) => [f, 0])), look: null, lookAt: 0, seen: 0, dreams: {} });
const validBookId = (id) => typeof id === 'string' && /^[a-zA-Z0-9._-]{4,64}$/.test(id);
const bookVolume = (book) => { let n = 0; for (const p of book.values()) n += p.played + p.goals + Object.keys(p.dreams).length + (p.look ? 1 : 0); return n; };

/** Reads whatever was saved. Anything that does not look right is left out instead of stopping the game. */
export function readBook(saved) {
  const book = new Map();
  for (const p of Array.isArray(saved?.players) ? saved.players : []) {
    if (typeof p?.name !== 'string' || !p.name.trim()) continue; const e = blank(p.name.trim().slice(0, 18)); for (const f of FIELDS) if (whole(p[f])) e[f] = p[f]; if (!whole(p.lost)) e.lost = Math.max(0, e.played - e.won); // files from before losses were counted
    e.look = validLook(p.look) || null; if (whole(p.seen)) e.seen = p.seen; e.lookAt = whole(p.lookAt) ? p.lookAt : e.look ? e.seen : 0; for (const k of DREAM_KINDS) if (whole(p.dreams?.[k]) && p.dreams[k]) e.dreams[k] = p.dreams[k]; book.set(keyOf(e.name), e);
  }
  return book;
}
/** Adds several books up: numbers are summed, the best dream counts, and the newest name and look win. */
export function sumBooks(books) {
  const sum = new Map();
  for (const book of books) for (const [key, p] of book) {
    const e = sum.get(key) || blank(p.name); for (const f of FIELDS) e[f] += p[f]; for (const [k, s] of Object.entries(p.dreams)) e.dreams[k] = Math.max(e.dreams[k] || 0, s); if (p.seen >= e.seen) { e.seen = p.seen; e.name = p.name; } if (p.look && p.lookAt >= e.lookAt) { e.look = p.look; e.lookAt = p.lookAt; } sum.set(key, e);
  }
  return sum;
}
export const listBook = (book) => [...book.values()].sort((a, b) => b.won - a.won || b.best - a.best || b.points - a.points || a.name.localeCompare(b.name));
/** `store`: { id?, load() -> { mine, others: [], synced?: {} }, save(data), saveOther?(id, data), others() -> [] or null, atExit(f) }. Without one, the records last until the server closes. */
export function createRecords(store) {
  const id = validBookId(store?.id) ? store.id : 'local';
  const saved = store?.load() || {}, mine = readBook(saved.mine);
  let mineAt = whole(saved.mine?.updatedAt) ? saved.mine.updatedAt : Date.now();
  let others = (saved.others || []).map(readBook), timer = null, looked = Date.now();
  const remote = new Map();
  if (saved.synced && typeof saved.synced === 'object') {
    for (const [bid, raw] of Object.entries(saved.synced)) {
      if (bid === id || !validBookId(bid) || remote.size >= MAX_BOOKS) continue;
      const parsed = readBook(raw);
      if (parsed.size) remote.set(bid, { updatedAt: whole(raw?.updatedAt) ? raw.updatedAt : 0, book: parsed });
    }
  }
  store?.atExit?.(() => { if (timer) write(); });
  const entry = (name) => { const key = keyOf(name); if (!mine.has(key)) mine.set(key, blank(name)); const e = mine.get(key); e.name = name; e.seen = Date.now(); return e; };
  const all = () => { if (store?.others && Date.now() - looked > 5000) { looked = Date.now(); const now = store.others(); if (now) others = now.map(readBook); } return sumBooks([...others, ...[...remote.values()].map((r) => r.book), mine]); }; // files pulled while the game runs count at once
  function write() { clearTimeout(timer); timer = null; mineAt = Date.now(); if (mine.size > MOST) for (const e of [...mine.values()].sort((a, b) => b.seen - a.seen).slice(MOST)) mine.delete(keyOf(e.name)); store?.save({ updatedAt: mineAt, players: listBook(mine) }); }
  const soon = () => { if (store && !timer) { timer = setTimeout(write, 3000); timer.unref?.(); } };
  return {
    list: () => listBook(all()), find: (name) => all().get(keyOf(name)) || null,
    exportBooks() {
      const out = {};
      if (mine.size) out[id] = { updatedAt: mineAt, players: listBook(mine) };
      for (const [bid, r] of remote) if (r.book.size) out[bid] = { updatedAt: r.updatedAt, players: listBook(r.book) };
      return out;
    },
    mergeBooks(incoming) {
      if (!incoming || typeof incoming !== 'object') return false;
      let changed = false;
      for (const [bid, raw] of Object.entries(incoming).slice(0, MAX_BOOKS)) {
        if (bid === id || !validBookId(bid)) continue;
        const parsed = readBook(raw);
        if (!parsed.size) continue;
        const at = whole(raw?.updatedAt) ? raw.updatedAt : 0;
        const cur = remote.get(bid);
        if (!cur && remote.size >= MAX_BOOKS) continue;
        const nextVol = bookVolume(parsed), curVol = cur ? bookVolume(cur.book) : -1;
        if (!cur || nextVol > curVol || (nextVol === curVol && at > cur.updatedAt)) {
          remote.set(bid, { updatedAt: at, book: parsed });
          store?.saveOther?.(bid, { updatedAt: at, players: listBook(parsed) });
          changed = true;
        }
      }
      return changed;
    },
    /** One finished match. Wins only count with roles shown, because they would give them away, and with at least two real people. */
    addMatch(results) {
      const people = results.players.filter((p) => !p.bot); if (!results.roleReveal || people.length < MIN_HUMANS) return false;
      for (const p of people) { const e = entry(p.name), won = p.won && !p.quit; e.played++; e[won ? 'won' : 'lost']++; if (p.alive && !p.left) e.survived++; if (results.best?.includes(p.id)) e.best++; e.points += Math.max(0, p.points || 0); if (p.role === 'MAFIA') { e.mafia++; if (won) e.mafiaWon++; } if (validLook(p.character)) { e.look = p.character; e.lookAt = Date.now(); } }
      write(); return true;
    },
    addLook(name, look) { if (!validLook(look) || all().get(keyOf(name))?.look === look) return; const e = entry(name); e.look = look; e.lookAt = Date.now(); soon(); },
    addDreams(name, best) { const now = all().get(keyOf(name))?.dreams || {}, better = Object.entries(best).filter(([k, s]) => DREAM_KINDS.includes(k) && whole(s) && s > (now[k] || 0)); if (!better.length) return; const e = entry(name); for (const [k, s] of better) e.dreams[k] = s; soon(); },
    addGoal(name) { entry(name).goals++; soon(); },
  };
}
