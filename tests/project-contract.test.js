import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { CLASSICS } from '../shared/wardrobe.js';

const root = resolve(import.meta.dirname, '..');
const server = ['server.js', 'server/game.js'].map((f) => readFileSync(resolve(root, f), 'utf8')).join('\n');
const client = readFileSync(resolve(root, 'src/main.js'), 'utf8').replace(/\r\n/g, '\n'); // Windows checkouts
const html = readFileSync(resolve(root, 'index.html'), 'utf8');

test('server and client JavaScript parse successfully', () => {
  for (const file of ['server.js', 'server/game.js', 'server/worker-io.js', 'src/main.js', 'src/scenery.js', 'src/post.js', 'src/desktop.js', 'src/p2p.js', 'src/relay.js', 'src/voice.js', 'src/mic-help.js', 'src/ghosts.js', 'shared/ghosts.js', 'src/window.js', 'src/host.worker.js']) {
    const result = spawnSync(process.execPath, ['--check', resolve(root, file)], { encoding: 'utf8' });
    assert.equal(result.status, 0, `${file}: ${result.stderr}`);
  }
});

test('secret roles are sent privately and excluded from public game state', () => {
  assert.match(server, /io\.to\(playerId\)\.emit\('privateRole'/);
  const publicState = server.match(/function publicGameState\(room[^)]*\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
  assert.ok(publicState.length > 0);
  assert.doesNotMatch(publicState, /roles\s*:/);
  assert.doesNotMatch(publicState, /\.roles\.(?:get|entries|values)/);
});

test('night infiltration requires a sleeping target and bedroom proximity', () => {
  assert.match(server, /g\.sleeping\.has\(targetId\)/);
  assert.match(server, /nearHouseInterior\([^)]*actor,victim\.house,2\.6\)/);
});

test('night resolution protects targets atomically and a Mafia split still kills one of the top targets', () => {
  assert.match(server, /resolveNightActions\(\{actions:g\.actions,alive:g\.alive,roles:g\.roles\}\)/); // behaviour itself: tests/rules.test.js
  assert.match(server, /function nextNightTurn\(room\)/);
});

test('phases 4–8 systems have server/client event paths', () => {
  for (const event of ['sleepAtHome', 'worldInteraction', 'playerGesture', 'updateSettings', 'inspectNearbyEvidence']) {
    assert.ok(server.includes(`socket.on('${event}'`), `server handler missing: ${event}`);
    assert.ok(client.includes(`emit('${event}'`), `client emitter missing: ${event}`);
  }
  for (const event of ['privateEvidence', 'weatherChanged', 'playerSleep', 'worldObjectState', 'hostAnnouncement']) {
    assert.ok(server.includes(`'${event}'`), `server event missing: ${event}`);
    assert.ok(client.includes(`'${event}'`), `client listener missing: ${event}`);
  }
});

test('voice chat is a lobby option that starts switched off, and sound never passes through the server', () => {
  assert.match(server, /DEFAULT_SETTINGS = \{[^}]*voice: false/);
  assert.match(html, /<input id="settingVoice" type="checkbox"> /);
  assert.doesNotMatch(server, /getUserMedia|RTCPeerConnection|LiveKit|mediasoup/i);
});

test('all literal client DOM selectors resolve to unique HTML IDs', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
  const idSet = new Set(ids);
  assert.equal(idSet.size, ids.length, 'duplicate HTML id found');
  const refs = [...client.matchAll(/(?:querySelector\('#|getElementById\(')([A-Za-z0-9_-]+)/g)].map(m => m[1]);
  const missing = [...new Set(refs)].filter(id => !idSet.has(id));
  assert.deepEqual(missing, []);
});

test('night position replication is viewer-scoped and radius-limited', () => {
  assert.match(server, /function publicRoom\(room, viewerId=null\)/);
  assert.match(server, /position: night && viewerId .*>16 \? null/);
  assert.match(server, /function relayMove\(room,id,movement\)/); // behaviour: tests/integration.test.js I and L
});

test('public door/window state does not disclose the interacting player id', () => {
  assert.match(server, /emit\('doorState',\{house,open,quiet:Boolean\(quiet\)\}\)/);
  assert.match(server, /socket\.to\(code\)\.emit\('worldObjectState',\{kind:payload\.kind,house:payload\.house,side:payload\.side,open:payload\.open\}\)/);
});

test('house owners are public; only walking night roles receive the target list', () => {
  const publicRoom = server.match(/function publicRoom\(room, viewerId=null\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
  assert.ok(publicRoom.length > 0);
  assert.match(publicRoom, /house\s*:\s*p\.house/);
  assert.match(server, /targetHomes=\['MAFIA','DOCTOR','BODYGUARD'\]\.includes\(role\)/);
  assert.match(server, /io\.to\(playerId\)\.emit\('privateRole'/);
});

test('rotated houses face the village and use oriented collision footprints', () => {
  assert.match(client, /function buildVillage\(n\)/);
  assert.match(client, /createHouse\(i\+1,Math\.sin\(a\)\*houseRadius,Math\.cos\(a\)\*houseRadius,a\+Math\.PI,layoutGroup\)/);
  assert.match(client, /obb:true/);
  assert.match(client, /function intersectCollider\(/);
  assert.match(client, /function localHousePoint\(/);
});

test('interaction selection is facing-aware and checks obstruction', () => {
  assert.match(client, /viewForward\.dot\(direction\)/);
  assert.match(client, /if\(occluded\)continue/);
  assert.match(client, /const doorPos=localHousePoint/);
});

test('Votes and night choices are only sent after a confirmation', () => {
  const confirm = client.match(/function confirmChoice\(\)\{.*\}/)?.[0] ?? '';
  assert.match(confirm, /submitVote\(choice\)/); assert.match(confirm, /submitNightAction\(choice\)/);
  const calls = client.replace(confirm, '').replace("if(t.kind==='kill')", '').replace('submitNightAction(t.id)', '').match(/(?<!function )\b(?:submitVote|submitNightAction)\(/g) ?? [];
  assert.deepEqual(calls, [], 'a choice is sent without a confirmation');
});

test('No code is switched off by a comment in the middle of a line', () => {
  for (const f of ['server.js', 'server/game.js', 'server/rules.js', 'server/botbrain.js', 'server/worker-io.js', 'shared/world.js', 'shared/invite.js', 'shared/wardrobe.js', 'shared/dreams.js', 'src/host.worker.js', ...['main', 'ui', 'avatar', 'dances', 'audio', 'sounds', 'ambience', 'music', 'fx', 'house', 'props', 'art', 'scenery', 'post', 'desktop', 'p2p', 'relay', 'window', 'wear', 'closet', 'dreams', 'dreamboard'].map((n) => `src/${n}.js`)])
    readFileSync(resolve(root, f), 'utf8').split('\n').forEach((line, i) => { const m = /[;{}]\s*\/\/ (.*)$/.exec(line); if (m) assert.ok(!/[\w)\]]\s*=[^=>]|\w\(.*\);|;\s*\w+[.(]/.test(m[1]), `${f}:${i + 1} has code after a comment`); });
  assert.match(readFileSync(resolve(root, 'src/main.js'), 'utf8'), /^ localCharacter\.head\.visible=[^\n/]*localCharacter\.update\(dt,/m);
});
test('every character model has the full skeleton and valid weights, and the shared file has all the clips the game plays', () => {
  const avatar = readFileSync(new URL('../src/avatar.js', import.meta.url), 'utf8'), names = CLASSICS;
  const clips = new Set([...avatar.matchAll(/'((?:Idle|Walking|Running|Sit|Lie|Death|Cheer|Throw|Interact|Hit|Use)\w*)'/g)].map((m) => m[1])); assert.equal(names.length, 5); assert.ok(clips.size > 10);
  const ab = readFileSync(new URL('../public/models/chars/rig.glb', import.meta.url)), have = new Set(JSON.parse(ab.subarray(20, 20 + ab.readUInt32LE(12))).animations.map((a) => a.name)); for (const c of clips) assert.ok(have.has(c), `rig.glb is missing ${c}`);
  for (const n of names) {
    const b = readFileSync(new URL(`../public/models/chars/${n}.glb`, import.meta.url)), len = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + len)), bin = b.subarray(28 + len);
    assert.ok(!g.animations, `${n} should use the clips in rig.glb`);
    const bones = g.skins[0].joints.map((j) => g.nodes[j].name); for (const x of ['hips', 'spine', 'chest', 'head', 'upperarm.l', 'hand.r', 'upperleg.l', 'foot.r']) assert.ok(bones.includes(x), `${n} is missing bone ${x}`);
    for (const p of g.meshes.flatMap((m) => m.primitives)) {
      const a = g.accessors[p.attributes.WEIGHTS_0], o = g.bufferViews[a.bufferView].byteOffset; for (let i = 0; i < a.count; i++) assert.equal(bin[o + i * 4] + bin[o + i * 4 + 1] + bin[o + i * 4 + 2] + bin[o + i * 4 + 3], 255, `${n} has a loose vertex`);
    }
  }
});

test('Every house always shows its owner; targets on a night walk get the same key as the list', () => {
  assert.match(client, /const on=isHunting\(\)&&!cine;for\(const l of huntLabels\)/);
  assert.match(client, /addHuntLabel\(p\.id,p\.name,b\)/);
  assert.match(client, /const on=started&&!cine&&!isSleeping&&Boolean\(latestGameState\)&&latestGameState\.phase!=='LOBBY';\n for\(const l of houseLabels\)/);
  assert.doesNotMatch(client, /textContent:`House \$\{/);
});

test('Updates: the app version is a game version that is not ahead, and both look at the same releases', () => {
  const read = (f) => readFileSync(resolve(root, f), 'utf8'), app = JSON.parse(read('src-tauri/tauri.conf.json')), num = (v) => { const [a, b, c] = v.split('.').map(Number); return a * 1e6 + b * 1e3 + c; };
  assert.match(app.version, /^\d+\.\d+\.\d+$/); assert.ok(num(app.version) <= num(JSON.parse(read('package.json')).version), 'src-tauri/tauri.conf.json is ahead of package.json');
  const releases = app.plugins.updater.endpoints[0].replace('latest.json', ''); assert.ok(read('src-tauri/src/game.rs').includes(`"${releases}game.json"`));
});

test('Every character has lighter triangle lists that fit its model', () => {
  const b = readFileSync(resolve(root, 'public/models/chars/lighter.bin')), len = b.readUInt32LE(0), about = JSON.parse(b.subarray(4, 4 + len)), total = (b.length - 4 - len) / 2;
  for (const n of ['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded']) {
    const m = readFileSync(resolve(root, `public/models/chars/${n}.glb`)), g = JSON.parse(m.subarray(20, 20 + m.readUInt32LE(12)));
    for (const p of g.meshes.flatMap((x) => x.primitives)) {
      const points = g.accessors[p.attributes.POSITION].count, parts = about[n][`${g.materials[p.material].name}|${points}`];
      assert.ok(parts, `${n}: run node tools/characters/lod.mjs after changing the models`);
      for (const [from, count] of parts) { assert.ok(count % 3 === 0 && count > 0 && from + count <= total); for (let i = from; i < from + count; i++) assert.ok(b.readUInt16LE(4 + len + i * 2) < points, `${n}: a triangle points outside the model`); }
    }
  }
});

test('Every room setting on the page is shown, saved, and saves itself when it changes', () => {
  const page = readFileSync(resolve(root, 'index.html'), 'utf8'), main = readFileSync(resolve(root, 'src/main.js'), 'utf8'), ids = [...page.matchAll(/id="(setting[A-Z]\w+)"/g)].map((m) => m[1]), listens = main.split('\n').find((l) => /for\(const id of \[.*'setting/.test(l) && l.includes('saveRoomSettings')) || '';
  assert.ok(ids.length > 10); for (const id of ids) { assert.ok(main.includes(`#${id}').`), `${id} is not saved`); assert.ok(listens.includes(`'${id}'`), `${id} does nothing when clicked`); }
});
