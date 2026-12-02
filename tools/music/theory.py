"""Small music-theory toolkit: chord symbols, voicings with voice leading, walking bass, melody strings."""
import itertools, re
from fractions import Fraction

PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
QUAL = {
    '': [0, 4, 7], 'm': [0, 3, 7], '6': [0, 4, 7, 9], 'm6': [0, 3, 7, 9], 'maj7': [0, 4, 7, 11], 'm7': [0, 3, 7, 10],
    '7': [0, 4, 7, 10], 'm7b5': [0, 3, 6, 10], 'dim7': [0, 3, 6, 9], '9': [0, 4, 7, 10, 14], 'maj9': [0, 4, 7, 11, 14],
    'm9': [0, 3, 7, 10, 14], '7b9': [0, 4, 7, 10, 13], '7sus': [0, 5, 7, 10], 'sus4': [0, 5, 7], '69': [0, 4, 7, 9, 14],
    'add9': [0, 4, 7, 14], '13': [0, 4, 7, 10, 14, 21], 'mmaj7': [0, 3, 7, 11], 'aug': [0, 4, 8], '7#5': [0, 4, 8, 10],
    'm11': [0, 3, 7, 10, 14, 17], '7#9': [0, 4, 7, 10, 15],
}
# rootless / colour voicings (intervals above the root) used by keyboards and sections
ROOTLESS = {
    '': [0, 4, 7], 'm': [0, 3, 7], '6': [4, 7, 9, 14], 'm6': [3, 7, 9, 14], 'maj7': [4, 7, 11, 14], 'm7': [3, 7, 10, 14],
    '7': [4, 9, 10, 14], 'm7b5': [3, 6, 10, 12], 'dim7': [0, 3, 6, 9], '9': [4, 9, 10, 14], 'maj9': [4, 7, 11, 14],
    'm9': [3, 7, 10, 14], '7b9': [4, 7, 10, 13], '7sus': [5, 7, 10, 14], 'sus4': [0, 5, 7], '69': [4, 7, 9, 14],
    'add9': [4, 7, 12, 14], '13': [4, 9, 10, 14], 'mmaj7': [3, 7, 11, 14], 'aug': [0, 4, 8], '7#5': [4, 8, 10, 14],
    'm11': [3, 7, 10, 17], '7#9': [4, 10, 15],
}
NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

def pc(name):
    p = PC[name[0]]
    for ch in name[1:]:
        p += 1 if ch == '#' else -1 if ch == 'b' else 0
    return p % 12

def parse(sym):
    m = re.fullmatch(r'([A-G][#b]?)([^/]*)(?:/([A-G][#b]?))?', sym)
    root, q, bass = m.group(1), m.group(2), m.group(3)
    return pc(root), q, (pc(bass) if bass else pc(root))

class Chord:
    def __init__(s, sym, t=0):
        r, q, b = parse(sym)
        s.sym, s.root, s.q, s.bass = sym, (r + t) % 12, q, (b + t) % 12
        s.iv = QUAL[q]
    @property
    def pcs(s): return sorted({(s.root + i) % 12 for i in s.iv})
    def tones(s): return [(s.root + i) % 12 for i in s.iv[:4]]
    def name(s):
        n = NAMES[s.root] + s.q
        return n + ('/' + NAMES[s.bass] if s.bass != s.root else '')
    def rootless(s): return [(s.root + i) % 12 for i in ROOTLESS[s.q]]
    def scale(s):
        """chord-scale pitch classes for passing tones"""
        q = s.q
        if q.startswith('m7b5'): st = [0, 2, 3, 5, 6, 8, 10]
        elif q.startswith('dim'): st = [0, 2, 3, 5, 6, 8, 9, 11]
        elif q.startswith('m'): st = [0, 2, 3, 5, 7, 9, 10]
        elif q in ('maj7', 'maj9', '6', '69', '', 'add9'): st = [0, 2, 4, 5, 7, 9, 11]
        elif 'sus' in q: st = [0, 2, 5, 7, 9, 10]
        else: st = [0, 2, 4, 5, 7, 9, 10]
        return [(s.root + i) % 12 for i in st]

def place(p, lo, hi):
    """all midi notes of pitch class p inside [lo,hi]"""
    return [n for n in range(lo, hi + 1) if n % 12 == p]

def voice(pcs, lo, hi, prev=None, maxspan=14, top=None):
    """choose one note per pitch class inside [lo,hi] with the smallest movement from prev (voice leading)."""
    opts = [place(p, lo, hi) for p in pcs]
    best, bc = None, 1e9
    centre = (lo + hi) / 2
    for combo in itertools.product(*opts):
        c = sorted(combo)
        if len(set(c)) < len(c) or c[-1] - c[0] > maxspan: continue
        if any(b - a < 1 for a, b in zip(c, c[1:])): continue
        if top is not None and c[-1] != top and top % 12 in [x % 12 for x in c]: continue
        if prev and len(prev) == len(c): cost = sum(abs(a - b) for a, b in zip(c, prev))
        else: cost = abs(sum(c) / len(c) - centre) * 2
        # avoid minor-second clusters at the bottom (mud)
        if c[1] - c[0] == 1 and c[0] < 60: cost += 6
        if cost < bc: bc, best = cost, c
    if best is None:
        best = sorted(place(p, lo, hi + 12)[0] for p in pcs)
    return list(best)

def near(p, target, lo=0, hi=127):
    c = [n for n in range(lo, hi + 1) if n % 12 == p % 12]
    return min(c, key=lambda n: abs(n - target))

def walk(chords, lo=28, hi=50, rng=None, start=None):
    """Walking bass, four to the bar. chords: list per beat of Chord objects (len multiple of 4).
    Beat 1 of each chord = root (or slash bass); middle beats = chord/scale tones; last beat before a change =
    chromatic or scale approach into the next root."""
    import random
    rng = rng or random.Random(5)
    out = []
    prev = start if start is not None else near(chords[0].bass, 36, lo, hi)
    n = len(chords)
    for i, ch in enumerate(chords):
        nxt = chords[(i + 1) % n]
        first = i == 0 or chords[i - 1] is not ch
        last = nxt is not ch
        if first:
            note = near(ch.bass, prev, lo, hi)
            if abs(note - prev) > 7 and lo <= note - 12 * (1 if note > prev else -1) <= hi:
                note = note - 12 if note > prev else note + 12
        elif last:
            tgt = near(nxt.bass, prev, lo + 1, hi - 1)
            cands = [tgt - 1, tgt + 1, tgt + 7 - 12 if tgt + 7 - 12 >= lo else tgt + 7]
            # prefer chromatic approach, sometimes the fifth above
            note = rng.choice([cands[0], cands[1], cands[0], cands[2]])
            if note == prev: note = cands[1] if note != cands[1] else cands[0]
        else:
            tones = ch.tones() + ch.scale()
            opts = [near(p, prev + d, lo, hi) for p in tones for d in (-5, -2, 2, 5)]
            opts = [o for o in opts if 1 <= abs(o - prev) <= 7]
            note = rng.choice(opts) if opts else near(ch.tones()[2], prev, lo, hi)
        note = max(lo, min(hi, note))
        out.append(note); prev = note
    return out

NOTE_RE = re.compile(r'([A-G][#b]?)(-?\d)')
def midi(name):
    m = NOTE_RE.fullmatch(name)
    return pc(m.group(1)) + (int(m.group(2)) + 1) * 12

def mel(s):
    """'E5:.5 G5:.5 A5:1.5 r:1 [C5,E5]:2' -> list of (beat, [notes], dur). '~' after a dur ties into the next note."""
    out, t = [], 0.0
    for tok in s.split():
        n, d = tok.rsplit(':', 1)
        d = float(Fraction(d))
        if n != 'r':
            ns = [midi(x) for x in n.strip('[]').split(',')]
            out.append((t, ns, d))
        t += d
    return out, t
