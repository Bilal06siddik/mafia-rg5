// What the dead may do until the results. Used by the server (which decides) and the browser (which shows it).
export const BET_PHASES = ['RETURN_HOME', 'NIGHT_ACTIONS', 'MORNING', 'DISCUSSION', 'VOTING'];
export const GHOST_TOP = 26; // how high a ghost may fly

/** Did this player die in the match that is running? People who only watch were never in it, so they are not ghosts. */
export function isGhost(state, id) {
  const p = state?.players?.find((x) => x.id === id);
  return Boolean(p && !p.spectator && p.alive === false && !['LOBBY', 'RESULTS'].includes(state.phase));
}

const CLEAR = 7, FAINT = 26; // metres: as clear as for the living up to here, and most muffled from here on
/** How a living voice reaches a ghost at this distance. gain and echo: 0 to 1; cut: muffled above this many Hz. */
export function voiceFromAbove(distance) {
  const far = Math.max(0, Math.min(1, (distance - CLEAR) / (FAINT - CLEAR)));
  return { gain: 1 - .6 * far, cut: 20000 * (900 / 20000) ** far, echo: .6 * far };
}
