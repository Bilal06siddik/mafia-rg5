

---
<!-- PROGRESS_v0_10_0.md -->
# BLACKWOOD v0.10.0 — 3D WORLD & ANIMATION POLISH — PROGRESS

## Completed (implemented AND checked)
**World / houses**
- Procedural art system (`src/art.js`): siding, shingles, floorboards, stone, gravel, grass, wood with world-scaled UVs.
- House redesign: foundation skirt, walls with real openings (embedded windows), gable roof with overhang/fascia/ridge, chimney, shutters, planters, porch (posts, canopy, stone apron), lantern, number sign, full interior (ceiling beams, baseboards, double bed + pillows, nightstand + lamp, desk + chair, wardrobe, bookshelf, rug, pictures, pendant light).
- Gravel paths link the plaza to every porch; undergrowth, rocks, shrubs added.
- **Layout bug fixed:** the host hall overlapped house 5 (blocking its doorway). Hall moved between houses 4 and 5.

**Doors / collision / interaction**
- Hinged door: frame, panels, hinges, knob; swings inward on the hinge with smooth animation; closed-door collider + open-leaf collider; front wall split around the doorway.
- Interaction: facing check + distance + line-of-sight (collider heights respected, so low furniture does not block the ray); server also validates distance and facing for doors.
- **Server/client transform bug fixed:** v0.9 server used a mirrored house transform, so door/window/bed validation was wrong for most houses.

**Character / animation (`src/character.js`)**
- Jointed rig; idle, walk (hold Alt), run, sprint, crouch, crouch-walk, sit, stand-up, lie/sleep, get-out-of-bed, reach (interaction/door), death fall, gestures; head tracks look direction; body faces travel direction; gait phase driven by distance travelled.

**Chairs / table**
- 0.78 m round table (pedestal + legs), 12 real chairs; sit/stand tweens aligned to seat; server-side occupancy, seat released on elimination / return-home.

**Camera / movement**
- Eye-height smoothing, indoor close camera, spectator rise on death, no more scale-hack for crouch.

## Tests actually run
- `npm test`: 12 contract tests pass. `vite build` passes.
- Headless Chromium screenshots (`qa-screenshots/`): exterior, entrance, open door, interior, bedroom, table, chair, idle/walk/run/sprint/crouch-walk, sitting (front + side), sleeping, hall.
- Deterministic collision sweep, all 8 houses: open door walkable straight and off-centre, bedside reachable, closed door blocks, all 12 chair exit points free.
- Live multiplayer smoke test (`npm run test:mp`, server must be running): 15/15 pass — seat occupancy, double-seat rejection, stand-up exit position, door sync, door distance + facing validation (including house 3, broken in v0.9), facing/crouched relay.

## NOT tested / known gaps
- No real GPU run; headless software rendering only (about 1 fps), so real-time feel (acceleration, camera smoothness, animation timing) is unverified.
- Full 6-player match flow (return home → sleep → wake → morning/death) not run end-to-end; bed positions match by construction (same transform in client and server) but were not driven live.
- Remote-player animation sync was verified at the data level (facing, crouched, seat, sleep events), not by viewing two clients.
- Death animation and spectator camera implemented but not viewed.
- Lighting balance (indoor/outdoor, wall lantern slightly hot) needs a pass on a real GPU.
- Flat terrain: porch/steps are visual only (no vertical stepping).
- No external GLB assets (all procedural; no licence concerns).

## Controls
WASD move · Shift sprint · Ctrl crouch · **Alt hold = walk** · E interact · V camera · F lantern · 1–4 gestures.
Run: `npm install` then `npm run dev` → http://localhost:5173. QA hook: add `?qa=1` to the URL.


---
<!-- OVERHAUL_NOTES.md -->
# BLACKWOOD — Core Experience Redesign Notes v0.9.0

## Focus of this build
This update deliberately pauses feature expansion and fixes the physical experience of approaching, opening and entering a house.

### House orientation and readable entrances
- All eight houses now face inward toward the central village paths.
- Door, window and bed world positions are calculated from each house's transform, so their positions stay aligned when the house rotates around the village.
- Added a porch canopy, door surround, shutters and window sills to make the entrance easier to identify.

### Collision and interaction
- Rotated house/furniture colliders retain their oriented footprint for player movement instead of using an expanded world-axis-aligned box.
- Camera and environmental-audio ray checks use oriented collider intersection too.
- Interaction candidates must be in front of the player and not blocked by a wall. Doors have a slightly larger approach distance than small props.
- The door opening remains a real gap in the front-wall collision; the closed door itself blocks the threshold.

### Verification
- `node --check src/main.js` passed.
- `node --check server.js` passed.
- `npm test`: 10 contract tests passed.
- Browser rendering, real collision feel, door animation, and multi-client end-to-end behavior have **not** been visually verified in this environment. Run the game locally and inspect all eight approaches before approving the art direction.
- `npm run build` was not claimed as passed; dependencies may need installation with `npm install` first.

### Explicitly not changed
- No in-game voice, microphone, WebRTC, or Discord integration.
- No new Mafia roles or match phases in this pass.
- Existing multiplayer/server-authoritative game logic retained.
# BLACKWOOD — Gameplay Expansion & QA Notes v0.8.0

## Phase 4 — Stealth & Evidence
- Added synthesized footstep tones that vary by grass, gravel, stone and indoor wood.
- Local and remote footsteps use movement cadence, distance attenuation and a simple collider-ray occlusion approximation. Night movement packets are radius-filtered and remote avatars are hidden at distance or behind known colliders.
- Sprinting creates louder footstep evidence and periodic footprint events; crouching lowers the noise radius.
- Doors, windows and lamps are interactable and produce server-recorded world events.
- Nearby players receive private, non-attributed evidence clues; `R` requests contextual inspection.
- Evidence is retained on the player object for the room's reconnect window. Event storage is capped.

## Phase 5 — Night Infiltration & Sleep
- Players receive their assigned house and sleeping position privately; Mafia receives the target-to-house map privately.
- Each night begins with a return-home phase. Players use `E` at the bed; timeout forces late players to sleep.
- Sleeping state is synchronized. Non-Mafia sleeping players are held in a wall-facing first-person view; Mafia can get up and move.
- Mafia night target submission requires the target to be asleep, the target door to be open and the Mafia player to be physically near the target bedroom when infiltration is enabled.
- Server validates the target, door, phase and proximity. Infiltration produces ambiguous evidence without public actor attribution.

## Phase 6 — Host, Death & Spectator
- Added automated phase announcements and host-configurable lobby settings.
- Host inventory receives only public environment/elimination events; it does not receive secret role, Mafia action or investigation data.
- Dead players are blocked server-side from movement, world interaction, gestures, night actions and votes; their avatar is removed, leaving an empty space.
- Role reveal is configurable; a physical village noticeboard updates with morning deaths, vote eliminations and match results.

## Phase 7 — Social (No Voice)
- Added wave, point, raise-hand and shrug quick gestures with simple procedural arm poses on keys `1`–`4`.
- Discussion/voting remain tied to the authoritative match phases.
- No microphone, WebRTC, voice provider or Discord integration was added.

## Phase 8 — Weather, Settings & Roles
- Added clear, rain, fog, wind, storm and blackout states.
- Rain particles, fog density, storm flashes and lamp behavior respond to weather.
- Added local graphics quality and shadow controls.
- Host can configure timers, role reveal, evidence, infiltration, weather and Classic/Expanded role presets.
- Expanded preset includes Bodyguard protection and Jester victory when voted out.
- Added `/health` server endpoint and Node built-in contract tests.

## Validation
- `node --check server.js` passed.
- `node --check src/main.js` passed.
- `npm test`: 10 contract tests passed.
- DOM selector audit passed.
- npm install failed because registry DNS returned `EAI_AGAIN`; `npm run build` then reported `vite: not found`. Browser visuals and six-client end-to-end tests remain unverified.

## Explicitly incomplete

Full spatial audio, authored animations/assets, complete forensic clue discovery, intimidation/fake infiltration, full AI Host, complete death/spectator presentation, additional roles/maps, persistent accounts/database, moderation, production anti-cheat and deployment infrastructure are not yet implemented. See `README.md` and `BLACKWOOD_ROADMAP_STATUS.md` for the detailed list.


---
<!-- CHANGES_v0_15_1.md -->
# v0.15.1
- Fixed: as Mafia, victims were invisible in their beds. The view was not refreshed while walking, and the bed itself was hiding the person in it. Ghosts now see everyone in bed too.
- New: pick a name in the night list (number keys, or click) and that player's house lights up, with a marker and distance. Only you see it. It does not kill; that still happens at the bed.
- The lantern no longer washes out the view indoors.


---
<!-- CHANGES_v0_15_0.md -->
# v0.15.0

## Fixed: things that leaked secrets at night
- Going back to bed told every player's browser who had been awake.
- Doors, windows and lamps used at night were sent to sleeping players and spectators.
- The countdown was shorter when nobody alive held a role, so it revealed which roles were dead.
- An awake player's direction was sent to everyone.

## Fixed: rules
- The Mafia could kill, and players could get into bed, by standing outside against the wall.
- The server did not check walls, closed doors or furniture. It does now.
- A modified browser could change a vote or repeat a night action. Both are final now.
- The last vote was never announced when it ended the match.
- When a player left, their role disappeared from the night order and the results.
- After an early press of E at a bed, a Mafia player could get stuck and not be able to go home to sleep.

## Fixed: disconnecting
- Coming back gave you a new identity, which broke teammates, targets and who counted as asleep. You now keep the same one, and choices already made stay made.
- The host role now moves on after 8 seconds instead of 60.
- If the room no longer exists, you go back to the menu instead of getting stuck.
- R now finds traces from the whole night. Before, it only knew the last 90 seconds.
- The well no longer stands on a path in an 8-player village.

## New
- Journal (N): evidence, votes and meetings, player status, role guide. Share a clue with everyone.
- Results screen with statistics, roles and what really happened each night.
- Choose your character. Ready button, room settings summary and portraits in the lobby.
- Late joiners watch the match and play the next one. Duplicate names get a number.
- Volume sliders, field of view, subtitle size and reduce motion. All settings are remembered.
- Wind, rain, thunder, crickets and birds.
- Short tutorial, skippable, and "How to play" in the menus.
- Bots reason from what they saw: open doors, who lives where, votes. They never see secret roles.
- Mafia members see each other's pick.
- Host settings: number of Mafia, and whether the Doctor may repeat a target.
- One command and one port to host: `npm run play` or `START_GAME.bat`.

## Security
- Updated Vite, Socket.IO's engine and ws. The old versions had published vulnerabilities, one of them critical when the development server is reachable from the network.
- `npm run dev` now listens only on your own PC. Friends join through `npm run play` (port 3001).


---
<!-- CHANGES_v0_14_0.md -->
# v0.14.0
- Narrator only calls sleep, wake-ups and who died. Open doors are no longer announced anywhere (voice, text or noticeboard).
- Dawn: players walk to the table and sit themselves (40 s, adjustable). Late players are seated by force. Bots walk too.
- Menu: End match (host), Leave game, Lobby screen. Results also return everyone to the lobby screen.
- Fixed: bot controls and settings were missing from the lobby after leaving a room.


---
<!-- CHANGES_v0_13_0.md -->
# MAFIA RG5 v0.13.0

**UI** new in-game HUD (phase banner + countdown, role badge, context prompts, house marker), matching menu, bundled fonts.
**Host** Esc menu inside the village has Start match, bots, settings and Skip timer.
**Narrator** English voice + subtitles call every role to wake and sleep (toggle in the menu). Short pause between turns.
**Wake up** eyelids flutter open, you sit up; the Mafia looks around the room first.
**Death** you see the wall, hear steps, get hit, then become a free-flying spectator. The body stays in bed until next dusk.
**Mafia** press E at the victim's bed to kill. Closing the door behind you no longer blocks the kill.
**Doors** tap E = fast and loud, hold E = slow and silent. New creak/latch sounds.
**Your house** screen marker with distance, and your own name on the sign (only you see your name).
**Emotes** hold B: 6 original dances with original music (Floss, Wiggle, Robot, Disco, Hype, Twist) + wave, cheer, point, hand up. Disabled at night. Bots dance in the lobby and when they win.
**Characters** sit properly on chairs, real crouch (C), weapons removed.
**Smoothness** camera follows the mouse 1:1, no popping behind poles, houses merged to a few draw calls, lighter shadows.

Keys: WASD · Shift run · C crouch · E interact · V camera · F lantern · B emotes · N notes · H help · Tab cursor · Esc menu


---
<!-- CHANGES_v0_12_0.md -->
# MAFIA RG5 v0.12.0 — rebuilt with real 3D models

## Visuals (no more code-made boxes)
- **Houses** are assembled from a professional modular kit: timber/stone walls, tiled roofs with gables and chimney, arched windows with shutters, a real hinged door, stone base. Every other house is brick. 1.5 MB total.
- **Interiors**: single bed, nightstand + lamp, decorated cabinet, desk with chair and books, rug, standing lamp, wall shelf, warm ceiling light.
- **Characters**: rigged, animated models (Knight, Barbarian, Mage, Rogue, Hooded Rogue — picked from the player's name) with real animations: idle, walk, sneak, run, **sit down / sit / stand up on the chair**, **lie down / sleep / get up in bed**, death, open-door interact, gestures (1–4).
- **Forest**: model trees and rocks in two rings plus a far forest; a well and barrels/crates around the village.
- **Day/night cycle**: sunlight and blue sky during lobby/meeting/vote, dusk on the walk home, moonlit night with stars; smooth transitions.
- **Bloom** glow on lamps and lit windows (turned off with Graphics: Low).

## Gameplay
- Houses are 6 × 6 m; server bed/door/window positions match the new layout. Mafia bots still walk in, kill and leave doors open as clues.
- Footstep notes are only recorded at night (no daytime spam from people walking around).
- Host button **HOST · SKIP TIMER ▸** to cut role reveal / walk home / discussion / voting short.

## Tested
- `npm test` 12/12, build OK.
- Full bot match on the server with the new house geometry (infiltration on): kills, open-door clues, footprints, winner.
- Browser run with real keyboard input: walk to own house → "Open House NN" → E → walk in → "Lie down and sleep" → E → asleep.
- Screenshots: day table with seated animated characters, day/night village, interior, character lying in bed.


---
<!-- CHANGES_v0_11_0.md -->
# MAFIA RG5 v0.11.0

## New
- **Renamed** BLACKWOOD → MAFIA RG5 (Ragala Group 5).
- **Bots**: in the lobby the host has `+ ADD BOT` / `− REMOVE BOT`. Bots confirm their card, walk home along the paths, open their door, sleep, play their role at night (a Mafia bot really walks to the victim's house), and vote. Bots are sloppy and leave doors open about half the time.
- **Doors as clues**: all doors close at the start of every night, and your door shuts behind you when you lie down. The Mafia must open doors to get out and in, then **walk back and lie down in bed (E)**. Any door still open at dawn is announced and written on the noticeboard.
- **Muddy footprints**: anyone walking upright at night leaves footprints that everyone can see in the morning (crouching leaves none). They disappear when the next night starts.
- **Hearing while asleep**: sleepers hear footsteps/running/doors near their house ("Footsteps… right next to you") without seeing anything.
- **Names at night** are only visible within ~4 m.
- **Home beacon**: a light column marks your house when it's time to go to bed.

## Fixes / polish
- Bed: "Lie down and sleep" appears when you stand anywhere next to your own bed (no more hunting for one exact spot).
- Extra building (the hall) removed.
- Controls: crouch is now **C** (Ctrl+W closed the browser tab!), Alt-walk removed (Alt opened the browser menu), **TAB** frees/locks the cursor so you can click choices without pausing, mouse sensitivity slider in the pause menu, new over-the-shoulder orbit camera.
- Visuals: night sky with moon and stars, smoother grass/less noisy textures, cleaner shadows, smaller name tags.
- Door sound no longer plays for doors across the map (it revealed which house the Mafia entered).

## Tested
- `npm test` 12/12, build OK.
- Server match with 1 human + 5 bots (infiltration on): bots walk home and sleep, Mafia bot kills, open doors reported at dawn, footprints recorded, full match to a winner.
- Browser run: lobby with bots → seated with cards → sleep screen.


---
<!-- CHANGES_v0_10_1.md -->
# BLACKWOOD v0.10.1 — game-flow fixes

## Match flow (now plays like real Mafia)
1. Host starts → everyone is teleported to a chair at the table; a face-down card is dealt in front of each player. Your own card shows your role. You cannot stand up until everyone has confirmed.
2. Roles are re-dealt randomly every match (Fisher–Yates shuffle; the same person can get the same role again).
3. Return home → go to YOUR house (location shows "(YOURS)"), press E at the bed. Late players are put to bed automatically.
4. Night = separate turns. Each night the order of MAFIA / DOCTOR / DETECTIVE (/ BODYGUARD) is shuffled. Only the role whose turn it is wakes up, gets out of bed, acts, then is put back to bed. Dead roles still get a short fake turn so nobody can tell they are dead.
5. Sleeping players (Mafia included) see a black "YOU ARE ASLEEP" screen — they cannot see who walks in.
6. Morning → everyone wakes → discussion: everyone alive is seated back at the table → vote → next night starts automatically after 8 s (host can skip).
7. Match over → host presses BACK TO LOBBY to play again.

## Bugs fixed
- Houses: exactly one house per player (village is rebuilt for the player count; no shared/extra houses). Paths, street lamps and the noticeboard follow the layout.
- Night actions all happened at once → now strictly one role at a time.
- A player who moved at night was removed from the "sleeping" set, so the Mafia could not kill them.
- Mafia never went to sleep / never had the blind screen.
- Host received a log of who opened doors at night (revealed the Mafia) → host log only in lobby.
- Night masking: an awake player is reported to everyone else as still in bed (no position/sleep leak).
- Movement rejections silently desynced the server position (doors/beds then failed) → server now sends a position correction.
- Door flicker: a rejected door toggle no longer flips back and forth; the server now validates distance only and returns the true state.
- Vote / action buttons came back after submitting (every state update reset them).
- Bed prompt showed on every house and outside the return-home phase → only your own bed, only when it is time to sleep.
- Chairs could be used at night.
- Mafia infiltration radius was too tight to reach from beside the bed.
- Detective gets the result immediately on their turn.
- Game was stuck after RESULTS (no way back to lobby).

## Testing
- `npm test` 12/12, `vite build` OK.
- Full 6- and 8-bot matches against the real server: seating, cards, no-stand during reveal, forced sleep, turn order, kill, doctor save, detective result, discussion seating, vote, results, back to lobby.
- For local testing with fewer people: `MIN_PLAYERS=3 npm run dev`.


---
<!-- BLACKWOOD_ROADMAP_STATUS.md -->
# BLACKWOOD — Consolidated Roadmap & Status

**Current code build:** 0.8.0  
**Important:** Phases 4–8 now have working foundations in the existing project, but several advanced and production requirements remain incomplete. Do not interpret phase coverage as production completion.

## Phase status

### Phase 1 — 3D foundation and refinement
- Implemented: procedural village, eight houses, Town Hall, plaza, forest, interiors, doors, windows, lamps, beds, chairs, character controller, first-/third-person camera, movement and lighting refinement.
- Remaining: authored high-quality GLB assets, full animation rigs, complete collision/interior QA, final camera tuning across devices.

### Phase 2 — Multiplayer foundation
- Implemented: Socket.IO private rooms, room codes, 12-player cap, player sync, room isolation, door/window/lamp/seat/sleep state sync, reconnect grace period, movement speed/bounds validation.
- Remaining: persistent accounts/database, scalable multi-process room state, deployment hardening, latency/exploit testing and complete abandonment policy.

### Phase 3 — Mafia game logic
- Implemented: server-authoritative Mafia/Doctor/Detective/Civilian roles, private role delivery, confirmation, night actions, atomic resolution, Doctor/Bodyguard protection, private investigation, timed discussion/voting, tie handling, win checks and next-night host control.
- Expanded roles: Bodyguard and Jester are available in the Expanded preset.
- Remaining: broader role set, full configurable role counts, extensive disconnect/timeout regression tests and balance testing.

### Phase 4 — Stealth & Evidence
- Implemented: surface-dependent procedural footstep tones, movement-dependent noise radius, crouch/sprint differences, distance attenuation, simple collider-ray sound occlusion, radius-filtered night movement and hidden remote avatars, door/window/lamp events, sprint footprint events, private evidence notes, `R` inspection and event provenance.
- Remaining: full sound propagation/occlusion, authored spatial audio, physical footprint decals, richer clue network, complete investigation UI and sensory/evidence QA.

### Phase 5 — Night Infiltration & Mandatory Sleep
- Implemented: privately delivered assigned homes, return-home phase, bed interaction, server-validated sleep, timeout-forced sleep, procedural sleep pose, restricted wall-facing view for non-Mafia, Mafia movement after sleep, target door opening and bedroom-proximity validation, sleeping-target validation.
- Remaining: intimidation/fake infiltration, complete sleep/turn animations, wake-up sensory sequences, more robust shared-house bed presentation, full night stealth QA and map-wide interaction validation.

### Phase 6 — Host, Death & Spectator
- Implemented: automated phase announcements, human host lobby settings, host-safe event inventory, configurable role reveal, read-only spectator enforcement, eliminated-avatar removal/empty space and a physical village noticeboard.
- Remaining: generative AI Host, full human-host phase controls/permissions, physical noticeboard/death posters, empty-seat lifecycle, advanced spectator camera and full inventory UI.

### Phase 7 — Social features (NO IN-GAME VOICE)
- Implemented: four quick gestures with simple procedural arm poses, timed discussion and voting UI, external Discord explicitly outside game scope.
- Remaining: polished authored gesture clips, reactions, text chat if desired, accessibility polish and moderation.
- Explicitly excluded: microphone access, proximity/meeting/Mafia/spectator voice, push-to-talk, WebRTC/LiveKit/mediasoup and Discord integration.

### Phase 8 — Polish & Advanced Features
- Implemented: weather states (clear/rain/fog/wind/storm/blackout), rain particles, fog, storm flashes, lamp behavior, lantern, local graphics/shadow settings, configurable timers and Classic/Expanded role preset.
- Remaining: LOD/asset optimization, more maps, additional roles, performance profiling, loading/error UX, persistent user settings and device compatibility QA.

## Production systems still outstanding

- Persistent authentication/database and match history.
- AFK, abandonment, reporting, moderation and support tools.
- Comprehensive anti-cheat, collision/path validation and action rate limiting.
- Multi-process scaling, monitoring, structured logging, crash recovery, backups and deployment.
- Full automated integration and browser QA.

## Validation performed for 0.8.0

- `node --check server.js` passed.
- `node --check src/main.js` passed.
- `npm test`: 10 static contract tests passed.
- DOM selector integrity audit passed; no duplicate IDs or missing literal selectors.
- npm registry access failed with `EAI_AGAIN`, so dependencies could not be installed; `npm run build` consequently reports `vite: not found`. Vite build and live browser/multiplayer playtests remain unverified.

## Non-negotiable project decisions

1. Preserve real online multiplayer; do not fake it with local-only players.
2. Keep secret roles and game outcomes server-authoritative.
3. No hiding mechanics, secret passages, hidden rooms or alternative routes.
4. No in-game voice chat or Discord integration.
5. Preserve environmental audio and spatial stealth sounds.
6. Do not label a phase complete until its acceptance tests pass.
7. Continue modifying the existing project; do not replace it with a new mockup.
# v0.15.2
- Ready for free online hosting: see `ONLINE.md`.
- Internet lag no longer pulls players back while they run. Speed hacks are still stopped.
- About half the download size, and browsers keep the models, so later visits load faster.


# v0.15.3
Five AI testers played the game and looked for bugs. The ones that were confirmed are fixed here.

## Serious
- One malformed message could crash the server and end everybody's game.
- A player could get stuck in a doorway when the door closed on them.
- A doctored browser could tell who was awake at night from the data it received.
- After a short internet drop, players could be sent back to the menu. The game now retries for 2 minutes.
- If the link changes in the middle of a match, a friend types the same name and code, the host presses YES, and they get their seat and role back.

## Clues and results
- Doors left open during the day looked like night clues. All doors are now shut when night starts.
- The last night kill of a match was never announced.
- A victim who left during the death scene had no name in the morning.

## Screen and controls
- JOIN ROOM was off the screen on small laptops.
- The mouse could stay locked while the role card, a night choice or the vote needed clicking.
- Bodies stay in bed after a page refresh. The clock no longer shows the wrong time.
- The help bar no longer covers the role badge. Esc no longer resets the spectator camera.
- Old notices are cleared when you leave a room. The end of a match no longer says "Another night is coming".

# v0.16.0
- New host option: Jester, off by default. It replaces one Civilian and works with any number of players. It is no longer part of the Expanded preset.
- Dead players see "YOU ARE DEAD", and during the Mafia turn they see one pixelated figure enter the victim's house. It has no name and no recognisable look, and it always comes from the square, never from the killer's real house.
- The host can choose 1 to 5 Mafia. The Mafia must start as fewer than half of the players, otherwise it would win at the first dawn.
