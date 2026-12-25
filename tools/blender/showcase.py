# Dresses all twenty presets inside Blender, saves wardrobe.blend and renders a picture with Cycles.
import sys, os, json, subprocess; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import build
def presets():
    js = "import('./shared/wardrobe.js').then(w=>console.log(JSON.stringify({p:w.PRESETS.map(p=>({name:p.name,look:w.readLook(p.look)})),c:w.COLORS})))"
    return json.loads(subprocess.check_output(['node', '-e', js], cwd=ROOT))
FIXED = dict(leather='#8a5238', steel='#a3b0b8', gold='#e2ac3c', white='#f1efe9', black='#24242b', eye='#14181b', linen='#d8c7a4', wood='#8a5c3a', red='#c62f3a', glow='#46e8ff', pale='#cfd8dc', fur='#85705f', glass='#9adfe8', green='#5a9a52', dark='#4a3b3a', rose='#d9688c', blue='#4a74b8')
def paint(name, pick):
    """One tiny colour sheet per character: 32 zones wide, light at the bottom to dark at the top (UV.y is flipped on export)."""
    im = bpy.data.images.new(name, 32, 16); px = []
    for y in range(16):
        t = 1 - y / 15
        for x in range(32):
            z = ZONES[x] if x < len(ZONES) else 'white'; h = pick.get(z) or FIXED[z]; c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; k = .84 if z == 'skin' else .66; px += [lerp(v + (1 - v) * .08, v * k, t) for v in c] + [1]
    im.pixels = px; im.pack(); m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; b = n['Principled BSDF']; t = n.new('ShaderNodeTexImage'); t.image = im; t.interpolation = 'Closest'; m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .55; return m
def main(out, only=None):
    data = presets(); bpy.ops.wm.read_factory_settings(use_empty=True); arm = rig(); C = data['c']; D = {'skin': C['skin'][0], 'hair': C['hair'][1], 'main': C['cloth'][8], 'second': C['cloth'][2], 'trim': C['cloth'][0]}; base = paint('Default colours', D); parts = {}
    for kind, items in build.SETS.items():
        col = bpy.data.collections.new('Parts: ' + kind); bpy.context.scene.collection.children.link(col)
        for name, fn in items.items(): o = make(f'{kind}_{name}', fn(), arm, base); bpy.context.scene.collection.objects.unlink(o); col.objects.link(o); parts[kind, name] = o
        col.hide_render = col.hide_viewport = True
    show = bpy.data.collections.new('Twenty characters'); bpy.context.scene.collection.children.link(show); arm.hide_render = True; arm.hide_set(True)
    for i, p in enumerate(data['p']):
        L = p['look']; a = arm.copy(); a.name = p['name']; show.objects.link(a); a.location = ((i % 7 - 3) * 1.6 + (.81 if i // 7 == 1 else 0) + (.4 if i >= 14 else 0), (i // 7) * 1.75, (i // 7) * .55); a.rotation_mode = 'XYZ'; a.rotation_euler = (0, 0, math.radians(-14 + (i * 37) % 28)); a.hide_render = True
        mat = paint(p['name'], {'skin': C['skin'][L['skin']], 'hair': C['hair'][L['hair']], **{k: C['cloth'][L[k]] for k in ('main', 'second', 'trim')}}); hat = L['hat'] not in ('none', 'tiara', 'laurel', 'neonvisor')
        for s in ('head', 'hat', 'outfit', 'face', 'back', 'neck'):
            if L[s] == 'none': continue
            o = parts[s, L[s]].copy(); o.data = o.data.copy(); show.objects.link(o); o.parent = a; o.matrix_parent_inverse = Matrix(); o.modifiers[0].object = a; o.data.materials[0] = mat; o.name = f"{p['name']} {s}"
            if s == 'head' and hat:
                for v in o.data.vertices:
                    if v.co.z > 1.8:
                        r = math.hypot(v.co.x, v.co.y); lim = .485 * math.sqrt(max(.05, 1 - ((v.co.z - 1.8) / .4) ** 2 * .75))
                        if r > lim: v.co.x *= lim / r; v.co.y *= lim / r
                        v.co.z = min(v.co.z, 2.2)
        for sd, sg in (('l', 1), ('r', -1)):
            pb = a.pose.bones['upperarm.' + sd]; h = pb.bone.head_local; pb.matrix = Matrix.Translation(h) @ Matrix.Rotation(math.radians(sg * 56), 4, 'Y') @ Matrix.Translation(-h) @ pb.bone.matrix_local
    s = bpy.context.scene; bpy.ops.mesh.primitive_plane_add(size=60); fl = bpy.context.object; fl.name = 'Floor'; fm = bpy.data.materials.new('Floor'); fm.use_nodes = True; fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.23, .3, .33, 1); fl.data.materials.append(fm)
    for r in (1, 2): bpy.ops.mesh.primitive_cube_add(size=1, location=(0, r * 1.75 + 5 - .87, r * .55 / 2)); st = bpy.context.object; st.scale = (30, 10, r * .55); st.name = f'Step {r}'; st.data.materials.append(fm)
    w = bpy.data.worlds.new('Sky'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .85, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
    l = bpy.data.lights.new('Key', 'AREA'); l.energy = 1500; l.size = 6; lo = bpy.data.objects.new('Key', l); lo.location = (-6, -8, 9); s.collection.objects.link(lo); lo.rotation_euler = (Vector((0, 1, 1)) - lo.location).to_track_quat('-Z', 'Y').to_euler()
    c = bpy.data.cameras.new('Camera'); c.lens = 55; co = bpy.data.objects.new('Camera', c); co.location = (0, -17.5, 5.6); s.collection.objects.link(co); s.camera = co; co.rotation_euler = (Vector((0, 1.2, 1.55)) - co.location).to_track_quat('-Z', 'Y').to_euler()
    s.render.engine = 'CYCLES'; s.cycles.samples = 28; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = 1600, 800; s.view_settings.view_transform = 'Standard'; s.render.filepath = out
    bpy.context.preferences.filepaths.save_version = 0; bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'wardrobe.blend'), compress=True); bpy.ops.render.render(write_still=True)
if __name__ == '__main__': main(sys.argv[1] if len(sys.argv) > 1 else '/tmp/wardrobe.png')
