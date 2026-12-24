// Which game server to talk to. In a browser it is always the one the page came from. In the desktop app (desktop/main.js)
// the page is part of the app, so the player chooses: host the game inside this app, or join a friend's computer.
import { readAddress } from '../shared/address.js';

const KEY = 'rg5.server'; // 'here' or a friend's address
const app = globalThis.rg5app;
const load = () => { try { return localStorage.getItem(KEY) || 'here'; } catch { return 'here'; } };
const $ = (id) => document.getElementById(id);

async function resolveServer() {
  if (!app) {
    // A localhost address only opens on this computer, so there is no link worth sending.
    const link = /^(localhost|127\.|\[::1\])/.test(location.hostname) ? null : location.origin + location.pathname;
    return { url: import.meta.env.VITE_SERVER_URL || location.origin, link, offline: 'The game server is not answering. Ask the host if the game is still running.' };
  }
  const choice = load(), friend = choice === 'here' ? null : readAddress(choice);
  if (!friend) {
    try {
      const { port, addresses } = await app.host();
      return { mode: 'here', url: `http://127.0.0.1:${port}`, link: addresses.length ? `http://${addresses[0]}:${port}/` : null, note: addresses.length ? `Friends on your Wi-Fi can join at ${addresses[0]}:${port}. Keep this app open while you play.` : 'This computer is not on a network, so only you and bots can play.', offline: 'The game inside this app stopped. Close the app and open it again.' };
    } catch (e) { console.warn(`could not host: ${e.message}`); return { mode: 'here', url: 'http://127.0.0.1:3001', link: null, note: '', offline: 'This computer could not start a game. Close the app and open it again.' }; }
  }
  app.stopHosting();
  return { mode: 'friend', url: friend.url, link: `${friend.url}/`, address: friend.url.replace(/^http:\/\//, ''), note: '', offline: `No game found at ${friend.url.replace(/^https?:\/\//, '')}. Check the address, and that your friend's game is open.` };
}

export const server = await resolveServer();

// Changing the server reloads the page, so nothing from the old one can be left behind.
function use(value, room = '') { try { localStorage.setItem(KEY, value); } catch { /* private mode */ } location.search = room ? `?room=${room}` : ''; if (!room && !location.search) location.reload(); }

if (app) {
  const choice = $('serverChoice'), row = $('friendRow'), address = $('friendAddress'), note = $('serverNote');
  $('serverPicker').classList.remove('hidden');
  choice.value = server.mode; address.value = server.address || ''; note.textContent = server.note;
  const show = () => row.classList.toggle('hidden', choice.value !== 'friend'); show();
  choice.addEventListener('change', () => { show(); if (choice.value !== 'friend') use(choice.value); else { note.textContent = 'Type the address your friend sees, or paste their invite link.'; address.focus(); } });
  const connect = () => { const found = readAddress(address.value); if (found) use(found.url, found.room); else note.textContent = 'That is not an address. It looks like 192.168.1.20:3001.'; };
  $('friendConnect').addEventListener('click', connect);
  address.addEventListener('keydown', (e) => { if (e.key === 'Enter') connect(); });
}
