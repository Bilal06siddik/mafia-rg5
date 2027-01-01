// Plays whole bot matches with the game's own server code on a fake clock, so it always follows the current rules.
// People talk and bluff, bots do not: treat the numbers as a comparison between setups, not a prediction.
// Usage: node tools/balance.mjs [matches per row]
import { createGame } from '../server/game.js';
const N = Number(process.argv[2]) || 500, MAX_TICKS = 200000;

let now = Date.now(), nextId = 0; const timers = new Map();
Date.now = () => now;
globalThis.setTimeout = (run, ms = 0) => { const id = ++nextId; timers.set(id, { at: now + ms, run }); return { id, unref() { return this; }, ref() { return this; } }; };
globalThis.clearTimeout = (handle) => { timers.delete(handle?.id ?? handle); };

const nothing = () => {}, channel = { emit: nothing, except: () => channel, to: () => channel }; channel.volatile = channel;
let connect; const io = { to: () => channel, on: (event, run) => { if (event === 'connection') connect = run; }, sockets: { sockets: new Map() } };
const { rooms, tick } = createGame(io, {});

function play(n, settings) {
  rooms.clear(); timers.clear();
  const send = {}, socket = { id: `host-${++nextId}`, data: {}, on: (event, run) => { send[event] = run; }, use: nothing, emit: nothing, join: nothing, leave: nothing, to: () => channel };
  connect(socket); send.createRoom({ name: 'Host', resumeToken: 'x'.repeat(30) }); send.updateSettings(settings); for (let i = 1; i < n; i++) send.addBot();
  const [room] = rooms.values(), g = room.game; Object.assign(room.players.get(socket.id), { isBot: true, route: [], wait: 0, plan: null }); send.startMatch();
  for (let ticks = 0; g.phase !== 'RESULTS'; ticks++) {
    if (ticks > MAX_TICKS || g.phase === 'LOBBY') throw new Error(`match stuck in ${g.phase}`);
    // Nobody moves in these phases: jump to the next timer.
    now = ['DISCUSSION', 'NIGHT_RESOLUTION', 'ROUND_COMPLETE'].includes(g.phase) ? Math.max(now + 100, Math.min(...[...timers.values()].map((t) => t.at))) : now + 100;
    for (const [id, t] of [...timers]) if (t.at <= now && timers.delete(id)) t.run();
    tick();
  }
  return { winner: g.winner, rounds: g.round };
}

console.log(`${N} bot matches per row, accurate to about ${Math.ceil(98 / Math.sqrt(N))} points\nplayers  optional roles    village   mafia  jester  rounds`);
for (const n of [5, 6]) for (const [label, settings] of [['none', {}], ['Jester', { jester: true }], ['Medium', { medium: true }], ['Jester + Medium', { jester: true, medium: true }]]) {
  const wins = { TOWN: 0, MAFIA: 0, JESTER: 0 }; let rounds = 0;
  for (let i = 0; i < N; i++) { const r = play(n, { jester: false, medium: false, ...settings }); wins[r.winner]++; rounds += r.rounds; }
  const pc = (x) => `${(100 * x / N).toFixed(1)}%`.padStart(6);
  console.log(`${String(n).padStart(7)}  ${label.padEnd(15)}   ${pc(wins.TOWN)}  ${pc(wins.MAFIA)}  ${pc(wins.JESTER)}  ${(rounds / N).toFixed(2).padStart(6)}`);
}
