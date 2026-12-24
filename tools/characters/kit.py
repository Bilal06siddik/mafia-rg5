"""Modelling kit for the MAFIA RG5 characters. Runs inside Blender (5.x).

Every part is built in the KayKit rig's rest pose (T-pose, Z up, face towards -Y, left hand +X) and carries its own
colour, material and bone weights, so the finished character plays the game's existing clips without retargeting.
"""
import json, math, struct
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

PI = math.pi
MATERIALS = {  # name: (roughness, metallic). The game has no environment map, so metals stay mostly dielectric.
    'cloth': (.88, 0), 'skin': (.62, 0), 'leather': (.58, 0), 'metal': (.34, .3), 'eye': (.12, 0)}


def scene():
    return bpy.data.window_managers[0].windows[0].scene


def rgb(h):
    c = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- weights
def w_rigid(bone):
    return lambda p: {bone: np.ones(len(p))}


def w_torso(p):
    a, b = smooth(.52, .68, p[:, 2]), smooth(.84, 1.02, p[:, 2])
    return {'hips': 1 - a, 'spine': a * (1 - b), 'chest': a * b}


def w_skirt(p):
    """Tunic hem: follows the hips and is pulled along by the nearer thigh, so it opens when sitting."""
    out = w_torso(p)
    pull = .62 * (1 - smooth(.30, .56, p[:, 2])) * (1 - .55 * smooth(-.05, .3, p[:, 1]))
    left = smooth(-.12, .12, p[:, 0])
    out = {k: v * (1 - pull) for k, v in out.items()}
    out['upperleg.l'], out['upperleg.r'] = pull * left, pull * (1 - left)
    return out


def w_cape(p):
    a, b = smooth(.30, .72, p[:, 2]), smooth(.72, 1.1, p[:, 2])
    return {'hips': 1 - a, 'spine': a * (1 - b), 'chest': a * b}


def w_arm(p):
    s = 'l' if p[:, 0].mean() > 0 else 'r'
    x = np.abs(p[:, 0])
    c, e, w, h = smooth(.13, .25, x), smooth(.39, .52, x), smooth(.68, .745, x), smooth(.76, .81, x)
    return {'chest': 1 - c, 'upperarm.' + s: c * (1 - e), 'lowerarm.' + s: c * e * (1 - w), 'wrist.' + s: c * e * w * (1 - h), 'hand.' + s: c * e * w * h}


def w_leg(p):
    s = 'l' if p[:, 0].mean() > 0 else 'r'
    z, y = p[:, 2], p[:, 1]
    a, b, c = smooth(.44, .56, z), smooth(.235, .35, z), smooth(.10, .19, z)
    toe = (1 - c) * smooth(.05, .15, -y)
    return {'hips': a, 'upperleg.' + s: (1 - a) * b, 'lowerleg.' + s: (1 - a) * (1 - b) * c, 'foot.' + s: (1 - a) * (1 - b) * (1 - c) - toe * (1 - a) * (1 - b), 'toes.' + s: toe * (1 - a) * (1 - b)}


HEAD = w_rigid('head')


# ---------------------------------------------------------------- mesh helpers
def run(v, f, mods=()):
    """Apply modifiers to raw geometry and return the evaluated geometry with outward normals."""
    me = bpy.data.meshes.new('t'); me.from_pydata([tuple(map(float, x)) for x in v], [], [tuple(map(int, x)) for x in f])
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    if mods:
        sc = scene(); ob = bpy.data.objects.new('t', me); sc.collection.objects.link(ob)
        for kind, opts in mods:
            m = ob.modifiers.new(kind, kind)
            for k, x in opts.items(): setattr(m, k, x)
        vl = sc.view_layers[0]; vl.update()
        new = bpy.data.meshes.new_from_object(ob.evaluated_get(vl.depsgraph)); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); me = new
    out = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', out)
    faces = [tuple(p.vertices) for p in me.polygons]; bpy.data.meshes.remove(me)
    return out.reshape(-1, 3), faces


def tris(f):
    return np.array([(p[0], p[i], p[i + 1]) for p in f for i in range(1, len(p) - 1)], int).reshape(-1, 3)


def normals(v, t):
    n = np.zeros_like(v); c = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])  # area weighted
    for i in range(3): np.add.at(n, t[:, i], c)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def catmull(rows, n):
    rows = np.asarray(rows, float); m = len(rows)
    if m < 3: return np.array([rows[0] + (rows[-1] - rows[0]) * t for t in np.linspace(0, 1, n)])
    out = []
    for t in np.linspace(0, m - 1, n):
        i = min(int(t), m - 2); u = t - i
        a, b, c, d = rows[max(i - 1, 0)], rows[i], rows[i + 1], rows[min(i + 2, m - 1)]
        out.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(out)


def rot(v, euler):
    from mathutils import Euler
    m = np.array(Euler([math.radians(a) for a in euler]).to_matrix()); return v @ m.T


def grid_faces(nr, ns, closed=True):
    return [(i * ns + j, i * ns + (j + 1) % ns, (i + 1) * ns + (j + 1) % ns, (i + 1) * ns + j) for i in range(nr - 1) for j in range(ns if closed else ns - 1)]


# ---------------------------------------------------------------- shapes: each returns (verts, faces)
def loft(rows, axis='z', n=20, seg=28, ripple=None):
    """Rows of (position, centre1, centre2, radius1, radius2[, squareness]) swept into a smooth closed form."""
    rows = [tuple(r) + (2,) * (6 - len(r)) for r in rows]; R = catmull(rows, n); a = np.linspace(0, 2 * PI, seg, endpoint=False); v = []
    for t, c1, c2, r1, r2, k in R:
        r1, r2 = max(r1, .001), max(r2, .001); c, s = np.cos(a), np.sin(a); e = 2 / max(k, 1.2)
        g = 1 if ripple is None else 1 + ripple(t, a)
        p1, p2 = c1 + r1 * g * np.sign(c) * np.abs(c) ** e, c2 + r2 * g * np.sign(s) * np.abs(s) ** e
        T = np.full(seg, t); v.append(np.stack([p1, p2, T] if axis == 'z' else [T, p1, p2], 1))
    f = grid_faces(n, seg); v = np.concatenate(v + [v[0].mean(0, keepdims=True), v[-1].mean(0, keepdims=True)]); b = n * seg
    f += [(b, (j + 1) % seg, j) for j in range(seg)] + [(b + 1, (n - 1) * seg + j, (n - 1) * seg + (j + 1) % seg) for j in range(seg)]
    return v, f


def ball(c, r, euler=(0, 0, 0), seg=16, rings=10):
    r = (r,) * 3 if np.isscalar(r) else r; v = [(0, 0, 1)]
    for i in range(1, rings):
        th = PI * i / rings
        for j in range(seg): v.append((math.sin(th) * math.cos(2 * PI * j / seg), math.sin(th) * math.sin(2 * PI * j / seg), math.cos(th)))
    v.append((0, 0, -1)); f = [(0, 1 + j, 1 + (j + 1) % seg) for j in range(seg)]
    f += [(1 + i * seg + j, 1 + (i + 1) * seg + j, 1 + (i + 1) * seg + (j + 1) % seg, 1 + i * seg + (j + 1) % seg) for i in range(rings - 2) for j in range(seg)]
    b = 1 + (rings - 2) * seg; f += [(len(v) - 1, b + (j + 1) % seg, b + j) for j in range(seg)]
    return rot(np.array(v) * r, euler) + np.array(c), f


def rbox(c, size, bevel=.01, euler=(0, 0, 0), segs=2):
    x, y, z = np.array(size) / 2
    v = np.array([(i, j, k) for i in (-x, x) for j in (-y, y) for k in (-z, z)])
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    v, f = run(v, f, [('BEVEL', dict(width=bevel, segments=segs, limit_method='NONE'))])
    return rot(v, euler) + np.array(c), f


def tube(pts, r, n=16, seg=8, flat=1., up=(0, 0, 1), closed=False, profile=None, resample=True):
    """Sweep along points. r is a radius or a list of radii, flat squashes the section along the side of `up`."""
    P = np.asarray(pts, float)
    if resample and not closed: P = catmull(P, n)

    m = len(P); t = np.linspace(0, 1, m)
    R = np.interp(t, np.linspace(0, 1, len(r)), r) if not np.isscalar(r) else np.full(m, r, float)
    if profile is not None: R = R * np.array([profile(x) for x in t])
    T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    if not closed: T[0], T[-1] = P[1] - P[0], P[-1] - P[-2]
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); up = np.asarray(up, float); up = np.broadcast_to(up, P.shape)
    B = np.cross(T, up); B /= np.maximum(np.linalg.norm(B, axis=1, keepdims=True), 1e-9); N = np.cross(B, T)
    a = np.linspace(0, 2 * PI, seg, endpoint=False)
    v = (P[:, None] + R[:, None, None] * (np.cos(a)[None, :, None] * B[:, None] + flat * np.sin(a)[None, :, None] * N[:, None])).reshape(-1, 3)
    f = grid_faces(m, seg)
    if closed: f += [((m - 1) * seg + j, (m - 1) * seg + (j + 1) % seg, (j + 1) % seg, j) for j in range(seg)]
    else:
        v = np.concatenate([v, P[:1] - T[:1] * R[0] * .5, P[-1:] + T[-1:] * R[-1] * .5]); b = m * seg
        f += [(b, (j + 1) % seg, j) for j in range(seg)] + [(b + 1, b - seg + j, b - seg + (j + 1) % seg) for j in range(seg)]
    return v, f


def lock(pts, r, flat=.55, up=(0, -1, 0), n=9, seg=8, tip=.12):
    """A tapered strand of hair, beard or fur."""
    return tube(pts, r, n=n, seg=seg, flat=flat, up=up, profile=lambda t: max(tip, math.sin(PI * min(1, .28 + .72 * t)) ** .8 if t > .3 else .75 + .25 * t / .3))


def shell(fn, nu, nv, thick=.02, closed_u=False, bevel=True):
    """Parametric sheet fn(u, v) given real thickness."""
    U = np.linspace(0, 1, nu, endpoint=not closed_u); V = np.linspace(0, 1, nv)
    v = [fn(u, w) for w in V for u in U]; f = grid_faces(nv, nu, closed_u)
    mods = [('SOLIDIFY', dict(thickness=thick, offset=-1, use_even_offset=False))]
    if bevel: mods.append(('BEVEL', dict(width=thick * .4, segments=1, limit_method='ANGLE', angle_limit=math.radians(60))))
    return run(v, f, mods)


def dome(az, e, c, r, k=.5, sq=2.):
    """Point on a head-shaped dome. az 0 is the front; e runs from 90 degrees (top) through 0 (widest) to negative (below)."""
    e = math.radians(e); rad = math.cos(e) if e > 0 else 1 - k * e * e; z = math.sin(e) if e > 0 else e
    s, co = math.sin(az), math.cos(az); q = 2 / sq
    return np.array([c[0] + r[0] * rad * math.copysign(abs(s) ** q, s), c[1] - r[1] * rad * math.copysign(abs(co) ** q, co), c[2] + r[2] * z])


def join(*parts):
    v, f, b = [], [], 0
    for pv, pf in parts: v.append(pv); f += [tuple(i + b for i in p) for p in pf]; b += len(pv)
    return np.concatenate(v), f


def bevelled(g, w=.008, seg=2, angle=35):
    return run(g[0], g[1], [('BEVEL', dict(width=w, segments=seg, limit_method='ANGLE', angle_limit=math.radians(angle)))])


def blob(parts, voxel=.02, relax=6, target=1500, clip_z=None):
    """Fuse overlapping forms into one sculpted surface, then reduce it. Normals come from the dense sculpt."""
    v, f = join(*parts)
    v, f = run(v, f, [('REMESH', dict(mode='VOXEL', voxel_size=voxel)), ('SMOOTH', dict(factor=.5, iterations=relax))])
    if clip_z is not None: v[:, 2] = np.maximum(v[:, 2], clip_z)
    t = tris(f); hn = normals(v, t); tree = BVHTree.FromPolygons([tuple(x) for x in v], [tuple(map(int, x)) for x in t])
    lv, lf = run(v, f, [('DECIMATE', dict(ratio=min(1, .8 * target / len(t))))]); ns = []
    for p in lv:
        loc, _, i, _ = tree.find_nearest(Vector(p)); q = v[t[i]]; w = 1 / (np.linalg.norm(q - np.array(loc), axis=1) + 1e-5); ns.append((hn[t[i]] * w[:, None]).sum(0))
    ns = np.array(ns); ns /= np.linalg.norm(ns, axis=1, keepdims=True)
    g = Sculpt((lv, lf)); g.n = ns; g.tree = tree; return g


def reduce(v, f, n, ratio):
    """Collapse edges but keep shading from the full-detail surface."""
    t = tris(f); tree = BVHTree.FromPolygons([tuple(x) for x in v], [tuple(map(int, x)) for x in t]); lv, lf = run(v, f, [('DECIMATE', dict(ratio=ratio))]); lt = tris(lf); own = normals(lv, lt); out = own.copy()
    for i, p in enumerate(lv):
        loc, _, j, _ = tree.find_nearest(Vector(p))
        w = 1 / (np.linalg.norm(v[t[j]] - np.array(loc), axis=1) + 1e-5); m = (n[t[j]] * w[:, None]).sum(0); m /= np.linalg.norm(m) + 1e-12
        if m @ own[i] > .3: out[i] = m
    return lv, lf, out


class Sculpt(tuple):
    n = None; tree = None


# ---------------------------------------------------------------- character
class Character:
    def __init__(self, name): self.name, self.parts, self.head = name, [], None

    def add(self, g, col, mat, w, both=False, shade=None, detail=.36):
        """both=True also adds the mirrored right-hand copy. col is a hex string or fn(points) -> linear rgb."""
        v, f = g; t = tris(f)
        n = g.n if isinstance(g, Sculpt) and g.n is not None else None
        if n is None:
            v, f = run(v, f); t = tris(f); n = normals(v, t)
            if len(t) > 160: v, f, n = reduce(v, f, n, max(detail, 110 / len(t))); t = tris(f)
        for s in ((1, -1) if both else (1,)):
            p = v * (s, 1, 1); q = n * (s, 1, 1); tt = t if s == 1 else t[:, ::-1]
            c = np.tile(rgb(col), (len(p), 1)) if isinstance(col, str) else col(p)
            if shade: c = c * shade(p)[:, None]
            self.parts.append(dict(v=p, n=q, t=tt, c=c, m=mat, w=w(p)))

    def on_head(self, x, z, lift=0.):
        """Point on the front of the sculpted head."""
        loc, nor, _, _ = self.head.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0)))
        return np.array(loc) + np.array(nor) * lift, np.array(nor)

    def decal(self, cx, cz, rx, rz, dome_h, col, mat='eye', lift=.002, tilt=0., rings=7, seg=22, sq=2.):
        """A domed oval that follows the face."""
        v, ct, st = [], math.cos(tilt), math.sin(tilt)
        for i in range(rings + 1):
            q = i / rings
            for j in range(seg if i else 1):
                a = 2 * PI * j / seg; e = 2 / sq; dx = rx * q * math.copysign(abs(math.cos(a)) ** e, math.cos(a)); dz = rz * q * math.copysign(abs(math.sin(a)) ** e, math.sin(a))
                p, n = self.on_head(cx + dx * ct - dz * st, cz + dx * st + dz * ct); v.append(p + n * (lift + dome_h * math.sqrt(max(0, 1 - q * q)) - (.012 if i == rings else 0)))
        f = [(0, 1 + (j + 1) % seg, 1 + j) for j in range(seg)] + [(1 + (i - 1) * seg + j, 1 + (i - 1) * seg + (j + 1) % seg, 1 + i * seg + (j + 1) % seg, 1 + i * seg + j) for i in range(1, rings) for j in range(seg)]
        v = np.array(v); t = tris(f); n = normals(v, t)
        if n[0][1] > 0: t = t[:, ::-1]; n = -n
        c = np.tile(rgb(col), (len(v), 1)) if isinstance(col, str) else col(v); self.parts.append(dict(v=v, n=n, t=t, c=c, m=mat, w=HEAD(v), noao=True))

    def stroke(self, pts, r, col, mat='cloth', lift=.004, flat=.6, n=14, both=False, profile=lambda t: max(.25, math.sin(PI * (.08 + .84 * t)) ** .6), seg=8):
        """A soft line drawn on the face: brows, lids, lips."""
        for s in ((1, -1) if both else (1,)):
            P, N = zip(*[self.on_head(s * x, z, lift) for x, z in catmull(pts, n)])
            self.add(tube(np.array(P), r, seg=seg, flat=flat, up=np.array(N), profile=profile, resample=False), col, mat, HEAD)

    # ---- finishing
    def finish(self, rays=40):
        V = np.concatenate([p['v'] for p in self.parts]); N = np.concatenate([p['n'] for p in self.parts]); C = np.concatenate([p['c'] for p in self.parts])
        off, T, M = 0, [], []
        for p in self.parts: T.append(p['t'] + off); M += [p['m']] * len(p['t']); off += len(p['v'])
        T = np.concatenate(T); M = np.array(M)
        good = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1) > 1e-9; T, M = T[good], M[good]
        noao = np.concatenate([np.full(len(p['v']), bool(p.get('noao'))) for p in self.parts])
        # Ambient occlusion is baked into the vertex colours.
        tree = BVHTree.FromPolygons([tuple(x) for x in V], [tuple(map(int, x)) for x in T]); rng = np.random.default_rng(7)
        D = rng.normal(size=(rays, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); ao = np.ones(len(V))
        for i in range(len(V)):
            if noao[i]: continue
            d = D + N[i] * 1.02; d /= np.linalg.norm(d, axis=1, keepdims=True); o = Vector(V[i] + N[i] * .006); hit = 0.
            for q in d:
                h = tree.ray_cast(o, Vector(q), .34)
                if h[0] is not None: hit += 1 - h[3] / .34
            ao[i] = 1 - hit / rays
        E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); E = np.concatenate([E, E[:, ::-1]]); deg = np.maximum(np.bincount(E[:, 0], minlength=len(V)), 1)
        for _ in range(3): ao = .4 * ao + .6 * np.bincount(E[:, 0], ao[E[:, 1]], len(V)) / deg  # removes speckle between neighbours
        ao = np.clip(ao, 0, 1) ** 1.35
        # Occlusion tints towards warm shadow instead of plain black; light also falls off slightly towards the ground.
        k = (.30 + .70 * ao)[:, None]; C = C * k ** np.array([.9, 1.02, 1.0]); C = C * (.86 + .14 * smooth(0, 1.1, V[:, 2]))[:, None]
        bones = sorted({b for p in self.parts for b in p['w']}); W = np.zeros((len(V), len(bones))); off = 0
        for p in self.parts:
            for b, x in p['w'].items(): W[off:off + len(p['v']), bones.index(b)] = x
            off += len(p['v'])
        self.data = dict(v=V, n=N, c=np.clip(C, 0, 1), t=T, m=M, w=W, bones=bones); return self.data


# ---------------------------------------------------------------- output
def to_blender(d, name, arm):
    """Skinned Blender object, for rendering and for editing the .blend by hand."""
    me = bpy.data.meshes.new(name); me.from_pydata(d['v'].tolist(), [], d['t'].tolist()); mats = list(MATERIALS)
    for m in mats:
        mt = bpy.data.materials.get('rg5_' + m)
        if not mt:
            mt = bpy.data.materials.new('rg5_' + m); mt.use_nodes = True; nt = mt.node_tree; b = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED')
            b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = MATERIALS[m]
            a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; nt.links.new(a.outputs[0], b.inputs['Base Color'])
        me.materials.append(mt)
    me.polygons.foreach_set('material_index', [mats.index(m) for m in d['m']]); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.concatenate([d['c'], np.ones((len(d['c']), 1))], 1).ravel())
    me.normals_split_custom_set_from_vertices(d['n'].tolist()); ob = bpy.data.objects.new(name, me)
    for i, b in enumerate(d['bones']):
        g = ob.vertex_groups.new(name=b)
        for j in np.nonzero(d['w'][:, i] > .003)[0]: g.add([int(j)], float(d['w'][j, i]), 'REPLACE')
    ob.modifiers.new('Rig', 'ARMATURE').object = arm; ob.parent = arm; return ob


def write_glb(d, name, rig_glb, out):
    """Put the new mesh on the untouched KayKit skeleton and animation data of rig_glb."""
    raw = open(rig_glb, 'rb').read(); jl = struct.unpack_from('<I', raw, 12)[0]; J = json.loads(raw[20:20 + jl]); src = raw[28 + jl:]
    buf, views, accs = bytearray(), [], []

    def push(data, **acc):
        while len(buf) % 4: buf.append(0)
        views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(data), **({'target': acc.pop('target')} if 'target' in acc else {}))); buf.extend(data)
        accs.append(dict(bufferView=len(views) - 1, **acc)); return len(accs) - 1

    size = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}; width = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}; seen = {}

    def keep(i):
        if i not in seen:
            a = J['accessors'][i]; bv = J['bufferViews'][a['bufferView']]; w = size[a['componentType']] * width[a['type']]; st = bv.get('byteStride', w); o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
            data = b''.join(src[o + k * st:o + k * st + w] for k in range(a['count'])); seen[i] = push(data, **{k: x for k, x in a.items() if k not in ('bufferView', 'byteOffset')})
        return seen[i]

    skin = J['skins'][0]; skin['inverseBindMatrices'] = keep(skin['inverseBindMatrices'])
    for an in J['animations']:
        for s in an['samplers']: s['input'], s['output'] = keep(s['input']), keep(s['output'])
    # Drop the old meshes (and the weapons the game always hid); keep every other node.
    host = next(i for i, x in enumerate(J['nodes']) if 'skin' in x); parent = next(x for x in J['nodes'] if host in x.get('children', []))
    dead = {i for i, x in enumerate(J['nodes']) if 'mesh' in x}; order = [i for i in range(len(J['nodes'])) if i not in dead]; new = {o: k for k, o in enumerate(order)}
    parent_i = J['nodes'].index(parent)
    for x in J['nodes']:
        if 'children' in x:
            x['children'] = [new[c] for c in x['children'] if c in new]
            if not x['children']: del x['children']
    joints = [J['nodes'][j]['name'] for j in skin['joints']]; skin['joints'] = [new[j] for j in skin['joints']]
    if 'skeleton' in skin: skin['skeleton'] = new[skin['skeleton']]
    for an in J['animations']:
        an['channels'] = [c for c in an['channels'] if c['target']['node'] in new]
        for c in an['channels']: c['target']['node'] = new[c['target']['node']]
    J['nodes'] = [J['nodes'][i] for i in order]; J['nodes'].append(dict(name=name + '_Model', mesh=0, skin=0)); J['nodes'][new[parent_i]].setdefault('children', []).append(len(J['nodes']) - 1)
    for s in J['scenes']: s['nodes'] = [new[i] for i in s['nodes'] if i in new]
    top = np.argsort(-d['w'], 1)[:, :4]; w = np.take_along_axis(d['w'], top, 1); w /= w.sum(1, keepdims=True); jmap = np.array([joints.index(b) for b in d['bones']]); ji = jmap[top]; ji[w == 0] = 0
    wi = np.round(w * 255).astype(int); wi[:, 0] += 255 - wi.sum(1)
    prims, mats = [], []
    for m, (ro, met) in MATERIALS.items():
        t = d['t'][d['m'] == m]
        if not len(t): continue
        ids, inv = np.unique(t, return_inverse=True); v = d['v'][ids][:, [0, 2, 1]] * (1, 1, -1); n = d['n'][ids][:, [0, 2, 1]] * (1, 1, -1); c = np.concatenate([d['c'][ids], np.ones((len(ids), 1))], 1); k = len(ids)
        v = v.astype('<f4'); at = dict(
            POSITION=push(v.tobytes(), target=34962, componentType=5126, count=k, type='VEC3', min=v.min(0).tolist(), max=v.max(0).tolist()),
            NORMAL=push(n.astype('<f4').tobytes(), target=34962, componentType=5126, count=k, type='VEC3'),
            COLOR_0=push(np.round(c * 65535).astype('<u2').tobytes(), target=34962, componentType=5123, normalized=True, count=k, type='VEC4'),
            JOINTS_0=push(ji[ids].astype('u1').tobytes(), target=34962, componentType=5121, count=k, type='VEC4'),
            WEIGHTS_0=push(wi[ids].astype('u1').tobytes(), target=34962, componentType=5121, normalized=True, count=k, type='VEC4'))
        assert k < 65536; ix = push(inv.reshape(-1).astype('<u2').tobytes(), target=34963, componentType=5123, count=len(t) * 3, type='SCALAR')
        prims.append(dict(attributes=at, indices=ix, material=len(mats))); mats.append(dict(name='rg5_' + m, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], roughnessFactor=ro, metallicFactor=met)))
    J['meshes'] = [dict(name=name + '_Model', primitives=prims)]; J['materials'] = mats
    for k in ('images', 'textures', 'samplers'): J.pop(k, None)
    while len(buf) % 4: buf.append(0)
    J['bufferViews'], J['accessors'], J['buffers'] = views, accs, [dict(byteLength=len(buf))]
    js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(out, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
