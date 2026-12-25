# Small modelling toolbox for the MAFIA RG5 wardrobe. Runs with Blender's Python (`pip install bpy`).
# Space: Blender Z up, characters face -Y, T-pose, KayKit units. A part is a list of pieces; every vertex carries bone weights,
# every face corner a colour zone (UV.x) and a shade 0 light .. 1 dark (UV.y). The game paints the zones.
import bpy, bmesh, math, os
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
CHARS = os.environ.get('RG5_CHARS', os.path.join(HERE, 'source'))
ZONES = ['skin', 'hair', 'main', 'second', 'trim', 'leather', 'steel', 'gold', 'white', 'black', 'eye', 'linen', 'wood', 'red', 'glow', 'pale', 'fur', 'glass', 'green', 'dark', 'rose', 'blue']
Z = {n: i for i, n in enumerate(ZONES)}
BONES = ['root', 'hips', 'spine', 'chest', 'upperarm.l', 'lowerarm.l', 'wrist.l', 'hand.l', 'upperarm.r', 'lowerarm.r', 'wrist.r', 'hand.r', 'head',
         'upperleg.l', 'lowerleg.l', 'foot.l', 'toes.l', 'upperleg.r', 'lowerleg.r', 'foot.r', 'toes.r', 'handslot.l', 'handslot.r']
B = {n: i for i, n in enumerate(BONES)}
smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a)))) if a != b else float(x > a)
lerp = lambda a, b, t: a + (b - a) * t

class Piece:
    def __init__(s, V, F, zone, shade=None, W=None, sharp=35):
        s.V = [Vector(v) for v in V]; s.F = [tuple(f) for f in F]; s.sharp = sharp
        s.zone = [Z[zone]] * len(s.F) if isinstance(zone, str) else list(zone)
        s.shade = shade  # per-face-corner list of lists, or None = by height
        s.W = W          # list of {bone: weight}
    def move(s, x=0, y=0, z=0): s.V = [v + Vector((x, y, z)) for v in s.V]; return s
    def scale(s, x=1, y=None, z=None, at=(0, 0, 0)):
        y = x if y is None else y; z = x if z is None else z; a = Vector(at)
        s.V = [Vector(((v.x - a.x) * x, (v.y - a.y) * y, (v.z - a.z) * z)) + a for v in s.V]
        if x * y * z < 0: s.F = [f[::-1] for f in s.F]; s.shade = [c[::-1] for c in s.shade] if s.shade else None
        return s
    def rot(s, ax, deg, at=(0, 0, 0)): m = Matrix.Rotation(math.radians(deg), 3, ax); a = Vector(at); s.V = [m @ (v - a) + a for v in s.V]; return s
    def bend(s, fn): s.V = [Vector(fn(v.copy())) for v in s.V]; return s
    def paint(s, zone, test): # recolour faces whose centre passes the test
        for i, f in enumerate(s.F):
            c = sum((s.V[k] for k in f), Vector()) / len(f)
            if test(c): s.zone[i] = Z[zone]
        return s
    def bone(s, name): s.W = [{name: 1.0} for _ in s.V]; return s
    def weigh(s, fn): s.W = [fn(v) for v in s.V]; return s
    def flat(s): s.sharp = 1; return s
    def copy(s): return Piece([v.copy() for v in s.V], s.F, s.zone, [list(c) for c in s.shade] if s.shade else None, [dict(w) for w in s.W] if s.W else None, s.sharp)
    def mirror(s): # other side of the body, bones swapped
        c = s.copy(); c.scale(-1, 1, 1)
        if c.W: c.W = [{(k[:-1] + {'l': 'r', 'r': 'l'}[k[-1]] if k[-2:] in ('.l', '.r') else k): w for k, w in d.items()} for d in c.W]
        return c
def both(p): return [p, p.mirror()]

# ---- the original CC0 characters: pieces, weights and surfaces to build on -----------------------------------------------
_src = {}
def source(name):
    if name not in _src:
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(CHARS, name + '.glb'))
        objs = [o for o in bpy.data.objects if o not in before]; out = {}
        for o in objs:
            if o.type != 'MESH' or not o.name.split('_')[0] in ('Knight', 'Barbarian', 'Mage', 'Rogue'): continue
            me, mw = o.data, o.matrix_world; uv = me.uv_layers[0].data; names = [g.name for g in o.vertex_groups]
            V = [mw @ v.co for v in me.vertices]
            W = [{names[g.group]: g.weight for g in v.groups if g.weight > .001} for v in me.vertices] if names else [{o.parent_bone: 1.0} for _ in V]
            F, cell, sh = [], [], []
            for p in me.polygons:
                u = sum(uv[l].uv[0] for l in p.loop_indices) / p.loop_total; v = sum(1 - uv[l].uv[1] for l in p.loop_indices) / p.loop_total
                row = min(3, int(v * 4)); F.append(tuple(p.vertices)); cell.append(f'{int(u * 8)}{int(v * 8)}'); sh.append([min(1, max(0, (1 - uv[l].uv[1]) * 4 - row)) for l in p.loop_indices])
            out[o.name.split('.')[0].split('_', 1)[1]] = (V, F, cell, sh, W)
        for o in objs: bpy.data.objects.remove(o, do_unlink=True)
        _src[name] = out
    return _src[name]
def kk(char, part, zones, drop=(), keep=None):
    """A piece of an original character. zones: {'uv cell': zone}; '*' is the rest."""
    V, F, cell, sh, W = source(char)[part]; keepF = [i for i in range(len(F)) if cell[i] not in drop and (keep is None or keep(sum((V[k] for k in F[i]), Vector()) / len(F[i]), cell[i]))]
    used = sorted({k for i in keepF for k in F[i]}); ix = {k: n for n, k in enumerate(used)}
    return Piece([V[k].copy() for k in used], [tuple(ix[k] for k in F[i]) for i in keepF], [Z[zones.get(cell[i], zones.get('*', 'main'))] for i in keepF], [list(sh[i]) for i in keepF], [dict(W[k]) for k in used])

_bvh = {}
def _surface(key, parts):
    if key not in _bvh:
        V, F, W = [], [], []
        for c, p in parts:
            v, f, _, _, w = source(c)[p]; n = len(V); V += v; W += w
            for q in f:
                for i in range(1, len(q) - 1): F.append((q[0] + n, q[i] + n, q[i + 1] + n))
        _bvh[key] = (BVHTree.FromPolygons(V, F), V, F, W)
    return _bvh[key]
def _copy_weights(key, parts):
    def fn(v):
        t, V, F, W = _surface(key, parts); p, _, i, _ = t.find_nearest(v); a, b, c = F[i]
        k = barycentric_transform(p, V[a], V[b], V[c], Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))); d = {}
        for q, n in zip(k, (a, b, c)):
            for bn, w in W[n].items(): d[bn] = d.get(bn, 0) + max(0, q) * w
        return d
    return fn
w_body = _copy_weights('body', [('Rogue', 'Body')])
w_arm = _copy_weights('arm', [('Mage', 'ArmLeft'), ('Mage', 'ArmRight')])
w_leg = _copy_weights('leg', [('Mage', 'LegLeft'), ('Mage', 'LegRight')])
def w_skirt(v, top=.52, hold=.15):
    """Coats, robes and dresses: the waist follows the hips, the hem follows both legs softly, so walking and sitting open it."""
    if v.z > top: return w_body(v)
    k = smooth(top - v.z, 0, .22) * (1 - hold) * lerp(1, .72, smooth(v.y, 0, .3)); # the back swings less than the front
    left = smooth(v.x, -.16, .16); low = smooth(.3 - v.z, 0, .2) * .55; d = {'hips': 1 - k}
    for s, q in (('l', left), ('r', 1 - left)):
        d['upperleg.' + s] = k * q * (1 - low); d['lowerleg.' + s] = k * q * low
    return d

# ---- shapes ------------------------------------------------------------------------------------------------------------
TORSO = [(.34, .385), (.45, .4), (.6, .395), (.75, .375), (.9, .345), (1.05, .3), (1.15, .26), (1.22, .215), (1.3, .17)]
def girth(z):
    for (z0, r0), (z1, r1) in zip(TORSO, TORSO[1:]):
        if z <= z1: return lerp(r0, r1, max(0, (z - z0) / (z1 - z0)))
    return TORSO[-1][1]
DEPTH = .93
def lathe(prof, zone, seg=24, arc=(0, 360), depth=DEPTH, wall=0, cap=False, wave=None, shade=(0, 1)):
    """Turned shape around Z. prof: [(z, radius)]. Angle 0 is the front. wall: thickness folded inward."""
    full = arc[1] - arc[0] >= 360; n = seg if full else seg + 1; V, F = [], []
    rings = list(prof)
    if wall: rings = [(z, r) for z, r in prof] + [(z, max(.001, r - wall)) for z, r in reversed(prof)]
    for z, r in rings:
        for i in range(n):
            a = math.radians(arc[0] + (arc[1] - arc[0]) * i / seg); rr, zz = (wave(math.degrees(a), z, r) if wave else (r, z)); V.append((math.sin(a) * rr, -math.cos(a) * rr * depth, zz))
    m = len(rings); loop = m if wall else m - 1
    for j in range(loop):
        for i in range(seg):
            a, b = j * n + i, j * n + (i + 1) % n; c, d = ((j + 1) % m) * n + (i + 1) % n, ((j + 1) % m) * n + i; F.append((a, b, c, d))
    if wall and not full:
        for i in (0, n - 1):
            col = [j * n + i for j in range(m)]; h = m // 2
            for j in range(h - 1): q = (col[j], col[j + 1], col[m - 2 - j], col[m - 1 - j]); F.append(q if i else q[::-1])
    if cap:
        for j, up in ((0, False), (m - 1, True)):
            if cap in ('top', 'bottom') and (cap == 'top') != up: continue
            f = tuple(j * n + i for i in range(n)); F.append(f if up else f[::-1])
    if prof[0][0] > prof[-1][0]: F = [f[::-1] for f in F]
    return Piece(V, F, zone)
def ball(r, zone, at=(0, 0, 0), seg=14, rows=8, cut=None):
    V, F = [], []
    for j in range(rows + 1):
        p = math.pi * j / rows
        for i in range(seg): a = 2 * math.pi * i / seg; V.append((math.sin(p) * math.sin(a), -math.sin(p) * math.cos(a), -math.cos(p)))
    for j in range(rows):
        for i in range(seg):
            f = (j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i)
            if cut is None or cut(sum((Vector(V[k]) for k in f), Vector()) / 4): F.append(f)
    r = (r, r, r) if not isinstance(r, tuple) else r
    return Piece([(v[0] * r[0] + at[0], v[1] * r[1] + at[1], v[2] * r[2] + at[2]) for v in V], F, zone, sharp=60)
def box(size, zone, at=(0, 0, 0), bevel=.012, taper=1):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: k = taper if v.co.z > 0 else 1; v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
    if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * .45), segments=1, affect='EDGES')
    return _bm(bm, zone).move(*at)
def _bm(bm, zone):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.verts.index_update(); p = Piece([v.co.copy() for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces], zone); bm.free(); return p
def tube(path, r, zone, seg=8, closed=False, flat=1, cap=True):
    """Round or flat strip along points. r: number or list."""
    P = [Vector(p) for p in path]; n = len(P); V, F = [], []; up = None
    for i, p in enumerate(P):
        d = ((P[(i + 1) % n] if closed or i < n - 1 else p) - (P[i - 1] if closed or i else p)).normalized(); up = up or (Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((0, 1, 0)))
        s = d.cross(up).normalized(); up = s.cross(d).normalized(); rr = r[i] if isinstance(r, (list, tuple)) else r
        for k in range(seg): a = 2 * math.pi * k / seg; V.append(p + s * math.cos(a) * rr + up * math.sin(a) * rr * flat)
    for i in range(n if closed else n - 1):
        for k in range(seg): F.append((i * seg + k, i * seg + (k + 1) % seg, ((i + 1) % n) * seg + (k + 1) % seg, ((i + 1) % n) * seg + k))
    if cap and not closed: F += [tuple(range(seg))[::-1], tuple((n - 1) * seg + k for k in range(seg))]
    p = Piece(V, F, zone, sharp=50); bm = bmesh.new(); vs = [bm.verts.new(v) for v in p.V]
    for f in p.F: bm.faces.new([vs[k] for k in f])
    q = _bm(bm, zone); q.sharp = 50; return q
def ring(z, r, thick, zone, tall=None, seg=24, depth=DEPTH, arc=(0, 360), tilt=0):
    """Belt, band or collar around the body."""
    t = tall or thick; p = lathe([(z - t / 2, r), (z - t / 2, r + thick * .7), (z - t * .3, r + thick), (z + t * .3, r + thick), (z + t / 2, r + thick * .7), (z + t / 2, r)], zone, seg, arc, depth)
    if tilt: p.rot('X', tilt, (0, 0, z))
    return p
def surf(x, z, back=False, extra=0):
    a = girth(z) + extra; b = a * DEPTH; k = max(0, 1 - (x / a) ** 2); y = b * math.sqrt(k); return y if back else -y
def plate(poly, zone, off=.012, thick=.02, back=False, cell=.07, fn=None):
    """Flat outline (x, z) pressed onto the chest or back: lapels, shirts, ties, aprons, badges."""
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, 0, z)) for x, z in poly]); bmesh.ops.recalc_face_normals(bm, faces=[f])
    xs, zs = [p[0] for p in poly], [p[1] for p in poly]
    for ax, lo, hi in ((0, min(xs), max(xs)), (2, min(zs), max(zs))):
        n = int((hi - lo) / cell)
        for i in range(1, n + 1):
            c = lo + (hi - lo) * i / (n + 1); no = Vector((1, 0, 0) if ax == 0 else (0, 0, 1)); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=no * c, plane_no=no)
    edge = [e for e in bm.edges if e.is_boundary]; r = bmesh.ops.extrude_edge_only(bm, edges=edge); low = {v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)}
    f = fn or (lambda x, z, o: Vector((x, surf(x, z, back, o), z)))
    for v in bm.verts: v.co = f(v.co.x, v.co.z, off if v in low else off + thick)
    p = _bm(bm, zone); c = sum(p.V, Vector()) / len(p.V)
    # outward = away from the body axis
    q = p.F[0]; nrm = (p.V[q[1]] - p.V[q[0]]).cross(p.V[q[2]] - p.V[q[0]]); fc = sum((p.V[k] for k in q), Vector()) / len(q)
    if nrm.dot(Vector((fc.x, fc.y, 0))) < 0: p.F = [g[::-1] for g in p.F]
    return p
def torso(zone='main', r=0, z0=.36, z1=1.27, seg=24): return lathe([(z, girth(z) + r) for z in [z0, .45, .56, .68, .8, .92, 1.03, 1.12, 1.19, z1]], zone, seg)
def limb(prof, zone, side='l', seg=12, z=1.107, wall=0): # turned shape along the arm: [(x, radius)]
    p = lathe([(x, r) for x, r in prof], zone, seg, depth=1, wall=wall); p.V = [Vector((v.z, v.y, z - v.x)) for v in p.V]; return p

# ---- the head -----------------------------------------------------------------------------------------------------------
HC = Vector((0, 0, 1.70))
def _headhit(d):
    if 'skull' not in _bvh:
        V, F = [], []
        for q in face(False): n = len(V); V += q.V; F += [tuple(k + n for k in f) for f in q.F]
        _bvh['skull'] = BVHTree.FromPolygons(V, F)
    h = _bvh['skull'].ray_cast(HC + d * 2, -d); r = (h[0] - HC).length if h[0] else .48
    cap = (abs(d.x / .487) ** 2.6 + abs(d.y / (.58 if d.y < 0 else .5)) ** 2.6 + abs(d.z / .54) ** 2.6) ** (-1 / 2.6); return min(r, cap)
_hh = {}
def skull(az, el):
    k = (round(az % 360), round(el));
    if k not in _hh: a, e = map(math.radians, k); _hh[k] = _headhit(Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))))
    return _hh[k]
def shell(fn, zone, nu=32, nv=18, lo=-70, hi=90, sharp=50, base=-.03, iso=.012):
    """Skin over the head: hair, hoods, masks, wraps. fn(azimuth, elevation) -> thickness. The edge is cut exactly where the thickness reaches `iso`, so hairlines are clean curves."""
    V, F, ix = [], [], {}; T = lambda q: max(base, fn(q[0] if q[0] <= 180 else q[0] - 360, q[1]))
    def vert(q, t):
        key = (round(q[0] % 360, 3) if q[1] < 89.9 else 0, round(q[1], 3))
        if key not in ix: a, e = math.radians(q[0]), math.radians(q[1]); ix[key] = len(V); V.append(HC + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * (skull(q[0] % 360, q[1]) + t))
        return ix[key]
    def cut(p, q): # p inside, q outside
        for _ in range(12):
            m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
            if T(m) > iso: p = m
            else: q = m
        return p
    grid = [[(360 * i / nu, lerp(lo, hi, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]; thick = [[T(q) for q in row] for row in grid]
    for j in range(nv):
        for i in range(nu):
            quad = [(grid[y][x], thick[y][x]) for y, x in ((j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i))]; f = []
            if all(t <= iso for _, t in quad): continue
            for (p, tp), (q, tq) in zip(quad, quad[1:] + quad[:1]):
                if tp > iso: f.append(vert(p, tp))
                if (tp > iso) != (tq > iso): f.append(vert(cut(p, q) if tp > iso else cut(q, p), iso))
            f = [k for n, k in enumerate(f) if k != f[n - 1]]
            if len(set(f)) == len(f) > 2: F.append(tuple(f))
    return Piece(V, F, zone, sharp=sharp).bone('head')
ear = lambda az, el, k=.07: k * math.exp(-((abs(az) - 92) / 17) ** 2 - ((el + 6) / 17) ** 2) # room for the ears under cloth
def onhead(az, el, off=0): a, e = math.radians(az), math.radians(el); return HC + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * (skull(az, el) + off)
def face(brows=True, brow='hair'):
    # The knight's face, with the bald scalp of the barbarian only where the knight has hair instead of skin.
    skin = {'0' + r: 'skin' for r in '0123'}; front = lambda c, k: k[0] == '1' and c.z < 1.83 and c.y < -.44 and abs(c.x) < .36
    top = kk('Knight', 'Head', {**skin, '20': 'eye', '21': 'eye', '10': brow, '11': brow}, keep=lambda c, k: k[0] in '02' or (brows and front(c, k)))
    if 'face' not in _bvh: v, f = kk('Knight', 'Head', skin, keep=lambda c, k: k[0] == '0').V, kk('Knight', 'Head', skin, keep=lambda c, k: k[0] == '0').F; _bvh['face'] = BVHTree.FromPolygons(v, f)
    jaw = kk('Barbarian', 'Head', skin, keep=lambda c, k: k[0] == '0' and (c.z > 1.8 or (c.y > -.12 and _bvh['face'].find_nearest(c)[3] > .02))); jaw.V = [HC + (v - HC) * .994 for v in jaw.V]
    for q in (top, jaw): q.shade = [[.12 + .3 * smooth(1.8 - q.V[k].z, 0, .62) for k in f] if q.zone[i] == Z['skin'] else q.shade[i] for i, f in enumerate(q.F)] # one even skin tone, a little deeper at the chin
    return [top, jaw]

# ---- output ------------------------------------------------------------------------------------------------------------
def _clean():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
_rig = None
def rig():
    """The shared skeleton, without its control bones."""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(CHARS, 'Mage.glb')); arm = None
    for o in [o for o in bpy.data.objects if o not in before]:
        if o.type == 'ARMATURE': arm = o
        else: bpy.data.objects.remove(o, do_unlink=True)
    arm.animation_data_clear(); [setattr(b, 'matrix_basis', Matrix()) for b in arm.pose.bones]; return arm
def make(name, pieces, arm, mat):
    flat = lambda l: [q for p in l for q in (flat(p) if isinstance(p, list) else [p])]
    pieces = flat(pieces); V, F, zone, shade, W, sharp = [], [], [], [], [], []
    for p in pieces:
        n = len(V); zs = [v.z for v in p.V]; lo, hi = min(zs), max(zs); assert p.W, f'{name}: piece without weights'
        V += p.V; W += p.W; F += [tuple(k + n for k in f) for f in p.F]; zone += p.zone; sharp += [p.sharp] * len(p.F)
        shade += p.shade or [[.18 + .5 * (1 - (p.V[k].z - lo) / max(.05, hi - lo)) for k in f] for f in p.F]
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); me.validate(verbose=False)
    assert len(me.polygons) == len(F), f'{name}: bad faces'
    uv = me.uv_layers.new(name='zone')
    for i, p in enumerate(me.polygons):
        p.use_smooth = True
        for l, s in zip(p.loop_indices, shade[i]): uv.data[l].uv = ((zone[i] + .5) / 32, 1 - s)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    for e in bm.edges:
        if len(e.link_faces) == 2: a, b = e.link_faces; e.smooth = e.calc_face_angle(0) < math.radians(min(sharp[a.index], sharp[b.index]))
    bm.to_mesh(me); bm.free()
    for b in BONES: o.vertex_groups.new(name=b)
    for i, w in enumerate(W):
        top = sorted(((k, x) for k, x in w.items() if k in B and x > .01), key=lambda t: -t[1])[:4]; s = sum(x for _, x in top) or 1
        if not top: top = [('chest', 1)]
        for k, x in top: o.vertex_groups[k].add([i], x / s, 'REPLACE')
    o.data.materials.append(mat); o.parent = arm; m = o.modifiers.new('Armature', 'ARMATURE'); m.object = arm; return o
def export(path, objs, arm):
    bpy.ops.object.select_all(action='DESELECT')
    for o in [*objs, arm]: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_animations=False, export_skins=True, export_yup=True, export_apply=False, export_all_influences=False, export_materials='EXPORT', export_attributes=False)
