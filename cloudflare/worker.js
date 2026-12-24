import { DurableObject } from 'cloudflare:workers';
import { createGame } from '../server/game.js';
import { createIo } from './io.js';

// One Durable Object holds every room in memory, like the normal server does. Page and models are static files (wrangler.jsonc).
export class GameServer extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.io = createIo(); this.game = createGame(this.io, env); this.startedAt = Date.now(); this.ticker = null;
  }
  // The clock only runs while someone is connected or a room is open, so an empty server can sleep and costs nothing.
  wake() {
    this.idle = 0;
    this.ticker ??= setInterval(() => {
      // A new connection needs a moment before it counts, so stop only after 30 quiet seconds.
      this.idle = this.io.sockets.sockets.size || this.game.rooms.size ? 0 : this.idle + 1;
      if (this.idle > 300) { clearInterval(this.ticker); this.ticker = null; return; }
      this.game.tick();
    }, 100);
  }
  async fetch(request) {
    if (new URL(request.url).pathname === '/health') return Response.json({ ok: true, service: 'mafia-rg5-server', rooms: this.game.rooms.size, uptime: Math.floor((Date.now() - this.startedAt) / 1000) }, { headers: { 'cache-control': 'no-store' } });
    const { 0: client, 1: server } = new WebSocketPair();
    server.accept(); this.io.attach(server); this.wake();
    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== '/health' && !pathname.startsWith('/socket.io/')) return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
    if (pathname !== '/health' && request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return Response.json({ code: 0, message: 'WebSocket only' }, { status: 400 });
    // The hint picks where the server first starts; after that it stays there.
    return env.GAME.get(env.GAME.idFromName('main'), { locationHint: env.REGION || 'weur' }).fetch(request);
  }
};
