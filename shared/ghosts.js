// What the dead may do until the results. Used by the server (which decides) and the browser (which shows it).
export const WHISPER_MAX = 60;
export const BET_PHASES = ['RETURN_HOME', 'NIGHT_ACTIONS', 'MORNING', 'DISCUSSION', 'VOTING'];
export const WHISPER_PHASES = ['RETURN_HOME', 'NIGHT_ACTIONS'];
export const GHOST_TOP = 26; // how high a ghost may fly

/** Did this player die in the match that is running? People who only watch were never in it, so they are not ghosts. */
export function isGhost(state, id) {
  const p = state?.players?.find((x) => x.id === id);
  return Boolean(p && !p.spectator && p.alive === false && !['LOBBY', 'RESULTS'].includes(state.phase));
}
