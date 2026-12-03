#!/usr/bin/env python3
"""Recorded sound effects for The Grand Quiz, played by the same "house band" samples as the score.
Everything here is rendered offline from the CC0 instrument samples (tools/music/fetch_samples.py) plus one
CC0 applause recording (fetch_applause below); no oscillators, no generated noise. Bends and swells are made by
re-pitching and fading the recorded notes, the way a sampler would.

Usage: python3 tools/music/sfx.py [name ...]        (default: everything)
Writes build/sfx/<file>.mp3 and build/sfx/sfx.json (names, files, levels, think-cue timing).
Loudness: each effect is normalised on its loudest 400 ms (K-weighted "momentary max", in LUFS) to its tier's target,
peaks kept under -1 dBFS, so every sting sits at one level and ticks sit well under it (docs: level plan in sfx.json)."""
import os, sys, json, math, subprocess, random
import numpy as np
from scipy.signal import butter, sosfilt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from engine import Mix, Score, Pitched, write_wav, SR, db, make_ir, loop_from, stats, peq, shelf, load, ROOT, SMP
from band import channels, prog, chord_at, voice, brass4, melody, KIT
import scores

OUT = os.path.join(ROOT, 'build', 'sfx')
SCR = os.path.join(ROOT, 'assets-src', 'sfx-wav')  # intermediate wavs (not committed)
APPLAUSE = os.path.join(ROOT, 'assets-src', 'applause')

# ---------------------------------------------------------------- level plan (LUFS, momentary max)
# Host voice is the anchor (clips are levelled to about -16 LUFS). Stings sit about level with it, rewards a touch
# above, small UI ticks well under. Music is mastered at -19..-23 (see render.py) and the game plays it a further
# ~5 dB down, so the bed sits ~8-10 dB under the voice.
TIER = {'sting': -17.0, 'reward': -16.0, 'ui': -23.0, 'tick': -27.0, 'applause': -19.0, 'think': None}

# ---------------------------------------------------------------- sample helpers
def kfilt(a):
    """approximate K-weighting (BS.1770): high shelf +4 dB above ~1.7 kHz, high-pass ~38 Hz"""
    x = sosfilt(shelf(1681, 4.0, .7), a, axis=0)
    return sosfilt(butter(2, 38, 'high', fs=SR, output='sos'), x, axis=0)
def mmax(a):
    """momentary-max loudness (LUFS-ish): loudest 400 ms window of the K-weighted signal, channels summed"""
    k = kfilt(a.astype(np.float64)); e = (k ** 2).sum(axis=1)
    w = int(.4 * SR)
    if len(e) < w: e = np.concatenate([e, np.zeros(w - len(e))])
    c = np.concatenate([[0.0], np.cumsum(e)]); m = (c[w:] - c[:-w]) / w
    return -0.691 + 10 * math.log10(max(m.max(), 1e-12))

def trim(a, floor=-50, tail=.06):
    """cut trailing silence (below `floor` dB of the peak) and fade the last `tail` seconds"""
    m = np.abs(a).max(axis=1); pk = m.max()
    if pk <= 0: return a
    idx = np.nonzero(m > pk * db(floor))[0]
    end = min(len(a), idx[-1] + int(.02 * SR)) if len(idx) else len(a)
    a = a[:end].copy(); k = min(len(a), int(tail * SR))
    a[len(a) - k:] *= np.linspace(1, 0, k)[:, None] ** 2
    return a

def bend(a, curve):
    """re-pitch a recorded note along `curve(t) -> semitones` (variable-rate resampling of the sample)"""
    n = len(a); t = np.arange(n) / SR
    r = 2 ** (np.vectorize(curve)(t) / 12.0)
    pos = np.concatenate([[0.0], np.cumsum(r)[:-1]])
    pos = pos[pos < n - 1]
    return np.stack([np.interp(pos, np.arange(n), a[:, c]) for c in range(a.shape[1])], axis=1).astype(np.float32)

def sweep_lp(a, f0, f1, f2, t1):
    """time-varying low-pass ("plunger wah"): crossfade between low-passed copies, f0 -> f1 at t1 -> f2 at the end"""
    fs = [f0, f1, f2]; outs = [sosfilt(butter(2, f, 'low', fs=SR, output='sos'), a, axis=0) for f in fs]
    n = len(a); t = np.arange(n) / SR; T = n / SR
    w1 = np.clip(t / t1, 0, 1); w2 = np.clip((t - t1) / max(.01, T - t1), 0, 1)
    g0 = (1 - w1); g1 = w1 * (1 - w2); g2 = w1 * w2
    return (outs[0] * g0[:, None] + outs[1] * g1[:, None] + outs[2] * g2[:, None]).astype(np.float32)

class Bent:
    """A Pitched instrument whose notes can glide: n = (midi, 'aww' | 'fall' | 'doit' | None)."""
    def __init__(s, inst, wah=False): s.i, s.wah, s.relscale = inst, wah, 1.0
    def note(s, n, v, dur, rng):
        m, kind = n if isinstance(n, tuple) else (n, None)
        s.i.relscale = s.relscale
        a = s.i.note(m, v, dur + .35, rng)
        if kind == 'aww':   # soft scoop up then a slow, sighing fall of a semitone and a half
            a = bend(a, lambda t: .25 * min(1, t / .08) - 1.6 * max(0, min(1, (t - .12) / max(.1, dur - .1))) ** 1.4)
            if s.wah: a = sweep_lp(a, 500, 1500, 650, .18)
        elif kind == 'fall':  # brass "fall-off": hold, then drop a fourth while the note dies
            a = bend(a, lambda t: -5.0 * max(0, (t - dur * .45) / (dur * .55)) ** 1.6)
        elif kind == 'doit':
            a = bend(a, lambda t: 3.0 * max(0, (t - dur * .5) / (dur * .5)) ** 1.5)
        return a

class Swell:
    """One recorded sustained hit (timpani roll, snare roll, cymbal roll) shaped with a gain ramp.
    n = (file, length s, start dB, end dB, semis)."""
    relscale = 1.0
    def note(s, n, v, dur, rng):
        f, L, d0, d1, semis = n
        a = load(f)
        if semis: a = bend(a[:int(SR * (L + 1) * 2)], lambda t: semis)
        a = a[:int(L * SR)].copy()
        g = db(np.linspace(d0, d1, len(a)))
        k = min(len(a), int(.02 * SR)); g[-k:] *= np.linspace(1, 0, k)
        lev = math.sqrt(float((a ** 2).mean()) + 1e-12)
        return a * (g * (.18 / lev) * db(-18 * (1 - v / 127)))[:, None]

def F(d, pat):
    p = os.path.join(SMP, d)
    hits = sorted(x for x in os.listdir(p) if pat in x and not x.endswith('.part'))
    assert hits, (d, pat)
    return os.path.join(d, hits[0])

_CH = None
def chans():
    global _CH
    if _CH is None:
        c = channels()
        P = Pitched
        c['tbnM'] = dict(inst=Bent(P('vsco/TromboneSus', vel_range=10, release=.2, attack=.03), wah=True), pan=0, send=.2, hp=110, lp=3200)
        c['tptB'] = dict(inst=Bent(P('vsco/TrumpetSus', vel_range=10, release=.12, attack=.01)), pan=.15, send=.22, hp=150)
        c['tpt2B'] = dict(inst=Bent(P('vsco/TrumpetSus', vel_range=10, release=.12, attack=.01, tune=-6)), pan=.3, send=.22, hp=150)
        c['tbnB'] = dict(inst=Bent(P('vsco/TromboneSus', vel_range=10, release=.14, attack=.012)), pan=-.25, send=.22, hp=70)
        c['tbn2B'] = dict(inst=Bent(P('vsco/TromboneSus', vel_range=10, release=.14, attack=.012, tune=5)), pan=-.4, send=.22, hp=70)
        c['timpH'] = dict(inst=P('vcsl/TimpHit', vel_range=16, release=1.4), pan=-.05, send=.3, hp=30)
        c['celesta'] = dict(inst=P('vcsl/Celesta', vel_range=14, release=1.2), pan=.35, send=.3, hp=300)
        c['swell'] = dict(inst=Swell(), pan=0, send=.25, hp=40)
        _CH = c
    return _CH

V = 'vcsl/'
def ROLL(): return F(V + 'Snare Drum, Modern 3', 'rollSN_v4')
def TROLL(): return F(V + 'Timpani 1/Roll', 'Timpani1_Roll_v5')
def CYMR(): return F(V + 'Suspended Cymbal 2', 'roll_pp1')
def CYMC(): return F(V + 'Suspended Cymbal 2', 'cresc_4s')

def sc(seed=1):
    return Score(bpm=60, bars=1, swing=0, seed=seed)  # 1 beat = 1 second
def add(S, inst, t, n, d, v): S.add(inst, t, n, d, v, swing=False, hum=.003, vhum=2)

# ---------------------------------------------------------------- the effects (all original)
def correct():
    """vibes + glockenspiel: a bright rising major sixth with a soft chord under it"""
    S = sc(2)
    for n in (72, 76, 79): add(S, 'vibesH', 0, n, .9, 74)
    add(S, 'glock', 0, 84, .5, 92); add(S, 'glock', .11, 93, 1.1, 100)
    add(S, 'vibesH', .11, 81, 1.0, 88)
    S.balance = {'vibesH': -2, 'glock': 0}
    return S

def wrong():
    """a soft, kind muted-trombone 'aww' (cup-mute colour, wah closing), cushioned by a low vibes third"""
    S = sc(3)
    add(S, 'tbnM', 0, (55, 'aww'), .75, 66)
    add(S, 'vibes', .05, 50, .8, 52); add(S, 'vibes', .05, 53, .8, 48)
    S.balance = {'tbnM': 0, 'vibes': -12}
    return S

def timeup():
    """time's up: a short brass chord that falls off (trumpets, trombones), rim shot and kick under it"""
    S = sc(4)
    for inst, n in (('tptB', 74), ('tpt2B', 69), ('tbnB', 62), ('tbn2B', 54)):
        add(S, inst, 0, (n, 'fall'), .75, 92)
    add(S, 'drums', 0, 'rim', .3, 96); add(S, 'drums', 0, 'kick', .5, 90)
    add(S, 'timpH', 0, 45, .6, 70)
    S.balance = {'tptB,tpt2B': 0, 'tbnB,tbn2B': -3, 'drums': -6, 'timpH': -10}
    return S

def lock():
    """lock-in: a dry woodblock and a rim click together"""
    S = sc(5)
    add(S, 'drums', 0, 'woodh', .15, 112); add(S, 'drums', 0, 'xstick', .15, 92)
    S.balance = {'drums': 0}
    return S

def badge():
    """badge won: timpani roll into a full band hit (brass chord, kick, crash) and a timpani stroke"""
    S = sc(6)
    add(S, 'swell', 0, (TROLL(), .55, -20, -2, 0), .55, 110)
    for inst, n in (('tpt', 79), ('tpt2', 76), ('tbn', 67), ('tbn2', 60), ('horn', 64)):
        add(S, inst, .55, n, 1.3, 104)
    add(S, 'tuba', .55, 36, 1.0, 100)
    add(S, 'glock', .55, 91, 1.2, 96)
    add(S, 'timpH', .55, 48, 1.2, 118); add(S, 'drums', .55, 'kick', .5, 112); add(S, 'drums', .55, 'crash', 2.5, 112)
    S.balance = {'tpt,tpt2,tbn,tbn2,horn': 0, 'tuba': -8, 'glock': -8, 'timpH': -4, 'drums': -5, 'swell': -6}
    return S

def winner():
    """winner hit under the fanfare: kick, crash and timpani (the music track plays the tune)"""
    S = sc(7)
    add(S, 'timpH', 0, 43, 1.5, 120); add(S, 'timpH', .0, 55, 1.5, 100)
    add(S, 'drums', 0, 'kick', .5, 118); add(S, 'drums', 0, 'crash', 3, 118)
    add(S, 'swell', .0, (CYMR(), 1.6, -8, -26, 0), 1.6, 100)
    S.balance = {'timpH': 0, 'drums': -2, 'swell': -10}
    return S

def steal():
    """steal chance: sneaky pizzicato creep up a chromatic line, xylophone wink at the top"""
    S = sc(8)
    for i, n in enumerate((52, 53, 54, 55)): add(S, 'vlnP', i * .12, n + 12, .1, 70 + i * 6)
    for i, n in enumerate((40, 41, 42, 43)): add(S, 'cbP', i * .12, n, .1, 70 + i * 6)
    add(S, 'xylo', .5, 79, .3, 96); add(S, 'xylo', .5, 85, .3, 90)
    add(S, 'drums', .5, 'woodh', .1, 80)
    S.balance = {'vlnP': 0, 'cbP': -4, 'xylo': -3, 'drums': -12}
    return S

def stolen():
    """steal made: harp run up into a glockenspiel and vibes button"""
    S = sc(9)
    for i, n in enumerate((67, 71, 74, 79, 83)): add(S, 'harp', i * .045, n, .5, 80)
    add(S, 'glock', .25, 91, .8, 96); add(S, 'vibesH', .25, 79, .8, 80); add(S, 'vibesH', .25, 83, .8, 76)
    S.balance = {'harp': -2, 'glock': 0, 'vibesH': -4}
    return S

def dice():
    """one dice-rattle tick: a short shaker shake (the game rattles it nine times, varied in pitch)"""
    S = sc(10); add(S, 'drums', 0, 'shk', .08, 92); add(S, 'drums', .012, 'xstick', .05, 40)
    S.balance = {'drums': 0}
    return S

def step():
    """pawn step: one soft marimba note (re-pitched a scale step higher per square in the game)"""
    S = sc(11); add(S, 'marimba', 0, 72, .2, 84)
    S.balance = {'marimba': 0}
    return S

def tick():
    """clock tick (last five seconds of a rapid list): high woodblock"""
    S = sc(12); add(S, 'drums', 0, 'woodh', .1, 84)
    S.balance = {'drums': 0}
    return S

def turn():
    """next player's turn: a quiet harp and vibes pickup"""
    S = sc(13)
    for i, n in enumerate((67, 72, 76)): add(S, 'harp', i * .07, n, .5, 66)
    add(S, 'vibes', .14, 79, .7, 66)
    S.balance = {'harp': 0, 'vibes': -4}
    return S

def coin():
    """lifeline token: two glockenspiel notes"""
    S = sc(14); add(S, 'glock', 0, 83, .3, 90); add(S, 'glock', .08, 88, .9, 98)
    S.balance = {'glock': 0}
    return S

def call():
    """roll call: one harp pluck with a celesta shine (re-pitched up a pentatonic step per player)"""
    S = sc(15); add(S, 'harp', 0, 72, .6, 86); add(S, 'celesta', .01, 84, .5, 70)
    S.balance = {'harp': 0, 'celesta': -8}
    return S

def award():
    """end-of-game award stamp: timpani and a brass stab"""
    S = sc(16)
    add(S, 'timpH', 0, 45, .8, 110)
    for inst, n in (('tptS', 76), ('tpt2S', 72), ('tbnS', 67), ('tbn2S', 60)): add(S, inst, 0, n, .3, 98)
    add(S, 'drums', 0, 'crashs', .8, 90)
    S.balance = {'tptS,tpt2S,tbnS,tbn2S': 0, 'timpH': -4, 'drums': -8}
    return S

def vote():
    """table vote: a marimba pop"""
    S = sc(17); add(S, 'marimba', 0, 79, .15, 92); add(S, 'marimba', .06, 84, .25, 80)
    S.balance = {'marimba': 0}
    return S

def reveal():
    """answer / result reveal: vibes and glockenspiel chord over a short cymbal swell"""
    S = sc(18)
    add(S, 'swell', 0, (CYMC(), .5, -30, -8, 0), .5, 90)
    for n in (72, 76, 79, 84): add(S, 'vibesH', .5, n, 1.2, 90)
    add(S, 'glock', .5, 91, 1.2, 100); add(S, 'drums', .5, 'crashs', 1, 70)
    S.balance = {'vibesH': 0, 'glock': -3, 'swell': -8, 'drums': -12}
    return S

def drumroll(L=1.2):
    """snare roll crescendo into a crash and a timpani stroke"""
    S = sc(19)
    add(S, 'swell', 0, (ROLL(), L, -22, -3, 0), L, 110)
    add(S, 'drums', L, 'crash', 2.5, 110); add(S, 'drums', L, 'kick', .5, 108); add(S, 'timpH', L, 45, 1.2, 112)
    S.balance = {'swell': -2, 'drums': 0, 'timpH': -4}
    return S

def streak():
    """streak of three: harp glissando up, glockenspiel and crash on the top"""
    S = sc(20)
    sc_ = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84]
    for i, n in enumerate(sc_): add(S, 'harp', i * .04, n, .4, 70 + i * 3)
    add(S, 'glock', .46, 96, 1, 100); add(S, 'drums', .46, 'crashs', 1, 84)
    S.balance = {'harp': 0, 'glock': -2, 'drums': -10}
    return S

def whoosh():
    """banner whoosh: the tail end of a cymbal crescendo"""
    S = sc(21); add(S, 'swell', 0, (CYMC(), .45, -26, -6, 0), .45, 90)
    S.balance = {'swell': 0}
    return S

def thud():
    """big moment thud: one timpani stroke"""
    S = sc(22); add(S, 'timpH', 0, 43, .8, 116)
    S.balance = {'timpH': 0}
    return S

def pop():
    """firework pop: a handclap and a low tom"""
    S = sc(23); add(S, 'drums', 0, 'clap', .2, 90); add(S, 'drums', 0, 'toml', .2, 60)
    S.balance = {'drums': 0}
    return S

def clack():
    """die settles: low woodblock"""
    S = sc(24); add(S, 'drums', 0, 'wood', .15, 100)
    S.balance = {'drums': 0}
    return S

# subject stings (category colours on the board): each its own little band phrase
def sting_places():
    """Places: open fifths on glockenspiel and harp, like a map unfolding"""
    S = sc(30)
    for i, n in enumerate((67, 74, 79, 86)): add(S, 'harp', i * .08, n, .8, 78)
    add(S, 'glock', .24, 91, 1.2, 90); add(S, 'vibes', 0, 55, 1.2, 64); add(S, 'vibes', 0, 62, 1.2, 60)
    S.balance = {'harp': 0, 'glock': -3, 'vibes': -8}
    return S

def sting_screen():
    """Screen & Sound: a little brass 'studio logo' with a snare and cymbal"""
    S = sc(31)
    for i, n in enumerate((72, 76, 79)): add(S, 'tptS', i * .1, n, .1, 92)
    for inst, n in (('tpt', 84), ('tpt2', 79), ('tbn', 72), ('tbn2', 64)): add(S, inst, .32, n, .7, 96)
    add(S, 'drums', .32, 'snare', .2, 96); add(S, 'drums', .32, 'crashs', .8, 80)
    S.balance = {'tptS': 0, 'tpt,tpt2,tbn,tbn2': 0, 'drums': -8}
    return S

def sting_history():
    """History: a stately French horn call over a timpani stroke"""
    S = sc(32)
    add(S, 'timpH', 0, 43, 1.2, 104)
    for i, (n, d) in enumerate(((55, .2), (62, .2), (67, .9))): add(S, 'horn', i * .2, n, d, 96)
    add(S, 'horn', .4, 59, .9, 84); add(S, 'tuba', .4, 43, .8, 80)
    S.balance = {'horn': 0, 'timpH': -5, 'tuba': -10}
    return S

def sting_arts():
    """Arts & Letters: a harp arpeggio (C major 9) with a celesta sparkle"""
    S = sc(33)
    for i, n in enumerate((60, 64, 67, 71, 74, 79)): add(S, 'harp', i * .055, n, 1.0, 82)
    add(S, 'celesta', .33, 88, 1.0, 84); add(S, 'vlnP', .33, 76, .2, 60)
    S.balance = {'harp': 0, 'celesta': -6, 'vlnP': -14}
    return S

def sting_science():
    """Science & Nature: a bubbly xylophone and marimba run that pops on the glockenspiel"""
    S = sc(34)
    for i, n in enumerate((60, 67, 64, 72, 69, 76, 74, 79)): add(S, 'marimba' if i % 2 else 'xylo', i * .04, n + 12, .15, 84)
    add(S, 'glock', .34, 96, .9, 92); add(S, 'vibesH', .34, 84, .9, 76)
    S.balance = {'marimba': -2, 'xylo': -2, 'glock': -2, 'vibesH': -8}
    return S

def sting_sports():
    """Sports & Games: tom-tom pickup into a brass 'charge' of our own"""
    S = sc(35)
    for i, x in enumerate(('tomh', 'tomh', 'toml')): add(S, 'drums', i * .09, x, .1, 92)
    for i, n in enumerate((67, 72, 76)): add(S, 'tptS', .27 + i * .09, n, .08, 96)
    for inst, n in (('tpt', 79), ('tpt2', 76), ('tbn', 72), ('tbn2', 64)): add(S, inst, .54, n, .5, 100)
    add(S, 'drums', .54, 'snare', .2, 104); add(S, 'drums', .54, 'kick', .3, 100)
    S.balance = {'tptS': -2, 'tpt,tpt2,tbn,tbn2': 0, 'drums': -6}
    return S

def sting_hard():
    """Hard challenge: low strings and a pizzicato climb that lands on a horn and timpani accent"""
    S = sc(36)
    for i, n in enumerate((45, 48, 52, 55, 57, 60, 64)): add(S, 'vlnP' if n >= 55 else 'vcP', i * .05, n + 12 if n >= 55 else n, .1, 76 + i * 4)
    add(S, 'horn', .36, 57, .9, 100); add(S, 'horn', .36, 64, .9, 92); add(S, 'timpH', .36, 45, .9, 108); add(S, 'glock', .36, 88, .9, 80)
    S.balance = {'vlnP,vcP': -2, 'horn': 0, 'timpH': -6, 'glock': -10}
    return S

# Quick-Fire cues
def qf_join():
    """a player joins the lobby: one pizzicato and harp pluck (re-pitched per player)"""
    S = sc(40); add(S, 'harp', 0, 74, .5, 84); add(S, 'vlnP', 0, 74, .2, 66)
    S.balance = {'harp': 0, 'vlnP': -6}
    return S

def qf_think_start():
    """question on: woodblock count-in and a pizzicato + vibes pickup"""
    S = sc(41)
    add(S, 'drums', 0, 'woodh', .1, 96); add(S, 'drums', .2, 'woodh', .1, 96)
    for i, n in enumerate((69, 72, 76)): add(S, 'vlnP', .4 + i * .08, n, .1, 84)
    add(S, 'vibesH', .56, 81, .7, 84)
    S.balance = {'drums': -4, 'vlnP': 0, 'vibesH': -2}
    return S

def qf_all_in():
    """everyone's in: rising glockenspiel and vibes 'ding-ding' with a choked crash"""
    S = sc(42)
    add(S, 'glock', 0, 86, .3, 96); add(S, 'glock', .12, 91, .9, 104)
    add(S, 'vibesH', 0, 74, .3, 84); add(S, 'vibesH', .12, 79, .9, 88)
    add(S, 'drums', .12, 'crashs', .5, 76)
    S.balance = {'glock': 0, 'vibesH': -3, 'drums': -12}
    return S

def qf_reveal():
    """here's the answer: short brass and vibes 'ta-da' on a cymbal swell"""
    S = sc(43)
    add(S, 'swell', 0, (CYMC(), .45, -30, -10, 0), .45, 90)
    add(S, 'tptS', .3, 72, .1, 92)
    for inst, n in (('tpt', 79), ('tpt2', 76), ('tbn', 72), ('tbn2', 67)): add(S, inst, .45, n, .9, 96)
    for n in (72, 76, 79): add(S, 'vibesH', .45, n + 12, 1.0, 80)
    add(S, 'drums', .45, 'crashs', .8, 86)
    S.balance = {'tpt,tpt2,tbn,tbn2,tptS': 0, 'vibesH': -6, 'swell': -10, 'drums': -10}
    return S

def qf_scoreboard():
    """standings bumper: one swinging bar of the band (walking bass, ride, brass shout) and a button"""
    S = Score(bpm=132, bars=2, swing=.15, seed=44)
    beats, segs = prog(['C6', 'Dm7 G7', 'C6'], 0)
    for i, n in enumerate((36, 40, 43, 45, 38, 43, 47)): S.add('bass', i, n, .9, 92, swing=False)
    for o in (0, 1, 1.5, 2, 3, 3.5, 4, 5, 5.5, 6): S.add('drums', o, 'ride', 1, 78)
    S.add('drums', 0, 'kick', .5, 96, swing=False); S.add('drums', 6.5, 'snare', .3, 90); S.add('drums', 7, 'crash', 2, 104, swing=False)
    melody(S, 'tpt', 'E5:.5 G5:.5 A5:1 G5:.5 E5:1 F5:.5 D5:.5 B4:.5 C5:2', vel=96, short='tptS')
    for b, ns, d in scores.mel('E5:.5 G5:.5 A5:1 G5:.5 E5:1 F5:.5 D5:.5 B4:.5 C5:2')[0]:
        if d >= 1: brass4(S, b, ns[0], chord_at(segs, b), d * .9, 84)
    S.add('piano', 7, 48, 1.5, 80, swing=False); S.add('piano', 7, 55, 1.5, 76, swing=False); S.add('piano', 7, 64, 1.5, 76, swing=False)
    S.balance = {'tpt,tptS': 0, 'tpt2,tbn,tbn2': -5, 'bass': -8, 'drums': -6, 'piano': -10}
    return S

def qf_drumroll():
    """long drumroll for the final standings: snare roll and a timpani roll under it, crash and stroke at the end"""
    S = sc(45); L = 2.4
    add(S, 'swell', 0, (ROLL(), L, -26, -2, 0), L, 110)
    add(S, 'swell', 0, (TROLL(), L, -30, -6, 0), L, 100)
    add(S, 'drums', L, 'crash', 2.5, 112); add(S, 'drums', L, 'kick', .5, 110); add(S, 'timpH', L, 43, 1.4, 116)
    S.balance = {'swell': -2, 'drums': 0, 'timpH': -4}
    return S

def qf_podium():
    """podium fanfare: the show's fanfare figure on the full brass, timpani and crash (about four seconds)"""
    S = Score(bpm=132, bars=2, swing=0, seed=46)
    scores._fanfare(S, 0)
    S.add('drums', 8, 'crash', 3, 110, swing=False); S.add('drums', 8, 'kick', .5, 110, swing=False)
    for inst, n in (('tpt', 84), ('tpt2', 79), ('tbn', 76), ('tbn2', 72), ('horn', 67)): S.add(inst, 8, n, 2.5, 104, swing=False)
    S.add('timp', 8, 48, 1.5, 110, swing=False); S.add('tuba', 8, 36, 2, 100, swing=False)
    S.balance = {'tpt,tptS': 0, 'tpt2,tpt2S': -6, 'tbn,tbnS,tbn2,tbn2S': -6, 'horn': -6, 'timp': -5, 'tuba': -9, 'drums': -6}
    return S

# longest each effect may ring (s): cymbals and rolls are eased out here instead of ringing for seconds
MAXLEN = {'sfx_board_badge': 2.8, 'sfx_board_winner': 3.2, 'sfx_board_drumroll': 2.9, 'sfx_board_reveal': 2.0, 'sfx_board_streak': 1.7,
          'sfx_qf_scoreboard': 4.6, 'sfx_qf_drumroll': 4.2, 'sfx_qf_podium': 6.0, 'sfx_qf_reveal': 1.9, 'sfx_board_timeup': 1.6,
          'sfx_board_award': 1.2, 'sfx_board_turn': 1.2, 'sfx_board_coin': 1.2, 'sfx_board_vote': .7, 'sfx_ui_thud': 1.1}
SFX = [  # (file, function, tier)
    ('sfx_board_correct', correct, 'sting'), ('sfx_board_wrong', wrong, 'sting'), ('sfx_board_timeup', timeup, 'sting'),
    ('sfx_board_lock', lock, 'ui'), ('sfx_board_badge', badge, 'reward'), ('sfx_board_winner', winner, 'reward'),
    ('sfx_board_steal', steal, 'sting'), ('sfx_board_stolen', stolen, 'sting'), ('sfx_board_dice', dice, 'tick'),
    ('sfx_board_step', step, 'tick'), ('sfx_board_tick', tick, 'tick'), ('sfx_board_turn', turn, 'ui'),
    ('sfx_board_coin', coin, 'ui'), ('sfx_board_call', call, 'ui'), ('sfx_board_award', award, 'sting'),
    ('sfx_board_vote', vote, 'ui'), ('sfx_board_reveal', reveal, 'sting'), ('sfx_board_drumroll', drumroll, 'sting'),
    ('sfx_board_streak', streak, 'sting'), ('sfx_ui_whoosh', whoosh, 'tick'), ('sfx_ui_thud', thud, 'ui'),
    ('sfx_ui_pop', pop, 'tick'), ('sfx_ui_clack', clack, 'tick'),
    ('sfx_sting_places', sting_places, 'sting'), ('sfx_sting_screen', sting_screen, 'sting'), ('sfx_sting_history', sting_history, 'sting'),
    ('sfx_sting_arts', sting_arts, 'sting'), ('sfx_sting_science', sting_science, 'sting'), ('sfx_sting_sports', sting_sports, 'sting'),
    ('sfx_sting_hard', sting_hard, 'sting'),
    ('sfx_qf_join', qf_join, 'ui'), ('sfx_qf_thinkstart', qf_think_start, 'sting'), ('sfx_qf_allin', qf_all_in, 'sting'),
    ('sfx_qf_reveal', qf_reveal, 'sting'), ('sfx_qf_scoreboard', qf_scoreboard, 'sting'), ('sfx_qf_drumroll', qf_drumroll, 'sting'),
    ('sfx_qf_podium', qf_podium, 'reward'),
]

# ---------------------------------------------------------------- think cues that count down (endings)
# Each think loop (8 bars) ends on its dominant in bars 7-8. The countdown version keeps the loop running and, so that
# bar 7 starts exactly E seconds before zero, swaps bars 7-8 for an ending: a two-bar build (crescendo, rolls,
# quickening ticks) that lands on the final chord at zero. Rendered as [bars 1-6 of the loop][ending] in one pass and
# cut at bar 7, so the ending carries the reverb tails of bar 6 and crossfades seamlessly with the loop.
def _end_A(S, t0):
    """A minor (96): pizz ostinato on E7 getting louder, ticks to 8ths then 16ths, timpani roll on E, button on Am(add9)."""
    for i in range(16):
        add(S, 'vlnP', t0 + i * .5, [64, 68, 71, 74][i % 4] + (12 if i >= 8 else 0), .15, 64 + i * 3)
    for i in range(8): add(S, 'drums', t0 + i * (.5), 'woodh', .1, 60 + i * 3)
    for i in range(16): add(S, 'drums', t0 + (4) + i * (.25), 'woodh' if i % 2 == 0 else 'wood', .08, 70 + i * 2)
    add(S, 'vc', t0, 40, (7.8), 64); add(S, 'cbP', t0, 28, .6, 86); add(S, 'cbP', t0 + (4), 28, .6, 92)
    add(S, 'vlnTr', t0 + (4), 80, (3.9), 70); add(S, 'vlnTr', t0 + (4), 86, (3.9), 66)
    add(S, 'swell', t0 + (4), (TROLL(), S.sec(4), -24, -4, 0), 4, 100)
    z = t0 + (8)
    for n in (57, 64, 69, 72, 76): add(S, 'vlnP', z, n, .3, 110)
    add(S, 'vc', z, 45, 1.6, 90); add(S, 'cbP', z, 33, 1, 110); add(S, 'timpH', z, 45, 1.6, 118)
    add(S, 'glock', z, 83, 1.6, 100); add(S, 'drums', z, 'crash', 2.5, 104); add(S, 'drums', z, 'kick', .5, 104)

def _end_B(S, t0):
    """D dorian (104): marimba ostinato on A7, hats to 16ths, timpani roll on A, button on Dm9 with vibes."""
    for i in range(16):
        add(S, 'marimba', t0 + i * (.5), [69, 73, 76, 79][i % 4] + (12 if i >= 12 else 0), .2, 66 + i * 3)
    for i in range(8): add(S, 'drums', t0 + i * (.5), 'hat', .1, 50 + i * 3)
    for i in range(16): add(S, 'drums', t0 + (4) + i * (.25), 'hat', .08, 60 + i * 3)
    add(S, 'bass', t0, 33, (3.8), 90); add(S, 'bass', t0 + (4), 33, (3.8), 96)
    add(S, 'swell', t0 + (4), (TROLL(), S.sec(4), -24, -4, 0), 4, 100)
    z = t0 + (8)
    for n in (62, 65, 69, 72, 76): add(S, 'vibesH', z, n, 1.8, 104)
    add(S, 'marimba', z, 74, .5, 110); add(S, 'bass', z, 38, 1.2, 104); add(S, 'timpH', z, 50, 1.6, 116)
    add(S, 'drums', z, 'crash', 2.5, 104); add(S, 'drums', z, 'kick', .5, 104)

def _end_C(S, t0):
    """E minor (90): piano pulse on B7 growing, harp climbing, triangle and timpani roll, button on Em with clarinet."""
    for i in range(16): add(S, 'piano', t0 + i * (.5), 75 if i % 2 == 0 else 71, .15, 60 + i * 3)
    for i, n in enumerate((59, 63, 66, 69, 71, 75, 78, 81)): add(S, 'harp', t0 + (4) + i * (.5), n, .8, 70 + i * 3)
    add(S, 'vc', t0, 47, (7.8), 64); add(S, 'cbP', t0, 28, .6, 86); add(S, 'cbP', t0 + (4), 28, .6, 92)
    add(S, 'clar', t0 + (4), 66, (1.9), 70); add(S, 'clar', t0 + (6), 69, (1.9), 76)
    add(S, 'swell', t0 + (4), (TROLL(), S.sec(4), -24, -4, 0), 4, 100)
    z = t0 + (8)
    for n in (52, 59, 64, 67, 71): add(S, 'piano', z, n, 1.8, 104)
    add(S, 'clar', z, 64, 1.4, 92); add(S, 'harp', z, 76, 1.5, 96); add(S, 'cbP', z, 28, 1, 110); add(S, 'timpH', z, 40, 1.6, 116)
    add(S, 'drums', z, 'crash', 2.5, 100); add(S, 'drums', z, 'kick', .5, 104)

def _at96(fn):
    """build a think cue at 96 bpm: every think cue then has 2.5 s bars, so 10/20/30/40 s countdowns start on a downbeat"""
    orig = scores.Score
    scores.Score = lambda **kw: orig(**dict(kw, bpm=96))
    try: return fn()
    finally: scores.Score = orig
def think_B2():
    """Polished think B (D dorian marimba), at 96 bpm"""
    S = _at96(scores.think_B)
    return scores._polish(S, lead=('marimba', 'vibesH'), low=('bass', 'drums'))
def think_C2():
    """Polished think C (E minor piano pulse), at 96 bpm"""
    S = _at96(scores.think_C)
    return scores._polish(S, lead=('clar', 'piano'), low=('cbP', 'drums', 'vc'))

THINK = {'A2': (scores.think_A2, _end_A), 'B2': (think_B2, _end_B), 'C2': (think_C2, _end_C)}

def think_end(v):
    mk, end = THINK[v]
    S = mk()
    b7 = S.sec(24)
    S.ev = [e for e in S.ev if e[1] < b7 - .02]
    end(S, 24)
    S.balance = dict(S.balance, swell=-9, timpH=-5, vlnTr=-12)  # parts that only play in the ending
    S.bars = 12  # 6 loop bars + 2 ending bars + room for the ring
    return S, b7, S.sec(8)

# ---------------------------------------------------------------- applause (recorded, CC0 / public domain)
APP_SRC = {  # mirrored by SecondQuest (Elivl87/chatgpt-skills, sfx/cc0/commons_crowd) from Wikimedia Commons
    'concert': ('https://raw.githubusercontent.com/Elivl87/chatgpt-skills/HEAD/secondquest/public/shared/sfx/cc0/commons_crowd/Sound_Effects_Applause_after_a_concert.ogg',
                'Sound Effects - Applause after a concert.ogg, Amada44 (own work), Wikimedia Commons, CC0 1.0'),
    'sander': ('https://raw.githubusercontent.com/Elivl87/chatgpt-skills/HEAD/secondquest/public/shared/sfx/cc0/commons_crowd/277021_sandermotions_applause_2.ogg',
               '277021 sandermotions applause-2.wav, Sandermotions (Freesound 277021), Wikimedia Commons, CC0 1.0'),
}
def fetch_applause():
    os.makedirs(APPLAUSE, exist_ok=True)
    out = {}
    for k, (u, _) in APP_SRC.items():
        p = os.path.join(APPLAUSE, k + '.ogg')
        if not os.path.exists(p):
            subprocess.run(['curl', '-sS', '-f', '-m', '120', '-o', p, u], check=True)
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
        out[k] = np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
    return out

def fades(a, fi, fo):
    a = a.copy(); n = len(a); i = int(fi * SR); o = int(fo * SR)
    if i: a[:i] *= np.linspace(0, 1, i)[:, None] ** 1.5
    if o: a[n - o:] *= np.linspace(1, 0, o)[:, None] ** 2
    return a

def applause():
    A = fetch_applause()
    s = A['sander']; c = A['concert']
    # badge: the natural swell of the short take, about 3.4 s, eased out
    i0 = int(.25 * SR)
    badge = fades(s[i0:i0 + int(3.4 * SR)], .15, 1.4)
    # final win: about 6 s of the full hall, with the short take on top for a lively onset
    win = fades(c[int(4 * SR):int(10.2 * SR)], .35, 2.4)
    k = min(len(win), int(3.6 * SR)); win[:k] += fades(s[i0:i0 + k], .1, 1.6) * .6
    return {'sfx_applause_badge': badge, 'sfx_applause_win': win}

# ---------------------------------------------------------------- render + export
_IR = None
def room():
    global _IR
    if _IR is None: _IR = make_ir(rt=.9, length=1.4, pre=.02, seed=11, bright=.45)
    return _IR

def render(S):
    m = Mix(chans(), room())
    S.polish = getattr(S, 'polish', None) or dict(rel=.8, hp=90, mudcut=-3.0, send=.6, ir=room(), lead=(), lowparts=('bass', 'drums', 'cbP', 'tuba', 'timp', 'timpH', 'swell', 'tbnM'))
    return m.render(S, reps=1)

def encode(a, path, kbps='96', mono=True):
    tmp = path + '.wav'; write_wav(tmp, a)
    args = ['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-c:a', 'libmp3lame', '-b:a', kbps + 'k', '-ar', str(SR)]
    if mono: args += ['-ac', '1']
    subprocess.run(args + [path], check=True); os.remove(tmp)

def level(a, tier):
    g = TIER[tier] - mmax(a)
    pk = 20 * math.log10(np.abs(a).max() + 1e-12)
    g = min(g, -1.0 - pk)
    return a * db(g), round(g, 1)

def main():
    want = set(sys.argv[1:])
    os.makedirs(OUT, exist_ok=True)
    mp = os.path.join(OUT, 'sfx.json')
    meta = json.load(open(mp)) if os.path.exists(mp) else {}
    meta.setdefault('files', {}); meta.setdefault('think', {})
    for name, fn, tier in SFX:
        if want and name not in want: continue
        S = fn(); a = render(S)
        mx = MAXLEN.get(name)
        if mx: a = fades(a[:int(mx * SR)], 0, min(1.2, mx * .45))
        a = trim(a)
        a = a.mean(axis=1, keepdims=True).repeat(2, axis=1)  # mono: one speaker show, half the size
        a, g = level(a, tier)
        encode(a, os.path.join(OUT, name + '.mp3'), '80' if tier == 'reward' else '64')
        meta['files'][name] = dict(tier=tier, dur=round(len(a) / SR, 3), lufs=round(mmax(a), 1), gain=g, doc=(fn.__doc__ or '').strip())
        print(name, meta['files'][name]['dur'], 's', meta['files'][name]['lufs'], 'LUFS', flush=True)
    if not want or any(w.startswith('sfx_applause') for w in want):
        for name, a in applause().items():
            a = a.mean(axis=1, keepdims=True).repeat(2, axis=1)
            a, g = level(a, 'applause')
            encode(a, os.path.join(OUT, name + '.mp3'), '64')
            meta['files'][name] = dict(tier='applause', dur=round(len(a) / SR, 3), lufs=round(mmax(a), 1), gain=g,
                                       doc='Recorded applause (CC0): ' + '; '.join(v[1] for v in APP_SRC.values()))
            print(name, meta['files'][name]['dur'], 's', flush=True)
    # think loops for Quick-Fire rotation (A2 ships in build/music/think.mp3) and the countdown endings for all three
    for v in THINK:
        if want and ('think_' + v) not in want: continue
        mk, _ = THINK[v]
        S = mk(); L = S.length
        if v != 'A2':
            full = Mix(chans(), (scores._ROOM if scores._ROOM is not None else room())).render(S, reps=3)
            loop = loop_from(full, L, 3, .15)
            st = stats(loop[int(.15 * SR):int((.15 + L) * SR)])
            g = min(-23.0 - st['rms'], -1.0 - stats(loop)['peak']); loop = loop * db(g)
            encode(loop, os.path.join(OUT, f'think_{v}.mp3'), '112', mono=False)
            meta['think'].setdefault(v, {}).update(loop=f'think_{v}.mp3', loopStart=.15, loopEnd=round(.15 + int(round(L * SR)) / SR, 6), gain=round(g, 1))
        else:
            g = None
        S2, b7, E = think_end(v)
        ref = Mix(chans(), (scores._ROOM if scores._ROOM is not None else room())); ref.render(mk(), reps=3)
        S2.fixgain = dict(ref.bal_gain)  # the loop's own part levels, so bars 1-6 match the loop exactly
        full = Mix(chans(), (scores._ROOM if scores._ROOM is not None else room())).render(S2, reps=1)
        e = full[int(round((b7 - .15) * SR)):int(round((b7 + E + 3.2) * SR))]  # 0.15 s guard before bar 7 (codec delay), like the loops
        e = trim(e, -60, .3)
        if g is None:  # A2: match the shipped think.mp3 level (measured on the same bars of the loop render)
            loopA = Mix(chans(), (scores._ROOM if scores._ROOM is not None else room())).render(mk(), reps=3)
            la = loop_from(loopA, L, 3, .15); st = stats(la[int(.15 * SR):int((.15 + L) * SR)])
            g = min(-23.0 - st['rms'], -1.0 - stats(la)['peak'])
        e = e * db(g)
        pk = 20 * math.log10(np.abs(e).max() + 1e-12)
        if pk > -1:  # ride the gain down through the build (not at the seam) so the final chord peaks under -1 dBFS
            n = len(e); t = np.arange(n) / SR
            ramp = np.clip((t - .65) / (E - .6), 0, 1)
            e = e * db((-1 - pk) * ramp)[:, None]
        encode(e, os.path.join(OUT, f'think_{v}_end.mp3'), '112', mono=False)
        meta['think'].setdefault(v, {}).update(end=f'think_{v}_end.mp3', endPre=.15, bar7=round(b7, 6), endAt=round(E, 6), length=round(L, 6), bpm=S.bpm)
        print('think', v, meta['think'][v], flush=True)
    meta['levels'] = {'note': 'LUFS = loudest 400 ms, K-weighted. Voice is the anchor (~-16).', 'tiers': TIER}
    meta['credits'] = ('Sound effects played on: VS Chamber Orchestra CE and Versilian Community Sample Library (Versilian Studios, CC0), '
                       'D. Smolken double bass (CC0). Applause: Amada44 and Sandermotions recordings (Wikimedia Commons, CC0).')
    json.dump(meta, open(mp, 'w'), indent=1)
    tot = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.endswith('.mp3'))
    sfx_tot = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.startswith('sfx_'))
    print('sfx', round(sfx_tot / 1024), 'KB; all', round(tot / 1024), 'KB')

if __name__ == '__main__':
    main()
