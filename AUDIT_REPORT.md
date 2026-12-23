# Audit report (v0.14.0 checked against the request list, result in v0.15.0)

"Had" means it already worked. "Fixed" means it existed but was wrong. "New" means it was missing.

## Priority 1: correctness
| Item | Result | Notes |
|---|---|---|
| Whole night decided in one step | Had | Moved to `server/rules.js` so it can be tested alone |
| Mafia agree, disagree, one pick, no pick, invalid pick | Had | Disagreement picks one at random. Now covered by tests |
| Doctor and Bodyguard on the same or different target | Had | Neither is told whether they saved someone |
| Teammates see each other's pick | New | |
| Actions and votes final on the server | Fixed | |
| Movement: speed limit | Had | |
| Movement: walls, closed doors, furniture, table | New | Same geometry file on both sides. The small chair and floor lamp in each house are checked only in the browser |
| Kill and bed only from inside the house | Fixed | |
| Nobody learns who is awake | Fixed | Four leaks closed, listed in the changelog |
| Reconnect keeps role, house, choices, journal | Fixed | |
| Host leaves | Fixed | Another human takes over after 8 seconds |
| Player leaves for good | Fixed | Role stays secret, victory is checked at once |
| Victory for village, Mafia, Jester | Had | The Jester wins only through a vote |

## Priority 2: information
| Item | Result | Notes |
|---|---|---|
| Evidence journal | Fixed | Was a list of 8 lines. Now type, place, time, status, new or seen, personal or shared |
| Voting and meeting history | New | Sent only after the vote is over |
| Private role instructions | New | On the role card and in the journal |
| Player status | New | Alive, eliminated, reconnecting, spectating, left |

## Priority 3: experience
| Item | Result | Notes |
|---|---|---|
| Results and statistics | New | With role reveal off, nothing that points to a role is sent |
| Lobby previews, ready, tags, settings summary | New | |
| Volumes, sensitivity, graphics, shadows, FOV, subtitles, reduce motion | Partly had | Sensitivity, graphics and shadows existed |
| Tutorial | New | |
| Character choice | New | Has no link to roles |

## Priority 4: depth
| Item | Result | Notes |
|---|---|---|
| Smarter, fair bots | New | The brain receives only what that bot saw plus public votes |
| Event log with visibility levels | New | Public, player, role, server |
| Replay | Prepared only | The log is ready. There is no replay viewer |
| Balance analysis | New | See below |

## Balance
4,000 bot matches per row, classic roles (`npm run balance`):

| Players | Mafia | Village wins |
|---|---|---|
| 6 | 1 (auto) | 43% |
| 7 | 1 (auto) | 50% |
| 8 | 1 (auto) | 53% |
| 9 | 2 (auto) | 21% |
| 10 | 2 (auto) | 28% |
| 11 | 2 (auto) | 31% |
| 12 | 2 (auto) | 33% |
| 7 | 2 (host setting) | 13% |
| 9 | 1 (host setting) | 55% |
| 10 | 1 (host setting) | 59% |
| 11 | 1 (host setting) | 61% |
| 12 | 1 (host setting) | 62% |
| 12 | 3 (host setting) | 12% |

Bots do not talk, so real groups will differ. The clear signal is the jump at 9 players, where the second Mafia member arrives. **I did not change the default.** The host can now set the number of Mafia. If the Mafia keeps winning with 9 or 10 of you, set it to 1.

Stopping the Doctor from repeating a target changed the village's win rate by about 2 points or less, so it is a matter of taste.

## Left out on purpose
Voice chat, hiding places, secret rooms, a town hall, spoken clues, and copyrighted music, dances or characters.

## Still missing
Text chat, a replay viewer, phone and controller support, accounts and an Arabic interface.
