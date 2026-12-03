/* The Grand Quiz - one audio engine for the big screen (board game and Quick-Fire Round). Phones stay silent.
   One shared AudioContext, three buses, one level plan:
     Voice   host clips (new Audio(...) elements are routed here when the browser allows it) -> out
     Music   music.js tracks -> speech-band EQ + duck gain -> out
     Effects recorded sound effects played BY NAME (window.GQ_SFX.play('correct')) -> duck gain -> out
   Level plan (anchored on the host voice, ~-16 LUFS): effects are rendered to one loudness per tier (stings ~-17,
   rewards ~-16, small UI ~-23, ticks ~-27; tools/music/sfx.py), music is mastered at -19..-23 and played ~5 dB down,
   so the bed sits ~8-10 dB under the voice; the whole show lands around -18 LUFS on laptop speakers.
   Ducking under the host: music dips ~9 dB with a gentle cut in the speech band (1-4 kHz, centred 2.5 kHz) so bass
   and drums keep the groove; ~100 ms down, 650 ms hold, ~600 ms back up; effects dip 6 dB.
   "Dialogue boost" (gear > Sound): voice +4 dB, deeper dips (music ~14 dB, effects ~9 dB).
   All sounds are recorded samples (window.GQ_SFX_DATA, embedded by build.py from build/sfx/). Never throws. */
(()=>{'use strict';
if(window.GQ_SFX)return;
const safe=f=>function(...a){try{return f.apply(this,a)}catch(e){}};
const D=window.GQ_SFX_DATA||{files:{},think:{}};
const KEY='grandquiz-sound';
const ST=Object.assign({boost:false},(()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch(e){return{}}})());
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({boost:!!ST.boost}))}catch(e){}};
const A0=window.AudioContext||window.webkitAudioContext;
const dB=x=>Math.pow(10,x/20);
const DUCK={music:-9,eq:-6,fx:-6},BOOST={music:-14,eq:-9,fx:-9,voice:4};
let C=null,OUT=null,MUS=null,MEQ=null,MDK=null,MAN=null,FX=null,FXD=null,VOX=null,fxVol=null;
const rebuildCbs=[];
const log=[];
/* the game's "Sound effects" switch (board settings) and the effects volume (gear); Quick-Fire has neither: on, 80 % */
const sfxOn=()=>{try{const f=JSON.parse(localStorage.getItem('grandquiz-v1-set')||'null');return !f||!('sfx' in f)||!!f.sfx}catch(e){return true}};
const volFx=()=>{if(fxVol!=null)return fxVol;try{const s=JSON.parse(localStorage.getItem('grandquiz-fx')||'null');if(s&&s.vol!=null)return Math.max(0,Math.min(1,+s.vol))}catch(e){}return .8};

function build(){
  C=new A0({latencyHint:'interactive'});
  OUT=C.destination;
  /* music: in -> speech-band peaking EQ -> duck gain -> analyser -> out */
  MUS=C.createGain();MEQ=C.createBiquadFilter();MEQ.type='peaking';MEQ.frequency.value=2500;MEQ.Q.value=.6;MEQ.gain.value=0;
  MDK=C.createGain();MAN=C.createAnalyser();MAN.fftSize=2048;MUS.connect(MEQ).connect(MDK).connect(OUT);MDK.connect(MAN);
  /* effects: in (volume) -> duck -> out */
  FX=C.createGain();FXD=C.createGain();FX.connect(FXD).connect(OUT);setFx();
  /* voice: host clips; dialogue boost lifts it */
  VOX=C.createGain();VOX.gain.value=ST.boost?dB(BOOST.voice):1;VOX.connect(OUT);
  talkNow(talking(),true);hook();
  rebuildCbs.forEach(f=>{try{f(C)}catch(e){}});
  return C}
const ctx=()=>{if(!A0)return null;if(C&&C.state==='closed'){C=null;buffers.clear()}if(!C){try{build()}catch(e){C=null;return null}}return C};
const resume=safe(()=>{const c=ctx();if(c&&c.state!=='running')c.resume().catch(()=>{})});
const setFx=safe(()=>{if(!FX)return;FX.gain.setTargetAtTime(sfxOn()?volFx():0,C.currentTime,.03)});

/* ---------- ducking under the host ---------- */
let isTalk=false,holdT=0,failT=0,manual=false,voiceN=0;
const cap=()=>document.getElementById('cap');
const talking=()=>{const c=cap();return manual||voiceN>0||!!(c&&c.classList.contains('talk'))};
function talkNow(t,inst){isTalk=t;if(!C)return;const now=C.currentTime,P=ST.boost?BOOST:DUCK,
  tc=inst?.001:t?.033:.2; /* ~100 ms down, ~600 ms back up */
  MDK.gain.setTargetAtTime(t?dB(P.music):1,now,tc);MEQ.gain.setTargetAtTime(t?P.eq:0,now,tc);FXD.gain.setTargetAtTime(t?dB(P.fx):1,now,tc)}
const duck=safe(()=>{const t=talking();clearTimeout(holdT);clearTimeout(failT);
  if(t){talkNow(true);failT=setTimeout(()=>talkNow(false),12000)} /* failsafe: a talk flag stuck on releases after 12 s */
  else holdT=setTimeout(()=>talkNow(false),650)}); /* hold so back-to-back lines do not make the band pump */
const watchCap=safe(()=>{const c=cap();if(c&&!watchCap.done){watchCap.done=true;new MutationObserver(duck).observe(c,{attributes:true,attributeFilter:['class']})}});
watchCap();document.addEventListener('DOMContentLoaded',watchCap);

/* ---------- voice bus: host clips play through the shared engine (so Dialogue boost can lift them) ----------
   Only data: and same-origin http(s) clips are routed (a file:// clip would be silenced by the browser's
   cross-origin rule); anything else plays as before. Every clip, routed or not, drives the duck while it plays. */
const routable=src=>{try{if(/^data:/.test(src))return true;const u=new URL(src,location.href);return /^https?:$/.test(location.protocol)&&u.origin===location.origin}catch(e){return false}};
if(window.Audio&&A0&&localStorage.getItem('gq-voicebus')!=='0'){try{
  const OA=window.Audio;
  const W=function(src){const a=arguments.length?new OA(src):new OA();safe(voice)(a,src);return a};
  W.prototype=OA.prototype;try{Object.setPrototypeOf(W,OA)}catch(e){}
  window.Audio=W}catch(e){}}
function voice(a,src){let on=false;const up=()=>{if(!on){on=true;voiceN++;duck()}},down=()=>{if(on){on=false;voiceN=Math.max(0,voiceN-1);duck()}};
  a.addEventListener('playing',up);['pause','ended','error','emptied'].forEach(e=>a.addEventListener(e,down));
  if(src&&routable(src)){const c=ctx();if(c&&c.state==='running'){const n=c.createMediaElementSource(a);n.connect(VOX);a.__gqBus=true}}}

/* ---------- recorded effects ---------- */
const buffers=new Map(),pending=new Map();
const bytes=src=>{const b=atob(src.slice(src.indexOf(',')+1)),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u.buffer};
const decode=ab=>new Promise((res,rej)=>{try{const p=C.decodeAudioData(ab,res,rej);if(p&&p.then)p.then(res,rej)}catch(e){rej(e)}});
function buf(name){if(buffers.has(name))return Promise.resolve(buffers.get(name));if(pending.has(name))return pending.get(name);
  const src=D.files[name];if(!src||!ctx())return Promise.reject(new Error('no sound '+name));
  const p=(/^data:/.test(src)?Promise.resolve(bytes(src)):fetch(src).then(r=>r.arrayBuffer())).then(decode).then(b=>{buffers.set(name,b);pending.delete(name);return b},e=>{pending.delete(name);throw e});
  pending.set(name,p);return p}
let preloaded=false;
const preload=safe(()=>{if(preloaded||!ctx())return;preloaded=true;Object.keys(D.files).reduce((p,n)=>p.then(()=>buf(n)).catch(()=>{}),Promise.resolve())});

/* names the game uses -> recorded files. A name may play several layers: [file, delay s, gain dB, rate] */
const ST_CAT=['sfx_sting_places','sfx_sting_screen','sfx_sting_history','sfx_sting_arts','sfx_sting_science','sfx_sting_sports'];
const semi=s=>Math.pow(2,s/12);
const HOP=[0,2,4,5,7,9,11,12],PENT=[0,2,4,7,9,12,14,16];
const MAP={
  right:()=>[['sfx_board_correct']],correct:()=>[['sfx_board_correct']],
  wrong:()=>[['sfx_board_wrong']],
  timeup:()=>[['sfx_board_timeup',lastChord()]],
  lock:()=>[['sfx_board_lock']],
  seal:()=>[['sfx_board_badge'],['sfx_applause_badge',.55,-2]],badge:()=>MAP.seal(),
  win:()=>[['sfx_board_winner'],['sfx_applause_win',.15,0]],winner:()=>MAP.win(),
  steal:()=>[['sfx_board_steal']],stolen:()=>[['sfx_board_stolen']],
  dice:()=>[['sfx_board_dice',0,0,semi((Math.random()*6-3)|0)]],
  hop:k=>[['sfx_board_step',0,0,semi(HOP[(k|0)%HOP.length])]],step:k=>MAP.hop(k),
  clock:k=>[['sfx_board_tick',0,0,(k|0)%2?semi(-5):1]],tick:k=>MAP.clock(k),
  turn:()=>[['sfx_board_turn',0,-3]],
  coin:()=>[['sfx_board_coin']],
  call:k=>[['sfx_board_call',0,0,semi(PENT[(k|0)%PENT.length])]],
  award:k=>[['sfx_board_award',0,0,semi([0,2,4][(k|0)%3])]],
  vote:()=>[['sfx_board_vote']],
  'table-reveal':()=>[['sfx_board_reveal']],
  'board-drumroll':()=>[['sfx_board_drumroll']],
  streak:()=>[['sfx_board_streak']],
  sting:a=>{const c=a&&typeof a==='object'?a:{cat:a};return[[c.hc||c.cat==='hc'?'sfx_sting_hard':ST_CAT[(+c.cat|0)%6]||ST_CAT[0]]]},
  whoosh:()=>[['sfx_ui_whoosh']],thud:()=>[['sfx_ui_thud']],pop:()=>[['sfx_ui_pop',0,0,semi((Math.random()*4-2)|0)]],clack:()=>[['sfx_ui_clack']],
  /* Quick-Fire Round */
  'lobby-join':k=>[['sfx_qf_join',0,0,semi(PENT[(k==null?joinK++:k|0)%PENT.length])]],
  'think-start':()=>[['sfx_qf_thinkstart']],
  'all-in':()=>[['sfx_qf_allin']],
  reveal:()=>[['sfx_qf_reveal']],
  scoreboard:()=>[['sfx_qf_scoreboard']],
  drumroll:()=>[[D.files.sfx_qf_drumroll?'sfx_qf_drumroll':'sfx_board_drumroll']],
  podium:()=>[['sfx_qf_podium']],
  'applause-win':()=>[['sfx_applause_win']],'applause-badge':()=>[['sfx_applause_badge']]
};
let joinK=0;
/* a sound played by name: returns false when it cannot play (unknown, effects off, no audio) */
const play=safe((name,arg,opt)=>{log.push(opt&&opt.log||name);if(log.length>60)log.shift();
  try{document.dispatchEvent(new CustomEvent('gq:sfx',{detail:{name,arg}}))}catch(e){}
  hooks(name,arg);
  const m=MAP[name];if(!m||!sfxOn()||!(volFx()>0))return false;const c=ctx();if(!c)return false;if(c.state!=='running')resume();
  const t0=performance.now(),gain=opt&&opt.gain||0;
  m(arg).forEach(([f,delay=0,g=0,rate=1])=>{if(!D.files[f])return;
    buf(f).then(b=>{if(performance.now()-t0>600)return; /* decoded too late: a stale cue is worse than none */
      if(!C||C.state==='closed')return;const s=C.createBufferSource(),gn=C.createGain();s.buffer=b;s.playbackRate.value=rate;gn.gain.value=dB(g+gain);
      s.connect(gn).connect(FX);s.start(C.currentTime+Math.max(0,delay));s.onended=()=>{try{gn.disconnect()}catch(e){}}},()=>{})});
  return true});

/* ---------- think music that counts down ----------
   A think loop whose bars 7-8 are swapped for a rendered two-bar build that lands on the final chord at zero.
   The loop starts at the phase that puts bar 7 exactly E seconds before the deadline (all think cues are 96 bpm,
   so for 10/20/30/40 s that is a downbeat); the ending is scheduled once, with the latest deadline, ~1 s ahead. */
let chordAt=0;
const lastChord=()=>{if(!C||!chordAt)return 0;const d=C.currentTime-chordAt;return d>-.05&&d<.6?.55-Math.max(0,d):0}; /* time's up waits for the final chord's button */
function Timed(o){/* o: {loop, loopStart, loopEnd, end, endPre, bar7, E, deadline (ctx s), dest} */
  const h=this;h.o=o;h.g=C.createGain();h.g.connect(o.dest);h.done=false;h.endAt=0;h.srcs=[];
  const L=o.loopEnd-o.loopStart,now=C.currentTime+.04,R=o.deadline-now;
  h.lg=C.createGain();h.lg.connect(h.g);
  if(R>o.E+.1){let pos=(o.bar7-(R-o.E))%L;if(pos<0)pos+=L;
    const s=C.createBufferSource();s.buffer=o.loop;s.loop=true;s.loopStart=o.loopStart;s.loopEnd=o.loopEnd;s.connect(h.lg);
    const onBar=Math.abs(pos/2.5-Math.round(pos/2.5))<.02;h.g.gain.setValueAtTime(0,now);h.g.gain.linearRampToValueAtTime(1,now+(onBar?.015:.35));
    s.start(now,o.loopStart+pos);h.srcs.push(s);h.loopSrc=s}
  else{h.g.gain.setValueAtTime(0,now);h.g.gain.linearRampToValueAtTime(1,now+.1);h.schedule(Math.max(0,o.E-R))}
  Timed.live.add(h);Timed.pump()}
Timed.live=new Set();
Timed.prototype.setDeadline=function(d){if(!this.endAt&&Math.abs(d-this.o.deadline)>.012)this.o.deadline=d};
Timed.prototype.schedule=function(late){const o=this.o,t=late?C.currentTime+.03:o.deadline-o.E;if(this.endAt)return;
  const e=C.createBufferSource();e.buffer=o.end;e.connect(this.g);e.start(t,(o.endPre||0)+(late||0));this.srcs.push(e);
  if(this.loopSrc){this.lg.gain.setValueAtTime(1,t);this.lg.gain.linearRampToValueAtTime(0,t+.04);try{this.loopSrc.stop(t+.06)}catch(x){}}
  this.endAt=t;chordAt=o.deadline;this.finish=o.deadline+(o.end.duration-(o.endPre||0)-o.E)};
Timed.prototype.run=function(){if(this.done)return;const o=this.o;if(!this.endAt&&C.currentTime>o.deadline-o.E-1.2)this.schedule(0);
  if(this.finish&&C.currentTime>this.finish+.2)this.stop(0)};
Timed.prototype.fade=function(ms){if(this.done)return;const t=C.currentTime,g=this.g.gain,f=(ms==null?400:ms)/1000;g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(0,t+f);
  if(this.endAt&&this.endAt>t){chordAt=0}this.stop(f+.05)};
Timed.prototype.stop=function(after){this.done=true;Timed.live.delete(this);const t=C.currentTime+(after||0);this.srcs.forEach(s=>{try{s.stop(t)}catch(e){}});
  setTimeout(()=>{try{this.g.disconnect()}catch(e){}},(after||0)*1000+200)};
let pumpT=0;Timed.pump=()=>{if(pumpT)return;pumpT=setInterval(safe(()=>{if(!Timed.live.size||!C){clearInterval(pumpT);pumpT=0;return}Timed.live.forEach(h=>h.run())}),50)};

/* Quick-Fire think music: rotate the three think cues; secs>0 counts down to the final chord, 0/none loops */
const THINK_V=Object.keys(D.think||{}).filter(v=>D.think[v].loop&&D.files[D.think[v].loop]);
let thinkK=Math.floor(Math.random()*9),thinkH=null,thinkLoop=null;
const think=safe((secs,opt)=>{opt=opt||{};stopThink(150);if(!THINK_V.length)return false;const c=ctx();if(!c)return false;if(c.state!=='running')resume();
  const v=opt.variant&&D.think[opt.variant]?opt.variant:THINK_V[thinkK++%THINK_V.length],T=D.think[v],dl=C.currentTime+.08+(+secs||0),my={};thinkLoop=my;
  Promise.all([buf(T.loop),T.end?buf(T.end):null]).then(([lb,eb])=>{if(thinkLoop!==my||!C)return;
    if(+secs>0&&eb){thinkH=new Timed({loop:lb,loopStart:T.loopStart,loopEnd:T.loopEnd,end:eb,endPre:T.endPre||0,bar7:T.bar7,E:T.endAt,deadline:dl,dest:MUS})}
    else{const g=C.createGain(),s=C.createBufferSource();s.buffer=lb;s.loop=true;s.loopStart=T.loopStart;s.loopEnd=T.loopEnd;g.gain.setValueAtTime(0,C.currentTime);g.gain.linearRampToValueAtTime(1,C.currentTime+.3);
      s.connect(g).connect(MUS);s.start(C.currentTime,T.loopStart);thinkH={fade:ms=>{const t=C.currentTime;g.gain.cancelScheduledValues(t);g.gain.setValueAtTime(g.gain.value,t);g.gain.linearRampToValueAtTime(0,t+(ms==null?400:ms)/1000);try{s.stop(t+(ms==null?400:ms)/1000+.05)}catch(e){}}}}
    thinkH.variant=v},()=>{});return v});
const stopThink=safe(ms=>{thinkLoop=null;if(thinkH){thinkH.fade(ms==null?300:ms);thinkH=null}});
/* Quick-Fire lobby: the show's menu theme while people join (only where the page embeds it) */
let lobbyH=null;
const lobby=safe(on=>{const M=D.music&&D.music.menu;if(lobbyH){const h=lobbyH;lobbyH=null;const t=C.currentTime;h.g.gain.cancelScheduledValues(t);h.g.gain.setValueAtTime(h.g.gain.value,t);h.g.gain.linearRampToValueAtTime(0,t+.8);try{h.s.stop(t+.9)}catch(e){}}
  if(!on||!M||!ctx())return false;if(C.state!=='running')resume();const my={};lobbyH=my;
  buf(M.file).then(b=>{if(lobbyH!==my)return;const g=C.createGain(),s=C.createBufferSource();s.buffer=b;s.loop=true;s.loopStart=M.loopStart;s.loopEnd=M.loopEnd;g.gain.setValueAtTime(0,C.currentTime);g.gain.linearRampToValueAtTime(.8,C.currentTime+.8);
    s.connect(g).connect(MUS);s.start(C.currentTime,M.loopStart);my.g=g;my.s=s},()=>{});return true});
/* Quick-Fire cue choreography: the round's own calls drive the think music */
function hooks(name,arg){
  if(name==='think-start'){lobby(false);const s=arg&&typeof arg==='object'?arg.secs:arg;if(s!=null||THINK_V.length)think(+s||0)}
  else if(name==='all-in'||name==='reveal')stopThink(name==='all-in'?250:150);
  else if(name==='scoreboard'||name==='drumroll'||name==='podium'){stopThink(150);lobby(false)}}

/* ---------- recovery: sleep, tab switch, device change or an 'interrupted' context must not leave the show mute ---------- */
let hooked=null;
const wake=safe(()=>{if(!C||document.hidden)return;if(C.state==='closed'){C=null;buffers.clear();preloaded=false;ctx();preload();return}if(C.state!=='running')C.resume().catch(()=>{})});
const hook=safe(()=>{if(C&&hooked!==C){hooked=C;C.addEventListener('statechange',safe(()=>{if(C&&C.state!=='running')setTimeout(wake,50)}))}});
document.addEventListener('visibilitychange',safe(()=>{if(!document.hidden)wake()}));addEventListener('focus',safe(()=>wake()));
try{if(navigator.mediaDevices&&navigator.mediaDevices.addEventListener)navigator.mediaDevices.addEventListener('devicechange',safe(()=>setTimeout(wake,300)))}catch(e){}
setInterval(safe(()=>{hook();if(C&&C.state!=='running')wake()}),2000);
/* start on the first gesture (browsers keep audio silent until then) */
const start=safe(()=>{if(!ctx())return;if(C.state!=='running')C.resume().catch(()=>{});setTimeout(preload,200)});
['pointerdown','keydown','touchstart'].forEach(ev=>addEventListener(ev,start,{capture:true,passive:true}));
/* the board's settings screen can switch effects off: re-read it */
document.addEventListener('gq:settings',safe(()=>setTimeout(setFx,0)));

const setBoost=safe(on=>{ST.boost=!!on;save();if(VOX)VOX.gain.setTargetAtTime(ST.boost?dB(BOOST.voice):1,C.currentTime,.05);talkNow(isTalk);try{document.dispatchEvent(new CustomEvent('gq:sound',{detail:{boost:ST.boost}}))}catch(e){}});
window.GQ_SFX={
  play,has:n=>!!MAP[n],layers:(n,a)=>MAP[n]?MAP[n](a).map(x=>x[0]):[],names:()=>Object.keys(MAP),files:()=>Object.keys(D.files),log,
  ctx,state:()=>C?C.state:'none',wake,resume,
  bus:n=>{ctx();return n==='music'?MUS:n==='voice'?VOX:n==='effects'?FX:null},
  musicRms:()=>{if(!MAN)return 0;const a=new Float32Array(MAN.fftSize);MAN.getFloatTimeDomainData(a);let q=0;for(const v of a)q+=v*v;return Math.sqrt(q/a.length)},
  onRebuild:f=>{rebuildCbs.push(f)},
  buffer:buf,data:D,Timed:o=>{ctx();return new Timed(o)},chordAt:()=>chordAt,
  think,stopThink,thinking:()=>!!thinkH,thinkVariants:()=>THINK_V.slice(),lobby,
  talk:on=>{manual=!!on;duck()},ducked:()=>isTalk,duckLevels:()=>({music:MDK?MDK.gain.value:1,eq:MEQ?MEQ.gain.value:0,fx:FXD?FXD.gain.value:1,eqHz:MEQ?MEQ.frequency.value:0}),
  setEffectsVol:v=>{fxVol=Math.max(0,Math.min(1,+v||0));setFx()},refresh:setFx,
  boost:()=>!!ST.boost,setBoost,levels:{duck:DUCK,boost:BOOST}
};
})();
