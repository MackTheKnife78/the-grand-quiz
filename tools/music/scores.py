"""The Grand Quiz score: five cues x three variants (A/B/C). Every melody and progression here is original.
Themes are written in C and transposed to each variant's key. See docs/music/THEORY.md for the reasoning."""
from engine import Score
from band import brass4, prog, melody, walking, two_feel, comp, pads, section_hits, swing_drums, pop_drums, chord_at, close_below
from theory import mel, Chord, near, voice

# ---------------------------------------------------------------- MENU theme ("Spotlight"), 16 bars, written in C
MENU_CH = ['C6', 'A7', 'Dm7', 'G7', 'Em7 A7', 'Dm7 G7', 'C6 A7', 'Dm7 G7',
           'C6', 'C7', 'F6', 'F#dim7', 'C/G A7', 'Dm7 G7', 'C6', 'Dm7 G7']
MENU_POP = ['C', 'Am7', 'Dm7', 'G7', 'Em7 A7', 'Dm7 G7', 'C A7', 'Dm7 G7',
            'C', 'C7', 'F', 'Fm6', 'C/G A7', 'Dm7 G7', 'C', 'Dm7 G7']
MENU_MEL = ('E5:.5 G5:.5 A5:1.5 G5:.5 E5:1 '
            'G5:1 E5:.5 C#5:1.5 r:1 '
            'F5:.5 A5:.5 C6:1.5 A5:.5 F5:1 '
            'E5:1 D5:.5 B4:1.5 r:1 '
            'G5:.5 G5:.5 G5:1 G5:.5 F#5:1.5 '
            'F5:.5 F5:.5 F5:1 E5:.5 D5:1.5 '
            'E5:1.5 C5:.5 r:.5 C#5:.5 E5:.5 G5:.5 '
            'A5:1 G5:.5 F5:.5 E5:.5 D5:.5 B4:1 '
            'E5:.5 G5:.5 A5:1.5 G5:.5 E5:1 '
            'Bb5:1 A5:.5 G5:1.5 r:1 '
            'A5:.5 A5:.5 A5:1 C6:1 A5:1 '
            'C6:1.5 A5:.5 F#5:2 '
            'G5:1.5 E5:.5 r:.5 E5:.5 G5:.5 Bb5:.5 '
            'A5:1 F5:.5 D5:.5 B4:.5 D5:.5 F5:1 '
            'E5:3 r:1 '
            'r:1 D5:.5 E5:.5 F5:.5 F#5:.5 G5:1')
MENU_POP_MEL = MENU_MEL.replace('C#5:1.5', 'C5:1.5').replace('C6:1.5 A5:.5 F#5:2', 'C6:1.5 Ab5:.5 F5:2').replace('Bb5:.5 A5:1 F5', 'Bb5:.5 A5:1 F5')

def menu_A():
    """Bb major big band: trumpets + trombones + tenor sax, walking bass, piano, swing kit."""
    t = -2
    S = Score(bpm=138, bars=16, swing=.15, seed=11)
    beats, segs = prog(MENU_CH, t)
    notes = melody(S, 'tpt', MENU_MEL, t=t, vel=96, short='tptS')
    # 2nd trumpet and trombones harmonise long melody notes in close position; tenor doubles the lead an octave down
    for b, ns, d in mel(MENU_MEL)[0]:
        c = chord_at(segs, b)
        n = ns[0] + t
        if d >= 1: brass4(S, b, n, c, d * .93, 80)
        S.add('sax' if d > .5 else 'saxS', b, n - 12, d * .92, 74)
    # band answers in the gaps of the tune: stabs on the "and" of 2/4 and a shout in bars 15-16
    hits = [(1 * 4 + 2.5, .5), (1 * 4 + 3.5, 1.2), (3 * 4 + 2.5, .5), (3 * 4 + 3.5, 1.2), (9 * 4 + 2.5, .5), (9 * 4 + 3.5, 1.2),
            (14 * 4 + 3, .5), (14 * 4 + 3.5, .5), (15 * 4, .6), (15 * 4 + 1.5, .5)]
    section_hits(S, [('tpt', 'tptS', (70, 82)), ('tpt2', 'tpt2S', (64, 77)), ('tbn', 'tbnS', (55, 67)), ('tbn2', 'tbn2S', (48, 62))], segs, hits, vel=92)
    walking(S, 'bass', beats, lo=28, hi=47, vel=92, seed=21)
    comp(S, 'piano', segs, 16, lo=56, hi=74, vel=58, seed=4)
    swing_drums(S, 16, vel=74, fills=(7, 15), crash=(0, 8), kick='feather', snare_comp=.3)
    S.balance = {'tpt,tptS': 0, 'tpt2,tpt2S': -6, 'tbn,tbnS': -6, 'tbn2,tbn2S': -8, 'sax,saxS': -7, 'piano': -11, 'bass': -10, 'drums': -6}
    return S

def menu_B():
    """F major jazz trio: piano plays the tune with left-hand shells, upright bass walks, brushes and ride."""
    t = 5 - 12
    S = Score(bpm=126, bars=16, swing=.16, seed=12)
    beats, segs = prog(MENU_CH, t)
    # right hand: melody with a chord tone under long notes (block-chord flavour)
    for b, ns, d in mel(MENU_MEL)[0]:
        n = ns[0] + t + 12
        v = 84 + (6 if b % 2 == 0 else 0)
        S.add('piano', b, n, d * .9, v, hum=.008)
        if d >= 1:
            c = chord_at(segs, b)
            h = close_below(n, c, 2)
            for x in h: S.add('piano', b + .01, x, d * .9, v - 18, hum=.006)
    # left hand: shell voicings (root-less 3rd + 7th) on Charleston rhythm
    comp(S, 'piano', segs, 16, lo=50, hi=64, vel=54, seed=8, cells=('charleston', 'two', 'push', 'late'))
    walking(S, 'bass', beats, lo=28, hi=48, vel=90, seed=22)
    swing_drums(S, 16, vel=66, fills=(15,), crash=(0,), kick='feather', snare_comp=.15, brushes=False, ride_v=.9)
    for b in range(16):
        for o in (0, 1, 2, 3):
            S.add('drums', b * 4 + o, 'shk' if o % 2 == 0 else 'shku', .3, 46, swing=False, hum=.006)  # brush-like swish
    S.balance = {'piano': 0, 'bass': -9, 'drums': -8}
    return S

def menu_C():
    """D major sunny studio-pop: vibes tune, harp arpeggios, string pad, pizz bass, light straight-eighth kit."""
    t = 2
    S = Score(bpm=116, bars=16, swing=0, seed=13)
    beats, segs = prog(MENU_POP, t)
    melody(S, 'vibesH', MENU_POP_MEL, t=t, vel=92)
    melody(S, 'glock', MENU_POP_MEL, t=t, vel=62, oct=1, only=(32, 64))
    pads(S, ['vln', 'vla', 'vc'], segs, [(62, 76), (55, 67), (43, 55)], vel=56)
    # harp: rising broken chord in eighths
    for b0, d, c in segs:
        tones = c.tones()
        base = near(tones[0], 55, 50, 62)
        arp = sorted({near(p, base + 4, base, base + 12) for p in tones})
        arp = arp + [x + 12 for x in arp]
        for i in range(int(d * 2)):
            S.add('harp', b0 + i * .5, arp[i % len(arp)], .9, 64 + (8 if i == 0 else 0), hum=.006)
    two_feel(S, 'bass', segs, lo=30, hi=50, vel=90, pickups=True)
    pop_drums(S, 16, vel=64, fills=(7, 15), crash=(0, 8), back='xstick', hats=8, shaker=True)
    S.balance = {'vibesH': 0, 'glock': -9, 'harp': -9, 'vln,vla,vc': -7, 'bass': -11, 'drums': -8}
    return S

CUES = {}
CUES['menu'] = {'A': menu_A, 'B': menu_B, 'C': menu_C}

# ---------------------------------------------------------------- BED ("Between Rounds"), 16 bars, written in C
BED_CH = ['Cmaj7', 'Am7', 'Dm7', 'G9', 'Em7', 'A7', 'Dm7', 'G7sus G7',
          'Fmaj7', 'Fm6', 'Em7', 'A7b9', 'Dm7', 'G7', 'C6', 'Dm7 G7']
BED_POP = ['Cmaj7', 'Am7', 'Dm7', 'G', 'Em7', 'Am7', 'Dm7', 'Gsus4 G',
           'Fmaj7', 'Fm6', 'Em7', 'A7', 'Dm7', 'G', 'C', 'Dm7 G']
BED_MEL = ('r:1 E5:.5 G5:.5 A5:2 r:2 G5:1 E5:1 F5:2 A5:1 G5:1 F5:3 r:1 r:16 '
           'r:1 A4:.5 C5:.5 E5:2 r:1 Ab4:.5 C5:.5 D5:2 G4:1 B4:1 D5:2 C#5:2 Bb4:2 r:16')
BED_FILL = 'r:20 r:2 E5:.5 G5:.5 Bb5:.5 A5:.5 r:32 r:2 D5:.5 F5:.5 A5:.5 G5:.5 r:4'

def bed_A():
    """F major light swing: Rhodes comping, upright bass in two, brushed kit, soft vibes tune."""
    t = 5
    S = Score(bpm=100, bars=16, swing=.14, seed=21)
    beats, segs = prog(BED_CH, t)
    melody(S, 'vibes', BED_MEL, t=t - 12, vel=78, accent=4)
    melody(S, 'rhodes', BED_FILL, t=t - 12, vel=70, accent=4)
    comp(S, 'rhodes', segs, 16, lo=53, hi=70, vel=60, seed=31, cells=('charleston', 'push', 'two', 'long'))
    two_feel(S, 'bass', segs, lo=29, hi=48, vel=84, seed=32)
    swing_drums(S, 16, vel=58, fills=(), crash=(), kick='feather', snare_comp=.12, brushes=True, ride_v=.9)
    S.balance = {'vibes': 0, 'rhodes': -4, 'bass': -9, 'drums': -10}
    return S

def bed_B():
    """Eb major lounge trio: grand piano tune and comping, walking bass in the second half, ride and hi-hat."""
    t = 3
    S = Score(bpm=92, bars=16, swing=.15, seed=22)
    beats, segs = prog(BED_CH, t)
    melody(S, 'piano', BED_MEL, t=t, vel=74, accent=4)
    melody(S, 'piano', BED_FILL, t=t, vel=66, accent=4)
    comp(S, 'piano', segs, 16, lo=50, hi=66, vel=52, seed=41, cells=('charleston', 'two', 'late', 'long'))
    two_feel(S, 'bass', segs[:segs.index(next(x for x in segs if x[0] >= 32))], lo=29, hi=48, vel=84, seed=42)
    walking(S, 'bass', beats[32:], lo=29, hi=48, vel=80, seed=43, start=32)
    swing_drums(S, 16, vel=54, crash=(), kick='feather', snare_comp=.08, ride_v=.85)
    S.balance = {'piano': 0, 'bass': -8, 'drums': -12}
    return S

def bed_C():
    """G major straight-eighth studio pop: marimba ostinato, pizzicato strings, clarinet tune, soft kit."""
    t = 7
    S = Score(bpm=104, bars=16, swing=0, seed=23)
    beats, segs = prog(BED_POP, t)
    melody(S, 'clar', BED_MEL, t=t - 12, vel=80, accent=4)
    melody(S, 'flute', BED_FILL, t=t - 12, vel=70, accent=4)
    prev = None
    for b0, d, c in segs:  # marimba: 3+3+2 broken-chord ostinato
        v = voice(c.tones()[:3], 60, 76, prev); prev = v
        pat = [v[0], v[2], v[1], v[0], v[2], v[1], v[2], v[1]]
        for i in range(int(d * 2)):
            S.add('marimba', b0 + i * .5, pat[i % 8], .45, 70 + (10 if i % 8 in (0, 3, 6) else 0), hum=.006)
    for b0, d, c in segs:  # pizzicato violins on the off-beats of 2 and 4
        v = voice(c.tones()[:3], 67, 79)
        for o in (1.5, 3.5):
            if o < d:
                for n in v: S.add('vlnP', b0 + o, n, .3, 66, hum=.008)
    two_feel(S, 'bass', segs, lo=31, hi=50, vel=84, seed=51)
    pop_drums(S, 16, vel=52, crash=(), back='xstick', hats=8, shaker=False, kick=(0,))
    S.balance = {'clar': 0, 'flute': -2, 'marimba': -6, 'vlnP': -10, 'bass': -9, 'drums': -12}
    return S

# ---------------------------------------------------------------- THINK ("Clock's Ticking"), 8 bars, written in A minor
THINK_CH = ['Am', 'Am/G#', 'Am/G', 'Am/F#', 'Fmaj7', 'Dm7', 'E7sus', 'E7']

def _ostinato(S, inst, segs, lo, hi, vel, acc=(0, 3, 6)):
    prev = None
    for b0, d, c in segs:
        v = voice(c.tones()[:3], lo, hi, prev); prev = v
        pat = [v[0], v[2], v[1], v[2], v[0], v[2], v[1], v[2]]
        for i in range(int(d * 2)):
            S.add(inst, b0 + i * .5, pat[i % 8], .3, vel + (12 if i % 8 in acc else 0), hum=.005)

def think_A():
    """A minor suspense: pizzicato string ostinato, woodblock tick-tock, cello line cliche, glockenspiel question."""
    t = 0
    S = Score(bpm=96, bars=8, swing=0, seed=31)
    beats, segs = prog(THINK_CH, t)
    _ostinato(S, 'vlnP', segs, 64, 77, 64)
    for b, n in enumerate([45, 44, 43, 42, 41, 38, 40, 40]):
        S.add('vc', b * 4, n, 3.9, 58, swing=False, hum=.01)
        S.add('cbP', b * 4, n - 12, 1, 74, hum=.005); S.add('cbP', b * 4 + 2, n - 12, 1, 64, hum=.005)
    for b in range(8):
        for o in range(4): S.add('drums', b * 4 + o, 'woodh' if o % 2 == 0 else 'wood', .2, 60 if o % 2 == 0 else 50, swing=False, hum=.003)
    S.add('vln', 16, 88, 15.5, 40, swing=False)
    melody(S, 'glock', 'r:14 E6:1 r:1 r:12 B5:.5 G#5:1.5 r:2', vel=60)
    S.balance = {'vlnP': 0, 'vc': -5, 'cbP': -9, 'drums': -8, 'vln': -14, 'glock': -8}
    return S

def think_B():
    """D Dorian: marimba 3+3+2 ostinato, upright bass pedal, ticking hi-hat, vibes motif."""
    t = 5
    S = Score(bpm=104, bars=8, swing=0, seed=32)
    beats, segs = prog(['Am7', 'Bm7/A', 'Am7', 'Bm7/A', 'Fmaj7', 'G6', 'Am7', 'E7sus E7'], t)
    _ostinato(S, 'marimba', segs, 62, 76, 66)
    for b in range(8):
        r = 38 if b < 7 else 33
        S.add('bass', b * 4, r, 1.4, 86, swing=False, hum=.005); S.add('bass', b * 4 + 1.5, r, .5, 72, hum=.005)
        S.add('bass', b * 4 + 3, r + 7 if b < 7 else r + 7, .9, 70, hum=.005)
        for i in range(8): S.add('drums', b * 4 + i * .5, 'hat', .2, 44 + (10 if i % 2 == 0 else 0), swing=False, hum=.003)
    melody(S, 'vibesH', 'r:13 A5:.5 C6:.5 D6:2 r:13 F5:.5 E5:.5 C#5:2', vel=74)
    S.balance = {'marimba': 0, 'bass': -8, 'drums': -12, 'vibesH': -3}
    return S

def think_C():
    """E minor pedal point: staccato piano pulse, harp, low strings on E, clarinet line, muted triangle."""
    S = Score(bpm=90, bars=8, swing=0, seed=33)
    beats, segs = prog(['Em', 'Em', 'Am/E', 'Am/E', 'Cmaj7/E', 'Cmaj7/E', 'B7sus/E', 'B7/E'], 4 - 4)
    for b in range(8):
        for i in range(8):
            S.add('piano', b * 4 + i * .5, 76 if i % 2 == 0 else 71, .2, 56 + (10 if i in (0, 3, 6) else 0), hum=.004)
        S.add('vc', b * 4, 40, 3.9, 56, swing=False); S.add('cbP', b * 4, 28, 1.5, 76, hum=.004)
        S.add('drums', b * 4, 'trim', .3, 58, swing=False, hum=.003)
    for b0, d, c in segs[::2]:
        v = voice(c.tones(), 52, 70)
        for i, n in enumerate(v + [v[0] + 12]): S.add('harp', b0 + i * .5, n, 3, 62, hum=.004)
    melody(S, 'clar', 'B4:8 C5:8 B4:4 G4:4 A4:4 F#4:2 D#4:2', vel=70, accent=0)
    S.balance = {'piano': -2, 'clar': 0, 'harp': -7, 'vc': -6, 'cbP': -10, 'drums': -14}
    return S

# ---------------------------------------------------------------- FINALE ("Going for the Badge"), 8 bars
def finale_A():
    """D minor drama: timpani pedal, trombone and tuba ostinato, horn chords, trumpet call, tremolo strings, snare roll."""
    t = 2
    S = Score(bpm=126, bars=8, swing=0, seed=41)
    beats, segs = prog(['Cm', 'Cm', 'Ab/C', 'Ab/C', 'Fm/C', 'Fm/C', 'G7sus', 'G7b9'], t)
    for b in range(8):
        r = 50 if b < 6 else 45
        for o, ln, v in ((0, .5, 96), (1.5, .4, 84), (2, .5, 90), (3, .3, 80), (3.5, .4, 86)):
            S.add('tbnS', b * 4 + o, r, ln, v, hum=.004); S.add('tuba', b * 4 + o, r - 24 + 12, ln, v - 6, hum=.004)
        S.add('timp', b * 4, 50 if b < 6 else 45, 1, 92, hum=.003); S.add('timp', b * 4 + 2, 45 if b < 6 else 50, 1, 80, hum=.003)
        S.add('drums', b * 4, 'kick', .5, 70, swing=False); S.add('drums', b * 4 + 2, 'kick', .5, 62, swing=False)
    pads(S, ['horn'], segs, [(55, 69)], vel=70)
    pads(S, ['vlnTr'], segs, [(69, 84)], vel=62)
    melody(S, 'tpt', 'F5:.5 A5:.5 Bb5:1.5 A5:.5 F5:1 E5:3 r:1 D5:.5 F5:.5 G5:1.5 F5:.5 D5:1 F5:3 r:1 '
                     'Bb4:.5 D5:.5 Eb5:1.5 D5:.5 Bb4:1 D5:3 r:1 E5:1 G5:1 A5:2 Bb5:1 A5:1 G5:1 C#5:1', t=t - 2, vel=92, short='tptS')
    for i in range(16): S.add('drums', 24 + i * .5, 'snare', .3, 40 + i * 4, swing=False, hum=.003)
    S.add('drums', 0, 'crash', 3, 84, swing=False)
    S.balance = {'tpt,tptS': 0, 'horn': -6, 'vlnTr': -8, 'tbnS': -6, 'tuba': -9, 'timp': -6, 'drums': -8}
    return S

def finale_B():
    """C minor orchestral chase: spiccato strings ostinato, horn melody, timpani, cymbal swell into the loop."""
    S = Score(bpm=120, bars=8, swing=0, seed=42)
    beats, segs = prog(['Cm', 'Ab', 'Fm', 'G', 'Cm', 'Ab', 'Db', 'G7'], 0)
    prev = None
    for b0, d, c in segs:
        v = voice(c.tones()[:3], 60, 74, prev); prev = v
        for i in range(8):
            S.add('vlnSp', b0 + i * .5, v[[0, 1, 2, 1][i % 4]] + 12, .3, 70 + (14 if i % 4 == 0 else 0), hum=.004)
            S.add('vlaSp', b0 + i * .5, v[[2, 0, 1, 0][i % 4]], .3, 64 + (12 if i % 4 == 0 else 0), hum=.004)
        r = near(c.bass, 40, 36, 47)
        for i in range(8): S.add('vcSp', b0 + i * .5, r + (12 if i % 2 else 0), .3, 72 + (10 if i % 4 == 0 else 0), hum=.004)
        S.add('cbSp', b0, r - 12, .5, 84); S.add('cbSp', b0 + 2, r - 12, .5, 78)
        S.add('timp', b0, near(c.bass, 48, 41, 53), 1, 90); S.add('timp', b0 + 3.5, near(c.bass, 48, 41, 53), .5, 70)
    melody(S, 'horn', 'Eb4:.5 G4:.5 Ab4:1.5 G4:.5 Eb4:1 C4:3 r:1 C4:.5 Eb4:.5 F4:1.5 Eb4:.5 C4:1 B3:3 r:1 '
                      'Eb4:.5 G4:.5 Ab4:1.5 G4:.5 Eb4:1 Ab4:3 r:1 F4:1 Ab4:1 Db5:2 D5:1 Eb5:1 D5:1 B4:1', vel=90)
    S.add('drums', 30, 'swell', 2, 80, swing=False); S.add('drums', 0, 'crash', 3, 80, swing=False)
    S.balance = {'horn': 0, 'vlnSp': -5, 'vlaSp': -8, 'vcSp': -7, 'cbSp': -10, 'timp': -7, 'drums': -10}
    return S

def finale_C():
    """G minor TV-studio tension: piano octave ostinato, tom-toms, staccato trumpets, tuba, rising bass."""
    S = Score(bpm=132, bars=8, swing=0, seed=43)
    beats, segs = prog(['Gm', 'Ab/G', 'Gm', 'Ab/G', 'Eb', 'F', 'D7sus', 'D7'], 0)
    for b0, d, c in segs:
        r = near(c.bass, 43, 36, 47)
        for i in range(8): S.add('piano', b0 + i * .5, r + 12 * (i % 2), .35, 74 + (12 if i % 4 == 0 else 0), hum=.004)
        S.add('tuba', b0, r, .9, 90); S.add('tuba', b0 + 1.5, r, .4, 80); S.add('tuba', b0 + 3, r + 7 if r + 7 < 50 else r - 5, .8, 84)
        for o, p in ((0, 'toml'), (.75, 'toml'), (1.5, 'tomh'), (2, 'toml'), (2.75, 'toml'), (3.5, 'tomh')):
            S.add('drums', b0 + o, p, .5, 74 + (10 if o == 0 else 0), swing=False, hum=.003)
        S.add('drums', b0 + 1, 'rim', .3, 70, swing=False); S.add('drums', b0 + 3, 'rim', .3, 74, swing=False)
        tops = voice(c.tones()[:3], 67, 79)
        for o in (1.5, 3.5):
            for n in tops: S.add('tptS', b0 + o, n, .3, 84, hum=.006)
    melody(S, 'tpt', 'r:16 G5:.5 Bb5:.5 C6:1.5 Bb5:.5 G5:1 Ab5:3 r:1 Bb5:2 G5:2 C6:2 A5:2 r:4 F#5:2 A5:2', vel=94)
    S.add('drums', 0, 'crash', 3, 86, swing=False)
    S.balance = {'tpt': 0, 'tptS': -6, 'piano': -6, 'tuba': -8, 'drums': -6}
    return S

# ---------------------------------------------------------------- WINNER: fanfare intro + 8-bar victory vamp
WIN_CH = ['C6', 'Am7', 'Dm7', 'G7', 'C6', 'A7', 'Dm7', 'G7']
WIN_MEL = ('C6:1.5 G5:.5 A5:.5 G5:.5 E5:1 r:.5 E5:.5 G5:.5 A5:1.5 G5:.5 r:.5 F5:.5 A5:.5 C6:1.5 A5:.5 F5:1 G5:1 F5:.5 D5:1.5 r:1 '
           'E5:.5 G5:.5 A5:1.5 G5:.5 E5:1 G5:1 E5:.5 C#5:1.5 r:1 F5:.5 A5:.5 C6:1 D6:1 C6:1 B5:1 A5:.5 G5:.5 F5:.5 D5:.5 B4:1')
FANFARE = 'G4:.5 C5:.5 E5:.5 G5:1.5 E5:.5 G5:.5 A5:.5 C6:.5 D6:1 B5:1 D6:1'
FAN_CH = ['C', 'F G7']

def _fanfare(S, t, lead='tpt', vel=100, timp=True):
    beats, segs = prog(FAN_CH, t)
    melody(S, lead, FANFARE, t=t, vel=vel, short=lead + 'S' if lead == 'tpt' else None)
    for b, ns, d in mel(FANFARE)[0]:
        c = chord_at(segs, b)
        brass4(S, b, ns[0] + t, c, d * .9, vel - 10, short=d <= .5)
    if timp:
        S.add('timp', 0, 48 + t if 48 + t <= 54 else 36 + t, 1, 100); S.add('timp', 2, 43 + t, 1, 90)
        for i in range(8): S.add('timp', 6 + i * .25, 43 + t, .3, 60 + i * 5, swing=False)
    S.add('drums', 0, 'crash', 3, 96, swing=False); S.add('drums', 0, 'kick', .5, 96, swing=False)
    S.add('drums', 6, 'roll', 2, 80, swing=False)
    return segs

def winner_A():
    """C major victory big band: brass fanfare with timpani, then a swinging shout chorus vamp."""
    t = 0
    I = Score(bpm=132, bars=2, swing=0, seed=51)
    _fanfare(I, t)
    I.balance = {'tpt,tptS': 0, 'tpt2,tpt2S': -5, 'tbn,tbnS,tbn2,tbn2S': -5, 'timp': -5, 'drums': -6}
    S = Score(bpm=132, bars=8, swing=.15, seed=52)
    beats, segs = prog(WIN_CH, t)
    melody(S, 'tpt', WIN_MEL, t=t, vel=98, short='tptS')
    for b, ns, d in mel(WIN_MEL)[0]:
        c = chord_at(segs, b); n = ns[0] + t
        if d >= 1: brass4(S, b, n, c, d * .93, 84)
        S.add('sax' if d > .5 else 'saxS', b, n - 12, d * .92, 78)
    melody(S, 'glock', WIN_MEL, t=t, vel=58, oct=1, only=(0, 16))
    walking(S, 'bass', beats, lo=28, hi=47, vel=94, seed=61)
    comp(S, 'piano', segs, 8, lo=56, hi=74, vel=62, seed=62)
    swing_drums(S, 8, vel=80, fills=(7,), crash=(0, 4), kick='feather', snare_comp=.35)
    S.balance = {'tpt,tptS': 0, 'tpt2': -6, 'tbn': -6, 'tbn2': -8, 'sax,saxS': -7, 'glock': -10, 'piano': -11, 'bass': -10, 'drums': -5}
    return I, S

def winner_B():
    """D major party: trumpet fanfare, then I-vi-IV-V vamp with xylophone and violins, claps, brass off-beats."""
    t = 2
    I = Score(bpm=140, bars=2, swing=0, seed=53)
    _fanfare(I, t)
    pads(I, ['vln'], prog(FAN_CH, t)[1], [(67, 81)], vel=80)
    I.balance = {'tpt,tptS': 0, 'tpt2,tpt2S': -5, 'tbn,tbnS,tbn2,tbn2S': -5, 'vln': -6, 'timp': -5, 'drums': -6}
    S = Score(bpm=140, bars=8, swing=0, seed=54)
    beats, segs = prog(['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G7'], t)
    melody(S, 'xylo', WIN_MEL.replace('C#5', 'C5'), t=t, vel=94)
    melody(S, 'vln', WIN_MEL.replace('C#5', 'C5'), t=t - 12, vel=78, legato=1)
    for b0, d, c in segs:
        tops = voice(c.tones()[:3], 62, 74)
        for o in (.5, 1.5, 2.5, 3.5):
            for i, n in enumerate(tops): S.add(['tptS', 'tpt2S', 'tbnS'][i], b0 + o, n, .3, 80, hum=.005)
        r = near(c.bass, 38, 31, 45)
        for o, n in ((0, r), (1, r + 12), (1.5, r + 7), (2, r), (3, r + 12), (3.5, r + 10 if c.q == '7' else r + 9)):
            S.add('bass', b0 + o, n, .45, 88, hum=.004)
    pop_drums(S, 8, vel=76, fills=(7,), crash=(0, 4), back='snare', hats=8)
    for b in range(8):
        for o in (1, 3): S.add('drums', b * 4 + o, 'clap', .3, 80, swing=False, hum=.006)
    S.balance = {'xylo': 0, 'vln': -3, 'tptS,tpt2S,tbnS': -8, 'bass': -9, 'drums': -6}
    return I, S

def winner_C():
    """Eb major shuffle: horn and timpani fanfare, then tenor sax and brass over a swinging piano vamp."""
    t = 3
    I = Score(bpm=126, bars=2, swing=0, seed=55)
    beats_i, segs_i = prog(FAN_CH, t)
    melody(I, 'horn', FANFARE, t=t - 12, vel=100)
    pads(I, ['tbn', 'horn'], segs_i, [(50, 60), (58, 67)], vel=84)
    I.add('timp', 0, 51, 1, 100); I.add('timp', 2, 46, 1, 90)
    for i in range(8): I.add('timp', 6 + i * .25, 46, .3, 60 + i * 5, swing=False)
    I.add('drums', 0, 'crash', 3, 92, swing=False); I.add('drums', 6, 'swell', 2, 80, swing=False)
    I.balance = {'horn': 0, 'tbn': -5, 'timp': -4, 'drums': -7}
    S = Score(bpm=126, bars=8, swing=.17, seed=56)
    beats, segs = prog(['C6', 'A7', 'Dm7', 'G7', 'C6', 'A7', 'Dm7 G7', 'C6 G7'], t)
    melody(S, 'sax', WIN_MEL, t=t - 12, vel=92, short='saxS')
    hits = [(b * 4 + o, .5) for b in range(8) for o in (1.5, 3.5) if b % 2 == 0]
    section_hits(S, [('tpt', 'tptS', (68, 79)), ('tpt2', 'tpt2S', (62, 74)), ('tbn', 'tbnS', (55, 67))], segs, hits, vel=88)
    for b0, d, c in segs:  # shuffle piano: left-hand boogie on root/6th, right-hand chords on 2 and 4
        r = near(c.bass, 43, 38, 50)
        for i, o in enumerate((0, 1, 2, 3)[:int(d)]):
            S.add('piano', b0 + o, r, .6, 70); S.add('piano', b0 + o + .5, r + (9 if i % 2 else 7), .4, 62)
        v = voice(c.rootless(), 60, 74)
        for o in (1, 3):
            if o < d or d == 4:
                for n in v: S.add('piano', b0 + o, n, .5, 58)
    walking(S, 'bass', beats, lo=28, hi=47, vel=90, seed=71)
    swing_drums(S, 8, vel=78, fills=(7,), crash=(0,), kick='feather', snare_comp=.3)
    S.balance = {'sax': 0, 'saxS': -2, 'tpt,tptS': -9, 'tpt2,tpt2S': -11, 'tbn,tbnS': -11, 'piano': -7, 'bass': -9, 'drums': -6}
    return I, S

CUES['bed'] = {'A': bed_A, 'B': bed_B, 'C': bed_C}
CUES['think'] = {'A': think_A, 'B': think_B, 'C': think_C}
CUES['finale'] = {'A': finale_A, 'B': finale_B, 'C': finale_C}
CUES['winner'] = {'A': winner_A, 'B': winner_B, 'C': winner_C}

# ---------------------------------------------------------------- POLISH pass ("cleaner and sharper") on the owner's picks
from engine import make_ir
_ROOM = None
def _polish(S, lead, low=('bass', 'drums', 'cbP', 'tuba', 'timp'), short=None):
    """Production settings for the picked cues: a short dry room with pre-delay, high-pass on every non-bass part,
    a 300 Hz cut, presence/air on the melody, tighter timing, shorter note tails and choked drums."""
    global _ROOM
    if _ROOM is None: _ROOM = make_ir(rt=.8, length=1.2, pre=.028, seed=11, bright=.4)
    S.tight = .3
    S.polish = dict(rel=.55, hp=120, mudcut=-4.0, send=.5, ir=_ROOM, lead=lead, lowparts=low, presence=3.0, air=2.0,
                    short=dict({'bass': .72}, **(short or {})),
                    choke={'kick': .22, 'hatp': .16, 'hat': .14, 'ghost': .16, 'shk': .12, 'shku': .12, 'ride': 1.4, 'crash': 2.2, 'woodh': .2, 'wood': .2})
    return S

def menu_B2():
    """Polished menu B: melody and left hand on separate buses, thinner left-hand shells below the tune,
    harder accents, lighter swish, tighter time."""
    t = 5 - 12
    S = Score(bpm=126, bars=16, swing=.16, seed=12)
    beats, segs = prog(MENU_CH, t)
    for b, ns, d in mel(MENU_MEL)[0]:
        n = ns[0] + t + 12
        v = 82 + (14 if b % 2 == 0 else 4 if b % 1 == 0 else 0)
        S.add('piano', b, n, d * .85, v, hum=.008)
        if d >= 1.5:  # only long notes get one supporting chord tone (was two on every long note)
            h = close_below(n, chord_at(segs, b), 1)
            for x in h: S.add('piano', b + .01, x, d * .85, v - 22, hum=.006)
    comp(S, 'pianoL', segs, 16, lo=48, hi=62, vel=52, seed=8, cells=('charleston', 'two', 'push'))
    walking(S, 'bass', beats, lo=28, hi=48, vel=92, seed=22)
    swing_drums(S, 16, vel=66, fills=(15,), crash=(0,), kick='feather', snare_comp=.12, ride_v=.9)
    for b in range(16):
        for o in (1, 3): S.add('drums', b * 4 + o, 'shku', .2, 40, swing=False)
    S.balance = {'piano': 0, 'pianoL': -7, 'bass': -9, 'drums': -9}
    return _polish(S, lead=('piano',))

def bed_A2():
    """Polished bed A: vibes tune an octave up, clear of the Rhodes, whose comping moves lower and gets thinner."""
    t = 5
    S = Score(bpm=100, bars=16, swing=.14, seed=21)
    beats, segs = prog(BED_CH, t)
    melody(S, 'vibes', BED_MEL, t=t, vel=80, accent=10)
    melody(S, 'vibes', BED_FILL, t=t, vel=68, accent=8)
    comp(S, 'rhodes', segs, 16, lo=50, hi=65, vel=58, seed=31, cells=('charleston', 'push', 'two'))
    two_feel(S, 'bass', segs, lo=29, hi=48, vel=88, seed=32)
    swing_drums(S, 16, vel=58, fills=(), crash=(), kick='feather', snare_comp=.08, brushes=True, ride_v=.85)
    S.balance = {'vibes': 0, 'rhodes': -6, 'bass': -9, 'drums': -11}
    return _polish(S, lead=('vibes',))

def think_A2():
    """Polished think A: crisper pizzicato with accented downbeats, cello line in its own octave,
    shorter double-bass notes, dry woodblock."""
    S = Score(bpm=96, bars=8, swing=0, seed=31)
    beats, segs = prog(THINK_CH, 0)
    _ostinato(S, 'vlnP', segs, 64, 77, 62, acc=(0, 4))
    for b, n in enumerate([45, 44, 43, 42, 41, 38, 40, 40]):
        S.add('vc', b * 4, n, 3.6, 56, swing=False)
        S.add('cbP', b * 4, n - 12, .6, 82); S.add('cbP', b * 4 + 2, n - 12, .5, 66)
    for b in range(8):
        for o in range(4): S.add('drums', b * 4 + o, 'woodh' if o % 2 == 0 else 'wood', .2, 64 if o == 0 else 56 if o == 2 else 48, swing=False)
    S.add('vln', 16, 88, 15.5, 38, swing=False)
    melody(S, 'glock', 'r:14 E6:1 r:1 r:12 B5:.5 G#5:1.5 r:2', vel=66)
    S.balance = {'vlnP': 0, 'vc': -6, 'cbP': -9, 'drums': -8, 'vln': -15, 'glock': -7}
    return _polish(S, lead=('vlnP', 'glock'), low=('cbP', 'drums', 'vc'), short={'vlnP': .8})

def finale_A2():
    """Polished finale A: strings moved above the trumpet, thinner horn chords, punchier low-brass ostinato."""
    t = 2
    S = Score(bpm=126, bars=8, swing=0, seed=41)
    beats, segs = prog(['Cm', 'Cm', 'Ab/C', 'Ab/C', 'Fm/C', 'Fm/C', 'G7sus', 'G7b9'], t)
    for b in range(8):
        r = 50 if b < 6 else 45
        for o, ln, v in ((0, .4, 104), (1.5, .3, 82), (2, .4, 96), (3, .25, 78), (3.5, .3, 88)):
            S.add('tbnS', b * 4 + o, r, ln, v); S.add('tuba', b * 4 + o, r - 12, ln, v - 8)
        S.add('timp', b * 4, 50 if b < 6 else 45, .8, 100); S.add('timp', b * 4 + 2, 45 if b < 6 else 50, .8, 80)
        S.add('drums', b * 4, 'kick', .4, 82, swing=False); S.add('drums', b * 4 + 2, 'kick', .4, 66, swing=False)
    for b0, d, c in segs:  # horns: two notes (3rd and 5th/7th) instead of full chords
        v = voice(c.tones()[1:3], 58, 69)
        for n in v: S.add('horn', b0, n, d * .95, 68, swing=False)
    pads(S, ['vlnTr'], segs, [(76, 88)], vel=58, maxspan=12)
    melody(S, 'tpt', 'F5:.5 A5:.5 Bb5:1.5 A5:.5 F5:1 E5:3 r:1 D5:.5 F5:.5 G5:1.5 F5:.5 D5:1 F5:3 r:1 '
                     'Bb4:.5 D5:.5 Eb5:1.5 D5:.5 Bb4:1 D5:3 r:1 E5:1 G5:1 A5:2 Bb5:1 A5:1 G5:1 C#5:1', t=0, vel=96, short='tptS', accent=12, legato=.9)
    for i in range(16): S.add('drums', 24 + i * .5, 'snare', .25, 44 + i * 4, swing=False)
    S.add('drums', 0, 'crash', 3, 88, swing=False)
    S.balance = {'tpt,tptS': 0, 'horn': -8, 'vlnTr': -10, 'tbnS': -6, 'tuba': -9, 'timp': -6, 'drums': -7}
    return _polish(S, lead=('tpt', 'tptS'))

def winner_A2():
    """Polished winner A: no saxophone doubling under the brass, lighter piano, tighter shout chorus."""
    t = 0
    I = Score(bpm=132, bars=2, swing=0, seed=51)
    _fanfare(I, t)
    I.balance = {'tpt,tptS': 0, 'tpt2,tpt2S': -6, 'tbn,tbnS,tbn2,tbn2S': -6, 'timp': -5, 'drums': -6}
    _polish(I, lead=('tpt', 'tptS'))
    S = Score(bpm=132, bars=8, swing=.15, seed=52)
    beats, segs = prog(WIN_CH, t)
    melody(S, 'tpt', WIN_MEL, t=t, vel=100, short='tptS', accent=12, legato=.9)
    for b, ns, d in mel(WIN_MEL)[0]:
        if d >= 1: brass4(S, b, ns[0] + t, chord_at(segs, b), d * .9, 82)
    melody(S, 'glock', WIN_MEL, t=t, vel=58, oct=1, only=(0, 16))
    walking(S, 'bass', beats, lo=28, hi=47, vel=96, seed=61)
    comp(S, 'piano', segs, 8, lo=55, hi=69, vel=56, seed=62, cells=('charleston', 'push', 'two'))
    swing_drums(S, 8, vel=80, fills=(7,), crash=(0, 4), kick='feather', snare_comp=.25)
    S.balance = {'tpt,tptS': 0, 'tpt2': -7, 'tbn': -7, 'tbn2': -9, 'glock': -11, 'piano': -13, 'bass': -10, 'drums': -6}
    return I, _polish(S, lead=('tpt', 'tptS'))

CUES['menu']['B2'] = menu_B2; CUES['bed']['A2'] = bed_A2; CUES['think']['A2'] = think_A2
CUES['finale']['A2'] = finale_A2; CUES['winner']['A2'] = winner_A2
