# Models

Everything lives in `public/models` (16 MB in total). A player downloads only what is on screen.

| Folder | What | Made by |
|---|---|---|
| `chars/` | The 5 first characters, and `rig.glb` with the shared skeleton and movements | Characters: this project (`tools/characters`). Skeleton and movements: KayKit |
| `wear/` | 108 pieces of clothing, one file each | This project, in Blender. 4 outfits, 5 heads and 3 hats are recoloured KayKit pieces |
| `style/` | 10 house looks, laid over the shared house kit | This project, in Blender |
| `village/` | 19 props: 8 beside doors, 11 for the green and the table | This project, in Blender |
| `house_kit.glb` | Walls, roof, door, windows | Quaternius |
| `furniture/`, `nature/`, `props/` | Furniture, trees, rocks, well | KayKit |

## Blender sources (`tools/blender`)
| File | What |
|---|---|
| `wardrobe.blend` | Every piece of clothing and the 20 characters, ready to open |
| `village.blend` | Every house look and prop, ready to open |
| `kit.py`, `heads.py`, `hats.py`, `outfits.py`, `extras.py` | Build the clothing |
| `village.py` | Builds houses and props |
| `build.py`, `showcase.py` | Write the clothing files; write `wardrobe.blend` and a picture |

```bash
pip install bpy
python tools/blender/build.py             # all clothing, or: build.py king tophat
npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions && node tools/pack-wear.mjs
python tools/blender/village.py           # houses and props
```
The scripts rebuild the models from scratch. If you edit a `.blend` by hand, export that piece yourself; running the scripts would overwrite it.

`source/` keeps the original KayKit characters. The clothing scripts read hands, faces and a few pieces from them.

## How clothing works
- Pieces use the KayKit skeleton, so every movement works with every piece.
- A piece has no picture. The texture position says which colour zone a face belongs to (skin, hair, main, second, detail, or a fixed material) and how dark it is. `src/wear.js` paints the zones and joins the pieces into one mesh.
- `shared/wardrobe.js` is the list of everything allowed. To add a piece: model it, export it as `wear/<slot>_<name>.glb`, add its name there. `npm test` checks that files and list match.

## House looks
`HOUSE_STYLES` in `src/house.js` sets wall type, colours, roof and the item beside the door. `npm test` checks that no model covers a door, house sign or window, enters the room, or sticks out where people walk.
