from kit import *
from outfits import P as OP
face_, back, neck, hand = {}, {}, {}, {}
SETS = {'face': face_, 'back': back, 'neck': neck, 'hand': hand}
def add(d): return lambda fn: d.setdefault(fn.__name__, fn)
H = lambda p: p.bone('head')
w_chest = lambda v: {'chest': 1}
FY = -.565 # just in front of the eyes
def hoop(x, z, r, t, zone, y=FY, seg=20): return H(tube([(x + math.cos(a) * r, y + .5 * (x + math.cos(a) * r) ** 2 * .6, z + math.sin(a) * r) for a in np.linspace(0, 2 * math.pi, seg + 1)[:-1]], t, zone, 7, True))
def lens(x, z, r, zone, y=FY, t=.012): return H(ball((r, t, r), zone, (x, y + .3 * x * x, z), 16, 6))
def temples(zone='black', z=1.63, t=.012): return both(H(tube([(.3, -.5, z), (.46, -.36, z + .005), (.52, -.1, z + .01), (.52, .05, z - .02)], t, zone, 6)))
def strap(z, zone, t=.03, r=.535): return H(ring(z, r, t * .5, zone, t * 2, 32, 1.03, (38, 322)))
def onface(poly, zone, off=.03, thick=.02, cell=.06): return H(plate(poly, zone, off, thick, cell=cell, fn=lambda x, z, o: Vector((x, -.53 * max(.05, 1 - abs(x / .56) ** 2.6) ** (1 / 2.6) - o - .03 * smooth(z, 1.2, 1.6), z))))

@add(face_)
def glasses(): return [*both(hoop(.175, 1.62, .115, .014, 'gold')), H(tube([(-.06, FY, 1.635), (0, FY - .012, 1.65), (.06, FY, 1.635)], .012, 'gold', 6)), *temples('gold')]
@add(face_)
def shades(): return [*both(lens(.175, 1.615, .125, 'black', FY - .005, .018).scale(1, 1, .82, (.175, 0, 1.66))), H(box((.12, .025, .03), 'black', (0, FY - .005, 1.67), .008)), *temples('black', 1.665, .016), *both(H(box((.16, .02, .014), 'steel', (.17, FY - .012, 1.71), .004)))]
@add(face_)
def monocle(): return [hoop(.18, 1.62, .115, .016, 'gold'), H(tube([(.29, -.52, 1.58), (.34, -.5, 1.42), (.33, -.44, 1.28), (.27, -.36, 1.14)], .008, 'gold', 5))]
@add(face_)
def beak():
    m = shell(lambda az, el: -.03 + .1 * smooth(68 - abs(az), 0, 8) * smooth(24 - el, 0, 6) * smooth(el, -66, -58), 'linen', 40, 22, -68, 30); b = H(tube([(0, -.5, 1.5), (0, -.72, 1.49), (0, -.92, 1.42), (0, -1.08, 1.3), (0, -1.14, 1.2)], [.22, .175, .12, .06, .012], 'linen', 12, flat=1))
    return [m, b, *both(H(lathe([(-.03, .1), (.03, .12), (.045, .1)], 'steel', 18, depth=1, wall=.02).rot('X', 90).move(.19, -.6, 1.665).rot('Z', 14, (.19, -.6, 0)))), *both(H(ball((.092, .022, .092), 'black', (.19, -.615, 1.665), 14, 6).rot('Z', 14, (.19, -.6, 0)))), *[H(ball(.014, 'steel', (s * .1, y, z), 6, 4)) for s in (-1, 1) for y, z in ((-.8, 1.55), (-.92, 1.49))], strap(1.62, 'leather'), strap(1.4, 'leather', .02, .5), *[H(tube([(.0, -.6 - .0, 1.0)] * 2 if False else [(s * .03, -.7, 1.32), (s * .03, -.85, 1.29), (s * .03, -.98, 1.21)], .008, 'dark', 5)) for s in (-1, 1)]]
@add(face_)
def masquerade():
    out = [(0, 1.56), (.06, 1.5), (.2, 1.47), (.36, 1.54), (.47, 1.72), (.52, 1.86), (.36, 1.8), (.2, 1.77), (.08, 1.73), (0, 1.75)]; m = _holed(out, 'trim'); return [*both(m), *both(onface([(.4, 1.72), (.44, 1.71), (.5, 1.84), (.47, 1.84)], 'gold', .055, .012)), H(ball((.03, .02, .04), 'gold', (0, -.605, 1.76), 8, 6)), *both(hoop(.185, 1.62, .1, .013, 'gold', FY - .02)), strap(1.68, 'black', .012)]
def _holed(poly, zone, hole=((.185, 1.62), .095), off=.03): # half of a mask with an eye hole: a fan of quads between outline and hole
    (cx, cz), r = hole; n = 28; pts = []
    for k in range(n):
        a = 2 * math.pi * k / n; d = (math.cos(a), math.sin(a)); best = None
        for (x0, z0), (x1, z1) in zip(poly, poly[1:] + poly[:1]):
            ex, ez = x1 - x0, z1 - z0; den = d[0] * ez - d[1] * ex
            if abs(den) < 1e-9: continue
            t = ((x0 - cx) * ez - (z0 - cz) * ex) / den; u = ((x0 - cx) * d[1] - (z0 - cz) * d[0]) / den
            if t > 0 and -.001 <= u <= 1.001 and (best is None or t < best): best = t
        best = best or r * 1.2; pts.append([(cx + d[0] * q, cz + d[1] * q) for q in (r, (r + max(r + .01, best)) / 2, max(r + .01, best))])
    f = lambda x, z, o: Vector((x, -.53 * max(.05, 1 - abs(x / .56) ** 2.6) ** (1 / 2.6) - o - .03 * smooth(z, 1.2, 1.6), z)); V, F = [], []
    for lay in (off + .022, off - .02):
        for q in pts: V += [f(x, z, lay) for x, z in q]
    m = n * 3
    for k in range(n):
        j = (k + 1) % n
        for q in (0, 1): F += [(k * 3 + q, k * 3 + q + 1, j * 3 + q + 1, j * 3 + q), (m + j * 3 + q, m + j * 3 + q + 1, m + k * 3 + q + 1, m + k * 3 + q)]
        F += [(k * 3 + 2, m + k * 3 + 2, m + j * 3 + 2, j * 3 + 2), (j * 3, m + j * 3, m + k * 3, k * 3)]
    return H(Piece(V, F, zone))
@add(face_)
def porcelain():
    out = [(0, 1.27), (.13, 1.29), (.27, 1.38), (.37, 1.55), (.41, 1.75), (.36, 1.9), (.18, 1.95), (0, 1.96)]
    return [*both(_holed(out, 'pale', off=.045)), H(ball((.045, .05, .09), 'pale', (0, -.63, 1.55), 9, 7)), H(tube([(-.06, -.63, 1.405), (0, -.642, 1.395), (.06, -.63, 1.405)], [.008, .022, .008], 'red', 7)), *both(onface([(.17, 1.49), (.2, 1.49), (.185, 1.36)], 'red', .066, .006)), *both(onface([(.1, 1.79), (.27, 1.77), (.27, 1.79), (.1, 1.82)], 'black', .066, .008)), strap(1.7, 'black', .012)]
@add(face_)
def goggles(): return [*both(H(lathe([(-.04, .135), (.04, .145), (.055, .13), (.055, .105)], 'gold', 20, depth=1, wall=.02).rot('X', 90).move(.17, -.585, 1.63))), *both(lens(.17, 1.63, .11, 'glass', -.635, .02)), H(box((.07, .04, .04), 'leather', (0, -.6, 1.64), .01)), strap(1.63, 'leather', .035)]
@add(face_)
def bandit(): return [shell(lambda az, el: -.03 + .1 * smooth(100 - abs(az), 0, 8) * smooth(-13 - el + .06 * abs(az), 0, 5), 'trim', 40, 18, -72, 2), H(tube([(0, -.55, 1.27), (0, -.55, 1.16), (0, -.47, 1.06)], [.16, .1, .01], 'trim', 8, flat=.35)), H(ring(1.55, .52, .015, 'trim', .06, 32, 1.03, (92, 268))), H(ball(.05, 'trim', (0, .55, 1.55), 8, 6))]
@add(face_)
def eyepatch(): return [H(ball((.125, .035, .13), 'black', (.185, FY + .012, 1.62), 16, 8)), H(tube([onhead(a, 12 + .32 * a, .012) for a in range(-150, 25, 12)], .012, 'black', 5)), H(tube([onhead(a, -1 + .0 * a, .014) for a in range(28, 185, 12)], .012, 'black', 5))]
@add(face_)
def visor():
    v = onface([(-.44, 1.55), (.44, 1.55), (.47, 1.73), (-.47, 1.73)], 'glow', .035, .03); return [v, onface([(-.46, 1.715), (.46, 1.715), (.47, 1.75), (-.47, 1.75)], 'dark', .045, .03), onface([(-.43, 1.525), (.43, 1.525), (.44, 1.56), (-.44, 1.56)], 'dark', .045, .03), *both(H(box((.05, .3, .15), 'dark', (.53, -.12, 1.64), .015))), strap(1.64, 'dark', .02)]
@add(face_)
def earrings(): return both(H(tube([(.535, -.04 + math.cos(a) * .055, 1.42 + math.sin(a) * .055) for a in np.linspace(0, 2 * math.pi, 15)[:-1]], .014, 'gold', 6, True)))

# ---- back ----
def w_cape(v): t = smooth(1.15 - v.z, 0, .9); return {'chest': 1 - .55 * t, 'spine': .25 * t, 'hips': .3 * t}
def drape(zone, w0, w1, z0=1.2, z1=.12, bulge=.12, hem=None, seg=16, rows=10, t=.018, fold=.018, x0=0, off=.0):
    V, F = [], []
    for lay in (t, 0):
        for j in range(rows + 1):
            q = j / rows
            for i in range(seg + 1):
                s = i / seg * 2 - 1; z = lerp(z0, z1, q) + (hem(s, q) if hem else 0); w = lerp(w0, w1, q ** .8); x = x0 + s * w; y = lerp(.23, .43, smooth(q, 0, .45)) + bulge * q * q + lay + fold * math.cos(s * 9) * q - .13 * abs(s) ** 2.5 * (1 - .3 * q) + off; V.append((x, y, z))
    n = seg + 1; m = n * (rows + 1)
    for j in range(rows):
        for i in range(seg): a = j * n + i; F += [(a, a + n, a + n + 1, a + 1), (m + a + 1, m + a + n + 1, m + a + n, m + a)]
    for j in range(rows): a = j * n; F += [(a, m + a, m + a + n, a + n), (a + n + seg, m + a + n + seg, m + a + seg, a + seg)]
    for i in range(seg): a = rows * n + i; F += [(a, m + a, m + a + 1, a + 1), (i + 1, m + i + 1, m + i, i)]
    return Piece(V, F, zone, sharp=60).weigh(w_cape)
def clasps(zone='gold', x=.2): return [*both(ball((.045, .03, .045), zone, (x, -.24, 1.17), 9, 6).weigh(w_chest)), *both(tube([(x, -.23, 1.175), (x + .07, -.12, 1.235), (x + .07, .08, 1.24), (x + .02, .2, 1.215)], .035, 'second', 7, flat=.5).weigh(w_chest))]
@add(back)
def cape(): return [drape('second', .24, .44), *clasps(), tube([(-.2, -.255, 1.16), (0, -.3, 1.12), (.2, -.255, 1.16)], .012, 'gold', 6).weigh(w_chest)]
@add(back)
def royalcape():
    e = lambda s, q: .05 * s * s * q; return [drape('main', .27, .52, 1.2, .07, .17, e, 18), drape('white', .5, .53, .17, .05, .0, e, 18, 2, .035).move(0, .185, 0), lathe([(1.27, .2), (1.25, .29), (1.15, .4), (1.08, .39)], 'white', 28, (28, 332), wall=.04).weigh(w_chest), *[ball((.015, .015, .026), 'black', (math.sin(math.radians(a)) * .385, -math.cos(math.radians(a)) * .385 * DEPTH, 1.175), 6, 4).weigh(w_chest) for a in range(40, 330, 24)], *both(ball((.05, .03, .05), 'gold', (.17, -.33, 1.16), 9, 6).weigh(w_chest)), tube([(-.16, -.345, 1.16), (0, -.39, 1.1), (.16, -.345, 1.16)], .015, 'gold', 6).weigh(w_chest)]
@add(back)
def halfcape():
    p = lathe([(1.25, .2), (1.18, .34), (.95, .46), (.7, .5), (.55, .5)], 'trim', 20, (35, 200), wall=.02, wave=lambda a, z, r: (r + .012 * math.sin(math.radians(a) * 14) * smooth(1.2 - z, 0, .4), z)).weigh(lambda v: {'chest': .55, 'upperarm.l': .3, 'spine': .15} if v.x > .2 else {'chest': .8, 'spine': .2}); h = lathe([(.59, .503), (.545, .508)], 'gold', 20, (35, 200), wall=.016, wave=lambda a, z, r: (r + .012 * math.sin(math.radians(a) * 14), z)).weigh(lambda v: {'chest': .55, 'upperarm.l': .3, 'spine': .15} if v.x > .2 else {'chest': .8, 'spine': .2})
    return [p, h, ball((.05, .035, .05), 'gold', (.21, -.28, 1.17), 9, 6).weigh(w_chest), tube([(.2, -.29, 1.17), (.0, -.33, 1.1), (-.2, -.23, 1.15)], .016, 'gold', 6).weigh(w_chest)]
@add(back)
def tattered(): return [drape('second', .25, .5, 1.2, .1, .15, lambda s, q: (.22 * abs(math.sin(s * 5.2 + .7)) + .05 * math.sin(s * 17)) * smooth(q, .7, 1), 26, 11), drape('main', .27, .4, 1.22, .62, .06, lambda s, q: .16 * abs(math.sin(s * 6.1)) * smooth(q, .6, 1), 22, 6, off=.025), *clasps('steel')]
def straps(zone='leather', w=.028): return both(tube([(.17, .3, .72), (.2, .28, 1.05), (.19, .1, 1.24), (.18, -.12, 1.2), (.2, -.26, 1.05), (.22, -.32, .85), (.3, -.22, .7), (.34, .05, .66), (.24, .3, .68)], w, zone, 7, flat=.5).weigh(w_body))
@add(back)
def backpack(): return [box((.5, .24, .52), 'leather', (0, .48, .9), .05).weigh(w_chest), box((.52, .27, .17), 'dark', (0, .485, 1.12), .05).weigh(w_chest), box((.34, .08, .22), 'leather', (0, .63, .8), .03).weigh(w_chest), box((.36, .09, .08), 'dark', (0, .635, .89), .025).weigh(w_chest), *both(box((.05, .06, .3), 'dark', (.17, .61, 1.02), .01).weigh(w_chest)), *both(box((.07, .03, .06), 'gold', (.17, .645, 1.0), .008).weigh(w_chest)), lathe([(-.33, .001), (-.325, .085), (.325, .085), (.33, .001)], 'second', 14, depth=1).rot('Y', 90).move(0, .46, 1.27).weigh(w_chest), *both(ring(0, .084, .012, 'dark', .035, 14, 1).rot('Y', 90).move(.18, .46, 1.27).weigh(w_chest)), *straps()]
@add(back)
def satchel(): return [tube([(-.25, -.2, 1.17), (-.1, -.35, .97), (.12, -.4, .77), (.32, -.27, .64), (.43, -.02, .58)], .026, 'leather', 7, flat=.5).weigh(w_body), tube([(-.25, .18, 1.17), (-.08, .34, .97), (.14, .38, .77), (.33, .24, .64), (.43, .02, .58)], .026, 'leather', 7, flat=.5).weigh(w_body), box((.13, .34, .28), 'leather', (.49, .0, .5), .035).bone('hips'), box((.15, .35, .13), 'dark', (.495, .0, .59), .03).bone('hips'), box((.03, .06, .07), 'gold', (.575, 0, .53), .008).bone('hips')]
@add(back)
def scrolls(): return [*[lathe([(-.36, .001), (-.355, .062), (.355, .062), (.36, .001)], z, 14, depth=1).rot('Y', 62).move(x, y, zz).weigh(w_chest) for z, x, y, zz in (('leather', 0, .43, .98), ('linen', .06, .5, 1.03))], *[ring(d, .062, .014, 'gold', .035, 14, 1).rot('Y', 62).move(0, .43, .98).weigh(w_chest) for d in (-.32, -.1, .12, .32)], ring(0, .062, .014, 'red', .06, 14, 1).rot('Y', 62).move(.06, .5, 1.03).weigh(w_chest), tube([(-.25, .2, 1.15), (-.25, -.2, 1.17), (-.08, -.36, .95), (.14, -.395, .76), (.36, -.2, .66), (.36, .12, .68), (.2, .34, .8)], .024, 'leather', 7, flat=.5).weigh(w_body)]
@add(back)
def wings():
    out = []
    for i, (a, l) in enumerate(((58, .62), (34, .6), (8, .52), (-18, .42))):
        d = Vector((math.cos(math.radians(a)), .25, math.sin(math.radians(a)))); s = Vector((.12, .43, 1.0 - i * .05)); up = Vector((-d.z, 0, d.x)).normalized() * .055; n = Vector((0, .012, 0)); e = s + d * l; V = [s - up + n, s + d * l * .75 - up * 1.3 + n, e + n, s + d * l * .75 + up * 1.3 + n, s + up + n]; V += [v - n * 2 for v in V]
        out += both(Piece(V, [(0, 1, 2, 3, 4)[::-1], (5, 6, 7, 8, 9)] + [(k, (k + 1) % 5, (k + 1) % 5 + 5, k + 5) for k in range(5)], 'gold' if i % 2 == 0 else 'linen').flat().weigh(w_chest)) + both(tube([s + n * 2, e + n * 2 - d * .08], .014, 'leather', 6).weigh(w_chest))
    return [*out, box((.24, .1, .34), 'leather', (0, .41, .95), .03).weigh(w_chest), ball((.09, .05, .09), 'gold', (0, .47, 1.0), 12, 7).weigh(w_chest), ball((.045, .05, .045), 'glow', (0, .5, 1.0), 10, 6).weigh(w_chest), *straps()]
@add(back)
def bow(): return [*both(ball((.17, .06, .11), 'trim', (.16, .43, .74), 12, 8).rot('Y', -14, (0, .43, .74)).weigh(w_body)), ball((.06, .07, .065), 'trim', (0, .45, .74), 10, 7).weigh(w_body), *both(tube([(.02, .44, .7), (.1, .48, .52), (.16, .53, .3)], [.045, .06, .05], 'trim', 8, flat=.3).weigh(lambda v: {'hips': 1})), ring(.72, .385, .02, 'trim', .08).weigh(w_body)]

# ---- neck ----
@add(neck)
def scarf(): return [H(ball(.001, 'trim', (0, 0, 1.3), 4, 3)), *[tube([(math.sin(a) * r, -math.cos(a) * r * 1.0 - .02, z + .02 * math.sin(a * 2 + k)) for a in np.linspace(0, 2 * math.pi, 21)[:-1]], .068, 'trim', 9, True, .85).weigh(w_chest) for k, (r, z) in enumerate(((.27, 1.2), (.245, 1.27)))], tube([(.12, -.3, 1.2), (.15, -.4, 1.05), (.17, -.44, .85), (.18, -.45, .7)], [.07, .08, .085, .08], 'trim', 9, flat=.32).weigh(w_body), box((.17, .035, .045), 'second', (.178, -.452, .74), .008).weigh(w_body), box((.17, .035, .045), 'second', (.174, -.448, .82), .008).weigh(w_body), *[tube([(.115 + i * .042, -.45, .7), (.115 + i * .042, -.455, .63)], .013, 'trim', 5).weigh(w_body) for i in range(4)]]
@add(neck)
def bandanna(): return [lathe([(1.25, .2), (1.2, .28), (1.13, .33)], 'trim', 26, wall=.022, wave=lambda a, z, r: (r, z - .16 * max(0, math.cos(math.radians(a))) ** 4 * smooth(1.25 - z, 0, .1))).weigh(w_chest), ball((.055, .05, .045), 'trim', (0, .3, 1.17), 8, 6).weigh(w_chest), *[ball(.016, 'white', (math.sin(math.radians(a)) * .325, -math.cos(math.radians(a)) * .325 * DEPTH - .012, 1.155 - .1 * max(0, math.cos(math.radians(a))) ** 4), 6, 4).weigh(w_chest) for a in (-60, -30, 0, 30, 60)]]
def chain(zone='gold', drop=.17, t=.013, w=.2): return tube([(math.sin(a) * w, -.30 - .055 * math.cos(a) - .02, 1.16 - drop * math.cos(a) ** 1.5) for a in np.linspace(-1.5, 1.5, 15)], t, zone, 6).weigh(w_body)
@add(neck)
def pendant(): return [chain(), ball((.055, .03, .07), 'gold', (0, -.395, .94), 12, 7).weigh(w_body), ball((.034, .03, .046), 'glow', (0, -.412, .94), 9, 6).weigh(w_body)]
@add(neck)
def pearls(): return [ball(.026, 'white', (math.sin(a) * w, -math.cos(a) * w * .95 - .06 * max(0, math.cos(a)), z - d * max(0, math.cos(a)) ** 1.5), 8, 6).weigh(w_chest) for w, z, d, n in ((.225, 1.225, .07, 24), (.27, 1.19, .13, 26)) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
@add(neck)
def ankh(): return [chain(drop=.15), tube([(math.sin(a) * .035, -.4, .99 + math.cos(a) * .048) for a in np.linspace(0, 2 * math.pi, 13)[:-1]], .016, 'gold', 7, True).weigh(w_body), box((.03, .03, .14), 'gold', (0, -.405, .875), .006).weigh(w_body), box((.13, .03, .03), 'gold', (0, -.405, .93), .006).weigh(w_body)]
@add(neck)
def medal(): return [q for i, (x, z, c) in enumerate(((.12, 1.0, 'red'), (.2, .985, 'blue'), (.16, .84, 'green'))) for q in (OP([(x - .03, z + .05), (x + .03, z + .05), (x + .03, z - .02), (x, z - .04), (x - .03, z - .02)], c, .05, .012), ball((.032, .014, .032), 'gold', (x, surf(x, z - .06) - .065, z - .065), 10, 6).weigh(w_body))]
@add(neck)
def bowtie(): return [*both(Piece([(0, 0, .024), (.14, -.012, .075), (.14, -.012, -.075), (0, 0, -.024), (0, -.045, .024), (.135, -.055, .068), (.135, -.055, -.068), (0, -.045, -.024)], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)], 'trim').move(0, -.26, 1.17).weigh(w_chest)), ball((.036, .04, .036), 'trim', (0, -.295, 1.17), 8, 6).weigh(w_chest)]
@add(neck)
def furcollar(): return [lathe([(1.28, .21), (1.27, .32), (1.18, .41), (1.08, .41), (1.05, .36)], 'fur', 36, (0, 360), wall=.05, wave=lambda a, z, r: (r + .022 * math.sin(math.radians(a) * 13 + z * 50), z + .014 * math.cos(math.radians(a) * 11))).weigh(w_chest), ball((.05, .03, .05), 'gold', (0, -.42, 1.1), 9, 6).weigh(w_chest)]
@add(neck)
def sash(): return [tube([(.27, -.22, 1.15), (.15, -.35, 1.0), (-.02, -.415, .84), (-.2, -.39, .68), (-.38, -.2, .6)], .058, 'trim', 9, flat=.3).weigh(w_body), tube([(.27, .19, 1.15), (.12, .335, 1.0), (-.05, .385, .84), (-.22, .355, .68), (-.38, .17, .6)], .058, 'trim', 9, flat=.3).weigh(w_body), ball((.055, .03, .055), 'gold', (.13, -.385, .99), 10, 6).weigh(w_body)]

# ---- held (local to the right hand: +Z runs along the shaft, 0 is the grip) ----
G = lambda p: p.bone('handslot.r')
@add(hand)
def cane(): return [G(lathe([(-.69, .018), (-.68, .024), (.12, .022)], 'black', 10, depth=1, cap=True)), G(lathe([(-.7, .026), (-.62, .028)], 'gold', 10, depth=1, cap=True)), G(lathe([(.09, .03), (.13, .034), (.15, .03)], 'gold', 10, depth=1, cap=True)), G(ball(.052, 'gold', (0, 0, .19), 12, 8))]
@add(hand)
def staff(): return [G(tube([(0, 0, -.68), (.012, 0, -.3), (-.01, 0, .2), (0, 0, .72)], [.024, .03, .028, .034], 'wood', 9)), *[G(tube([(0, 0, .68), (math.cos(a) * .12, math.sin(a) * .12, .8), (math.cos(a) * .11, math.sin(a) * .11, .95), (math.cos(a) * .03, math.sin(a) * .03, 1.05)], [.03, .024, .02, .006], 'wood', 7)) for a in (0, 2.09, 4.19)], G(Piece([(0, 0, 1.02), (.075, 0, .88), (0, .075, .88), (-.075, 0, .88), (0, -.075, .88), (0, 0, .75)], [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 1), (5, 2, 1), (5, 3, 2), (5, 4, 3), (5, 1, 4)], 'glow').flat()), G(ring(.62, .032, .014, 'gold', .05, 10, 1))]
@add(hand)
def lantern(): return [G(tube([(math.cos(a) * .075, 0, -.02 - .03 + math.sin(a) * .075) for a in np.linspace(0, math.pi, 9)], .011, 'dark', 6)), G(lathe([(-.13, .03), (-.16, .1), (-.175, .1)], 'dark', 8, depth=1, cap=True)), G(lathe([(-.36, .075), (-.175, .075)], 'gold', 8, depth=1)), G(ball((.05, .05, .07), 'glow', (0, 0, -.27), 8, 6)), G(lathe([(-.41, .1), (-.37, .1), (-.36, .08)], 'dark', 8, depth=1, cap=True)), *[G(tube([(math.cos(a) * .085, math.sin(a) * .085, -.37), (math.cos(a) * .085, math.sin(a) * .085, -.17)], .01, 'dark', 5)) for a in np.linspace(0, 2 * math.pi, 5)[:-1]], G(tube([(-.075, 0, -.05), (-.085, 0, -.15)], .01, 'dark', 5)), G(tube([(.075, 0, -.05), (.085, 0, -.15)], .01, 'dark', 5))]
@add(hand)
def book(): return [G(box((.07, .25, .32), 'white', (0, -.06, .04), .008)), *[G(box((.016, .28, .35), 'main', (x, -.06, .04), .006)) for x in (-.043, .043)], G(box((.1, .03, .35), 'main', (0, .085, .04), .01)), *[G(box((.012, .05, .05), 'gold', (x, -.17, z), .004)) for x in (-.052, .052) for z in (-.1, .18)], G(ball((.012, .05, .05), 'gold', (.052, -.06, .04), 10, 6))]
@add(hand)
def umbrella(): return [G(lathe([(-.66, .01), (.14, .014)], 'dark', 8, depth=1, cap=True)), G(lathe([(-.62, .02), (-.5, .05), (-.2, .07), (-.06, .045), (-.04, .02)], 'trim', 16, depth=1, wave=lambda a, z, r: (r * (1 + .13 * math.cos(math.radians(a) * 8)), z))), G(ring(-.14, .055, .014, 'gold', .03, 12, 1)), G(tube([(0, 0, .12), (0, 0, .2), (0, -.05, .25), (0, -.1, .22), (0, -.11, .16)], .022, 'wood', 8))]
@add(hand)
def crook():
    zs = np.linspace(-.64, .5, 13); return [*[G(lathe([(a, .026), (b, .026)], 'gold' if i % 2 else 'main', 10, depth=1, cap=True)) for i, (a, b) in enumerate(zip(zs, zs[1:]))], G(tube([(0, 0, .49), (0, 0, .62), (0, -.05, .73), (0, -.14, .76), (0, -.21, .7), (0, -.21, .6), (0, -.16, .55)], [.027, .027, .027, .026, .025, .022, .012], 'gold', 9))]
