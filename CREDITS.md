# Art and sound credits (all CC0 / public domain — free for any use)

- **Houses** (walls, roofs, doors, windows, shutters, chimneys, borders): *Medieval Village MegaKit* by **Quaternius** — https://quaternius.itch.io/medieval-village-megakit
- **Characters**: original models made in Blender for this game (`tools/characters`).
- **Character skeleton + animations**: *KayKit Character Pack: Adventurers* by **Kay Lousberg** — https://kaylousberg.itch.io/kaykit-adventurers
- **Wardrobe** (17 heads, 24 hats, 20 outfits, face, back, neck and hand items), **ten house looks** and **village props**: made for this game in Blender. They use the KayKit skeleton and body, and may be used under the same CC0 terms. The 5 original heads, 3 hats and 4 outfits in the wardrobe are recoloured KayKit pieces
- **Furniture** (beds, chairs, tables, lamps, rugs, cabinets): *KayKit Furniture Bits* by **Kay Lousberg**
- **Trees, rocks, barrels, crates, well**: *KayKit Medieval Hexagon Pack* by **Kay Lousberg**

No copyrighted characters, brands or paid assets are used. Model sources: `docs/ASSETS.md`.

`tools/pack.mjs` and `tools/kit.mjs` are the scripts used to convert these packs into `public/models/*.glb`
(needs `npm i -D @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions sharp` only if you want to re-run them).

## Sounds
All CC0, no credit required. `tools/sounds.mjs` cuts and levels the recordings into `public/sounds/*.mp3`.

- **Doors, hits, bell, wood, paper, cloth, clicks**: *Impact Sounds*, *RPG Audio* and *Interface Sounds* by **Kenney** — https://kenney.nl (taken from the npm package `game-sound-effects` 0.2.5)
- **Freesound** recordings (taken from the npm package `com.mavrodiev.asset-library` 1.4.0):
  birds by Nox_Sound (https://freesound.org/s/570492/), wind by keweldog (https://freesound.org/s/181801/),
  rain by loopbasedmusic (https://freesound.org/s/157487/), rain on a roof by PhilllChabbb (https://freesound.org/s/232731/),
  thunder by Fission9 (https://freesound.org/s/534023/) and loganzsound (https://freesound.org/s/840628/), creaking door by JarredGibb (https://freesound.org/s/219499/),
  steps on grass by Fission9 (https://freesound.org/s/521587/), on floorboards by conleec (https://freesound.org/s/148466/) and on concrete by cris (https://freesound.org/s/167685/)
- Dance songs (`public/songs`) and the applause, cheer, laugh, whizz and boom sounds: made for this game by `tools/songs.py`.
