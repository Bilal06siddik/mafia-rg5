// Points for how well each player played their role. Pure, like rules.js. They are worked out once, after the match,
// because any score shown earlier would give roles away.
import { scoreBets, teamOf } from './rules.js';

export const POINTS = {
  win: 3,
  vote: 3, noPower: 1, firstVote: 2, votedOut: 2, // a vote for a Mafia member; extra for a Civilian or Medium, who have only their vote; in the first vote of the match; if they go out
  save: 3, saveDetective: 2, ward: 2,   // Doctor and Bodyguard; ward = somebody they protected helps vote a Mafia member out
  find: 2, findOut: 2,                  // Detective: finds a Mafia member, then votes them out
  kill: 2, killSpecial: 1, frame: 2, escape: 1, // Mafia
  jesterVote: 1, jesterOut: 5,
  bet: 1,
};

const votePoints = (role) => POINTS.vote + (['CIVILIAN', 'MEDIUM'].includes(role) ? POINTS.noPower : 0);

/**
 * rounds: [{ night: { actions, killed, target, savedBy }, votes: Map voter -> target or null, out }], oldest first. votes is missing if the match ended at night.
 * Returns [{ id, total, lines: [{ text, times, points }] }] for every id in `roles`, best first.
 */
export function scoreMatch({ rounds, roles, winner, bets = new Map() }) {
  const book = new Map([...roles.keys()].map((id) => [id, new Map()]));
  const give = (id, text, points) => { const b = book.get(id); if (!b) return; const l = b.get(text) || { text, times: 0, points: 0 }; l.times++; l.points += points; b.set(text, l); };
  const mafia = (id) => roles.get(id) === 'MAFIA', town = (id) => teamOf(roles.get(id)) === 'TOWN';
  const wards = new Map(), found = new Set(); let firstVote = true; // wards: protector -> everyone they have protected so far
  for (const { night, votes, out } of rounds) {
    const { mafia: picks, doctor, bodyguard, detective } = night.actions;
    if (night.killed) for (const [id, t] of picks) if (t === night.killed) { give(id, 'Killed at night', POINTS.kill); if (!['CIVILIAN', 'JESTER'].includes(roles.get(t))) give(id, 'Killed a special role', POINTS.killSpecial); }
    for (const [role, a] of [['DOCTOR', doctor], ['BODYGUARD', bodyguard]]) {
      if (!a) continue;
      if (a.targetId !== a.playerId) wards.set(a.playerId, (wards.get(a.playerId) || new Set()).add(a.targetId));
      if (!night.savedBy.includes(role)) continue;
      give(a.playerId, 'Saved a player from the Mafia', POINTS.save); if (roles.get(a.targetId) === 'DETECTIVE') give(a.playerId, 'It was the Detective', POINTS.saveDetective);
    }
    if (detective && mafia(detective.targetId) && !found.has(detective.targetId)) { found.add(detective.targetId); give(detective.playerId, 'Found a Mafia member', POINTS.find); }
    if (!votes) continue;
    for (const [id, t] of votes) {
      if (town(id) && mafia(t)) {
        give(id, 'Voted for the Mafia', votePoints(roles.get(id))); if (firstVote) give(id, 'Right from the first vote', POINTS.firstVote);
        if (t === out) { give(id, 'Helped vote the Mafia out', POINTS.votedOut); if (roles.get(id) === 'DETECTIVE' && found.has(t)) give(id, 'Voted out the Mafia they found', POINTS.findOut); }
      }
      if (mafia(id) && t === out && t && town(t)) give(id, 'Got a villager voted out', POINTS.frame);
      if (roles.get(t) === 'JESTER') give(t, 'Votes received', POINTS.jesterVote);
    }
    const accused = new Set(votes.values());
    for (const id of accused) if (mafia(id) && id !== out) give(id, 'Accused, but got away', POINTS.escape);
    if (mafia(out)) for (const [id, kept] of wards) if ([...kept].some((k) => town(k) && votes.get(k) === out)) give(id, 'Protected someone who voted the Mafia out', POINTS.ward);
    if (roles.get(out) === 'JESTER') give(out, 'Fooled the village', POINTS.jesterOut);
    firstVote = false;
  }
  for (const { id, right } of scoreBets(bets, roles)) for (let i = 0; i < right; i++) give(id, 'Right bet as a ghost', POINTS.bet);
  for (const id of roles.keys()) if (teamOf(roles.get(id)) === winner) give(id, 'Won the match', POINTS.win);
  return [...book].map(([id, b]) => { const lines = [...b.values()]; return { id, total: lines.reduce((n, l) => n + l.points, 0), lines }; }).sort((a, b) => b.total - a.total);
}

/** The best player: most points, then the winning side, then whoever survived. Still equal: they share it. Nobody who left, and nobody without points. */
export function bestPlayers(scores, { roles, winner, alive, left = new Set() }) {
  const rank = (s) => s.total * 4 + (teamOf(roles.get(s.id)) === winner ? 2 : 0) + (alive.has(s.id) ? 1 : 0);
  const able = scores.filter((s) => s.total > 0 && !left.has(s.id)), top = Math.max(0, ...able.map(rank));
  return able.filter((s) => rank(s) === top).map((s) => s.id);
}

const p = POINTS, votes = (role) => `+${votePoints(role)} for each vote on a Mafia member, +${p.firstVote} more in the first vote of the match, +${p.votedOut} more if they are voted out`;
const protect = `+${p.save} for stopping an attack, +${p.saveDetective} more if it was on the Detective, +${p.ward} when somebody you protected helps vote the Mafia out`;
/** How each role earns points, for the role guide. */
export const POINTS_GUIDE = {
  MAFIA: `+${p.kill} for each kill, +${p.killSpecial} more for a special role, +${p.frame} when a villager you voted for is voted out, +${p.escape} when you get votes but stay.`,
  DOCTOR: `${protect}. ${votes('DOCTOR')}.`, BODYGUARD: `${protect}. ${votes('BODYGUARD')}.`,
  DETECTIVE: `+${p.find} for finding a Mafia member, +${p.findOut} for then voting them out. ${votes('DETECTIVE')}.`,
  JESTER: `+${p.jesterVote} for each vote you get, +${p.jesterOut} when you are voted out.`,
  MEDIUM: `${votes('MEDIUM')}.`, CIVILIAN: `${votes('CIVILIAN')}.`,
};
