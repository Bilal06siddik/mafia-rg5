# MAFIA RG5: full feature list (v0.27.5)

**For the AI reading this:** this describes a finished, playable game. Please review it and suggest improvements: missing features, weak spots in the rules or balance, better UX, and ideas that make it feel more professional. Section 13 lists what is known to be missing. Rank your ideas by how much they add for the effort, and do not suggest anything listed in section 12.

---

## 1. What it is
A 3D multiplayer Mafia (social deduction) game that runs in the browser. Friends join with a room code and talk in the game's voice chat or on Discord. Players physically walk, open doors, sleep, sneak and sit, and what they leave behind becomes evidence.

- 5 to 12 players; bots can fill empty seats
- Tech: Three.js (client), Node.js + Socket.IO (server), Vite
- The server decides everything that matters: roles, kills, votes, movement limits
- Name: MAFIA RG5 (Ragala Group 5)

## 2. Match flow
| # | Phase | What happens | Default time |
|---|---|---|---|
| 1 | Lobby | Join by code, choose a character, press ready, add bots, change settings | none |
| 2 | Role reveal | Everyone is placed on a chair with a face-down card. Only you see your card. You cannot stand until everyone confirms | 30 s max |
| 3 | Go home | Walk to your own house, get into bed. Late players are put to bed | 50 s |
| 4 | Night | One role wakes at a time: first whoever protects (Doctor and Bodyguard, in a random order), then the Mafia, then the Detective. With 5 players, or when one kill would already win the match, the Mafia stays asleep on the first night, so nobody dies | 45 s per role |
| 5 | Dawn | Everyone wakes at home, **walks to the table and sits down themselves**. Anyone still standing when time runs out is seated by force. If all are seated early, the meeting starts early | 40 s |
| 6 | Meeting | Discussion. Starts the vote early when every living person presses Enter | 90 s |
| 7 | Vote | Vote for a player or skip. A tie means nobody leaves. You pick, then confirm. A confirmed vote cannot be changed | 30 s |
| 8 | Sunset | Short break, then back to phase 3 | 9 s |
| 9 | Results | Results screen with statistics, roles and night-by-night story if role reveal is on. Winners can dance | until host continues |

**Winning:** the village wins when no Mafia are alive. The Mafia wins when they equal or outnumber everyone else. The Jester wins if voted out.

## 3. Roles
| Role | Team | Ability |
|---|---|---|
| Mafia | Mafia | Leaves home at night, enters a house, presses E at the bed to kill, then must return to their own bed. Knows teammates |
| Doctor | Village | Protects one living player per night, self included |
| Detective | Village | Checks one player and privately learns Mafia / not Mafia. The list shows who was checked before, on which night, and the result. May then go outside and, if the host turned them on, follow the night's glowing trails |
| Civilian | Village | No ability |
| Bodyguard | Village | Protects one other player. Expanded preset, 8+ players |
| Jester | Solo | Wins alone by being voted out; loses if killed at night. Host option, off by default, replaces one Civilian at any player count |

- 1 Mafia below 9 players, 2 Mafia from 9 up, unless the host sets another number (1 to 5, always fewer than half of the players)
- Roles are dealt at random every match
- Mafia members see each other's pick. If they differ, one is chosen at random. If nobody picks, nobody dies
- Votes and night choices are picked, then confirmed (number keys and Enter also work). After that they cannot be changed
- When every holder of a role is dead, that role still gets a fake turn of random length with the normal countdown, so nobody can tell

## 4. Night details
- During the Mafia, Doctor and Bodyguard turns, the name over each possible target's house also shows that player's number key from the list (only to the player whose turn it is). The list shows how far each house is
- The Mafia picks a name (number keys or click) and that player's house lights up, only on their screen, with a marker and distance. Victims are visible asleep in bed
- Sleeping players see closed eyelids and only hear the world. Each sound has a rough distance and a side: left, right, behind or in front
- **Dreams:** asleep, pick one of ten mini-games with A and D (each shows a small live picture and its keys) and start it with Space: catch falling stars, outrun a shadow, fly through moon rings, count sheep (but not the wolves), climb the clouds above the mist, sneak down the street without trousers, stack a pillow tower, repeat the order of the lanterns, fall through the gaps, or pass a surprise exam. Every sleeper gets them, whatever their role, so talking about dreams gives no role away
- Dreams have no time or point limit. They get faster until three hearts are lost. Ten in a row without a mistake raises the combo (up to ×5), and every 25 give a heart back
- A run waits when you are woken, when the night ends, or when you press Q. Go on with it later that night or on another night of the match
- **Silly awards** (results, only with role reveal on, no points): up to five, such as "Wrong every time", "Walked the furthest" and "Slept through everything"
- **Night replay** (results): the village from above, sped up (`1×`, `2×`, `4×`) with Night selector tabs, everyone's real steps in the colour of their role, open doors, and every pick, save and kill. Click a line in the list to jump to that moment. It tells every role, so it only exists after the match and only with role reveal on
- **Dream leaderboard** (lobby, menu and results): the best scores of everyone in the room, for each dream and all together. It opens when you die, and ghosts reopen it with L: they see new scores after every night. The living see them only after the match, because earlier they would tell who was asleep. The records last as long as the room; your own bests are kept on your computer
- They hear footsteps, running and doors depending on distance; rain, storm and wind make footsteps harder to hear
- Waking up: eyelids flutter, you sit up, then stand. The Mafia also looks around the room
- Being killed: you face the wall, hear steps, take the hit, and become a ghost as soon as the Mafia has chosen, while the night goes on. Only you and the other ghosts know; the living find out at dawn. A Detective killed this way no longer gets to check anyone that night. If you were protected, nothing tells you
- The body stays in bed until the next dusk
- Emotes are disabled at night so they cannot reveal who is awake

## 5. Evidence
- **Doors:** all doors are shut at the start of the night. A door the Mafia forgets to close is still open at dawn. This is **never announced**; players must notice it
- **Tap E** opens fast and loud. **Hold E** opens slowly and silently
- **Glowing trails** (host option, off by default; needs physical night walks): anyone who ran at night leaves a trail that only the Detective sees, that same night. Walking and crouching leave none. The village never sees footprints
- **Journal (N):** Evidence, Votes, Players and Roles tabs. Each clue has a type, place, time, whether it is new, and whether it can still be found. You can share a clue with everyone
- **R** in the morning inspects open doors, disturbed beds, windows and lamps from that night. It never names anyone. Traces are gone at the next dusk
- **Windows and lamps** can be opened, closed and switched
- Name tags are visible only from about 4 m at dusk and at night
- Bots close the doors they use at night about 60% of the time

## 6. Narrator
English computer voice (from the browser) with subtitles. It only says:
- "Everyone, go to sleep." / "Everyone, wake up."
- "Doctor, wake up." / "Doctor, go back to sleep." (same for Mafia, Detective, Bodyguard). Everyone hears it, and roles that are out are called too. Host option "Narrator calls each role", on by default; when off, night turns are secret
- Who died, or that nobody died

It never mentions doors, clues or suspicions. Vote results and the winner appear as text only. The voice can be turned off.

## 7. World
- Quiet synthesized ambience: wind, rain, thunder, crickets at night, birds by day
- One house per player, arranged in a circle; the village rebuilds itself for the player count
- Ten different house looks, all the same size (thatched cottage, dark timber, oasis, stone and timber, snowy, light timber, medieval, elegant, old rustic, dark mysterious) with the same real interiors: bed, nightstand, lamp, cabinet, desk, chair, books, rug, shelf
- Benches, flowers, a cart, signposts, fences and a decorated meeting table, all low and away from the paths
- Round meeting table with one chair and one lit candle per player (snuffed with a puff of smoke and chair tilted back when that player is eliminated), noticeboard, well, street lamps, barrels, crates, forest
- Day/night cycle with sun, moon, stars and glowing lamps
- Weather chosen at random each night: clear, rain, fog, wind, storm, blackout, snow (optional)
- Every house shows its owner's name and house number to everyone for the whole match, from any distance and through walls. The names of eliminated players are faded
- Your own house also has your name on the plaque by the door (only you see that), and a marker with distance leads you home and to the table

## 8. Characters and emotes
- **Moving mouths:** with voice chat on, everybody who is speaking opens and closes their mouth with their voice, several people at once. Characters whose mouth is covered nod instead
- **Wardrobe in the lobby:** 25 ready-made characters, all made of the same pieces so each can be changed, on a preview you can turn, or your own mix of 22 heads, 27 hats, 24 outfits, 11 face, 9 back, 9 neck and 6 hand items
- Colours for skin (8), hair (12) and three parts of the clothes (20 each)
- Everyone sees your look. It is remembered, kept after a reconnect, locked during a match, and has no link to roles
- Animations: idle, walk, run, jump, crouch, sit, lie down, sleep, get up, die, interact
- **Emote wheel (hold B):** Wave, Cheer, Point, Hand up, Shrug, No, Clap, Laugh (inner ring), and Floss, Shaabi, Wiggle, Hype, Robot, Disco, Twist, Backflip, Keepy-uppy, Dab (outer ring), with original songs. A dance goes on until you move, or for 16 seconds
- **Reactions (5 to 8):** 😂 😡 😱 🤔 float over your head. Not at night
- Hand signs also work while walking and in your chair
- Dance music gets quieter with distance; moving stops the dance

### Just for fun (none of it changes the rules)
- **Football** in the lobby and after a match: a red and a blue side that are always equal (2 v 2, 3 v 3, up to 6 v 6). Kicking the ball or J joins the smaller side, J changes sides, in the lobby bots fill both sides up and one of them keeps the goal. Walk into the ball to dribble, E shoots where you look. Five goals win
- **Gramophone** (E) plays the dance songs for everybody and the bots dance to it; **trampoline** to jump on (hold Space for height). Both only in the lobby and after a match
- **Fireworks** when a match ends
- After a match **everybody who died gets up again** and joins in
- **Group photo** (P) in the lobby and after a match: 3, 2, 1, and everybody gets a picture they can save
- **Tomatoes** (X): they fly to the spot you aimed at. Whoever stands there gets it, whoever moved away is missed. Three for each player at each meeting, unlimited in the lobby. Everybody sees who threw it. Host option, on by default
- **Last letters**: written by day in the journal, read out to everybody when the writer dies. Host option, off by default
- **Group records**: name, look, matches, wins, losses, best player, Mafia wins, dreams and goals. Every host computer writes its own file in `data/records/`, the game adds all files up, and the folder is shared through GitHub. The title screen shows the known names: one click fills in name and look. Click a player in the lobby for their card with badges

## 9. Controls
| Key | Action | Key | Action |
|---|---|---|---|
| W A S D | Move | B (hold) | Emote wheel |
| Mouse | Look | N | Journal |
| Shift | Run (uses stamina) | R | Inspect traces |
| C | Crouch | H | Show controls |
| E | Interact (hold on doors = quiet) | Tab | Free the cursor |
| V | First / third person | Esc | Menu |
| F | Lantern | 1–4 | Quick hand signs |
| Space | Jump onto the table, free chairs, beds, benches, barrels, crates, carts, porch steps and the well rim (distinct wood/stone sounds; sleepers hear you land) | | |

Ghosts and spectators fly with W A S D, Space (up), C (down) and Shift (faster).

**Ghosts** (players who died in this match) see each other, and have their own text and voice chat, also at night. A ghost hears from where it flies: close to the living, their voices, steps and doors sound normal; from far away they are quieter, and voices are muffled. Other ghosts always sound clear. G opens the panel to bet on the Mafia (one bet a round, one point for each right one, shown with the results; dead Mafia members do not count, and there are no bets when roles stay secret). The living see and hear none of it. People who joined late only watch and are not ghosts.

**Points** are worked out by the server after the match, never shown or sent before, because a score would give roles away. The results name the best player. Click a player's points to see what earned them. With role reveal off there are no points. Everybody on the winning side gets 3.

| Role | Points |
|---|---|
| Civilian | 4 for each vote on a Mafia member, 2 more in the first vote of the match, 2 more if that vote sends them out |
| Doctor, Bodyguard | 3 for stopping an attack, 2 more if it was on the Detective, 2 when somebody they protected earlier helps vote the Mafia out. Votes as a Civilian, but 3 instead of 4 |
| Detective | 2 for finding a Mafia member, 2 more for then voting them out. Votes as the Doctor |
| Mafia | 2 for each kill they picked, 1 more for a special role, 2 when a villager they voted for goes out, 1 for getting votes and staying |
| Jester | 1 for each vote received, 5 for being voted out |
| Ghosts | 1 for each right bet |

Equal points: the winning side goes first, then whoever survived, then they share it. Players who left cannot be best player. The numbers are in `server/points.js`.

## 10. Menus
**Title screen:** name (remembered), create game, join by code or invite link, how to play, settings.

**Tutorial:** eight short cards the first time you enter, skippable, and available from "How to play".

**Server finder (desktop app):** the start screen lists open games from anywhere on the internet, with host, players and whether a match is running. New games are listed; the host can pick Private in the lobby, and that choice is remembered.

**Lobby screen:** room code and invite link with copy buttons, players with portraits and host, bot and ready tags, your look with a button to the wardrobe, summary of the room settings, leave, walk around. The host also gets start game, fill with bots, add/remove bot and game rules.

**Host game settings** (four short pages, Roles, Night, Table and Times, with one line of explanation for each rule)
- Reveal roles after the match
- Physical Mafia infiltration (off = the Mafia picks from a list)
- Private evidence clues
- Dynamic weather
- Doctor may repeat a target
- Number of Mafia: auto, or 1 to 5. The lobby warns when losing one villager would already win the match
- Bodyguard on / off (joins at 8+ players)
- Jester on / off
- 5-second Last Words spotlight on / off (warm spotlight on the voted-out player's chair without restricting other players)
- Narrator calls each role: on / off
- Secret votes on / off: the vote shows how many, not who. Points on the results screen can still tell after the match
- Last letters, tomatoes and last words on / off
- Rule presets: Classic, Speed, Chaos, Paranoia, plus live role deal breakdown and balance note
- Dead players see one blurred, nameless figure moving live across the village and inside other houses during the Mafia turn, hidden near its own home so it never shows whose house it left
- Wearable golden MVP Crown in the lobby for whoever won Best Player last match (toggleable on/off)
- Seconds for: night turn, going home, walking to the table, discussion, voting

**In-game menu (Esc)**
- Resume
- Lobby screen (before a match, without leaving the room)
- End match, back to lobby (host only, for everyone, asks twice)
- Leave game (asks twice)
- Host controls: start match, skip timer, bots, settings
- Settings, also on the title screen and in the lobby: graphics low / medium / high, shadows, narrator voice, mouse speed, field of view, six volume sliders, microphone, subtitles off / normal / large, reduce motion. All are remembered

**In-game screen:** phase title with countdown, role badge, location, interaction prompt, house/table marker, action panel only when you must choose something, list of living players during the meeting, and after each vote the faces of everyone who got votes with the faces of who voted for them. Whoever is voted out then dies at the table in front of everyone.

## 11. Multiplayer and fairness
- Private rooms with 6-character codes, up to 12 players
- Reconnecting within 2 minutes restores your place, role, house, journal and choices already made
- Joining during a match makes you a spectator until the next one
- Duplicate names get a number
- Coming back through a new link: type the same name and the room code. The other players get a yes/no question, and two different players must say yes. That returns your seat, role and choices
- Night turns have a minimum length, so a clock does not tell whether a role is still alive or how far the Mafia walked
- The Doctor, Detective and Bodyguard may also walk outside on their turn, open doors and leave them open. It is a clue like any other
- All doors are shut when night starts, so a door found open in the morning was opened that night
- If the host disconnects for 8 seconds, another human becomes host. If a player leaves mid-match, the match continues
- Roles and investigation results are sent only to the right player
- At night, a player who is awake is still reported as "in bed" to everyone else
- Doors, windows, lamps and movement at night are sent only to players who could see them
- The server checks speed, walls, closed doors, furniture, distance, turn, phase and target for every action
- The host has no access to secret information

**Bots:** walk home, sleep, use night roles, sneak and kill, walk to the table, vote, dance in the lobby and when they win. They remember who lives where, doors open at dawn, shared clues and votes, and decide from that with some randomness. They never receive secret roles.

## 12. Decided, please do not suggest
- Voice chat is on unless the host turns it off, and everyone enters muted. Two players whose networks block direct connections cannot hear each other
- No hiding places, secret passages or hidden rooms
- No town hall building
- The narrator must not give away clues
- No copyrighted music, dances or characters
- Must stay free and run in the browser with no install for players

## 13. Known limits
- Bots do not talk
- In bot-only simulations the village wins only about 21% with 9 players and 2 Mafia (see `AUDIT_REPORT.md`)
- No replay viewer; the match log for one exists
- It runs on the host's PC: same Wi-Fi, or a tunnel for the internet (see `README.md`)
- No accounts or levels. Group records go by name only
- No phone or controller support
- English interface only
- The narrator voice differs between browsers
- Not yet tested in a full match with 6 or more real people on separate PCs

## 14. Project files
See the table in `README.md`.
