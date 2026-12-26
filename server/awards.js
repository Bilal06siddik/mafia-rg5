// Silly awards after a match, just for laughs: they give no points. Pure, like points.js. They tell roles and votes, so they are only sent with role reveal on.
import { teamOf } from './rules.js';

const MOST = 5;                                                              // awards shown after one match
const walked = (path) => { let m = 0; for (let i = 3; i < path.length; i += 3) if (path[i] !== path[i - 3]) m += Math.hypot(path[i + 1] - path[i - 2], path[i + 2] - path[i - 1]) / 10; return m; }; // see shared/replay.js

/**
 * rounds: as in points.js. tape: the recorded nights. alive: who survived the match.
 * Returns [{ icon, title, ids, text }], at most MOST of them, and spread over as many players as possible.
 */
export function silliest({ rounds, roles, tape = [], alive = new Set() }) {
  const ids = [...roles.keys()], town = (id) => teamOf(roles.get(id)) === 'TOWN', mafia = (id) => roles.get(id) === 'MAFIA', all = [];
  const cast = new Map(ids.map((id) => [id, []])), got = new Map(ids.map((id) => [id, 0])), metres = new Map(ids.map((id) => [id, 0]));
  let votes = 0; for (const r of rounds) if (r.votes) { votes++; for (const [id, t] of r.votes) { cast.get(id)?.push(t); if (t) got.set(t, (got.get(t) || 0) + 1); } }
  for (const n of tape) for (const [id, p] of Object.entries(n.paths)) metres.set(id, (metres.get(id) || 0) + walked(p));
  /** Whoever has the most of something, at least `least`. Three or more people sharing it is not special. */
  const give = (icon, title, count, least, text) => { const top = Math.max(...ids.map(count)), who = ids.filter((id) => count(id) === top); if (top >= least && who.length < 3) all.push({ icon, title, ids: who, text: text(top) }); };
  const real = (id) => cast.get(id).filter(Boolean), wrong = (id) => (town(id) && real(id).length && !real(id).some(mafia) ? real(id).length : 0);
  give('🙈', 'Wrong every time', wrong, 2, (n) => `${n} votes, and not one for the Mafia`);
  give('🎯', 'Told you so', (id) => (town(id) && real(id).length && real(id).every(mafia) ? real(id).length : 0), 2, (n) => `${n} votes, every one for the Mafia`);
  give('🤨', 'Just has that face', (id) => (town(id) ? got.get(id) : 0), 3, (n) => `Innocent, but got ${n} votes`);
  give('😇', 'Butter would not melt', (id) => (mafia(id) && votes > 1 && !got.get(id) ? 1 : 0), 1, () => 'Mafia, and nobody ever voted for them');
  give('👟', 'Walked the furthest', (id) => Math.round(metres.get(id)), 60, (n) => `${n} metres in the dark`);
  give('😴', 'Slept through everything', (id) => (alive.has(id) && !metres.get(id) && ['CIVILIAN', 'MEDIUM', 'JESTER'].includes(roles.get(id)) ? tape.length : 0), 2, (n) => `${n} nights in bed and still alive`);
  give('🤐', 'No comment', (id) => (cast.get(id).length && !real(id).length ? cast.get(id).length : 0), 2, (n) => `Skipped all ${n} votes`);
  const first = rounds.find((r) => r.night?.killed)?.night.killed; if (first) all.push({ icon: '🪦', title: 'Early night', ids: [first], text: 'The first one the Mafia came for' });
  const seen = new Set(), fresh = all.filter((a) => { const n = a.ids.some((id) => !seen.has(id)); a.ids.forEach((id) => seen.add(id)); return n; });
  return [...fresh, ...all.filter((a) => !fresh.includes(a))].slice(0, MOST);
}
