// Pure game rules: no sockets, no timers, no room objects. Everything here is unit-tested.
export const TEAM = { MAFIA: 'MAFIA', JESTER: 'JESTER' };                   // every other role is on the village team
export const teamOf = (role) => TEAM[role] || 'TOWN';
export const mafiaCount = (n) => (n >= 9 ? 2 : 1);

export function shuffle(a, rng = Math.random) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/**
 * Shortest length of a night turn in seconds, so a clock tells nothing: not whether a role is still alive, nor how far the Mafia walked.
 * `alive` = somebody holds this role. Nobody acts for a dead role, so its whole length is made up here.
 */
export function turnFloor(role, alive, nightSeconds, walking = true, rng = Math.random) {
  const cap = (s) => Math.min(nightSeconds, s);
  if (role === 'MAFIA') return walking ? nightSeconds * (.75 + rng() * .25) : cap(6 + rng() * 8);
  const base = 6 + rng() * 8; if (alive) return cap(base);
  const luck = rng(); return luck < .15 ? nightSeconds : cap(luck < .5 ? base + rng() * 12 : base);
}

/** Host choice (0 = automatic). Any number works as long as the Mafia starts outnumbered; at half or more it would win before the first vote. */
export const mafiaFor = (n, wanted = 0) => (wanted ? Math.max(1, Math.min(wanted, Math.floor((n - 1) / 2))) : mafiaCount(n));
export function buildRoles(n, preset = 'classic', rng = Math.random, mafia = 0, jester = false) {
  const list = [...Array(mafiaFor(n, mafia)).fill('MAFIA'), 'DOCTOR', 'DETECTIVE'];
  if (preset === 'expanded' && n >= 8) list.push('BODYGUARD');
  if (jester) list.push('JESTER'); // optional, takes the place of one Civilian
  while (list.length < n) list.push('CIVILIAN');
  return shuffle(list.slice(0, n), rng);
}

/** Same pick -> that player. Different picks -> random between the top picks. Dead/invalid picks are dropped. */
export function resolveMafiaTarget(picks, alive, roles, rng = Math.random) {
  const counts = new Map();
  for (const t of picks.values()) if (alive.has(t) && roles.get(t) !== 'MAFIA') counts.set(t, (counts.get(t) || 0) + 1);
  if (!counts.size) return null;
  const top = Math.max(...counts.values()), best = [...counts].filter(([, c]) => c === top).map(([id]) => id);
  return best[Math.floor(rng() * best.length)];
}

/**
 * Resolves the whole night at once from the collected actions.
 * One attack per night. Any valid protection on the target blocks it; if both protectors chose the
 * target, both get credit. Nobody is told who protected or who attacked.
 */
export function resolveNight({ actions, alive, roles }, rng = Math.random) {
  const target = resolveMafiaTarget(actions.mafia, alive, roles, rng);
  const guard = (a) => Boolean(target && a && a.targetId === target);
  const savedBy = [];
  if (guard(actions.doctor)) savedBy.push('DOCTOR');
  if (guard(actions.bodyguard) && actions.bodyguard.playerId !== target) savedBy.push('BODYGUARD');
  return { target, killed: target && !savedBy.length ? target : null, savedBy };
}

/** Village: no Mafia left. Mafia: they equal or outnumber everyone else (the Jester counts as "everyone else"). */
export function winnerOf(roles, alive) {
  let mafia = 0; for (const id of alive) if (roles.get(id) === 'MAFIA') mafia++;
  if (mafia === 0) return 'TOWN';
  return mafia >= alive.size - mafia ? 'MAFIA' : null;
}

/**
 * How well the ghosts guessed. bets: Map ghost -> Map round -> player. One point for each round whose bet named a Mafia member.
 * Dead Mafia members know the answer, so their bets do not count.
 */
export function scoreBets(bets, roles) {
  return [...bets].filter(([id, rounds]) => roles.get(id) !== 'MAFIA' && rounds.size)
    .map(([id, rounds]) => ({ id, right: [...rounds.values()].filter((t) => roles.get(t) === 'MAFIA').length, total: rounds.size }))
    .sort((a, b) => b.right - a.right || a.total - b.total);
}

/** votes: Map voter -> target id or null (skip). A tie, or nobody voting for a player, eliminates nobody. */
export function tallyVotes(votes, alive) {
  const totals = new Map(); let skipped = 0;
  for (const [voter, t] of votes) { if (!alive.has(voter)) continue; if (t === null) skipped++; else if (alive.has(t)) totals.set(t, (totals.get(t) || 0) + 1); }
  const ranked = [...totals].sort((a, b) => b[1] - a[1]);
  const tie = ranked.length > 1 && ranked[0][1] === ranked[1][1];
  return { totals, skipped, tie, out: ranked.length && !tie ? ranked[0][0] : null, missing: [...alive].filter((id) => !votes.has(id)) };
}

/** Reason a night choice is not allowed, or null. Position checks happen in the server. */
export function nightChoiceError({ role, turnRole, actorId, targetId, alive, roles, already, doctorRepeat = true, lastProtected = null, doctorSelfUsed = false }) {
  if (!alive.has(actorId)) return 'You are out of the game.';
  if (role !== turnRole) return 'It is not your turn. Stay asleep.';
  if (already) return 'You have already chosen.';
  if (typeof targetId !== 'string' || !alive.has(targetId)) return 'That target is no longer available.';
  if (targetId === actorId && role !== 'DOCTOR') return 'You cannot choose yourself.';
  if (role === 'DOCTOR' && targetId === actorId && doctorSelfUsed) return 'You can only protect yourself once per match.';
  if (role === 'MAFIA' && roles.get(targetId) === 'MAFIA') return 'You cannot target your own teammate.';
  if (role === 'DOCTOR' && !doctorRepeat && targetId === lastProtected) return 'You cannot protect the same player two nights in a row.';
  if (!['MAFIA', 'DOCTOR', 'DETECTIVE', 'BODYGUARD'].includes(role)) return 'Your role has no night ability.';
  return null;
}

/** Reason a Mafia frame choice is not allowed, or null. */
export function frameChoiceError({ role, turnRole, actorId, targetId, alive, roles, framesLeft = 0, alreadyFramed = false, killTarget = null, killTargets = [] }) {
  if (!alive.has(actorId)) return 'You are out of the game.';
  if (role !== 'MAFIA' || turnRole !== 'MAFIA') return 'You can only frame someone on the Mafia turn.';
  if (framesLeft <= 0) return 'You have no frames left this match.';
  if (alreadyFramed) return 'You already framed someone tonight.';
  if (typeof targetId !== 'string' || !alive.has(targetId)) return 'That target is no longer available.';
  if (targetId === actorId || roles.get(targetId) === 'MAFIA') return 'You cannot frame yourself or a teammate.';
  const picked = killTargets instanceof Set ? killTargets : new Set([...(killTargets || []), ...(killTarget ? [killTarget] : [])]);
  if (picked.has(targetId)) return 'You cannot frame a player the Mafia is attacking tonight.';
  return null;
}

/**
 * Which side of the bed a sound came from: 'left', 'right', 'behind' or 'ahead'. `yaw` is the way the sleeper looks (camera convention).
 * Only four answers exist, so it hints at a direction without pointing at a house.
 */
export function soundSide(ear, yaw, source) {
  const dx = source.x - ear.x, dz = source.z - ear.z, d = Math.hypot(dx, dz) || 1, right = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d;
  if (Math.abs(right) > .38) return right > 0 ? 'right' : 'left';
  return -Math.sin(yaw) * dx - Math.cos(yaw) * dz > 0 ? 'ahead' : 'behind';
}

/** Match log entries carry a visibility: PUBLIC, PLAYER (to: id), ROLE (role) or SERVER. */
export function visibleTo(entry, viewerId, role) {
  if (entry.vis === 'PUBLIC') return true;
  if (entry.vis === 'PLAYER') return entry.to === viewerId;
  if (entry.vis === 'ROLE') return Boolean(role) && entry.role === role;
  return false;
}

/** Immediate left and right neighbor house numbers on a ring of `count` houses (1..count). */
export function adjacentHouses(house, count) {
  if (!Number.isInteger(house) || !Number.isInteger(count) || house < 1 || house > count || count < 2) return { left: null, right: null };
  const left = house === 1 ? count : house - 1;
  const right = count === 2 ? null : (house === count ? 1 : house + 1);
  return { left, right };
}

export const VALID_ROLES = ['MAFIA', 'DOCTOR', 'DETECTIVE', 'BODYGUARD', 'JESTER', 'CIVILIAN'];
export const ROLE_HISTORY_MAX = 8;

/** Keeps only known role names, up to the most recent `ROLE_HISTORY_MAX` entries (oldest -> newest). */
export function sanitizeRoleHistory(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((r) => VALID_ROLES.includes(r)).slice(-ROLE_HISTORY_MAX);
}

/** Appends a newly dealt role to a player's history, returning a new bounded array. */
export function pushRoleHistory(list, role) {
  const next = sanitizeRoleHistory(list);
  if (VALID_ROLES.includes(role)) next.push(role);
  return next.slice(-ROLE_HISTORY_MAX);
}

function historyOf(history, id) {
  const raw = history?.get?.(id);
  if (Array.isArray(raw)) return sanitizeRoleHistory(raw);
  if (Number.isInteger(raw) && raw > 0) return Array(Math.min(raw, ROLE_HISTORY_MAX)).fill('CIVILIAN');
  return [];
}

/**
 * Relative weight for a player receiving a specific non-Civilian `role`, given their recent role history.
 * - Two-stage cooldown: gentle nudge on 2x in a row (~8-10% so players cannot soft-clear last game's Mafia),
 *   strong suppression on 3x+ in a row (<0.5%) to stop boring Mafia/Detective streaks.
 * - Drought boost for roles the player has not received recently, plus Civilian streak protection.
 * - Clamped to [0.12, 5.0] so no role is ever 0% or 100%.
 */
export function roleWeight(hist, role) {
  const n = hist.length;
  let civStreak = 0;
  for (let i = n - 1; i >= 0 && hist[i] === 'CIVILIAN'; i--) civStreak++;
  const civFactor = 1 + Math.min(civStreak, 4) * 1.1;

  let sameStreak = 0;
  for (let i = n - 1; i >= 0 && hist[i] === role; i--) sameStreak++;

  const lastIdx = hist.lastIndexOf(role);
  const since = lastIdx === -1 ? n : n - 1 - lastIdx;
  let countSame = 0;
  for (const r of hist) if (r === role) countSame++;

  let roleFactor;
  if (sameStreak >= 2) roleFactor = 0.12;
  else if (sameStreak === 1) roleFactor = 0.62;
  else if (lastIdx !== -1 && since === 1) roleFactor = 0.82;
  else roleFactor = 1 + Math.max(0, Math.min(since, 6) - 2) * 0.25;

  roleFactor *= Math.pow(0.82, Math.max(0, countSame - (sameStreak === 1 ? 1 : 0)));

  return Math.max(0.12, Math.min(5.0, roleFactor * civFactor));
}

/**
 * Assigns dealt roles to player ids using each player's recent role history (Map<id, string[]>).
 * Deals Mafia first so the full table competes fairly for Mafia, then the remaining special roles
 * in random order, leaving everyone else as Civilian.
 */
export function assignRoles(ids, roleList, history = new Map(), rng = Math.random) {
  const mafias = roleList.filter((r) => r === 'MAFIA');
  const otherSpecials = shuffle(roleList.filter((r) => r !== 'CIVILIAN' && r !== 'MAFIA'), rng);
  const specials = [...mafias, ...otherSpecials];
  const pool = [...ids];
  const map = new Map();

  for (const role of specials) {
    if (!pool.length) break;
    const weights = pool.map((id) => roleWeight(historyOf(history, id), role));
    let r = rng() * weights.reduce((a, b) => a + b, 0);
    let pick = pool.length - 1;
    for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) { pick = i; break; } }
    map.set(pool.splice(pick, 1)[0], role);
  }
  for (const id of pool) map.set(id, 'CIVILIAN');
  return map;
}
