import test from 'node:test';
import assert from 'node:assert/strict';
import { silliest } from '../server/awards.js';

const roles = new Map([['m', 'MAFIA'], ['d', 'DOCTOR'], ['a', 'CIVILIAN'], ['b', 'CIVILIAN'], ['e', 'DETECTIVE']]);
const round = (votes, killed = null) => ({ night: { killed }, votes: votes && new Map(Object.entries(votes)) });
test('Silly awards name the right people', () => {
  const got = silliest({ roles, alive: new Set(['m', 'b']), rounds: [round({ m: 'a', d: 'a', a: 'd', b: null, e: 'm' }), round({ a: 'd', b: null, m: 'a', e: 'm' }, 'd')], tape: [{ paths: { m: [0, 0, 0, 0, 900, 0, 9, 900, 700] } }, { paths: {} }] });
  const of = (title) => got.find((x) => x.title === title); assert.equal(got.length, 5);
  assert.deepEqual(of('Wrong every time').ids, ['a']); assert.deepEqual(of('Told you so').ids, ['e']);
  assert.deepEqual(of('Walked the furthest') || of('Slept through everything') ? true : got, true);
  const walk = silliest({ roles, rounds: [], tape: [{ paths: { m: [0, 0, 0, 0, 900, 0, 9, 900, 700] } }] }); assert.deepEqual(walk, [{ icon: '👟', title: 'Walked the furthest', ids: ['m'], text: '70 metres in the dark' }], 'waking up elsewhere is not walking');
});
test('Silly awards: nothing to say about an empty match, and nobody is singled out for what everybody did', () => {
  assert.deepEqual(silliest({ roles, rounds: [] }), []);
  assert.equal(silliest({ roles, rounds: [round({ d: null, a: null, b: null, e: null, m: null }), round({ d: null, a: null, b: null, e: null, m: null })] }).some((a) => a.title === 'No comment'), false);
});
