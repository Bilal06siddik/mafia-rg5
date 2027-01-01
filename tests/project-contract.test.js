import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const server = ['server.js', 'server/game.js'].map((f) => readFileSync(resolve(root, f), 'utf8')).join('\n');
const client = readFileSync(resolve(root, 'src/main.js'), 'utf8').replace(/\r\n/g, '\n'); // Windows checkouts
const html = readFileSync(resolve(root, 'index.html'), 'utf8');

test('server and client JavaScript parse successfully', () => {
  for (const file of ['server.js', 'server/game.js', 'server/worker-io.js', 'src/main.js', 'src/scenery.js', 'src/post.js', 'src/desktop.js', 'src/p2p.js', 'src/relay.js', 'src/finder.js', 'src/voice.js', 'src/mic-help.js', 'src/ghosts.js', 'shared/ghosts.js', 'src/window.js', 'src/host.worker.js']) {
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
  for (const event of ['sleepAtHome', 'worldInteraction', 'playerGesture', 'updateSettings', 'submitMafiaFrame']) {
    assert.ok(server.includes(`socket.on('${event}'`), `server handler missing: ${event}`);
    assert.ok(client.includes(`emit('${event}'`), `client emitter missing: ${event}`);
  }
  for (const event of ['privateEvidence', 'weatherChanged', 'playerSleep', 'worldObjectState', 'hostAnnouncement', 'mafiaFrameSet']) {
    assert.ok(server.includes(`'${event}'`), `server event missing: ${event}`);
    assert.ok(client.includes(`'${event}'`), `client listener missing: ${event}`);
  }
});

test('voice chat is a lobby option that starts switched on, with everybody muted, and sound never passes through the server', () => {
  assert.match(server, /DEFAULT_SETTINGS = \{[^}]*voice: true/); assert.match(readFileSync(resolve(root, 'src/voice.js'), 'utf8'), /muted = true/);
  assert.match(html, /<input id="settingVoice" type="checkbox" checked>/);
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
  assert.match(server, /targetHomes=\['MAFIA','DOCTOR','DETECTIVE','BODYGUARD'\]\.includes\(role\)/);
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
  for (const f of ['server.js', 'server/game.js', 'server/rules.js', 'server/botbrain.js', 'server/worker-io.js', 'shared/world.js', 'shared/invite.js', 'shared/wardrobe.js', 'shared/dreams.js', 'shared/ball.js', 'shared/emotes.js', 'shared/badges.js', 'shared/dreams-more.js', 'server/fun.js', 'server/records.js', 'src/host.worker.js', ...['main', 'ui', 'avatar', 'dances', 'audio', 'sounds', 'ambience', 'music', 'fx', 'house', 'props', 'art', 'scenery', 'post', 'desktop', 'p2p', 'relay', 'window', 'wear', 'closet', 'dreams', 'dreamboard', 'fun', 'party', 'tomato', 'records', 'dreams-more'].map((n) => `src/${n}.js`)])
    readFileSync(resolve(root, f), 'utf8').split('\n').forEach((line, i) => { const m = /[;{}]\s*\/\/ (.*)$/.exec(line); if (m) assert.ok(!/[\w)\]]\s*=[^=>]|\w\(.*\);|;\s*\w+[.(]/.test(m[1]), `${f}:${i + 1} has code after a comment`); });
  assert.match(readFileSync(resolve(root, 'src/main.js'), 'utf8'), /^ localCharacter\.head\.visible=[^\n/]*localCharacter\.update\(dt,/m);
});
test('The shared skeleton has every bone and all the clips the game plays', () => {
  const avatar = readFileSync(new URL('../src/avatar.js', import.meta.url), 'utf8'), clips = new Set([...avatar.matchAll(/'((?:Idle|Walking|Running|Sit|Lie|Death|Cheer|Throw|Interact|Hit|Use)\w*)'/g)].map((m) => m[1])); assert.ok(clips.size > 10);
  const b = readFileSync(new URL('../public/models/chars/rig.glb', import.meta.url)), g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))), have = new Set(g.animations.map((a) => a.name)); for (const c of clips) assert.ok(have.has(c), `rig.glb is missing ${c}`);
  const bones = g.skins[0].joints.map((j) => g.nodes[j].name); for (const x of ['hips', 'spine', 'chest', 'head', 'upperarm.l', 'hand.r', 'upperleg.l', 'foot.r']) assert.ok(bones.includes(x), `missing bone ${x}`);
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

test('Every room setting on the page is shown, saved, and saves itself when it changes', () => {
  const page = readFileSync(resolve(root, 'index.html'), 'utf8'), main = readFileSync(resolve(root, 'src/main.js'), 'utf8'), ids = [...page.matchAll(/id="(setting[A-Z]\w+)"/g)].map((m) => m[1]), listens = main.split('\n').find((l) => /for\(const id of \[.*'setting/.test(l) && l.includes('saveRoomSettings')) || '';
  assert.ok(ids.length > 10); for (const id of ids) { assert.ok(main.includes(`#${id}').`), `${id} is not saved`); assert.ok(listens.includes(`'${id}'`), `${id} does nothing when clicked`); }
});
