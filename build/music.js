/* The Grand Quiz - original score, played on recorded instruments: tracks rendered offline from CC0 instrument samples
   by tools/music/ (window.GQ_MUSIC_TRACKS, embedded by build.py) and played as seamless AudioBuffer loops.
   No synthesized fallback: a track that will not decode simply stays silent (the rest of the score plays on).
   Cues: menu (title / roll call), bed (board play), think (question open), finale (badge attempt / wager),
   winner (fanfare then victory vamp). Timed rapid-list questions get a think cue that counts down: the loop
   runs so bar 7 starts 5 s before zero, then a rendered two-bar build lands on the final chord at zero.
   Runs on the shared engine (build/sound.js): one AudioContext, the Music bus, and the engine's ducking under the
   host (gentle speech-band dip). Starts on the first user gesture. Settings in localStorage 'grandquiz-music'. */
(()=>{'use strict';
const K='grandquiz-music';
const safe=f=>function(...a){try{return f.apply(this,a)}catch(e){}};
const ST=Object.assign({on:true,vol:.35},(()=>{try{return JSON.parse(localStorage.getItem(K)||'{}')||{}}catch(e){return{}}})());
const save=()=>{try{localStorage.setItem(K,JSON.stringify({on:!!ST.on,vol:+ST.vol,user:!!ST.user}))}catch(e){}};
/* music on/off is only the Music toggle (gear > Sound); it does not follow the Sound effects setting */
const MU=window.__music={cue:'none',on:!!ST.on,vol:+ST.vol,started:false,playing:null,patched:false,trackErrors:0};
const E0=window.GQ_SFX;
let C=null,OUT=null,DIP=null,cur=null;
const TR=(()=>{try{const t=window.GQ_MUSIC_TRACKS;return t&&typeof t==='object'?t:null}catch(e){return null}})();
MU.mode=()=>'tracks';
Object.defineProperty(MU,'ducked',{get:()=>!!(E0&&E0.ducked())});
const $=id=>document.getElementById(id);

/* chain: player gains -> DIP (fanfare dips) -> OUT (music volume) -> engine Music bus (duck + speech-band EQ) */
function ctx(){if(C&&C.state!=='closed')return C;if(!E0)return null;const c=E0.ctx();if(!c)return null;if(c!==C){C=c;nodes()}return C}
function nodes(){OUT=C.createGain();DIP=C.createGain();DIP.connect(OUT).connect(E0.bus('music'));setVol()}
if(E0)E0.onRebuild(c=>{if(!C||c===C)return;C=c;players.length=0;cur=null;nodes();MU.playing=null;if(MU.started&&ST.on)play(want())});
MU.rms=()=>E0?E0.musicRms():0;
/* tracks are mastered to about -19..-23 dBFS RMS with peaks under -1 dBFS: a square-root volume curve keeps the slider
   even to the ear, and the default (35 %) sits the bed about 8-10 dB under the host voice */
const setVol=safe(()=>{if(!OUT)return;const v=Math.max(0,Math.min(1,+ST.vol||0));OUT.gain.setTargetAtTime(Math.sqrt(v),C.currentTime,.05)});

/* ---------- recorded tracks: decode once, loop sample-accurately (AudioBuffer loopStart/loopEnd) ---------- */
const READY={},FAILED={},LOADING={};
const bytes=src=>{if(/^data:/.test(src)){const b=atob(src.slice(src.indexOf(',')+1)),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return Promise.resolve(u.buffer)}
  return fetch(src).then(r=>{if(!r.ok)throw new Error('music '+r.status);return r.arrayBuffer()})};
const decode=ab=>new Promise((res,rej)=>{try{const p=C.decodeAudioData(ab,res,rej);if(p&&p.then)p.then(res,rej)}catch(e){rej(e)}});
function loadCue(name){if(LOADING[name])return LOADING[name];const t=TR&&TR[name];if(!t||!ctx())return Promise.reject(new Error('no track'));
  const p=Promise.all([bytes(t.src).then(decode),t.intro?bytes(t.intro.src).then(decode):null]).then(([loop,intro])=>{
    if(!loop||loop.duration<t.loopEnd-.01)throw new Error('short track');READY[name]={loop,intro};return READY[name]});
  LOADING[name]=p;p.catch(()=>{FAILED[name]=true;MU.trackErrors++});return p}
/* current cue first, then the rest in the background */
const preload=safe(()=>{if(!TR||!ctx())return;const order=[MU.cue].concat(Object.keys(TR)).filter((c,i,a)=>TR[c]&&a.indexOf(c)===i);
  order.reduce((p,c)=>p.then(()=>loadCue(c)).catch(()=>{}),Promise.resolve())});
MU.tracks=()=>({mode:'tracks',ready:Object.keys(READY),failed:Object.keys(FAILED)});

const players=[];
function TPlayer(name,b){const t=TR[name],now=C.currentTime+.03,fade=name==='winner'?.03:.6;this.name=name;this.track=true;this.end=0;
  this.g=C.createGain();this.g.connect(DIP);
  this.g.gain.setValueAtTime(0,now);this.g.gain.linearRampToValueAtTime(1,now+fade);this.src=[];let at=now;
  if(b.intro&&t.intro){const s=C.createBufferSource();s.buffer=b.intro;s.connect(this.g);s.start(now);this.src.push(s);at=now+t.intro.length}
  const s=C.createBufferSource();s.buffer=b.loop;s.loop=true;s.loopStart=t.loopStart;s.loopEnd=t.loopEnd;s.connect(this.g);s.start(at,t.loopStart);this.src.push(s)}
TPlayer.prototype.fade=function(f){const t=C.currentTime,g=this.g.gain;f=f==null?.6:f;g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(0,t+f);this.end=t+f+.05;
  this.src.forEach(s=>{try{s.stop(this.end+.05)}catch(e){}})};
TPlayer.prototype.run=function(){if(this.name==='think'&&!this.end&&!this.timed){const d=deadline();if(d)toTimed(this,d)}};

/* ---------- think that counts down (timed rapid list) ----------
   The game's list clock (S.q.timer, 1 s steps once S.q.tgo) is watched every 25 ms; the deadline is re-estimated on
   every tick of the clock and handed to the engine, which schedules the ending with the latest value. */
const TT={q:null,pre:null,timer:-1,dl:0};
function deadline(){try{const s=window.__poly&&window.__poly.S,q=s&&s.q;if(!q||!q.tmax||!q.tgo||q.shown||!(q.timer>0)||$('sov')&&$('sov').classList.contains('on')){TT.q=null;TT.pre=q&&!q.tgo?q:null;return 0}
  const now=performance.now();
  /* seen just before "Go!": the clock starts now (first step in 1 s); otherwise (resume, reopened) assume mid-second */
  if(TT.q!==q){TT.dl=now+q.timer*1000-(TT.pre===q?0:450);TT.q=q;TT.pre=null}
  else if(q.timer!==TT.timer)TT.dl=now+q.timer*1000; /* a clock tick: exact */
  TT.timer=q.timer;return C.currentTime+(TT.dl-now)/1000}catch(e){return 0}}
const endBuf=()=>{const T=E0&&E0.data&&E0.data.think&&E0.data.think.A2;return T&&T.end?E0.buffer(T.end).then(b=>({b,T})):Promise.reject()};
function toTimed(p,d){p.timed=true;const t=TR.think;
  endBuf().then(({b,T})=>{if(cur!==p||p.end)return;
    const h=E0.Timed({loop:READY.think.loop,loopStart:t.loopStart,loopEnd:t.loopEnd,end:b,endPre:T.endPre||0,bar7:T.bar7,E:T.endAt,deadline:deadline()||d,dest:DIP});
    /* "Go!": the clock starts, so the think cue starts again on a downbeat, now counting down */
    p.fade(.25);const q={name:'think',timed:h,end:0,fade(f){h.fade((f==null?.6:f)*1000);this.end=C.currentTime+(f==null?.6:f)+.05},
      run(){if(this.end)return;const dl=deadline();if(dl)h.setDeadline(dl);else if(!h.endAt)this.fade(.5)}};
    players.push(q);cur=q;MU.timed=true},()=>{})}
MU.timedThink=()=>!!(cur&&cur.timed&&!cur.end);

/* ---------- player management ---------- */
const dip=safe(ms=>{if(!DIP)return;const t=C.currentTime,h=Math.max(.3,Math.min(6,(+ms||2000)/1000)),g=DIP.gain;
  g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(.05,t+.15);g.setValueAtTime(.05,t+h);g.linearRampToValueAtTime(1,t+h+1.2);MU.dipUntil=Date.now()+h*1000});
/* the winner fanfare is never dipped: lift any dip (e.g. from the winning gq:seal a tick earlier) */
const undip=safe(()=>{if(!DIP)return;const t=C.currentTime,g=DIP.gain;g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(1,t+.12);MU.dipUntil=0});
const talking=()=>{const c=$('cap');return !!(c&&c.classList.contains('talk'))};
/* 25 ms watcher runs only while something is playing or fading out */
let schedT=0;
const tick=safe(()=>{if(!C||!players.length){clearInterval(schedT);schedT=0;return}if(C.state!=='running')return;for(let i=players.length-1;i>=0;i--){const p=players[i];
  if(p.end&&C.currentTime>p.end+.5){try{p.g&&p.g.disconnect()}catch(e){}players.splice(i,1);continue}p.run()}});
const sched=()=>{if(!schedT)schedT=setInterval(tick,25)};MU.sched=()=>!!schedT;
const CUES={menu:1,bed:1,think:1,finale:1,winner:1};
const play=safe(name=>{MU.cue=name;if(!ctx()||!ST.on||!MU.started){MU.playing=null;return}
  if(cur&&cur.name===name&&!cur.end)return;
  /* hold the winner fanfare until the host's win line is done (max ~6 s) */
  if(name==='winner'&&talking()&&(play.wait=(play.wait||0)+1)<30){if(cur)cur.fade();cur=null;MU.playing=null;setTimeout(()=>{if(MU.cue==='winner')play('winner')},200);return}
  play.wait=0;if(held&&name!=='think')held=false;if(held)return; /* think was faded on lock-in: stay quiet until the verdict */
  if(cur)cur.fade();cur=null;if(!CUES[name]||!TR||!TR[name]){MU.playing=null;return}
  if(!READY[name]){MU.playing=null;if(!FAILED[name])loadCue(name).then(()=>{if(MU.cue===name&&!(cur&&cur.name===name&&!cur.end))play(name)},()=>{});return}
  if(name==='winner')undip();
  cur=new TPlayer(name,READY[name]);players.push(cur);cur.run();sched();MU.playing=name});
const stopAll=safe(()=>{players.forEach(p=>{if(!p.end)p.fade()});cur=null;MU.playing=null});

/* ---------- which cue? ---------- */
let tension=false,answered=false,held=false;
const on=id=>{const e=$(id);return !!(e&&e.classList.contains('on'))};
/* game state first (survives resume), event flags as fallback */
const GS=()=>{try{return window.__poly&&window.__poly.S}catch(e){return null}};
const qTension=s=>{try{const q=s.q,p=s.players[s.turn];if(!q)return false;if(q.wager)return true;
  const n=p.seals.filter(Boolean).length;return !!(q.seal&&!p.seals[q.c]&&s.set&&n===s.set.target-1)}catch(e){return false}};
function want(){if(on('wov'))return 'winner';if(on('sov')||on('iov'))return 'menu';const s=GS(),ph=s&&s.phase;
  if(ph==='wager'||ph==='oppick')return 'finale';if(ph==='level')return 'bed';
  if(on('qov')){const q=ph==='question'&&s.q;if(tension||(q&&!q.done&&qTension(s)))return 'finale';return answered||(q&&q.done)?'bed':'think'}return 'bed'}
let pend=0;const evalCue=safe(()=>{if(pend)return;pend=setTimeout(safe(()=>{pend=0;play(want())}),30)});
const E={'gq:pick':()=>{tension=true;answered=false},'gq:wager':d=>{if(d&&(d.stage==='offer'||d.stage==='bet')){tension=true;answered=false}},
  'gq:question':d=>{answered=false;held=false;tension=!!(d&&d.final)||(tension&&d&&d.seal)},'gq:answer':d=>{if(!(d&&d.pending)){answered=true;tension=false;held=false}},
  'gq:win':()=>{tension=false;held=false},'gq:seal':()=>dip(2000),'gq:fxbusy':d=>dip(d&&d.ms),
  'gq:turn':d=>{held=false;const s=GS();if(d&&d.resumed&&s&&s.q){tension=!s.q.done&&qTension(s);answered=!!s.q.done}else{tension=false;answered=false}},'gq:intro':()=>{tension=false;held=false},
  /* an answer locked in: the think music steps out at once (the verdict brings the bed) */
  'gq:sfx':d=>{if(d&&d.name==='lock'&&cur&&cur.name==='think'&&!cur.end){cur.fade(.3);held=true;MU.playing=null}}};
Object.keys(E).forEach(n=>document.addEventListener(n,safe(e=>{E[n](e&&e.detail);if(n!=='gq:sfx')evalCue()})));
const watch=safe(()=>{const mo=new MutationObserver(evalCue);['sov','iov','qov','wov'].forEach(id=>{const e=$(id);if(e)mo.observe(e,{attributes:true,attributeFilter:['class']})})});
watch();

/* ---------- start on first gesture ---------- */
const start=safe(()=>{if(!ST.on)return;if(!ctx())return;if(C.state==='suspended')C.resume().catch(()=>{});
  if(!MU.started){MU.started=true;evalCue();setTimeout(preload,60)}});
['pointerdown','keydown','touchstart'].forEach(ev=>addEventListener(ev,start,{capture:true,passive:true}));
/* recovery (sleep, tab switch, device change) is the engine's job; a rebuilt context replays the current cue */
const wake=safe(()=>{if(E0)E0.wake()});
MU.state=()=>C?C.state:'none';MU.wake=wake;MU.ctx=()=>C;
/* older builds could switch to a synthesized score; that score is gone (everything audible is recorded) */
MU.setMode=()=>{};

/* ---------- controls ---------- */
const setOn=safe(v=>{ST.user=true;ST.on=!!v;MU.on=ST.on;save();if(ST.on){start();play(want())}else stopAll();sync()});
const setV=safe(v=>{ST.vol=Math.max(0,Math.min(1,v));MU.vol=ST.vol;save();setVol();sync()});
let sync=()=>{};
const ui=safe(()=>{const row=$('fx-snd-music'),p=row||$('fx-gpanel'); /* row: the Music row of the gear's Sound section */
  if(p){const w=document.createElement('div');w.className='mu-ctl';
    w.innerHTML=(row?'':'<h3 style="margin-top:12px">Music</h3>')+'<label class="fx-chk"><input type="checkbox" id="mu-on"> <span>Background music<small>Original game-show score played on recorded instruments; steps back under the host</small></span></label>'+
      '<p class="mu-credit" style="font-size:11px;opacity:.7;margin:4px 0 8px">Instrument samples: VS Chamber Orchestra CE and Versilian Community Sample Library (Versilian Studios), D. Smolken double bass, jRhodes3d by Jeff Learman. Applause: Amada44 and Sandermotions (Wikimedia Commons, CC0).</p>'+
      '<label class="fx-row" for="mu-vol"><span>Music volume</span><output id="mu-volo"></output></label><input type="range" id="mu-vol" min="0" max="100" step="5">';
    p.appendChild(w);const cb=w.querySelector('#mu-on'),r=w.querySelector('#mu-vol'),o=w.querySelector('#mu-volo');
    cb.addEventListener('change',safe(()=>setOn(cb.checked)));r.addEventListener('input',safe(()=>setV((+r.value||0)/100)));
    sync=()=>{cb.checked=!!ST.on;const v=Math.round(ST.vol*100);r.value=v;o.textContent=v+'%';r.disabled=!ST.on};sync();return}
  const b=document.createElement('button');b.type='button';b.id='mu-btn';
  b.style.cssText='position:fixed;left:12px;bottom:12px;z-index:60;width:44px;height:44px;border-radius:50%;border:0;background:#2a1640;color:#ffd84a;font:700 20px sans-serif;box-shadow:0 3px 10px #0006;cursor:pointer';
  b.addEventListener('click',safe(e=>{e.stopPropagation();setOn(!ST.on)}));document.body.appendChild(b);
  sync=()=>{b.textContent=ST.on?'♪':'×';b.setAttribute('aria-pressed',String(!!ST.on));b.title=b.ariaLabel='Background music '+(ST.on?'on':'off')};sync()});
ui();
})();
