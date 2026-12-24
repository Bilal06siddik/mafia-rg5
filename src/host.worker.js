// The game server of a match hosted in the desktop app. A worker keeps its clock running at full speed when the window is minimised.
// Every player, the host included, arrives as one MessagePort that carries text; null means the connection has ended.
import { createGame } from '../server/game.js';
import { createIo } from '../server/worker-io.js';

const io = createIo(), game = createGame(io, {});
setInterval(game.tick, 100);
self.onmessage = ({ ports: [port] }) => {
  const heard = { message: [], close: [], error: [] }, tell = (kind, event) => heard[kind].forEach((f) => f(event)); let open = true;
  port.onmessage = ({ data }) => { if (!open) return; if (data === null) { open = false; port.close(); tell('close'); } else tell('message', { data }); };
  io.attach({ send: (text) => port.postMessage(text), close: () => { if (open) { open = false; port.postMessage(null); tell('close'); } }, addEventListener: (kind, f) => heard[kind].push(f) });
};
