# MAFIA RG5

A 3D multiplayer Mafia game that runs in the browser (Three.js + Socket.IO). 6 to 12 players, with bots for empty seats. Talk to your friends on Discord or any call.

## Play (Windows)
1. Install Node.js 22 LTS from nodejs.org (once).
2. Double-click `START_GAME.bat`. The game opens at `http://localhost:3001`.

By hand, on any system (in PowerShell use `npm.cmd` instead of `npm`):
```bash
npm install
npm run play     # builds the game and serves everything on port 3001
```

## Desktop app (Windows and macOS)
The same game in its own window, with the game server inside, so nobody needs Node.js or a website.

- **Get it:** on GitHub, open **Actions > Desktop app**, choose the latest run and download `Mafia-RG5-Windows` or `Mafia-RG5-Mac`. Or build the one for your own system with `npm run app:build` (it goes into `release/`). `npm run app` opens the app without an installer.
- **First start:** the app is not signed with a paid certificate, so the system warns once. Windows: **More info > Run anyway**. macOS: open it once, then **System Settings > Privacy & Security > Open Anyway**.
- **Host:** keep "Where to play" on **This computer** and create a game. **Copy invite link** gives friends a link for the app or for a browser. The match ends when the host closes the app.
- **Join:** choose **A friend's computer** and paste the invite link, or type the address the host sees.
- This works on the same Wi-Fi. Over the internet, a tunnel (below) is still needed: paste its https link in the app.

## Let friends join
Only the host needs the files. Friends open a link in Chrome or Edge.

- **Same Wi-Fi:** the start window prints an address such as `http://192.168.1.20:3001`. Send that. If Windows Firewall asks, allow Node.js on private networks.
- **Over the internet:** run a tunnel to port 3001 while the game is running, then send the https link it prints. For example, with Cloudflare's free tool: `cloudflared tunnel --url http://localhost:3001`. Anyone with the link can reach your game, so share it only with friends and close it when you finish.
- **One permanent link, free, without your PC:** follow `ONLINE.md` (Cloudflare or Render).
- **On a server or VPS:** `npm install && npm run build && npm start`. Set `PORT` to change the port.

Create a room, send the 6-character code, add bots if you are fewer than 6, and start.

## Settings on the server (environment variables)
| Name | Default | Meaning |
|---|---|---|
| `PORT` | 3001 | Port for the game |
| `MIN_PLAYERS` | 6 | Players needed to start |
| `CLIENT_ORIGIN` | any | Allowed websites, comma-separated, if you host the page elsewhere |

`NODE_ENV=test` turns on fixed roles and short timers for the automated tests. Never use it for a real game.

## Development
```bash
npm run dev        # live reload at http://localhost:5173
npm test           # unit, contract and full-match tests (about 3 minutes)
npm run test:cf    # the full matches again, on Cloudflare's runtime
npm run test:mp    # movement, seat and door checks; start `npm run server` first
npm run test:app   # opens the desktop app, hosts a game and joins one; run `npm run build` first
npm run balance    # win rates of thousands of bot matches
```
| Where | What |
|---|---|
| `server/game.js` | Rooms, phases, timers, bots walking, everything sent to players |
| `server/host.js`, `server.js` | Normal host: web server and Socket.IO |
| `desktop/`, `src/desktop.js` | Desktop app: window, hosting inside the app, choice of server |
| `cloudflare/` | Cloudflare host: the same game in a Durable Object |
| `server/rules.js` | Pure rules: roles, night result, votes, victory |
| `server/botbrain.js` | How bots decide |
| `shared/world.js` | House, wall, door and furniture geometry, used by both sides |
| `src/main.js`, `src/ui.js`, `src/audio.js` | 3D game, panels, sound |

Rules and features: `MAFIA_RG5_FEATURES.md`. Audit: `AUDIT_REPORT.md`. Tests: `TEST_REPORT.md`. Art credits: `CREDITS.md`.
