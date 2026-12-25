from kit import *
from heads import hood, strand
O = {}
def hat(fn): O[fn.__name__] = fn; return fn
H = lambda p: p.bone('head')
def rim(prof, zone, seg=32, wave=None, wall=.022, depth=1.03, **k): return H(lathe(prof, zone, seg, depth=depth, wall=wall, wave=wave, **k))
def band(z, r, zone, tall=.08, t=.02, depth=1.03): return H(ring(z, r, t, zone, tall, 32, depth))
def dome(z0, r, h, zone, p=2.0, seg=28, wall=.0, wave=None): return H(lathe([(z0 + h * math.sin(a), r * max(.02, math.cos(a)) ** (2 / p)) for a in np.linspace(0, math.pi / 2, 9)], zone, seg, depth=1.03, wave=wave))
def turn(pieces, deg, ax='X', at=(0, 0, 1.9)): return [p.rot(ax, deg, at) for p in pieces]
def feather(at, zone, l=.4, w=.07, lean=30, yaw=0):
    n = 9; V, F = [], []
    for i in range(n): t = i / (n - 1); k = w * math.sin(min(1, t * 1.15 + .12) * math.pi) ** .7 if i < n - 1 else 0; b = .18 * t * t; V += [(-k, b, t * l), (0, b - .015, t * l), (k, b, t * l), (0, b + .015, t * l)]
    for i in range(n - 1):
        for q in range(4): F.append((i * 4 + q, i * 4 + (q + 1) % 4, i * 4 + 4 + (q + 1) % 4, i * 4 + 4 + q))
    return H(Piece(V, F, zone, sharp=40).rot('X', -lean).rot('Z', yaw).move(*at))
def horn(zone='linen'): return both(H(tube([(.46, 0, 1.98), (.62, -.02, 2.02), (.73, -.05, 2.15), (.75, -.08, 2.33)], [.095, .085, .06, .012], zone, 10))) + both(H(tube([(.45, 0, 1.978), (.52, 0, 1.99)], .108, 'steel', 10)))

@hat
def knighthelm(): return [kk('Knight', 'Helmet', {'*': 'steel'})]
@hat
def bear(): return [kk('Barbarian', 'Hat', {'71': 'fur', '70': 'dark', '22': 'white', '23': 'white', '20': 'black', '21': 'black'})]
@hat
def witch(): return [kk('Mage', 'Hat', {'12': 'main', '13': 'main', '50': 'trim', '51': 'trim', '30': 'steel', '31': 'steel'})]
@hat
def nemes():
    def zone_of(p):
        for i, f in enumerate(p.F): c = sum((p.V[k] for k in f), Vector()) / len(f); p.zone[i] = Z['gold' if int((c.z + .12 * abs(c.x)) * 13) % 2 else 'main']
        return p
    top = shell(lambda az, el: -.03 + (.1 + ear(az, el, .05)) * smooth(el - lerp(28, lerp(-20, -62, smooth(abs(az), 90, 130)), smooth(abs(az), 45, 85)), 0, 5), 'main', 48, 48, -68, 90)
    lap = [H(zone_of(Piece([(x, y, z) for z, x0, x1, y0 in rows for x, y in ((x0, y0), (x1, y0 + .1), (x1, y0 + .16), (x0, y0 + .06))], [(i * 4 + a, i * 4 + (a + 1) % 4, i * 4 + 4 + (a + 1) % 4, i * 4 + 4 + a)[::-1] for i in range(len(rows) - 1) for a in range(4)] + [(0, 1, 2, 3), tuple(k + 4 * (len(rows) - 1) for k in (3, 2, 1, 0))], 'main', sharp=40))) for rows in [[(z, .4 - .17 * t, .62 - .1 * t * t, -.2 - .2 * t) for t, z in ((t, 1.72 - .72 * t) for t in np.linspace(0, 1, 14))]]]
    lap = [q for p in lap for q in both(p)]; side = both(H(zone_of(Piece(*_wing(), 'main', sharp=50)))); tail = H(tube([(0, .52, 1.7), (0, .56, 1.45), (0, .5, 1.2), (0, .47, 1.0)], [.16, .12, .08, .06], 'gold', 10, flat=.6))
    cobra = [H(tube([(0, -.575, 1.93), (0, -.64, 2.0), (0, -.6, 2.08), (0, -.66, 2.17), (0, -.72, 2.17)], [.03, .045, .06, .05, .02], 'gold', 8)), *both(H(ball(.012, 'red', (.03, -.7, 2.185), 6, 4)))]
    n = 0
    for i, f in enumerate(top.F): c = sum((top.V[k] for k in f), Vector()) / 4; e = math.degrees(math.asin(max(-1, min(1, (c - HC).normalized().z)))); top.zone[i] = Z['gold' if int((e + 40) / 3.25 / 2 + .01) % 2 else 'main']
    return [top, *lap, *side, tail, H(tube([onhead(a, 29 - 40 * smooth(abs(a), 45, 85), .075) for a in range(-85, 86, 10)], .034, 'gold', 7)), *cobra]
def _wing(): # cloth flaring out behind the ears
    n = 14; V = []; F = []
    for i in range(n):
        t = i / (n - 1); z = 2.06 - 1.0 * t; o = .46 + .24 * math.sin(min(1, t * 1.25) * math.pi * .62) - .12 * t; V += [(.36, .12, z), (o, .02, z), (o, .1, z), (.36, .24, z)]
    for i in range(n - 1):
        for q in range(4): F.append((i * 4 + q, i * 4 + (q + 1) % 4, i * 4 + 4 + (q + 1) % 4, i * 4 + 4 + q)[::-1])
    return V, F + [(0, 1, 2, 3), tuple(k + 4 * (n - 1) for k in (3, 2, 1, 0))]
@hat
def jackal():
    skullp = shell(lambda az, el: -.03 + (.115 + ear(az, el, .05)) * max(smooth(el - lerp(20, -58, smooth(abs(az), 50, 72)), 0, 6), 0), 'main', 44, 26, -66, 90); snout = [H(tube([(0, -.5, 2.0), (0, -.72, 1.97), (0, -.9, 1.93), (0, -.98, 1.92)], [.2, .14, .095, .06], 'main', 10, flat=.85)), H(ball((.05, .035, .035), 'black', (0, -1.02, 1.945), 8, 6))]
    ears = both(H(Piece([(.1, .02, 2.12), (.33, .02, 2.02), (.3, -.12, 2.08), (.27, .0, 2.72)], [(0, 1, 3), (1, 2, 3), (2, 0, 3), (0, 2, 1)], 'main', sharp=20))) + both(H(Piece([(.17, -.075, 2.16), (.29, -.09, 2.12), (.268, -.03, 2.56)], [(0, 1, 2)], 'gold'))); eyes = both(H(tube([(.1, -.585, 2.07), (.17, -.56, 2.1), (.25, -.5, 2.09)], [.012, .034, .01], 'glow', 7)))
    trim = [H(tube([onhead(a, 24 - 78 * smooth(abs(a), 50, 72), .085) for a in range(-72, 73, 9)], .03, 'gold', 7)), *[H(ring(z, .50, .03, 'gold', .04, 28, 1.03, (75, 285))) for z in (1.42, 1.56)]]
    return [skullp, *snout, *ears, *eyes, *trim]
def _crown(z, r, h, n, zone, wave, t=.03):
    return H(lathe([(z, r), (z + h, r + .03)], zone, n * 6, depth=1.03, wall=t, wave=lambda a, zz, rr: (rr, zz + (wave(a) if zz > z + h * .5 else 0))))
@hat
def crown():
    n = 8; w = lambda a: .15 * (1 - abs(((a * n / 360) % 1) - .5) * 2) ** 1.2; r, z = .43, 1.98
    return [_crown(z, r, .1, n, 'gold', w), H(ring(z + .02, r + .005, .022, 'gold', .05, 36, 1.03)), H(ball((.42, .43, .2), 'main', (0, 0, 2.03), 20, 10, cut=lambda c: c.z > -.1)), *[H(ball(.032, 'gold', (math.sin(a) * (r + .03), -math.cos(a) * (r + .03) * 1.03, z + .265), 8, 6)) for a in [(k + .5) * 2 * math.pi / n for k in range(n)]], *[H(ball((.028, .02, .034), 'red' if k % 2 else 'blue', (0, -(r + .02) * 1.03, z + .055), 8, 5).rot('Z', k * 45)) for k in range(8)]]
@hat
def tiara():
    w = lambda a: .16 * math.exp(-(a / 13) ** 2) + .09 * math.exp(-((abs(a) - 32) / 9) ** 2) + .05 * math.exp(-((abs(a) - 56) / 8) ** 2); P0 = lambda a, up: onhead(a, 43 - .06 * abs(a) - 14 * smooth(abs(a), 55, 95), .055) + Vector((0, 0, up))
    strip = lambda up0, up1, zone, r: H(tube([P0(a, up1(a) if callable(up1) else up1) for a in range(-95, 96, 5)], r, zone, 6)); return [strip(0, 0, 'gold', .024), strip(0, lambda a: w(a if a <= 180 else a - 360), 'gold', .018), *[H(tube([P0(a, 0), P0(a, w(a))], .012, 'gold', 5)) for a in (-32, -10, 0, 10, 32, -56, 56)], H(ball((.032, .022, .04), 'trim', tuple(P0(0, .085)), 9, 6)), *[H(ball(.02, 'glass', tuple(P0(a, w(a) + .015)), 7, 5)) for a in (-56, -32, 0, 32, 56)]]
@hat
def greathelm():
    body = H(lathe([(1.2, .5), (1.3, .565), (1.55, .575), (1.82, .57), (1.98, .55), (2.14, .46), (2.24, .3), (2.28, .05)], 'steel', 30, depth=1.05)); f = lambda x, z, o: Vector((x, -.602 * math.sqrt(max(0, 1 - (x / .6) ** 2)) - o, z))
    slit = [H(plate([(s * .05, 1.665), (s * .36, 1.68), (s * .36, 1.735), (s * .05, 1.72)], 'black', .0, .012, fn=f)) for s in (-1, 1)]; holes = [H(plate([(x - .013, z - .013), (x + .013, z - .013), (x + .013, z + .013), (x - .013, z + .013)], 'black', .0, .01, fn=f)) for x in (.1, .16, .22) for z in (1.38, 1.44, 1.5)]
    return [body, *slit, *holes, *[p.mirror() for p in holes], H(plate([(-.03, 1.24), (.03, 1.24), (.03, 2.0), (-.03, 2.0)], 'gold', .006, .022, fn=f)), H(plate([(-.42, 1.77), (.42, 1.77), (.42, 1.815), (-.42, 1.815)], 'gold', .006, .022, fn=f)), H(ring(1.24, .53, .022, 'gold', .05, 30, 1.05)), H(tube([(0, -.3, 2.24), (0, -.1, 2.42), (0, .2, 2.46), (0, .5, 2.34), (0, .72, 2.1)], [.05, .11, .13, .11, .03], 'main', 9, flat=1)), H(ball((.06, .1, .05), 'gold', (0, -.2, 2.27), 8, 6))]
@hat
def plaguehat(): return turn([rim([(1.98, .4), (1.95, .6), (1.965, .84), (1.99, .85)], 'main', 34, lambda a, z, r: (r, z + .05 * smooth(r, .5, .85) * math.cos(math.radians(a) * 2)), .02), H(lathe([(1.94, .5), (2.1, .49), (2.26, .46), (2.31, .4), (2.325, .05)], 'main', 28, depth=1.03)), band(2.02, .495, 'trim', .09), H(box((.13, .025, .11), 'steel', (0, -.535, 2.02), .01))], -3)
@hat
def tophat(): return turn([rim([(1.96, .44), (1.945, .6), (1.965, .7), (1.99, .71)], 'main', 32, lambda a, z, r: (r, z + .06 * smooth(r, .5, .7) * abs(math.sin(math.radians(a)))), .022), H(lathe([(1.94, .49), (2.1, .475), (2.35, .47), (2.6, .505), (2.625, .48), (2.625, .02)], 'main', 28, depth=1.03)), band(2.03, .483, 'trim', .11)], -4)
@hat
def fedora():
    c = H(lathe([(1.92, .5), (2.08, .49), (2.24, .45), (2.33, .36), (2.35, .2), (2.33, .02)], 'main', 30, depth=1.08)); c.bend(lambda v: Vector((v.x * (1 - .16 * smooth(-v.y, .1, .45) * smooth(v.z, 2.05, 2.3)), v.y, v.z - .1 * math.exp(-(v.x / .1) ** 2) * smooth(v.z, 2.2, 2.34))))
    return turn([rim([(1.95, .42), (1.93, .56), (1.95, .71), (1.975, .72)], 'main', 34, lambda a, z, r: (r, z + smooth(r, .5, .72) * (.05 * abs(math.sin(math.radians(a))) - .055 * max(0, math.cos(math.radians(a))) + .05 * max(0, -math.cos(math.radians(a))))), .02, 1.06), c, band(2.0, .492, 'second', .085, depth=1.08), feather((.47, -.12, 2.0), 'trim', .22, .035, 10, 60)], -5)
@hat
def deerstalker():
    d = dome(1.86, .54, .42, 'main', 2.3); seams = [H(tube([Vector((math.sin(a) * .545 * math.cos(b), -math.cos(a) * .56 * math.cos(b), 1.86 + .425 * math.sin(b))) for b in np.linspace(.05, 1.5, 8)], .012, 'second', 5)) for a in np.linspace(0, 2 * math.pi, 7)[:-1]]
    peak = lambda s: H(lathe([(1.89, .5), (1.86, .62), (1.8, .75), (1.79, .76)], 'main', 14, (-52, 52), depth=1.06, wall=.022, wave=lambda a, z, r: (.5 + (r - .5) * math.cos(math.radians(a) * 1.5), z))).rot('Z', 0 if s else 180)
    flaps = both(H(box((.05, .27, .2), 'main', (.535, 0, 2.02), .02))); bow = both(H(ball((.08, .03, .045), 'trim', (.075, 0, 2.31), 9, 6))) + [H(ball(.032, 'trim', (0, 0, 2.31), 8, 6))]
    return turn([d, *seams, peak(1), peak(0), *flaps, *bow, band(1.89, .54, 'second', .05, .012)], -3)
@hat
def bonnet():
    fl = lambda at, zone, r=.075: [H(ball((r * .62, r * .62, r * .4), zone, (at[0] + math.cos(k * 1.2566) * r * .75, at[1], at[2] + math.sin(k * 1.2566) * r * .75), 7, 5)) for k in range(5)] + [H(ball(r * .42, 'gold', (at[0], at[1] - r * .3, at[2]), 7, 5))]
    return turn([rim([(1.97, .44), (1.95, .62), (1.98, .86), (2.0, .87)], 'second', 36, lambda a, z, r: (r + .012 * math.sin(math.radians(a) * 14) * smooth(r, .6, .86), z + .1 * smooth(r, .5, .86) * math.cos(math.radians(a + 40))), .02), dome(1.95, .49, .34, 'second', 2.4), band(2.0, .49, 'main', .1), *fl((.26, -.5, 2.06), 'main', .1), *fl((.42, -.36, 2.1), 'rose', .08), *fl((.1, -.56, 2.04), 'white', .07), *both(H(ball((.09, .03, .05), 'main', (.09, .54, 2.02), 8, 6))), *[H(tube([(s * .03, .53, 2.0), (s * .09, .62, 1.8), (s * .1, .6, 1.55)], [.03, .045, .03], 'main', 7, flat=.35)) for s in (-1, 1)], feather((.38, -.4, 2.08), 'white', .34, .05, 25, 60)], -7)
@hat
def starhat():
    cone = H(lathe([(1.93, .53), (2.05, .47), (2.3, .34), (2.6, .2), (2.85, .1), (3.02, .035), (3.05, .005)], 'main', 28, depth=1.03)); cone.bend(lambda v: Vector((v.x + .16 * smooth(v.z, 2.3, 3.05) ** 1.5, v.y + .34 * smooth(v.z, 2.2, 3.05) ** 1.6, v.z - .16 * smooth(v.z, 2.6, 3.05))))
    def star(az, z, r, s): pts = [(math.sin(k * math.pi / 5) * (s if k % 2 == 0 else s * .45), -.02, math.cos(k * math.pi / 5) * (s if k % 2 == 0 else s * .45)) for k in range(10)]; V = pts + [(x, .03, y) for x, _, y in pts]; return H(Piece(V, [tuple(range(10))] + [(i + 10, (i + 1) % 10 + 10, (i + 1) % 10, i) for i in range(10)], 'gold').flat().move(0, -r, z).rot('Z', az))
    st = [star(0, 2.27, .385, .075), star(70, 2.2, .42, .055), star(-62, 2.36, .325, .055), star(150, 2.2, .42, .07), star(-130, 2.3, .4, .055), star(28, 2.5, .24, .045)]
    return turn([rim([(1.96, .45), (1.93, .66), (1.92, .9), (1.94, .92)], 'main', 36, lambda a, z, r: (r, z + .07 * smooth(r, .5, .9) * math.sin(math.radians(a) * 3 + .6)), .022), rim([(1.915, .885), (1.945, .925)], 'gold', 36, lambda a, z, r: (r, z + .07 * math.sin(math.radians(a) * 3 + .6)), .02), cone, band(2.0, .505, 'second', .1), *st, H(ball(.05, 'glow', (.165, .335, 2.905), 9, 7))], -5)
@hat
def feathercap():
    d = dome(1.9, .53, .33, 'main', 2.2); d.bend(lambda v: Vector((v.x, v.y, v.z + .1 * smooth(v.y, -.1, .5) * smooth(v.z, 1.95, 2.2)))); up = H(lathe([(1.88, .53), (1.98, .6), (2.1, .615)], 'second', 32, depth=1.12, wall=.022, wave=lambda a, z, r: (r, z + (.12 * max(0, -math.cos(math.radians(a))) - .1 * max(0, math.cos(math.radians(a))) ** 2) * smooth(z, 1.9, 2.05))))
    up.bend(lambda v: Vector((v.x * (1 - .25 * smooth(-v.y, .3, .7)), v.y - .1 * smooth(-v.y, .3, .7), v.z))); return turn([d, up, feather((.5, .02, 1.98), 'trim', .52, .06, 45, 12)], -3)
@hat
def horned(): return [dome(1.84, .555, .46, 'steel', 2.3), H(ring(1.87, .55, .035, 'gold', .1, 32, 1.03)), H(tube([Vector((0, -math.cos(b) * .585, 1.86 + .47 * math.sin(b))) for b in np.linspace(0, math.pi, 13)], .035, 'gold', 7)), *horn(), H(box((.075, .04, .2), 'gold', (0, -.595, 1.75), .012, .8)), *[H(ball(.022, 'steel', (0, -.61, 1.87), 7, 5).rot('Z', a)) for a in range(25, 340, 30)]]
@hat
def kabuto():
    d = dome(1.86, .555, .44, 'main', 2.2); ribs = [H(tube([Vector((math.sin(a) * .56 * math.cos(b), -math.cos(a) * .577 * math.cos(b), 1.86 + .445 * math.sin(b))) for b in np.linspace(.05, 1.45, 7)], .012, 'trim', 5)) for a in np.linspace(0, 2 * math.pi, 13)[:-1]]
    neck = [H(lathe([(1.9 - i * .1, .55 + i * .055), (1.79 - i * .1, .62 + i * .055)], 'main', 28, (62, 298), depth=1.03, wall=.018)) for i in range(4)] + [H(lathe([(1.795 - i * .1, .622 + i * .055), (1.775 - i * .1, .632 + i * .055)], 'trim', 28, (62, 298), depth=1.03, wall=.016)) for i in range(4)]
    crest = both(H(tube([(.03, -.6, 2.02), (.16, -.63, 2.2), (.25, -.62, 2.42), (.24, -.6, 2.68)], [.03, .055, .045, .008], 'gold', 8, flat=.35))); ears = both(H(Piece([(.52, -.2, 1.86), (.66, -.16, 1.84), (.7, -.12, 2.02), (.56, -.18, 2.04), (.53, -.23, 1.86), (.67, -.19, 1.84), (.71, -.15, 2.02), (.57, -.21, 2.04)], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], 'main')))
    peak = H(lathe([(1.92, .54), (1.86, .66), (1.85, .67)], 'main', 16, (-60, 60), depth=1.06, wall=.02, wave=lambda a, z, r: (.54 + (r - .54) * math.cos(math.radians(a) * 1.3), z))); return [d, *ribs, *neck, *crest, *ears, peak, H(ball((.07, .03, .07), 'gold', (0, -.6, 2.0), 12, 6)), H(ball((.05, .05, .06), 'gold', (0, 0, 2.31), 9, 6)), H(ring(1.88, .553, .025, 'trim', .05, 32, 1.03))]
@hat
def neonvisor(): return [H(tube([Vector((math.sin(a) * .565, .02, 1.72 + math.cos(a) * .56)) for a in np.linspace(-1.5, 1.5, 17)], .035, 'dark', 8, flat=1.6)), H(tube([Vector((math.sin(a) * .592, .02, 1.72 + math.cos(a) * .592)) for a in np.linspace(-1.1, 1.1, 13)], .012, 'glow', 6)), *both(H(lathe([(-.05, .12), (-.03, .16), (.03, .16), (.05, .12)], 'dark', 18, depth=1, cap=True).rot('Y', 90).move(.545, .0, 1.7))), *both(H(lathe([(.045, .115), (.06, .115), (.06, .085)], 'glow', 18, depth=1, wall=.01).rot('Y', 90).move(.55, .0, 1.7))), *both(H(tube([(.58, .0, 1.84), (.6, .02, 2.05), (.6, .04, 2.2)], [.02, .012, .01], 'steel', 6))), H(ball(.02, 'glow', (.6, .04, 2.21), 7, 5)), H(tube([(-.55, -.1, 1.62), (-.5, -.4, 1.47), (-.28, -.56, 1.42)], [.018, .016, .016], 'dark', 6)), H(ball(.035, 'dark', (-.25, -.57, 1.42), 8, 6))]
@hat
def gogglecap():
    d = dome(1.84, .545, .43, 'leather', 2.3); seam = [H(tube([Vector((math.sin(a) * .55 * math.cos(b), -math.cos(a) * .567 * math.cos(b), 1.84 + .435 * math.sin(b))) for b in np.linspace(.0, 1.5, 7)], .012, 'dark', 5)) for a in np.linspace(0, 2 * math.pi, 5)[:-1]]; fl = both(H(box((.05, .24, .3), 'leather', (.53, .05, 1.72), .02)))
    g = [q for q in both(H(lathe([(-.05, .13), (.04, .145), (.06, .13), (.06, .1)], 'gold', 18, depth=1, wall=.02).rot('X', 90).move(.17, -.6, 2.0).rot('X', -14, (0, -.6, 2.0))))] + both(H(ball((.105, .03, .105), 'glass', (.17, -.635, 2.0), 14, 6).rot('X', -14, (0, -.6, 2.0))))
    return [d, *seam, *fl, *g, H(ring(1.97, .53, .025, 'dark', .075, 32, 1.03)), H(box((.08, .04, .04), 'gold', (0, -.63, 2.0), .01)), H(ring(1.85, .54, .02, 'dark', .04, 32, 1.03, (70, 290)))]
@hat
def officer():
    c = H(lathe([(1.88, .53), (2.02, .535), (2.1, .6), (2.2, .68), (2.24, .66), (2.26, .05)], 'main', 32, depth=1.03)); c.bend(lambda v: Vector((v.x, v.y, v.z + .16 * smooth(-v.y, .0, .55) * smooth(v.z, 2.05, 2.2)))); peak = H(lathe([(1.91, .53), (1.85, .66), (1.81, .74), (1.8, .745)], 'black', 16, (-62, 62), depth=1.05, wall=.022, wave=lambda a, z, r: (.53 + (r - .53) * math.cos(math.radians(a) * 1.35), z)))
    return turn([c, H(ring(1.95, .53, .02, 'second', .11, 32, 1.03)), peak, H(tube([Vector((math.sin(math.radians(a)) * .56, -math.cos(math.radians(a)) * .585, 1.9 + .0 * a)) for a in range(-66, 67, 12)], .02, 'gold', 6)), *both(H(ball(.028, 'gold', (.52, -.24, 1.9), 7, 5))), H(ball((.075, .03, .085), 'gold', (0, -.6, 2.1), 10, 7)), H(ball((.035, .03, .04), 'red', (0, -.625, 2.1), 8, 6))], -2)
@hat
def turban():
    out = [dome(1.9, .5, .42, 'main', 2.2), H(ball((.27, .27, .12), 'main', (0, 0, 2.33), 16, 8))]
    for i in range(5):
        t = i * 1.3; r = .55 * math.cos(i * .27); out.append(H(tube([Vector((math.sin(a) * r, -math.cos(a) * r * 1.03, 1.93 + i * .098 + (.045 - i * .008) * math.sin(a * (1 if i % 2 else -1) + t))) for a in np.linspace(0, 2 * math.pi, 31)[:-1]], .088 - i * .005, 'main', 9, True)))
    return [*out, H(ball((.06, .04, .07), 'gold', (0, -.64, 2.04), 10, 7)), H(ball((.034, .03, .042), 'red', (0, -.672, 2.04), 8, 6)), feather((0, -.62, 2.08), 'second', .36, .05, -8), H(tube([(.1, .5, 1.95), (.16, .6, 1.75), (.18, .56, 1.45)], [.07, .08, .05], 'main', 8, flat=.4))]
@hat
def tarboush(): return turn([H(lathe([(1.93, .47), (2.1, .45), (2.4, .4), (2.42, .37), (2.42, .02)], 'main', 28, depth=1.03)), band(1.95, .468, 'main', .04, .012), H(ball(.03, 'black', (0, 0, 2.425), 8, 5)), H(tube([(0, 0, 2.44), (.25, .06, 2.45), (.42, .1, 2.38), (.46, .11, 2.2)], .012, 'black', 5)), H(tube([(.46, .11, 2.22), (.47, .11, 2.12), (.475, .11, 1.98)], [.025, .045, .04], 'black', 8))], -4)
@hat
def straw(): return turn([rim([(1.97, .44), (1.94, .64), (1.93, .86), (1.95, .87)], 'linen', 36, lambda a, z, r: (r + .01 * math.sin(math.radians(a) * 18), z + .05 * smooth(r, .5, .86) * math.sin(math.radians(a) * 2)), .02), dome(1.94, .49, .33, 'linen', 3.0), band(2.0, .485, 'trim', .09), *[H(tube([Vector((math.sin(a) * r, -math.cos(a) * r * 1.03, 1.957 + .05 * smooth(r, .5, .86) * math.sin(a * 2))) for a in np.linspace(0, 2 * math.pi, 37)[:-1]], .009, 'wood', 4, True)) for r in (.6, .7, .8)]], -5)
@hat
def flatcap():
    c = H(ball((.58, .66, .2), 'main', (0, -.03, 2.02), 26, 10)); c.bend(lambda v: Vector((v.x, v.y, max(1.93, v.z) - .1 * smooth(-v.y, .15, .65) + .02))); peak = H(lathe([(1.92, .52), (1.87, .64), (1.83, .74), (1.82, .745)], 'main', 16, (-55, 55), depth=1.06, wall=.022, wave=lambda a, z, r: (.52 + (r - .52) * math.cos(math.radians(a) * 1.5), z)))
    return turn([c, peak, H(ring(1.92, .5, .035, 'main', .07, 30, 1.03)), H(ball(.03, 'second', (0, -.02, 2.235), 8, 5))], -3)
@hat
def bandana(): return [shell(lambda az, el: -.03 + .1 * smooth(el - lerp(22, -6, smooth(abs(az), 30, 170)), 0, 5), 'main', 40, 22, -14, 90), *[H(ball((.018, .018, .018), 'second', tuple(onhead(a, e, .068)), 6, 4)) for e, n in ((38, 9), (58, 6), (76, 3)) for a in np.linspace(-180, 180, n, endpoint=False)], H(ball(.06, 'main', (0, .56, 1.68), 8, 6)), *[H(tube([(0, .56, 1.68), (s * .12, .66, 1.58), (s * .16, .68, 1.42)], [.04, .07, .015], 'main', 7, flat=.35)) for s in (-1, 1)]]
@hat
def beanie(): return [dome(1.86, .56, .46, 'main', 2.4, 40, wave=lambda a, z, r: (r + .008 * math.sin(math.radians(a) * 20), z)), H(lathe([(1.8, .545), (1.79, .585), (1.95, .595), (1.96, .56)], 'second', 48, depth=1.03, wave=lambda a, z, r: (r + .01 * math.sin(math.radians(a) * 24), z))), H(ball(.1, 'second', (0, 0, 2.38), 10, 7))]
@hat
def laurel(): return [H(tube([onhead(a, 38 - 22 * smooth(abs(a), 40, 160), .07) for a in range(-160, 161, 16)], .018, 'gold', 6)), *[H(ball((.03, .055, .085), 'gold', (0, 0, 0), 7, 5).rot('X', -20 if k else 25).rot('Y', (52 if a > 0 else -52)).rot('Z', a).move(*onhead(a, 38 - 22 * smooth(abs(a), 40, 160), .085))) for a in list(range(12, 160, 15)) + list(range(-150, -11, 15)) for k in (0, 1)], H(ball((.035, .025, .035), 'trim', tuple(onhead(0, 38, .08)), 8, 6))]
