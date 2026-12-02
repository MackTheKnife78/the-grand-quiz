"""Render The Grand Quiz host clips with Kokoro.

Usage (from the TheGrandQuiz folder):
  .venv\\Scripts\\python.exe tools\\render.py VOICE [--limit N]

Reads data\\lines.tsv (key<TAB>text), renders every line that has no clip yet
to audio\\<key>.mp3, and keeps data\\manifest.js up to date so the game uses
clips as soon as they exist. Safe to stop and restart: it skips finished clips.
"""
import os, sys, time, subprocess, json
import numpy as np
import soundfile as sf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO = os.path.join(ROOT, 'audio')
DATA = os.path.join(ROOT, 'data')
os.makedirs(AUDIO, exist_ok=True)

voice = sys.argv[1] if len(sys.argv) > 1 else 'af_heart'
limit = int(sys.argv[sys.argv.index('--limit') + 1]) if '--limit' in sys.argv else None
lang = 'b' if voice.startswith('b') else 'a'

from kokoro import KPipeline
pipe = KPipeline(lang_code=lang)

# pronunciation fixes: data\say.tsv  (word<TAB>respelling), optional
fixes = []
sp = os.path.join(DATA, 'say.tsv')
if os.path.exists(sp):
    for l in open(sp, encoding='utf-8'):
        if '\t' in l:
            a, b = l.rstrip('\n').split('\t', 1)
            fixes.append((a, b))

def write_manifest():
    have = sorted(f[:-4] for f in os.listdir(AUDIO) if f.endswith('.mp3'))
    m = {k: f'audio/{k}.mp3' for k in have}
    tmp = os.path.join(DATA, 'manifest.js.tmp')
    with open(tmp, 'w', encoding='utf-8') as fh:
        fh.write('window.POLY_CLIPS=' + json.dumps(m) + ';\n')
    os.replace(tmp, os.path.join(DATA, 'manifest.js'))
    return len(m)

def save_mp3(path, audio):
    try:
        sf.write(path, audio, 24000, format='MP3')
    except Exception:
        wav = path[:-4] + '.wav'
        sf.write(wav, audio, 24000)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-b:a', '48k', path], check=True)
        os.remove(wav)

lines = []
for l in open(os.path.join(DATA, 'lines.tsv'), encoding='utf-8'):
    if '\t' in l:
        k, t = l.rstrip('\n').split('\t', 1)
        lines.append((k, t))
todo = [(k, t) for k, t in lines if not os.path.exists(os.path.join(AUDIO, k + '.mp3'))]
if limit:
    todo = todo[:limit]
print(f'{len(lines)} lines, {len(todo)} to render with {voice}', flush=True)

t0 = time.time()
for n, (k, t) in enumerate(todo, 1):
    for a, b in fixes:
        t = t.replace(a, b)
    parts = [np.asarray(audio) for _, _, audio in pipe(t, voice=voice, speed=1.0) if audio is not None]
    if not parts:
        print('EMPTY', k, flush=True)
        continue
    audio = np.concatenate(parts)
    # trim leading/trailing near-silence and normalise peak
    nz = np.where(np.abs(audio) > 0.01)[0]
    if len(nz):
        audio = audio[max(0, nz[0] - 1200): nz[-1] + 2400]
    peak = float(np.max(np.abs(audio))) or 1.0
    audio = audio * (0.89 / peak)
    save_mp3(os.path.join(AUDIO, k + '.mp3'), audio)
    if n % 25 == 0 or n == len(todo):
        have = write_manifest()
        el = time.time() - t0
        print(f'{n}/{len(todo)} done, {have} clips total, {el/60:.1f} min elapsed, ~{el/n*(len(todo)-n)/60:.0f} min left', flush=True)
write_manifest()
print('finished', flush=True)
