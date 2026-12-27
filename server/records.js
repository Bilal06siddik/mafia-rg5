// The record book of the friend group: who played, won and was best player, across matches. Kept on the host's computer (data/records.json).
const FIELDS = ['played', 'won', 'best', 'survived', 'mafia', 'mafiaWon', 'points'], MOST = 200;
export const MIN_HUMANS = 2;
const blank = (name) => ({ name, ...Object.fromEntries(FIELDS.map((f) => [f, 0])) });

/** Reads whatever was saved. Anything that does not look right is left out instead of stopping the game. */
export function readBook(saved) {
  const book = new Map();
  for (const p of Array.isArray(saved?.players) ? saved.players : []) if (typeof p?.name === 'string' && p.name.trim()) { const e = blank(p.name.slice(0, 18)); for (const f of FIELDS) if (Number.isInteger(p[f]) && p[f] >= 0) e[f] = p[f]; book.set(e.name.toLowerCase(), e); }
  return book;
}
export const listBook = (book) => [...book.values()].sort((a, b) => b.won - a.won || b.best - a.best || b.points - a.points || a.name.localeCompare(b.name));
/** Adds one finished match. Only with roles shown, because wins would give them away. Returns false when it does not count. */
export function addMatch(book, results) {
  const people = results.players.filter((p) => !p.bot); if (!results.roleReveal || people.length < MIN_HUMANS) return false;
  for (const p of people) {
    const key = p.name.toLowerCase(), e = book.get(key) || blank(p.name); e.name = p.name; e.played++;
    if (p.won && !p.left) e.won++; if (p.alive && !p.left) e.survived++; if (results.best?.includes(p.id)) e.best++; e.points += Math.max(0, p.points || 0);
    if (p.role === 'MAFIA') { e.mafia++; if (p.won && !p.left) e.mafiaWon++; } book.set(key, e);
  }
  if (book.size > MOST) for (const e of listBook(book).slice(MOST)) book.delete(e.name.toLowerCase());
  return true;
}
