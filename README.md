# MAFIA RG5

A 3D multiplayer Mafia game that runs in the browser (Three.js + Socket.IO). 5 to 12 players, with bots for empty seats. Talk with the built-in voice chat, or on any call.

## Play (Windows)
1. Install Node.js 22 LTS from nodejs.org (once).
2. Double-click `START_GAME.bat`. The game opens at `http://localhost:3001`.

By hand, on any system (in PowerShell use `npm.cmd` instead of `npm`):
```bash
npm install
npm run play     # builds the game and serves everything on port 3001
```

## Desktop app (Windows and macOS)
The same game in its own window. There is no server: the match runs in the host's app, and friends connect to it directly.

- **Get it:** open [the latest release](https://github.com/Bilal06siddik/mafia-rg5/releases/latest) and download `Mafia-RG5-Windows.exe` or `Mafia-RG5-Mac.dmg`. You install it once: the app fetches new versions of the game by itself, usually without a restart.
- **First start:** the app is not signed with a paid certificate, so the system warns once. Windows: **More info > Run anyway**. macOS: open it once, then **System Settings > Privacy & Security > Open Anyway**.
- **Host:** create a game and send the room code. The match ends when the host closes the app.
- **Join with the code:** type it and press Join. Public relays introduce the two computers (they see only encrypted text), then the game runs directly between them.
- **Find open games:** press **Find open games** on the start screen to see games anywhere in the world, and join with one click. New games are listed unless the host picks **Private** under **Who can join?** in the lobby. That choice is remembered for their next games.
- **Join without any relay:** the host presses **Invite by text** and sends the text to one friend. The friend pastes it where the room code goes and sends the reply back.
- **Good to know:** the host and each friend can see each other's internet address. Some strict networks (offices, some mobile internet) block direct connections; then try another network. Everyone needs the same version of the game.

## Let friends join in a browser
Only the host needs the files. Friends open a link in Chrome or Edge.

- **Same Wi-Fi:** the start window prints an address such as `http://192.168.1.20:3001`. Send that. If Windows Firewall asks, allow Node.js on private networks.
- **Over the internet:** run a tunnel to port 3001 while the game is running, then send the https link it prints. For example, with Cloudflare's free tool: `cloudflared tunnel --url http://localhost:3001`. Anyone with the link can reach your game, so share it only with friends and close it when you finish.
- **One permanent link, free, without your PC:** follow `ONLINE.md` (Render).
- **On a server or VPS:** `npm install && npm run build && npm start`. Set `PORT` to change the port.

Create a room, send the 6-character code, add bots if you are fewer than 6, and start.

## Voice chat
On by default; the host can turn it off in the lobby: **Change rules > Table > Voice chat**. Everyone enters muted, and **M** (or the microphone button) unmutes and mutes.

- **The game does the silencing:** you are silent once you lie down to sleep, the living are all silent at night, and dead players hear the table but are heard only by other ghosts until the results.
- **One loud friend:** click the microphone sign next to a name in the lobby or at the table to stop hearing that player. Volume and microphone are in Settings.
- **Nobody hears you?** While your microphone is on, the lobby shows a level bar that moves when you speak. It moves while you are muted too. If the game hears nothing, it says so and lists what to check.
- **Use headphones** if you can, so your microphone does not pick up the others.
- **Microphone permission:** the Windows app needs no extra permission. A Mac asks once, and a browser asks too. The game says where to look, and if the microphone is blocked it lists the steps to undo that.
- **In a browser** the microphone needs an `https` link or `localhost`. On a plain `http://192.168…` address people can only listen; the desktop app has no such limit.
- **Good to know:** sound goes directly between the players, so all players in the room can see each other's internet address. If a network blocks that, a warning sign shows next to the name.

## Settings on the server (environment variables)
| Name | Default | Meaning |
|---|---|---|
| `PORT` | 3001 | Port for the game |
| `MIN_PLAYERS` | 5 | Players needed to start |
| `CLIENT_ORIGIN` | any | Allowed websites, comma-separated, if you host the page elsewhere |

`NODE_ENV=test` turns on fixed roles and short timers for the automated tests. Never use it for a real game.

## Development
```bash
npm run dev        # live reload at http://localhost:5173
npm test           # unit, contract and full-match tests (about 20 seconds: all matches are played at the same time)
npm run test:mp    # movement, seat and door checks; start `npm run server` first
npm run app        # the desktop app with live reload (needs Rust, see tauri.app)
npm run app:build  # the installer for this system
npm run balance    # win rates of bot matches with 5 and 6 players
node tools/look.mjs <path of Chrome>  # after npm run build: pictures of every time of day and weather, checked for broken pixels
```
| Where | What |
|---|---|
| `server/game.js` | Rooms, phases, timers, bots walking, everything sent to players |
| `server.js` | Normal host: web server and Socket.IO |
| `src/desktop.js`, `src/p2p.js`, `src/relay.js`, `src/finder.js` | Desktop app: choosing a game, direct connections, room codes, the server finder |
| `src/host.worker.js`, `server/worker-io.js` | Desktop app: the game server inside the host's app |
| `src-tauri/`, `src/window.js` | Desktop app: window, installers, updates (Tauri) |
| `.github/workflows/release.yml` | Publishes each new version (see below) |
| `server/rules.js` | Pure rules: roles, night result, votes, victory |
| `server/points.js` | Points for each role and the best player, worked out after the match |
| `server/botbrain.js` | How bots decide |
| `shared/world.js` | House, wall, door and furniture geometry, used by both sides |
| `shared/dreams.js`, `src/dreams.js` | Dream mini-games: the rules, and drawing them |
| `shared/ghosts.js`, `src/ghosts.js` | Ghosts: what the dead may do, how they look, the bet and whisper panel |
| `src/main.js`, `src/ui.js` | 3D game, panels |
| `src/sounds.js`, `src/ambience.js`, `src/audio.js` | Sound effects, wind and weather, volume. The recordings are in `public/sounds` |
| `src/scenery.js`, `src/post.js`, `src/art.js` | Ground, grass, sky, rain; glow and smooth edges; painted textures |
| `shared/wardrobe.js`, `src/wear.js`, `src/closet.js` | Looks: the allowed list, dressing a character, the wardrobe screen |
| `src/models.js`, `shared/model-pack.js`, `tools/pack-models.mjs` | Loading the 3D models. A build packs them, so that updates are a smaller download |
| `tools/blender/` | Blender sources of clothes, houses and props |

**New version of the game:** raise `version` in `package.json` and get it into `main`. GitHub publishes it in a few minutes, and installed apps fetch it at the next start (or within about two minutes while the start screen is open, or right away with **Check for updates** there). Friends need the same first two numbers to play together.

**New version of the app itself:** only after a change in `src-tauri/`. Also set `version` in `src-tauri/tauri.conf.json` to the same number. GitHub then builds both installers, which takes much longer. Before the installers are kept, GitHub installs an old app on Windows and lets it replace itself with the new one (`tests/app-update-check.mjs`).

Models: `docs/ASSETS.md`. All changes by version: `changes/`. Rules and features: `MAFIA_RG5_FEATURES.md`. Audit: `AUDIT_REPORT.md`. Tests: `TEST_REPORT.md`. Art credits: `CREDITS.md`.
