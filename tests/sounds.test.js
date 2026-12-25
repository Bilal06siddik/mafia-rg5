import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { FILES, fromBed, stepLevel } from '../src/sounds.js';
import { ambienceLevels } from '../src/ambience.js';
const dir = new URL('../public/sounds/', import.meta.url);

test('Every sound the game asks for is there, nothing is left over, and the download stays small', () => {
  const have = readdirSync(dir).map((f) => f.replace('.mp3', '')).sort(); assert.deepEqual(have, [...FILES].sort());
  assert.ok(have.reduce((s, f) => s + statSync(new URL(`${f}.mp3`, dir)).size, 0) < 800e3);
});
test('From your bed a nearer step is always louder, even next to a farther one that runs', () => {
  assert.ok(stepLevel(4, false) > stepLevel(10, true) && stepLevel(10, false) > stepLevel(24, true));
  assert.ok(stepLevel(10, true) > stepLevel(10, false)); assert.ok(fromBed(4)[1] > fromBed(10)[1] && fromBed(10)[1] > fromBed(24)[1]);
});
test('Wind and rain step back while you listen in bed', () => {
  for (const weather of ['CLEAR', 'RAIN', 'STORM', 'FOG']) {
    const at = (asleep) => ambienceLevels({ night: true, weather, inside: true, asleep, on: true }), up = at(false), bed = at(true);
    for (const k of Object.keys(up)) assert.ok(bed[k] <= up[k] * .55, `${k} in ${weather}`);
  }
  assert.deepEqual([ambienceLevels({ night: false, weather: 'CLEAR', on: true }).rain, ambienceLevels({ night: true, weather: 'FOG', inside: true, on: true }).roof], [0, 0], 'no rain sound without rain');
  assert.match(readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'), /updateAmbience\([^;]*on:audioEnabled&&started\}/, 'the menu is silent');
  assert.ok(Object.values(ambienceLevels({ on: false })).every((v) => v === 0));
});
