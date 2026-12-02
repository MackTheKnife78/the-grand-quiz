"""Instrument presets (channels) and arranging building blocks shared by every cue."""
import random
from engine import Pitched, kit, Score
from theory import Chord, voice, walk, mel, near

_K = None
def KIT():
    global _K
    if _K is None: _K = kit()
    return _K

def ch(**kw): return kw

def channels():
    """name -> channel preset. Gains are trims in dB after every sample is evened out; sends feed the room reverb."""
    P = Pitched
    return {
        'piano': ch(inst=P('vcsl/Steinway', vel_range=22, release=.35), pan=-.12, send=.18, hp=45),
        'pianoL': ch(inst=P('vcsl/Steinway', vel_range=22, release=.35), pan=-.22, send=.18, hp=45),  # left hand on its own bus (polish)
        'rhodes': ch(inst=P('jrhodes/Mono', vel_range=12, release=.35), pan=.15, send=.2, hp=60),
        'vibes': ch(inst=P('vcsl/VibesSoft', vel_range=16, release=1.6), pan=.3, send=.28, hp=120),
        'vibesH': ch(inst=P('vcsl/VibesHard', vel_range=16, release=1.4), pan=.3, send=.28, hp=120),
        'bass': ch(inst=P('smolken/Pizz', vel_range=10, release=.12), pan=0, send=.05, hp=32, gain=1),
        'tpt': ch(inst=P('vsco/TrumpetSus', vel_range=10, release=.16, attack=.012), pan=.18, send=.24, hp=150),
        'tptS': ch(inst=P('vsco/TrumpetStac', vel_range=10, release=.1), pan=.18, send=.24, hp=150),
        'tpt2': ch(inst=P('vsco/TrumpetSus', vel_range=10, release=.16, attack=.012, tune=-6), pan=.32, send=.26, hp=150),
        'tpt2S': ch(inst=P('vsco/TrumpetStac', vel_range=10, release=.1, tune=-6), pan=.32, send=.26, hp=150),
        'tbn': ch(inst=P('vsco/TromboneSus', vel_range=10, release=.18, attack=.015), pan=-.28, send=.24, hp=70),
        'tbnS': ch(inst=P('vsco/TromboneStac', vel_range=10, release=.1), pan=-.28, send=.24, hp=70),
        'tbn2': ch(inst=P('vsco/TromboneSus', vel_range=10, release=.18, attack=.015, tune=5), pan=-.42, send=.26, hp=70),
        'tbn2S': ch(inst=P('vsco/TromboneStac', vel_range=10, release=.1, tune=5), pan=-.42, send=.26, hp=70),
        'horn': ch(inst=P('vsco/FHornSus', vel_range=12, release=.3, attack=.03), pan=-.35, send=.34, hp=60),
        'tuba': ch(inst=P('vsco/TubaStac', vel_range=10, release=.12), pan=-.1, send=.15, hp=30),
        'sax': ch(inst=P('vcsl/TenorSax', vel_range=12, release=.15, attack=.01), pan=-.12, send=.22, hp=90),
        'saxS': ch(inst=P('vcsl/TenorSaxStac', vel_range=12, release=.1), pan=-.12, send=.22, hp=90),
        'vln': ch(inst=P('vsco/ViolinEnsSusVib', vel_range=12, release=.45, attack=.09), pan=-.3, send=.32, hp=150),
        'vla': ch(inst=P('vsco/ViolaEnsSusVib', vel_range=12, release=.45, attack=.09), pan=.1, send=.32, hp=110),
        'vc': ch(inst=P('vsco/CelloEnsSusVib', vel_range=12, release=.45, attack=.08), pan=.3, send=.3, hp=50),
        'vlnP': ch(inst=P('vsco/ViolinEnsPizz', vel_range=12, release=.2), pan=-.3, send=.28, hp=150),
        'vcP': ch(inst=P('vsco/CelloEnsPizz', vel_range=12, release=.2), pan=.3, send=.24, hp=50),
        'cbP': ch(inst=P('vsco/ContrabassPizz', vel_range=10, release=.2), pan=.1, send=.15, hp=30),
        'vlnSp': ch(inst=P('vsco/ViolinEnsSpic', vel_range=12, release=.12), pan=-.3, send=.28, hp=150),
        'vlaSp': ch(inst=P('vsco/ViolaEnsSpic', vel_range=12, release=.12), pan=.1, send=.28, hp=110),
        'vcSp': ch(inst=P('vsco/CelloEnsSpic', vel_range=12, release=.12), pan=.3, send=.24, hp=50),
        'cbSp': ch(inst=P('vsco/ContrabassSpic', vel_range=12, release=.12), pan=.1, send=.18, hp=30),
        'vlnTr': ch(inst=P('vsco/ViolinEnsTrem', vel_range=12, release=.4, attack=.1), pan=-.3, send=.32, hp=150),
        'clar': ch(inst=P('vsco/ClarinetSus', vel_range=12, release=.2, attack=.02), pan=.2, send=.28, hp=120),
        'flute': ch(inst=P('vsco/FluteSusVib', vel_range=12, release=.25, attack=.03), pan=.25, send=.3, hp=200),
        'fluteS': ch(inst=P('vsco/FluteStac', vel_range=12, release=.1), pan=.25, send=.3, hp=200),
        'harp': ch(inst=P('vsco/Harp', vel_range=14, release=1.2), pan=-.4, send=.3, hp=60),
        'marimba': ch(inst=P('vsco/Marimba', vel_range=14, release=.5), pan=-.2, send=.22, hp=80),
        'xylo': ch(inst=P('vsco/Xylophone', vel_range=14, release=.4, keyshift=12), pan=.35, send=.25, hp=200),
        'glock': ch(inst=P('vcsl/Glock', vel_range=14, release=1.0, keyshift=12), pan=.4, send=.3, hp=400),
        'timp': ch(inst=P('vsco/Timpani', vel_range=16, release=1.2), pan=-.05, send=.3, hp=30),
        'drums': ch(inst=KIT(), pan=0, send=.14, hp=30,
                    panmap={'ride': .35, 'bell': .35, 'hat': -.3, 'hatp': -.3, 'hato': -.3, 'crash': -.4, 'crashs': -.4, 'swell': .4,
                            'tomh': .2, 'toml': -.2, 'tri': .5, 'trim': .5, 'shk': .45, 'shku': .45, 'clap': 0, 'wood': .25, 'woodh': .25}),
    }

# ---------------------------------------------------------------- harmony helpers
def prog(bars, t=0):
    """bars: list of strings ('C6', 'Em7 A7', 'Dm7 . G7 .') -> (beats: Chord per beat, segs: [(beat, dur, Chord)])."""
    beats, segs = [], []
    for b, bar in enumerate(bars):
        toks = bar.split()
        n = len(toks)
        lens = {1: [4], 2: [2, 2], 3: [2, 1, 1], 4: [1, 1, 1, 1]}[n]
        x = b * 4
        for tok, l in zip(toks, lens):
            if tok == '.':
                c = segs[-1][2]; segs[-1] = (segs[-1][0], segs[-1][1] + l, c)
            else:
                c = Chord(tok, t); segs.append((x, l, c))
            beats += [c] * l; x += l
    return beats, segs

def chord_at(segs, beat):
    for s0, d, c in segs:
        if s0 <= beat < s0 + d: return c
    return segs[-1][2]

def close_below(top, chord, n=3, lo=40):
    """four-way close: n chord tones directly under a melody note (section soli)."""
    pcs = set(chord.rootless()) | set(chord.tones())
    out, x = [], top - 1
    while len(out) < n and x > lo:
        if x % 12 in pcs and x % 12 != top % 12 and (not out or out[-1] - x >= 2 or len(out) == 0):
            out.append(x)
        x -= 1
    return out

# ---------------------------------------------------------------- parts
def melody(S, inst, text, start=0, t=0, vel=90, short=None, oct=0, accent=8, legato=.95, shape=True, hum=.01, only=None):
    notes, _ = mel(text)
    for b, ns, d in notes:
        if only and not (only[0] <= b < only[1]): continue
        beat = start + b
        v = vel + (accent if b % 2 == 0 else accent / 2 if b % 1 == 0 else 0)
        if shape and d >= 1.5: v -= 4
        for n in ns:
            name = short if (short and d <= .5) else inst
            S.add(name, beat, n + t + 12 * oct, d * legato if d > .5 else d * .8, v, hum=hum)
    return notes

def walking(S, inst, beats, lo=28, hi=48, vel=88, seed=3, start=0, dur=.92):
    notes = walk(beats, lo, hi, random.Random(seed))
    for i, n in enumerate(notes):
        v = vel + (6 if i % 4 in (1, 3) else 0)
        S.add(inst, start + i, n, dur, v, swing=False, hum=.006)

def two_feel(S, inst, segs, lo=28, hi=48, vel=86, pickups=True, start=0, seed=4):
    rng = random.Random(seed)
    prev = None
    for k, (b, d, c) in enumerate(segs):
        r = near(c.bass, prev if prev else 36, lo, hi); prev = r
        S.add(inst, start + b, r, min(d, 2) * .95, vel, swing=False, hum=.006)
        if d >= 4:
            f = near((c.root + 7) % 12, r, lo, hi)
            S.add(inst, start + b + 2, f, 1.4 if pickups else 1.9, vel - 4, swing=False, hum=.006)
            if pickups and rng.random() < .6:
                nx = segs[(k + 1) % len(segs)][2]
                tgt = near(nx.bass, f, lo, hi)
                S.add(inst, start + b + 3.5, tgt + rng.choice([-1, 1]), .45, vel - 10, hum=.006)
        elif d >= 2 and d < 4 and pickups and rng.random() < .3:
            S.add(inst, start + b + 1.5, near((c.root + 7) % 12, r, lo, hi), .4, vel - 12, hum=.006)

COMP = {  # rhythm cells for keyboard comping, (beat offset, length) within a bar
    'charleston': [(0, 1.3), (1.5, .4)],
    'push': [(1.5, .4), (3.5, 1.4)],
    'two': [(0, .8), (2, .8)],
    'off': [(.5, .4), (2.5, .9)],
    'long': [(0, 3.6)],
    'late': [(1, .9), (2.5, .5)],
}
def comp(S, inst, segs, bars, lo=55, hi=72, vel=62, cells=('charleston', 'push', 'off', 'two', 'late'), seed=2, start=0, rootless=True, roll=.012):
    rng = random.Random(seed)
    prev = None
    for b in range(bars):
        cell = COMP[rng.choice(cells)]
        for off, ln in cell:
            beat = b * 4 + off
            look = beat + (.5 if off % 1 == .5 and off >= 3.5 else 0)  # anticipations take the next chord
            c = chord_at(segs, look % (bars * 4))
            pcs = c.rootless() if rootless else c.tones()
            v = voice(pcs, lo, hi, prev); prev = v
            for i, n in enumerate(v):
                S.add(inst, start + beat, n, ln, vel - 3 + i * 2, hum=.006)
                S.ev[-1] = S.ev[-1][:1] + (S.ev[-1][1] + i * roll * rng.random(),) + S.ev[-1][2:]

def pads(S, insts, segs, ranges, vel=60, start=0, maxspan=16, legato=1.0, use='tones'):
    """sustained chords across sections: insts list matched with ranges [(lo,hi)], voiced together."""
    prev = {}
    for b, d, c in segs:
        pcs = c.tones() if use == 'tones' else c.rootless()
        for inst, (lo, hi) in zip(insts, ranges):
            v = voice(pcs, lo, hi, prev.get(inst), maxspan=maxspan) if hi - lo > 3 else [near(c.bass, (lo + hi) // 2, lo, hi)]
            prev[inst] = v
            for n in v: S.add(inst, start + b, n, d * legato, vel, swing=False, hum=.012, vhum=3)

def section_hits(S, parts, segs, hits, top_range=(70, 79), vel=96, start=0, short=True):
    """brass stabs: hits=[(beat, dur)] ; parts=[(long, short, (lo,hi))] voiced from the top down."""
    for beat, dur in hits:
        c = chord_at(segs, beat)
        pcs = c.rootless()
        allv = voice(pcs, top_range[0] - 12, top_range[1], None, maxspan=12)
        for (lng, sh, (lo, hi)), n in zip(parts, reversed(allv)):
            while n > hi: n -= 12
            while n < lo: n += 12
            S.add(sh if (short and dur <= .6) else lng, start + beat, n, dur, vel, hum=.007)

def swing_drums(S, bars, vel=70, start=0, fills=(), crash=(0,), kick='feather', snare_comp=.25, ride_v=1.0, seed=6, hat=True, brushes=False):
    rng = random.Random(seed)
    for b in range(bars):
        x = start + b * 4
        # ride: ding, ding-da ding, ding-da
        for o, a in ((0, 0), (1, 6), (1.5, -10), (2, 0), (3, 6), (3.5, -10)):
            if brushes:
                S.add('drums', x + o, 'shk' if o % 1 == 0 else 'shku', .3, (vel - 8 + a) * ride_v, hum=.005)
            else:
                S.add('drums', x + o, 'ride', 1, (vel + a) * ride_v, hum=.005)
        if hat:
            S.add('drums', x + 1, 'hatp', .3, vel - 4, swing=False, hum=.004); S.add('drums', x + 3, 'hatp', .3, vel - 4, swing=False, hum=.004)
        if kick == 'feather':
            for o in range(4): S.add('drums', x + o, 'kick', .5, vel - 38, swing=False, hum=.004, vhum=3)
        elif kick == 'sparse':
            S.add('drums', x, 'kick', .5, vel - 12, swing=False, hum=.004)
            if rng.random() < .4: S.add('drums', x + 2.5, 'kick', .5, vel - 18, hum=.004)
        if b in fills:
            for o in (2, 2.5, 3, 3.5): S.add('drums', x + o, 'snare', .3, vel - 6 + (o - 2) * 10, hum=.004)
            S.add('drums', x + 3.5, 'kick', .5, vel - 2, hum=.004)
        elif snare_comp:
            for o in (.5, 1.5, 2.5, 3.5):
                if rng.random() < snare_comp: S.add('drums', x + o, 'ghost', .3, vel - 24 + rng.randint(-4, 6), hum=.006)
        if b in crash:
            S.add('drums', x, 'crash', 2, vel + 6, swing=False, hum=.003); S.add('drums', x, 'kick', .5, vel, swing=False)

def pop_drums(S, bars, vel=70, start=0, fills=(), crash=(0,), back='snare', hats=8, seed=7, kick=(0, 2), shaker=False):
    rng = random.Random(seed)
    for b in range(bars):
        x = start + b * 4
        step = 4 / hats
        for i in range(hats):
            o = i * step
            if hats > 0: S.add('drums', x + o, 'hat', .3, vel - 10 + (8 if o % 1 == 0 else 0), swing=False, hum=.004)
        for o in kick: S.add('drums', x + o, 'kick', .5, vel - 2, swing=False, hum=.003)
        if rng.random() < .35: S.add('drums', x + 3.5 if 2 in kick else x + 2.5, 'kick', .5, vel - 14, hum=.004)
        if back:
            for o in (1, 3): S.add('drums', x + o, back, .4, vel - (8 if back == 'snare' else 0), swing=False, hum=.004)
        if shaker:
            for i in range(8): S.add('drums', x + i * .5, 'shk' if i % 2 == 0 else 'shku', .25, vel - 16 + (6 if i % 2 else 0), hum=.004)
        if b in fills:
            for o in (3, 3.25, 3.5, 3.75): S.add('drums', x + o, 'snare', .25, vel - 10 + (o - 3) * 20, swing=False, hum=.003)
        if b in crash:
            S.add('drums', x, 'crash', 2, vel + 6, swing=False, hum=.003)

def brass4(S, b, top, chord, d, vel, parts=('tpt2', 'tbn', 'tbn2'), short=False):
    """Section voicing under a lead note: four-way close, then drop-2-and-4 (2nd and 4th voices down an octave)
    so trumpets and trombones each sit in their own register."""
    h = close_below(top, chord, 3)
    if len(h) < 3: return
    v = [h[1], h[0] - 12, h[2] - 12]  # 2nd trumpet takes voice 3; voices 2 and 4 drop an octave to the trombones
    for p, n in zip(parts, v):
        S.add(p + ('S' if short else ''), b, n, d, vel, hum=.008)
