// The game server of a match hosted in the desktop app. A worker keeps its clock running at full speed when the window is minimised.
// Every player, the host included, arrives as one MessagePort that carries text; null means the connection has ended.
import { createGame } from '../server/game.js';
import { createIo } from '../server/worker-io.js';

const io = createIo();
let game = null;
function start(records = null) {
  if (game) return;
  game = createGame(io, records ? { RECORDS: records } : {});
  setInterval(game.tick, 100);
}
self.onmessage = ({ data, ports: [port] }) => {
  if (data?.type === 'initRecords') {
    const bookId = typeof data.bookId === 'string' && data.bookId ? data.bookId : 'desktop';
    const books = data.books && typeof data.books === 'object' ? data.books : {};
    start({
      id: bookId,
      load: () => ({ mine: books[bookId] || null, others: [], synced: books }),
      save: (saved) => self.postMessage({ type: 'saveRecordBook', bookId, data: saved }),
      saveOther: (otherId, saved) => self.postMessage({ type: 'saveRecordBook', bookId: otherId, data: saved }),
    });
    return;
  }
  if (!port) return;
  if (!game) start();
  const heard = { message: [], close: [], error: [] }, tell = (kind, event) => heard[kind].forEach((f) => f(event)); let open = true;
  port.onmessage = ({ data: msg }) => { if (!open) return; if (msg === null) { open = false; port.close(); tell('close'); } else tell('message', { data: msg }); };
  io.attach({ send: (text) => port.postMessage(text), close: () => { if (open) { open = false; port.postMessage(null); tell('close'); } }, addEventListener: (kind, f) => heard[kind].push(f) });
};
