from kit import *
O = {}
def head(fn): O[fn.__name__] = fn; return fn
S = {'0' + r: 'skin' for r in '01'}
def line(pts, az): # hairline: elevation by |azimuth|
    a = abs(az)
    for (a0, e0), (a1, e1) in zip(pts, pts[1:]):
        if a <= a1: return lerp(e0, e1, smooth(a, a0, a1))
    return pts[-1][1]
def cap(pts, t=.06, edge=10, wob=None, zone='hair', lo=-70, nu=36, nv=20, sharp=50):
    return shell(lambda az, el: -.03 + (t + .03 + (wob(az, el) if wob else 0)) * smooth(el - line(pts, az), 0, edge), zone, nu, nv, lo, sharp=sharp)
SHORT = [(0, 38), (45, 30), (70, 8), (95, 4), (125, -28), (180, -36)]
def blob(az, el, r, zone='hair', off=.02, s=10): return ball(r, zone, tuple(onhead(az, el, off)), s, 7).bone('head')
def strand(az, els, r, zone='hair', off=.03, out=0): return tube([onhead(az, e, off) if e > -55 else onhead(az, -55, off) + Vector((math.sin(math.radians(az)) * out, -math.cos(math.radians(az)) * out, (e + 55) * .011)) for e in els], r, zone, 7).bone('head')
def moustache(r=.05, drop=0, zone='hair'): return both(tube([(.01, -.555, 1.505), (.07, -.55, 1.49), (.14, -.525, 1.475 - drop), (.19, -.49, 1.5 - drop)], [r, r * .95, r * .7, r * .25], zone, 8, flat=.7).bone('head'))
def beard(length=.12, width=70, t=.06, zone='hair', wob=None):
    def fn(az, el): m = smooth(width - abs(az), 0, 16); mouth = 1 - smooth(38 - abs(az), 0, 10) * smooth(el, -27, -21); return -.03 + (t + .03 + length * smooth(-el, 35, 68) * smooth(60 - abs(az), 0, 40) + (wob(az, el) if wob else 0)) * m * smooth(2 - el, 0, 10) * mouth
    return shell(fn, zone, 40, 14, -78, 8)
def hood(front, t=.065, zone='main', back=0, lo=-74, wob=None): # opening around the face
    return shell(lambda az, el: -.03 + (t + .03 + back * smooth(abs(az), 100, 170) * smooth(el, -30, 20) + ear(az, el) + (wob(az, el) if wob else 0)) * max(smooth(abs(az), front(el) - 6, front(el) + 6), 0), zone, 44, 24, lo, sharp=60)

@head
def hero(): return [kk('Knight', 'Head', {**S, '02': 'skin', '03': 'skin', '10': 'hair', '11': 'hair', '20': 'eye', '21': 'eye'})]
@head
def elder(): return [kk('Barbarian', 'Head', {**S, '10': 'hair', '11': 'hair', '20': 'eye', '21': 'eye'})]
@head
def bun(): return [kk('Mage', 'Head', {**S, '10': 'hair', '11': 'hair', '12': 'trim', '13': 'trim', '20': 'eye', '21': 'eye'})]
@head
def long(): return [kk('Rogue', 'Head', {**S, '10': 'hair', '11': 'hair', '20': 'eye', '21': 'eye', '30': 'gold'})]
@head
def hooded(): return [kk('Rogue_Hooded', 'Head_Hooded', {**S, '12': 'main', '13': 'main', '10': 'hair', '11': 'hair', '20': 'eye', '21': 'eye'})]
@head
def bald(): return [face()]
@head
def slick(): return [face(), cap([(0, 42), (40, 34), (68, 12), (90, 6), (125, -26), (180, -34)], .055, 8, lambda az, el: .028 * smooth(el, 40, 75) + .009 * math.sin(math.radians(az) * 13) * smooth(el, 20, 45)), *[tube([onhead(a, e, .058) for e in (46, 62, 78)], .02, 'hair', 6).bone('head') for a in (-30, -10, 10, 30)]]
@head
def curls(): return [face(), cap(SHORT, .06, 10), *[blob(az, el, r, 'hair', .05) for el, n, r, o in ((26, 11, .115, 0), (50, 9, .13, 20), (74, 5, .14, 0)) for az in np.linspace(-180 + o, 180 + o, n, endpoint=False) if abs(az) > 38 or el > 34], *[blob(az, 2, .1, 'hair', .04) for az in (100, 130, 160, 190, 220, 250 + 10)], *[blob(az, -20, .09, 'hair', .035) for az in (125, 155, 185, 215, 240)]]
@head
def gent(): return [face(), cap(SHORT, .05, 8, lambda az, el: .012 * math.sin(math.radians(az) * 9)), *moustache(.05, .03), *both(tube([(.17, -.505, 1.485), (.225, -.47, 1.5), (.245, -.455, 1.55), (.22, -.47, 1.575)], [.028, .022, .016, .01], 'hair', 7).bone('head')), *both(blob(74, -8, (.035, .06, .1), 'hair', .01))]
@head
def sage(): return [face(False), shell(lambda az, el: -.03 + .1 * smooth(abs(az), 78, 100) * smooth(28 - el, 0, 14) * smooth(el, -52, -40), 'hair', 36, 16, -55, 40), beard(.3, 82, .07, wob=lambda az, el: .014 * math.sin(math.radians(az) * 11)), *moustache(.055, .06), *both(blob(22, 11, (.1, .045, .045), 'hair', .02))]
@head
def braids():
    b = [q for i in range(6) for q in both(ball((.075 - i * .004, .075 - i * .004, .06), 'hair', (.4 - i * .012, -.3 - i * .012, 1.42 - i * .085), 9, 6).bone('head' if i < 3 else 'head'))]; t = both(ball((.045, .045, .028), 'gold', (.33, -.37, .95), 8, 5).bone('head')); e = both(ball((.035, .035, .05), 'hair', (.325, -.375, .9), 7, 5).bone('head'))
    return [face(), cap([(0, 40), (45, 28), (75, 0), (95, -14), (125, -34), (180, -40)], .06, 9, lambda az, el: -.02 * math.exp(-(az / 5) ** 2)), *b, *t, *e, beard(.05, 72, .06), *moustache(.05, .07)]
@head
def bob(): return [face(), hood(lambda el: 62 if el < 8 else 62 - (el - 8) * 2.1, .085, 'hair', .02, -58, lambda az, el: .03 * smooth(-el, 10, 50) + .006 * math.sin(math.radians(az) * 16)), shell(lambda az, el: -.03 + .1 * smooth(62 - abs(az), 0, 12) * smooth(el, 19, 26), 'hair', 36, 14, 12, 90)]
@head
def spikes(): return [face(), cap(SHORT, .055, 9), *[Piece(*_spike(az, el, l), 'hair', sharp=30).bone('head') for az, el, l in [(0, 60, .2), (-32, 52, .19), (32, 52, .19), (-65, 48, .17), (65, 48, .17), (0, 86, .22), (110, 44, .18), (-110, 44, .18), (150, 34, .18), (-150, 34, .18), (180, 48, .2), (180, 8, .16), (130, 4, .14), (-130, 4, .14), (90, 72, .19), (-90, 72, .19), (180, 74, .2)]]]
def _spike(az, el, l):
    c = onhead(az, el, .02); d = (c - HC).normalized(); d = (d + Vector((0, .15, .35))).normalized(); s = d.cross(Vector((.3, 1, .2))).normalized(); u = s.cross(d); V = [c + (s * math.cos(a) + u * math.sin(a)) * .12 for a in np.linspace(0, 2 * math.pi, 7)[:-1]] + [c + d * l]
    return V, [(i, (i + 1) % 6, 6) if (V[(i + 1) % 6] - V[i]).cross(V[6] - V[i]).dot(V[i] - c) > 0 else ((i + 1) % 6, i, 6) for i in range(6)]
@head
def topknot(): return [face(), cap([(0, 44), (45, 36), (70, 10), (95, 4), (125, -26), (180, -34)], .045, 8, lambda az, el: .006 * math.sin(math.radians(az) * 18)), ball((.09, .09, .05), 'trim', (0, .08, 2.215), 12, 6).bone('head'), ball((.115, .12, .12), 'hair', (0, .09, 2.31), 12, 8).bone('head'), beard(.04, 26, .045)]
@head
def ponytail(): return [face(), cap([(0, 38), (45, 27), (72, 4), (95, 0), (125, -24), (180, -30)], .055, 9, lambda az, el: .008 * math.sin(math.radians(az) * 12)), ball((.075, .06, .075), 'trim', (0, .53, 1.86), 10, 6).bone('head'), tube([(0, .52, 1.86), (0, .68, 1.88), (.01, .78, 1.72), (.02, .77, 1.5), (.0, .7, 1.32)], [.07, .115, .125, .1, .03], 'hair', 10).bone('head'), *both(tube([onhead(50, 34, .05), onhead(62, 12, .05), onhead(64, -10, .045)], [.05, .04, .012], 'hair', 7).bone('head'))]
@head
def waves():
    w = lambda az, el: .03 * math.sin(math.radians(el) * 9 + math.radians(az) * 2) + .012 * math.sin(math.radians(az) * 9)
    loc = [tube([(math.sin(math.radians(a)) * .47, -math.cos(math.radians(a)) * .47, 1.5), (math.sin(math.radians(a + 5)) * .53, -math.cos(math.radians(a + 5)) * .5, 1.36), (math.sin(math.radians(a - 4)) * .5, -math.cos(math.radians(a - 4)) * .46, 1.22), (math.sin(math.radians(a + 3)) * .5, -math.cos(math.radians(a + 3)) * .47, 1.09)], [.1, .115, .095, .03], 'hair', 8).bone('head') for a in (82, 108, 134, 160, 186, 212, 238, 264, 278)]
    return [face(), hood(lambda el: 66 if el < 10 else max(4, 66 - (el - 10) * 2.3), .075, 'hair', .02, -50, w), *loc, tube([onhead(-6, 40, .06), onhead(22, 36, .075), onhead(46, 24, .075), onhead(64, 6, .06)], [.05, .075, .07, .03], 'hair', 8).bone('head')]
@head
def keffiyeh():
    f = lambda az, el: .01 * math.sin(math.radians(az) * 8 + el * .05); tail = [tube([(.1, -.5, 1.2), (.2, -.47, 1.08), (.25, -.45, .92)], [.09, .08, .05], 'main', 8, flat=.45).bone('head')]
    return [face(), hood(lambda el: 50 if el < 0 else 50 - max(0, el - 6) * 1.25, .07, 'main', .03, -74, f), shell(lambda az, el: -.03 + .105 * smooth(-el, 16, 24) * smooth(64 - abs(az), 0, 8), 'main', 40, 14, -80, 0), *[tube([onhead(math.degrees(a), 33 + (z - 1.95) * 90 + 5 * math.cos(a), .085) for a in np.linspace(0, 2 * math.pi, 29)[:-1]], .032, 'trim', 7, True).bone('head') for z in (1.95, 2.015)], *tail]
@head
def veil():
    return [face(), hood(lambda el: 50 if el < 0 else 50 - max(0, el - 10) * 1.3, .065, 'main', .02, -80, lambda az, el: .008 * math.sin(math.radians(az) * 5 + math.radians(el) * 6)), shell(lambda az, el: -.03 + .085 * smooth(-el, 42, 50) * smooth(60 - abs(az), 0, 10), 'main', 40, 10, -84, -30), hood(lambda el: 47 if el < 0 else 47 - max(0, el - 6) * 1.35, .04, 'second', 0, -46), lathe([(1.27, .3), (1.2, .345), (1.12, .37), (1.05, .355)], 'main', 28, wall=.03, wave=lambda a, z, r: (r + .012 * math.sin(math.radians(a) * 6), z - .05 * smooth(math.cos(math.radians(a)), .2, 1))).weigh(lambda v: {'head': smooth(v.z, 1.05, 1.25), 'chest': 1 - smooth(v.z, 1.05, 1.25)}), ball((.03, .02, .03), 'gold', (-.26, -.43, 1.36), 8, 5).bone('head')]
@head
def ninja(): return [face(), shell(lambda az, el: -.03 + (.085 + ear(az, el) + .005 * math.sin(el * .5)) * max(smooth(-el, 13, 19), smooth(abs(az), 74, 82), smooth(el, 21, 27)), 'main', 44, 26, -78, 90), tube([onhead(math.degrees(a), 26, .075) for a in np.linspace(0, 2 * math.pi, 29)[:-1]], .04, 'trim', 7, True, .8).bone('head'), box((.2, .03, .085), 'steel', (0, -.56, 1.935), .01).bone('head'), *[tube([(s * .04, .52, 1.92), (s * .12, .7, 1.84), (s * .16, .78, 1.66)], [.04, .055, .035], 'trim', 7, flat=.35).bone('head') for s in (-1, 1)]]
@head
def royalbeard():
    kohl = both(tube([onhead(13, -4, .012), onhead(22, 0, .016), onhead(34, -1, .014), onhead(44, 2, .008)], [.008, .013, .013, .006], 'black', 6).bone('head'))
    return [face(), cap(SHORT, .035, 6), lathe([(1.26, .05), (1.1, .06), (.98, .07), (.96, .05)], 'hair', 12, depth=.8, cap=True).move(0, -.47, 0).bone('head'), *[ring(z, .058 + (1.24 - z) * .04, .012, 'gold', .025, 12, .8).move(0, -.47, 0).bone('head') for z in (1.2, 1.12, 1.04)], *kohl]
@head
def mohawk(): return [face(), cap(SHORT, .022, 6, zone='dark'), *[Piece(*_spike(0, 40, .24), 'hair', sharp=30).bone('head'), *[Piece(*_spike(0 if e <= 90 else 180, e if e <= 90 else 180 - e, .27), 'hair', sharp=30).bone('head') for e in (54, 68, 82, 96, 110, 124, 138, 152)]], tube([onhead(0 if e <= 90 else 180, e if e <= 90 else 180 - e, .03) for e in range(38, 165, 12)], .075, 'hair', 8).bone('head'), *both(ball(.022, 'steel', (.5, -.06, 1.6), 7, 5).bone('head'))]
@head
def deephood():
    f = lambda az, el: .02 * math.sin(math.radians(az) * 3); h = hood(lambda el: 56 if el < 0 else 56 - max(0, el - 14) * 1.4, .085, 'main', .06, -76, f); h.bend(lambda v: Vector((v.x, v.y - .13 * smooth(-v.y, .1, .5) * smooth(v.z, 1.55, 2.1), v.z + .05 * smooth(v.y, 0, .5) * smooth(v.z, 1.8, 2.2))))
    return [face(), cap(SHORT, .03, 8), h, shell(lambda az, el: -.03 + .08 * smooth(-el, 34, 44) * smooth(62 - abs(az), 0, 10), 'main', 40, 10, -84, -26)]
