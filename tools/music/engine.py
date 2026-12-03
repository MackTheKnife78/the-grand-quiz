"""Offline sample-playback renderer for The Grand Quiz score.
Recorded instrument samples (assets-src/samples, see docs/music/AUDIO-SOURCES.md) are pitched, layered by velocity,
humanised, mixed with a convolution reverb and written as 44.1 kHz stereo. No synthesis, no compression or limiting:
the master only gets a gain trim so the loudest peak stays under -1 dBFS.
"""
import os, json, math, random, subprocess, functools
from fractions import Fraction
import numpy as np
from scipy.signal import resample_poly, fftconvolve, butter, sosfilt

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SMP = os.path.join(ROOT, 'assets-src', 'samples')
CACHE = os.path.join(ROOT, 'assets-src', 'cache2')
REG = json.load(open(os.path.join(SMP, 'instruments.json')))

def db(x): return 10 ** (x / 20)

@functools.lru_cache(maxsize=None)
def load(rel):
    """Decode a sample file to float32 stereo at SR (cached as .npy)."""
    os.makedirs(CACHE, exist_ok=True)
    c = os.path.join(CACHE, rel.replace('/', '__') + '.npy')
    if os.path.exists(c): return np.load(c)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(SMP, rel), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    a = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()
    # trim silence before the attack (first point above -36 dB of the peak, keeping 2 ms) so every note speaks on time
    m = np.abs(a).max(axis=1)
    i = int(np.argmax(m > m.max() * 0.016)) if m.max() > 0 else 0
    a = a[max(0, i - int(.002 * SR)):]
    np.save(c, a)
    return a

@functools.lru_cache(maxsize=None)
def level(rel):
    """Loudness of a sample: the loudest 100 ms RMS window (used to even out samples before velocity is applied)."""
    a = load(rel)
    m = a.mean(axis=1)
    w = int(SR * .1)
    if len(m) < w: return float(np.sqrt((m ** 2).mean()) + 1e-9)
    c = np.concatenate([[0.0], np.cumsum(m.astype(np.float64) ** 2)])
    e = (c[w:] - c[:-w]) / w
    return float(np.sqrt(max(e.max(), 0)) + 1e-9)

MAXS = 14.0  # longest note we ever need (s)
@functools.lru_cache(maxsize=None)
def _pitched(rel, semis, offset):
    a = load(rel)  # (sfz offsets are superseded by the onset trim in load)
    if abs(semis) < 1e-6: return a[:int(MAXS * SR)]
    r = 2 ** (semis / 12)
    a = a[:int(MAXS * SR * r) + 64]
    f = Fraction(1 / r).limit_denominator(120)
    return resample_poly(a, f.numerator, f.denominator, axis=0).astype(np.float32)
def pitched(rel, semis, offset, maxlen):
    """Sample shifted by `semis` semitones (windowed-sinc polyphase resampling), at most maxlen output samples."""
    return _pitched(rel, semis, offset)[:maxlen]

class Pitched:
    """A multisampled instrument from an sfz region map. Velocity picks the layer (timbre) and sets the level."""
    def __init__(s, src, vel_range=18.0, release=.25, attack=0.0, maxdur=None, tune=0.0, lo=None, hi=None, keyshift=0):
        # keyshift: some maps list mallet samples at written pitch; shift so `note` is the sounding pitch
        s.regs = [dict(r, key=r['key'] + keyshift, lo=r['lo'] + keyshift, hi=r['hi'] + keyshift) for r in REG[src]]
        s.vr, s.rel, s.att, s.maxdur, s.tune = vel_range, release, attack, maxdur, tune
        s.norm = {}
    def pick(s, n, v):
        c = [r for r in s.regs if r['lo'] <= n <= r['hi'] and r['lovel'] <= v <= r['hivel']]
        if not c: c = [r for r in s.regs if r['lovel'] <= v <= r['hivel']] or s.regs
        return min(c, key=lambda r: (abs(r['key'] - n), -r['hivel']))
    relscale = 1.0  # polish pass: shorter, cleaner note ends
    def note(s, n, v, dur, rng):
        r = s.pick(n, v)
        semis = n - r['key'] + (r['tune'] + s.tune) / 100.0
        tail = s.rel * s.relscale
        L = int(SR * (dur + tail * 1.2 + .02))
        if s.maxdur: L = min(L, int(SR * s.maxdur))
        a = pitched(r['file'], round(semis, 4), r['offset'], L).copy()
        g = db(-s.vr * (1 - v / 127.0) ** 1.4) * (.25 / level(r['file']))
        env = np.ones(len(a), dtype=np.float32)
        if s.att > 0:
            k = min(len(a), int(s.att * SR)); env[:k] = np.linspace(0, 1, k)
        else:
            k = min(len(a), 32); env[:k] = np.linspace(0, 1, k)
        d0 = int(dur * SR)
        if d0 < len(a):
            t = np.arange(len(a) - d0) / SR
            env[d0:] *= np.exp(-6.9 * t / max(.01, tail))
        k = min(len(a), int(.03 * SR)); env[len(a) - k:] *= np.linspace(1, 0, k)  # never end on a cut
        return a * (env * g)[:, None]

class Kit:
    """Unpitched hits: name -> list of velocity layers (soft..loud), each a list of round-robin files."""
    def __init__(s, pieces, vel_range=16.0, choke=None):
        s.p, s.vr, s.choke, s.rr = pieces, vel_range, choke or {}, {}
    def note(s, name, v, dur, rng):
        layers = s.p[name]
        i = min(len(layers) - 1, int(v / 128 * len(layers)))
        files = layers[i]
        k = s.rr.get(name, 0); s.rr[name] = k + 1
        f = files[k % len(files)]
        ch = getattr(s, 'xchoke', {}).get(name, s.choke.get(name))
        L = int(SR * (ch + .3 if ch else 8))
        a = pitched(f, 0.0, 0, L).copy()
        g = db(-s.vr * (1 - v / 127.0) ** 1.3) * (.25 / level(f))
        k = min(len(a), int(.03 * SR)); a[len(a) - k:] *= np.linspace(1, 0, k)[:, None]
        if ch:
            t = np.arange(len(a)) / SR
            a *= np.where(t < ch, 1, np.exp(-6.9 * (t - ch) / .3))[:, None].astype(np.float32)
        return a * g

def ls(d, pat=''):
    p = os.path.join(SMP, d)
    return sorted(os.path.join(d, f) for f in os.listdir(p) if pat in f and not f.endswith('.part'))

def kit():
    V = 'vcsl/'
    hh = lambda p: ls(V + 'Hi-Hat Cymbal', p)
    sn = lambda p: ls(V + 'Snare Drum, Modern 1', p)
    s3 = lambda p: ls(V + 'Snare Drum, Modern 3', p)
    cy = lambda p: ls(V + 'Suspended Cymbal 2', p)
    cr = lambda p: ls(V + 'Clash Cymbals 1', p)
    pieces = {
        'kick': [ls(V + 'Bass Drum 1', '_v2_'), ls(V + 'Bass Drum 1', '_v3_'), ls(V + 'Bass Drum 1', '_v5_'), ls(V + 'Bass Drum 1', '_v7_')],
        'snare': [sn('HitSN_v3'), sn('HitSN_v5'), sn('HitSN_v6'), sn('HitSN_v7'), sn('HitSN_v9')],
        'ghost': [sn('taps_v4')],
        'xstick': [s3('Xstick')],
        'rim': [s3('rimshot_v2'), s3('rimshot_v4')],
        'roll': [sn('rollSN_v2'), sn('rollSN_v4'), sn('rollSN_v5')],
        'hat': [hh('HitC_v1'), hh('HitC_v2'), hh('HitC_v3'), hh('HitC_v4')],
        'hatp': [hh('HiHat_Close')],
        'hato': [hh('HitO_')],
        'ride': [cy('hit_stick_pp'), cy('hit_stick_mp'), cy('hit_stick_mf')],
        'bell': [cy('hit_bell_p'), cy('hit_bell_f')],
        'swell': [cy('cresc_2.5s')],
        'crash': [cr('pp'), cr('mp'), cr('mf'), cr('ff')],
        'crashs': [cr('short')],
        'tomh': [ls(V + 'Tom 1/Stick')], 'toml': [ls(V + 'Tom 2/Stick')],
        'tri': [ls(V + 'Triangles', 'Triangle3_Hit_v1'), ls(V + 'Triangles', 'Triangle3_Hit_v2')],
        'trim': [ls(V + 'Triangles', 'Triangle3_HitM')],
        'shk': [ls(V + 'Shaker, Small', 'ShakerDouble_Down')], 'shku': [ls(V + 'Shaker, Small', 'ShakerDouble_Up')],
        'clap': [ls(V + 'Claps', 'Clap_rr')],
        'wood': [ls(V + 'Woodblock', 'click_pp'), ls(V + 'Woodblock', 'click_mp'), ls(V + 'Woodblock', 'click_f')],
        'woodh': [ls(V + 'Woodblock', 'click3_vl1'), ls(V + 'Woodblock', 'click3_vl2')],
    }
    for k, v in pieces.items():
        for l in v: assert l, k
    return Kit(pieces, choke={'kick': .45, 'hat': .25, 'ghost': .3, 'xstick': .4, 'hatp': .3, 'shk': .25, 'shku': .25, 'clap': .4})

# ---------------- polish EQ (RBJ biquads) ----------------
def peq(f, gain_db, q):
    A = 10 ** (gain_db / 40); w = 2 * math.pi * f / SR; al = math.sin(w) / (2 * q); c = math.cos(w)
    b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]
    return np.array([[b[0] / a[0], b[1] / a[0], b[2] / a[0], 1, a[1] / a[0], a[2] / a[0]]])
def shelf(f, gain_db, S=.8):
    A = 10 ** (gain_db / 40); w = 2 * math.pi * f / SR; c = math.cos(w); al = math.sin(w) / 2 * math.sqrt((A + 1 / A) * (1 / S - 1) + 2)
    b0 = A * ((A + 1) + (A - 1) * c + 2 * math.sqrt(A) * al); b1 = -2 * A * ((A - 1) + (A + 1) * c); b2 = A * ((A + 1) + (A - 1) * c - 2 * math.sqrt(A) * al)
    a0 = (A + 1) - (A - 1) * c + 2 * math.sqrt(A) * al; a1 = 2 * ((A - 1) - (A + 1) * c); a2 = (A + 1) - (A - 1) * c - 2 * math.sqrt(A) * al
    return np.array([[b0 / a0, b1 / a0, b2 / a0, 1, a1 / a0, a2 / a0]])

# ---------------- reverb ----------------
def make_ir(rt=1.4, length=2.4, pre=.012, seed=7, bright=.55):
    """Generated stereo room impulse: early reflections + decorrelated exponentially decaying noise,
    highs decaying faster than lows (air/wall absorption)."""
    rng = np.random.default_rng(seed)
    n = int(length * SR)
    t = np.arange(n) / SR
    ir = np.zeros((n, 2), np.float32)
    lo_sos = butter(2, 2500, 'low', fs=SR, output='sos')
    hi_sos = butter(2, 2500, 'high', fs=SR, output='sos')
    for ch in range(2):
        nz = rng.standard_normal(n)
        low = sosfilt(lo_sos, nz) * np.exp(-6.9 * t / rt)
        high = sosfilt(hi_sos, nz) * np.exp(-6.9 * t / (rt * .45)) * bright
        x = (low + high)
        fade = np.clip(t / .02, 0, 1)  # diffuse tail builds up over 20 ms
        ir[:, ch] = x * fade
        for k in range(14):  # early reflections
            d = pre + rng.uniform(.003, .045)
            i = int(d * SR)
            if i < n: ir[i, ch] += rng.choice([-1, 1]) * rng.uniform(.4, 1.0) * math.exp(-d * 30)
    pre_i = int(pre * SR)
    ir = np.concatenate([np.zeros((pre_i, 2), np.float32), ir])[:n]
    ir /= np.sqrt((ir ** 2).sum(axis=0)).max()
    return ir.astype(np.float32)

# ---------------- score ----------------
class Score:
    def __init__(s, bpm, bars, swing=0.0, beats=4, seed=1):
        s.bpm, s.bars, s.swing, s.beats = bpm, bars, swing, beats
        s.ev = []
        s.rng = random.Random(seed)
        s.tight = 1.0  # polish pass scales timing/velocity jitter
    def sec(s, beat):
        return beat * 60.0 / s.bpm
    def add(s, inst, beat, n, dur, vel, swing=True, hum=.008, vhum=5):
        if swing and s.swing:
            f = beat % 1.0
            if abs(f - .5) < 1e-6: beat += s.swing
        t = s.sec(beat) + s.rng.gauss(0, hum * s.tight)
        v = max(1, min(127, int(round(vel + s.rng.gauss(0, vhum * s.tight)))))
        s.ev.append((inst, t, n, s.sec(dur), v))
    @property
    def length(s):
        return s.sec(s.bars * s.beats)

class Mix:
    def __init__(s, chans, reverb=None):
        """chans: name -> dict(inst=Pitched|Kit, gain=dB, pan=-1..1, send=0..1, hp=Hz, lp=Hz, width=0..1)"""
        s.c = chans
        s.ir = reverb if reverb is not None else make_ir()
    def render(s, score, reps=1, pre_beats=0):
        """Render `reps` back-to-back copies of the score (same humanised events each time)."""
        L = score.length
        tot = int(SR * (L * reps + 12))
        used = sorted({e[0] for e in score.ev})
        bus = {k: np.zeros((tot, 2), np.float32) for k in used}
        rng = random.Random(3)
        P = getattr(score, 'polish', None) or {}
        for c in s.c.values():
            c['inst'].relscale = P.get('rel', 1.0)
            if hasattr(c['inst'], 'choke'): c['inst'].xchoke = P.get('choke', {})
        short = P.get('short', {})
        for r in range(reps):
            off = L * r
            for c in s.c.values():
                if hasattr(c['inst'], 'rr'): c['inst'].rr = {}
            for inst, t, n, d, v in score.ev:
                ch = s.c[inst]
                a = ch['inst'].note(n, v, d * short.get(inst, 1.0), rng)
                pm = ch.get('panmap')
                if pm and n in pm:
                    ang = (pm[n] + 1) * math.pi / 4
                    a = a * np.array([math.cos(ang), math.sin(ang)], np.float32) * math.sqrt(2)
                i = int(round(t * SR)) + int(round(L * SR)) * r
                if i < 0: a = a[-i:]; i = 0
                e = min(tot, i + len(a))
                bus[inst][i:e] += a[:e - i]
        s.bus_rms = {}
        kw = butter(2, 150, 'high', fs=SR / 4, output='sos')
        lev = lambda x: 20 * math.log10(math.sqrt(float((sosfilt(kw, x[::4], axis=0) ** 2).mean())) + 1e-12)
        out = np.zeros((tot, 2), np.float32)
        wet = np.zeros((tot, 2), np.float32)
        proc, chs = {}, {}
        for k, b in bus.items():
            ch = dict(s.c[k]); ch.update(getattr(score, 'mix', {}).get(k, {})); chs[k] = ch
            if ch.get('hp'): b = sosfilt(butter(2, ch['hp'], 'high', fs=SR, output='sos'), b, axis=0).astype(np.float32)
            if ch.get('lp'): b = sosfilt(butter(2, ch['lp'], 'low', fs=SR, output='sos'), b, axis=0).astype(np.float32)
            if P:
                low_part = k in P.get('lowparts', ())
                if not low_part and P.get('hp', 0) > ch.get('hp', 0):  # high-pass every non-bass part
                    b = sosfilt(butter(2, P['hp'], 'high', fs=SR, output='sos'), b, axis=0).astype(np.float32)
                eqs = []
                if not low_part and P.get('mudcut'): eqs.append(peq(300, P['mudcut'], 1.0))  # 200-400 Hz build-up
                if k in P.get('lead', ()):  # presence and air on the melody
                    eqs += [peq(4000, P.get('presence', 2.5), .9), shelf(10000, P.get('air', 2.0))]
                for sos in eqs: b = sosfilt(sos, b, axis=0).astype(np.float32)
            w = ch.get('width', 1.0)
            if w != 1.0:
                m = b.mean(axis=1, keepdims=True); b = m + (b - m) * w
            p = ch.get('pan', 0.0)
            ang = (p + 1) * math.pi / 4
            proc[k] = b * np.array([math.cos(ang), math.sin(ang)], np.float32) * math.sqrt(2) * db(ch.get('gain', 0))
        # mix by numbers: score.balance {'tpt,tptS': 0, 'drums': -6, ...} sets each group's weighted level (dB)
        # score.fixgain {'part': linear gain} reuses another render's balance (think-cue endings must match their loop)
        fix = getattr(score, 'fixgain', None) or {}
        s.bal_gain = {}
        for grp, target in getattr(score, 'balance', {}).items():
            ks = [k for k in grp.split(',') if k in proc and k not in fix]
            if not ks: continue
            g = db(target - lev(sum(proc[k] for k in ks)))
            for k in ks: proc[k] = proc[k] * g; s.bal_gain[k] = g
        for k, g in fix.items():
            if k in proc: proc[k] = proc[k] * g
        for k, b in proc.items():
            out += b
            s.bus_rms[k] = round(lev(b), 1)
            if chs[k].get('send', 0): wet += b * chs[k]['send'] * P.get('send', 1.0)
        ir = P['ir'] if P.get('ir') is not None else s.ir
        rv = np.stack([fftconvolve(wet[:, 0], ir[:, 0])[:tot], fftconvolve(wet[:, 1], ir[:, 1])[:tot]], axis=1)
        out += rv.astype(np.float32)
        out = sosfilt(butter(2, 30, 'high', fs=SR, output='sos'), out, axis=0).astype(np.float32)
        return out

def loop_from(full, L, reps, G):
    """Steady-state loop of length L seconds (taken from the middle copy) with G-second guard copies on both sides,
    so loop points can drift a few ms (codec delay) and still join seamlessly."""
    n = int(round(L * SR)); g = int(round(G * SR))
    start = n * (reps - 2) if reps >= 3 else n
    return full[start - g:start + n + g]

def write_wav(path, a):
    a16 = np.clip(a, -1, 1)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_s16le', path],
                   input=a16.astype(np.float32).tobytes(), check=True)

def stats(a):
    m = a.mean(axis=1)
    rms = 20 * math.log10(math.sqrt((a ** 2).mean()) + 1e-12)
    peak = 20 * math.log10(np.abs(a).max() + 1e-12)
    w = int(SR * .4)
    c = np.concatenate([[0.0], np.cumsum(m.astype(np.float64) ** 2)])
    e = np.sqrt(np.maximum((c[w:] - c[:-w]) / w, 0))
    quiet = float((e < db(-50)).mean())
    return dict(rms=round(rms, 1), peak=round(peak, 1), quiet=round(quiet, 3))
