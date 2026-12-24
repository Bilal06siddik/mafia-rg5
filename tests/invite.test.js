import test from 'node:test';
import assert from 'node:assert/strict';
import { packText, readJoin, sameGame, unpackText } from '../shared/invite.js';

const sdp = `v=0\r\no=- 46117317 2 IN IP4 127.0.0.1\r\n${'a=candidate:1 1 udp 2113937151 192.168.1.20 54321 typ host\r\n'.repeat(6)}`;

test('an invite text survives a trip through a chat app', async () => {
  const text = await packText({ kind: 'invite', room: 'ABC234', sdp }); assert.match(text, /^RG5-[\w-]+$/);
  assert.deepEqual(await unpackText(text), { kind: 'invite', room: 'ABC234', sdp });
  assert.equal((await unpackText(`  ${text.slice(0, 60)}\n${text.slice(60)}\n`)).room, 'ABC234');
});

test('damaged and foreign texts are refused', async () => {
  const text = await packText({ kind: 'invite', room: 'ABC234', sdp });
  for (const bad of ['', null, 'hello', 'RG5-abc', text.slice(0, -30), await packText({ kind: 'other', sdp }), await packText({ kind: 'reply' })]) assert.equal(await unpackText(bad), null, String(bad).slice(0, 40));
});

test('the join box understands codes, links and invite texts', () => {
  assert.deepEqual(readJoin(' abc234 '), { kind: 'code', code: 'ABC234' });
  assert.deepEqual(readJoin('http://192.168.1.20:3001/?room=ABC234'), { kind: 'code', code: 'ABC234' });
  assert.equal(readJoin('RG5-abcdef').kind, 'text');
  for (const bad of ['', 'two words', 'ABC2345', 'http://x/?room=ABC2345', null]) assert.equal(readJoin(bad), null);
});

test('only versions with the same rules play together', () => { assert.ok(sameGame('0.19.0', '0.19.7')); assert.ok(!sameGame('0.19.0', '0.20.0')); });
