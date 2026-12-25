# House styles and village props, modelled in Blender.  python tools/blender/village.py [name ...]  -> public/models/style/*.glb, public/models/village/*.glb, village.blend
# Written in the game's own axes: x right, y up, z toward the plaza. A house is 6 x 6 m, walls end at 3.0, eaves at (4.1, 2.2), ridge at 7.9.
# The door (|x| < .65, y < 2.45), the plaque (y 2.45 - 2.96) and the windows (y 1.05 - 2.75) must stay clear.
import sys, os, random; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
R = random.Random(5); at = lambda x, y, z: (x, -z, y)
class Part:
    def __init__(s, piece, col, vary=.05): s.p, s.col, s.vary = piece, col, vary
    def turn(s, ry=0, c=(0, 0, 0)): s.p.rot('Z', ry, at(*c)); return s
def B_(w, h, d, x, y, z, col, ry=0, rz=0, rx=0, bevel=.02, taper=1):
    p = box((w, d, h), 'main', (0, 0, 0), bevel, taper)
    if rx: p.rot('X', rx)
    if rz: p.rot('Y', -rz)
    if ry: p.rot('Z', ry)
    return Part(p.move(*at(x, y, z)), col)
def L_(prof, x, y, z, col, seg=14, cap=True, arc=(0, 360), wall=0): return Part(lathe(prof, 'main', seg, arc, 1, wall, cap).move(*at(x, y, z)), col)
def O_(r, x, y, z, col, seg=8, rows=5): r = (r, r, r) if isinstance(r, (int, float)) else (r[0], r[2], r[1]); return Part(ball(r, 'main', at(x, y, z), seg, rows), col, .08)
def T_(path, r, col, seg=6, closed=False, flat=1): return Part(tube([at(*p) for p in path], r, 'main', seg, closed, flat), col)
def beam(a, b, w, col, d=None): # square timber between two points on a wall
    a, b = Vector(a), Vector(b); m = (a + b) / 2; v = b - a
    if abs(v.z) < 1e-6: return B_(v.length, w, d or w, *m, col, rz=math.degrees(math.atan2(v.y, v.x)))
    return B_(v.length, w, d or w, *m, col, ry=math.degrees(math.atan2(-v.z, v.x)) if abs(v.y) < 1e-6 else 0)
def solid(V, F, col, vary=.05): return Part(Piece([at(*v) for v in V], F, 'main'), col, vary)
def prism(poly, z0, z1, col, vary=.05): # outline in x,y pushed from z0 to z1
    n = len(poly); a = sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n)); poly = poly if a > 0 else poly[::-1]
    return solid([(x, y, z1) for x, y in poly] + [(x, y, z0) for x, y in poly], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)], col, vary)
GLOW = 'glow'; EAVE = lambda x, up=0: 7.72 + up - abs(x) * 1.3 # the tiles
def each(xs, fn): return [q for x in xs for q in (lambda r: r if isinstance(r, list) else [r])(fn(x))]
def mirror(fn): return each((-1, 1), fn)

# ---- pieces shared by several styles --------------------------------------------------------------------------------------
def lantern(x, y, z, col='#2c2a2c', s=1): return [L_([(-.13 * s, .05 * s), (-.12 * s, .075 * s), (-.1 * s, .075 * s)], x, y, z, col, 6), L_([(-.1 * s, .055 * s), (.06 * s, .065 * s)], x, y, z, GLOW, 6), L_([(.06 * s, .1 * s), (.08 * s, .09 * s), (.14 * s, .02 * s), (.17 * s, .02 * s)], x, y, z, col, 6), *[T_([(x + math.cos(a) * .066 * s, y - .11 * s, z + math.sin(a) * .066 * s), (x + math.cos(a) * .078 * s, y + .07 * s, z + math.sin(a) * .078 * s)], .008 * s, col, 4) for a in (.5, 2.07, 3.64, 5.2)]]
def hanging(x, y, z, col='#2c2a2c'): return [T_([(x, y + .3, 3.02), (x, y + .32, z - .1), (x, y + .27, z), (x, y + .16, z)], .017, col, 5), T_([(x, y + .05, 3.05), (x, y + .3, z - .12)], .013, col, 4), *lantern(x, y, z, col)]
def flowerbox(x, wood, blooms, z=3.24, leaf='#5b8a3c'):
    out = [B_(1.26, .2, .24, x, .9, z, wood, taper=1.06), *[B_(.06, .12, .16, x + o, .78, z - .05, wood) for o in (-.45, .45)]]
    for i in range(7): X = x - .53 + i * .177; out += [O_((.12, .075, .1), X, 1.02, z + R.uniform(-.03, .03), leaf, 6, 4), O_(.05, X + R.uniform(-.05, .05), 1.09 + R.uniform(-.02, .03), z + R.uniform(-.04, .07), blooms[i % len(blooms)], 6, 4)]
    return out
def hood(wood, roof, w=1.0, z=3.75, y=3.05): # little roof over the door, above the plaque
    out = [q for s in (-1, 1) for q in [beam((s * (w - .1), y - .55, 3.06), (s * (w - .1), y, 3.06), .1, wood), T_([(s * (w - .1), y - .5, 3.08), (s * (w - .1), y - .02, z - .15)], .045, wood, 4), B_(.09, .09, z - 3, s * (w - .1), y, (z + 3) / 2, wood), B_(math.hypot(w + .12, .5), .07, z - 2.95, s * (w + .12) / 2, y + .3, (z + 3.05) / 2, roof, rz=-s * math.degrees(math.atan2(.5, w + .12)))]]
    return out + [prism([(-w + .1, y + .04), (w - .1, y + .04), (0, y + .46)], z - .16, z - .1, wood)]
def ridge(col, r=.13, n=8, z0=-3.95, z1=4.1, y=7.84): d = (z1 - z0) / n; return [Part(lathe([(0, r), (d * .82, r * .92), (d, r * 1.12), (d + .02, r * 1.12)], 'main', 9, (0, 360), 1, 0, True).rot('X', 90).move(*at(0, y, z0 + i * d + d + .02)), col) for i in range(n)]
def finial(z, col, h=.7, y=7.86): return L_([(0, .1), (.08, .13), (.14, .06), (.24, .05), (.3, .11), (.38, .11), (.44, .045), (h, .008)], 0, y, z, col, 10)
def barge(col, w=.2, z=3.86, up=-.1, lo=4.16): # boards along the gable edge
    return mirror(lambda s: [B_(math.hypot(lo, lo * 1.3) + .06, w, .08, s * lo / 2, EAVE(lo / 2, up) - .02, Z_, col, rz=-s * 52.4) for Z_ in (z, -3.86)])
def moss(n, cols, lo=1.2, hi=3.9):
    out = []
    for _ in range(n): s = R.choice((-1, 1)); x = R.uniform(lo, hi) * s; a = math.radians(54); p = ball((R.uniform(.18, .42), R.uniform(.16, .4), .05), 'main', (0, 0, 0), 8, 4).rot('Y', s * 54).move(*at(x, EAVE(x, -.02), R.uniform(-3.5, 3.6))); out.append(Part(p, R.choice(cols), .1))
    return out
def climbing(x0, side, cols, leaf='#4f7d38', z=3.08, top=3.4, n=30): # a climbing plant on a corner, clear of the windows
    path = [(x0 + .05 * math.sin(i * 1.7), i * top / 9, z) for i in range(10)]; out = [T_(path, [.045 - i * .003 for i in range(10)], '#5a4630', 5)]
    for i in range(n): y = R.uniform(.25, top + .1); out.append(O_((R.uniform(.09, .15), R.uniform(.08, .13), .07), x0 + R.uniform(-.13, .13), y, z + R.uniform(.02, .06), leaf, 6, 4)); (i % 3 == 0 and cols) and out.append(O_(.055, x0 + R.uniform(-.15, .15), y + .03, z + .13, R.choice(cols), 6, 4))
    return out
def step(col, w=1.5): return [B_(w, .05, .5, 0, .035, 3.62, col, bevel=.02)]
STYLES, PROPS = {}, {}
def style(fn): STYLES[fn.__name__] = fn; return fn
def prop(fn): PROPS[fn.__name__] = fn; return fn

# ---- ten house styles ------------------------------------------------------------------------------------------------------
@style
def darktimber():
    w = '#4a3226'; z = 3.07
    return [*mirror(lambda s: [beam((s * .95, 3.55, z + .02), (s * 2.3, 3.2, z + .02), .13, w, .1), beam((s * .3, 5.9, z), (s * 1.35, 4.35, z), .13, w, .1)]), beam((-1.5, 4.3, z + .02), (1.5, 4.3, z + .02), .16, w, .12), *each(range(-3, 4), lambda i: B_(.16, .17, .34, i * .92, 2.98, 3.14, w) if abs(i) != 0 else []), *mirror(lambda s: [beam((s * 3.09, .5, k * 2.35), (s * 3.09, 2.8, k * 2.35), .13, w, .1) for k in (-1, 1)]), *barge(w, .24), finial(4.05, w, .8), finial(-3.85, w, .8), *ridge('#39404a'), *hood(w, '#4a5260'), *hanging(-.78, 2.15, 3.42), *step('#7d7c78')]
@style
def lighttimber():
    w = '#c99a5b'; sun = [T_([(0, 5.15, 3.12), (math.cos(a) * .55, 5.15 + math.sin(a) * .55, 3.12)], .035, w, 5) for a in np.linspace(0, math.pi * 2, 13)[:-1]]
    rail = [B_(3.0, .1, .1, 0, 3.95, 3.42, w), B_(3.0, .1, .42, 0, 3.28, 3.24, w), *each(range(-5, 6), lambda i: B_(.13, .58, .05, i * .28, 3.62, 3.42, w)), *mirror(lambda s: [B_(.12, .8, .12, s * 1.5, 3.62, 3.42, w), T_([(s * 1.3, 2.93, 3.06), (s * 1.3, 3.22, 3.38)], .05, w, 4)])]
    return [*rail, *sun, O_((.22, .22, .06), 0, 5.15, 3.13, '#e6b34a', 12, 6), *mirror(lambda s: flowerbox(s * 2, w, ('#f2c14e', '#e8663c', '#fff3d6'))), *barge(w, .2), finial(4.05, w), *ridge('#c4683c'), *step('#a8a196'), *each(range(5), lambda i: O_((.13, .09, .11), -1.2 + i * .6, 4.02, 3.42, '#6d9a45', 6, 4)), *each(range(5), lambda i: O_(.06, -1.15 + i * .58, 4.1, 3.48, ('#e8663c', '#f2c14e')[i % 2], 6, 4))]
@style
def stonetimber():
    st = '#8d8f90'; w = '#6f5238'; quoin = mirror(lambda s: [B_(.42 if i % 2 else .3, .3, .42 if not i % 2 else .3, s * 3.0, .17 + i * .315, k * 3.0, st, bevel=.035) for i in range(9) for k in (1, -1)])
    arch = [B_(.2, .22, .16, math.cos(a) * .77, 1.72 + math.sin(a) * .77, 3.08, st, rz=math.degrees(a) - 90, bevel=.03) for a in np.linspace(.12, math.pi - .12, 11) if 1.72 + math.sin(a) * .77 < 2.4]
    vane = [T_([(0, 7.9, 1.5), (0, 9.1, 1.5)], .025, '#3a3a3c', 5), T_([(0, 8.75, 1.05), (0, 8.75, 1.95)], .018, '#3a3a3c', 4), prism([(-.2, 8.95), (.24, 8.9), (.3, 9.15), (.12, 9.05), (-.02, 9.22), (-.12, 9.1), (-.3, 9.2)], 1.48, 1.52, '#3a3a3c')]
    return [*quoin, *arch, *mirror(lambda s: B_(.18, 1.6, .16, s * .77, .86, 3.08, st, bevel=.03)), *ridge('#6e6a66', .15, 9), *vane, *barge(w, .2), beam((-1.6, 4.3, 3.08), (1.6, 4.3, 3.08), .18, w, .14), *step(st, 1.7), *hanging(.86, 2.15, 3.42)]
@style
def rustic():
    w = '#7b654c'; planks = each(range(7), lambda i: Part(box((.9, .24, .05), 'main', (0, 0, 0), .01).rot('Z', R.uniform(-6, 6)).rot('Y', 54).move(*at(2.3, EAVE(2.3, .08), 1.1 + i * .25)), R.choice(('#8a7153', '#75604a', '#9a8264'))))
    ladder = [T_([(-3.75, .02, z), (-3.17, 2.35, z)], .035, w, 5) for z in (1.05, 1.5)] + [T_([(-3.75 + k * .145, .02 + k * .58, 1.03), (-3.75 + k * .145, .02 + k * .58, 1.52)], .024, w, 5) for k in (.6, 1.2, 1.8, 2.4, 3, 3.6)]
    logs = [Part(lathe([(-.35, .085), (.35, .085)], 'main', 8, (0, 360), 1, 0, True).rot('Y', 90).move(*at(3.36, .1 + r * .155, -1.9 + c * .18 + (r % 2) * .09)), R.choice(('#8b6a48', '#a07c55', '#7a5a3c'))) for r in range(4) for c in range(6 - (r % 2))]
    return [*planks, *ladder, *logs, *moss(24, ('#6f8a3f', '#5d7a38', '#86994c')), *climbing(-3.02, -1, None, '#5e8040'), *each(range(9), lambda i: O_((R.uniform(.12, .25), .07, .12), R.uniform(-3, 3), .1, R.choice((-3.35, 3.38)) if abs(R.uniform(-3, 3)) > .1 else -3.35, '#6f8a3f', 7, 4)) , *barge(w, .22), *step('#8a857a')]
@style
def medieval():
    w = '#54382a'; red = '#a8322e'; g = '#d9a441'; dorm = []
    banner = lambda x: [T_([(x - .3, 4.2, 3.3), (x + .3, 4.2, 3.3)], .025, w, 5), prism([(x - .24, 4.18), (x + .24, 4.18), (x + .24, 3.3), (x, 3.08), (x - .24, 3.3)], 3.27, 3.3, red), prism([(x - .24, 4.05), (x + .24, 4.05), (x + .24, 3.98), (x - .24, 3.98)], 3.3, 3.315, g), prism([(x, 3.86), (x + .12, 3.68), (x, 3.5), (x - .12, 3.68)], 3.3, 3.32, g), T_([(x, 4.2, 3.06), (x, 4.2, 3.3)], .02, w, 4)]
    for s in (-1, 1): # roof windows
        dorm += [prism([(s * 2.65, 4.2), (s * 2.65, 5.77), (s * 1.44, 5.77)], .6, 1.6, '#d8c8a4'), *[B_(.11, 1.05, .11, s * 2.68, 5.25, 1.1 + k * .46, w) for k in (-1, 1)], B_(.11, .11, 1.0, s * 2.68, 5.72, 1.1, w), B_(.05, .62, .5, s * 2.66, 5.2, 1.1, '#5a6f80'), B_(.03, .62, .04, s * 2.69, 5.2, 1.1, w), B_(.03, .04, .5, s * 2.69, 5.2, 1.1, w)]
        for k in (-1, 1): # both halves run back until they meet the tiles
            q = [(2.9, 6.4, 1.1), (1.0, 6.4, 1.1), (1.56, 5.66, 1.1 + k * .72), (2.9, 5.66, 1.1 + k * .72)]; V = [(s * x, y, z) for x, y, z in q] + [(s * x, y - .09, z) for x, y, z in q]; F = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 3, 7, 4), (3, 2, 6, 7), (2, 1, 5, 6), (1, 0, 4, 5)]; dorm.append(solid(V, F if s * k < 0 else [f[::-1] for f in F], '#7a3b30'))
    return [*banner(-1.15), *banner(1.15), *dorm, *ridge('#6b332b', .15, 10), finial(4.05, g, 1.0), finial(-3.85, g, 1.0), *barge(w, .26), *each(range(-3, 4), lambda i: B_(.2, .2, .4, i * .92, 3.0, 3.16, w) if i else []), *mirror(lambda s: hanging(s * .82, 2.12, 3.42)), *step('#77736c', 1.7)]
@style
def desert():
    sand = '#dcb780'; d = '#c79c62'; w = '#7d5636'; H = 3.02; out = [B_(6.25, .18, 6.25, 0, H + .09, 0, sand, bevel=.03)]
    for s in (-1, 1): out += [B_(.34, .8, 6.36, s * 3.02, H + .5, 0, sand, bevel=.05), B_(6.36, .8, .34, 0, H + .5, s * 3.02, sand, bevel=.05), *[B_(.42, .34, .42, s * 3.02, H + 1.03, k * 3.02, d, bevel=.06) for k in (-1, 1)], *[B_(.4, .2, .4, s * 3.02, H + .97, z, sand, bevel=.05) for z in (-1.5, 0, 1.5)], *[B_(.4, .2, .4, x, H + .97, s * 3.02, sand, bevel=.05) for x in (-1.5, 0, 1.5)]]
    out += each(range(-3, 4), lambda i: [Part(lathe([(-.2, .075), (.36, .07)], 'main', 8, (0, 360), 1, 0, True).rot('X', 90 * k).move(*at(i * .85, H + .22, k * 3.08)), w) for k in (1, -1)])
    out += [L_([(0, 1.35), (.35, 1.35), (.42, 1.25), (.9, 1.08), (1.3, .72), (1.52, .3), (1.6, .05)], .9, H + .18, -1.0, '#e9dcc0', 20), L_([(1.58, .06), (1.7, .1), (1.78, .05), (2.05, .01)], .9, H + .18, -1.0, '#d9a441', 8), B_(.9, .75, .7, -1.9, H + .55, -1.9, sand, bevel=.05), B_(1.05, .1, .85, -1.9, H + .96, -1.9, d)]
    cols = ('#c0573a', '#efe0bd'); n = 8; out += [Part(box((.26, .86, .03), 'main', (0, 0, 0), .006).rot('X', 24).move(*at(-.91 + i * .26, 3.3, 3.5)), cols[i % 2]) for i in range(n)] + [Part(box((.24, .02, .14), 'main', (0, 0, 0), .006).move(*at(-.91 + i * .26, 3.06, 3.88)), cols[i % 2]) for i in range(n)] + mirror(lambda s: T_([(s * 1.0, 2.6, 3.05), (s * 1.0, 3.1, 3.86)], .03, w, 5))
    return out + [*mirror(lambda s: hanging(s * .86, 2.05, 3.4, '#8a5a2c')), *mirror(lambda s: [B_(1.5, .1, .12, s * 2, 1.0, 3.14, d), *[prism([(s * 2 + (i - 2.5) * .22 - .07, .7), (s * 2 + (i - 2.5) * .22 + .07, .7), (s * 2 + (i - 2.5) * .22, .84)], 3.08, 3.12, '#2f8f8a') for i in range(6)]]), *step('#cdb48a', 1.6)]
@style
def snowy():
    sn = '#f3f8fc'; out = []
    for s in (-1, 1): # thick snow lying on the tiles, uneven at the bottom
        nx, nz = 9, 14; V, F = [], []
        for up in (1, 0):
            for i in range(nx + 1):
                for j in range(nz + 1):
                    z = -3.98 + j * 8.1 / nz; lo = 3.55 + .34 * math.sin(j * 1.9 + s) * math.cos(j * .7); x = .0 + (lo) * i / nx; edge = min(1, (nx - i) / 1.2, (j + .35) / 1.0, (nz - j + .35) / 1.0); V.append((s * x, EAVE(x, .1 + (.17 * edge ** .5 + .035 * math.sin(i * 2.1 + j * 1.3)) * up + .14 * math.exp(-x * x * 5) - .06 * (1 - up)), z))
        m = (nx + 1) * (nz + 1); q = lambda i, j, o=0: o + i * (nz + 1) + j
        F += [(q(i, j), q(i, j + 1), q(i + 1, j + 1), q(i + 1, j)) if s > 0 else (q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)) for i in range(nx) for j in range(nz)]
        for j in range(nz): F.append((q(nx, j), q(nx, j + 1), q(nx, j + 1, m), q(nx, j, m))[::1 if s > 0 else -1])
        for i in range(nx): F.append((q(i, nz), q(i, nz, m), q(i + 1, nz, m), q(i + 1, nz))[::-1 if s > 0 else 1]); F.append((q(i, 0), q(i + 1, 0), q(i + 1, 0, m), q(i, 0, m))[::-1 if s > 0 else 1])
        out.append(solid(V, F, sn, .015)); out += [L_([(-R.uniform(.18, .5), .004), (0, .035)], s * 4.1, 2.3, -3.6 + k * .52, '#cfe6f5', 5) for k in range(15)]
    out += mirror(lambda s: [B_(1.4, .1, .2, s * 2, 1.0, 3.2, sn, bevel=.045), *[O_((R.uniform(.3, .55), R.uniform(.12, .2), .22), s * R.uniform(1.0, 3.0), .1, 3.32, sn, 9, 5) for _ in range(4)], *[O_((.25, R.uniform(.12, .22), R.uniform(.3, .6)), s * 3.3, .1, -2.4 + k * 1.2, sn, 9, 5) for k in range(5)]])
    out += [B_(.95, .16, 1.0, -1.6, 7.42, -1.2, sn, bevel=.07)]; wr = [O_((.085, .085, .06), math.cos(a) * .3, 4.0 + math.sin(a) * .3, 3.16, '#3f6b3a', 6, 4) for a in np.linspace(0, math.pi * 2, 15)[:-1]]
    return out + wr + [O_(.04, math.cos(a) * .3, 4.0 + math.sin(a) * .3, 3.23, '#c8302f', 6, 4) for a in (.4, 1.7, 2.9, 4.1, 5.3)] + [O_((.1, .06, .04), s * .08, 3.7, 3.22, '#c8302f', 6, 4) for s in (-1, 1)] + [*mirror(lambda s: hanging(s * .82, 2.12, 3.42)), *step('#dfe7ec', 1.6)]
@style
def darkmystery():
    k = '#2a2530'; p = '#443a55'; out = [T_([(0, 7.75, z), (R.uniform(-.06, .06), 8.45, z + R.uniform(-.05, .05))], [.035, .004], k, 5) for z in np.linspace(-3.6, 3.7, 13)]
    out += [L_([(0, .72), (.5, .6), (1.6, .3), (2.6, .1), (3.2, .03), (3.25, .07), (3.4, .008)], 0, 7.2, .9, p, 8), L_([(-.9, .55), (.02, .55), (.06, .8), (.0, .8)], 0, 7.2, .9, '#5b5364', 8)]
    out += mirror(lambda s: [T_([(s * 4.15, 2.2, z), (s * 4.45, 2.35, z), (s * 4.5, 2.7, z)], [.06, .05, .008], k, 6) for z in (4.05, -3.85)]) + [T_([(0, 7.8, 4.1), (0, 8.5, 4.25), (.12, 9.0, 4.2), (.3, 9.1, 4.2)], [.09, .06, .035, .006], k, 6)]
    out += [T_([(math.cos(a) * .5, 5.2 + math.sin(a) * .5, 3.12) for a in np.linspace(0, math.pi * 2, 17)[:-1]], .05, k, 6, True), O_((.44, .44, .02), 0, 5.2, 3.09, GLOW, 16, 4), *[T_([(math.cos(a) * .5, 5.2 + math.sin(a) * .5, 3.13), (-math.cos(a) * .5, 5.2 - math.sin(a) * .5, 3.13)], .025, k, 4) for a in (0, math.pi / 3, math.pi * 2 / 3)]]
    out += mirror(lambda s: [*[T_([(s * 2 + o, .5, 3.16), (s * 2 + o, .98, 3.16)], [.02, .012], k, 5) for o in (-.5, -.25, 0, .25, .5)], T_([(s * 2 - .6, .85, 3.16), (s * 2 + .6, .85, 3.16)], .018, k, 5), T_([(s * 3.05, 0, 3.08), (s * 2.98, .8, 3.12), (s * 3.12, 1.7, 3.1), (s * 3.0, 2.6, 3.12), (s * 2.7, 3.2, 3.13)], [.08, .06, .045, .03, .01], '#3d322e', 6), T_([(s * 3.12, 1.7, 3.1), (s * 3.3, 2.1, 3.1), (s * 3.25, 2.45, 3.1)], [.035, .02, .006], '#3d322e', 5)])
    return out + [*ridge(k, .14, 9), *barge(k, .28), *hood(k, p), *mirror(lambda s: hanging(s * .8, 2.1, 3.45, k)), *step('#55505a', 1.6)]
@style
def cottage():
    th = '#c9a45c'; prof = []; out = [] # a thick rounded straw roof
    top = [(4.45, 2.28), (4.28, 2.62), (3.3, 4.05), (2.3, 5.45), (1.35, 6.65), (.62, 7.35), (0, 7.62)]; low = [(4.22, 2.02), (3.1, 3.55), (2.1, 4.95), (1.1, 6.2), (0, 6.95)]
    poly = top + [(-x, y) for x, y in top[-2::-1]]; under = [(-x, y) for x, y in low] + low[-2::-1]
    def ring_(z, k): return [(x * (1 + .012 * k), y - .22 * k, z) for x, y in poly] + [(x, y, z) for x, y in under]
    zs = [(-4.2, 1), (-4.05, .3), (-3.7, 0), (-1.8, 0), (0, -.12), (1.8, 0), (3.8, 0), (4.15, .3), (4.3, 1)]; V = [v for z, k in zs for v in ring_(z, k)]; n = len(poly) + len(under)
    F = [(a * n + i, (a + 1) * n + i, (a + 1) * n + (i + 1) % n, a * n + (i + 1) % n) for a in range(len(zs) - 1) for i in range(n)]; m = len(poly)
    cap = lambda o, f: [((o + i, o + i + 1, o + n - 1 - min(i, 0) - i * (len(under) - 1) // (m - 1)) if f else (o + i + 1, o + i, o + n - 1 - i * (len(under) - 1) // (m - 1))) for i in range(m - 1)] + [((o + n - 1 - j, o + (j + 1) * (m - 1) // (len(under) - 1), o + n - 2 - j) if f else (o + (j + 1) * (m - 1) // (len(under) - 1), o + n - 1 - j, o + n - 2 - j)) for j in range(len(under) - 1)]
    out.append(solid(V, F + cap(0, False) + cap((len(zs) - 1) * n, True), th, .03))
    for s in (-1, 1): # rows of cut straw
        for r, (a, b) in enumerate(((4.36, 2.5), (3.42, 3.92), (2.42, 5.32), (1.46, 6.55))): out += [Part(box((.3, .52, .06), 'main', (0, 0, 0), 0).rot('Y', s * R.uniform(52, 57)).rot('X', R.uniform(-3, 3)).move(*at(s * (a - .02), b + .06 + R.uniform(-.03, .03), -3.55 + c * .5)), R.choice(('#d8b56c', '#bd9850', '#cda95f')), .06) for c in range(16)]
    out += [T_([(0, 7.72, -4.0), (0, 7.66, 0), (0, 7.74, 4.1)], .2, '#b18a44', 8), *each(range(16), lambda i: [T_([(-.22, 7.55, -3.7 + i * .5), (0, 7.93, -3.5 + i * .5), (.22, 7.55, -3.3 + i * .5)], .02, '#7a5a30', 4)])]
    out += [prism([(-2.05, 5.6), (-1.2, 6.72), (-1.2, 8.35), (-2.05, 8.35)], -1.62, -.78, '#a89f92'), B_(1.02, .16, 1.0, -1.62, 8.38, -1.2, '#8f877c', bevel=.03), *[L_([(0, .13), (.3, .11), (.32, .14), (.36, .14), (.36, .09), (.3, .02)], -1.62, 8.44, -1.2 + k * .24, '#b9633c', 10) for k in (-1, 1)]]
    bl = ('#e86a92', '#f7d7e3', '#d9486f'); return out + [*mirror(lambda s: flowerbox(s * 2, '#f2ead8', bl)), *climbing(3.02, 1, bl, n=30), *climbing(-3.02, -1, bl, top=2.6, n=20), *hanging(-.84, 2.12, 3.42, '#5a4630'), prism([(0, 4.75), (.13, 4.92), (.24, 4.86), (.25, 4.7), (0, 4.4), (-.25, 4.7), (-.24, 4.86), (-.13, 4.92)], 3.08, 3.14, '#d9486f'), *step('#b3aa98', 1.5)]
@style
def elegant():
    wh = '#f4efe4'; g = '#d9a93e'; bl = '#48698f'; out = mirror(lambda s: [B_(.24, 2.72, .12, s * .8, 1.42, 3.1, wh), B_(.34, .14, .2, s * .8, .1, 3.13, wh), B_(.34, .12, .2, s * .8, 2.8, 3.13, wh), B_(.05, 2.4, .04, s * .8, 1.45, 3.17, '#e3dac6'), *[B_(.3 if i % 2 else .22, .28, .3 if not i % 2 else .22, s * 3.02, .16 + i * .3, k * 3.02, wh) for i in range(10) for k in (-1, 1)], B_(1.5, .1, .16, s * 2, .98, 3.16, wh), *each(range(5), lambda i: L_([(0, .035), (.05, .05), (.14, .02), (.2, .045), (.24, .045)], s * 2 + (i - 2) * .27, .7, 3.16, wh, 7)), B_(1.4, .06, .12, s * 2, .68, 3.16, wh)])
    out += [B_(2.3, .13, .5, 0, 3.03, 3.26, wh), prism([(-1.2, 3.1), (1.2, 3.1), (0, 3.62)], 3.02, 3.48, wh), prism([(-.86, 3.16), (.86, 3.16), (0, 3.5)], 3.48, 3.5, bl), O_((.1, .1, .03), 0, 3.29, 3.51, g, 10, 5), B_(6.5, .12, .22, 0, 3.02, 3.1, wh)]
    out += [T_([(math.cos(a) * .42, 5.0 + math.sin(a) * .42, 3.12) for a in np.linspace(0, math.pi * 2, 17)[:-1]], .055, wh, 6, True), O_((.38, .38, .03), 0, 5.0, 3.08, '#8fb4cf', 16, 4), T_([(-.4, 5.0, 3.12), (.4, 5.0, 3.12)], .022, wh, 4), T_([(0, 4.6, 3.12), (0, 5.4, 3.12)], .022, wh, 4)]
    return out + [*barge(wh, .24), *ridge(g, .1, 9), finial(4.05, g, 1.0), finial(-3.85, g, 1.0), *mirror(lambda s: [O_(.12, s * 4.16, 2.42, z, g, 10, 6) for z in (4.1, -3.9)]), *mirror(lambda s: hanging(s * 1.06, 2.2, 3.4, '#b98f35')), *step('#ded8cb', 1.9)]

# ---- things that stand beside the door (they all fit the old barrel's circle of .42 m) ----------------------------------------------
W1, W2, IRON = '#8b6442', '#6d4b30', '#3b3b40'
def barrel_(x, z, s=1, y=0, col=W1): return [L_([(0, .27 * s), (.06 * s, .29 * s), (.38 * s, .345 * s), (.7 * s, .29 * s), (.76 * s, .27 * s), (.74 * s, .24 * s), (.72 * s, .02)], x, y, z, col, 14), *[L_([(k * s, r * s), (k * s, (r + .018) * s), ((k + .06) * s, (r + .018) * s), ((k + .06) * s, r * s)], x, y, z, IRON, 14, False) for k, r in ((.1, .295), (.6, .305))]]
def crate_(x, y, z, s, ry=0, col='#a07a4e'): return [B_(s, s, s, x, y + s / 2, z, col, ry), *[Part(box((s * 1.05, s * 1.05, s * .12), 'main', (0, 0, 0), .01).rot('Z', ry).move(*at(x, y + k * s, z)), W2) for k in (.07, .93)]]
def pot_(x, z, h, col, blooms, y=0, leaf='#5c8c3f', r=.17): return [L_([(0, r * .7), (h * .8, r), (h * .82, r * 1.15), (h, r * 1.15), (h, r * .9), (h * .85, .02)], x, y, z, col, 12), *[O_((r * .62, r * .55, r * .62), x + math.cos(a) * r * .5, y + h + r * .45, z + math.sin(a) * r * .5, leaf, 6, 4) for a in (0, 1.6, 3.1, 4.7)], *[O_(.045, x + math.cos(a) * r * .75, y + h + r * .95 + R.uniform(-.03, .04), z + math.sin(a) * r * .75, blooms[i % len(blooms)], 6, 4) for i, a in enumerate(np.linspace(0, 5.4, 7))]]
@prop
def door_barrels(): return [*barrel_(-.04, -.05), *crate_(.2, 0, .24, .26, 20), O_(.07, .16, .33, .22, '#c8402f'), O_(.07, .26, .33, .27, '#d8902f')]
@prop
def door_crates(): return [*crate_(-.02, 0, -.03, .52, 12), *crate_(-.03, .52, -.05, .34, 38, '#b58c5c'), O_((.12, .1, .12), .02, .9, -.05, '#d7c49a', 8, 5)]
@prop
def door_pots(): return [*pot_(-.12, -.1, .34, '#b9633c', ('#f2c14e', '#e8663c')), *pot_(.2, .06, .24, '#c9764c', ('#e86a92', '#fff'), r=.13), *pot_(-.04, .27, .18, '#a9553a', ('#8a6fc0', '#c8b6ec'), r=.11)]
@prop
def door_logs(): return [q for r in range(4) for c in range(4 - r) for q in [Part(lathe([(-.28, .09), (.28, .09)], 'main', 9, (0, 360), 1, 0, True).rot('X', 90).move(*at(-.27 + c * .18 + r * .09, .09 + r * .157, 0)), R.choice(('#7d5b3c', '#8b6844', '#6d4e34'))), O_((.068, .068, .012), -.27 + c * .18 + r * .09, .09 + r * .157, .285, '#d6b27c', 9, 4)]] + [T_([(.3, .02, .1), (.36, .72, -.02)], .02, W1, 5), prism([(.28, .66), (.46, .72), (.44, .84), (.27, .8)], -.04, -.005, '#9aa3a8')]
@prop
def door_jars():
    j = lambda x, z, s, c: [L_([(0, .1 * s), (.1 * s, .17 * s), (.34 * s, .22 * s), (.5 * s, .16 * s), (.58 * s, .085 * s), (.68 * s, .11 * s), (.68 * s, .07 * s), (.6 * s, .02)], x, 0, z, c, 14), L_([(.3 * s, .215 * s), (.3 * s, .23 * s), (.36 * s, .225 * s), (.36 * s, .21 * s)], x, 0, z, '#2f8f8a', 14, False)]
    return [*j(-.1, -.08, 1.15, '#c97f4c'), *j(.22, .1, .8, '#d99a5f'), *j(-.06, .28, .55, '#b86a40')]
@prop
def door_snow(): return [O_((.4, .2, .36), 0, .06, 0, '#f3f8fc', 12, 6), O_(.2, -.06, .32, 0, '#f3f8fc', 12, 7), O_(.14, -.06, .6, .01, '#f3f8fc', 12, 7), L_([(0, .001), (.13, .02)], 0, 0, 0, '#e8842e', 6).__class__(tube([at(-.06, .6, .14), at(-.05, .59, .27)], [.022, .004], 'main', 6), '#e8842e'), *[O_(.017, x, .645, .14, '#22242a', 6, 4) for x in (-.11, -.01)], *[O_(.02, -.06, y, z, '#22242a', 6, 4) for y, z in ((.38, .19), (.28, .2))], T_([(-.2, .36, 0), (-.36, .52, .04), (-.38, .6, .02)], .012, W2, 4), T_([(.08, .36, 0), (.26, .48, .05)], .012, W2, 4), Part(ring(.49, .11, .045, 'main', .07, 12, 1).move(*at(-.06, 0, 0)), '#c8302f')]
@prop
def door_cauldron(): return [L_([(0, .1), (.05, .22), (.2, .3), (.36, .26), (.4, .29), (.44, .29), (.44, .24), (.36, .2), (.34, .02)], 0, .1, 0, IRON, 16), O_((.21, .02, .21), 0, .46, 0, GLOW, 14, 4), *[T_([(math.cos(a) * .2, .16, math.sin(a) * .2), (math.cos(a) * .27, 0, math.sin(a) * .27)], .03, IRON, 5) for a in (.3, 2.4, 4.5)], *[O_(.035, math.cos(a) * .12, .5 + .02 * i, math.sin(a) * .12, GLOW, 6, 4) for i, a in enumerate((0, 2, 4))]]
@prop
def door_urn(): return [B_(.44, .1, .44, 0, .05, 0, '#ded8cb'), L_([(.1, .16), (.16, .1), (.22, .08), (.28, .16), (.45, .25), (.56, .24), (.58, .29), (.63, .29), (.63, .23), (.55, .02)], 0, 0, 0, '#f4efe4', 16), O_((.23, .22, .23), 0, .8, 0, '#4d7f3d', 12, 8), *[O_(.045, math.cos(a) * .2, .8 + math.sin(a * 2.3) * .13, math.sin(a) * .2, '#fff6e8', 6, 4) for a in np.linspace(0, 5.8, 9)]]

# ---- village green ----------------------------------------------------------------------------------------------------------------------
@prop
def bench(): return [*[B_(1.6, .06, .13, 0, .44, z, W1) for z in (-.15, 0, .15)], *[B_(1.6, .12, .05, 0, y, -.27 - (y - .6) * .2, W1, rx=-8) for y in (.66, .84)], *mirror(lambda s: [B_(.09, .42, .42, s * .62, .21, 0, W2), B_(.08, .55, .07, s * .62, .68, -.28, W2, rx=-8), B_(.07, .05, .46, s * .74, .64, -.02, W2), B_(.06, .2, .06, s * .74, .54, .17, W2)])]
@prop
def flowerbed():
    out = [T_([(math.cos(a) * .85, .07, math.sin(a) * .55) for a in np.linspace(0, math.pi * 2, 17)[:-1]], .1, '#9b9a94', 6, True), L_([(.02, .8), (.12, .7), (.15, .02)], 0, 0, 0, '#5a4231', 16)]; out[1].p.scale(1, .64, 1)
    for i in range(26): a = i * 2.4; r = .1 + .62 * math.sqrt(i / 26); x, z, h = math.cos(a) * r, math.sin(a) * r * .62, R.uniform(.22, .36); out += [T_([(x, .1, z), (x, h, z)], .012, '#4d7f3d', 4), O_((.06, .04, .06), x, h, z, ('#e86a92', '#f2c14e', '#fff6e8', '#8a6fc0', '#e8663c')[i % 5], 7, 4), O_((.09, .05, .09), x + .03, .16, z, '#5c8c3f', 6, 4)]
    return out
@prop
def woodpile(): return [q for r in range(4) for c in range(7 - r % 2) for q in [Part(lathe([(-.4, .1), (.4, .1)], 'main', 9, (0, 360), 1, 0, True).rot('X', 90).move(*at(-.62 + c * .205 + (r % 2) * .1, .1 + r * .176, 0)), R.choice(('#7d5b3c', '#8b6844', '#6d4e34'))), *[O_((.075, .075, .012), -.62 + c * .205 + (r % 2) * .1, .1 + r * .176, k * .405, '#d6b27c', 9, 4) for k in (-1, 1)]]] + mirror(lambda s: [B_(.07, .95, .07, s * .8, .47, k * .28, W2) for k in (-1, 1)])
@prop
def signpost():
    arrow = lambda y, d, c: prism([(-.1 * d, y - .1), (.62 * d, y - .1), (.78 * d, y), (.62 * d, y + .1), (-.1 * d, y + .1)], .06, .11, c)
    return [T_([(0, 0, 0), (0, 2.05, 0)], [.075, .06], W2, 8), arrow(1.75, 1, '#b58c5c'), arrow(1.46, -1, '#a87e4e'), L_([(0, .09), (.12, .01)], 0, 2.05, 0, W2, 8), *[O_((.16, .11, .14), math.cos(a) * .16, .06, math.sin(a) * .16, '#9b9a94', 7, 5) for a in (0, 2.1, 4.2)], *lantern(0, 1.12, .2, IRON, .9), T_([(0, 1.38, .05), (0, 1.38, .2), (0, 1.27, .2)], .012, IRON, 4)]
@prop
def fence(): return [*[B_(.11, .92, .05, -1.02 + i * .34, .46, 0, '#a98a62', taper=.85) for i in range(7)], *[B_(2.3, .08, .05, 0, y, -.05, '#94764f') for y in (.32, .7)]]
@prop
def cart():
    wheel = lambda s: [T_([(s * .56, .42 + math.sin(a) * .38, math.cos(a) * .38) for a in np.linspace(0, math.pi * 2, 19)[:-1]], .04, W2, 6, True), *[T_([(s * .56, .42, 0), (s * .56, .42 + math.sin(a) * .36, math.cos(a) * .36)], .022, W1, 4) for a in np.linspace(0, math.pi * 2, 9)[:-1]], Part(lathe([(-.06, .07), (.06, .07)], 'main', 8, (0, 360), 1, 0, True).rot('Y', 90).move(*at(s * .56, .42, 0)), IRON)]
    return [*mirror(wheel), B_(.95, .06, 1.5, 0, .5, 0, W1), *mirror(lambda s: [B_(.05, .28, 1.5, s * .47, .66, 0, W1), T_([(s * .36, .5, .7), (s * .32, .42, 1.55)], .032, W2, 5)]), *[B_(.95, .28, .05, 0, .66, k * .74, W1) for k in (-1, 1)], T_([(-.32, .2, .9), (-.32, .48, .9)], .03, W2, 5), T_([(.32, .2, .9), (.32, .48, .9)], .03, W2, 5), O_((.4, .22, .62), 0, .74, 0, '#d8b45c', 12, 6), *[O_((.13, .11, .13), x, .92, z, '#d9772e', 9, 6) for x, z in ((-.15, .3), (.18, .1), (-.05, -.25))], *[T_([(x, 1.02, z), (x + .02, 1.08, z)], .014, '#5c8c3f', 4) for x, z in ((-.15, .3), (.18, .1), (-.05, -.25))]]
@prop
def barrels(): return [*barrel_(-.36, 0), *barrel_(.36, .08), O_((.2, .1, .2), .36, .78, .08, '#d8b45c', 9, 5)]
@prop
def bush(): return [*[O_((R.uniform(.26, .38), R.uniform(.24, .34), R.uniform(.26, .36)), math.cos(a) * .28, .26, math.sin(a) * .26, R.choice(('#4d7f3d', '#5c8c3f', '#467438')), 9, 6) for a in np.linspace(0, 5.2, 6)], O_((.36, .34, .34), 0, .44, 0, '#5c8c3f', 10, 7), *[O_(.045, math.cos(a) * .4, .4 + math.sin(a * 3) * .16, math.sin(a) * .38, '#fff0f4', 6, 4) for a in np.linspace(0, 5.9, 13)]]
@prop
def basket(): return [L_([(0, .02), (.05, .12), (.18, .2), (.2, .2)], 0, 0, 0, W1, 12), *[O_((.1, .08, .1), math.cos(a) * .13, .22, math.sin(a) * .13, '#5c8c3f', 6, 4) for a in np.linspace(0, 5.4, 6)], *[O_(.05, math.cos(a) * .17, .27 + (i % 2) * .05, math.sin(a) * .17, ('#e86a92', '#f2c14e', '#fff6e8')[i % 3], 6, 4) for i, a in enumerate(np.linspace(0, 5.8, 9))], *[T_([(math.cos(a) * .19, .18, math.sin(a) * .19), (0, .75, 0)], .008, IRON, 3) for a in (0, 2.1, 4.2)], *[T_([(math.cos(a) * .18, .2, math.sin(a) * .18), (math.cos(a) * .24, .02, math.sin(a) * .24), (math.cos(a) * .22, -.16, math.sin(a) * .22)], [.02, .03, .006], '#5c8c3f', 5) for a in (.6, 2.4, 3.8, 5.3)]]
@prop
def stepstones(): return [Part(ball((R.uniform(.24, .32), R.uniform(.2, .27), .035), 'main', at(R.uniform(-.12, .12), .02, -1.2 + i * .6), 9, 4), '#a09e96', .08) for i in range(5)]
@prop
def centrepiece(): # meeting table: low enough to see everyone over it
    candle = lambda x, z, h, c='#f3ead2': [L_([(0, .1), (.015, .11), (.03, .1), (.035, .045)], x, 0, z, '#c79a3f', 10), L_([(.02, .034), (h, .032), (h + .004, .02)], x, 0, z, c, 8), O_((.014, .032, .014), x, h + .04, z, GLOW, 6, 5)]
    bk = lambda x, y, z, ry, c, w=.3, d=.22, t=.055: [B_(w, t, d, x, y + t / 2, z, c, ry, bevel=.006), B_(w * .96, t * .7, d * .97, x + .006, y + t / 2, z + .006, '#efe6cf', ry, bevel=.003)]
    ring_ = [O_((.1, .05, .08), math.cos(a) * .42, .04, math.sin(a) * .42, ('#4d7f3d', '#3f6b3a')[i % 2], 6, 4) for i, a in enumerate(np.linspace(0, math.pi * 2, 19)[:-1])]
    return [Part(lathe([(0, 1.0), (.006, .98), (.007, .02)], 'main', 28, (0, 360), 1, 0, True), '#8c2f39'), Part(ring(.008, .9, .035, 'main', .008, 28, 1), '#d9a93e'), *ring_, *[O_(.03, math.cos(a) * .42, .1, math.sin(a) * .42, '#c8302f', 6, 4) for a in np.linspace(.2, 6, 8)], *candle(0, 0, .26), *candle(.17, .1, .18), *candle(-.14, .13, .14), *bk(.85, 0, -.75, 25, '#5a3b6b'), *bk(.87, .055, -.74, -8, '#8c3b2e', .26, .2), *bk(-1.1, 0, .55, -35, '#2f5b4a'), *candle(-.95, -.7, .2), *candle(1.05, .55, .16), L_([(0, .06), (.02, .05), (.05, .02), (.09, .02), (.13, .075), (.2, .08), (.2, .065), (.14, .01)], -.25, 0, -1.15, '#c79a3f', 10), T_([(.42, .012, 1.08), (.7, .012, 1.2)], .022, '#efe0bd', 6), Part(box((.42, .3, .006), 'main', (0, 0, 0), .001).rot('Z', 14).move(*at(.1, .008, 1.12)), '#ead9b0')]

# ---- output ---------------------------------------------------------------------------------------------------------------------------------
def lin(c): return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
def flat_list(l): return [q for p in l for q in (flat_list(p) if isinstance(p, list) else [p])]
def build(name, parts, mats):
    V, F, C, M, S = [], [], [], [], []
    for part in flat_list(parts):
        p, n = part.p, len(V); zs = [v.z for v in p.V]; lo, hi = min(zs), max(zs); k = 1 + R.uniform(-part.vary, part.vary); glow = part.col == GLOW; h = '#ffd58a' if glow else part.col; h = h if len(h) == 7 else '#' + ''.join(c * 2 for c in h[1:]); rgb = [lin(int(h[i:i + 2], 16) / 255) * (1 if glow else k) for i in (1, 3, 5)]
        V += p.V; F += [tuple(q + n for q in f) for f in p.F]; M += [int(glow)] * len(p.F); S += [p.sharp] * len(p.F)
        for v in p.V: t = 1 if glow else lerp(.8, 1.06, (v.z - lo) / max(.02, hi - lo)); C.append([min(1, c * t) for c in rgb] + [1])
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); at_ = me.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    for m in mats: me.materials.append(m)
    for i, p in enumerate(me.polygons): p.use_smooth = True; p.material_index = M[i]
    for l in me.loops: at_.data[l.index].color = C[l.vertex_index]
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); bm = bmesh.new(); bm.from_mesh(me)
    for e in bm.edges:
        if len(e.link_faces) == 2: e.smooth = e.calc_face_angle(0) < math.radians(38)
    bm.to_mesh(me); bm.free(); return o
def main(only):
    bpy.ops.wm.read_factory_settings(use_empty=True); mats = []
    for n in ('paint', 'glow'):
        m = bpy.data.materials.new(n); m.use_nodes = True; t = m.node_tree; b = next(q for q in t.nodes if q.type == 'BSDF_PRINCIPLED'); a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; t.links.new(a.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .85; mats.append(m)
        if n == 'glow': b.inputs['Emission Strength'].default_value = 1.0; b.inputs['Emission Color'].default_value = (1, .62, .22, 1)
    for i, (folder, group) in enumerate((('style', STYLES), ('village', PROPS))):
        out = os.path.join(ROOT, 'public/models', folder); os.makedirs(out, exist_ok=True)
        for j, (name, fn) in enumerate(group.items()):
            R.seed(name)
            if only and name not in only: continue
            o = build(name, fn(), mats); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); path = os.path.join(out, name + '.glb')
            bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_animations=False, export_yup=True, export_texcoords=False, export_vertex_color='MATERIAL')
            print('MADE', folder, name, sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris', os.path.getsize(path) // 1024, 'KB', flush=True); o.location = (j * (12 if i == 0 else 3), i * -14, 0)
    if not only: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'village.blend'), compress=True)
if __name__ == '__main__': main(set(sys.argv[1:]))
