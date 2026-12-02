#!/usr/bin/env python3
"""Install the chosen variants into build/music/ (what the game ships).
Usage: python3 tools/music/install.py menu:A bed:A think:A finale:A winner:A   [--from /home/user/musicpick/audio]"""
import os, sys, json, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
args = sys.argv[1:]
src = '/home/user/musicpick/audio'
if '--from' in args:
    i = args.index('--from'); src = args[i + 1]; del args[i:i + 2]
meta = json.load(open(os.path.join(src, 'tracks.json')))
dst = os.path.join(ROOT, 'build', 'music'); os.makedirs(dst, exist_ok=True)
out = {}
for a in args or ['menu:A', 'bed:A', 'think:A', 'finale:A', 'winner:A']:
    cue, v = a.split(':')
    m = meta[f'{cue}-{v}']
    shutil.copyfile(os.path.join(src, f'{cue}-{v}.mp3'), os.path.join(dst, f'{cue}.mp3'))
    e = {'variant': v, 'file': f'{cue}.mp3', 'loopStart': m['loopStart'], 'loopEnd': m['loopEnd'], 'bpm': m['bpm']}
    if 'intro' in m:
        shutil.copyfile(os.path.join(src, f'{cue}-{v}-intro.mp3'), os.path.join(dst, f'{cue}-intro.mp3'))
        e['intro'] = {'file': f'{cue}-intro.mp3', 'length': m['intro']}
    out[cue] = e
json.dump(out, open(os.path.join(dst, 'tracks.json'), 'w'), indent=1)
print(json.dumps(out, indent=1))
print('total', round(sum(os.path.getsize(os.path.join(dst, f)) for f in os.listdir(dst) if f.endswith('.mp3')) / 1024), 'KB')
