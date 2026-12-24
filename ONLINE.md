# Put the game online for free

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
