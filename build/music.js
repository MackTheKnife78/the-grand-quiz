/* The Grand Quiz - original score. Default: recorded-instrument tracks (window.GQ_MUSIC_TRACKS, rendered offline
   from CC0 instrument samples by tools/music/, embedded by build.py) played as seamless AudioBuffer loops.
   Fallback (no tracks, a decode failure, ?music=synth or settings mode:'synth'): the procedural WebAudio score below.
   Every melody, progression and groove here is written for this game. Cues: menu (title / roll call), bed (board play), think (question open),
   finale (winning-seal attempt / wager), winner (fanfare then victory vamp).
   Own AudioContext; fx.js's beep classifier is removed from it so music is never mistaken for game tones.
   Starts on the first user gesture. Ducks under the host (#cap.talk). Settings in localStorage 'grandquiz-music'. */
(()=>{'use strict';
const K='grandquiz-music';
const safe=f=>function(...a){try{return f.apply(this,a)}catch(e){}};
const ST=Object.assign({on:true,vol:.35},(()=>{try{return JSON.parse(localStorage.getItem(K)||'{}')||{}}catch(e){return{}}})());
const save=()=>{try{localStorage.setItem(K,JSON.stringify(Object.assign({on:!!ST.on,vol:+ST.vol,user:!!ST.user},ST.mode?{mode:ST.mode}:{})))}catch(e){}};
/* music on/off is only the Music toggle (gear > Sound); it no longer follows the Sound effects setting */
const MU=window.__music={cue:'none',on:!!ST.on,vol:+ST.vol,started:false,playing:null};
let C=null,OUT=null,DK=null,DIP=null,LP=null,NB=null,cur=null,COMP=null,AN=null;
/* recorded tracks: cue -> {src, loopStart, loopEnd, intro?:{src,length}} */
const TR=(()=>{try{const t=window.GQ_MUSIC_TRACKS;return t&&typeof t==='object'?t:null}catch(e){return null}})();
const QM=(()=>{try{return new URLSearchParams(location.search).get('music')}catch(e){return null}})();
let MODE=TR&&ST.mode!=='synth'&&QM!=='synth'?'tracks':'synth';
MU.mode=()=>MODE;MU.trackErrors=0;
const $=id=>document.getElementById(id);
const mf=n=>440*Math.pow(2,(n-69)/12);
const Q={maj:[0,4,7],m:[0,3,7],maj7:[0,4,7,11],m7:[0,3,7,10],'7':[0,4,7,10],sus:[0,5,7,10],add9:[0,4,7,14],maj9:[0,4,7,11,14]};
const voice=(r,q,lo=55)=>{while(r<lo)r+=12;while(r>=lo+12)r-=12;return Q[q].map(i=>r+i)};
const low=(r,lo=36)=>{while(r<lo)r+=12;while(r>=lo+12)r-=12;return r};

function ctx(){if(C)return C;const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;
  C=new A();
  /* fx.js patches createOscillator on every context to classify game beeps; take ours back */
  try{if(Object.prototype.hasOwnProperty.call(C,'createOscillator'))delete C.createOscillator}catch(e){}
  /* the compressor only glues the synth fallback; recorded tracks are mastered already and go straight out */
  COMP=C.createDynamicsCompressor();COMP.threshold.value=-18;COMP.knee.value=10;COMP.ratio.value=3;COMP.attack.value=.005;COMP.release.value=.25;
  OUT=C.createGain();DK=C.createGain();DIP=C.createGain();LP=C.createBiquadFilter();LP.type='lowpass';LP.frequency.value=20000;LP.Q.value=.5;DK.connect(DIP).connect(LP).connect(OUT);
  AN=C.createAnalyser();AN.fftSize=2048;COMP.connect(C.destination);COMP.connect(AN);route();
  MU.rms=()=>{const a=new Float32Array(AN.fftSize);AN.getFloatTimeDomainData(a);let q=0;for(const v of a)q+=v*v;return Math.sqrt(q/a.length)};MU.patched=Object.prototype.hasOwnProperty.call(C,'createOscillator');
  const b=C.createBuffer(1,C.sampleRate|0,C.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;NB=b;
  setVol();duck();return C}
function route(){if(!OUT)return;try{OUT.disconnect()}catch(e){}if(MODE==='synth')OUT.connect(COMP);else{OUT.connect(C.destination);OUT.connect(AN)}setVol()}
/* tracks are mastered to about -19 dBFS RMS with peaks under -1 dBFS: a square-root volume curve keeps the slider even
   to the ear and full volume never goes over 0 dBFS (no limiter needed) */
const setVol=safe(()=>{if(!OUT)return;const v=Math.max(0,Math.min(1,+ST.vol||0));OUT.gain.setTargetAtTime(MODE==='tracks'?Math.sqrt(v):v*.75,C.currentTime,.05)});
/* duck under the host: level drops and the music is also low-passed so it leaves the speech band clear.
   Release is held 650 ms so back-to-back host lines (talk flickers off between them) do not make the bed pump. */
let dkT=0,dkF=0;
const duckTo=safe(t=>{MU.ducked=!!t;if(!DK)return;DK.gain.setTargetAtTime(t?.18:1,C.currentTime,t?.08:.35);if(LP)LP.frequency.setTargetAtTime(t?1500:20000,C.currentTime,t?.08:.35)});
/* failsafe: a talk flag stuck on releases the duck after 12 s */
const duck=safe(()=>{const c=$('cap');const t=!!(c&&c.classList.contains('talk'));clearTimeout(dkT);clearTimeout(dkF);if(t){duckTo(true);dkF=setTimeout(()=>duckTo(false),12000)}else dkT=setTimeout(()=>duckTo(false),MU.cue==='none'?0:650)});

/* ---------- instruments ---------- */
function env(g,t,peak,a,d,sus,rel){g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+a);g.gain.setTargetAtTime(peak*sus,t+a,Math.max(.01,d/3));g.gain.setTargetAtTime(0,t+d,rel/4);return t+d+rel}
function osc(type,f,t,end,dest,det){const o=C.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);if(det)o.detune.value=det;o.connect(dest);o.start(t);o.stop(end+.02);return o}
function noise(t,end,dest){const s=C.createBufferSource();s.buffer=NB;s.connect(dest);s.start(t,Math.random()*.4);s.stop(end+.02);return s}
function filt(type,f,q,dest){const x=C.createBiquadFilter();x.type=type;x.frequency.value=f;x.Q.value=q||.7;x.connect(dest);return x}
const I={
  brass(ns,t,d,g,D){const f=filt('lowpass',500,2.2,D),a=C.createGain();a.connect(f);
    f.frequency.setValueAtTime(500,t);f.frequency.linearRampToValueAtTime(3200,t+.035);f.frequency.setTargetAtTime(1200,t+.05,.12);
    const end=env(a,t,g/Math.sqrt(ns.length),.018,d,.55,.12);ns.forEach(n=>{osc('sawtooth',mf(n),t,end,a,-7);osc('sawtooth',mf(n),t,end,a,8)})},
  bass(n,t,d,g,D){const f=filt('lowpass',650,1,D),a=C.createGain();a.connect(f);const end=env(a,t,g,.006,d,.5,.06);osc('triangle',mf(n),t,end,a);
    const b=C.createGain();b.gain.value=.35;b.connect(a);osc('square',mf(n),t,end,b)},
  lead(n,t,d,g,D){const f=filt('lowpass',2600,1,D),a=C.createGain();a.connect(f);const end=env(a,t,g,.012,d,.7,.09);
    const o=osc('square',mf(n),t,end,a);const l=C.createOscillator(),lg=C.createGain();l.frequency.value=5.5;lg.gain.setValueAtTime(0,t);lg.gain.linearRampToValueAtTime(d>.3?14:0,t+Math.min(d,.35));
    l.connect(lg).connect(o.detune);l.start(t);l.stop(end+.02);const b=C.createGain();b.gain.value=.6;b.connect(a);osc('triangle',mf(n+12),t,end,b)},
  keys(ns,t,d,g,D){ns.forEach(n=>{const a=C.createGain();a.connect(D);const end=env(a,t,g/ns.length,.004,d,.25,.25);osc('sine',mf(n),t,end,a);
    const b=C.createGain();b.connect(D);const e2=env(b,t,g/ns.length*.25,.002,.08,.1,.05);osc('sine',mf(n)*4.01,t,e2,b)})},
  bell(n,t,g,D){const a=C.createGain();a.connect(D);const end=env(a,t,g,.003,.5,.05,.4);osc('sine',mf(n),t,end,a);const b=C.createGain();b.connect(D);env(b,t,g*.3,.002,.15,.05,.1);osc('sine',mf(n)*2.76,t,t+.3,b)},
  pad(ns,t,d,g,D,cut=900,open){const f=filt('lowpass',cut,1.2,D),a=C.createGain();a.connect(f);if(open)f.frequency.linearRampToValueAtTime(open,t+d);
    const end=env(a,t,g/Math.sqrt(ns.length),Math.min(.35,d*.4),d,.9,.3);ns.forEach(n=>{osc('sawtooth',mf(n),t,end,a,-5);osc('triangle',mf(n),t,end,a,5)})},
  kick(t,g,D){const a=C.createGain();a.connect(D);const o=osc('sine',150,t,t+.3,a);o.frequency.exponentialRampToValueAtTime(42,t+.12);env(a,t,g,.002,.18,.01,.08)},
  snare(t,g,D,brush){const f=filt('bandpass',brush?2600:1800,brush?.5:.8,D),a=C.createGain();a.connect(f);const end=env(a,t,g,brush?.02:.001,brush?.16:.1,.05,.08);noise(t,end,a);
    if(!brush){const b=C.createGain();b.connect(D);env(b,t,g*.45,.001,.06,.01,.03);osc('triangle',190,t,t+.12,b)}},
  hat(t,g,D,open){const f=filt('highpass',7200,.7,D),a=C.createGain();a.connect(f);const end=env(a,t,g,.001,open?.22:.03,.02,open?.12:.02);noise(t,end,a)},
  cym(t,g,D){const f=filt('highpass',4800,.5,D),a=C.createGain();a.connect(f);const end=env(a,t,g,.002,1.4,.3,.8);noise(t,end,a)},
  timp(n,t,g,D){const a=C.createGain();a.connect(D);const end=env(a,t,g,.004,.7,.1,.3);const o=osc('sine',mf(n)*1.03,t,end,a);o.frequency.exponentialRampToValueAtTime(mf(n),t+.08);
    const f=filt('lowpass',300,1,D),b=C.createGain();b.connect(f);noise(t,env(b,t,g*.5,.002,.08,.05,.05),b)},
  tick(f,t,g,D){const a=C.createGain();a.connect(D);const end=env(a,t,g,.001,.025,.01,.02);osc('sine',f,t,end,a)}
};

/* ---------- compositions (all original) ---------- */
/* Menu: Bb major, then a lift to C. I - vi7 - ii7 - V7 | I - IV - bVII - V7 */
const MPROG=[[0,'maj7'],[9,'m7'],[2,'m7'],[7,'7'],[0,'add9'],[5,'maj'],[10,'maj'],[7,'7']];
const MMEL=[[[0,2,7],[2,2,9],[4,4,12],[10,2,11],[12,4,7]],
  [[0,3,9],[3,1,7],[4,2,4],[6,2,7],[8,6,12]],
  [[0,2,14],[2,2,12],[4,2,9],[6,2,5],[8,4,4],[12,4,2]],
  [[0,2,5],[2,2,7],[4,2,9],[6,2,11],[8,8,14]],
  [[0,4,16],[4,2,14],[6,2,12],[8,8,7]],
  [[0,2,9],[2,2,12],[4,4,17],[10,2,16],[12,4,12]],
  [[0,3,14],[3,3,10],[6,2,5],[8,4,10],[12,4,14]],
  [[0,2,17],[2,2,16],[4,2,14],[6,2,11],[8,2,7],[10,6,11]]];
const STAB_A=[[0,2],[6,1],[10,2]],STAB_B=[[2,1],[4,2],[12,1],[14,2]],STAB_END=[[0,2],[4,2],[8,2],[12,3]];
function menuStep(keys,b,s,t,sd,D,hot){
  const k=keys[Math.floor(b/8)%keys.length],i=b%8,[ro,q]=MPROG[i],root=k+ro,nx=k+MPROG[(i+1)%8][0]+(i===7&&keys.length>1?keys[(Math.floor(b/8)+1)%keys.length]-k:0);
  if(s%4===0){const bt=s/4,r=low(root);const n=bt===0?r:bt===1?r+Q[q][1]:bt===2?r+7:low(nx)+((low(nx)>r+7)?-1:1);I.bass(n,t,sd*3.2,.5,D)}
  /* under the host the tune and stabs drop out (they sit in the speech band); groove and bass carry on */
  if(!MU.ducked){const pat=i===7?STAB_END:(i%2?STAB_B:STAB_A);pat.forEach(([st,d])=>{if(st===s)I.brass(voice(root,q,58),t,sd*d,.16,D)});
  MMEL[i].forEach(([st,d,n])=>{if(st===s)I.lead(k+12+n,t,sd*d*.95,.085,D)})}
  if(s===0||s===8||(s===10&&i%2))I.kick(t,.55,D);
  if(s===4||s===12)I.snare(t,.32,D);
  if(i===7&&s>12)I.snare(t,.12+.06*(s-12),D);
  if(s%2===0)I.hat(t,s===14?.06:.05,D,s===14);else if(hot)I.hat(t,.025,D);
  if(i===0&&s===0)I.cym(t,b%16===0?.12:.07,D)}
/* Bed: F major, mellow. Imaj7 IVmaj7 iii7 vi7 ii7 V7sus Imaj7 V7 */
const BPROG=[[0,'maj7'],[5,'maj7'],[4,'m7'],[9,'m7'],[2,'m7'],[7,'sus'],[0,'maj9'],[7,'7']];
function bedStep(b,s,t,sd,D){const k=53,i=b%8,[ro,q]=BPROG[i],root=k+ro,r=low(root,36);
  if(s===0)I.bass(r,t,sd*5,.45,D);if(s===6)I.bass(r+7,t,sd*1.6,.35,D);if(s===8)I.bass(r+12,t,sd*3,.35,D);
  if(s===14)I.bass(low(k+BPROG[(i+1)%8][0],36)-1,t,sd*1.6,.3,D);
  if(s===2||s===7||s===10)I.keys(voice(root,q,60),t,sd*(s===10?5:3),s===10?.11:.08,D);
  if(!MU.ducked&&i%2&&(s===0||s===3||s===6))I.bell(root+24+[7,4,0][s/3],t,.04,D);
  if(!MU.ducked&&i===7&&s===12)I.bell(root+24+10,t,.04,D);
  if(s%2===0)I.hat(t,.022,D);if(s===4||s===12)I.snare(t,.09,D,true);if(s===0)I.kick(t,.25,D)}
const urg=()=>{try{const s=window.__poly&&window.__poly.S,q=s&&s.q;return q&&q.timer>0&&q.timer<=5&&!q.shown?q.timer:0}catch(e){return 0}};
/* Think: A minor clock pulse. Am F Dm Esus->E7 */
const TPROG=[[0,'m'],[-4,'maj'],[5,'m'],[7,'sus']];
function thinkStep(b,s,t,sd,D){const k=57,i=b%4;let [ro,q]=TPROG[i];if(i===3&&s>=8)q='7';const root=k+ro;
  const u=urg();
  if(!u){if(s%4===0)I.tick(s%8===0?1500:1150,t,.07,D);else if(s%2===0)I.tick(2200,t,.02,D)}
  if(s%2===0)I.bass(low(root,33),t,sd*1.2,.28,D);
  if(s===0||(i===3&&s===8))I.pad(voice(root,q,57),t,sd*(i===3?8:16),.05,D,700);
  if(s===0||s===11)I.kick(t,.18,D);
  /* last 5 s of the list timer: the game's own second-by-second clock is the one clock (no music ticks, no two tempos);
     the score drops to a heartbeat kick on every beat */
  if(u&&s%4===0)I.kick(t,.22,D)
  if(i===3&&s>=8&&s%2===0)I.bell([64,68,71,74][(s-8)/2]+12,t,.035,D)}
/* Finale: D pedal, chords climbing a semitone a bar, roll thickening */
const FPROG=[[0,'m'],[1,'maj'],[2,'m'],[3,'sus']];
function finaleStep(b,s,t,sd,D){const k=50,i=b%4,[ro,q]=FPROG[i],root=k+ro;
  if(s%2===0)I.bass(s%4?38:50,t,sd*1.3,.38,D);
  if(s===0)I.pad(voice(root,q,62),t,sd*16,.07,D,600,2400);
  if(s===0)I.timp(38,t,.4,D);if(s===8)I.timp(45,t,.25,D);
  const every=i<2?4:i<3?2:1;if(s%every===0&&(i>0||s>=8))I.snare(t,.05+.012*i+(i===3?.01*s:0),D);
  if(s===0||s===6||s===12)I.brass(voice(root,q,58),t,sd*(s===12?3:1.5),.09+.02*i,D);
  if(i===3&&s>=12)I.brass(voice(root+s-11,q,60),t,sd*.9,.12,D);
  if(s%4===0)I.kick(t,.35,D);I.hat(t,.018,D);if(i===0&&s===0&&b>0)I.cym(t,.06,D)}
/* Winner: two-bar fanfare in C, then a victory vamp on the menu groove (C, lifting to D) */
function winnerStep(b,s,t,sd,D){
  if(b===0){const F={0:[67,[60,'maj']],3:[67,[60,'maj']],6:[72,[65,'maj']],8:[76,[67,'7']],10:[79,[67,'7']]};
    if(F[s]){I.lead(F[s][0],t,sd*(s===10?6:2.2),.12,D);I.brass(voice(F[s][1][0],F[s][1][1],60),t,sd*(s===10?6:1.8),.2,D);I.kick(t,.5,D)}
    if(s>=12)I.snare(t,.1+.04*(s-12),D);if(s===0)I.cym(t,.1,D);if(s===0||s===8)I.timp(36,t,.45,D);return}
  if(b===1){if(s===0){I.brass(voice(60,'maj9',60),t,sd*14,.28,D);I.lead(84,t,sd*14,.12,D);I.cym(t,.2,D);I.kick(t,.7,D);I.timp(36,t,.6,D);I.bass(36,t,sd*14,.6,D)}
    if(s%2===0&&s<12)I.snare(t,.04+.01*s,D);if(s===14||s===15){I.snare(t,.2,D);I.kick(t,.4,D)}return}
  menuStep([60,62],b-2,s,t,sd,D,true)}
const CUES={menu:{bpm:120,gain:.85,len:16,step:(b,s,t,sd,D)=>menuStep([58,60],b,s,t,sd,D)},
  bed:{bpm:96,gain:.6,len:8,step:bedStep},think:{bpm:112,gain:.6,len:4,step:thinkStep},
  finale:{bpm:126,gain:.75,len:4,step:finaleStep},winner:{bpm:132,gain:.9,intro:2,len:16,step:winnerStep}};

/* ---------- recorded tracks: decode once, loop sample-accurately (AudioBuffer loopStart/loopEnd) ---------- */
const READY={},FAILED={},LOADING={};
const bytes=src=>{if(/^data:/.test(src)){const b=atob(src.slice(src.indexOf(',')+1)),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return Promise.resolve(u.buffer)}
  return fetch(src).then(r=>{if(!r.ok)throw new Error('music '+r.status);return r.arrayBuffer()})};
const decode=ab=>new Promise((res,rej)=>{try{const p=C.decodeAudioData(ab,res,rej);if(p&&p.then)p.then(res,rej)}catch(e){rej(e)}});
function loadCue(name){if(LOADING[name])return LOADING[name];const t=TR&&TR[name];if(!t||!C)return Promise.reject(new Error('no track'));
  const p=Promise.all([bytes(t.src).then(decode),t.intro?bytes(t.intro.src).then(decode):null]).then(([loop,intro])=>{
    if(!loop||loop.duration<t.loopEnd-.01)throw new Error('short track');READY[name]={loop,intro};return READY[name]});
  LOADING[name]=p;p.catch(()=>{FAILED[name]=true;MU.trackErrors++;
    /* a track that will not decode: the whole score goes back to the synth so it never mixes two styles */
    if(MODE==='tracks'){MODE='synth';route();if(cur&&cur.track){cur.fade();cur=null}play(want())}});return p}
/* current cue first, then the rest in the background */
const preload=safe(()=>{if(MODE!=='tracks'||!C)return;const order=[MU.cue].concat(Object.keys(TR)).filter((c,i,a)=>TR[c]&&a.indexOf(c)===i);
  order.reduce((p,c)=>p.then(()=>loadCue(c)).catch(()=>{}),Promise.resolve())});
MU.tracks=()=>({mode:MODE,ready:Object.keys(READY),failed:Object.keys(FAILED)});
const TGAIN=1;
function TPlayer(name,b){const t=TR[name],now=C.currentTime+.03,fade=name==='winner'?.03:.6;this.name=name;this.track=true;this.end=0;this.u=0;
  this.g=C.createGain();this.ug=C.createGain();this.lp=C.createBiquadFilter();this.lp.type='lowpass';this.lp.frequency.value=20000;this.lp.connect(this.ug).connect(this.g).connect(DK);
  this.g.gain.setValueAtTime(0,now);this.g.gain.linearRampToValueAtTime(TGAIN,now+fade);this.src=[];let at=now;
  if(b.intro&&t.intro){const s=C.createBufferSource();s.buffer=b.intro;s.connect(this.lp);s.start(now);this.src.push(s);at=now+t.intro.length}
  const s=C.createBufferSource();s.buffer=b.loop;s.loop=true;s.loopStart=t.loopStart;s.loopEnd=t.loopEnd;s.connect(this.lp);s.start(at,t.loopStart);this.src.push(s)}
TPlayer.prototype.fade=function(){const t=C.currentTime,g=this.g.gain;g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(0,t+.6);this.end=t+.65;
  this.src.forEach(s=>{try{s.stop(this.end+.05)}catch(e){}})};
/* last 5 s of a list timer: the game's own clock takes over; the think track steps back (quieter, darker) */
TPlayer.prototype.run=function(){const u=this.name==='think'&&!this.end&&urg()?1:0;if(u===this.u)return;this.u=u;const t=C.currentTime;
  this.ug.gain.setTargetAtTime(u?.3:1,t,.15);this.lp.frequency.setTargetAtTime(u?700:20000,t,.15)};

/* ---------- lookahead scheduler with crossfades ---------- */
const dip=safe(ms=>{if(!DIP)return;const t=C.currentTime,h=Math.max(.3,Math.min(6,(+ms||2000)/1000)),g=DIP.gain;
  g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(.05,t+.15);g.setValueAtTime(.05,t+h);g.linearRampToValueAtTime(1,t+h+1.2);MU.dipUntil=Date.now()+h*1000});
/* the winner fanfare is never dipped: lift any dip (e.g. from the winning gq:seal a tick earlier) */
const undip=safe(()=>{if(!DIP)return;const t=C.currentTime,g=DIP.gain;g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(1,t+.12);MU.dipUntil=0});
const talking=()=>{const c=$('cap');return !!(c&&c.classList.contains('talk'))};
const players=[];
function Player(name){const c=CUES[name];this.name=name;this.c=c;this.g=C.createGain();this.g.gain.value=0;this.g.connect(DK);
  this.next=C.currentTime+.08;this.pos=0;this.end=0;const t=C.currentTime;this.g.gain.setValueAtTime(0,t);this.g.gain.linearRampToValueAtTime(c.gain,t+.6)}
Player.prototype.fade=function(){const t=C.currentTime;const g=this.g.gain;g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(0,t+.6);this.end=t+.65};
Player.prototype.run=function(){const c=this.c,sd=60/c.bpm/4,n=C.currentTime;if(this.next<n-.3)this.next=n+.05;
  while(this.next<n+.2&&(!this.end||this.next<this.end)){const bar=Math.floor(this.pos/16),s=this.pos%16,it=c.intro||0;
    const b=bar<it?bar:it+((bar-it)%c.len);try{c.step(b,s,this.next,sd,this.g)}catch(e){}this.next+=sd;this.pos++}};
/* 25 ms scheduler runs only while something is playing or fading out */
let schedT=0;
const tick=safe(()=>{if(!C||!players.length){clearInterval(schedT);schedT=0;return}if(C.state!=='running')return;for(let i=players.length-1;i>=0;i--){const p=players[i];
  if(p.end&&C.currentTime>p.end+.5){try{p.g.disconnect()}catch(e){}players.splice(i,1);continue}p.run()}});
const sched=()=>{if(!schedT)schedT=setInterval(tick,25)};MU.sched=()=>!!schedT;
const play=safe(name=>{MU.cue=name;if(!C||!ST.on||!MU.started){MU.playing=null;return}
  if(cur&&cur.name===name&&!cur.end)return;
  /* hold the winner fanfare until the host's win line is done (max ~6 s) */
  if(name==='winner'&&talking()&&(play.wait=(play.wait||0)+1)<30){if(cur)cur.fade();cur=null;MU.playing=null;setTimeout(()=>{if(MU.cue==='winner')play('winner')},200);return}
  play.wait=0;if(cur)cur.fade();cur=null;if(!CUES[name]){MU.playing=null;return}
  if(MODE==='tracks'&&TR&&TR[name]&&!FAILED[name]&&!READY[name]){MU.playing=null;
    loadCue(name).then(()=>{if(MU.cue===name&&!(cur&&cur.name===name&&!cur.end))play(name)},()=>{});return}
  if(name==='winner')undip();
  cur=MODE==='tracks'&&READY[name]?new TPlayer(name,READY[name]):new Player(name);players.push(cur);cur.run();sched();MU.playing=name});
const stopAll=safe(()=>{players.forEach(p=>{if(!p.end)p.fade()});cur=null;MU.playing=null});
/* music off: let the fade finish, then suspend our context so it costs no CPU (resumed by start()) */
let offT=0;const sleepCtx=safe(()=>{clearTimeout(offT);offT=setTimeout(safe(()=>{if(ST.on||!C)return;players.forEach(p=>{try{p.g.disconnect()}catch(e){}});players.length=0;cur=null;if(C.state==='running')C.suspend().catch(()=>{})}),800)});

/* ---------- which cue? ---------- */
let tension=false,answered=false;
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
  'gq:question':d=>{answered=false;tension=!!(d&&d.final)||(tension&&d&&d.seal)},'gq:answer':d=>{if(!(d&&d.pending)){answered=true;tension=false}},
  'gq:win':()=>{tension=false},'gq:seal':()=>dip(2000),'gq:fxbusy':d=>dip(d&&d.ms),
  'gq:turn':d=>{const s=GS();if(d&&d.resumed&&s&&s.q){tension=!s.q.done&&qTension(s);answered=!!s.q.done}else{tension=false;answered=false}},'gq:intro':()=>{tension=false}};
Object.keys(E).forEach(n=>document.addEventListener(n,safe(e=>{E[n](e&&e.detail);evalCue()})));
const watch=safe(()=>{const mo=new MutationObserver(evalCue);['sov','iov','qov','wov'].forEach(id=>{const e=$(id);if(e)mo.observe(e,{attributes:true,attributeFilter:['class']})});
  const c=$('cap');if(c)new MutationObserver(duck).observe(c,{attributes:true,attributeFilter:['class']})});
watch();

/* ---------- start on first gesture ---------- */
const start=safe(()=>{if(!ST.on)return;if(!ctx())return;if(C.state==='suspended')C.resume().catch(()=>{});
  if(!MU.started){MU.started=true;evalCue();setTimeout(preload,60)}});
['pointerdown','keydown','touchstart'].forEach(ev=>addEventListener(ev,start,{capture:true,passive:true}));
/* audio recovery (sleep, tab switch, output device change, 'interrupted'): resume while music is on; rebuild if closed */
const wake=safe(()=>{if(!C||!ST.on||!MU.started||document.hidden)return;
  if(C.state==='closed'){players.length=0;cur=null;C=null;if(ctx()){C.resume().catch(()=>{});MU.playing=null;play(want())}return} /* decoded tracks are reused */
  if(C.state!=='running')C.resume().catch(()=>{})});
let hooked=null;const hook=safe(()=>{if(C&&hooked!==C){hooked=C;C.addEventListener('statechange',safe(()=>{if(C&&C.state!=='running')setTimeout(wake,50)}))}});
document.addEventListener('visibilitychange',safe(()=>{if(!document.hidden)wake()}));addEventListener('focus',safe(()=>wake()));
try{if(navigator.mediaDevices&&navigator.mediaDevices.addEventListener)navigator.mediaDevices.addEventListener('devicechange',safe(()=>setTimeout(wake,300)))}catch(e){}
setInterval(safe(()=>{hook();if(C&&C.state!=='running')wake()}),2000);
MU.state=()=>C?C.state:'none';MU.wake=wake;MU.ctx=()=>C;
/* switch engines at runtime (tests, sound checks): 'tracks' | 'synth'; remembered in settings */
MU.setMode=safe(m=>{m=m==='synth'||!TR?'synth':'tracks';ST.mode=m==='synth'?'synth':undefined;save();if(m===MODE)return;MODE=m;route();
  if(cur){cur.fade();cur=null}MU.playing=null;if(m==='tracks')preload();play(want())});

/* ---------- controls ---------- */
const setOn=safe(v=>{ST.user=true;ST.on=!!v;MU.on=ST.on;save();if(ST.on){clearTimeout(offT);start();play(want())}else{stopAll();sleepCtx()}sync()});
const setV=safe(v=>{ST.vol=Math.max(0,Math.min(1,v));MU.vol=ST.vol;save();setVol();sync()});
let sync=()=>{};
const ui=safe(()=>{const row=$('fx-snd-music'),p=row||$('fx-gpanel'); /* row: the Music row of the gear's Sound section */
  if(p){const w=document.createElement('div');w.className='mu-ctl';
    w.innerHTML=(row?'':'<h3 style="margin-top:12px">Music</h3>')+'<label class="fx-chk"><input type="checkbox" id="mu-on"> <span>Background music<small>Original game-show score played on recorded instruments; ducks under the host</small></span></label>'+
      (TR?'<p class="mu-credit" style="font-size:11px;opacity:.7;margin:4px 0 8px">Instrument samples: VS Chamber Orchestra CE and Versilian Community Sample Library (Versilian Studios), D. Smolken double bass, jRhodes3d by Jeff Learman.</p>':'')+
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
