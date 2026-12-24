# Put the game online for free

## Cloudflare (no card asked when this was set up)

One permanent link that is ready at once. Needs a free Cloudflare account and Node.js:

```bash
npm install
npx wrangler login
npm run deploy
```

The link is printed at the end, like `https://mafia-rg5.<your-name>.workers.dev`. Run `npm run deploy` again to update the game; that closes open rooms.

- The free plan allows 100,000 Durable Object requests a day (20 game messages count as one). When it runs out, the game stops until 00:00 UTC. Other Workers on the same account may use the same daily limits.
- Rooms live in memory. They are lost if Cloudflare restarts the server.
- `REGION` in `wrangler.jsonc` says where the server first starts (`weur` is Western Europe). It cannot be moved afterwards.

## Render (may ask for a card)

One permanent link. Nobody installs anything, and your PC does not need to be on.

1. **GitHub:** make an account at github.com, then create a new repository named `mafia-rg5`. Private is fine.
2. On the empty repository page, click **uploading an existing file**. Open this project folder, select everything in it, and drag it in. Do not include `node_modules` or `dist` if they exist. Click **Commit changes**.
   Check: `package.json` must be on the first page of the repository, not inside another folder.
3. **Render:** go to render.com, sign in with GitHub, then **New > Web Service** and choose the repository.
4. Fill in:

   | Field | Value |
   |---|---|
   | Language | Node |
   | Region | Frankfurt |
   | Build Command | `npm install --include=dev && npm run build` |
   | Start Command | `npm start` |
   | Instance Type | **Free** |

5. Click **Deploy**. When it says **Live**, your link is at the top, like `https://mafia-rg5.onrender.com`.

## Good to know
- After 15 minutes with nobody connected the free server sleeps. The first person to open the link then waits about a minute.
- Open rooms are lost when it sleeps or restarts. Finish the match, then close.
- To update the game, upload the changed files to the same repository. Render rebuilds by itself.
