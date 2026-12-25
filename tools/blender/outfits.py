from kit import *

# ---- shared garments ----
def sleeves(zone='main', cuff='second', hand='skin'): return [kk('Mage', p, {'02': zone, '03': zone, '40': cuff, '41': cuff, '75': hand}) for p in ('ArmLeft', 'ArmRight')]
def gloved(zone='main', glove='leather', strap='dark', band='trim'): return [kk('Rogue', p, {'02': zone, '03': zone, '55': glove, '54': glove, '51': glove, '50': strap, '12': band}) for p in ('ArmLeft', 'ArmRight')]
def plated(metal='steel', under='dark', strap='leather', edge='steel'): return [kk('Knight', p, {'31': metal, '30': metal, '70': edge, '41': under, '40': under, '61': strap, '60': strap}) for p in ('ArmLeft', 'ArmRight')]
def furred(zone='main'): return [kk('Barbarian', p, {'12': zone, '13': zone, '61': 'leather', '60': 'leather', '75': 'fur', '74': 'fur', '22': 'white', '23': 'white', '31': 'steel', '30': 'steel'}) for p in ('ArmLeft', 'ArmRight')]
def boots(trousers='second', boot='leather'): return [kk('Mage', p, {'34': boot, '35': boot, '73': trousers}) for p in ('LegLeft', 'LegRight')]
def greaves(metal='steel', under='dark', strap='leather'): return [kk('Knight', p, {'31': metal, '30': metal, '70': metal, '73': under, '72': under, '61': strap, '60': strap}) for p in ('LegLeft', 'LegRight')]
def furboots(trousers='second'): return [kk('Barbarian', p, {'35': 'fur', '34': 'fur', '72': trousers, '73': trousers, '22': 'white', '23': 'white', '61': 'leather', '60': 'leather'}) for p in ('LegLeft', 'LegRight')]
def sandals(leg='skin', sole='leather', wrap=None): return [kk('Rogue', p, {'34': wrap or leg, '35': sole, '73': leg, '01': leg}) for p in ('LegLeft', 'LegRight')]
def tall(zone, top=.4): # boot shafts
    p = lathe([(.1, .128), (.2, .135), (top - .05, .15), (top, .165), (top + .03, .16)], zone, 14, depth=1.0, wall=.02).move(.171, -.0, 0).weigh(w_leg); return both(p)
def base(zone='main', r=0, z1=1.27): return torso(zone, r, z1=z1).weigh(w_body)
def skirt(zone, prof, arc=(0, 360), seg=30, wall=.022, wave=None, hold=.15): return lathe(prof, zone, seg, arc, wall=wall, wave=wave).weigh(lambda v: w_skirt(v, hold=hold))
def belt(zone='leather', z=.6, r=.4, tall=.085, buckle='gold', thick=.028):
    out = [ring(z, r, thick, zone, tall).weigh(w_body)]
    if buckle: out += [box((.13, .035, .115), buckle, (0, -(r + .012) * DEPTH - .012, z)).weigh(w_body), box((.065, .035, .055), 'dark', (0, -(r + .012) * DEPTH - .02, z)).weigh(w_body)]
    return out
def buttons(zone, xs, zs, r=.02, off=.035): return [ball((r, r * .7, r), zone, (x, surf(x, z) - off, z), 8, 5).weigh(w_body) for x in xs for z in zs]
def P(poly, zone, off=.012, thick=.02, back=False, **k): return plate(poly, zone, off, thick, back, **k).weigh(w_body)
def P2(poly, zone, off=.012, thick=.02, back=False, **k): return both(P(poly, zone, off, thick, back, **k))
def collar(zone, z=1.21, r=.215, h=.09, flare=.05, arc=(18, 342), wall=.022): return lathe([(z - .03, r), (z + h, r + flare)], zone, 20, arc, wall=wall).weigh(lambda v: {'chest': 1})
def shoulder(zone, layers=1, r=.17, rim=None, x=.33, z=1.15, drop=.06, squash=.72):
    out = []
    for i in range(layers):
        k = 1 - i * .02; p = ball((r * k, r * k * 1.02, r * squash), zone, (0, 0, 0), 14, 8, cut=lambda c: c.z > -.12).rot('Y', 22 + i * 16).move(x + i * .075, 0, z - i * drop); out.append(p)
        if rim: out.append(tube([(math.cos(a) * r * k * 1.0, math.sin(a) * r * k * 1.02, -.018) for a in np.linspace(0, 2 * math.pi, 15)[:-1]], .017, rim, 6, True).rot('Y', 22 + i * 16).move(x + i * .075, 0, z - i * drop))
    w = lambda v: {'upperarm.l': .62, 'chest': .38}; return [q for p in out for q in both(p.weigh(w))]
def shirtfront(depth=.7, w=.13, tie=None, bow=None, collar_zone='white', zone='white'):
    out = [P([(-w, 1.235), (w, 1.235), (w * .55, lerp(depth, 1.235, .45)), (0, depth), (-w * .55, lerp(depth, 1.235, .45))], zone, .006, .012)]
    out += both(P([(.0, 1.2), (.05, 1.255), (.15, 1.255), (.1, 1.15)], collar_zone, .03, .02))
    if tie: out += [P([(-.036, 1.2), (.036, 1.2), (.024, 1.14), (-.024, 1.14)], tie, .035, .028), P([(-.024, 1.14), (.024, 1.14), (.05, depth + .1), (0, depth + .02), (-.05, depth + .1)], tie, .022, .018)]
    if bow: out += both(Piece([(0, 0, .018), (.105, -.01, .055), (.105, -.01, -.055), (0, 0, -.018), (0, -.035, .018), (.1, -.04, .05), (.1, -.04, -.05), (0, -.035, -.018)], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)], bow).move(0, -.24, 1.165).weigh(w_body)) + [ball((.026, .03, .026), bow, (0, -.265, 1.165), 8, 6).weigh(w_body)]
    return out
def lapels(zone, depth=.7, w=.13, wide=.085, notch=True):
    m = lerp(depth, 1.235, .62); poly = [(w - .005, 1.25), (w + wide, 1.2), (w + wide + .01, m + .05)] + ([(w + wide - .035, m + .035), (w + wide + .005, m - .01)] if notch else []) + [(.012, depth - .02), (0, depth)]
    return P2(poly, zone, .018, .022)
def jacket(zone='main', hem=.42, flare=.43, open_=8): return [base(zone), skirt(zone, [(.66, .398), (.56, .412), (.48, .422), (hem, flare)], (open_, 360 - open_), 28, .02)]
def longcoat(zone='main', hem=.17, flare=.47, open_=9, top=.64): return skirt(zone, [(top, .4), (.52, .418), (.36, lerp(.42, flare, .5)), (hem + .06, flare - .008), (hem, flare)], (open_, 360 - open_), 32, .022)
def patch(x, z, w, h, zone, off=.02, back=False): return P([(x - w / 2, z - h / 2), (x + w / 2, z - h / 2), (x + w / 2, z + h / 2), (x - w / 2, z + h / 2)], zone, off, .02, back)
def pouch(az, z=.56, zone='leather', flap='dark', s=1): # hangs from the belt
    return [box((.13 * s, .075 * s, .13 * s), zone, (0, -.44, z), .018).rot('Z', az).weigh(w_body), box((.14 * s, .085 * s, .05 * s), flap, (0, -.44, z + .05 * s), .014).rot('Z', az).weigh(w_body)]
def scallop(n, amp): return lambda a, z, r: (r, z + amp * abs(math.sin(math.radians(a) * n / 2)) * smooth(.4 - z, 0, .2))
def feathercollar(zs, zones, r0=.22, flare=.17, arc=(0, 360)): # broad flat collars that rest on the shoulders
    out = []
    for i, zn in enumerate(zones): a, b = i / len(zones), (i + 1) / len(zones); f = lambda t: (1.235 - .115 * t ** 1.5, r0 + flare * t); (z0, q0), (z1, q1) = f(a), f(b); out.append(lathe([(z0 + .014, q0), (z1 + .014, q1), (z1 - .012, q1 + .002)], zn, 28, arc, depth=.95).weigh(lambda v: {'chest': 1}))
    return out

O = {}
def outfit(fn): O[fn.__name__] = fn; return fn

# ---- the original five, recolourable ----
@outfit
def knight(): m = {'31': 'steel', '30': 'steel', '70': 'steel', '71': 'steel', '22': 'steel', '23': 'steel', '73': 'dark', '61': 'leather', '60': 'leather', '02': 'main', '03': 'main', '12': 'white', '13': 'white'}; return [kk('Knight', 'Body', m), *plated(), *greaves()]
@outfit
def barbarian(): return [kk('Barbarian', 'Body', {'02': 'main', '03': 'main', '61': 'leather', '60': 'leather', '71': 'fur', '70': 'fur', '73': 'second', '22': 'white', '23': 'white', '31': 'steel', '30': 'steel'}), *furred(), *furboots()]
@outfit
def mage(): return [kk('Mage', 'Body', {'02': 'main', '03': 'main', '72': 'main', '73': 'dark', '40': 'steel', '41': 'steel', '51': 'trim', '50': 'trim', '30': 'steel', '31': 'steel', '24': 'second', '25': 'second', '04': 'white', '05': 'white'}), *sleeves(cuff='steel'), *boots('dark')]
@outfit
def rogue(): return [kk('Rogue', 'Body', {'02': 'main', '03': 'main', '12': 'second', '13': 'second', '73': 'dark', '51': 'leather', '50': 'leather', '61': 'leather', '60': 'leather', '30': 'steel', '31': 'steel'}), *gloved(band='second'), *sandals('skin', 'leather', 'leather')]

# ---- twenty new ones ----
@outfit
def pharaoh():
    kilt = skirt('white', [(.6, .4), (.5, .425), (.36, .45), (.3, .455)], (22, 338), 32, .02, lambda a, z, r: (r + .012 * math.cos(math.radians(a) * 18) * smooth(.58 - z, 0, .1), z))
    apron = P([(-.1, .6), (.1, .6), (.15, .22), (0, .19), (-.15, .22)], 'main', .05, .022, fn=lambda x, z, o: Vector((x, -.40 * math.sqrt(max(0, 1 - (x / .5) ** 2)) - o - .02 * (1 - z / .6), z))).weigh(w_skirt)
    stripes = [P([(-.1 - .012 * i, .5 - .085 * i), (.1 + .012 * i, .5 - .085 * i), (.103 + .012 * i, .47 - .085 * i), (-.103 - .012 * i, .47 - .085 * i)], 'gold', .072, .012, fn=lambda x, z, o: Vector((x, -.40 * math.sqrt(max(0, 1 - (x / .5) ** 2)) - o - .02 * (1 - z / .6), z))).weigh(w_skirt) for i in range(4)]
    bands = [q for x, r in ((.36, .128), (.66, .125)) for q in both(limb([(x - .035, r - .01), (x - .03, r + .012), (x + .03, r + .012), (x + .035, r - .01)], 'gold').weigh(w_arm))]
    return [base('skin'), kilt, apron, *stripes, ring(.605, .398, .03, 'gold', .1).weigh(w_body), box((.12, .03, .1), 'main', (0, -.415, .605)).weigh(w_body), *feathercollar(None, ['gold', 'main', 'gold', 'trim', 'gold'], .2, .2), *sleeves('skin', 'skin'), *bands, *sandals('skin', 'gold')]
@outfit
def anubis_guard():
    scales = [lathe([(z, girth(z) + .022), (z - .1, girth(z - .1) + .036)], 'gold' if i % 2 else 'main', 24, wave=lambda a, zz, r, i=i: (r, zz - .022 * abs(math.sin(math.radians(a * 6 + i * 45))) * (1 if zz < z - .05 else 0)), wall=.012).weigh(w_body) for i, z in enumerate((1.12, 1.03, .94, .85, .76, .68))]
    straps = [box((.085, .02, .27), 'leather' if k % 2 else 'main', (0, -.43, .44), .008).rot('Z', k * 24).weigh(w_skirt) for k in range(15)]
    studs = [ball(.018, 'gold', (0, -.445, .33), 6, 4).rot('Z', k * 24).weigh(w_skirt) for k in range(15)]
    return [base('dark'), skirt('linen', [(.58, .39), (.42, .41), (.33, .42)], seg=26), *scales, *straps, *studs, *belt('gold', .595, .4, .09, None), box((.14, .03, .12), 'red', (0, -.42, .595)).weigh(w_body), *feathercollar(None, ['gold', 'main', 'gold'], .2, .16), *shoulder('gold', 2, .155, None), *sleeves('skin', 'gold'), *sandals('skin', 'gold', 'leather')]
@outfit
def desert():
    robe = skirt('main', [(.64, .4), (.5, .43), (.3, .45), (.2, .47)], (0, 360), 30, .02, scallop(9, .02)); wrap = lathe([(1.2, .235), (1.08, .315), (.92, .375), (.74, .4)], 'second', 28, wave=lambda a, z, r: (r + .012 * math.sin(math.radians(a) * 7), z + .1 * math.sin(math.radians(a + 60)) * smooth(1.2 - z, .05, .4)), wall=.02).weigh(w_body)
    sash = [ring(.6, .4, .03, 'trim', .15).weigh(w_body), *[P([(.05, .62), (.17, .62), (.2, .24), (.09, .22)], 'trim', .055, .02, fn=lambda x, z, o: Vector((x, -.42 * math.sqrt(max(0, 1 - (x / .55) ** 2)) - o + .03, z))).weigh(w_skirt)]]
    return [base('main'), robe, wrap, *sash, *P2([(.0, .2), (.02, .2), (.02, .55), (0, .55)], 'second', .03, .01), *pouch(120), *pouch(-60, s=.85), *gloved('main', 'linen', 'leather', 'second'), *boots('linen')]
@outfit
def king():
    robe = skirt('main', [(.66, .4), (.5, .435), (.3, .47), (.13, .5)], (14, 346), 32, .024); inner = skirt('second', [(.62, .385), (.4, .41), (.2, .43)], (0, 360), 26, .02)
    hem = skirt('white', [(.2, .505), (.15, .53), (.1, .525), (.08, .505)], (12, 348), 32, .03); front = [lathe([(.62, .424), (.5, .459), (.3, .494), (.13, .53)], 'white', 6, (a, a + 13), wall=.05).weigh(w_skirt) for a in (9, 338)]
    spots = [ball((.014, .014, .022), 'black', (math.sin(math.radians(a)) * .545, -math.cos(math.radians(a)) * .545 * DEPTH, .13 + (k % 2) * .035), 6, 4).weigh(w_skirt) for k, a in enumerate(range(20, 345, 25))]
    ermine = lathe([(1.25, .2), (1.24, .26), (1.17, .34), (1.07, .375), (1.03, .36)], 'white', 28, wall=.03).weigh(lambda v: {'chest': .9, 'spine': .1}); dots = [ball((.014, .014, .024), 'black', (math.sin(math.radians(a)) * r, -math.cos(math.radians(a)) * r * DEPTH, z), 6, 4).weigh(lambda v: {'chest': 1}) for a, r, z in [(q, .36, 1.12) for q in range(0, 360, 36)] + [(q + 18, .3, 1.2) for q in range(0, 360, 45)]]
    chain = tube([(math.sin(a) * .2, -.33 - .02 * math.cos(a), 1.13 - .16 * math.cos(a) ** 2) for a in np.linspace(-1.45, 1.45, 11)], .017, 'gold', 6).weigh(w_body); medal = ball((.05, .02, .055), 'gold', (0, -.375, .95), 10, 6).weigh(w_body)
    return [base('second'), inner, robe, hem, *front, *spots, ermine, *dots, chain, medal, ball((.025, .02, .028), 'red', (0, -.392, .95), 8, 5).weigh(w_body), *belt('gold', .61, .4, .07, 'gold'), *buttons('gold', [0], [.72, .82]), *sleeves('main', 'white'), *boots('second', 'dark')]
@outfit
def paladin():
    ch = lathe([(z, girth(z) + r) for z, r in ((.62, .012), (.7, .03), (.85, .05), (1.0, .055), (1.1, .045), (1.19, .02))], 'steel', 26).weigh(w_body)
    ch.bend(lambda v: Vector((v.x, v.y - .045 * smooth(-v.y, .1, .4) * max(0, 1 - abs(v.x) / .2), v.z)))
    tab = P([(-.12, .56), (.12, .56), (.13, .24), (0, .17), (-.13, .24)], 'main', .03, .02, fn=lambda x, z, o: Vector((x, -.42 - o + .3 * x * x, z))).weigh(w_skirt); em = [P([(-.02, .47), (.02, .47), (.02, .27), (-.02, .27)], 'gold', .052, .012, fn=lambda x, z, o: Vector((x, -.42 - o + .3 * x * x, z))).weigh(w_skirt), P([(-.07, .42), (.07, .42), (.07, .385), (-.07, .385)], 'gold', .052, .012, fn=lambda x, z, o: Vector((x, -.42 - o + .3 * x * x, z))).weigh(w_skirt)]
    tass = [skirt('steel', [(.6 - i * .075, .405 + i * .012), (.5 - i * .075, .43 + i * .015)], (24, 336), 28, .018) for i in range(3)]
    return [base('dark'), ch, tab, *em, *tass, *belt('leather', .615, .405, .075, 'gold'), ring(1.2, .2, .035, 'steel', .1).weigh(w_body), *shoulder('steel', 3, .185, 'gold'), P([(-.022, 1.08), (.022, 1.08), (.022, .74), (-.022, .74)], 'gold', .1, .014), *plated(edge='gold'), *greaves(), *both(ball((.075, .06, .08), 'gold', (.171, -.125, .3), 10, 6).weigh(w_leg))]
@outfit
def plague():
    coat = longcoat('main', .12, .5, 7); cape = lathe([(1.24, .2), (1.17, .33), (1.0, .42), (.84, .455)], 'main', 30, (10, 350), wall=.022, wave=lambda a, z, r: (r + .012 * math.sin(math.radians(a) * 10) * smooth(1.2 - z, 0, .3), z)).weigh(lambda v: w_body(v) if abs(v.x) < .2 else {'chest': .7, 'spine': .3})
    return [base('main'), coat, cape, collar('main', 1.19, .21, .1, .06), *buttons('steel', [0], [.99, .88, .77, .66], .024, .03), *belt('leather', .585, .41, .08, 'steel'), *pouch(38, s=.95), *pouch(-38, zone='dark', flap='leather', s=.8), *[q for a in (75, 95) for q in [lathe([(-.05, .024), (.03, .024), (.045, .012), (.07, .012)], 'glass' if a == 75 else 'green', 8, depth=1, cap=True).move(0, -.455, .56).rot('Z', a).weigh(w_body)]], *gloved('main', 'black', 'dark', 'main'), *boots('dark', 'black')]
@outfit
def gentleman():
    tails = skirt('main', [(.62, .4), (.5, .42), (.3, .44), (.15, .445)], (118, 242), 14, .02)
    return [*jacket('main', .54, .41, 24), tails, P([(-.17, 1.18), (.17, 1.18), (.14, .8), (.15, .58), (.05, .52), (0, .56), (-.05, .52), (-.15, .58), (-.14, .8)], 'second', .004, .012), *shirtfront(.93, .1, bow='trim'), *lapels('dark', .8, .12, .075, False), *buttons('gold', [-.035, .035], [.88, .78, .68], .016, .026), tube([(.05, -.4, .72), (.1, -.42, .67), (.16, -.4, .68), (.19, -.385, .74)], .009, 'gold', 5).weigh(w_body), patch(.2, .97, .07, .035, 'white', .02), *sleeves('main', 'white', 'white'), *boots('main', 'black')]
@outfit
def lady():
    dress = skirt('main', [(.66, .33), (.58, .38), (.46, .47), (.3, .54), (.1, .59), (.06, .585)], (0, 360), 36, .024, lambda a, z, r: (r + .014 * math.cos(math.radians(a) * 14) * smooth(.6 - z, 0, .3), z), .3); lace = skirt('white', [(.12, .59), (.08, .61), (.035, .612)], (0, 360), 36, .02, lambda a, z, r: (r + .014 * math.cos(math.radians(a) * 14), z), .3)
    over = skirt('second', [(.64, .35), (.52, .45), (.36, .535), (.27, .56)], (38, 322), 30, .02, lambda a, z, r: (r + .02, z + .06 * abs(math.sin(math.radians(a) * 3))), .3)
    bod = lathe([(z, r) for z, r in ((.62, .345), (.7, .325), (.82, .335), (.95, .33), (1.05, .3), (1.13, .265), (1.2, .22), (1.26, .18))], 'main', 24).weigh(w_body)
    f = lambda x, z, o: Vector((x, -.31 * math.sqrt(max(0, 1 - (x / .345) ** 2)) - o, z)); panel = P([(-.09, 1.08), (.09, 1.08), (.045, .64), (-.045, .64)], 'white', .008, .014, fn=f); lac = [P([(-.06 + i * .006, 1.0 - i * .075), (.06 - i * .006, 1.0 - i * .075), (.06 - i * .006, .98 - i * .075), (-.06 + i * .006, .98 - i * .075)], 'trim', .024, .01, fn=f) for i in range(5)]
    puff = both(ball((.17, .165, .16), 'main', (.32, 0, 1.12), 14, 9).weigh(lambda v: {'upperarm.l': .8, 'chest': .2})); choker = ring(1.215, .19, .02, 'trim', .045).weigh(w_body)
    bow = [*both(ball((.09, .035, .06), 'trim', (.085, .39, .66), 10, 6).weigh(w_body)), ball(.035, 'trim', (0, .405, .66), 8, 6).weigh(w_body), *both(P([(.01, .64), (.06, .64), (.12, .34), (.04, .32)], 'trim', .0, .016, True, fn=lambda x, z, o: Vector((x, .4 + o + (.64 - z) * .5, z))).weigh(lambda v: w_skirt(v, hold=.3)))]
    return [bod, dress, lace, over, panel, *lac, *puff, choker, ball((.022, .02, .026), 'rose', (0, -.2, 1.205), 8, 5).weigh(w_body), *bow, *lathe_ruff(), *sleeves('skin', 'white', 'white'), *boots('white', 'trim')]
def lathe_ruff(): return [lathe([(1.13, .265), (1.1, .31), (1.07, .33)], 'white', 40, wave=lambda a, z, r: (r + .012 * math.cos(math.radians(a) * 20) * smooth(1.13 - z, 0, .03), z), wall=.014).weigh(lambda v: {'chest': 1})]
@outfit
def trench():
    f = lambda x, z, o: Vector((x, surf(x, z) - o, z)); storm = lathe([(1.2, .235), (1.1, .315), (.98, .36), (.9, .375)], 'main', 16, (100, 260), wall=.018).weigh(w_body)
    return [base('main'), longcoat('main', .17, .465, 4), storm, *shirtfront(.94, .11, tie='trim'), *lapels('main', .82, .115, .12), P([(-.03, .84), (.1, .84), (.1, .62), (-.03, .62)], 'main', .014, .014), collar('main', 1.18, .22, .1, .07, (30, 330)), *buttons('dark', [-.1, .1], [.8, .68], .022, .035), *belt('main', .585, .41, .085, 'dark', .024), P([(.07, .6), (.13, .61), (.2, .4), (.14, .38)], 'main', .05, .014, fn=lambda x, z, o: Vector((x, -.41 - o + .3 * x * x, z))).weigh(w_skirt), *both(box((.13, .06, .03), 'main', (.25, 0, 1.225), .01).rot('Y', 24, (.25, 0, 1.225)).weigh(lambda v: {'chest': .6, 'upperarm.l': .4})), *both(box((.13, .02, .045), 'main', (.24, -.37, .47), .008).rot('Z', 12).weigh(w_skirt)), *gloved('main', 'leather', 'main', 'main'), *boots('second', 'dark')]
@outfit
def boss():
    pin = [*[P([(x - .004, 1.12 - abs(x) * .4), (x + .004, 1.12 - abs(x) * .4), (x + .005, .47), (x - .005, .47)], 'second', .008, .004, b) for x in (-.33, -.26, -.19, .19, .26, .33) for b in (0, 1)], *[P([(x - .004, 1.16), (x + .004, 1.16), (x + .004, .47), (x - .004, .47)], 'second', .008, .004, True) for x in (-.12, -.05, .05, .12)]]
    chain = tube([(-.13, -.375, .72), (-.09, -.415, .665), (-.04, -.42, .655), (0, -.41, .69)], .009, 'gold', 5).weigh(w_body); rose = [ball((.032, .022, .032), 'red', (.2, -.31, 1.05), 9, 6).weigh(w_body), ball((.02, .02, .014), 'green', (.2, -.312, 1.012), 6, 4).weigh(w_body)]
    return [*jacket('main', .41, .425, 5), *pin, *shirtfront(.78, .12, tie='trim'), *lapels('main', .7, .125, .1), *buttons('gold', [-.09, .09], [.66, .56], .02, .034), patch(-.2, .97, .08, .035, 'white', .02), *rose, chain, *both(ball((.12, .13, .07), 'main', (.26, 0, 1.155), 12, 7).weigh(lambda v: {'chest': .55, 'upperarm.l': .45})), *sleeves('main', 'white'), *boots('main', 'black')]
@outfit
def aristocrat():
    coat = skirt('main', [(.66, .4), (.5, .425), (.32, .46), (.2, .475)], (42, 318), 26, .022); br = [P([(x - .012, z + .04), (x, z + .055), (x + .012, z + .04), (x, z + .0)], 'gold', .034, .01) for z in (.95, .84, .73, .62) for x in (-.085, .085)]
    crav = [ball((.07, .04, .05), 'white', (0, -.24, 1.17), 10, 6).weigh(w_body), *[ball((.075 - i * .012, .03, .045), 'white', (0, -.285 - i * .02, 1.1 - i * .06), 10, 6).weigh(w_body) for i in range(3)]]
    edge = both(P([(.17, 1.2), (.2, 1.19), (.225, .8), (.235, .5), (.2, .5), (.19, .8)], 'gold', .022, .014)); cuffs = both(limb([(.6, .125), (.61, .165), (.7, .17), (.71, .13)], 'second').weigh(w_arm)); lace = both(limb([(.7, .12), (.735, .15), (.75, .1)], 'white').weigh(w_arm))
    return [base('main'), coat, P([(-.18, 1.19), (.18, 1.19), (.2, .8), (.21, .55), (.06, .43), (0, .5), (-.06, .43), (-.21, .55), (-.2, .8)], 'second', .006, .014), *br, *buttons('gold', [0], [.95, .84, .73, .62], .018, .03), *crav, *edge, *cuffs, *lace, collar('main', 1.18, .22, .11, .05, (40, 320)), *sleeves('main', 'main'), *boots('white', 'black'), *both(box((.07, .03, .05), 'gold', (.171, -.2, .11), .008).weigh(lambda v: {'foot.l': 1}))]
@outfit
def archmage():
    robe = skirt('main', [(.68, .39), (.5, .43), (.3, .48), (.1, .53), (.05, .535)], (0, 360), 34, .024, lambda a, z, r: (r + .012 * math.cos(math.radians(a) * 9) * smooth(.6 - z, 0, .4), z)); hem = skirt('gold', [(.115, .53), (.05, .545)], (0, 360), 34, .02, lambda a, z, r: (r + .012 * math.cos(math.radians(a) * 9), z))
    f = lambda x, z, o: Vector((x, -(.4 + .13 * smooth(.62 - z, 0, .55)) * math.sqrt(max(0, 1 - (x / .5) ** 2)) * .95 - o, z)); stole = both(P([(.05, 1.19), (.14, 1.21), (.15, .8), (.13, .62), (.05, .62)], 'second', .02, .016)) + both(P([(.05, .62), (.13, .62), (.16, .2), (.1, .15), (.05, .2)], 'second', .012, .016, fn=f).weigh(w_skirt))
    def star(x, z, r, fn=None): return P([(x + math.sin(k * math.pi / 5) * (r if k % 2 == 0 else r * .45), z + math.cos(k * math.pi / 5) * (r if k % 2 == 0 else r * .45)) for k in range(10)], 'gold', .04, .01, cell=.2, **({'fn': fn} if fn else {}))
    stars = [q for z in (1.02, .84) for q in (star(-.1, z, .035), star(.1, z, .035))] + [star(s * .1, z, .035, f).weigh(w_skirt) for z in (.48, .3) for s in (-1, 1)]
    bell = both(limb([(.5, .13), (.62, .165), (.74, .215), (.755, .21), (.73, .19), (.6, .14)], 'main', seg=16).weigh(w_arm)) + both(limb([(.735, .2), (.75, .224), (.77, .222), (.765, .2)], 'gold', seg=16).weigh(w_arm))
    return [base('main'), robe, hem, *stole, *stars, *bell, ring(.61, .4, .026, 'gold', .055).weigh(w_body), ball((.045, .03, .045), 'glow', (0, -.42, .61), 10, 7).weigh(w_body), *feathercollar(None, ['second', 'gold'], .2, .15), *sleeves('main', 'main'), *boots('main', 'dark')]
@outfit
def ranger():
    leaf = skirt('second', [(.62, .4), (.48, .425), (.34, .445)], (0, 360), 30, .02, lambda a, z, r: (r, z - .06 * abs(math.sin(math.radians(a) * 5)) * smooth(.6 - z, 0, .2))); strap = [tube([(-.25, -.24, 1.15), (-.12, -.33, 1.0), (.05, -.385, .82), (.22, -.36, .66)], .024, 'leather', 6, flat=.5).weigh(w_body), tube([(-.25, .22, 1.15), (-.1, .32, 1.0), (.08, .36, .82), (.22, .34, .66)], .024, 'leather', 6, flat=.5).weigh(w_body)]
    cowl = lathe([(1.25, .2), (1.2, .29), (1.1, .37), (1.03, .385)], 'main', 28, wall=.024, wave=lambda a, z, r: (r, z - .05 * abs(math.sin(math.radians(a) * 4)) * smooth(1.2 - z, 0, .15))).weigh(lambda v: {'chest': .85, 'spine': .15}); clasp = ball((.035, .025, .045), 'gold', (0, -.315, 1.12), 8, 6).weigh(w_body)
    return [base('second'), leaf, *strap, cowl, clasp, *belt('leather', .6, .402, .09, 'steel'), *pouch(-50), *pouch(125, s=.9), *gloved('second', 'leather', 'dark', 'main'), *boots('linen'), *tall('leather', .34)]
@outfit
def viking():
    f = lathe([(1.26, .2), (1.24, .3), (1.16, .385), (1.06, .4), (1.02, .36)], 'fur', 30, wall=.05, wave=lambda a, z, r: (r + .022 * math.sin(math.radians(a) * 11 + z * 40), z + .016 * math.cos(math.radians(a) * 9))).weigh(lambda v: {'chest': .9, 'spine': .1}); mail = lathe([(z, girth(z) + .016 + .006 * (i % 2)) for i, z in enumerate(np.linspace(.6, 1.1, 13))], 'steel', 28).weigh(w_body)
    kil = skirt('main', [(.6, .4), (.45, .43), (.33, .44)], (0, 360), 28, .02); trim = skirt('trim', [(.37, .438), (.33, .452), (.31, .44)], (0, 360), 28, .015); med = [ball((.055, .025, .055), 'gold', (0, -.42, .6), 12, 6).weigh(w_body), *[ball(.02, 'gold', (0, -.425, .6), 6, 4).rot('Z', a).weigh(w_body) for a in (28, 45, -28, -45, 70, -70)]]
    tooth = [Piece([(-.012, 0, 0), (.012, 0, 0), (0, -.012, 0), (0, .004, -.05)], [(0, 1, 2)[::-1], (0, 1, 3), (1, 2, 3), (2, 0, 3)], 'white').move(math.sin(a) * .19, -.345 - .02 * math.cos(a), 1.0 - .1 * math.cos(a)).weigh(w_body) for a in (-.9, -.45, 0, .45, .9)]
    return [base('main'), mail, kil, trim, ring(.6, .4, .032, 'leather', .13).weigh(w_body), *med, f, *tooth, *shoulder('leather', 1, .16, 'steel', .34, 1.12), *furred('main'), *furboots('second')]
@outfit
def samurai():
    do = [lathe([(z, girth(z) + .03), (z - .075, girth(z - .075) + .046)], 'main', 26, wall=.014).weigh(w_body) for z in (1.08, 1.0, .92, .84, .76, .69)]; cords = [box((.012, .012, .035), 'trim', (0, -(girth(z) + .05) * DEPTH, z - .012), .003).rot('Z', a).weigh(w_body) for z in (1.0, .92, .84, .76) for a in range(0, 360, 24)]
    kus = [box((.15, .02, .085), 'main', (0, -.44 - i * .016, .52 - i * .078), .008).rot('Z', a).weigh(w_skirt) for a in range(0, 360, 45) for i in range(3)]; kc = [box((.012, .012, .03), 'trim', (dx, -.455 - i * .016, .54 - i * .078), .003).rot('Z', a).weigh(w_skirt) for a in range(0, 360, 45) for i in range(3) for dx in (-.045, .045)]
    sode = [q for i in range(4) for q in both(box((.03, .27, .085), 'main', (.4 + i * .022, 0, 1.2 - i * .068), .01).rot('Y', -10, (.4, 0, 1.2)).weigh(lambda v: {'upperarm.l': .75, 'chest': .25}))]; sc = [q for i in range(4) for dy in (-.08, 0, .08) for q in both(box((.012, .012, .03), 'trim', (.418 + i * .022, dy, 1.215 - i * .068), .003).rot('Y', -10, (.4, 0, 1.2)).weigh(lambda v: {'upperarm.l': .75, 'chest': .25}))]
    hak = skirt('second', [(.6, .39), (.4, .425), (.18, .44)], (0, 360), 32, .02, lambda a, z, r: (r + .014 * math.cos(math.radians(a) * 12) * smooth(.6 - z, 0, .2), z)); knot = [*both(ball((.075, .035, .04), 'trim', (.07, -.45, .6), 9, 6).weigh(w_body)), ball(.032, 'trim', (0, -.47, .6), 8, 6).weigh(w_body)]
    return [base('second'), hak, *do, *cords, *kus, *kc, *sode, *sc, ring(.6, .405, .036, 'trim', .11).weigh(w_body), *knot, *P2([(0, 1.24), (.1, 1.26), (.14, 1.18), (.02, 1.08)], 'second', .03, .016), *gloved('second', 'main', 'trim', 'trim'), *sandals('white', 'dark', 'main')]
@outfit
def cyber():
    f = lambda x, z, o: Vector((x, surf(x, z) - o, z)); jac = [base('main'), skirt('main', [(.66, .4), (.57, .425), (.5, .425)], (5, 355), 28, .03)]
    lines = [*P2([(.05, 1.18), (.068, 1.18), (.068, .55), (.05, .55)], 'glow', .016, .01), *P2([(.17, 1.05), (.3, .95), (.3, .932), (.17, 1.032)], 'glow', .014, .008), ring(.52, .432, .012, 'glow', .02).weigh(w_body), P([(-.2, 1.0), (.2, 1.0), (.0, .72)], 'dark', .012, .014, True), P([(-.09, .95), (.09, .95), (0, .82)], 'glow', .03, .01, True)]
    col = lathe([(1.17, .23), (1.27, .29), (1.36, .31)], 'main', 22, (32, 328), wall=.035).weigh(lambda v: {'chest': 1}); cg = lathe([(1.355, .315), (1.375, .315)], 'glow', 22, (32, 328), wall=.03).weigh(lambda v: {'chest': 1})
    pads = shoulder('dark', 1, .15, 'glow', .33, 1.13); dev = [*both(limb([(.5, .13), (.51, .15), (.66, .15), (.67, .13)], 'dark').weigh(w_arm)), *both(limb([(.57, .152), (.575, .157), (.59, .157), (.595, .152)], 'glow').weigh(w_arm)), box((.11, .02, .07), 'glow', (.585, -.145, 1.11), .006).weigh(w_arm)]
    knee = [q for q in both(box((.13, .05, .11), 'dark', (.171, -.12, .3), .015).weigh(w_leg))] + [q for q in both(box((.09, .02, .02), 'glow', (.171, -.15, .3), .004).weigh(w_leg))]
    return [*jac, P([(-.05, 1.2), (.05, 1.2), (.05, .56), (-.05, .56)], 'dark', .006, .01), *lines, col, cg, *pads, *dev, *knee, *belt('dark', .59, .405, .07, 'steel'), *pouch(70, .56, 'second', 'dark', .9), *gloved('main', 'dark', 'dark', 'glow'), *boots('second', 'dark'), *both(box((.2, .3, .035), 'glow', (.171, -.08, .03), .01).weigh(lambda v: {'foot.l': 1} if v.y > -.1 else {'toes.l': 1}))]
@outfit
def steampunk():
    vest = P([(-.17, 1.17), (.17, 1.17), (.17, .8), (.17, .55), (.05, .48), (0, .54), (-.05, .48), (-.17, .55), (-.17, .8)], 'second', .005, .013); coat = skirt('main', [(.66, .4), (.5, .43), (.3, .47), (.17, .49)], (38, 322), 26, .022)
    def gear(r, n, at, az=0, zone='gold', t=.03): # a cog that lies on the body
        pts = [(math.sin(2 * math.pi * k / (n * 4)) * (r if k % 4 < 2 else r * .78), math.cos(2 * math.pi * k / (n * 4)) * (r if k % 4 < 2 else r * .78)) for k in range(n * 4)]; V = [(x, -t, z) for x, z in pts] + [(x, 0, z) for x, z in pts]; m = len(pts); F = [tuple(range(m))[::-1]] + [(i, (i + 1) % m, (i + 1) % m + m, i + m) for i in range(m)]
        return [Piece(V, F, zone).flat().move(*at).rot('Z', az), ball((r * .3, .02, r * .3), 'dark', (at[0], at[1] - t, at[2]), 8, 5).rot('Z', az)]
    gears = [g.weigh(w_body) for g in gear(.075, 8, (0, -.40, .8), 42) + gear(.05, 7, (0, -.405, .67), 30, 'steel') + gear(.06, 8, (0, -.395, .9), -40, 'leather') + gear(.13, 10, (0, -.36, .92), 180)]
    pipe = both(tube([(.13, .3, 1.12), (.17, .42, 1.2), (.19, .45, 1.05), (.2, .44, .8), (.17, .38, .68)], .03, 'gold', 8).weigh(w_body)); straps = both(P([(.1, 1.22), (.145, 1.22), (.155, .6), (.11, .6)], 'leather', .02, .014)); gaunt = [*[q for q in both(limb([(.48, .125), (.5, .155), (.7, .165), (.72, .13)], 'leather').weigh(w_arm))], *[q for x in (.54, .62) for q in both(limb([(x, .16), (x + .005, .172), (x + .025, .172), (x + .03, .16)], 'gold').weigh(w_arm))]]
    return [base('main'), coat, vest, *straps, *shirtfront(.95, .1, bow='trim'), *buttons('gold', [0], [.86, .76, .66], .018, .026), *gears, *pipe, *gaunt, *belt('leather', .59, .405, .085, 'gold'), *pouch(-65), collar('main', 1.18, .22, .1, .06, (40, 320)), *gloved('white', 'leather', 'leather', 'white'), *boots('dark'), *tall('leather', .36)]
@outfit
def phantom():
    tat = lambda a, z, r: (r + .01 * math.sin(math.radians(a) * 8), z - .075 * abs(math.sin(math.radians(a) * 4.5 + .6)) * smooth(.34 - z, 0, .2)); coat = skirt('main', [(.66, .4), (.5, .43), (.28, .47), (.12, .5)], (16, 344), 36, .02, tat); under = skirt('pale', [(.62, .385), (.4, .41), (.16, .43)], (0, 360), 32, .018, tat)
    chains = [tube([(math.sin(a) * .3, -.27 * math.cos(a) - .13, z0 - d * math.cos(a) ** 2) for a in np.linspace(-1.35, 1.35, 11)], .013, 'steel', 5).weigh(w_body) for z0, d in ((.98, .1), (.9, .14))]; jab = [ball((.085 - i * .014, .03, .05), 'pale', (0, -.255 - i * .028, 1.15 - i * .07), 10, 6).weigh(w_body) for i in range(4)]
    return [base('main'), P([(-.15, 1.2), (.15, 1.2), (.13, .6), (-.13, .6)], 'pale', .004, .012), under, coat, *lapels('second', .72, .13, .09), *jab, *chains, collar('main', 1.17, .23, .2, .13, (46, 314)), *buttons('steel', [-.16, .16], [.82, .72, .62], .018, .03), ball((.03, .02, .036), 'glow', (0, -.275, 1.165), 8, 6).weigh(w_body), *both(limb([(.62, .12), (.66, .17), (.74, .195), (.75, .18), (.68, .13)], 'pale', seg=14).weigh(w_arm)), *sleeves('main', 'second', 'pale'), *boots('main', 'dark')]
@outfit
def captain():
    fro = [P([(-.13, z + .012), (.13, z + .012), (.13, z - .012), (-.13, z - .012)], 'gold', .016, .014) for z in (1.06, .97, .88, .79, .7)]; bt = buttons('gold', [-.14, .14, 0], [1.06, .97, .88, .79, .7], .02, .03)
    ep = [*both(ball((.125, .13, .045), 'gold', (.32, 0, 1.215), 14, 6).rot('Y', 14, (.32, 0, 1.2)).weigh(lambda v: {'upperarm.l': .5, 'chest': .5})), *[q for a in range(-90, 91, 30) for q in both(tube([(.32 + .115 * math.cos(math.radians(a)), .12 * math.sin(math.radians(a)), 1.19), (.335 + .125 * math.cos(math.radians(a)), .128 * math.sin(math.radians(a)), 1.11)], .015, 'gold', 5).weigh(lambda v: {'upperarm.l': .6, 'chest': .4}))]]
    sash = [tube([(-.27, -.2, 1.14), (-.15, -.335, 1.0), (.02, -.4, .84), (.2, -.375, .68), (.36, -.2, .6)], .05, 'trim', 8, flat=.35).weigh(w_body), tube([(-.27, .18, 1.14), (-.12, .32, 1.0), (.05, .375, .84), (.22, .345, .68), (.36, .17, .6)], .05, 'trim', 8, flat=.35).weigh(w_body)]
    return [base('main'), skirt('main', [(.64, .4), (.5, .43), (.33, .455)], (7, 353), 30, .022), skirt('gold', [(.36, .456), (.325, .463)], (7, 353), 30, .012), *fro, *bt, *sash, *ep, ring(1.215, .195, .03, 'second', .1).weigh(w_body), ring(1.255, .2, .03, 'gold', .02).weigh(w_body), *belt('white', .6, .402, .085, 'gold'), *both(limb([(.6, .125), (.61, .15), (.7, .155), (.71, .13)], 'second').weigh(w_arm)), *both(limb([(.585, .13), (.59, .158), (.605, .158), (.61, .13)], 'gold').weigh(w_arm)), *sleeves('main', 'second', 'white'), *boots('white', 'black'), *tall('black', .36), ball((.04, .015, .04), 'gold', (.19, -.36, 1.03), 8, 5).weigh(w_body), ball((.028, .014, .028), 'red', (.12, -.385, .93), 8, 5).weigh(w_body)]
@outfit
def traveler():
    pon = lathe([(1.25, .2), (1.18, .32), (1.02, .44), (.82, .5), (.7, .515)], 'main', 32, wall=.022, wave=lambda a, z, r: (r * (1 - .1 * abs(math.sin(math.radians(a)))), z - .16 * smooth(1.2 - z, .05, .5) * max(0, math.cos(math.radians(a) * 2)))).weigh(lambda v: {'chest': .6, 'spine': .4} if abs(v.x) < .28 else {'chest': .55, 'spine': .25, 'upperarm.l' if v.x > 0 else 'upperarm.r': .2})
    st = lathe([(.86, .505), (.8, .519)], 'second', 32, wall=.012, wave=lambda a, z, r: (r * (1 - .1 * abs(math.sin(math.radians(a)))), z - .16 * smooth(1.2 - z, .05, .5) * max(0, math.cos(math.radians(a) * 2)))).weigh(lambda v: {'chest': .6, 'spine': .4} if abs(v.x) < .28 else {'chest': .55, 'spine': .25, 'upperarm.l' if v.x > 0 else 'upperarm.r': .2})
    tun = skirt('second', [(.62, .4), (.48, .42), (.3, .44)], (0, 360), 28, .02); roll = [lathe([(-.24, .001), (-.235, .075), (.235, .075), (.24, .001)], 'linen', 12, depth=1).rot('Y', 90).move(0, .47, .6).weigh(w_body), *[ring(0, .074, .012, 'leather', .03, 12, 1).rot('Y', 90).move(x, .47, .6).weigh(w_body) for x in (-.13, .13)]]
    return [base('second'), pon, st, tun, *belt('leather', .585, .402, .09, 'steel'), *pouch(-32), *pouch(80, s=.85), *roll, *gloved('second', 'linen', 'leather', 'main'), *boots('dark'), *tall('leather', .33)]
