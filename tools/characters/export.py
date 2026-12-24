"""Rebuilds public/models/chars/*.glb.

    blender --background --python tools/characters/export.py -- [--blend out.blend] [Knight Mage ...]

--blend also saves an editable, rigged scene with every built character standing side by side.
"""
import os, sys
import bpy
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import build, kit

CHARS = os.path.join(HERE, '..', '..', 'public', 'models', 'chars')
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
blend = os.path.abspath(args.pop(args.index('--blend') + 1)) if '--blend' in args else None
names = [a for a in args if a != '--blend'] or list(build.BUILDERS)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
win = bpy.data.window_managers[0].windows[0]; sc = win.scene
for i, name in enumerate(names):
    path = os.path.join(CHARS, name + '.glb'); data = build.BUILDERS[name]().finish(48)
    kit.write_glb(data, name, path, path)  # skeleton and clips come from the file being replaced
    print(f"{name}: {len(data['t'])} triangles, {os.path.getsize(path) // 1024} KB")
    if blend:
        before, old_mats = set(bpy.data.objects), set(bpy.data.meshes)
        with bpy.context.temp_override(window=win, scene=sc, view_layer=sc.view_layers[0]): bpy.ops.import_scene.gltf(filepath=path, disable_bone_shape=True)
        new = [o for o in bpy.data.objects if o not in before]; arm = next(o for o in new if o.type == 'ARMATURE')
        for o in new:
            if o.type == 'MESH': bpy.data.objects.remove(o)
        sc.collection.objects.link(kit.to_blender(data, name, arm)); arm.name = name + '_Rig'; arm.location.x = (i - (len(names) - 1) / 2) * 2.2
if blend:
    bpy.data.orphans_purge(do_recursive=True); bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True)
