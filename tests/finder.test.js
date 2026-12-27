import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanListing } from '../shared/invite.js';

const good = { type: 'game', code: 'ABC123', host: 'Dana', players: 3, bots: 1, max: 12, playing: false, version: '0.27.2' };

// A relay in memory: passes every event on to everyone who listens, like the public ones do.
const lines = new Set();
globalThis.WebSocket = class {
  readyState = 0;
  constructor() { setTimeout(() => { this.readyState = 1; lines.add(this); this.onopen(); }, 5); }
  send(text) { const [type, event] = JSON.parse(text); if (type === 'EVENT') for (const l of lines) setTimeout(() => l.onmessage?.({ data: JSON.stringify(['EVENT', 'rg5', event]) }), 1); }
  close() { this.readyState = 3; lines.delete(this); this.onclose?.(); }
};
const { findGames, openToAll } = await import('../src/finder.js'), { meet } = await import('../src/relay.js');
const until = async (what, f) => { for (const end = Date.now() + 15000; Date.now() < end;) { if (f()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(`timed out: ${what}`); };

test('A listing from a stranger is reduced to what the finder shows, or refused', () => {
  assert.deepEqual(cleanListing({ ...good, extra: 'x' }), { code: 'ABC123', host: 'Dana', players: 3, bots: 1, max: 12, playing: false, version: '0.27.2' });
  assert.equal(cleanListing({ ...good, host: ` \u202e\u0000${'x'.repeat(50)}\n` }).host, 'x'.repeat(18)); assert.equal(cleanListing({ ...good, host: undefined }).host, 'Guest');
  for (const bad of [null, {}, { ...good, code: 'abc' }, { ...good, code: ['ABC123'] }, { ...good, players: 13 }, { ...good, players: 0 }, { ...good, players: '3' }, { ...good, bots: 4 }, { ...good, max: 99 }, { ...good, version: 'new' }, { ...good, version: undefined }]) assert.equal(cleanListing(bad), null, JSON.stringify(bad));
});

test('An open game appears in the finder with its current state, and leaves the list when the host closes it', async () => {
  let players = 3, seen = null; const close = await openToAll(() => ({ ...good, players })), stop = await findGames((games) => { seen = games; });
  await until('the game', () => seen?.length === 1); assert.equal(seen[0].host, 'Dana');
  players = 5; await until('the new number of players', () => seen[0]?.players === 5);
  const stranger = await meet('mafia-rg5 open games', () => {}); await until('the stranger', () => stranger.reached()); // cannot take down someone else's game
  await stranger.say({ type: 'gone' }); await stranger.say({ type: 'game', code: '<b>' }); await stranger.say(null); await new Promise((r) => setTimeout(r, 100)); assert.equal(seen.length, 1); stranger.close();
  close(); await until('the game to go', () => seen.length === 0); stop(); assert.equal(lines.size, 0, 'a connection was left open');
});
