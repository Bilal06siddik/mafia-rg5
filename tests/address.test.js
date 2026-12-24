import test from 'node:test';
import assert from 'node:assert/strict';
import { readAddress } from '../shared/address.js';

test('a typed address on the same network gets http and the game port', () => {
  for (const typed of ['192.168.1.20', ' 192.168.1.20:3001 ', 'http://192.168.1.20:3001', 'http://192.168.1.20:3001/']) assert.deepEqual(readAddress(typed), { url: 'http://192.168.1.20:3001', room: '' }, typed);
  assert.equal(readAddress('192.168.1.20:52344').url, 'http://192.168.1.20:52344');
  assert.equal(readAddress('192.168.1.20:80').url, 'http://192.168.1.20');
  assert.equal(readAddress('ahmeds-mac.local').url, 'http://ahmeds-mac.local:3001');
  assert.equal(readAddress('GAMING-PC').url, 'http://gaming-pc:3001');
});

test('an invite link brings its room code along', () => {
  assert.deepEqual(readAddress('http://192.168.1.20:3001/?room=abc234'), { url: 'http://192.168.1.20:3001', room: 'ABC234' });
  assert.deepEqual(readAddress('https://some-tunnel.trycloudflare.com/?room=ABC234'), { url: 'https://some-tunnel.trycloudflare.com', room: 'ABC234' });
  assert.equal(readAddress('some-tunnel.trycloudflare.com').url, 'https://some-tunnel.trycloudflare.com');
  assert.equal(readAddress('http://192.168.1.20:3001/?room=AB').room, '');
});

test('anything that is not a web address is refused', () => {
  for (const typed of ['', '   ', null, undefined, 'hello there', 'file:///etc/passwd', 'javascript://x', 'http://', 'http://a:b@192.168.1.20', '192.168.1.20:99999']) assert.equal(readAddress(typed), null, String(typed));
});
