// Who may be heard right now. Every player's computer asks this twice: before it sends its own microphone, and before it plays someone else's.
import { isGhost } from './ghosts.js';
const TABLE = ['ROLE_CONFIRMATION', 'RETURN_HOME', 'MORNING', 'DISCUSSION', 'VOTING', 'ROUND_COMPLETE'];

/**
 * Why `listener` does not hear this player: 'away', 'asleep' or 'out'. Null means they do. `state` is the public game state.
 * Ghosts hear everyone who may speak, day and night, but only other ghosts hear them. Without a listener: may this player speak at all?
 */
export function silentReason(state, id, listener = id) {
  const p = state?.players?.find((x) => x.id === id); if (!p || p.connected === false) return 'away';
  if (['LOBBY', 'RESULTS'].includes(state.phase)) return null;
  if (state.phase === 'ROUND_COMPLETE' && state.lastWords?.id === id && Date.now() < state.lastWords.until) return null;
  if (!p.alive) return isGhost(state, id) && isGhost(state, listener) ? null : 'out';
  return TABLE.includes(state.phase) && !p.sleeping ? null : 'asleep'; // at night every living player is silent, awake or not, so nothing gives a role away
}
