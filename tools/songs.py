"""The dance songs of the emotes, composed for this game and rendered to public/songs/*.mp3. Needs numpy, scipy and ffmpeg.
Every melody, bass line and beat below is original. Each tempo follows its dance in src/dances.js, so that moves land on the beat.
python3 tools/songs.py [NAME]"""
import subprocess, sys, os
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100; rng = np.random.default_rng(7); OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'songs')
PAD = .25                                    # seconds before and after the loop, so that the loop points never touch the ends of the mp3
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
T = lambda d: np.arange(int(d * SR)) / SR
def filt(x, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x)
def env(n, a, d, s=0., r=.03, hold=None):
    t = np.arange(n) / SR; e = np.minimum(t / a, 1) * (s + (1 - s) * np.exp(-np.maximum(t - a, 0) / d)); k = int(r * SR); e[-k:] *= np.linspace(1, 0, k); return e
def saw(f, t, det=0.): p = (f * 2 ** (det / 1200) * t + rng.random()) % 1; return 2 * p - 1
def pulse(f, t, w=.5): p = (f * t) % 1; return np.where(p < w, 1., -1.) - (2 * w - 1)

# ---- drums
def kick(v=1.): t = T(.34); f = 46 + 130 * np.exp(-t * 34); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9.5); x[:220] += rng.normal(0, .35, 220) * np.linspace(1, 0, 220); return np.tanh(x * 1.7) * v
def clap(v=1.):
    t = T(.26); n = filt(rng.normal(0, 1, len(t)), 'bandpass', [900, 4200]); e = np.exp(-t * 24) * .8
    for d in (0, .011, .022): e += np.where(t >= d, np.exp(-(t - d) * 190), 0)
    return n * e * .75 * v
def snare(v=1.): t = T(.22); return (filt(rng.normal(0, 1, len(t)), 'highpass', 1500) * np.exp(-t * 20) * .6 + np.sin(2 * np.pi * (190 + 60 * np.exp(-t * 60)) * t) * np.exp(-t * 26) * .8) * v
def hat(v=1., long=False): t = T(.24 if long else .055); return filt(rng.normal(0, 1, len(t)), 'highpass', 7200, 4) * np.exp(-t * (15 if long else 75)) * .42 * v
def snap(v=1.): t = T(.12); return filt(rng.normal(0, 1, len(t)), 'bandpass', [1700, 3300]) * np.exp(-t * 60) * 1.5 * v
def shaker(v=1.): t = T(.07); return filt(rng.normal(0, 1, len(t)), 'bandpass', [5200, 10500]) * np.sin(np.pi * t / t[-1]) * .3 * v
def tom(m, v=1.): t = T(.3); f = hz(m) * (1 + .5 * np.exp(-t * 25)); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 11) * v
def dom(v=1.): t = T(.42); f = 88 * (1 + .35 * np.exp(-t * 40)); return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 8) + .3 * np.sin(2 * np.pi * 171 * t) * np.exp(-t * 22)) * v       # a goblet drum: the deep stroke
def tak(v=1., f=780): t = T(.13); return (np.sin(2 * np.pi * f * t) * np.exp(-t * 42) * .6 + np.sin(2 * np.pi * f * 1.73 * t) * np.exp(-t * 60) * .35 + filt(rng.normal(0, 1, len(t)), 'bandpass', [2000, 7000]) * np.exp(-t * 80) * .8) * v   # and the rim
def hey(v=1., f0=205):                       # a short crowd shout: buzz through the resonances of a mouth
    t = T(.3); x = np.zeros(len(t))
    for k in range(5): f = f0 * (1 + .1 * np.exp(-t * 14)) * 2 ** (rng.uniform(-.09, .09)); p = np.cumsum(f) / SR % 1; x += 2 * p - 1
    x += rng.normal(0, .8, len(t)); y = sum(filt(x, 'bandpass', [a * .88, a * 1.12]) * g for a, g in ((560, 1.), (1850, .8), (2600, .4))); return y * np.minimum(t / .02, 1) * np.exp(-np.maximum(t - .1, 0) * 15) * .32 * v

# ---- pitched
def sub(m, d, v=1., to=None):                # round bass with a little growl; `to` slides to another note
    t = T(d); f = np.full(len(t), hz(m)); 
    if to: f = hz(m) * (hz(to) / hz(m)) ** np.clip((t - d * .5) / (d * .3), 0, 1)
    p = 2 * np.pi * np.cumsum(f) / SR; return np.tanh(1.6 * np.sin(p) + .45 * np.sin(2 * p)) * env(len(t), .005, d * 1.3, .3) * .8 * v
def funk(m, d, v=1.): t = T(d); x = saw(hz(m), t) + pulse(hz(m), t, .3) * .5; y = filt(x, 'lowpass', 480) + filt(x, 'bandpass', [600, 1500]) * np.exp(-t * 26) * .9; return (y * .55 + np.sin(2 * np.pi * hz(m) * t) * .5) * env(len(t), .003, .22, .25) * v
def brass(notes, d, v=1.): t = T(d); x = sum(saw(hz(n), t, c) for n in notes for c in (-9, 0, 8)) / len(notes) / 2; bright = filt(x, 'lowpass', 3400); dark = filt(x, 'lowpass', 900); k = np.minimum(t / .03, 1) * np.exp(-t * 5); return (bright * k + dark * (1 - k)) * env(len(t), .012, .3, .45) * .75 * v
def keys(notes, d, v=1.): t = T(d); return sum(np.sin(2 * np.pi * hz(n) * t + 1.7 * np.exp(-t * 9) * np.sin(2 * np.pi * hz(n) * t)) + .25 * np.sin(4 * np.pi * hz(n) * t) * np.exp(-t * 12) for n in notes) / len(notes) * env(len(t), .004, .45) * .8 * v
def pluck(m, d, v=1.): t = T(max(d, .3)); f = hz(m); return (np.sin(2 * np.pi * f * t + 2.4 * np.exp(-t * 16) * np.sin(2 * np.pi * 2 * f * t)) + .35 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-t * 34)) * env(len(t), .003, .16) * .75 * v     # wooden and bright
def whistle(m, d, v=1.): t = T(d); vib = 1 + .006 * np.sin(2 * np.pi * 5.8 * t) * np.minimum(t / .15, 1); p = 2 * np.pi * np.cumsum(hz(m) * vib * (1 - .05 * np.exp(-t * 60))) / SR; return (np.sin(p) + .18 * np.sin(2 * p) + filt(rng.normal(0, .05, len(t)), 'bandpass', [1500, 5000])) * env(len(t), .018, 1., .6, .05) * .5 * v
def square(m, d, v=1.): t = T(d); return filt(pulse(hz(m), t, .25) + pulse(hz(m) * 1.004, t, .5) * .5, 'lowpass', 3000) * env(len(t), .003, .2, .35) * .34 * v
def reed(m, d, v=1., slide=0):               # a double-reed pipe
    t = T(d); b = hz(m) * 2 ** (slide / 12 * np.exp(-t * 30)); vib = 1 + .009 * np.sin(2 * np.pi * 6.4 * t) * np.minimum(t / .12, 1); p = np.cumsum(b * vib) / SR; x = np.where(p % 1 < .16, 1., -.19) + .3 * (2 * (p % 1) - 1); y = filt(x, 'bandpass', [700, 5200]) + .7 * filt(x, 'bandpass', [1000, 1700]); return y * env(len(t), .012, 1.2, .7, .03) * .42 * v

room = None
def reverb(x, wet, size=.9):
    global room
    if room is None: n = int(size * SR); room = [filt(rng.normal(0, 1, n), 'lowpass', 5200) * np.exp(-np.arange(n) / SR * 6.5) * .045 for _ in (0, 1)]
    return np.stack([x[c] + wet * fftconvolve(x[c], room[c])[:x.shape[1]] for c in (0, 1)])

class Song:
    def __init__(s, bpm, bars=8, swing=0.):
        s.step = 60 / bpm / 4; s.bars = bars; s.swing = swing; s.loop = int(round(s.step * 16 * bars * SR)); s.dry = {}
    def add(s, x, at, bus='mix', pan=0., gain=1.):   # `at` in steps; whatever rings past the end comes back at the start, so the loop has no seam
        b = s.dry.setdefault(bus, np.zeros((2, s.loop))); i = int(round((at + (s.swing if int(at) % 2 else 0)) * s.step * SR)) % s.loop; idx = (i + np.arange(len(x))) % s.loop
        b[0][idx] += x * gain * min(1, 1 - pan); b[1][idx] += x * gain * min(1, 1 + pan)
    def drums(s, fn, pattern, bars=None, **k):       # 'x' hit, 'o' softer, 'X' louder
        for bar in (bars if bars is not None else range(s.bars)):
            for i, c in enumerate(pattern):
                if c in 'xoX': s.add(fn({'x': 1., 'o': .5, 'X': 1.25}[c]), bar * 16 + i, **k)
    def line(s, fn, notes, start=0, **k):            # [(step, note, length in steps, *more)]
        for n in notes: s.add(fn(n[1], n[2] * s.step, *n[3:]), start * 16 + n[0], **k)
    def render(s, name, duck=.55, wet=.5):
        for b, a in s.dry.items():                   # everything but the drums steps back at each kick
            if b in ('mix', 'lead') and 'kick' in s.dry: e = np.abs(s.dry['kick'][0]); w = int(.012 * SR); e = np.maximum.accumulate(e.reshape(-1)) if False else np.convolve(np.concatenate([e[-w:], e]), np.ones(w) / w, 'same')[w:]; a *= 1 - duck * np.clip(e / (e.max() + 1e-9), 0, 1)
        for b, g in (('kick', .8), ('hit', 1.25), ('lead', 1.45)):
            if b in s.dry: s.dry[b] *= g
        dry = sum(s.dry.values()); wetten = sum((s.dry[b] * g for b, g in (('lead', 1.), ('mix', .35), ('hit', .7)) if b in s.dry), np.zeros((2, s.loop)))
        full = np.concatenate([wetten, wetten], 1); tail = reverb(full, 1.)[:, s.loop:] - wetten; x = dry + wet * tail
        shape = lambda c: (lambda y: y - .42 * filt(y, 'lowpass', 120) + .55 * filt(y, 'highpass', 1500) + .2 * filt(y, 'bandpass', [350, 1500]))(filt(c, 'highpass', 34)) # small speakers cannot play deep bass, so the tune and the claps lead
        x = np.stack([shape(np.concatenate([c, c]))[s.loop:] for c in x]); x /= np.percentile(np.abs(x), 99.6); x = np.tanh(x * .98) ; x *= .89 / np.abs(x).max()
        p = int(PAD * SR); x = np.concatenate([x[:, -p:], x, x[:, :p]], 1); os.makedirs(OUT, exist_ok=True)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', '112k', f'{OUT}/{name.lower()}.mp3'], input=x.T.astype('<f4').tobytes(), check=True)
        print(name, f'{s.loop / SR:.4f} s', 'rms', round(float(np.sqrt((x ** 2).mean())), 3))

def floss():                                         # cheeky, bouncy party beat in A minor: each arm swing is one beat
    s = Song(60 / .45, swing=.1); hook = [(0, 76, 1.5), (3, 76, 1), (4, 79, 1.5), (6, 76, 1.5), (10, 74, 1), (11, 72, 1), (12, 74, 2), (16, 69, 1.5), (19, 72, 1), (20, 74, 1.5), (22, 72, 1.5), (26, 67, 1), (27, 69, 2.5)]
    s.drums(kick, 'X..x..x...x.x...', bus='kick'); s.drums(clap, '....X.......X...', bus='hit'); s.drums(clap, '..............oo', [3, 7], bus='hit'); s.drums(hat, 'x.xox.xxx.xox.xo', pan=.25); s.drums(lambda v: hat(v, True), '..............x.', [1, 3, 5, 7], pan=-.2, gain=.8); s.drums(snap, 'o...o...o...o...', bus='hit', pan=-.3)
    for b in (0, 2, 4, 6):
        s.line(sub, [(0, 33, 2.6), (3, 33, 1.4), (6, 36, 2), (10, 38, 1.5), (12, 40, 3, 1., 33), (16, 29, 2.6), (19, 29, 1.4), (22, 31, 2), (26, 28, 1.5), (28, 31, 3, 1., 33)], b, gain=.95)
        s.line(pluck, hook, b, bus='lead', gain=.62)
        for at, ch in ((2, (57, 60, 64)), (14, (57, 60, 64)), (18, (53, 57, 60)), (30, (55, 59, 62))): s.add(brass(ch, s.step * 1.7), b * 16 + at, pan=.2, gain=.55)
    for b in (4, 6): s.line(whistle, [(i, n + 12, d) for i, n, d in hook], b, bus='lead', pan=-.25, gain=.4)
    for b in range(8): s.add(hey(1., 205 if b % 2 else 230), b * 16 + 8, bus='hit', pan=.15, gain=.75)
    s.render('FLOSS')
def wiggle():                                        # slow, elastic funk in D
    s = Song(100, bars=6, swing=.16); s.drums(kick, 'X.....x...x.....', bus='kick'); s.drums(snare, '....X.......X..o', bus='hit', gain=.8); s.drums(shaker, 'xoxoxoxoxoxoxoxo', pan=.3); s.drums(tom_ := (lambda v: tom(57, v)), '.............x.x', [1, 3, 5], gain=.5)
    for b in (0, 2, 4):
        s.line(funk, [(0, 38, 1.6), (3, 38, .8), (4, 50, .9), (6, 41, 1.4), (8, 43, 1.4), (10, 44, .8), (11, 45, 1.6), (14, 48, 1), (16, 38, 1.6), (19, 38, .8), (20, 50, .9), (22, 48, 1.4), (24, 45, 1.4), (27, 43, 1), (28, 41, 1.4), (30, 36, 1.4)], b, gain=.9)
        for at in (2, 9, 18, 25): s.add(keys((60, 65, 69) if at < 16 else (60, 64, 67), s.step * 1.4), b * 16 + at, pan=-.25, gain=.55)
        s.line(pluck, [(4, 74, 1), (5, 77, 1), (7, 74, 1), (12, 72, 1), (13, 74, 1), (20, 81, 1), (21, 79, 1), (23, 77, 1), (27, 74, 1), (28, 72, 2)], b, bus='lead', pan=.2, gain=.6)
    s.render('WIGGLE')
def robot():                                         # tiny square waves and hard stops: one move every half beat
    s = Song(120, bars=8); s.drums(kick, 'X...x.....x.x...', bus='kick'); s.drums(snare, '....x.......X...', bus='hit', gain=.75); s.drums(hat, 'x.x.x.x.x.x.x.xx', pan=.2, gain=.8); s.drums(snap, '..x...x...x...x.', bus='hit', pan=-.3, gain=.7)
    for b in range(0, 8, 2):
        s.line(square, [(i, 45 if i < 16 else 41 if i < 24 else 43, .9) for i in (0, 2, 3, 6, 8, 10, 11, 14, 16, 18, 19, 22, 24, 26, 27, 30)], b, gain=1.5)
        s.line(square, [(0, 81, .8), (2, 81, .8), (4, 84, .8), (6, 88, 1.6), (10, 86, .8), (12, 84, .8), (14, 83, .8), (16, 81, .8), (18, 77, .8), (20, 81, .8), (22, 84, 1.6), (26, 83, .8), (28, 79, 1.8)], b, bus='lead', pan=.15, gain=1.1)
        for i in range(4): t = T(.09); s.add(np.sin(2 * np.pi * np.cumsum(1500 + 900 * np.sin(2 * np.pi * (18 + 9 * i) * t)) / SR) * env(len(t), .003, .1) * .3, b * 16 + 29 + i * .75, bus='lead', pan=-.3)
    s.render('ROBOT', wet=.3)
def disco():                                         # four on the floor, octave bass and strings in E minor
    s = Song(120, bars=8); s.drums(kick, 'X...X...X...X...', bus='kick'); s.drums(clap, '....x.......x...', bus='hit'); s.drums(lambda v: hat(v, True), '..x...x...x...x.', pan=.2, gain=.9); s.drums(hat, 'x..xx..xx..xx..x', pan=-.2, gain=.6)
    for b, (r, ch) in enumerate([(40, (64, 67, 71, 74)), (45, (64, 67, 69, 73)), (38, (62, 66, 69, 73)), (43, (62, 66, 67, 71))] * 2):
        s.line(funk, [(i, r + (12 if i % 4 == 2 else 0) + (7 if i == 14 else 0), 1.5) for i in range(0, 16, 2)], b, gain=.75)
        x = sum(saw(hz(n + 12), T(s.step * 15), c) for n in ch for c in (-7, 6)) / 8; s.add(filt(x, 'bandpass', [500, 4200]) * env(len(x), .12, 3, .7, .2) * .7, b * 16, pan=-.15, gain=.6)
        for at in (3, 6, 11, 14): s.add(keys(ch, s.step), b * 16 + at, pan=.35, gain=.55)
    for b in (0, 4): s.line(whistle, [(0, 83, 3), (4, 86, 2), (6, 83, 2), (8, 81, 4), (14, 79, 2), (16, 81, 3), (20, 85, 3), (24, 81, 6), (32, 78, 3), (36, 81, 2), (38, 85, 2), (40, 86, 5), (48, 83, 3), (52, 81, 2), (54, 78, 2), (56, 79, 6)], b, bus='lead', gain=.55)
    s.render('DISCO')
def hype():                                          # stadium trap: big hits, claps and shouts
    s = Song(2 * 60 / .86, bars=8); s.drums(kick, 'X.....x...X.....', bus='kick'); s.drums(clap, '........X.......', bus='hit', gain=1.2); s.drums(snare, '........x.....oo', bus='hit', gain=.5); s.drums(hat, 'x.x.x.xxx.x.xxxx', pan=.25, gain=.8)
    for b in range(8): 
        r = (36, 36, 32, 34)[b % 4]; s.line(sub, [(0, r, 5), (6, r, 3), (10, r, 5, 1., r + 3 if b % 2 else None)], b, gain=1.05); s.drums(hey, 'x...x...' if b % 4 == 3 else '....x...', [b], bus='hit', gain=.7)
        for at, d in ((0, 2.5), (3, 1.2), (6, 1.8)): s.add(brass({36: (60, 63, 67), 32: (60, 63, 68), 34: (62, 65, 70)}[r], s.step * d), b * 16 + at, gain=.85, pan=.1)
    for b in (0, 4): s.line(square, [(8, 75, 1), (10, 79, 1), (12, 84, 2), (24, 82, 1), (26, 79, 1), (28, 75, 2), (40, 75, 1), (42, 80, 1), (44, 84, 2), (56, 86, 1), (58, 82, 1), (60, 79, 2)], b, bus='lead', gain=1.1, pan=-.2)
    s.render('HYPE')
def twist():                                         # quick rock and roll in F with a walking bass
    s = Song(2 * 60 / .77, bars=12, swing=.28); s.drums(kick, 'X...x...X...x...', bus='kick', gain=.85); s.drums(snare, '....X..o....X...', bus='hit', gain=.85); s.drums(hat, 'x.x.x.x.x.x.x.x.', pan=.25)
    for b, r in enumerate([41, 41, 41, 41, 46, 46, 41, 41, 48, 46, 41, 48]):
        s.line(funk, [(i * 4, r + n, 3.4) for i, n in enumerate((0, 4, 7, 9))], b, gain=.9); ch = (r + 24, r + 28, r + 31)
        for at in (2, 6, 10, 14): s.add(keys(ch, s.step * 1.3), b * 16 + at, pan=-.3, gain=.5)
        if b % 4 in (0, 1, 2): s.line(lambda m, d: brass((m,), d), [(at, r + 24 + n, d) for at, n, d in (((0, 7, 2), (3, 9, 1), (4, 7, 2), (8, 4, 3), (12, 0, 3)) if b % 2 == 0 else ((2, 0, 1), (4, 3, 1), (5, 4, 3), (10, 7, 4)))], b, bus='lead', pan=.2, gain=.62)
    s.render('TWIST', wet=.35)
def shaabi():                                        # an Egyptian street wedding: goblet drums on a maqsum beat, a reed pipe in Hijaz on D
    s = Song(120, bars=8); s.drums(dom, 'X.......X.......', bus='kick', gain=1.05); s.drums(dom, '................', [], bus='kick'); s.drums(tak, '..X...X.....X...', bus='hit', gain=.9); s.drums(lambda v: tak(v, 980), 'o..oo..oo.oo.ooo', bus='hit', pan=.35, gain=.5); s.drums(shaker, 'xoxxxoxxxoxxxoxx', pan=-.3, gain=1.1); s.drums(clap, '....x.......x...', bus='hit', gain=.55); s.drums(kick, 'x...x...x...x...', bus='kick', gain=.5)
    a = [(0, 74, 1.6), (2, 75, .9), (3, 78, 1.8), (5, 79, .9), (6, 78, 1.8), (8, 75, .9), (9, 78, .9), (10, 75, .9), (11, 74, 2.6), (16, 74, .9), (17, 75, .9), (18, 78, .9), (19, 79, .9), (20, 81, 2.7), (24, 79, .9), (25, 78, .9), (26, 75, .9), (27, 78, .9), (28, 75, .9), (29, 74, 2.8)]
    c = [(0, 81, 1.8), (2, 82, .9), (3, 81, .9), (4, 79, 1.8), (6, 81, 1.8), (8, 79, .9), (9, 78, .9), (10, 79, 1.7), (12, 78, 3.4), (16, 78, .9), (17, 79, .9), (18, 78, .9), (19, 75, .9), (20, 78, 1.8), (22, 75, 1.8), (24, 74, .9), (25, 75, .9), (26, 72, .9), (27, 75, .9), (28, 74, 3.6)]
    for b, tune in ((0, a), (2, a), (4, c), (6, a)):
        s.line(lambda m, d: reed(m, d, 1., -.6), tune, b, bus='lead', gain=.8); s.line(sub, [(0, 38, 2), (4, 38, 1.5), (6, 39, 1.5), (8, 38, 3), (12, 36, 3), (16, 38, 2), (20, 43, 1.5), (22, 42, 1.5), (24, 39, 3), (28, 38, 3)], b, gain=.7)
        if b >= 2: s.line(square, [(i, m - 12, d) for i, m, d in tune], b, bus='lead', pan=-.3, gain=.7)
    for b in range(1, 8, 2): s.add(hey(1., 250), b * 16 + 12, bus='hit', gain=.7); s.add(hey(1., 215), b * 16 + 14, bus='hit', gain=.6)
    s.render('SHAABI', duck=.35)
ALL = dict(FLOSS=floss, WIGGLE=wiggle, ROBOT=robot, DISCO=disco, HYPE=hype, TWIST=twist, SHAABI=shaabi)
def one(name, x, rate='64k'):                         # single sounds, next to the recorded ones
    x = np.asarray(x); x = x / np.abs(x).max() * .8; x[-900:] *= np.linspace(1, 0, 900)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', rate, os.path.join(OUT, '..', 'sounds', f'{name}.mp3')], input=x.astype('<f4').tobytes(), check=True); print(name, len(x) / SR)
def mix(length, parts): x = np.zeros(int(length * SR)); [x.__setitem__(slice(int(at * SR), int(at * SR) + len(p)), x[int(at * SR):int(at * SR) + len(p)] + p[:max(0, len(x) - int(at * SR))]) for at, p in parts]; return x
def sounds():
    one('applause', filt(mix(2.3, [(max(0, i * .24 + rng.normal(0, .012)), clap(1.)) for i in range(8)]), 'highpass', 500))
    one('cheer', mix(1.9, [(rng.uniform(0, .5), hey(rng.uniform(.4, 1), rng.uniform(170, 330)) ) for _ in range(12)] + [(.1 + i * .13 + rng.uniform(0, .1), clap(.5)) for i in range(11)]))
    def ha(f, v): t = T(.15); p = np.cumsum(f * (1.12 - .8 * t)) / SR % 1; b = (2 * p - 1) + rng.normal(0, .5, len(t)) * np.exp(-t * 40); return sum(filt(b, 'bandpass', [a * .87, a * 1.13]) * g for a, g in ((820, 1.), (1350, .7), (2700, .3))) * np.sin(np.pi * np.minimum(t / .13, 1)) ** .7 * v
    one('laugh', mix(1.7, [(i * .185 + .02 * (i % 3), ha(250 - i * 9, (.7, 1, .95, .9, .8, .65, .5, .35)[i])) for i in range(8)]))
    t = T(1.1); one('whizz', (np.sin(2 * np.pi * np.cumsum(700 + 1500 * t ** 1.5) / SR) * .25 + filt(rng.normal(0, 1, len(t)), 'bandpass', [1500, 5000]) * .35) * np.minimum(t / .05, 1) * (1 - t / 1.1) ** .6, '48k')
    t = T(1.9); crackle = np.zeros(len(t)); [crackle.__setitem__(slice(i, i + 160), rng.normal(0, 1, 160) * np.linspace(1, 0, 160) * rng.uniform(.1, .45)) for i in (SR * (.25 + 1.4 * rng.random(130) ** 1.5)).astype(int)]
    one('boom', filt(rng.normal(0, 1, len(t)), 'lowpass', 500) * np.exp(-t * 4.5) * 2.4 + np.sin(2 * np.pi * np.cumsum(60 + 90 * np.exp(-t * 20)) / SR) * np.exp(-t * 6) + filt(crackle, 'highpass', 2500) * np.exp(-t * 1.5))
ALL['SOUNDS'] = sounds
for n in (sys.argv[1:] or ALL): room = None; rng = np.random.default_rng(7); ALL[n]()
