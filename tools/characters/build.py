"""Builds the five MAFIA RG5 characters. See README.md in this folder for how to run it."""
from kit import *

SKIN = 'f2b08e'
STEEL, STEEL_D, GOLD, IRON = 'a9b6c2', '66727f', 'e0a83c', '7d8791'
LEATHER, LEATHER_D, LEATHER_L = '8c5031', '5a3322', 'b87443'


def two_tone(lo, hi, z0, z1):
    a, b = rgb(lo), rgb(hi)
    return lambda p: a + (b - a) * smooth(z0, z1, p[:, 2])[:, None]


# ---------------------------------------------------------------- shared body parts
def head(ch, skin=SKIN, jaw=1., ears=True, nose=(.060, .062, .052)):
    j = jaw
    skull = loft([(1.20, 0, .02, .10, .10), (1.215, 0, -.01, .20 * j, .20), (1.27, 0, -.025, .305 * j, .305), (1.37, 0, -.025, .402 * j, .390), (1.50, 0, -.014, .468, .434), (1.66, 0, 0, .497, .455, 2.05), (1.83, 0, .01, .487, .45), (1.98, 0, .02, .41, .385), (2.08, 0, .025, .27, .26), (2.125, 0, .03, .09, .09)], n=30, seg=36)
    parts = [skull, ball((0, -.462, 1.555), nose), ball((0, -.435, 1.62), (.032, .04, .07))]
    if ears:
        for s in (1, -1): parts += [ball((s * .505, .01, 1.60), (.05, .075, .105), (0, 0, s * -18)), ball((s * .49, .0, 1.53), (.035, .04, .045))]
    g = blob(parts, .017, 7, 2300); ch.head = g.tree; s1, blush = rgb(skin), rgb('d9705a')

    def col(p):
        cheek = np.exp(-(((np.abs(p[:, 0]) - .275) / .095) ** 2 + ((p[:, 2] - 1.505) / .07) ** 2)) * (p[:, 1] < 0)
        tip = np.exp(-((p[:, 0] / .07) ** 2 + ((p[:, 2] - 1.55) / .06) ** 2)) * (p[:, 1] < -.46); ear = (np.abs(p[:, 0]) > .5) * 1.
        k = np.clip(.55 * cheek + .30 * tip + .18 * ear, 0, 1)[:, None]; return s1 * (1 - k) + blush * k
    ch.add(g, col, 'skin', HEAD)


def face(ch, iris='6b4423', brow='4a2c1c', brow_shape=((.095, 1.795), (.19, 1.825), (.30, 1.785)), brow_r=.021, mouth=((-.075, 1.418), (0, 1.408), (.075, 1.418)), lash='2a1a16'):
    dark, lit = rgb('17100f'), rgb(iris)
    for s in (1, -1):
        cx, cz = s * .185, 1.655

        def eye(p):
            k = smooth(1.70, 1.59, p[:, 2]) * (1 - smooth(.55, .95, np.hypot((p[:, 0] - cx) / .064, (p[:, 2] - cz) / .092)))
            return dark + (lit * 1.5 - dark) * k[:, None]
        ch.decal(cx, cz, .064, .092, .016, eye, rings=8)
        ch.decal(cx + .020, cz + .036, .019, .023, .006, 'ffffff', lift=.0165, rings=3, seg=12); ch.decal(cx - .020, cz - .040, .010, .012, .004, 'dfe8f0', lift=.0145, rings=2, seg=10)
    ch.stroke([(.112, 1.690), (.135, 1.738), (.185, 1.757), (.238, 1.738), (.268, 1.700)], .0135, lash, lift=.007, flat=.8, both=True)
    ch.stroke(brow_shape, brow_r, brow, lift=.010, flat=.75, both=True)
    if mouth: ch.stroke(mouth, .0085, '9c4f3f', 'skin', lift=.001, flat=.7)


def hand(ch, col, mat, cuff=None):
    fingers = [tube([(.845, y, 1.108), (.905, y * 1.08, 1.103), (.955, y * 1.1, 1.082)], [.034, .033, .028], n=6, seg=10) for y in (-.066, -.022, .022, .064)]
    g = blob([ball((.80, 0, 1.107), (.085, .090, .058)), ball((.755, 0, 1.107), (.06, .066, .058)), tube([(.775, -.055, 1.10), (.82, -.115, 1.092), (.872, -.140, 1.082)], [.036, .034, .028], n=6, seg=10)] + fingers, .0095, 3, 780)
    ch.add(g, col, mat, w_arm, both=True)


def sleeve(ch, rows, col, mat='cloth', folds=.02, n=20):
    ch.add(loft([(x, 0, 1.107, a, b) for x, a, b in rows], 'x', n, 22, ripple=lambda t, a: folds * math.sin(t * 62 + 1.3) * (1 + np.cos(a * 2 + t * 9)) * .5), col, mat, w_arm, both=True)


def ring_x(x, r, w, h):  # a rounded band around the arm
    a = np.linspace(0, 2 * PI, 24, endpoint=False); c, s = np.cos(a), np.sin(a)
    return tube(np.stack([np.full(24, x), r * c, 1.107 + r * .96 * s], 1), w, seg=8, flat=h / w, up=np.stack([0 * a, c, s], 1), closed=True)


def ring_z(z, rx, ry, w, h, cx=0, cy=0, seg=40, k=2., wave=None):  # a rounded band around the body: w tall, h thick
    a = np.linspace(0, 2 * PI, seg, endpoint=False); c, s = np.cos(a), np.sin(a); e = 2 / k
    P = np.stack([cx + rx * np.sign(c) * np.abs(c) ** e, cy + ry * np.sign(s) * np.abs(s) ** e, np.full(seg, z) if wave is None else z + wave(a)], 1)
    return tube(P, w, seg=8, flat=h / w, up=np.stack([c, s, 0 * a], 1), closed=True)


def legs(ch, trouser, boot, sole='33241d', top=.245, mat='leather', fat=1., trouser_mat='cloth', cuff=None):
    ch.add(loft([(.545, .165, 0, .06, .07), (.53, .165, 0, .118, .128), (.42, .171, 0, .122 * fat, .130 * fat), (.30, .171, 0, .108 * fat, .112 * fat), (.17, .171, .012, .098, .102), (.12, .171, .015, .06, .06)], n=16, seg=20), trouser, trouser_mat, w_leg, both=True)
    shaft = loft([(.04, .171, .02, .085, .095), (.10, .171, .018, .102, .108), (.18, .171, .012, .106, .112), (top, .171, .004, .120, .124), (top + .012, .171, .004, .10, .10)], n=12, seg=24)
    g = blob([shaft, ball((.171, -.075, .075), (.108, .165, .072)), ball((.173, -.165, .078), (.106, .105, .066)), ball((.171, .055, .07), (.092, .08, .07))], .0135, 5, 1000, clip_z=.022)
    ch.add(g, two_tone(boot, boot, 0, 1), mat, w_leg, both=True)
    ch.add(loft([(0, .172, -.082, .108, .184, 2.5), (.006, .172, -.082, .118, .196, 2.5), (.030, .172, -.082, .118, .196, 2.5), (.036, .172, -.082, .108, .186, 2.5)], n=7, seg=30), sole, 'leather', w_leg, both=True)
    if cuff: ch.add(ring_z(top, .118, .122, .030, .020, .171, .004, 24), cuff, mat, w_leg, both=True)


def belt(ch, z, rx, ry, col=LEATHER, tall=.048, buckle=GOLD, y=0., gem=None):
    ch.add(ring_z(z, rx, ry, tall, .018, 0, y), col, 'leather', w_torso)
    for dz in (-.031, .031): ch.add(ring_z(z + dz, rx + .013, ry + .013, .006, .006, 0, y), LEATHER_L, 'leather', w_torso)
    if buckle:
        f = y - ry - .022; o = [(-.062, f, z - .054), (-.062, f, z + .054), (.062, f, z + .054), (.062, f, z - .054)]
        P = np.array([np.array(o[i]) * (1 - t) + np.array(o[(i + 1) % 4]) * t for i in range(4) for t in np.linspace(0, 1, 7, endpoint=False)])
        ch.add(tube(P, .0135, seg=8, up=(0, -1, 0), closed=True), buckle, 'metal', w_torso)
        ch.add(rbox((.018, f - .010, z), (.082, .014, .016), .005), buckle, 'metal', w_torso)
        if gem: ch.add(ball((0, f - .006, z), (.034, .02, .034)), gem, 'eye', w_torso)


def pouch(ch, x, y, z, col, turn, s=1.):
    ch.add(tuple_rot(rbox((0, 0, 0), (.115 * s, .070 * s, .110 * s), .022, segs=3), turn, (x, y, z)), col, 'leather', w_torso)
    ch.add(tuple_rot(rbox((0, -.010 * s, .032 * s), (.126 * s, .074 * s, .058 * s), .018, segs=3), turn, (x, y, z)), LEATHER_D, 'leather', w_torso)
    ch.add(tuple_rot(ball((0, -.050 * s, .012 * s), .013, seg=10, rings=6), turn, (x, y, z)), GOLD, 'metal', w_torso)


def tuple_rot(g, turn, at): return rot(g[0], (0, 0, turn)) + np.array(at), g[1]


def cape(ch, col, inner, trim=None, width=.47, bottom=.10, top=1.215, trim_mat='metal', out=0.):
    def at(u, v, off=0.):
        a = (u - .5) * 2; e = v ** .8; x = a * (.27 + (width - .27) * e); z = top - (top - bottom) * v - .02 * math.cos(a * PI * 3) * v
        back = np.interp(z, [.1, .45, .7, .9, 1.05, 1.13, 1.2, 1.25], [.435, .425, .39, .355, .315, .268, .222, .200]) + out * smooth(1.1, .5, z)
        y = back - (.13 - .02 * e) * abs(a) ** 2.2 * (1 + .5 * (1 - e)) + .024 * math.sin(a * PI * 3.5 + .4) * smooth(.15, .8, v)
        return np.array([x, y + off, z])
    c1, c2 = rgb(col), rgb(inner); g = shell(at, 41, 20, .020); V = g[0]
    mid = np.array([at(min(max(.5 + .5 * x / (.27 + (width - .27) * max(0, min(1, (top - z) / (top - bottom))) ** .8), 0), 1), max(0, min(1, (top - z) / (top - bottom))))[1] for x, _, z in V])
    t = tris(g[1]); n = normals(V, t); back = smooth(-.15, .15, n[:, 1])[:, None]
    lookup = {tuple(np.round(p, 5)): b for p, b in zip(V, back)}
    ch.add(g, lambda p: np.array([c2 + (c1 - c2) * lookup.get(tuple(np.round(q, 5)), np.ones(1)) for q in p]), 'cloth', w_cape)
    if trim:
        path = [at(0, v) for v in np.linspace(.04, 1, 14)] + [at(u, 1) for u in np.linspace(0, 1, 34)[1:-1]] + [at(1, v) for v in np.linspace(1, .04, 14)]
        ch.add(tube(np.array(path), .015, seg=8, up=(0, 1, 0), resample=False), trim, trim_mat, w_cape)


def fur_band(ch, pts, out, down, col, length=.09, r=.030, w=w_torso, tint=None, seed=1, both=False, target=900):
    """A carved band of layered tufts that point `down` and stand `out` from the surface; tint colours the roots."""
    rng = np.random.default_rng(seed); g = []; P0 = np.asarray(pts, float); D0 = np.asarray(down, float)
    for i, (p, o, d) in enumerate(zip(pts, out, down)):
        p, o, d = np.array(p, float), np.array(o, float), np.array(d, float); side = np.cross(o, d)
        for layer in (0, 1, 2):
            L = length * rng.uniform(.8, 1.3) * (1.25 - .30 * layer); j = rng.uniform(-.35, .35); q = p + side * r * (.9 * layer - .9 + rng.uniform(-.2, .2)) + o * .012 * layer
            g.append(lock([q - d * .035, q + o * r * .55 + d * L * .35, q + o * r * .45 + d * L * .75 + side * j * L * .25, q + o * r * .10 + d * L + side * j * L * .5], r * 1.18, .62, o, n=7, seg=7, tip=.05))
    base, tip = rgb(tint or col), rgb(col)

    def shade_fur(p):
        i = np.argmin(((p[:, None] - P0[None]) ** 2).sum(2), 1); t = ((p - P0[i]) * D0[i]).sum(1) / length; return base + (tip - base) * smooth(-.1, .9, t)[:, None]
    ch.add(blob(g, .0135, 1, target), shade_fur, 'cloth', w, both=both)


def ellipse_frame(n, z, rx, ry, cx=0, cy=0, phase=0.):
    a = np.linspace(0, 2 * PI, n, endpoint=False) + phase; o = np.stack([np.cos(a), np.sin(a), 0 * a], 1)
    return np.stack([cx + rx * np.cos(a), cy + ry * np.sin(a), np.full(n, z)], 1), o, np.tile((0, 0, -1.), (n, 1))


def cap(ch, c, r, front, back, a0, a1, col, mat='cloth', thick=.03, k=.5, nu=72, nv=20, bump=None, sq=2.):
    """Shell around the head with a face opening. Returns fn(azimuth, t) on its surface; t=1 is the lower edge."""
    def edge(a): return front + (back - front) * float(smooth(a0, a1, abs((a + PI) % (2 * PI) - PI)))
    def at(a, t, grow=0.):
        rr = tuple(x + grow for x in r); p = dome(a, 89.5 + (edge(a) - 89.5) * t, c, rr, k, sq); return p if bump is None else bump(p, a, t)
    ch.add(shell(lambda u, v: at(u * 2 * PI, v), nu, nv, thick, closed_u=True), col, mat, HEAD, detail=.6); return at


def rim(at, r, flat=1., n=96, t=1., grow=0.):
    P = np.array([at(a, t, grow) for a in np.linspace(0, 2 * PI, n, endpoint=False)]); o = P - np.array([0, 0, 1.7]); o /= np.linalg.norm(o, axis=1, keepdims=True)
    return tube(P, r, seg=8, flat=flat, up=o, closed=True)


# ---------------------------------------------------------------- Knight
def knight():
    ch = Character('Knight'); red, red_d = 'c0212f', '7d1522'
    head(ch, ears=False); face(ch, '5f86a8', 'a9743a', ((.10, 1.785), (.19, 1.800), (.285, 1.772)))
    legs(ch, '3c4654', STEEL, STEEL_D, .235, 'metal')
    ch.add(blob([ball((.171, -.075, .305), (.088, .062, .080)), ball((.171, -.118, .305), (.030, .036, .062))], .011, 4, 420), STEEL, 'metal', w_leg, both=True)  # knee
    ch.add(ring_z(.235, .122, .126, .016, .014, .171, .004, 24), GOLD, 'metal', w_leg, both=True)
    # breastplate with a raised keel, over a quilted coat
    ch.add(loft([(.37, 0, 0, .30, .27), (.39, 0, 0, .352, .315), (.50, 0, 0, .358, .318), (.62, 0, 0, .335, .292), (.72, 0, 0, .32, .28)], n=14, seg=48, ripple=lambda t, a: .018 * np.sin(a * 14)), red_d, 'cloth', w_skirt)
    plate = loft([(.60, 0, 0, .30, .26), (.612, 0, 0, .338, .296), (.70, 0, -.004, .338, .306), (.86, 0, -.016, .352, .322), (1.0, 0, -.012, .335, .298), (1.12, 0, 0, .270, .225), (1.20, 0, 0, .185, .165), (1.22, 0, 0, .14, .13)], n=26, seg=56, ripple=lambda t, a: .045 * np.exp(-((a - 1.5 * PI) / .10) ** 2) * float(smooth(.6, .85, t) * smooth(1.2, 1.0, t)))
    ch.add(plate, STEEL, 'metal', w_torso)
    # hip plates in three overlapping rows
    for i, z in enumerate((.575, .515, .455)):
        def lame(u, v, z=z, i=i):
            a = PI * 1.5 + (u - .5) * 2.0; rr = 1 + .10 * v + i * .035; return np.array([(.345 * rr) * math.cos(a), (.303 * rr) * math.sin(a), z + .035 - v * .082 - .012 * math.cos((u - .5) * PI * 2) * v])
        for turn in (0, PI): ch.add(shell(lambda u, v: lame(u, v) * (1, 1 if turn == 0 else -1, 1), 25, 4, .016), STEEL if i % 2 == 0 else '93a1af', 'metal', w_skirt)
    belt(ch, .625, .345, .303, LEATHER, .040)
    # tabard badge: gold shield with a red field
    def badge(s, col, lift, mat):
        pts = [(-.075, .075), (0, .088), (.075, .075), (.072, -.005), (.045, -.065), (0, -.10), (-.045, -.065), (-.072, -.005)]; c = catmull(np.array(pts + pts[:1]), 25)[:-1]
        def y(x, z): return -.016 - .322 * math.sqrt(max(0, 1 - (x / .352) ** 2)) - lift
        v = [(x * s, y(x * s, .93), .93 + z * s) for x, z in c] + [(x * s, y(x * s, .93) + .03, .93 + z * s) for x, z in c] + [(0, y(0, .93) - .012, .93)]; m = 24
        ch.add((np.array(v), [(i, (i + 1) % m, 2 * m) for i in range(m)] + [(i, m + i, m + (i + 1) % m, (i + 1) % m) for i in range(m)] + [tuple(range(m, 2 * m))]), col, mat, w_torso)
    badge(1.08, GOLD, .014, 'metal'); badge(.84, red, .026, 'cloth')
    ch.add(join(rbox((0, -.392, .93), (.020, .014, .112), .005), rbox((0, -.392, .945), (.080, .014, .020), .005)), 'f4e3b2', 'metal', w_torso)
    # gorget, shoulders, arms
    ch.add(loft([(1.13, 0, 0, .20, .18), (1.145, 0, 0, .262, .222), (1.19, 0, 0, .222, .198), (1.25, 0, 0, .205, .19), (1.262, 0, 0, .17, .16)], n=14, seg=36), '93a1af', 'metal', w_torso); ch.add(ring_z(1.148, .258, .220, .014, .014), GOLD, 'metal', w_torso)
    sleeve(ch, [(.14, .09, .09), (.20, .112, .108), (.40, .100, .098), (.60, .088, .086), (.72, .07, .07)], red_d, folds=.03)
    for i, (x, r) in enumerate(((.245, .158), (.305, .146), (.360, .134))):
        def lame(u, v, x=x, r=r):
            a = (u - .5) * PI * 1.5; e = v * PI * .5 if i == 0 else PI * .22 + v * PI * .28; q = r * math.sin(e); return np.array([x + .052 - r * .85 * math.cos(e), q * math.sin(a), 1.107 + q * math.cos(a)])
        ch.add(shell(lame, 26, 9, .015), STEEL if i != 1 else '93a1af', 'metal', w_arm, both=True)
    a = np.linspace(-PI * .74, PI * .74, 24)
    ch.add(tube(np.stack([np.full(24, .297), .158 * np.sin(a), 1.107 + .158 * np.cos(a)], 1), .0095, seg=8, up=(1, 0, 0), resample=False), GOLD, 'metal', w_arm, both=True)
    ch.add(blob([ball((.455, .055, 1.107), (.070, .062, .072)), loft([(.52, 0, 1.107, .06, .06), (.535, 0, 1.107, .092, .090), (.60, 0, 1.107, .098, .094), (.70, 0, 1.107, .108, .104), (.735, 0, 1.107, .124, .118), (.745, 0, 1.107, .09, .09)], 'x', 14, 24)], .0125, 4, 900), STEEL, 'metal', w_arm, both=True)
    ch.add(ring_x(.733, .122, .011, .011), GOLD, 'metal', w_arm, both=True); hand(ch, '8794a2', 'metal')
    # helmet: open-faced, raised visor, crest
    C, R = (0, .02, 1.72), (.565, .535, .53)
    at = cap(ch, C, R, 24, -50, .78, 1.12, STEEL, 'metal', .032, k=.33)
    ch.add(rim(at, .017, 1.0, 110, grow=-.012), GOLD, 'metal', HEAD)
    ch.add(tube([at(0, t, .012) for t in np.linspace(.98, .0, 12)] + [at(PI, t, .012) for t in np.linspace(.05, .98, 16)], .034, n=40, seg=10, flat=.75, up=np.array([[0, -math.cos(x), math.sin(x)] for x in np.linspace(.3, PI + .2, 40)])), '93a1af', 'metal', HEAD)
    def visor(u, v, off=0.):
        a = (u - .5) * 2.75; e = 52 - 36 * v; p = dome(a, e + 6 * abs(u - .5) * 2, C, (R[0] + .045 + off, R[1] + .055 + .075 * math.sin(v * PI) * math.cos(a * .9) ** 2 + off, R[2] + .045 + off), .5); return p
    ch.add(shell(visor, 45, 12, .024), 'b7c3ce', 'metal', HEAD)
    for v in (0, 1): ch.add(tube(np.array([visor(u, v, -.010) for u in np.linspace(0, 1, 40)]), .015, seg=8, up=(0, -1, 0), resample=False), GOLD, 'metal', HEAD)
    for u in (.29, .36, .43, .5, .57, .64, .71): ch.add(tube(np.array([visor(u, v, .003) for v in np.linspace(.28, .74, 7)]), .0125, seg=8, flat=.5, up=(0, -1, .3), resample=False), '1f262e', 'cloth', HEAD)
    for u in (0, 1):  # visor hinges
        p = visor(u, .62); s = 1 if p[0] > 0 else -1; ch.add(ball(p + (s * -.006, .02, 0), (.030, .062, .062)), GOLD, 'metal', HEAD); ch.add(ball(p + (s * .020, .018, 0), (.014, .028, .028)), STEEL_D, 'metal', HEAD)
    plume = [lock([(x * .3, -.07 + i * .03, 2.20), (x, -.12 + i * .095, 2.36 + .03 * math.sin(i)), (x * 1.6, .10 + i * .105, 2.44 - i * .035), (x * 1.4, .27 + i * .085, 2.34 - i * .085)], .070, .8, (1, 0, 0), n=10, seg=8) for i in range(6) for x in (-.032, .032)]
    ch.add(blob(plume, .0165, 2, 1500), two_tone(red_d, 'e02f3c', 1.95, 2.40), 'cloth', HEAD); ch.add(ball((0, .0, 2.250), (.062, .100, .045)), GOLD, 'metal', HEAD)
    cape(ch, red, red_d, GOLD); return ch


# ---------------------------------------------------------------- Barbarian
def barbarian():
    ch = Character('Barbarian'); bear, bear_l, grey, grey_l, blue, cream = '5b4236', '7a5b48', '9a938b', 'c4bdb3', '33618f', 'cdb995'
    head(ch, 'e59f7b', 1.04, nose=(.074, .070, .062)); face(ch, '4f7f9b', '8a837b', ((.080, 1.775), (.17, 1.812), (.315, 1.79)), .030, None)
    legs(ch, '4c4038', '6d4a35', top=.225, fat=1.05)
    P, o, d = ellipse_frame(13, .270, .120, .124, .171, .004); fur_band(ch, P, o, d, cream, .085, .030, w_leg, '8f7a5c', both=True)
    for z in (.10, .15): ch.add(ring_z(z, .108, .114, .013, .010, .171, .016, 22), LEATHER_D, 'leather', w_leg, both=True)
    ch.add(loft([(.36, 0, 0, .30, .27), (.375, 0, 0, .372, .335), (.48, 0, 0, .378, .338), (.66, 0, 0, .362, .315), (.84, 0, -.005, .378, .320), (1.0, 0, 0, .355, .295), (1.12, 0, .005, .285, .232), (1.20, 0, .01, .20, .175), (1.24, 0, .01, .15, .14)], n=30, seg=48, ripple=lambda t, a: .012 * np.sin(a * 9 + 1) * float(smooth(.8, .4, t))), two_tone('264a70', blue, .4, 1.0), 'cloth', w_skirt)
    P, o, d = ellipse_frame(26, .425, .368, .328); fur_band(ch, P, o, d, cream, .080, .034, w_skirt, '8f7a5c', 2)
    # wide belt with a bear-paw medallion
    ch.add(loft([(.505, 0, 0, .36, .32), (.515, 0, 0, .388, .345), (.60, 0, 0, .386, .342), (.695, 0, 0, .380, .335), (.705, 0, 0, .35, .31)], n=12, seg=44), LEATHER, 'leather', w_torso)
    for z in (.520, .690): ch.add(ring_z(z, .388, .343, .012, .012), LEATHER_L, 'leather', w_torso)
    for a in (-2.55, -2.2, -.94, -.59): ch.add(ball((.388 * math.cos(a), .345 * math.sin(a), .605), .024, seg=12, rings=8), GOLD, 'metal', w_torso)
    ch.add(rot_disc(.098, .032, (0, -.352, .605)), IRON, 'metal', w_torso); ch.add(disc_ring(.090, .013, (0, -.372, .605)), GOLD, 'metal', w_torso)
    ch.add(ball((0, -.374, .590), (.036, .015, .030)), GOLD, 'metal', w_torso)
    for x, z in ((-.045, .625), (-.016, .645), (.016, .645), (.045, .625)): ch.add(ball((x, -.374, z), (.0125, .012, .016), seg=10, rings=6), GOLD, 'metal', w_torso)
    strap(ch, (.27, 1.13), (-.33, .70), .378, .320, LEATHER_D, .046, stud=GOLD)
    # arms: short sleeves, bare forearms, laced bracers
    sleeve(ch, [(.13, .10, .10), (.20, .136, .130), (.30, .142, .136), (.385, .136, .130), (.392, .10, .10)], blue)
    a = np.linspace(0, 2 * PI, 12, endpoint=False); fur_band(ch, np.stack([0 * a + .37, .134 * np.cos(a), 1.107 + .130 * np.sin(a)], 1), np.stack([0 * a, np.cos(a), np.sin(a)], 1), np.tile((1., 0, 0), (12, 1)), cream, .062, .030, w_arm, '8f7a5c', 3, True)
    ch.add(loft([(.34, 0, 1.107, .08, .08), (.40, 0, 1.107, .100, .102), (.50, 0, 1.107, .090, .088), (.60, 0, 1.107, .098, .096), (.72, 0, 1.107, .078, .075), (.78, 0, 1.107, .06, .055)], 'x', 18, 22), 'e59f7b', 'skin', w_arm, both=True)
    ch.add(loft([(.565, 0, 1.107, .09, .09), (.572, 0, 1.107, .112, .110), (.65, 0, 1.107, .106, .102), (.735, 0, 1.107, .096, .092), (.742, 0, 1.107, .07, .07)], 'x', 12, 24), LEATHER, 'leather', w_arm, both=True)
    for x, r in ((.580, .112), (.728, .098)): ch.add(ring_x(x, r, .012, .011), LEATHER_L, 'leather', w_arm, both=True)
    ch.add(ring_x(.655, .107, .016, .010), IRON, 'metal', w_arm, both=True); hand(ch, 'e59f7b', 'skin')
    # beard, moustache and braids
    B = []
    for i, x in enumerate(np.linspace(-.40, .40, 13)):
        y = -.455 * math.sqrt(max(0, 1 - (x / .50) ** 2)); L = .30 - .42 * x * x * 2.2
        for q in (0, 1): B.append(lock([(x * 1.0, y + .035 + q * .04, 1.475 - .03 * q + .22 * x * x), (x * .97, y - .055 + q * .04, 1.36), (x * .80, y - .035 + q * .04, 1.44 - L - .02 * (i % 2))], .068, .75, (x, -1, 0), n=8, seg=8))
    for s in (1, -1): B += [lock([(s * .455, -.13, 1.66), (s * .468, -.16, 1.53), (s * .40, -.26, 1.36)], .058, .7, (s, -.3, 0), n=8), lock([(s * .44, -.21, 1.60), (s * .42, -.27, 1.46), (s * .33, -.36, 1.30)], .062, .7, (s, -.6, 0), n=8)]
    ch.add(blob(B, .0155, 2, 2300), two_tone(grey_l, grey, 1.18, 1.52), 'cloth', HEAD)
    for s in (1, -1): ch.add(blob([lock([(s * .010, -.500, 1.490), (s * .11, -.520, 1.475), (s * .22, -.465, 1.415), (s * .285, -.42, 1.440)], .046, .8, (0, -1, 0), n=12), lock([(s * .02, -.505, 1.475), (s * .10, -.515, 1.445), (s * .19, -.475, 1.375)], .036, .8, (0, -1, 0), n=9)], .011, 2, 420), grey_l, 'cloth', HEAD)
    for s in (1, -1):
        for i in range(4): ch.add(ball((s * (.165 - .008 * i), -.415 + .006 * i, 1.225 - .050 * i), (.040 - .003 * i, .036 - .003 * i, .036), seg=12, rings=8), grey_l if i % 2 else grey, 'cloth', HEAD)
        ch.add(ring_z(1.052, .026, .026, .015, .010, s * .135, -.395, 14), GOLD, 'metal', HEAD); ch.add(lock([(s * .135, -.395, 1.055), (s * .135, -.395, 1.025), (s * .134, -.395, .985)], .026, .9, (0, -1, 0), n=6), grey_l, 'cloth', HEAD)
    # bear pelt hood
    C, R = (0, .03, 1.75), (.575, .545, .54)
    at = cap(ch, C, R, 14, -62, .80, 1.25, two_tone(bear, bear_l, 1.4, 2.2), 'cloth', .04, k=.3)
    ch.add(rim(at, .030, .8, 90, grow=-.014), '46322a', 'cloth', HEAD); A = np.linspace(-.80, .80, 13); P = np.array([at(a, .985) for a in A]); O = np.array([[math.sin(a), -math.cos(a), .15] for a in A]); fur_band(ch, P, O, np.tile((0, 0, -1.), (13, 1)), bear, .080, .040, HEAD, '46322a', 4)
    snout = blob([ball((0, -.50, 2.06), (.215, .20, .150)), ball((0, -.635, 2.045), (.140, .115, .100)), ball((.15, -.47, 2.145), (.095, .08, .06)), ball((-.15, -.47, 2.145), (.095, .08, .06))], .017, 5, 1000)
    lo, hi = rgb(bear_l), rgb('a9856a'); ch.add(snout, lambda p: lo + (hi - lo) * smooth(-.50, -.66, p[:, 1])[:, None], 'cloth', HEAD)
    ch.add(blob([ball((0, -.742, 2.090), (.056, .036, .038)), ball((0, -.738, 2.065), (.030, .030, .036))], .009, 3, 260), '1d1614', 'eye', HEAD)
    for s in (1, -1):
        ch.add(ball((s * .205, -.545, 2.190), (.040, .034, .046), seg=14), '17100f', 'eye', HEAD); ch.add(ball((s * .195, -.574, 2.208), .011, seg=8, rings=6), 'ffffff', 'eye', HEAD)
        ch.add(blob([ball((s * .375, .02, 2.225), (.140, .070, .140), seg=28, rings=18)], .015, 3, 900), bear, 'cloth', HEAD); ch.add(ball((s * .378, -.042, 2.225), (.090, .030, .090), seg=22, rings=12), 'b98a72', 'cloth', HEAD)
        ch.add(lock([(s * .115, -.655, 1.985), (s * .118, -.668, 1.945), (s * .112, -.660, 1.890)], .026, 1, (0, -1, 0), n=7), 'f3ead6', 'eye', HEAD)
    # paws tied over the chest, pelt down the back
    for s in (1, -1): ch.add(blob([tube([(s * .285, .02, 1.225), (s * .255, -.19, 1.165), (s * .200, -.315, 1.02)], [.085, .075, .062], n=10, seg=12), ball((s * .195, -.335, .985), (.078, .055, .070))], .014, 4, 520), bear, 'cloth', w_torso)
    for s in (1, -1):
        for x in (-.042, 0, .042): ch.add(lock([(s * .195 + x, -.375, .955), (s * .195 + x, -.392, .925), (s * .195 + x, -.384, .895)], .0135, 1, (0, -1, 0), n=5, seg=6), 'f3ead6', 'eye', w_torso)
    cape(ch, bear, '3f2d25', None, .45, .16); A = np.linspace(-.92, .92, 15); P = np.array([[a * .45, .395 - .14 * abs(a) ** 2.4, .185] for a in A]); fur_band(ch, P, np.tile((0, 1., 0), (15, 1)), np.tile((0, 0, -1.), (15, 1)), bear, .095, .036, w_cape, '46322a', 5)
    return ch


def rot_disc(r, h, c): v, f = loft([(-h / 2, 0, 0, r * .9, r * .9), (-h * .4, 0, 0, r, r), (h * .3, 0, 0, r, r), (h / 2, 0, 0, r * .88, r * .88)], n=8, seg=28); return rot(v, (90, 0, 0)) + np.array(c), f
def disc_ring(r, w, c): a = np.linspace(0, 2 * PI, 28, endpoint=False); return tube(np.stack([c[0] + r * np.cos(a), 0 * a + c[1], c[2] + r * np.sin(a)], 1), w, seg=8, up=(0, -1, 0), closed=True)


def strap(ch, a, b, rx, ry, col, w=.04, stud=None, n=26, back=True):
    """Diagonal strap across the chest, wrapped around an elliptical torso."""
    for side in ((-1, 1) if back else (-1,)):
        P, U = [], []
        for t in np.linspace(0, 1, n):
            x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t; k = 1.045 * (1 - .34 * float(smooth(.94, 1.17, z))); q = min(.995, abs(x) / (rx * k)); y = side * ry * k * (1 if side < 0 else .94) * math.sqrt(1 - q * q); P.append((x, y, z)); U.append((x / rx ** 2, y / ry ** 2, 0))
        U = np.array(U); U /= np.linalg.norm(U, axis=1, keepdims=True); ch.add(tube(np.array(P), w, seg=8, flat=.30, up=U, resample=False), col, 'leather', w_torso)
        if stud and side == -1:
            for i in range(4, n - 3, 5): ch.add(ball(np.array(P[i]) + U[i] * .013, .013, seg=8, rings=6), stud, 'metal', w_torso)


# ---------------------------------------------------------------- Mage
def mage():
    ch = Character('Mage'); vio, vio_d, vio_l, hair = '5a479c', '3a2c6e', '7a67c0', '2c2127'
    head(ch, 'eba985', .95); face(ch, '6a4aa6', hair, ((.085, 1.780), (.18, 1.822), (.31, 1.812)), .024, ((-.06, 1.424), (0, 1.420), (.06, 1.424)))
    legs(ch, '2f2748', LEATHER, top=.25, cuff=LEATHER_L)
    # robe with a split, gold-hemmed skirt over a dark under-robe
    ch.add(loft([(.29, 0, 0, .28, .25), (.30, 0, 0, .352, .32), (.42, 0, 0, .345, .31), (.62, 0, 0, .30, .27)], n=12, seg=40, ripple=lambda t, a: .02 * np.sin(a * 11)), vio_d, 'cloth', w_skirt)
    def robe(u, v):
        a = -PI / 2 + .20 * v ** 1.3 + u * (2 * PI - .40 * v ** 1.3); z = .66 - .325 * v; s = v ** 1.25; f = 1 + .040 * math.sin(a * 9 + .6) * v; return np.array([(.325 + .105 * s) * f * math.cos(a), (.285 + .105 * s) * f * math.sin(a), z])
    ch.add(shell(robe, 90, 12, .020), two_tone(vio_d, vio, .3, .62), 'cloth', w_skirt)
    edge = [robe(0, v) for v in np.linspace(.12, 1, 9)] + [robe(u, 1) for u in np.linspace(0, 1, 90)[1:-1]] + [robe(1, v) for v in np.linspace(1, .12, 9)]
    ch.add(tube(np.array(edge), .017, seg=8, up=(0, 0, 1), resample=False), GOLD, 'metal', w_skirt)
    ch.add(loft([(.56, 0, 0, .29, .25), (.60, 0, 0, .325, .285), (.75, 0, 0, .325, .285), (.92, 0, -.004, .335, .285), (1.05, 0, 0, .30, .25), (1.15, 0, .005, .235, .20), (1.22, 0, .01, .16, .15)], n=22, seg=44), two_tone(vio, vio_l, .6, 1.2), 'cloth', w_torso)
    ch.add(tube([(0, -.292, .66), (0, -.296, .80), (0, -.292, .93), (0, -.262, 1.05), (0, -.215, 1.13)], .034, n=16, seg=8, flat=.35, up=(0, -1, 0)), vio_d, 'cloth', w_torso)
    for z, y in ((.76, -.310), (.86, -.311), (.955, -.300)): ch.add(ball((0, y, z), (.021, .013, .021), seg=12, rings=8), GOLD, 'metal', w_torso)
    belt(ch, .640, .333, .292, LEATHER, .044, GOLD, gem='48d0c4')
    # spellbook and potion on the belt
    b = lambda g: tuple_rot(g, 38, (.235, -.262, .555)); ch.add(b(rbox((0, 0, 0), (.150, .060, .190), .012)), '1f7a78', 'leather', w_torso); ch.add(b(rbox((.008, 0, 0), (.146, .044, .176), .004)), 'efe3c4', 'cloth', w_torso)
    ch.add(b(join(*[rbox((x, -.032, z), (.034, .012, .034), .005) for x in (-.06, .06) for z in (-.08, .08)], rbox((.0, -.033, 0), (.05, .012, .05), .008, (0, 45, 0)))), GOLD, 'metal', w_torso); ch.add(b(rbox((0, -.002, .11), (.05, .03, .08), .01)), LEATHER_D, 'leather', w_torso)
    ch.add(ball((-.262, -.262, .545), (.052, .052, .056)), 'd1468f', 'eye', w_torso); ch.add(loft([(.585, -.262, -.262, .022, .022), (.63, -.262, -.262, .020, .020), (.634, -.262, -.262, .028, .028), (.650, -.262, -.262, .026, .026)], n=8, seg=14), 'b98a5a', 'leather', w_torso); ch.add(ring_z(.592, .026, .026, .008, .008, -.262, -.262, 14), GOLD, 'metal', w_torso)
    # wide sleeves with turned cuffs
    sleeve(ch, [(.13, .09, .09), (.20, .118, .114), (.36, .108, .106), (.52, .112, .110), (.66, .138, .134), (.735, .152, .148), (.742, .125, .12)], two_tone(vio, vio_l, 1.0, 1.2), folds=.03, n=26); ch.add(ring_x(.728, .152, .024, .013), GOLD, 'metal', w_arm, both=True)
    ch.add(loft([(.66, 0, 1.107, .06, .06), (.70, 0, 1.107, .085, .083), (.752, 0, 1.107, .078, .074), (.762, 0, 1.107, .05, .05)], 'x', 8, 20), vio_d, 'cloth', w_arm, both=True); hand(ch, 'eba985', 'skin')
    # shoulder mantle and standing collar
    def mantle(u, v): a = u * 2 * PI; f = 1 + .02 * math.sin(a * 10) * v; return np.array([(.185 + .175 * v ** .8) * f * math.cos(a), .01 + (.165 + .140 * v ** .8) * f * math.sin(a), 1.235 - .165 * v ** 1.5 - .035 * v * (-math.sin(a)) ** 3 * (math.sin(a) < 0)])
    def w_mantle(p):
        out = w_torso(p); k = .55 * smooth(.20, .36, np.abs(p[:, 0])); l = p[:, 0] > 0; out = {b: x * (1 - k) for b, x in out.items()}; out['upperarm.l'], out['upperarm.r'] = k * l, k * ~l; return out
    ch.add(shell(mantle, 72, 9, .022, closed_u=True), '7b2457', 'cloth', w_mantle); ch.add(tube(np.array([mantle(u, 1) for u in np.linspace(0, 1, 72, endpoint=False)]), .014, seg=8, up=(0, 0, 1), closed=True), GOLD, 'metal', w_mantle)
    ch.add(blob([ball((0, -.315, 1.095), (.046, .026, .046))], .009, 2, 260), GOLD, 'metal', w_torso); ch.add(ball((0, -.337, 1.095), (.028, .018, .028), seg=14), '48d0c4', 'eye', w_torso)
    # hair and a neat goatee
    H = []
    for s in (1, -1):
        for i in range(7):
            a = 1.02 + i * .33; x, y = .515 * math.sin(a), -.475 * math.cos(a) + .02; H.append(lock([(s * x * .97, y, 1.95), (s * x * 1.03, y * 1.02, 1.68), (s * x * 1.02, y * 1.03 + .01, 1.45), (s * x * .92, y * .98, 1.31 - .03 * (i % 2))], .098, .55, (s * x, y, 0), n=10))
    H.append(cap_geo((0, .04, 1.72), (.515, .485, .46), 34, -38, .85, 1.25)); ch.add(blob(H, .017, 2, 2300), two_tone('1c1519', '40303a', 1.3, 1.9), 'cloth', HEAD)
    ch.add(blob([lock([(x, -.425, 1.345), (x * .8, -.440, 1.285), (x * .2, -.420, 1.185 + abs(x) * .5)], .042, .8, (0, -1, 0), n=8) for x in (-.055, 0, .055)], .011, 2, 420), hair, 'cloth', HEAD)
    for s in (1, -1): ch.add(lock([(s * .008, -.485, 1.478), (s * .06, -.488, 1.468), (s * .125, -.455, 1.430)], .019, .8, (0, -1, 0), n=9), hair, 'cloth', HEAD)
    # hat: drooping brim and a creased, bent point
    def brim(u, v):
        a = u * 2 * PI; r = .50 + .47 * v; x, y = r * math.cos(a), r * .97 * math.sin(a); return np.array([x, y + .02, 1.955 - .02 * v - .085 * v * v + .040 * v * v * math.sin(2 * a + .6) + .030 * v * math.cos(3 * a) + .085 * v * v * max(0, -math.sin(a)) ** 1.5 - .10 * v * v * (y > 0) * math.sin(a) ** 2])
    ch.add(shell(brim, 84, 12, .030, closed_u=True), two_tone(vio_d, vio, 1.80, 1.98), 'cloth', HEAD); ch.add(tube(np.array([brim(u, 1) for u in np.linspace(0, 1, 84, endpoint=False)]) + (0, 0, -.012), .021, seg=8, up=(0, 0, 1), closed=True), GOLD, 'metal', HEAD)
    spine = catmull([(0, .02, 1.93), (0, .02, 2.06), (0, .03, 2.24), (.02, .06, 2.42), (.08, .13, 2.57), (.19, .20, 2.65), (.30, .24, 2.63)], 34); rad = np.interp(np.linspace(0, 1, 34), [0, .16, .34, .5, .66, .83, 1], [.515, .455, .335, .235, .150, .080, .028]); T = np.gradient(spine, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    V, sg = [], 40
    for i, (p, r, t) in enumerate(zip(spine, rad, T)):
        b = np.array([1., 0, 0]); b -= t * b.dot(t); b /= np.linalg.norm(b); q = np.cross(t, b); g = i / 33; r *= 1 + .040 * math.sin(g * 30) * float(smooth(.25, .5, g))
        for j in range(sg): a = 2 * PI * j / sg; V.append(p + r * (b * math.cos(a) + q * math.sin(a)) * (1 + .018 * math.sin(3 * a + g * 9)))
    ch.add((np.array(V + [spine[0], spine[-1] + T[-1] * .02]), grid_faces(34, sg) + [(34 * sg, (j + 1) % sg, j) for j in range(sg)] + [(34 * sg + 1, 33 * sg + j, 33 * sg + (j + 1) % sg) for j in range(sg)]), two_tone(vio, vio_l, 2.0, 2.65), 'cloth', HEAD)
    ch.add(loft([(1.965, 0, .02, .49, .49), (1.972, 0, .02, .522, .522), (2.03, 0, .02, .498, .498), (2.092, 0, .023, .462, .462), (2.098, 0, .023, .43, .43)], n=9, seg=48), 'd9782d', 'cloth', HEAD)
    for z, r in ((1.974, .522), (2.090, .465)): ch.add(ring_z(z, r, r, .010, .010, 0, .021, 48), GOLD, 'metal', HEAD)
    v, f = tube(np.array([np.array(o) for o in square(.080, .078)]), .0165, seg=8, up=(0, -1, 0), closed=True); ch.add((rot(v, (-17, 0, 0)) + np.array((0, -.488, 2.032)), f), GOLD, 'metal', HEAD); ch.add((rot(ball((0, 0, 0), (.044, .022, .044))[0], (-17, 0, 0)) + np.array((0, -.484, 2.032)), ball((0, 0, 0), 1)[1]), '48d0c4', 'eye', HEAD)
    ch.add(star(.055, .024), 'ffe08a', 'metal', HEAD); ch.parts[-1]['v'] = rot(ch.parts[-1]['v'], (-22, 0, 24)) + np.array((.115, -.315, 2.235)); ch.parts[-1]['n'] = rot(ch.parts[-1]['n'], (-22, 0, 24))
    cape(ch, '7b2457', '531539', GOLD, .47, .12, 1.225, out=.045); return ch


def square(x, z, n=7): o = [(-x, 0, -z), (-x, 0, z), (x, 0, z), (x, 0, -z)]; return [tuple(np.array(o[i]) * (1 - t) + np.array(o[(i + 1) % 4]) * t) for i in range(4) for t in np.linspace(0, 1, n, endpoint=False)]
def star(r, h): v = [(math.sin(i * PI / 5) * (r if i % 2 == 0 else r * .45), 0, math.cos(i * PI / 5) * (r if i % 2 == 0 else r * .45)) for i in range(10)] + [(0, -h, 0), (0, h, 0)]; return np.array(v), [(i, (i + 1) % 10, 10) for i in range(10)] + [((i + 1) % 10, i, 11) for i in range(10)]
def cap_geo(c, r, front, back, a0, a1, thick=.04, k=.4): return shell(lambda u, v: dome(u * 2 * PI, 89.5 + (front + (back - front) * float(smooth(a0, a1, abs((u * 2 * PI + PI) % (2 * PI) - PI))) - 89.5) * v, c, r, k), 56, 16, thick, closed_u=True, bevel=False)


# ---------------------------------------------------------------- Rogues
def rogue_body(ch, tunic, tunic_d, tunic_l, vest, skin):
    legs(ch, '5b3a29', LEATHER, top=.262, cuff=LEATHER_L)
    for z in (.10, .165): ch.add(ring_z(z, .108, .114, .012, .010, .171, .014, 22), LEATHER_D, 'leather', w_leg, both=True); ch.add(rbox((.171 + .108, .014, z), (.012, .034, .034), .005), GOLD, 'metal', w_leg, both=True)
    ch.add(loft([(.355, 0, 0, .28, .25), (.365, 0, 0, .375, .335), (.45, 0, 0, .362, .322), (.60, 0, 0, .322, .282), (.70, 0, 0, .312, .272), (.90, 0, -.004, .325, .275), (1.05, 0, 0, .295, .242), (1.15, 0, .005, .235, .20), (1.22, 0, .01, .15, .14)], n=30, seg=56, ripple=lambda t, a: .030 * np.sin(a * 10 + .5) * float(smooth(.62, .36, t))), two_tone(tunic_d, tunic, .4, 1.0), 'cloth', w_skirt)
    a = np.linspace(0, 2 * PI, 80, endpoint=False); q = 1 + .030 * np.sin(a * 10 + .5) * float(smooth(.62, .36, .372)); ch.add(tube(np.stack([.377 * q * np.cos(a), .337 * q * np.sin(a), 0 * a + .372], 1), .0135, seg=6, up=(0, 0, 1), closed=True), tunic_l, 'cloth', w_skirt, detail=.6)
    # leather jerkin, laced at the front
    def vest_fn(u, v):
        a = -PI / 2 + .17 + u * (2 * PI - .34); z = 1.10 - .425 * v; rx, ry = np.interp(z, [.66, .90, 1.05, 1.12], [.332, .343, .313, .272]), np.interp(z, [.66, .90, 1.05, 1.12], [.292, .295, .262, .226]); arm = math.exp(-((abs(math.cos(a)) - 1) / .12) ** 2) * .5; return np.array([rx * math.cos(a), ry * math.sin(a), z - .12 * arm * (1 - v) ** 2 * 1.2])
    ch.add(shell(vest_fn, 64, 12, .020), vest, 'leather', w_torso)
    e = [vest_fn(0, v) for v in np.linspace(1, 0, 10)] + [vest_fn(u, 0) for u in np.linspace(0, 1, 50)[1:-1]] + [vest_fn(1, v) for v in np.linspace(0, 1, 10)]; ch.add(tube(np.array(e), .0115, seg=6, up=(0, 0, 1), resample=False), LEATHER_L, 'leather', w_torso)
    for i, z in enumerate((.76, .83, .90, .97)): y = -np.interp(z, [.66, .90, 1.05], [.300, .303, .268]); ch.add(join(*[tube([(s * -.066, y + .004, z - .022), (0, y - .012, z), (s * .066, y + .004, z + .022)], .0075, n=7, seg=6) for s in (1, -1)]), 'd8c49a', 'leather', w_torso)
    belt(ch, .640, .342, .302, LEATHER, .042); pouch(ch, .262, -.225, .575, LEATHER, 48); pouch(ch, -.285, -.190, .580, LEATHER, -58, .85)
    strap(ch, (.265, 1.115), (-.325, .70), .343, .295, LEATHER_D, .034, GOLD)
    sleeve(ch, [(.13, .09, .09), (.20, .122, .118), (.32, .120, .116), (.46, .102, .100), (.60, .096, .094), (.70, .07, .07)], two_tone(tunic_d, tunic, 1.0, 1.18), folds=.035, n=26)
    ch.add(loft([(.535, 0, 1.107, .08, .08), (.542, 0, 1.107, .112, .109), (.62, 0, 1.107, .104, .101), (.735, 0, 1.107, .090, .086), (.75, 0, 1.107, .06, .06)], 'x', 12, 24), LEATHER, 'leather', w_arm, both=True); ch.add(ring_x(.550, .112, .012, .011), LEATHER_L, 'leather', w_arm, both=True)
    for x in (.605, .675): ch.add(ring_x(x, .106 - (x - .605) * .13, .012, .009), LEATHER_D, 'leather', w_arm, both=True)
    hand(ch, LEATHER, 'leather')


def scarf(ch, col, col_d, tail=True):
    g = [ring_z(1.185, .225, .200, .058, .050, 0, .0, 36, wave=lambda a: .014 * np.sin(3 * a) - .012 * np.sin(a) * -1), ring_z(1.245, .205, .190, .046, .042, 0, .0, 36, wave=lambda a: .012 * np.cos(2 * a + 1))]
    def drape(u, v): a = (u - .5) * 2; x = a * .205 * (1 - v ** 1.2 * .92); y = -.262 - .075 * smooth(0, .5, v) + .10 * abs(a) ** 2 * (1 - v) - .012 * math.sin(a * 7) * (1 - v); return np.array([x, y + .012 * v, 1.175 - .215 * v - .02 * (1 - abs(a)) * (1 - v)])
    ch.add(blob(g + [shell(drape, 21, 9, .03, bevel=False)], .0135, 3, 1500), two_tone(col_d, col, 1.0, 1.24), 'cloth', w_torso)


def rogue():
    ch = Character('Rogue'); g, gd, gl, hair, hair_l = '2f8f62', '1d5f4a', '6cc48d', '8a3f22', 'b85f33'
    head(ch, 'f6b897', .93, nose=(.050, .055, .045)); face(ch, '3f8f5c', '7a361d', ((.105, 1.795), (.19, 1.828), (.285, 1.800)), .018, ((-.07, 1.425), (.0, 1.408), (.085, 1.434)))
    rogue_body(ch, g, gd, gl, '7a4a31', 'f6b897'); scarf(ch, '56b97c', '2f8f62')
    # swept hair built from overlapping locks, tied back
    H = [cap_geo((0, .035, 1.73), (.525, .495, .475), 40, -30, .70, 1.20)]; part = np.array((-.13, -.36, 2.115))
    for i, (x, z, r) in enumerate(((-.27, 1.93, .085), (-.40, 1.80, .085), (-.50, 1.62, .080))): H.append(lock([part + (.02, .10 + .05 * i, .05), (part[0] + (x - part[0]) * .55, -.425 + .05 * i, 2.06 - .02 * i), (x, -.445 + .13 * i, z + .02), (x * 1.03, -.42 + .15 * i, z - .12)], r, .48, (x * .6, -1, .5), n=12))
    for i, (x, z, r) in enumerate(((.05, 1.955, .080), (.20, 1.90, .090), (.34, 1.83, .090), (.46, 1.70, .085), (.515, 1.55, .075))): H.append(lock([part + (.0, .06 + .05 * i, .05), (part[0] + (x - part[0]) * .5, -.430 + .045 * i, 2.08 - .012 * i), (x, -.460 + .065 * i, z + .05), (x * 1.04 + .02, -.445 + .085 * i, z - .07)], r, .48, (x * .6, -1, .5), n=12))
    for s in (1, -1): H.append(lock([(s * .40, -.12, 1.98), (s * .515, -.20, 1.70), (s * .515, -.235, 1.46), (s * .455, -.255, 1.30)], .058, .6, (s, -.4, 0), n=12)); H.append(lock([(s * .42, -.02, 1.96), (s * .53, -.08, 1.66), (s * .53, -.10, 1.44)], .055, .6, (s, -.2, 0), n=10))
    for a in np.linspace(-1.15, 1.15, 9): H.append(lock([(.30 * math.sin(a), .30 * math.cos(a) + .03, 2.12), (.50 * math.sin(a), .475 * math.cos(a) + .03, 1.93), (.535 * math.sin(a), .515 * math.cos(a) + .03, 1.68), (.50 * math.sin(a), .505 * math.cos(a) + .03, 1.48), (.42 * math.sin(a), .46 * math.cos(a), 1.33 - .03 * math.cos(a * 5))], .100, .5, (math.sin(a), math.cos(a), 0), n=10))
    a0, a1 = rgb(hair), rgb(hair_l)
    def hc(p): k = np.clip(np.exp(-((p[:, 2] - 1.99 + .10 * np.abs(p[:, 0])) / .07) ** 2) * .75 + .30 * smooth(1.35, 2.1, p[:, 2]) + .10 * np.sin(p[:, 0] * 46 + p[:, 1] * 30), 0, 1)[:, None]; return a0 + (a1 - a0) * k
    ch.add(blob(H, .0155, 1, 3300), hc, 'cloth', HEAD)
    tail = [lock([(x * .3, .47, 1.96), (x, .62, 2.00), (x * 1.6, .72, 1.84), (x * 1.5, .70, 1.62 - .5 * abs(x)), (x * .5, .64, 1.40)], .092, .8, (0, 1, 0), n=14) for x in (-.05, 0, .05)]
    ch.add(blob(tail, .0145, 1, 800), hc, 'cloth', HEAD); ch.add(ball((0, .570, 1.985), (.078, .036, .078)), g, 'cloth', HEAD)
    ch.add(ring_like((.548, -.01, 1.495), .030, .0085), GOLD, 'metal', HEAD); cape(ch, gd, '123f33', gl, .43, .14, 1.225, 'cloth'); return ch


def ring_like(c, r, w): a = np.linspace(0, 2 * PI, 18, endpoint=False); return tube(np.stack([0 * a + c[0], c[1] + r * np.cos(a), c[2] - r + r * np.sin(a)], 1), w, seg=6, up=(1, 0, 0), closed=True)


def rogue_hooded():
    ch = Character('Rogue_Hooded'); g, gd, gl = '1f7d45', '124f33', '58b36a'
    head(ch, 'e39f7c', 1.0, ears=False); face(ch, '8a6a2f', '4a2c1c', ((.085, 1.772), (.18, 1.812), (.30, 1.80)), .024, ((-.075, 1.412), (0, 1.408), (.075, 1.420)))
    rogue_body(ch, '3a4a3c', '273329', gl, '4e3427', 'e39f7c')
    # stubble comes from a darker jaw tint
    p0 = ch.parts[0]; k = smooth(1.50, 1.40, p0['v'][:, 2]) * smooth(-.05, -.25, p0['v'][:, 1]) * .32; p0['c'] = p0['c'] * (1 - k[:, None]) + rgb('6b4a3a') * k[:, None]
    H = []
    for i, (x0, x, z) in enumerate(((-.15, -.27, 1.835), (-.08, -.15, 1.865), (.0, -.03, 1.885), (.07, .10, 1.865), (.14, .24, 1.830))): H.append(lock([(x0, -.36, 1.99), ((x0 + x) / 2, -.440, 1.95), (x, -.468 + .35 * x * x, z), (x * 1.10 + .015, -.462 + .35 * x * x, z - .050)], .060, .45, (0, -1, .3), n=9))
    H.append(cap_geo((0, .03, 1.70), (.500, .462, .44), 36, 10, .9, 1.4)); ch.add(blob(H, .015, 1, 1000), two_tone('3a2116', '6a4028', 1.8, 2.1), 'cloth', HEAD)
    C, R = (0, .035, 1.70), (.585, .565, .575)
    def bump(p, a, t):
        back = max(0, -math.cos(a)); p = p.copy(); p[1] += .13 * back ** 2 * math.exp(-((t - .30) / .26) ** 2); p[2] += .075 * math.exp(-(t / .30) ** 2) + .012 * math.sin(a * 6) * t * back
        fr = max(0, math.cos(a)) ** 3; p[1] -= .075 * fr * t ** 3; p[2] += .035 * math.exp(-(a if a < PI else a - 2 * PI) ** 2 / .04) * t ** 4; return p
    at = cap(ch, C, R, 27, -56, .70, 1.10, two_tone(gd, g, 1.35, 2.0), 'cloth', .036, k=.42, nu=96, nv=26, bump=bump)
    ch.add(rim(at, .021, 1., 120, grow=-.014), gl, 'cloth', HEAD); ch.add(tube([at(0, t, .004) for t in np.linspace(.97, 0, 14)] + [at(PI, t, .004) for t in np.linspace(.04, .97, 18)], .010, n=48, seg=6, flat=.7, up=np.array([[0, -math.cos(x), math.sin(x)] for x in np.linspace(.3, PI + .2, 48)])), gl, 'cloth', HEAD)
    # shoulder cowl under the hood, with a leaf clasp
    def cowl(u, v): a = u * 2 * PI; f = 1 + .03 * math.sin(a * 9 + 1) * v; return np.array([(.225 + .150 * v ** .8) * f * math.cos(a), .015 + (.205 + .125 * v ** .8) * f * math.sin(a), 1.275 - .175 * v ** 1.4 - .055 * v * abs(math.sin(a)) ** 3 + .010 * math.sin(a * 5) * v])
    def w_cowl(p):
        out = w_torso(p); k = .55 * smooth(.22, .38, np.abs(p[:, 0])); l = p[:, 0] > 0; out = {b: x * (1 - k) for b, x in out.items()}; out['upperarm.l'], out['upperarm.r'] = k * l, k * ~l; return out
    ch.add(shell(cowl, 80, 10, .024, closed_u=True), two_tone(gd, g, 1.05, 1.26), 'cloth', w_cowl); ch.add(tube(np.array([cowl(u, 1) for u in np.linspace(0, 1, 80, endpoint=False)]), .014, seg=8, up=(0, 0, 1), closed=True), gl, 'cloth', w_cowl)
    leaf = [(0, .062), (.034, .022), (.030, -.026), (0, -.066), (-.030, -.026), (-.034, .022)]; c = catmull(np.array(leaf + leaf[:1]), 19)[:-1]; y0 = cowl(.75, .62)[1] - .012; v = [(x, y0, 1.150 + z) for x, z in c] + [(0, y0 - .024, 1.150), (0, y0 + .03, 1.150)]; ch.add((np.array(v), [(i, (i + 1) % 18, 18) for i in range(18)] + [((i + 1) % 18, i, 19) for i in range(18)]), GOLD, 'metal', w_torso)
    cape(ch, g, gd, gl, .47, .10, 1.21, 'cloth'); return ch


BUILDERS = {'Knight': knight, 'Barbarian': barbarian, 'Mage': mage, 'Rogue': rogue, 'Rogue_Hooded': rogue_hooded}
