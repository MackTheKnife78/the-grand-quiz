#!/usr/bin/env python3
"""Render cues to loop-ready audio. Usage: python3 tools/music/render.py [cue[:variant] ...] (default: all 15)
Writes <out>/<cue>-<variant>.wav and .mp3 plus <out>/tracks.json (loop points, levels)."""
import os, sys, json, math, subprocess, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from engine import Mix, loop_from, write_wav, stats, SR, db, make_ir
from band import channels
import scores

OUT = os.environ.get('MUSIC_OUT', '/home/user/musicpick/audio')
GUARD = .15
TARGET = {'menu': -19.0, 'bed': -22.0, 'think': -23.0, 'finale': -20.0, 'winner': -18.5}
KBPS = os.environ.get('MUSIC_KBPS', '128')

def master(a, cue):
    st = stats(a)
    g = min(TARGET[cue] - st['rms'], -1.0 - st['peak'])  # gain trim only: never limit, never compress
    return a * db(g), g

def encode(wav, mp3):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-c:a', 'libmp3lame', '-b:a', KBPS + 'k', '-ar', str(SR), mp3], check=True)

def seam(a, L):
    """click check: compare the audio just before loopEnd with the audio just before loopStart (should be identical)."""
    g = int(GUARD * SR); n = int(round(L * SR))
    x = a[g + n - 256:g + n + 256]; y = a[g - 256:g + 256]
    return float(np.abs(x - y).max())

def main():
    want = sys.argv[1:] or [f'{c}:{v}' for c in scores.CUES for v in 'ABC']
    os.makedirs(OUT, exist_ok=True)
    meta_p = os.path.join(OUT, 'tracks.json')
    meta = json.load(open(meta_p)) if os.path.exists(meta_p) else {}
    chans = channels()
    ir = make_ir(rt=1.5)
    for w in want:
        cue, _, vs = w.partition(':')
        for v in (vs.split(',') if vs else 'ABC'):
            t0 = time.time()
            fn = scores.CUES[cue][v]
            res = fn()
            intro = None
            if isinstance(res, tuple): intro, S = res
            else: S = res
            mix = Mix(chans, ir)
            L = S.length
            full = mix.render(S, reps=3)
            loop = loop_from(full, L, 3, GUARD)
            head = None
            if intro is not None:
                head = mix.render(intro, reps=1)[:int(SR * (intro.length + 4))]
            # level the loop; the fanfare is levelled on its own to sit 1 dB above it (peaks still under -1 dBFS)
            loop, g = master(loop, cue)
            if head is not None:
                hs = stats(head[:int(SR * intro.length)])
                head = head * db(min(TARGET[cue] + 1 - hs['rms'], -1.0 - stats(head)['peak']))
            name = f'{cue}-{v}'
            wav = os.path.join(OUT, name + '.wav'); write_wav(wav, loop); encode(wav, os.path.join(OUT, name + '.mp3'))
            bal = {k: round(v - max(mix.bus_rms.values()), 1) for k, v in sorted(mix.bus_rms.items(), key=lambda x: -x[1])}
            m = dict(bal=bal, cue=cue, variant=v, bpm=S.bpm, bars=S.bars, loopStart=GUARD, loopEnd=round(GUARD + int(round(L * SR)) / SR, 6), length=round(len(loop) / SR, 4),
                     seam=round(seam(loop, L), 6), gain=round(g, 1), **stats(loop[int(GUARD * SR):int((GUARD + L) * SR)]),
                     doc=(fn.__doc__ or '').strip())
            if head is not None:
                hw = os.path.join(OUT, name + '-intro.wav'); write_wav(hw, head); encode(hw, os.path.join(OUT, name + '-intro.mp3'))
                m['intro'] = round(intro.length, 6); m['introStats'] = stats(head)
            m['kb'] = round(os.path.getsize(os.path.join(OUT, name + '.mp3')) / 1024 + (os.path.getsize(os.path.join(OUT, name + '-intro.mp3')) / 1024 if head is not None else 0), 1)
            meta[name] = m
            print(name, json.dumps({k: m[k] for k in m if k != 'doc'}), f'{time.time() - t0:.0f}s', flush=True)
            json.dump(meta, open(meta_p, 'w'), indent=1)
main()
