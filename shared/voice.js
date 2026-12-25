// Who may be heard right now. Every player's computer asks this twice: before it sends its own microphone, and before it plays someone else's.
const TABLE = ['ROLE_CONFIRMATION', 'RETURN_HOME', 'MORNING', 'DISCUSSION', 'VOTING', 'ROUND_COMPLETE'];

/** Why this player is silent: 'away', 'asleep' or 'out'. Null means they may speak. `state` is the public game state. */
export function silentReason(state, id) {
  const p = state?.players?.find((x) => x.id === id); if (!p || p.connected === false) return 'away';
  if (['LOBBY', 'RESULTS'].includes(state.phase)) return null;
  if (!p.alive) return 'out';
  return TABLE.includes(state.phase) && !p.sleeping ? null : 'asleep'; // at night everyone is silent, awake or not, so nothing gives a role away
}
