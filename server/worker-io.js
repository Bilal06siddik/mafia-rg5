// The part of Socket.IO this game uses, for hosting a match inside the desktop app (src/host.worker.js), where Socket.IO itself cannot run.
// It speaks the same wire protocol (Engine.IO 4, WebSocket only, JSON only), so the page keeps the normal socket.io-client.
const PING_EVERY = 10000, PING_TIMEOUT = 8000, MAX_MESSAGE = 1e5;

export function createIo() {
  const sockets = new Map(), rooms = new Map();
  let onConnection = () => {}, pinger = null;

  const target = (names, skip = []) => ({
    get volatile() { return this; },
    except: (name) => target(names, [...skip, name]),
    emit(event, ...args) {
      const out = new Set(), packet = '42' + JSON.stringify([event, ...args]);
      for (const name of names) for (const s of rooms.get(name) || []) out.add(s);
      for (const name of skip) for (const s of rooms.get(name) || []) out.delete(s);
      for (const s of out) s.raw(packet);
    }
  });

  function ping() {
    const now = Date.now();
    for (const s of [...sockets.values()]) if (now - s.seenAt > PING_EVERY + PING_TIMEOUT) s.end('ping timeout'); else s.raw('2');
  }

  class Socket {
    data = {}; handlers = new Map(); guards = []; joined = new Set(); seenAt = Date.now(); open = true;
    constructor(ws) { this.ws = ws; this.id = crypto.randomUUID(); this.join(this.id); }
    raw(text) { if (this.open) try { this.ws.send(text); } catch { /* closing: the close event follows */ } }
    on(event, handler) { this.handlers.set(event, handler); return this; }
    use(guard) { this.guards.push(guard); return this; }
    emit(event, ...args) { this.raw('42' + JSON.stringify([event, ...args])); return true; }
    to(name) { return target([name], [this.id]); }
    join(names) { for (const n of [names].flat()) { if (!rooms.has(n)) rooms.set(n, new Set()); rooms.get(n).add(this); this.joined.add(n); } }
    leave(name) { const r = rooms.get(name); r?.delete(this); if (r && !r.size) rooms.delete(name); this.joined.delete(name); }
    disconnect() { this.raw('41'); this.end('server namespace disconnect'); }
    end(reason) {
      if (!this.open) return; this.open = false; sockets.delete(this.id); for (const n of [...this.joined]) this.leave(n);
      if (!sockets.size) { clearInterval(pinger); pinger = null; }
      try { this.ws.close(1000); } catch { /* already closed */ }
      this.handlers.get('disconnect')?.(reason);
    }
    receive(id, args) {
      const run = (i) => { if (i < this.guards.length) return this.guards[i](args, (err) => { if (!err) run(i + 1); });
        const [event, ...rest] = args; if (event === 'disconnect') return; // reserved: only the server raises it
        if (id !== '') { let sent = false; rest.push((...reply) => { if (!sent) { sent = true; this.raw(`43${id}${JSON.stringify(reply)}`); } }); }
        this.handlers.get(event)?.(...rest); };
      run(0);
    }
  }

  /** Takes over one player's connection: anything with send, close and the events message, close and error, like a WebSocket. */
  function attach(ws) {
    let socket = null;
    ws.send('0' + JSON.stringify({ sid: crypto.randomUUID(), upgrades: [], pingInterval: PING_EVERY, pingTimeout: PING_TIMEOUT, maxPayload: MAX_MESSAGE }));
    const late = setTimeout(() => { if (!socket) try { ws.close(1000); } catch { /* gone */ } }, 15000);
    ws.addEventListener('message', ({ data }) => {
      if (typeof data !== 'string' || data.length > MAX_MESSAGE) { if (socket) socket.end('bad message'); else ws.close(1009); return; }
      if (socket) { if (!socket.open) return; socket.seenAt = Date.now(); }
      if (data.startsWith('40') && !socket) {
        clearTimeout(late); socket = new Socket(ws); sockets.set(socket.id, socket); pinger ??= setInterval(ping, PING_EVERY);
        socket.raw('40' + JSON.stringify({ sid: socket.id })); onConnection(socket);
      } else if (!socket || data === '3') return;
      else if (data === '41' || data === '1') socket.end('client namespace disconnect');
      else if (data.startsWith('42')) {
        const [, id, json] = data.match(/^42(\d*)([\s\S]*)$/); let args; try { args = JSON.parse(json); } catch { return socket.end('parse error'); }
        if (Array.isArray(args) && typeof args[0] === 'string') socket.receive(id, args);
      }
    });
    const gone = () => { clearTimeout(late); socket?.end('transport close'); };
    ws.addEventListener('close', gone); ws.addEventListener('error', gone);
  }

  return { sockets: { sockets }, to: (name) => target([name]), on(event, handler) { if (event === 'connection') onConnection = handler; }, attach };
}
