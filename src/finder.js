// The server finder: games whose host chose to be found, on any computer in the world. There is no list kept anywhere. All apps share
// one meeting place on the public relays (relay.js): whoever opens the finder asks who is there, and the open games answer for themselves.
import { meet } from './relay.js';
import { cleanListing } from '../shared/invite.js';

const PLACE = 'mafia-rg5 open games', ASK_EVERY = 8000, ANSWER_EVERY = 4000, SILENT_FOR = 30000, MOST = 100;

/** Host: answers everyone who looks for games. `about()` gives the current listing. Returns a function that takes the game off the list. */
export async function openToAll(about) {
  let answered = 0, late = null, over = false;
  const answer = () => { late = null; answered = Date.now(); place.say({ type: 'game', ...about() }); };
  const place = await meet(PLACE, ({ type }) => { if (type === 'who' && !over) late ??= setTimeout(answer, Math.max(0, answered + ANSWER_EVERY - Date.now())); }); // many people asking get one answer
  return () => { over = true; clearTimeout(late); place.say({ type: 'gone' }).finally(() => place.close()); };
}

/** Friend: calls show(games, reached) whenever the list may have changed. `reached` is the number of relays that answer. Returns a function that stops it. */
export async function findGames(show) {
  const games = new Map(); let stopped = false; // by the sender's key, so nobody can change or remove the game of someone else
  const tell = () => { if (!stopped) show([...games.values()].map(({ game }) => game), place.reached()); };
  const place = await meet(PLACE, (message, sender) => {
    if (message.type === 'gone') { if (games.delete(sender)) tell(); return; }
    const game = message.type === 'game' && cleanListing(message); if (!game || (!games.has(sender) && games.size >= MOST)) return;
    games.set(sender, { game, at: Date.now() }); tell();
  });
  const ask = () => { for (const [k, { at }] of games) if (Date.now() - at > SILENT_FOR) games.delete(k); place.say({ type: 'who' }); tell(); };
  const early = [500, 1500, 3500].map((ms) => setTimeout(ask, ms)), timer = setInterval(ask, ASK_EVERY); // relays connect one after another
  return () => { stopped = true; early.forEach(clearTimeout); clearInterval(timer); place.close(); };
}
