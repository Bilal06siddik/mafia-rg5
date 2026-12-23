// Monte-Carlo balance check using the real rules and the real bot brains (no server, no 3D).
// It measures bot-versus-bot matches. People talk and bluff, so treat it as a comparison between setups, not a prediction.
// Usage: node tools/balance.mjs [matches per row]
import { buildRoles, nightChoiceError, resolveNight, tallyVotes, winnerOf } from '../server/rules.js';
import { chooseNight, chooseVote, newBrain, sawNightDeath, sawOpenDoor, sawPlayerAtHouse, sawVotes } from '../server/botbrain.js';
const N = Number(process.argv[2]) || 4000;
function play(n, preset, doctorRepeat, mafia = 0) {
  const deal = buildRoles(n, preset, Math.random, mafia), roles = new Map(deal.map((r, i) => [`p${i + 1}`, r])), alive = new Set(roles.keys()), brains = new Map([...alive].map((i) => [i, newBrain()])); let last = null, saves = 0, idle = 0, killed = 0;
  // Everyone sees roughly half of the others walk home, exactly like bots do in the village.
  const walk = () => { for (const [me, b] of brains) if (alive.has(me)) for (const o of alive) if (o !== me && Math.random() < .5) sawPlayerAtHouse(b, o, o); };
  for (let round = 1; round < 40; round++) {
    walk(); const a = { mafia: new Map(), doctor: null, detective: null, bodyguard: null }, of = (r) => [...alive].filter((i) => roles.get(i) === r), maf = of('MAFIA');
    const pick = (i, role, extra = {}) => { const t = chooseNight(brains.get(i), { me: i, role, alive, lastProtected: last, doctorRepeat, ...extra }); if (nightChoiceError({ role, turnRole: role, actorId: i, targetId: t, alive, roles, doctorRepeat, lastProtected: last })) throw new Error('illegal bot choice ' + role); return t; };
    for (const m of maf) a.mafia.set(m, pick(m, 'MAFIA', { mates: maf.filter((x) => x !== m), matePick: [...a.mafia.values()][0] ?? null }));
    for (const d of of('DOCTOR')) a.doctor = { playerId: d, targetId: pick(d, 'DOCTOR') }; for (const g of of('BODYGUARD')) a.bodyguard = { playerId: g, targetId: pick(g, 'BODYGUARD') };
    for (const d of of('DETECTIVE')) { const t = pick(d, 'DETECTIVE'); brains.get(d).known.set(t, roles.get(t) === 'MAFIA' ? 'MAFIA' : 'NOT_MAFIA'); }
    const r = resolveNight({ actions: a, alive, roles }); last = a.doctor?.targetId ?? null; if (r.savedBy.length) saves++; if (r.killed) { killed++; alive.delete(r.killed); for (const [i, b] of brains) sawNightDeath(b, i, r.killed); }
    let w = winnerOf(roles, alive); if (w) return { w, round, saves, idle, killed };
    // Doors: a bot closes each door 60% of the time; the Mafia's own door is the clue. Villagers notice it on the way half the time.
    for (const m of a.mafia.keys()) if (alive.has(m) && Math.random() < .4) for (const [i, b] of brains) if (i !== m && alive.has(i) && Math.random() < .5) sawOpenDoor(b, m, round);
    const v = new Map(); for (const i of alive) v.set(i, chooseVote(brains.get(i), { me: i, role: roles.get(i), alive, mates: roles.get(i) === 'MAFIA' ? maf.filter((x) => x !== i) : [] }));
    const t = tallyVotes(v, alive); for (const [i, b] of brains) sawVotes(b, i, v); if (t.out) { alive.delete(t.out); if (roles.get(t.out) === 'JESTER') return { w: 'JESTER', round, saves, idle, killed }; } else idle++;
    w = winnerOf(roles, alive); if (w) return { w, round, saves, idle, killed };
  } return { w: 'NONE', round: 40, saves, idle, killed };
}
console.log(`${N} bot matches per row\nplayers preset    repeat  village  mafia  jester  rounds  saves  votes-without-elimination`);
const pc = (x) => (100 * x / N).toFixed(1).padStart(6) + '%';
for (const repeat of [true, false]) for (const preset of ['classic', 'expanded']) for (let n = 6; n <= 12; n++) {
  if (preset === 'expanded' && n < 8) continue; const c = { TOWN: 0, MAFIA: 0, JESTER: 0, NONE: 0 }; let r = 0, s = 0, i = 0; for (let k = 0; k < N; k++) { const g = play(n, preset, repeat); c[g.w]++; r += g.round; s += g.saves; i += g.idle; }
  console.log(`${String(n).padStart(7)} ${preset.padEnd(9)} ${repeat ? 'yes' : 'no '}   ${pc(c.TOWN)} ${pc(c.MAFIA)} ${pc(c.JESTER)}  ${(r / N).toFixed(2).padStart(5)}  ${(s / N).toFixed(2).padStart(5)}  ${(i / N).toFixed(2)}${c.NONE ? '  UNFINISHED ' + c.NONE : ''}`);
}
console.log('\nHost sets the number of Mafia members (classic, Doctor may repeat)\nplayers  mafia  village');
for (const [n, m] of [[7, 2], [9, 1], [10, 1], [11, 1], [12, 1], [12, 3]]) { let t = 0; for (let k = 0; k < N; k++) if (play(n, 'classic', true, m).w === 'TOWN') t++; console.log(`${String(n).padStart(7)}  ${String(m).padStart(5)}  ${pc(t)}`); }
