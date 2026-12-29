import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../server/game.js';
import { silentReason } from '../shared/voice.js';
import { voiceFromAbove } from '../shared/ghosts.js';
import { formatMicDiag, micHelp, micNote, whereAmI, whyNot } from '../src/mic-help.js';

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
test('voice chat: on by default, only the host can turn it off; the server passes messages only between players who take part', () => {
  const sit = table(), [host, friend, other, outsider] = ['host', 'friend', 'other', 'outsider'].map(sit);
  const { room } = host.say('createRoom', { name: 'Host' }); for (const p of [friend, other]) assert.ok(p.say('joinRoom', { name: p.id, code: room.code }).ok);
  outsider.say('createRoom', { name: 'Else' }); outsider.say('updateSettings', { voice: true }); outsider.say('voiceState', { key: 'key-outsider', mic: 'on' });
  const voices = () => Object.fromEntries(host.room().players.map((p) => [p.id, p.voice]));
  assert.equal(room.game.settings.voice, true); host.say('updateSettings', { voice: false }); friend.say('voiceState', { key: 'key-friend', mic: 'on' }); assert.equal(voices()[friend.id], null);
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

test('microphone help: says where the question is, and how to undo a no, for the app and each browser', () => {
  const win = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
  const places = { winApp: whereAmI(`${win} Edg/140.0.0.0`, true), macApp: whereAmI(mac, true), chrome: whereAmI(win, false), edge: whereAmI(`${win} Edg/140.0.0.0`, false), safari: whereAmI(`${mac} Version/18.0 Safari/605.1.15`, false), firefox: whereAmI('Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0', false) };
  assert.deepEqual(['chrome', 'edge', 'safari', 'firefox'].map((k) => places[k].browser), ['Chrome', 'Edge', 'Safari', 'Firefox']);
  assert.deepEqual(Object.keys(places).filter((k) => micHelp('waiting', places[k]).corner), ['winApp', 'chrome', 'edge', 'firefox'], 'where the question is at the top left');
  for (const [name, where] of Object.entries(places)) for (const kind of ['ask', 'waiting', 'unanswered', 'blocked', 'system', 'missing', 'busy', 'insecure', 'silent']) { const h = micHelp(kind, where); assert.ok(h.title && h.text && h.later, `${name} ${kind}`); assert.doesNotMatch(JSON.stringify(h), /undefined|null/); }
  const no = (message = 'Permission denied') => ({ name: 'NotAllowedError', message });
  assert.equal(whyNot(no(), 'denied', true, places.chrome), 'blocked'); assert.equal(whyNot(no('Permission dismissed'), 'prompt', false, places.chrome), 'unanswered');
  assert.equal(whyNot(no('Permission denied by system'), 'granted', true, places.winApp), 'system'); assert.equal(whyNot(no(), '', false, places.macApp), 'system'); assert.equal(whyNot(no(), 'prompt', true, places.firefox), 'blocked', 'nobody can answer that quickly');
  assert.equal(whyNot({ name: 'NotFoundError' }, 'prompt', true, places.chrome), 'missing'); assert.equal(whyNot({ name: 'NotReadableError' }, 'granted', true, places.chrome), 'busy');
});

test('microphone check: warns about a silent microphone, but not before the player had time to speak', () => {
  const note = (more) => micNote({ muted: false, cut: false, heard: false, seconds: 0, ...more }, { windows: true });
  assert.equal(note({ seconds: 3 }).silent, undefined); assert.equal(note({ seconds: 8 }).silent, true); assert.match(note({ seconds: 8 }).text, /hears nothing/);
  assert.equal(note({ heard: true, seconds: 60 }).silent, undefined); assert.match(note({ heard: true, cut: true }).text, /mute switch/);
  assert.match(note({ muted: true, heard: true }).text, /press M to talk/); assert.equal(note({ muted: true, seconds: 8 }).silent, true, 'a muted player is warned too');
});
test('microphone diagnostics: classifies pure digital silence, system mute, low gain, and working signal', () => {
  const zero = formatMicDiag({ label: 'Headset Mic', readyState: 'live', trackMuted: false, raw: true, sampleRate: 48000, channels: 1, acState: 'running', level: 0, peak: 0, permission: 'granted', devices: ['Headset Mic', 'Webcam'] });
  assert.match(zero, /pure digital silence/); assert.match(zero, /raw \/ no filters/); assert.match(zero, /48000 Hz/); assert.match(zero, /Input devices \(2\)/);
  assert.match(formatMicDiag({ label: 'Mic', trackMuted: true, peak: 0 }), /muted by Windows or headset/);
  assert.match(formatMicDiag({ label: 'Mic', peak: 0.004 }), /very faint signal/);
  assert.match(formatMicDiag({ label: 'Mic', peak: 0.05 }), /signal detected/);
  assert.match(formatMicDiag({ error: 'NotReadableError: Device in use' }), /NotReadableError/);
});

test('a ghost hears the living normally close by, and quieter and more muffled the farther it flies', () => {
  for (const d of [0, 3, 7]) assert.deepEqual(voiceFromAbove(d), { gain: 1, cut: 20000 }, `${d} m`);
  const [near, middle, far] = [7, 15, 26].map(voiceFromAbove);
  for (const [a, b] of [[near, middle], [middle, far]]) assert.ok(a.gain > b.gain && a.cut > b.cut);
  assert.deepEqual(voiceFromAbove(60), far); assert.ok(far.gain >= .3, 'still audible from the edge of the village');
});
