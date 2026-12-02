#!/usr/bin/env python3
"""Build the sound-check page for picking variants: /home/user/musicpick/index.html (audio in ./audio/)
and index-standalone.html (same page, audio embedded). Usage: python3 tools/music/make_page.py"""
import os, sys, json, base64, html
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import catalog
OUT = os.environ.get('MUSIC_PAGE', '/home/user/musicpick')
AUD = os.path.join(OUT, 'audio')
meta = json.load(open(os.path.join(AUD, 'tracks.json')))

def data(embed):
    D = []
    for cue, label, when in catalog.CUES:
        vs = []
        for v in 'ABC':
            m = meta[f'{cue}-{v}']; c = catalog.V[cue][v]
            f = f'audio/{cue}-{v}.mp3'
            e = dict(id=v, loopStart=m['loopStart'], loopEnd=m['loopEnd'], src=f, **c)
            if 'intro' in m: e['intro'] = dict(src=f'audio/{cue}-{v}-intro.mp3', length=m['intro'])
            if embed:
                b = lambda p: 'data:audio/mpeg;base64,' + base64.b64encode(open(os.path.join(OUT, p), 'rb').read()).decode()
                e['src'] = b(e['src'])
                if 'intro' in e: e['intro']['src'] = b(e['intro']['src'])
            vs.append(e)
        D.append(dict(cue=cue, label=label, when=when, variants=vs))
    AB = []
    for cue, label, when in catalog.CUES:
        if cue not in catalog.POLISH: continue
        old, new, what = catalog.POLISH[cue]
        if f'{cue}-{new}' not in meta: continue
        pair = []
        for tag, v in (('before', old), ('after', new)):
            m = meta[f'{cue}-{v}']; c = dict(catalog.V[cue][old])
            e = dict(id=v, ab=tag, loopStart=m['loopStart'], loopEnd=m['loopEnd'], src=f'audio/{cue}-{v}.mp3', **c)
            e['title'] = ('Before: ' if tag == 'before' else 'After (NEW): ') + c['title']
            e['why'] = 'As picked.' if tag == 'before' else what
            if 'intro' in m: e['intro'] = dict(src=f'audio/{cue}-{v}-intro.mp3', length=m['intro'])
            if embed:
                b = lambda p: 'data:audio/mpeg;base64,' + base64.b64encode(open(os.path.join(OUT, p), 'rb').read()).decode()
                e['src'] = b(e['src'])
                if 'intro' in e: e['intro']['src'] = b(e['intro']['src'])
            pair.append(e)
        AB.append(dict(cue=cue, label=label, variants=pair))
    return dict(D=D, AB=AB)

PAGE = r'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The Grand Quiz - pick the music</title>
<style>
:root{--bg:#1c0f33;--panel:#2b1850;--gold:#ffcf3f;--pink:#ff5aa5;--teal:#38e0d0;--ink:#fff7e6;--dim:#cbb9ee}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(1200px 600px at 50% -10%,#45207a,var(--bg));color:var(--ink);font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;min-height:100vh}
header{text-align:center;padding:28px 16px 8px}
.marquee{display:inline-block;padding:14px 26px;border-radius:18px;background:#3a1a68;border:4px solid var(--gold);box-shadow:0 0 0 6px #3a1a68,0 0 30px #ffcf3f66;position:relative}
.marquee h1{margin:0;font:900 clamp(26px,6vw,44px)/1.05 Georgia,serif;color:var(--gold);letter-spacing:.02em;text-shadow:0 3px 0 #a0441c}
.marquee p{margin:6px 0 0;color:var(--dim)}
.bulbs{position:absolute;inset:-11px;border:5px dotted #fff3b0;border-radius:26px;pointer-events:none;animation:tw 1.2s steps(2) infinite}
@keyframes tw{50%{opacity:.45}}
.intro{max-width:860px;margin:14px auto 0;color:var(--dim);text-align:center;padding:0 16px}
main{max-width:1100px;margin:0 auto;padding:10px 14px 140px}
section{margin:26px 0}section h2{margin:0 0 2px;font:800 24px Georgia,serif;color:var(--gold)}section .when{margin:0 0 12px;color:var(--dim)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px}
.card{background:var(--panel);border:3px solid #4b2c85;border-radius:18px;padding:16px;display:flex;flex-direction:column;gap:8px;transition:border-color .2s,box-shadow .2s}
.card.playing{border-color:var(--teal);box-shadow:0 0 22px #38e0d055}
.card.picked{border-color:var(--gold);box-shadow:0 0 22px #ffcf3f55}
.top{display:flex;align-items:center;gap:10px}.card.new{border-color:var(--teal)}.letter{flex:none;min-width:44px;padding:0 6px;font-size:18px!important;height:44px;border-radius:50%;background:var(--pink);color:#fff;font:900 24px/44px Georgia,serif;text-align:center}
.top h3{margin:0;font-size:19px}.facts{margin:0;padding:0;list-style:none;font-size:15px}.facts b{color:var(--gold);font-weight:700}
.why{margin:0;font-style:italic;color:#ffe9b8}.theory{font-size:12.5px;color:var(--dim);font-family:ui-monospace,Menlo,Consolas,monospace;word-break:break-word}
.row{display:flex;gap:10px;margin-top:auto;padding-top:6px;flex-wrap:wrap}
button.play{flex:1 1 120px;min-height:56px;border:0;border-radius:14px;background:var(--teal);color:#10202a;font:800 20px system-ui;cursor:pointer;box-shadow:0 4px 0 #1c8c82}
button.play:active{transform:translateY(2px);box-shadow:0 2px 0 #1c8c82}.playing button.play{background:#ff7b6b;box-shadow:0 4px 0 #b24a3e}
label.pick{flex:1 1 120px;min-height:56px;display:flex;align-items:center;justify-content:center;gap:8px;border-radius:14px;border:3px dashed var(--gold);color:var(--gold);font:800 18px system-ui;cursor:pointer;user-select:none}
label.pick input{width:24px;height:24px;accent-color:var(--gold)}.picked label.pick{background:var(--gold);color:#3a1a68;border-style:solid}
.bar{position:fixed;left:0;right:0;bottom:0;background:#120826ee;border-top:3px solid var(--gold);padding:10px 14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:center;backdrop-filter:blur(4px)}
.bar code{background:#2b1850;border-radius:10px;padding:10px 12px;font-size:15px;color:var(--gold);flex:1 1 420px;max-width:760px;overflow-x:auto;white-space:nowrap}
.bar button{min-height:50px;padding:0 18px;border:0;border-radius:12px;background:var(--gold);color:#3a1a68;font:800 17px system-ui;cursor:pointer}
.bar button.stop{background:#4b2c85;color:var(--ink)}
.note{font-size:13px;color:var(--dim);text-align:center;max-width:860px;margin:30px auto 0}
.status{min-height:1.2em;font-size:13px;color:var(--teal)}
</style></head><body>
<header><div class="marquee"><span class="bulbs"></span><h1>The Grand Quiz - Music Pick</h1><p>Real recorded instruments, three keys and arrangements per cue</p></div></header>
<p class="intro">Tap <b>Play</b> to hear each version (it loops the way the game will). Tick <b>Pick this</b> on your favourite for each of the five moments, then copy the line at the bottom and send it back. Headphones or decent speakers help.</p>
<main id="m"></main>
<p class="note">Every tune and arrangement is original. Instrument samples: VS Chamber Orchestra Community Edition and Versilian Community Sample Library (Versilian Studios, CC0), D. Smolken double bass (CC0), jRhodes3d electric piano by Jeff Learman. Mixed with a room reverb only: no compressor, no limiter.</p>
<div class="bar"><code id="sum">Music picks: (none yet)</code><button id="copy">Copy</button><button class="stop" id="stopall">Stop</button></div>
<script>
const DATA=__DATA__,D=DATA.D,AB=DATA.AB;
const picks={};AB.forEach(c=>{picks[c.cue]=c.variants[0].id});let ctx=null,cur=null;const cache={};
const $=s=>document.querySelector(s);
function summary(){let s='Music picks: '+D.map(c=>c.cue+' '+(picks[c.cue]||'?')).join(', ');
  if(AB.length)s+=' | polish: '+AB.map(c=>c.cue+' '+(picks['ab-'+c.cue]||'?')).join(', ');$('#sum').textContent=s;try{localStorage.setItem('gq-musicpick',JSON.stringify(picks))}catch(e){}return s}
async function buf(src){if(cache[src])return cache[src];const r=await fetch(src);const ab=await r.arrayBuffer();
  cache[src]=await new Promise((res,rej)=>{const p=ctx.decodeAudioData(ab,res,rej);if(p&&p.then)p.then(res,rej)});return cache[src]}
function stop(){if(!cur)return;const c=cur;cur=null;const t=ctx.currentTime;c.g.gain.cancelScheduledValues(t);c.g.gain.setValueAtTime(c.g.gain.value,t);c.g.gain.linearRampToValueAtTime(0,t+.3);
  c.src.forEach(s=>{try{s.stop(t+.35)}catch(e){}});c.card.classList.remove('playing');c.btn.textContent='Play';c.el&&(c.el.pause())}
async function play(v,card,btn){if(cur&&cur.card===card){stop();return}stop();
  if(!ctx){const A=window.AudioContext||window.webkitAudioContext;ctx=new A()}if(ctx.state==='suspended')await ctx.resume();
  const me={card,btn,src:[],g:ctx.createGain()};cur=me;card.classList.add('playing');btn.textContent='Loading...';me.g.connect(ctx.destination);
  try{const lb=await buf(v.src),ib=v.intro?await buf(v.intro.src):null;if(cur!==me)return;
    const t=ctx.currentTime+.05;me.g.gain.setValueAtTime(0,t);me.g.gain.linearRampToValueAtTime(.9,t+(ib?.02:.4));let at=t;
    if(ib){const s=ctx.createBufferSource();s.buffer=ib;s.connect(me.g);s.start(t);me.src.push(s);at=t+v.intro.length}
    const s=ctx.createBufferSource();s.buffer=lb;s.loop=true;s.loopStart=v.loopStart;s.loopEnd=v.loopEnd;s.connect(me.g);s.start(at,v.loopStart);me.src.push(s);btn.textContent='Stop'}
  catch(e){/* file:// pages cannot fetch: fall back to a plain audio element */
    if(cur!==me)return;const el=new Audio(v.intro?v.intro.src:v.src);me.el=el;el.loop=!v.intro;el.onended=()=>{if(cur===me){el.src=v.src;el.loop=true;el.play()}};el.play();btn.textContent='Stop'}}
const m=$('#m');
const head=(t,w)=>{const h=document.createElement('section');h.innerHTML=`<h2 style="font-size:28px">${t}</h2><p class="when">${w}</p>`;m.appendChild(h)};
const ALL=[];
if(AB.length){ALL.push(['Your picks, polished: before / after','Cleaner and sharper mixes of the five you chose. Same keys, tempos and bands. Tick the one to keep.']);
  AB.forEach(c=>ALL.push({cue:'ab-'+c.cue,label:c.label,when:'',variants:c.variants}));
  ALL.push(['All fifteen first-round versions','For reference.'])}
D.forEach(c=>ALL.push(c));
ALL.forEach(c=>{if(Array.isArray(c))return head(c[0],c[1]);const sec=document.createElement('section');sec.innerHTML=`<h2>${c.label}</h2><p class="when">${c.when}</p><div class="cards"></div>`;m.appendChild(sec);
  c.variants.forEach(v=>{const card=document.createElement('div');card.className='card'+(v.ab==='after'?' new':'');const val=v.ab||v.id;
    card.innerHTML=`<div class="top"><div class="letter">${v.ab?(v.ab==='after'?'NEW':'OLD'):v.id}</div><h3>${v.title}</h3></div>
      <ul class="facts"><li><b>Key:</b> ${v.key}</li><li><b>Tempo:</b> ${v.tempo}</li><li><b>Instruments:</b> ${v.inst}</li></ul>
      <p class="why">${v.why}</p><div class="theory">${v.prog}</div>
      <div class="row"><button class="play" type="button">Play</button><label class="pick"><input type="radio" name="${c.cue}" value="${val}"> ${v.ab?'Keep this':'Pick this'}</label></div>`;
    const btn=card.querySelector('.play');btn.addEventListener('click',()=>play(v,card,btn));
    card.querySelector('input').addEventListener('change',()=>{picks[c.cue]=val;sec.querySelectorAll('.card').forEach(x=>x.classList.toggle('picked',x===card));summary()});
    sec.querySelector('.cards').appendChild(card)})});
try{Object.assign(picks,JSON.parse(localStorage.getItem('gq-musicpick')||'{}'))}catch(e){}try{for(const [c,v] of Object.entries(picks)){const i=document.querySelector(`input[name="${c}"][value="${v}"]`);if(i){i.checked=true;i.closest('.card').classList.add('picked')}}}catch(e){}
summary();
$('#copy').addEventListener('click',async()=>{const s=summary();try{await navigator.clipboard.writeText(s);$('#copy').textContent='Copied!'}catch(e){const r=document.createRange();r.selectNodeContents($('#sum'));const g=getSelection();g.removeAllRanges();g.addRange(r);$('#copy').textContent='Selected - copy it'}setTimeout(()=>$('#copy').textContent='Copy',1800)});
$('#stopall').addEventListener('click',stop);
</script></body></html>
'''
for name, embed in (('index.html', False), ('index-standalone.html', True)):
    open(os.path.join(OUT, name), 'w').write(PAGE.replace('__DATA__', json.dumps(data(embed))))
    print(name, round(os.path.getsize(os.path.join(OUT, name)) / 1024), 'KB')
