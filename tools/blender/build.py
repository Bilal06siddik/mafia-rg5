# python tools/blender/build.py [part ...]   -> public/models/wear/*.glb (showcase.py writes wardrobe.blend)
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import outfits
SETS = {'outfit': outfits.O}
for mod, key in (('heads', 'head'), ('hats', 'hat'), ('extras', None)):
    try:
        m = __import__(mod)
        for k, v in (m.SETS.items() if key is None else [(key, m.O)]): SETS[k] = v
    except ImportError as e:
        if mod not in str(e): raise
def main(only):
    bpy.ops.wm.read_factory_settings(use_empty=True); out = os.path.join(ROOT, 'public/models/wear'); os.makedirs(out, exist_ok=True); arm = rig(); mat = bpy.data.materials.new('wear'); made = []
    for kind, items in SETS.items():
        for name, fn in items.items():
            if only and name not in only and kind not in only: continue
            o = make(f'{kind}_{name}', fn(), arm, mat); path = os.path.join(out, f'{kind}_{name}.glb'); export(path, [o], arm); tris = sum(len(p.vertices) - 2 for p in o.data.polygons); made.append(o); print('MADE', kind, name, tris, 'tris', os.path.getsize(path) // 1024, 'KB', flush=True)
if __name__ == '__main__': main(set(sys.argv[1:]))
