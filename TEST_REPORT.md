# Test report (v0.22.0)

## What was tested
| Kind | What | Result |
|---|---|---|
| Automated tests | `npm test`: 92 tests. Rules, page and code checks, full-match scenarios with a real server and real network clients, and the wardrobe, house and prop files | Pass |
| Multiplayer smoke | Seats, doors, movement between two clients (15 checks) | Pass |
| Browser, full rounds | Three rounds with two browsers and five bots, ending with the vote (as Civilian, Mafia and Detective; the last one on the final merged version) | Pass, no page errors |
| Looks in the browser | Wardrobe tabs, colours, wearing a mix; the other browser sees the same look; kept after a page reload | Pass |
| Many changes | One player changes clothes 75 times in a room | Right look at the end, nothing left behind |
| Hand signs and dances | Seven, seen from the other browser | Pass |
| By eye | Every head, hat, outfit and accessory; the 20 new looks standing, running, sitting and asleep; 27 random mixes while walking, crouching, sitting and dancing; ten houses from front and back; five interiors | Problems found were fixed |
| Drawing cost, 12 players | Compared with v0.18.0: 6 to 40% fewer draw calls, 24 to 44% more triangles | Not measured on a real graphics card |

Ten AI testers each attacked one part of v0.22.0 (night, cheating, wardrobe, votes, connections, village, clues, browser matches, bots, ghosts and settings). The bots tester finished 93 matches. What they found is fixed and listed in `changes/CHANGES_v0_22_0.md`. Voice chat with real microphones and the desktop app were not tested.

Earlier versions were also tested with simulated lag, long random walks and AI play-testers.

## Scenarios (`tests/integration.test.js`)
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

U. Hidden night turns, Doctor porch visit, Detective trails, clues from neighbours.
V. Sleepers hear which side a sound comes from; the vote opens early when everyone is ready.
Looks. Checked by the server, the same for everyone, kept after a reconnect, locked during a match.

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
