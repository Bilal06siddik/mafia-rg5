import test from 'node:test';
import assert from 'node:assert/strict';
import { bestPlayers, scoreMatch, POINTS as P } from '../server/points.js';

const roles = new Map([['m1', 'MAFIA'], ['m2', 'MAFIA'], ['doc', 'DOCTOR'], ['det', 'DETECTIVE'], ['bg', 'BODYGUARD'], ['c1', 'CIVILIAN'], ['c2', 'CIVILIAN'], ['jes', 'JESTER']]);
const round = ({ mafia = {}, doctor, guard, check, killed = null, savedBy = [], votes, out = null }) => ({ out, votes: votes && new Map(Object.entries(votes)), night: { killed, savedBy, actions: {
  mafia: new Map(Object.entries(mafia)), doctor: doctor ? { playerId: 'doc', targetId: doctor } : null, bodyguard: guard ? { playerId: 'bg', targetId: guard } : null, detective: check ? { playerId: 'det', targetId: check } : null } } });
const score = (rounds, winner = null, bets) => { const list = scoreMatch({ rounds: rounds.map(round), roles, winner, bets }); return Object.fromEntries(list.map((s) => { assert.equal(s.total, s.lines.reduce((n, l) => n + l.points, 0)); return [s.id, s.total]; })); };
const CIV = P.vote + P.noPower;

test('Points: a vote for the Mafia counts more in the first vote and when they go out; other votes give nothing', () => {
  const s = score([{ votes: { c1: 'm1', c2: 'doc', doc: null } }, { votes: { c1: 'm1', c2: 'm1', doc: 'm1', m2: 'm1' }, out: 'm1' }]);
  assert.equal(s.c1, CIV + P.firstVote + CIV + P.votedOut); assert.equal(s.c2, CIV + P.votedOut); assert.equal(s.doc, P.vote + P.votedOut); assert.equal(s.m2, 0); assert.equal(s.m1, P.escape);
});
test('Points: the Doctor earns for a save, more for the Detective, and for protecting someone who then votes the Mafia out', () => {
  assert.equal(score([{ doctor: 'c1', savedBy: ['DOCTOR'] }]).doc, P.save); assert.equal(score([{ doctor: 'det', savedBy: ['DOCTOR'] }]).doc, P.save + P.saveDetective); assert.equal(score([{ doctor: 'c1' }]).doc, 0);
  assert.equal(score([{ doctor: 'c1' }, { doctor: 'c2', votes: { c1: 'm1', c2: 'm1' }, out: 'm1' }]).doc, P.ward, 'once for each Mafia member voted out');
  assert.equal(score([{ doctor: 'c1', votes: { c1: 'm1' } }]).doc, 0, 'the Mafia member stayed'); assert.equal(score([{ doctor: 'doc', votes: { doc: 'm1' }, out: 'm1' }]).doc, P.vote + P.firstVote + P.votedOut, 'not for protecting yourself');
  const both = score([{ doctor: 'c1', guard: 'c1', savedBy: ['DOCTOR', 'BODYGUARD'] }]); assert.equal(both.bg, P.save); assert.equal(both.doc, P.save);
});
test('Points: the Detective earns for finding the Mafia once, and for voting out the one they found', () => {
  assert.equal(score([{ check: 'm1' }, { check: 'm1' }, { check: 'c1' }]).det, P.find); const vote = P.vote + P.votedOut;
  assert.equal(score([{ check: 'c1', votes: {} }, { check: 'm1', votes: { det: 'm1' }, out: 'm1' }]).det, P.find + P.findOut + vote); assert.equal(score([{ votes: {} }, { check: 'm1', votes: { det: 'm2' }, out: 'm2' }]).det, P.find + vote);
});
test('Points: Mafia earns for its own kills and for villagers voted out; the Jester for votes; ghosts for bets; winners for winning', () => {
  const s = score([{ mafia: { m1: 'det', m2: 'c1' }, killed: 'det', votes: { m1: 'c1', m2: 'c2', c2: 'c1' }, out: 'c1' }]); assert.equal(s.m1, P.kill + P.killSpecial + P.frame); assert.equal(s.m2, 0); assert.equal(s.c2, 0);
  const j = score([{ votes: { c1: 'jes', m1: 'jes' }, out: 'jes' }], 'JESTER'); assert.equal(j.jes, 2 * P.jesterVote + P.jesterOut + P.win); assert.equal(j.m1, 0); assert.equal(j.c1, 0);
  const b = score([], 'TOWN', new Map([['c1', new Map([[1, 'm1'], [2, 'c2']])], ['m2', new Map([[1, 'm1']])]])); assert.equal(b.c1, P.bet + P.win); assert.equal(b.m2, 0);
});
test('Best player: most points, then the winning side, then survivors, then shared; never someone who left', () => {
  const best = (totals, alive, o = {}) => bestPlayers(Object.entries(totals).map(([id, total]) => ({ id, total })), { roles, winner: 'TOWN', alive: new Set(alive), ...o });
  assert.deepEqual(best({ m1: 9, c1: 8 }, ['c1']), ['m1']); assert.deepEqual(best({ m1: 9, c1: 9 }, ['m1']), ['c1']); assert.deepEqual(best({ c1: 9, c2: 9 }, ['c2']), ['c2']); assert.deepEqual(best({ c1: 9, c2: 9 }, []), ['c1', 'c2']);
  assert.deepEqual(best({ c1: 9, c2: 3 }, [], { left: new Set(['c1']) }), ['c2']); assert.deepEqual(best({ c1: 0 }, ['c1']), []);
});
