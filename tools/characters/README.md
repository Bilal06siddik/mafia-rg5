# Characters

The five player models are original work, modelled in Blender by the scripts in this folder:

- `kit.py`: shapes, bone weights, baked shading and the `.glb` writer.
- `build.py`: one function per character. Colours and proportions are plain numbers near the top of each.
- `export.py`: rebuilds `public/models/chars/*.glb` (needs Blender 5.1 or newer).

```
blender --background --python tools/characters/export.py
blender --background --python tools/characters/export.py -- --blend characters.blend
```

The second form also saves a rigged scene you can open and edit by hand. The skeleton is the
KayKit one already stored in the `.glb` files; the export keeps it exactly as it is. The KayKit clips are in
`public/models/chars/animations.glb`, which all five characters share, so sitting, lying, walking, gestures and dances
need no changes. Colour and soft shadows are stored per vertex, so there are no texture files.

After an export, run `node tools/characters/lod.mjs`. It writes `lighter.bin`: shorter triangle lists for the same models,
used for characters far away and for shadows. The models themselves stay as they are.
