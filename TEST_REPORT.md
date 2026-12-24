# Test report (v0.17.1)

## What was tested
| Kind | What | Result |
|---|---|---|
| Unit | Night result, Mafia picks, votes, victory, role counts, geometry, bot limits (14 tests) | Pass |
| Contract | Source and page checks kept from earlier versions (12 tests) | Pass |
| Full matches | 20 scenarios with a real server process and 6 to 8 real network clients (below) | Pass |
| Movement check | About 1.7 million random steps the browser allows, half of them around open and closed doors, compared with the server's wall check | None refused, no spot without a way out |
| Multiplayer smoke | Seats, doors, movement between two clients (15 checks) | Pass |
| Simulated lag | `tests/lag.mjs`: 140 to 260 ms delay with stalls up to 0.75 s, 3 runs; plus a speed hack | No false corrections, hack stopped |
| Browser | A full match to the results screen; a Mafia turn (kill, walk home, sleep, inspect); two browsers in one room, where one leaves and gets the seat back with the host's approval; menu at four screen sizes | Pass, no page errors |
| Package | Clean install from the zip, build, one-port start and all 47 tests, run from the unpacked zip | Pass |
| AI play-testers | Five testers on v0.15.2: about 220 full matches, about 130 disconnect matches, a cheating player, two browser playthroughs | Confirmed bugs fixed in v0.15.3 |
| Dependencies | `npm audit` | 0 known vulnerabilities |

## The 20 scenarios (`tests/integration.test.js`)
A. Mafia wins; history and statistics are right; results stay private.
B. Village wins; Doctor save; the last vote is announced.
C. Two Mafia disagree; exactly one victim.
D. Doctor and Bodyguard on one target.
E. Jester wins by vote only; hidden roles stay hidden.
F. Tie, missing votes, attempts to change a vote.
G. Doctor disconnects after choosing and returns.
H. Mafia player leaves for good; the host moves on.
I. A Mafia player walks out, opens doors and kills. Nobody else receives any trace of it, and walls and closed doors hold.
J. Late joiner, duplicate name, second match.
K. Malformed messages never crash the server.
L. Nobody can tell from the data who is awake.
M. New link: the host lets a player back into their seat.
N. The last night kill is announced; a victim who leaves still has a name.
O. A flood of moves cannot swallow a vote.
P. The dead see one nameless shadow, only inside other houses; the living get nothing.
Q. Jester option: off by default, Doctor save, tie, killed at night, loses when the village wins.
R. The host drops for a moment: nobody else becomes host or takes the seat alone.
S. Doctor, Detective and Bodyguard walk freely, leave doors open and make noise; holding E is silent.
T. When a suspect leaves during the vote, their voters may choose again.

These use short timers and fixed roles.

## What was not tested
- **Several real computers.** Every client ran on one machine.
- **Playing over the internet**, including the tunnel in the README.
- **Smoothness on a real graphics card.** Tests used slow software rendering, so the frame rate is unknown.
- **Sound by ear.** The code runs without errors, but nobody has listened to the new ambience or judged the volumes.
- **6 or more real people** in one match, which is also the only true balance test.

## A good first session with friends
1. Start with 6 people and default settings, on one Wi-Fi if you can.
2. Have one person refresh the page during the night, and check they come back to the same role and bed.
3. Ask everyone about footstep and ambience volume.
4. With 9 or more players, compare Mafia members "Auto" with "1".
