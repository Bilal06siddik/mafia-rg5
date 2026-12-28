// Which game to talk to. In a browser it is always the server the page came from. In the desktop app (src-tauri/) there is no server:
// creating a game runs it inside this app, and joining connects directly to the friend who hosts (p2p.js).
import { cleanCode, readJoin, sameGame, unpackText } from '../shared/invite.js';

const app = Boolean(globalThis.__TAURI_INTERNALS__);
const $ = (id) => document.getElementById(id);
const session = { get(k) { try { return JSON.parse(sessionStorage.getItem(`rg5.${k}`)); } catch { return null; } }, set(k, v) { try { if (v == null) sessionStorage.removeItem(`rg5.${k}`); else sessionStorage.setItem(`rg5.${k}`, JSON.stringify(v)); } catch { /* storage is off */ } } };
const friends = new Set(); // open channels to friends who play on this computer
let p2p = null, host = null;

// Another game always starts from a fresh page, so nothing from the last one can be left behind. The target lives as long as the window.
function go(target, auto, room = '') { session.set('target', target); session.set('auto', auto); const next = room ? `?room=${room}` : ''; if (location.search === next) location.reload(); else location.search = next; }

async function resolveServer() {
  if (!app) {
    // A localhost address only opens on this computer, so there is no link worth sending.
    const link = /^(localhost|127\.|\[::1\])/.test(location.hostname) ? null : location.origin + location.pathname;
    return { url: import.meta.env.VITE_SERVER_URL || location.origin, link, offline: 'The game server is not answering. Ask the host if the game is still running.' };
  }
  p2p = { ...await import('./p2p.js'), ...await import('./finder.js') };
  const target = session.get('target') || { mode: 'here' }, auto = session.get('auto'); session.set('auto', null);
  const made = { app, mode: target.mode, auto, url: 'http://game', link: null, label: 'Connected to the host' };
  const connect = (dial) => { made.transports = [p2p.channelTransport(async (signal) => { try { return await dial(signal); } catch (e) { if (e.cause === 'version') made.offline = e.message; throw e; } })]; };
  if (target.mode === 'code') {
    Object.assign(made, { code: target.code, timeout: 20000, waiting: `Looking for game ${target.code}…`, offline: `Game ${target.code} was not found yet. Check the code, and that your friend's app is open. Still looking…` });
    connect((signal) => p2p.dialByCode(target.code, signal));
  } else if (target.mode === 'text') {
    session.set('target', null); let used = false; // an invite text works once
    Object.assign(made, { timeout: false, waiting: 'Making your reply…', offline: 'The connection to your friend ended. Ask for a new invite text.' });
    connect(async (signal) => {
      if (used) throw new Error('this invite was used'); used = true;
      const mine = await p2p.answerInvite(await unpackText(target.text)); signal.addEventListener('abort', mine.cancel);
      showReply(mine.text); const channel = await mine.opened; $('invitePanel').classList.add('hidden'); return channel;
    });
  } else {
    host = p2p.startHost(); Object.assign(made, { mode: 'here', label: 'Ready', offline: 'The game inside this app stopped. Close the app and open it again.' });
    connect(async () => host.connect());
  }
  return made;
}

export const server = await resolveServer();

if (app) {
  let warned = false, reachable = '', stop = null, made = null;
  const letIn = (channel) => { friends.add(channel); channel.addEventListener('close', () => friends.delete(channel)); p2p.bridge(channel, host.connect()); };
  // The match lives in this page, so leaving it ends the match for everyone. Ask once.
  const leaving = (say, then) => { if (friends.size && !warned) { warned = true; say('Friends are still playing on this computer and would be disconnected. Press again if you are sure.'); } else then(); return true; };
  /** Moves to another game when needed. Returns true when this page has nothing more to do. */
  server.reroute = (kind, typed, connected, say) => {
    if (kind === 'create') return server.mode === 'here' ? false : leaving(say, () => go(null, 'create'));
    const to = readJoin(typed);
    if (!to) { say("Type the 6-character room code, or paste your friend's invite."); return true; }
    if (to.kind === 'code') { $('roomCodeInput').value = to.code; return connected ? false : leaving(say, () => go({ mode: 'code', code: to.code }, 'join', to.code)); } // the current game first: it may be a room right here
    unpackText(to.text).then((invite) => { if (invite?.kind === 'invite') leaving(say, () => go({ mode: 'text', text: to.text }, 'join', cleanCode(invite.room))); else say(invite ? 'That is a reply. It belongs in the invite window of the host.' : 'That invite is not complete. Copy all of it and try again.'); }); return true;
  };
  /** The current game does not know this code, so look for it on other computers. */
  server.elsewhere = (code, say) => server.code !== code && leaving(say, () => go({ mode: 'code', code }, 'join', code));
  /** Called with the room this player is in. A room on this computer becomes reachable by its code. */
  server.onRoom = (code, room) => {
    if (host && code !== left) { const first = !listed; listed = room; $('openGame').classList.remove('hidden'); if (first) setOpen(!keepPrivate()); else if (unlist) sayOpen(true); /* voice chat may have changed */ }
    if (!host || code === reachable) return; reachable = code; stop?.(); stop = null; navigator.wakeLock?.request('screen').catch(() => {}); // keep the host's computer awake
    p2p.hostByCode(code, letIn).then((end) => { if (reachable === code) stop = end; else end(); }, (e) => console.warn(`friends cannot join by code: ${e.message}`));
  };

  // ---- Server finder (finder.js). Every new game is listed, unless its host chose Private; that choice is remembered on this computer.
  const keepPrivate = () => { try { return localStorage.getItem('rg5.private') === '1'; } catch { return false; } };
  let listed = null, left = null /* the last room this player walked out of: a late message must not list it again */, unlist = null, search = 0, endSearch = null;
  const about = () => { const { code, players, maxPlayers, hostId, game } = listed; return { code, host: players.find((p) => p.id === hostId)?.name, players: players.length, bots: players.filter((p) => p.isBot).length, max: maxPlayers, playing: game?.phase !== 'LOBBY', version: __VERSION__ }; };
  const sayOpen = (on) => {
    const text = on ? `Anyone can find this game under Find open games. People who join can see your internet address${listed?.game?.settings?.voice ? ", and with voice chat on, the other players' too" : ''}.` : 'Only people with the room code or an invite can join.';
    if ($('openGameNote').textContent !== text) $('openGameNote').textContent = text;
  };
  const setOpen = (on) => {
    unlist?.then((end) => end(), () => {}); unlist = null; $(on ? 'openGamePublic' : 'openGamePrivate').checked = true;
    sayOpen(on);
    if (!on) return; const mine = unlist = p2p.openToAll(about);
    mine.catch((e) => { console.warn(`the game is not listed: ${e.message}`); if (unlist !== mine) return; setOpen(false); $('openGameNote').textContent = 'The game could not be listed, so only people with the room code can join. Press Everyone to try again.'; });
  };
  for (const id of ['openGamePublic', 'openGamePrivate']) $(id).addEventListener('change', () => { const on = $('openGamePublic').checked; try { localStorage.setItem('rg5.private', on ? '0' : '1'); } catch { /* storage is off */ } setOpen(on); });
  server.onLeave = () => { setOpen(false); left = listed?.code ?? left; listed = null; };

  const closeFinder = () => { search++; endSearch?.(); endSearch = null; $('finderPanel').classList.add('hidden'); };
  const row = (game) => {
    const line = document.createElement('div'), text = document.createElement('div'), name = document.createElement('strong'), info = document.createElement('small'), join = document.createElement('button');
    const full = game.players >= game.max, fits = sameGame(game.version, __VERSION__), bots = game.bots ? `, ${game.bots} of them ${game.bots === 1 ? 'a bot' : 'bots'}` : '';
    name.textContent = `${game.host}'s game`; info.textContent = `${game.players} of ${game.max} players${bots} · ${fits ? game.playing ? 'Match running, you can watch' : 'In the lobby' : `Version ${game.version}, you have ${__VERSION__}`}`;
    Object.assign(join, { type: 'button', className: fits && !full && !game.playing ? 'primary-btn' : 'secondary-btn', textContent: full ? 'Full' : game.playing ? 'Watch' : 'Join', disabled: full || !fits });
    join.dataset.code = game.code; join.addEventListener('click', () => { closeFinder(); $('roomCodeInput').value = game.code; $('joinRoomBtn').click(); });
    text.append(name, info); line.append(text, join); return line;
  };
  const showGames = (games, reached, since) => {
    const rank = (g) => (sameGame(g.version, __VERSION__) ? 0 : 4) + (g.players >= g.max ? 2 : 0) + (g.playing ? 1 : 0), held = document.activeElement?.dataset?.code;
    $('finderList').replaceChildren(...games.sort((a, b) => rank(a) - rank(b) || b.players - a.players || a.code.localeCompare(b.code)).map(row));
    if (held) $('finderList').querySelector(`[data-code="${held}"]`)?.focus(); // the list is drawn again while someone uses it with the keyboard
    $('finderState').textContent = games.length ? '' : Date.now() - since < 6000 ? 'Looking for games…' : reached ? 'No open games right now. This list updates by itself. To start one, create a game.' : 'The finder cannot be reached. Check your internet connection. Still trying…';
  };
  $('finderBtn').classList.remove('hidden');
  $('finderBtn').addEventListener('click', () => {
    closeFinder(); const mine = search, since = Date.now(); showGames([], 0, since); $('finderPanel').classList.remove('hidden');
    p2p.findGames((games, reached) => { if (search === mine) showGames(games, reached, since); }).then((end) => { if (search === mine) endSearch = end; else end(); }, (e) => { console.warn(`the finder stopped: ${e.message}`); if (search === mine) $('finderState').textContent = 'The finder did not start. Close it and try again.'; });
  });
  $('finderClose').addEventListener('click', closeFinder);
  $('finderPanel').addEventListener('keydown', (e) => { if (e.key === 'Escape') closeFinder(); });

  $('roomCodeInput').maxLength = 9000; $('roomCodeInput').placeholder = 'Room code or invite'; $('roomCodeInput').classList.add('any-text');
  $('inviteTextBtn').classList.toggle('hidden', !host);
  const state = (text) => { $('inviteState').textContent = text; };
  $('inviteTextBtn').addEventListener('click', async () => {
    made?.cancel(); made = null; $('inviteTitle').textContent = 'Invite one friend by text'; $('inviteHelp').textContent = '1. Copy this text and send it to one friend. They paste it where the room code goes.'; $('inviteOut').value = ''; $('inviteIn').value = ''; $('inviteBack').classList.remove('hidden'); state('Making the invite…'); $('invitePanel').classList.remove('hidden');
    const mine = made = await p2p.createInvite($('roomCodeDisplay').textContent); if ($('invitePanel').classList.contains('hidden')) { made = null; return mine.cancel(); } $('inviteOut').value = mine.text; state('');
    mine.opened.then((channel) => { letIn(channel); if (made === mine) { made = null; state('Your friend is in. Close this window, or press the button again to invite someone else.'); $('inviteOut').value = ''; $('inviteIn').value = ''; } }, () => {});
  });
  $('inviteAccept').addEventListener('click', async () => { if (!made) return state('This invite was already used. Close the window and make a new one.'); try { await made.accept($('inviteIn').value); state('Connecting…'); } catch { state('That is not the reply. Your friend sees it after pasting your invite.'); } });
  $('inviteCopy').addEventListener('click', () => { $('inviteOut').select(); navigator.clipboard.writeText($('inviteOut').value).then(() => state('Copied. Now send it.'), () => state('Press Ctrl+C or Cmd+C to copy.')); });
  $('inviteClose').addEventListener('click', () => { made?.cancel(); made = null; $('invitePanel').classList.add('hidden'); });
  if (import.meta.env.VITE_CHECK) globalThis.__rg5p2p = { ...p2p, unpackText }; // tests/app-check.js
  import('./window.js').then(({ setUpWindow }) => setUpWindow({ friends: () => friends.size, idle: () => Boolean(host) && !server.auto && !reachable }));
}

function showReply(text) {
  $('inviteTitle').textContent = 'Send this reply to your friend'; $('inviteHelp').textContent = 'Copy it and send it back. You are in as soon as your friend pastes it. Keep this window open.';
  $('inviteOut').value = text; $('inviteBack').classList.add('hidden'); $('inviteState').textContent = 'Waiting for your friend…'; $('invitePanel').classList.remove('hidden');
}
