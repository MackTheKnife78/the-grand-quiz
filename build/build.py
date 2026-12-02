import os,re,sys,glob,subprocess,datetime
D=os.path.dirname(os.path.abspath(__file__))  # build/ (sources); works from any cwd
B=os.environ.get('GQ_ROOT',os.path.dirname(D))
VERSION='1.3.0'
def _sha():
    try: return subprocess.run(['git','-C',D,'rev-parse','--short','HEAD'],capture_output=True,text=True,timeout=10).stdout.strip() or 'dev'
    except Exception: return 'dev'
GQ_VERSION=f'{VERSION}+{_sha()}'
GQ_BUILD=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d')
def S(f): return os.path.join(D,f)
src=sys.argv[1] if len(sys.argv)>1 else 'checked'
DONE=sys.argv[2] if len(sys.argv)>2 else 'GEHASP'
v1={};cur=None
for l in open(f'{B}/v1-questions.txt'):
    l=l.strip()
    if not l: continue
    if l[0]=='#': cur=l[1]; v1.setdefault(cur,[]); continue
    v1[cur].append(l)
out=[];stats={}
for k in 'GEHASP':
    out.append('#'+k); n=0
    # v1 lines: prefer enriched version (with facts) if present
    ok=k in DONE
    enr=f'{B}/q/{src}/{k}-v1.txt'
    lines=[]
    if ok and os.path.exists(enr):
        lines=[x.strip() for x in open(enr) if x.strip()]
    else:
        for l in v1[k]:
            p=l.split('|'); lines.append(f"mc|{p[0]}||{p[1]}|{p[2]}|{p[3]}|{p[4]}|{p[5]}|")
    newf=f'{B}/q/{src}/{k}.txt' if src else f'{B}/q/{k}.txt'
    if ok and os.path.exists(newf): lines+= [x.strip() for x in open(newf) if x.strip()]
    for suf in ('topup','topup2'):
        tf=f'{B}/q/{src}/{k}-{suf}.txt'
        if ok and os.path.exists(tf): lines+=[x.strip() for x in open(tf) if x.strip()]
    seen=set()
    for l in lines:
        p=l.split('|')
        if len(p)!=9: continue
        key=(p[3]+'|'+p[4]).lower()
        if key in seen: continue
        seen.add(key); n+=1
        p=[x.replace('<','‹') for x in p]
        out.append(f"{k}-{n:04d}|"+'|'.join(p))
        stats[(k,p[0])]=stats.get((k,p[0]),0)+1
# Recorded-instrument score (build/music/, made by tools/music/). Embedded as base64 data URLs so the single file
# works offline, from file:// and in Safari. MUSIC=synth leaves it out (the WebAudio synth score plays instead);
# MUSIC_EXTERNAL=1 writes it to data/music.js next to index.html instead of inline (smaller index.html).
def music_tracks():
    import json,base64
    md=S('music'); mf=os.path.join(md,'tracks.json')
    if os.environ.get('MUSIC')=='synth' or not os.path.exists(mf): return ''
    T=json.load(open(mf))
    url=lambda f:'data:audio/mpeg;base64,'+base64.b64encode(open(os.path.join(md,f),'rb').read()).decode()
    for c in T.values():
        c['src']=url(c.pop('file'))
        if 'intro' in c: c['intro']['src']=url(c['intro'].pop('file'))
    js='window.GQ_MUSIC_TRACKS='+json.dumps(T,separators=(',',':'))+';'
    if os.environ.get('MUSIC_EXTERNAL'):
        d=os.path.join(os.path.dirname(outp),'data');os.makedirs(d,exist_ok=True);open(os.path.join(d,'music.js'),'w').write(js+'\n')
        return '<script src="data/music.js"></script>\n'
    return '<script>'+js+'</script>\n'
html=open(S('head.html')).read()+open(S('extra.css')).read()+(open(S('fx.css')).read() if os.path.exists(S('fx.css')) else '')+'</style></head><body>\n'+open(S('body.html')).read()
html+=('<script src="data/manifest.js"></script>\n' if os.environ.get('LAPTOP') else '')+'<script type="text/plain" id="qs">\n'+'\n'.join(out)+'\n</script>\n'+f"<script>window.GQ_VERSION='{GQ_VERSION}';window.GQ_BUILD='{GQ_BUILD}';</script>\n"+'<script>\n'+open(S('game.js')).read()+'\n</script>\n'+''.join((music_tracks() if f=='music.js' else '')+'<script>\n'+open(S(f)).read()+'\n</script>\n' for f in ('fx.js','art.js','music.js','qrcode.js','phones.js') if os.path.exists(S(f)))+'</body></html>\n'
os.makedirs(f'{B}/dist',exist_ok=True)
outp=f'{B}/laptop/index.html' if os.environ.get('LAPTOP') else f'{B}/dist/index.html'
os.makedirs(os.path.dirname(outp),exist_ok=True)
open(outp,'w').write(html)
# phone controller page (phone play, served by tools/server.ps1 or tools/phone-server.js)
if os.path.exists(S('phone.html')): open(os.path.join(os.path.dirname(outp),'phone.html'),'w').write(open(S('phone.html')).read().replace('__GQ_VERSION__',GQ_VERSION))
# Quick-Fire Round (everyone answers the same question on their phone): big-screen page + phone page, served by the phone server
if os.path.exists(S('quickfire.html')):
    import json
    qf=[l for l in out if l[0]!='#' and l.split('|')[1] in ('mc','tf','odd','first')]
    page=open(S('quickfire.html')).read()
    page=page.replace('__QS__',json.dumps(qf,ensure_ascii=False).replace('</','<\\/'))
    page=page.replace('__QRCODE__',open(S('qrcode.js')).read()).replace('__GQ_VERSION__',GQ_VERSION)
    page=page.replace('__MANIFEST__','<script src="data/manifest.js"></script>' if os.environ.get('LAPTOP') else '')
    open(os.path.join(os.path.dirname(outp),'quickfire.html'),'w').write(page)
    open(os.path.join(os.path.dirname(outp),'quickfire-phone.html'),'w').write(open(S('quickfire-phone.html')).read().replace('__GQ_VERSION__',GQ_VERSION))
    print('quickfire questions',len(qf))
tot=sum(stats.values());print('total',tot,'version',GQ_VERSION,'->',outp)
for k in 'GEHASP': print(k,{t:stats.get((k,t),0) for t in ['mc','tf','ladder','closest','first','odd','list']})
