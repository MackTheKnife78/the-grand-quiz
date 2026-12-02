#!/usr/bin/env python3
"""Download the recorded-instrument samples used to render The Grand Quiz score.
Only CC0 / free-to-use sample sets (see docs/music/AUDIO-SOURCES.md). Files are data: nothing in them is executed.
Writes assets-src/samples/<lib>/... (not committed) and assets-src/samples/instruments.json (region maps).
Usage: python3 -I tools/music/fetch_samples.py"""
import os, re, json, sys, subprocess, urllib.parse, concurrent.futures as cf
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets-src', 'samples')
RAW = 'https://raw.githubusercontent.com/'
VSCO_SFZ = RAW + 'sgossner/VSCO-2-CE/SFZ/'
VSCO_SMP = RAW + 'sgossner/VSCO-2-CE/master/'
VCSL_SFZ = RAW + 'smpldsnds/sgossner-vcsl/main/'
VCSL_SMP = RAW + 'sgossner/VCSL/master/'
NOTE = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}
def key(v):
    v = v.strip()
    if re.fullmatch(r'-?\d+', v): return int(v)
    m = re.fullmatch(r'([a-gA-G])([#b]?)(-?\d)', v)
    if not m: raise ValueError(v)
    n = NOTE[m.group(1).lower()] + (1 if m.group(2) == '#' else -1 if m.group(2) == 'b' else 0)
    return n + (int(m.group(3)) + 1) * 12
def parse(txt):
    txt = re.sub(r'//[^\n]*', '', txt)
    defs = {}
    for m in re.finditer(r'#define\s+(\$\w+)\s+(\S+)', txt): defs[m.group(1)] = m.group(2)
    for k, v in defs.items(): txt = txt.replace(k, v)
    ctl, glob, master, group, regions = {}, {}, {}, {}, []
    cur = None
    for tok in re.split(r'(<\w+>)', txt):
        if re.fullmatch(r'<\w+>', tok):
            h = tok[1:-1]
            if h == 'control': cur = ctl = {}
            elif h == 'global': cur = glob = {}; master = {}; group = {}
            elif h == 'master': cur = master = {}; group = {}
            elif h == 'group': cur = group = {}
            elif h == 'region': cur = {}; regions.append((cur, dict(glob), dict(master), dict(group)))
            else: cur = {}
            continue
        if cur is None: continue
        # opcode=value; values (sample paths) may contain spaces: value runs until the next ' opcode='
        for m in re.finditer(r'(\w+)=(.*?)(?=\s+\w+=|\s*$)', tok, re.S | re.M):
            cur[m.group(1)] = m.group(2).strip()
    out = []
    for r, g, ma, gr in regions:
        d = {}; d.update(g); d.update(ma); d.update(gr); d.update(r); out.append(d)
    return ctl, out
def get(url):
    return subprocess.run(['curl', '-sS', '-f', '-m', '60', url], capture_output=True, check=True).stdout
# name: (lib, sfz url, sample base url, filter)
def rr1(d): return d.get('seq_position', '1') == '1' and float(d.get('lorand', '0')) == 0 and d.get('trigger', 'attack') == 'attack'
def nosus(d): return rr1(d) and int(d.get('hicc64', '127')) <= 64
INSTR = {}
for n in ['TrumpetSus', 'TrumpetStac', 'TromboneSus', 'TromboneStac', 'FHornSus', 'TubaStac', 'ViolinEnsSusVib', 'ViolaEnsSusVib',
          'CelloEnsSusVib', 'ViolinEnsSpic', 'ViolaEnsSpic', 'CelloEnsSpic', 'ContrabassSpic', 'ViolinEnsTrem', 'ViolinEnsPizz', 'CelloEnsPizz', 'ContrabassPizz', 'ClarinetSus', 'FluteSusVib', 'FluteStac', 'Harp',
          'Marimba', 'Xylophone', 'Glockenspiel', 'Timpani', 'OrganQuiet']:
    INSTR['vsco/' + n] = ('vsco', VSCO_SFZ + n + '.sfz', VSCO_SMP, rr1)
for n, f in [('Steinway', 'Chordophones/Zithers/Grand Piano, Steinway B'), ('VibesSoft', 'Idiophones/Struck Idiophones/Vibraphone - Soft Mallets'),
             ('VibesHard', 'Idiophones/Struck Idiophones/Vibraphone - Hard Mallets'), ('HiHat', 'Idiophones/Struck Idiophones/Hi-Hat Cymbal'),
             ('Snare', 'Membranophones/Struck Membranophones/Snare Drum, Modern 1'), ('Snare3', 'Membranophones/Struck Membranophones/Snare Drum, Modern 3'),
             ('BassDrum', 'Membranophones/Struck Membranophones/Bass Drum 1'), ('Ride', 'Idiophones/Struck Idiophones/Suspended Cymbal 2'),
             ('Crash', 'Idiophones/Struck Idiophones/Clash Cymbals 1'), ('Triangle', 'Idiophones/Struck Idiophones/Triangles'),
             ('Shaker', 'Idiophones/Struck Idiophones/Shaker, Small'), ('Claps', 'Idiophones/Struck Idiophones/Claps'),
             ('Woodblock', 'Idiophones/Struck Idiophones/Woodblock'), ('TomHi', 'Membranophones/Struck Membranophones/Tom 1'),
             ('TomLo', 'Membranophones/Struck Membranophones/Tom 2'), ('TimpHit', 'Membranophones/Struck Membranophones/Timpani 1 - Hit'),
             ('TimpRoll', 'Membranophones/Struck Membranophones/Timpani 1 - Roll'), ('TenorSax', 'Aerophones/Reed Aerophones/Tenor Saxophone - Vibrato'),
             ('TenorSaxStac', 'Aerophones/Reed Aerophones/Tenor Saxophone - Staccato'), ('Glock', 'Idiophones/Struck Idiophones/Glockenspiel'),
             ('Celesta', 'Idiophones/Struck Idiophones/Tubular Glockenspiel')]:
    INSTR['vcsl/' + n] = ('vcsl', VCSL_SFZ + urllib.parse.quote(f + '.sfz'), VCSL_SMP + urllib.parse.quote(os.path.dirname(f)) + '/',
                          nosus if n == 'Steinway' else (lambda d: d.get('trigger', 'attack') == 'attack'))
INSTR['smolken/Pizz'] = ('smolken', RAW + 'smpldsnds/sfzinstruments-dsmolken-double-bass/main/d_smolken_rubner_bass_pizz.sfz',
                         RAW + 'sfzinstruments/dsmolken.double-bass/master/', lambda d: rr1(d) and key(d.get('pitch_keycenter', '0')) < 70)
INSTR['jrhodes/Mono'] = ('jrhodes', RAW + 'sfzinstruments/jlearman.jRhodes3d/master/jRhodes3d-mono-no-xfade.sfz',
                         RAW + 'sfzinstruments/jlearman.jRhodes3d/master/', rr1)
def main():
    only = sys.argv[1:]
    jobs, inst = [], {}
    for name, (lib, sfz, base, flt) in INSTR.items():
        if only and name not in only: continue
        ctl, regs = parse(get(sfz).decode('utf-8', 'replace'))
        pre = (ctl.get('default_path', '') + ctl.get('prefix_sfz_path', '')).replace('\\', '/')
        rs = []
        for d in regs:
            if 'sample' not in d or not flt(d): continue
            rel = (pre + d['sample']).replace('\\', '/')
            dest = os.path.join(lib, rel)
            kc = key(d.get('pitch_keycenter', d.get('key', '60')))
            rs.append({'file': dest, 'key': kc, 'lo': key(d.get('lokey', d.get('key', str(kc)))), 'hi': key(d.get('hikey', d.get('key', str(kc)))),
                       'lovel': int(d.get('lovel', 0)), 'hivel': int(d.get('hivel', 127)), 'vol': float(d.get('volume', 0)),
                       'tune': float(d.get('tune', 0)), 'offset': int(float(d.get('offset', 0))), 'tr': float(d.get('transpose', 0))})
            jobs.append((base + urllib.parse.quote(rel), os.path.join(OUT, dest)))
        inst[name] = rs
        print(name, len(rs), 'regions')
    jobs = sorted(set(jobs))
    def dl(j):
        url, dest = j
        if os.path.exists(dest) and os.path.getsize(dest) > 1000: return None
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        r = subprocess.run(['curl', '-sS', '-f', '-m', '300', '--retry', '3', '-o', dest + '.part', url], capture_output=True)
        if r.returncode: return url + ' ' + r.stderr.decode()[:120]
        os.replace(dest + '.part', dest)
    with cf.ThreadPoolExecutor(8) as ex:
        errs = [e for e in ex.map(dl, jobs) if e]
    print(len(jobs), 'files,', len(errs), 'errors'); [print('ERR', e) for e in errs[:20]]
    p = os.path.join(OUT, 'instruments.json')
    old = json.load(open(p)) if os.path.exists(p) else {}
    old.update(inst); json.dump(old, open(p, 'w'), indent=0)
main()
