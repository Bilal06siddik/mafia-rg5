import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../server/game.js';
import { silentReason } from '../shared/voice.js';

test('voice chat: sleepers are silent, at night all the living are, and only ghosts hear ghosts', () => {
  const player = (id, more) => ({ id, alive: true, sleeping: false, connected: true, ...more });
  const state = (phase) => ({ phase, players: [player('up'), player('bed', { sleeping: true }), player('dead', { alive: false }), player('gone', { connected: false }), player('ghost', { alive: false }), player('watcher', { alive: false, spectator: true })] });
  const heard = (phase, by = 'up') => ['up', 'bed', 'dead', 'gone', 'stranger', 'watcher'].filter((id) => !silentReason(state(phase), id, by));
  for (const phase of ['ROLE_CONFIRMATION', 'RETURN_HOME', 'MORNING', 'DISCUSSION', 'VOTING', 'ROUND_COMPLETE']) assert.deepEqual(heard(phase), ['up'], phase);
  for (const phase of ['NIGHT_ACTIONS', 'NIGHT_RESOLUTION', 'SOMETHING_NEW']) assert.deepEqual(heard(phase), [], phase);
  for (const phase of ['LOBBY', 'RESULTS']) assert.deepEqual(heard(phase), ['up', 'bed', 'dead', 'watcher'], phase);
  for (const phase of ['RETURN_HOME', 'DISCUSSION', 'VOTING']) { assert.deepEqual(heard(phase, 'ghost'), ['up', 'dead'], phase); assert.deepEqual(heard(phase, 'watcher'), ['up'], phase); }
  for (const phase of ['NIGHT_ACTIONS', 'NIGHT_RESOLUTION']) assert.deepEqual(heard(phase, 'ghost'), ['dead'], phase);
  assert.equal(silentReason(state('NIGHT_ACTIONS'), 'dead'), null, 'a ghost may speak'); assert.equal(silentReason(state('NIGHT_ACTIONS'), 'dead', 'bed'), 'out'); assert.equal(silentReason(state('NIGHT_ACTIONS'), 'watcher'), 'out'); assert.equal(silentReason(state('NIGHT_ACTIONS'), 'up'), 'asleep'); assert.equal(silentReason(null, 'up'), 'away');
});

// The game with stand-in connections: enough to see who is told what.
function table() {
  const sockets = new Map(); let connected;
  const to = (name) => ({ get volatile() { return this; }, except: () => to(name), emit(event, data) { for (const s of sockets.values()) if (s.rooms.has(name)) s.heard.push([event, data]); } });
  createGame({ to, on: (_, f) => { connected = f; }, sockets: { sockets } });
  return (name) => {
    const handlers = {}, s = { id: `socket-${name}`, data: {}, rooms: new Set(), heard: [], on: (e, f) => { handlers[e] = f; }, use() {}, emit: (e, d) => s.heard.push([e, d]), join: (r) => [r].flat().forEach((x) => s.rooms.add(x)), leave: (r) => s.rooms.delete(r), to, disconnect() {} };
    sockets.set(s.id, s); connected(s);
    return { id: s.id, say: (e, d) => { let answer; handlers[e](d, (a) => { answer = a; }); return answer; }, signals: () => s.heard.filter(([e]) => e === 'voiceSignal').map(([, d]) => d), room: () => s.heard.filter(([e]) => e === 'roomUpdated').at(-1)[1] };
  };
}
test('voice chat: off until the host turns it on; the server passes messages only between players who take part', () => {
  const sit = table(), [host, friend, other, outsider] = ['host', 'friend', 'other', 'outsider'].map(sit);
  const { room } = host.say('createRoom', { name: 'Host' }); for (const p of [friend, other]) assert.ok(p.say('joinRoom', { name: p.id, code: room.code }).ok);
  outsider.say('createRoom', { name: 'Else' }); outsider.say('updateSettings', { voice: true }); outsider.say('voiceState', { key: 'key-outsider', mic: 'on' });
  const voices = () => Object.fromEntries(host.room().players.map((p) => [p.id, p.voice]));
  assert.equal(room.game.settings.voice, false); friend.say('voiceState', { key: 'key-friend', mic: 'on' }); assert.equal(voices()[friend.id], null);
  friend.say('updateSettings', { voice: true }); assert.equal(host.room().game.settings.voice, false, 'only the host changes rules');
  host.say('updateSettings', { voice: true }); host.say('voiceState', { key: 'key-host-1', mic: 'none' }); friend.say('voiceState', { key: 'key-friend', mic: 'on' });
  other.say('voiceState', { key: '<b>', mic: 'on' }); other.say('voiceState', { key: 'key-other', mic: 'loud' });
  assert.deepEqual(voices(), { [host.id]: { key: 'key-host-1', mic: 'none' }, [friend.id]: { key: 'key-friend', mic: 'on' }, [other.id]: null });
  friend.say('voiceSignal', { to: host.id, data: 'hi' }); assert.deepEqual(host.signals(), [{ from: friend.id, data: 'hi' }]);
  friend.say('voiceSignal', { to: other.id, data: 'hi' }); other.say('voiceSignal', { to: host.id, data: 'hi' }); friend.say('voiceSignal', { to: outsider.id, data: 'hi' }); outsider.say('voiceSignal', { to: host.id, data: 'hi' }); friend.say('voiceSignal', { to: host.id, data: 'x'.repeat(20001) }); friend.say('voiceSignal', { to: host.id, data: {} });
  assert.equal(other.signals().length + outsider.signals().length, 0); assert.equal(host.signals().length, 1);
  friend.say('voiceState', { key: 'key-friend', mic: 'muted' }); assert.equal(voices()[friend.id].mic, 'muted');
  host.say('updateSettings', { voice: false }); assert.deepEqual(Object.values(voices()), [null, null, null]); friend.say('voiceSignal', { to: host.id, data: 'hi' }); assert.equal(host.signals().length, 1);
  outsider.say('leaveRoom'); for (const p of [host, friend, other]) p.say('leaveRoom');
});
