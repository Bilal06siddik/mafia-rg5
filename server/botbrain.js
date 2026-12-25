// Bot reasoning. A brain only holds what that bot saw or what is public. It never receives the role list.
export function newBrain() { return { sus: new Map(), owners: new Map(), openDoors: new Set(), known: new Map(), used: new Set() }; }
const add = (b, id, v) => b.sus.set(id, Math.max(-3, Math.min(8, (b.sus.get(id) || 0) + v)));

export function sawPlayerAtHouse(b, house, id) { b.owners.set(house, id); }
export function sawOpenDoor(b, house, round) { b.openDoors.add(`${round}:${house}`); }
/** Turns observations into suspicion. A house whose owner was the victim explains itself. */
export function digest(b, me, alive) {
  for (const key of b.openDoors) {
    if (b.used.has(key)) continue; const owner = b.owners.get(Number(key.split(':')[1]));
    if (!owner) continue; b.used.add(key); if (owner !== me && alive.has(owner)) add(b, owner, 2.2);
  }
}
/** Public vote history: people who voted for me, or for someone who was then killed at night, look worse. */
export function sawVotes(b, me, votes) { for (const [voter, t] of votes) if (voter !== me) { if (t === me) add(b, voter, .7); b.lastVotes = votes; } }
export function sawNightDeath(b, me, dead) { for (const [voter, t] of b.lastVotes || []) if (t === dead && voter !== me) add(b, voter, .35); for (const k of b.sus.keys()) b.sus.set(k, b.sus.get(k) * .9); }

export function chooseVote(b, { me, role, alive, mates = [], rng = Math.random }) {
  digest(b, me, alive);
  const pool = [...alive].filter((id) => id !== me && !mates.includes(id)); if (!pool.length) return null;
  const scored = pool.map((id) => { const k = b.known.get(id); return [id, k === 'MAFIA' ? 20 : k === 'NOT_MAFIA' ? -20 : (role === 'JESTER' ? 0 : b.sus.get(id) || 0) + rng() * 1.5]; }).sort((x, y) => y[1] - x[1]);
  if (scored[0][1] < -5) return null;
  if (scored[0][1] < 1.5 && rng() < (role === 'MAFIA' ? .15 : .35)) return null;   // nothing solid: often skips
  return scored[0][0];
}
export function chooseNight(b, { me, role, alive, mates = [], matePick = null, lastProtected = null, doctorRepeat = true, rng = Math.random }) {
  digest(b, me, alive);
  if (role === 'MAFIA' && matePick && alive.has(matePick)) return matePick;
  let pool = [...alive].filter((id) => id !== me && !mates.includes(id));
  if (role === 'DOCTOR') { if (rng() < .25) pool = [me]; if (!doctorRepeat) pool = pool.filter((id) => id !== lastProtected); if (!pool.length) pool = [...alive].filter((id) => id !== lastProtected); }
  if (role === 'DETECTIVE') { const fresh = pool.filter((id) => !b.known.has(id)); if (fresh.length) pool = fresh; }
  // Mafia: prefer players who voted against us. Detective: check suspects. Protectors: guard people we trust.
  const w = pool.map((id) => { const s = b.sus.get(id) || 0; return Math.max(.2, role === 'MAFIA' || role === 'DETECTIVE' ? 1 + Math.max(0, s) : 1.5 - s * .4); });
  let r = rng() * w.reduce((x, y) => x + y, 0); for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; }
  return pool[pool.length - 1] ?? null;
}
/** A dead bot names one living player for the Medium, or nobody. It only knows what it saw while it was alive. */
export function chooseWhisper(b, { me, role, alive, mates = [], rng = Math.random }) {
  digest(b, me, alive); const pool = [...alive].filter((id) => !mates.includes(id)), sure = pool.find((id) => b.known.get(id) === 'MAFIA'); if (sure) return sure;
  if (role === 'MAFIA') return pool[Math.floor(rng() * pool.length)] ?? null; // a dead Mafia member still lies for the team
  const best = pool.filter((id) => b.known.get(id) !== 'NOT_MAFIA').sort((x, y) => (b.sus.get(y) || 0) - (b.sus.get(x) || 0))[0];
  return best && (b.sus.get(best) || 0) >= 1 ? best : null;
}
/** A bot Medium understands only a message that names exactly one player and does not defend them. people: [{ id, name }] */
export function heardWhisper(b, me, text, people) {
  const low = text.toLowerCase(), named = people.filter((p) => p.id !== me && low.includes(p.name.toLowerCase()));
  if (named.length === 1 && !/\b(not|isn'?t|innocent|safe|trust|good|clear)\b/.test(low)) add(b, named[0].id, 1.5);
}
