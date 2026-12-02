/* The Grand Quiz - house-band score, version 2 (WebAudio synthesis only, no samples, no files).
   Every melody, riff, progression and arrangement here was written for this game. The style is
   inspired by American TV game-show house bands (1960s swing orchestra, 1970s studio funk); no
   existing theme is quoted.
   Drop-in replacement for the first score: same window.__music object, same cue names
   (menu, bed, think, finale, winner), same settings key 'grandquiz-music', same gq:* events.
   New: two menu themes (theme:'funk'|'swing'), swing timing, a band of instruments, one-shot
   stings (open, button, bumper), a melody bus that goes silent under the host while the rhythm
   section keeps playing quietly, gq:cue / gq:beat events for the lights, audio recovery after
   sleep or a tab switch, and an offline render (window.__music.render) for level checks.
   Set window.GQ_MUSIC_MANUAL=true before this script to drive it by hand (sound-check pages). */
(()=>{'use strict';
const VERSION='2.0.0',K='grandquiz-music',MANUAL=!!window.GQ_MUSIC_MANUAL;
const safe=f=>function(...a){try{return f.apply(this,a)}catch(e){MU.errors++;MU.lastError=String(e&&e.message||e)}};
const ST=Object.assign({on:true,vol:.35,theme:'funk'},(()=>{try{return JSON.parse(localStorage.getItem(K)||'{}')||{}}catch(e){return{}}})());
if(ST.theme!=='swing')ST.theme='funk';ST.vol=Math.max(0,Math.min(1,+ST.vol||0));
const save=()=>{try{localStorage.setItem(K,JSON.stringify({on:!!ST.on,vol:+ST.vol,user:!!ST.user,theme:ST.theme}))}catch(e){}};
const gameSfx=()=>{try{const f=JSON.parse(localStorage.getItem('grandquiz-v1-set')||'null');return !f||!('sfx' in f)||!!f.sfx}catch(e){return true}};
if(!ST.user&&!MANUAL)ST.on=gameSfx();
const MU=window.__music={version:VERSION,cue:'none',on:!!ST.on,vol:+ST.vol,theme:ST.theme,started:false,playing:null,bpm:0,errors:0,lastError:''};
const $=id=>document.getElementById(id);
const mf=n=>440*Math.pow(2,(n-69)/12);
const QL={maj:[0,4,7],m:[0,3,7],'6':[0,4,7,9],m6:[0,3,7,9],'7':[0,4,7,10],m7:[0,3,7,10],maj7:[0,4,7,11],'9':[0,4,10,14],'69':[0,4,7,9,14],sus:[0,5,7,10],dim:[0,3,6,9]};
/* close voicing of a chord with every tone folded into [lo, lo+12) */
const vo=(r,q,lo=58)=>QL[q].map(i=>{let n=r+i;while(n<lo)n+=12;while(n>=lo+12)n-=12;return n}).sort((a,b)=>a-b);
const fold=(n,lo)=>{while(n<lo)n+=12;while(n>=lo+12)n-=12;return n};

/* ---------- audio graph (one per context; the live one, or an offline one for renders) ---------- */
let C=null,NB=null,LIVE=null;
function graph(ctx){const g={C:ctx};
  const comp=ctx.createDynamicsCompressor();comp.threshold.value=-16;comp.knee.value=10;comp.ratio.value=3;comp.attack.value=.005;comp.release.value=.22;
  g.MEL=ctx.createGain();g.RHY=ctx.createGain();g.STG=ctx.createGain();g.SUM=ctx.createGain();
  g.EQ=ctx.createBiquadFilter();g.EQ.type='peaking';g.EQ.frequency.value=1800;g.EQ.Q.value=.8;g.EQ.gain.value=0;
  g.DIP=ctx.createGain();g.OUT=ctx.createGain();
  g.MEL.connect(g.SUM);g.RHY.connect(g.SUM);g.STG.connect(g.SUM);
  g.SUM.connect(g.EQ).connect(g.DIP).connect(g.OUT).connect(comp).connect(ctx.destination);
  g.comp=comp;const b=ctx.createBuffer(1,ctx.sampleRate*2|0,ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;g.NB=b;return g}
const bind=g=>{C=g.C;NB=g.NB};
function live(){if(LIVE)return LIVE;const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;const ctx=new A();
  /* the effects layer patches createOscillator on every context to re-voice game beeps; take ours back */
  try{if(Object.prototype.hasOwnProperty.call(ctx,'createOscillator'))delete ctx.createOscillator}catch(e){}
  LIVE=graph(ctx);const an=ctx.createAnalyser();an.fftSize=2048;LIVE.comp.connect(an);const buf=new Float32Array(an.fftSize);
  MU.rms=()=>{an.getFloatTimeDomainData(buf);let q=0;for(let i=0;i<buf.length;i++)q+=buf[i]*buf[i];return Math.sqrt(q/buf.length)};
  MU.clock=()=>ctx.currentTime;MU.patched=Object.prototype.hasOwnProperty.call(ctx,'createOscillator');
  ctx.addEventListener&&ctx.addEventListener('statechange',wake);setVol();duck();return LIVE}
const setVol=safe(()=>{if(LIVE)LIVE.OUT.gain.setTargetAtTime(Math.max(0,Math.min(1,+ST.vol||0))*.8,LIVE.C.currentTime,.05)});

/* ---------- instruments (all synthesized) ---------- */
function adsr(p,t,peak,a,d,s,dur,r){const h=Math.max(t+a+d,t+dur);p.setValueAtTime(0,t);p.linearRampToValueAtTime(peak,t+a);p.linearRampToValueAtTime(peak*s,t+a+d);p.setValueAtTime(peak*s,h);p.linearRampToValueAtTime(0,h+r);return h+r}
function osc(type,f,t,end,dest,det){const o=C.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);if(det)o.detune.value=det;o.connect(dest);o.start(t);o.stop(end+.03);return o}
function noise(t,end,dest){const s=C.createBufferSource();s.buffer=NB;s.loop=true;s.connect(dest);s.start(t,Math.random());s.stop(end+.03);return s}
function filt(type,f,q,dest){const x=C.createBiquadFilter();x.type=type;x.frequency.value=f;x.Q.value=q||.7;x.connect(dest);return x}
function gn(dest,v){const g=C.createGain();g.gain.value=v==null?0:v;g.connect(dest);return g}
const I={
  /* horn section: two detuned saws a voice through one opening filter; optional scoop, shake (lip trill) and fall */
  brass(ns,t,d,g,D,o){o=o||{};const f=filt('lowpass',600,2.4,D),a=gn(f);
    f.frequency.setValueAtTime(520,t);f.frequency.linearRampToValueAtTime(o.dark?1700:3300,t+.04);f.frequency.linearRampToValueAtTime(o.dark?900:1500,t+.3);
    const end=adsr(a.gain,t,g/Math.sqrt(ns.length),.014,.07,.78,d,o.fall?.02:.07);let lg=null;
    if(o.shake&&d>.3){const l=C.createOscillator();l.type='square';l.frequency.value=11;lg=C.createGain();lg.gain.setValueAtTime(0,t);lg.gain.setValueAtTime(140,t+d*.35);l.connect(lg);l.start(t);l.stop(end+.03)}
    ns.forEach((n,i)=>{const t0=t+i*.008,fr=mf(n);(ns.length>2?[i%2?8:-7]:[-7,8]).forEach(dt=>{const os=osc('sawtooth',fr,t0,end,a,dt);
      if(!o.noscoop){os.frequency.setValueAtTime(fr*.975,t0);os.frequency.linearRampToValueAtTime(fr,t0+.045)}
      if(lg)lg.connect(os.detune);
      if(o.fall){const tf=t+d*.55;os.frequency.setValueAtTime(fr,tf);os.frequency.exponentialRampToValueAtTime(fr*.5,end)}})});
    if(o.fall){a.gain.cancelScheduledValues(t+d*.55);a.gain.setValueAtTime(g/Math.sqrt(ns.length)*.78,t+d*.55);a.gain.linearRampToValueAtTime(0,end)}},
  /* slow crescendo for low brass */
  swell(ns,t,d,g,D){const f=filt('lowpass',300,1.2,D),a=gn(f);f.frequency.setValueAtTime(300,t);f.frequency.linearRampToValueAtTime(1500,t+d*.9);
    a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(g/Math.sqrt(ns.length),t+d*.85);a.gain.linearRampToValueAtTime(0,t+d);
    ns.forEach(n=>{osc('sawtooth',mf(n),t,t+d,a,-6);osc('sawtooth',mf(n),t,t+d,a,6)})},
  bass(n,t,d,g,D,pop){const f=filt('lowpass',380,1.1,D),a=gn(f);f.frequency.setValueAtTime(pop?1400:900,t);f.frequency.linearRampToValueAtTime(380,t+.14);
    const end=adsr(a.gain,t,g,.006,.05,.7,d,.05),fr=mf(n);osc('sawtooth',fr,t,end,a);const s=gn(a,.9);osc('sine',fr,t,end,s);const h=gn(a,.22);osc('triangle',fr*2,t,end,h)},
  organ(ns,t,d,g,D){const tr=gn(D,1),l=C.createOscillator(),lg=C.createGain();l.frequency.value=6;lg.gain.value=.22;l.connect(lg).connect(tr.gain);const a=gn(tr);
    const end=adsr(a.gain,t,g/Math.sqrt(ns.length),.012,.05,.9,d,.06);l.start(t);l.stop(end+.03);
    ns.forEach(n=>{const fr=mf(n);osc('sine',fr,t,end,a);const b=gn(a,.5);osc('triangle',fr*2,t,end,b)})},
  clav(ns,t,g,D,len){const f=filt('bandpass',1300,3,D),a=gn(f);const end=adsr(a.gain,t,g,.003,len||.09,.0,0,.03);ns.forEach(n=>{osc('square',mf(n),t,end,a)})},
  vibes(n,t,g,D,len){len=len||1;const a=gn(D);a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(g,t+.004);a.gain.setTargetAtTime(0,t+.02,len/3.5);const end=t+len*1.4;
    osc('sine',mf(n),t,end,a);const b=gn(D);b.gain.setValueAtTime(g*.3,t);b.gain.setTargetAtTime(0,t,.05);osc('sine',mf(n)*4,t,t+.3,b)},
  flute(n,t,d,g,D,breath){const a=gn(D),fr=mf(n);const end=adsr(a.gain,t,g,.05,.05,.85,d,.08);const o=osc('sine',fr,t,end,a);const h=gn(a,.18);osc('triangle',fr*2,t,end,h);
    if(d>.35){const l=C.createOscillator(),lg=C.createGain();l.frequency.value=5.2;lg.gain.setValueAtTime(0,t);lg.gain.linearRampToValueAtTime(10,t+.35);l.connect(lg).connect(o.detune);l.start(t);l.stop(end+.03)}
    if(breath){const bf=filt('bandpass',fr*2,7,a),bg=gn(bf,.5);noise(t,end,bg)}},
  wah(t,g,D){const f=filt('bandpass',600,4,D),a=gn(f);f.frequency.setValueAtTime(600,t);f.frequency.exponentialRampToValueAtTime(1900,t+.05);const end=adsr(a.gain,t,g,.002,.05,0,0,.02);noise(t,end,a)},
  bell(n,t,g,D){const fr=mf(n);[[1,1,.9],[2.76,.35,.35],[5.4,.18,.18]].forEach(([m,v,len])=>{const a=gn(D);a.gain.setValueAtTime(g*v,t);a.gain.setTargetAtTime(0,t+.005,len/3);osc('sine',fr*m,t,t+len*1.5,a)})},
  strings(ns,t,d,g,D){const f=filt('lowpass',1800,.8,D),tr=gn(f,.6),l=C.createOscillator(),lg=C.createGain();l.frequency.value=14;lg.gain.value=.4;l.connect(lg).connect(tr.gain);const a=gn(tr);
    const end=adsr(a.gain,t,g/Math.sqrt(ns.length),.12,.1,.9,d,.15);l.start(t);l.stop(end+.03);ns.forEach(n=>{osc('sawtooth',mf(n),t,end,a,-9);osc('sawtooth',mf(n),t,end,a,9)})},
  kick(t,g,D){const a=gn(D);const o=osc('sine',150,t,t+.3,a);o.frequency.exponentialRampToValueAtTime(44,t+.11);a.gain.setValueAtTime(g,t);a.gain.setTargetAtTime(0,t+.02,.06)},
  snare(t,g,D){const f=filt('bandpass',1900,.8,D),a=gn(f);a.gain.setValueAtTime(g,t);a.gain.setTargetAtTime(0,t+.005,.045);noise(t,t+.2,a);const b=gn(D);b.gain.setValueAtTime(g*.5,t);b.gain.setTargetAtTime(0,t,.025);osc('triangle',196,t,t+.12,b)},
  rim(t,g,D){const a=gn(D);a.gain.setValueAtTime(g,t);a.gain.setTargetAtTime(0,t,.012);osc('triangle',820,t,t+.08,a);const f=filt('highpass',3000,.7,D),b=gn(f);b.gain.setValueAtTime(g*.5,t);b.gain.setTargetAtTime(0,t,.01);noise(t,t+.06,b)},
  brush(t,g,D,long){const f=filt('bandpass',2600,.5,D),a=gn(f);a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(g,t+(long?.06:.015));a.gain.setTargetAtTime(0,t+(long?.08:.02),long?.07:.035);noise(t,t+.4,a)},
  hat(t,g,D,open){const f=filt('highpass',7200,.7,D),a=gn(f);a.gain.setValueAtTime(g,t);a.gain.setTargetAtTime(0,t+.002,open?.07:.012);noise(t,t+(open?.4:.1),a)},
  ride(t,g,D){const f=filt('highpass',6000,.6,D),a=gn(f);a.gain.setValueAtTime(g,t);a.gain.setTargetAtTime(0,t+.003,.09);noise(t,t+.5,a);const b=gn(D);b.gain.setValueAtTime(g*.25,t);b.gain.setTargetAtTime(0,t,.05);osc('sine',5200,t,t+.2,b)},
  cym(t,g,D,choke){const f=filt('highpass',4600,.5,D),a=gn(f);a.gain.setValueAtTime(g,t);a.gain.setTargetAtTime(0,t+.01,choke?.09:.5);noise(t,t+(choke?.5:2.4),a)},
  tom(n,t,g,D){const a=gn(D),fr=mf(n);const o=osc('sine',fr*1.25,t,t+.4,a);o.frequency.exponentialRampToValueAtTime(fr,t+.07);a.gain.setValueAtTime(g,t);a.gain.setTargetAtTime(0,t+.01,.09)},
  timp(n,t,g,D){const a=gn(D),fr=mf(n);const o=osc('sine',fr*1.04,t,t+1.2,a);o.frequency.exponentialRampToValueAtTime(fr,t+.08);a.gain.setValueAtTime(g,t);a.gain.setTargetAtTime(0,t+.02,.28);
    const h=gn(a,.3);osc('triangle',fr*1.5,t,t+.6,h);const f=filt('lowpass',320,1,D),b=gn(f);b.gain.setValueAtTime(g*.5,t);b.gain.setTargetAtTime(0,t,.03);noise(t,t+.2,b)},
  wood(f,t,g,D){const bp=filt('bandpass',f,6,D),a=gn(bp);a.gain.setValueAtTime(g*2.2,t);a.gain.setTargetAtTime(0,t,.018);osc('triangle',f,t,t+.12,a);osc('sine',f*1.5,t,t+.08,a)}
};
/* melody voice: one trumpet-like brass line with a flute an octave up */
function lead(n,t,d,g,D,o){I.brass([n],t,d,g,D,o);I.flute(n+12,t,d,g*.55,D)}
/* chord for a bar that may hold two chords: [[root,q],[root,q]] splits at the half bar */
const chAt=(c,s,grid)=>Array.isArray(c[0])?c[s<grid/2?0:1]:c;
/* walking bass, one note a beat: root, a chord tone, the fifth, then a half-step approach to the next root */
function walk(c,nextRoot,beat,lo){const two=Array.isArray(c[0]),cur=two?c[beat<2?0:1]:c,r=fold(cur[0],lo),q=QL[cur[1]],nx=fold(nextRoot,lo);
  if(two){if(beat===0||beat===2)return r;const tgt=beat===1?fold(c[1][0],lo):nx;return tgt+(tgt>r?-1:1)}
  return beat===0?r:beat===1?r+q[1]:beat===2?r+(q[2]||7):nx+(nx>r+7?-1:nx<r?1:(nx===r?-2:-1))}
const rootOf=c=>Array.isArray(c[0])?c[0][0]:c[0];

/* ---------- compositions (all original) ---------- */
/* MENU, theme "funk": 132 bpm straight sixteenths, A flat Mixolydian, form A A B A plus a two-bar break (34 bars).
   The tune is a call from trumpet and flute in octaves, answered by section stabs; the bridge hands it to flute and vibes. */
const FA=[[68,'7'],[68,'7'],[73,'7'],[73,'7'],[68,'7'],[68,'7'],[[66,'maj'],[73,'maj']],[68,'9']];
const FB=[[65,'m7'],[70,'7'],[63,'m7'],[68,'7'],[61,'maj7'],[61,'m7'],[70,'m7'],[63,'7']];
const FMEL=[[[0,2,75],[3,1,77],[4,2,80],[7,1,77],[8,3,75],[12,2,72],[14,2,70]],
  [[0,6,68],[12,1,70],[13,1,72],[14,2,75]],
  [[0,2,77],[3,1,80],[4,2,83],[7,1,80],[8,3,77],[12,2,73],[14,2,75]],
  [[0,6,77],[12,1,75],[13,1,73],[14,2,72]],
  [[0,2,75],[3,1,77],[4,2,80],[7,1,82],[8,2,84],[11,1,82],[12,4,80]],
  [[2,2,78],[4,2,77],[7,1,75],[8,6,72]],
  [[0,2,82],[3,1,78],[4,4,73],[8,2,80],[11,1,77],[12,4,73]],
  []];
const FBRIDGE=[[[0,6,84],[8,4,80],[12,4,77]],[[0,8,86],[10,2,84],[12,4,82]],[[0,6,82],[8,4,78],[12,4,75]],[[0,8,84],[10,2,82],[12,4,80]],
  [[0,6,80],[8,4,77],[12,4,73]],[[0,8,76],[10,2,73],[12,4,71]],[[0,4,73],[4,4,77],[8,4,80],[12,4,85]],[[0,10,87]]];
function funkStep(x){const {b,s,t,sd,M,R,pass}=x,tr=pass%2?2:0;
  const sec=b<16?'A':b<24?'B':b<32?'A':'X',i=b<16?b%8:b<24?b-16:b<32?b-24:b-32;
  const raw=sec==='B'?FB[i]:sec==='X'?[63,'7']:FA[i],c=chAt(raw,s,16),root=c[0]+tr,q=c[1];
  const nraw=b===33?FA[0]:sec==='B'?(i<7?FB[i+1]:FA[0]):sec==='A'?(i<7?FA[i+1]:(b===15?FB[0]:b===31?[63,'7']:FA[0])):[63,'7'];
  const r=fold(root,32),nr=fold(rootOf(nraw)+tr+(b===33?(pass%2?-2:2):0),32);
  if(sec==='X'){ /* break: band hit, drums alone, then toms down and a horn rip back up to the top */
    if(i===0){if(s===0){I.brass(vo(root,'9',60),t,sd*1.6,.2,M);I.bass(r,t,sd*2,.5,R,1);I.kick(t,.6,R);I.cym(t,.1,R,1)}
      if(s===4||s===12)I.snare(t,.3,R);if(s===7||s===10)I.kick(t,.45,R);I.hat(t,s%2?.025:.05,R);if(s===14)I.hat(t,.06,R,1)}
    else{if(s<8)I.tom([55,55,50,50,45,45,41,41][s],t,.35,R);if(s%4===0)I.kick(t,.5,R);
      if(s>=8&&s%2===0){const k=(s-8)/2;I.brass(vo(root-3+k+(pass%2?-2:2)*(k/3),'7',60).map(Math.round),t,sd*1.7,.16+.02*k,M,{noscoop:1})}
      if(s>=12)I.snare(t,.14+.05*(s-12),R)}
    return}
  /* rhythm section */
  const bp={0:r,3:r,6:r+12,8:r,10:r+10,11:r+12,14:r+7};if(s in bp)I.bass(bp[s],t,sd*(s===0?2.4:1.3),.46,R,s===6||s===11);if(s===15)I.bass(nr+(nr>r?-1:1),t,sd*.9,.4,R);
  if(sec==='A'){if(s===0||s===7||s===10)I.kick(t,.55,R);if(s===4||s===12)I.snare(t,.32,R);if(s===9||s===15)I.snare(t,.07,R);
    if(s===14)I.hat(t,.06,R,1);else if(s!==15)I.hat(t,s%2?.022:.045,R);
    if([2,3,6,10,11,14].includes(s)){const v=vo(root,q,62);I.clav([v[s%2?1:0],v[v.length-1]],t,.1,M)}
    if(s===6||s===14)I.wah(t,.09,M);
    if(b%8===0&&s===0)I.cym(t,b===0?.11:.07,R)}
  else{ /* bridge: lighter kit, organ pad and vibes */
    if(s===0||s===10)I.kick(t,.4,R);if(s===4||s===12)I.rim(t,.2,R);if(s%2===0)I.ride(t,s%4?.03:.045,R);
    if(s===0)I.organ(vo(root,q,56),t,sd*15,.11,R);
    if(s%2===0){const v=vo(root,q,68);I.vibes(v[(s/2)%v.length],t,.05,R,.5)}
    if(i===7){if(s===0)I.swell(vo(root,'7',53),t,sd*16,.2,M);if(s>=8)I.snare(t,.06+.03*(s-8),R)}}
  /* tune */
  if(sec==='A'){FMEL[i].forEach(([st,d,n])=>{if(st===s)lead(n+tr,t,sd*d*.92,.13,M,d>=6?{fall:1}:null)});
    if((i===1||i===3)&&(s===8||s===10))I.brass(vo(root,q,60),t,sd*1.2,.15,M);
    if(i===5&&s===14)I.brass(vo(root,q,60),t,sd*1.4,.13,M);
    if(i===7){ /* three hits and a held shake */
      if(s===0||s===3||s===6){I.brass(vo(root,'9',62),t,sd*1.6,.2,M);lead(80+tr,t,sd*1.6,.1,M)}
      if(s===8){I.brass(vo(root,'9',62),t,sd*7,.2,M,{shake:1,fall:1});lead(84+tr,t,sd*7,.11,M,{shake:1,fall:1})}}}
  else FBRIDGE[i].forEach(([st,d,n])=>{if(st===s)I.flute(n+tr,t,sd*d*.95,.1,M,1)})}

/* MENU, theme "swing": 138 bpm swing (triplet grid), F major, 16 bars. Trumpet-and-flute tune over a walking bass,
   ride cymbal, a soft saxophone-style pad and vibraphone answers. */
const SCH=[[65,'6'],[62,'7'],[67,'m7'],[60,'7'],[65,'6'],[65,'7'],[[70,'6'],[71,'dim']],[[65,'6'],[60,'7']],
  [65,'6'],[62,'7'],[67,'m7'],[60,'7'],[[69,'m7'],[62,'7']],[[67,'m7'],[60,'7']],[[65,'6'],[70,'6']],[65,'6']];
const SMEL=[[[0,2,72],[2,1,74],[3,3,77],[8,1,74],[9,3,72]],[[0,2,69],[2,1,72],[3,5,78],[9,2,74],[11,1,72]],
  [[0,2,70],[2,1,74],[3,3,79],[8,1,77],[9,3,74]],[[0,5,76],[6,2,72],[8,1,70],[9,3,67]],
  [[0,2,72],[2,1,74],[3,3,77],[8,1,79],[9,3,81]],[[0,5,75],[6,2,77],[8,1,75],[9,3,72]],
  [[0,2,74],[2,1,77],[3,3,82],[6,2,80],[8,1,77],[9,3,74]],[[0,3,72],[3,3,69],[6,5,67]],
  null,null,null,null,
  [[0,2,76],[2,1,79],[3,3,84],[6,2,81],[8,1,78],[9,3,74]],[[0,2,74],[2,1,77],[3,3,82],[6,2,79],[8,1,76],[9,3,72]],
  [[0,3,77],[3,3,81],[6,3,79],[9,3,74]],[]];
function swingKit(x,hot){const {b,s,t,R}=x; /* ride pattern, hi-hat on two and four, feathered kick */
  if(s%3===0||s===5||s===11)I.ride(t,s%6===0?.06:.045,R);if(s===3||s===9)I.hat(t,.05,R);
  if(s===0||s===6)I.kick(t,hot?.4:.22,R);if(hot&&(s===3||s===9))I.snare(t,.22,R);}
function swingStep(x){const {b,s,t,sd,M,R,pass}=x,tr=pass%2?1:0,raw=SCH[b],c=chAt(raw,s,12),root=c[0]+tr,q=c[1];
  swingKit(x,false);
  if(s%3===0)I.bass(walk(raw,rootOf(SCH[(b+1)%16]),s/3,29)+tr,t,sd*2.6,.44,R);
  if(s===0||(Array.isArray(raw[0])&&s===6))I.brass(vo(root,q,50),t,sd*(Array.isArray(raw[0])?5.5:11.5),.08,R,{dark:1,noscoop:1});
  const m=SMEL[b]||SMEL[b-8];m.forEach(([st,d,n])=>{if(st===s)lead(n+tr,t,sd*d*.9,.13,M,d>=5?{shake:b%4===1}:null)});
  if((b===3||b===11)&&s>=6&&s%2===0){const v=vo(root,q,70);I.vibes(v[(s/2)%v.length],t,.07,R,.6)}
  if(b===7){if(s===8||s===10||s===11)I.snare(t,.14+.03*(s-8),R);if(s===9)I.tom(48,t,.3,R)}
  if(b===15){if(s===0||s===2)I.brass(vo(root,'69',62),t,sd*.9,.2,M);if(s===3){I.brass(vo(root,'69',62),t,sd*6,.2,M,{shake:1,fall:1});lead(84+tr,t,sd*6,.1,M,{shake:1,fall:1});I.cym(t,.08,R)}
    if(s>=9)I.tom([50,45,41][s-9],t,.32,R)}
  if(b===0&&s===0)I.cym(t,.09,R)}

/* BED (board play): 108 bpm swing, E flat, 16 bars. A lounge combo: walking bass, brushes, ride, vibraphone on the
   off-beats, a quiet organ, and a flute fill at the end of each eight bars. No tune, so it sits under the host. */
const BCH=[[63,'maj7'],[60,'m7'],[65,'m7'],[58,'7'],[67,'m7'],[60,'7'],[65,'m7'],[58,'7'],
  [63,'maj7'],[63,'7'],[68,'maj7'],[68,'m6'],[[67,'m7'],[60,'7']],[[65,'m7'],[58,'7']],[[63,'6'],[60,'m7']],[[65,'m7'],[58,'7']]];
const BFILL={7:[[3,2,77],[5,1,80],[6,2,82],[8,1,80],[9,3,77]],15:[[0,2,79],[2,1,77],[3,3,74],[6,2,72],[8,1,70],[9,3,67]]};
function bedStep(x){const {b,s,t,sd,M,R}=x,raw=BCH[b],c=chAt(raw,s,12),root=c[0],q=c[1];
  if(s%3===0)I.bass(walk(raw,rootOf(BCH[(b+1)%16]),s/3,29),t,sd*2.7,.4,R);
  if(s%3===0)I.brush(t,s===3||s===9?.1:.05,R,s===0||s===6);if(s%3===0||s===5||s===11)I.ride(t,.022,R);if(s===0)I.kick(t,.16,R);
  const hits=b%2?[5,11]:[2,8];if(hits.includes(s)){const v=vo(root,q,63);[v[1],v[v.length-1],v[0]+12].forEach(n=>I.vibes(n,t,.045,R,.7))}
  if(s===0&&b%2===0)I.organ(vo(root,q,51).slice(0,3),t,sd*23,.05,R);
  if(BFILL[b])BFILL[b].forEach(([st,d,n])=>{if(st===s)I.flute(n,t,sd*d*.9,.075,M,1)})}

/* THINK (question open): 120 bpm straight, so beats fall on the seconds. D Dorian, 8 bars. A two-pitch woodblock clock,
   a plucked bass figure, off-beat clavinet and a held vibraphone. No tune. In the last five seconds of a timed
   question the woodblocks double up and a timpani roll grows. */
const TCH=[[62,'m7'],[62,'m7'],[67,'7'],[67,'7'],[62,'m7'],[62,'m7'],[70,'maj7'],[69,'sus']];
const urg=()=>{try{const s=window.__poly&&window.__poly.S,q=s&&s.q;return q&&q.timer>0&&q.timer<=5&&!q.shown?q.timer:(MU.urgency||0)}catch(e){return MU.urgency||0}};
function thinkStep(x){const {b,s,t,sd,M,R,off}=x,[root,q]=TCH[b],r=fold(root,36),third=QL[q][1];
  if(s===0||s===8)I.wood(1250,t,.085,R);if(s===4||s===12)I.wood(930,t,.07,R);
  const bp={0:r,3:r,6:r+7,8:r+third,10:r+5,12:r+7,14:r+10};if(s in bp)I.bass(bp[s],t,sd*1.1,.3,R,1);
  if(s===2||s===10){const v=vo(root,q,62);I.clav([v[1],v[v.length-1]],t,.07,M,.07)}
  if(s===0&&b%2===0){const v=vo(root,q,67);I.vibes(v[0],t,.05,R,2.4);I.vibes(v[2],t,.045,R,2.4)}
  if(b===7&&s>=8&&s%2===0)I.vibes([76,81,86,88][(s-8)/2],t,.045,R,.6);
  if(s===0||s===10)I.kick(t,.16,R);if(s%4===2)I.hat(t,.016,R);
  const u=off?0:urg();if(u){if(s%2)I.wood(1250+(6-u)*120,t,.06,R);I.timp(38,t,.05+.03*(6-u),R)}}

/* FINALE (winning-seal attempt, wager): 96 bpm straight, C minor, roots rising by minor thirds, 8 bars.
   Timpani figure, low-brass swells, tremolo strings, a bell on each downbeat, a press roll in bar 8 and one beat of silence. */
const FIN=[48,48,51,51,54,54,57,57];
function finaleStep(x){const {b,s,t,sd,M,R}=x,root=FIN[b],last=b===7;
  if(!(last&&s>=12)){const tp={0:root-12,6:root-12,8:root-5,14:root-12};if(s in tp)I.timp(tp[s],t,s===0?.42:.26,R)}
  if(s===0&&b%2===0){I.strings([root+12,root+15,root+19],t,sd*(b===6?27:31),.1,R);I.swell([root,root+7],t,sd*(b===6?26:30),.16,M)}
  if(s===0)I.bell(root+31,t,.06,R);if(s===8&&b%2)I.bell(root+27,t,.04,R);
  if(last&&s<12)I.snare(t,.04+.022*s,R);
  if(b===6&&(s===8||s===12))I.brass(vo(root,'m',58),t,sd*2.5,.12+.02*(s/4),M,{dark:1})}

/* WINNER: 152 bpm swing. A four-bar fanfare once, then a 16-bar shout chorus in B flat that lifts to C on alternate passes.
   Its own tune (it shares only the rhythm of the menu's opening call). */
const WCH=[[58,'6'],[58,'6'],[63,'7'],[63,'7'],[58,'6'],[55,'7'],[60,'m7'],[65,'7'],
  [58,'6'],[58,'7'],[63,'6'],[64,'dim'],[[58,'6'],[55,'7']],[[60,'m7'],[65,'7']],[[58,'6'],[63,'6']],[[58,'6'],[65,'7']]];
const WMEL=[[[0,1,77],[2,1,79],[3,2,82],[6,1,79],[8,1,82],[9,3,86]],[[0,6,82,1]],
  [[0,1,79],[2,1,82],[3,2,85],[6,1,82],[8,1,85],[9,3,87]],[[0,6,85,1]],
  [[0,1,77],[2,1,79],[3,2,82],[6,1,79],[8,1,82],[9,3,86]],[[0,3,86],[3,3,83],[6,3,79],[9,3,77]],
  [[0,1,75],[2,1,79],[3,5,82],[9,3,79]],[[0,3,81],[3,3,77],[6,5,75]],
  [[0,1,77],[2,1,79],[3,2,82],[6,1,79],[8,1,82],[9,3,86]],[[0,6,80,1]],
  [[0,1,79],[2,1,82],[3,2,84],[6,1,82],[8,1,84],[9,3,87]],[[0,6,85,1]],
  [[0,2,86],[2,1,82],[3,3,77],[6,2,83],[8,1,79],[9,3,74]],[[0,2,82],[2,1,79],[3,3,75],[6,2,81],[8,1,77],[9,3,72]],
  [[0,3,74],[3,3,77],[6,3,79],[9,3,82]],[[0,1,86],[2,1,86],[3,5,86,1]]];
const WFAN=[[[0,2,70],[2,1,74],[3,3,77],[6,2,82],[8,1,82],[9,3,86]],null,[[0,2,84],[2,1,82],[3,3,80],[6,2,82],[8,1,84],[9,3,87]],null];
function winnerStep(x){const {b,s,t,sd,pass,intro}=x;let {M,R}=x;
  /* the four-bar fanfare plays on the stinger path (x.S), not the melody bus that goes silent under the host */
  if(intro){M=R=x.S||x.M;if(WFAN[b])WFAN[b].forEach(([st,d,n])=>{if(st===s){lead(n,t,sd*d*.9,.15,M);I.brass([n-12],t,sd*d*.9,.1,M)}});
    if(b===0){if(s===0){I.cym(t,.12,R);I.timp(34,t,.45,R)}if(s===6)I.timp(41,t,.3,R)}
    if(b===1&&s===0){I.brass(vo(58,'69',60),t,sd*9,.24,M,{shake:1});lead(89,t,sd*9,.08,M,{shake:1});I.timp(34,t,.5,R);I.kick(t,.6,R);I.cym(t,.14,R);I.bass(34,t,sd*9,.5,R)}
    if(b===2&&(s===0||s===6))I.timp(s?39:32,t,.35,R);
    if(b===3){if(s===0){I.brass(vo(65,'7',60),t,sd*8.5,.22,M);I.bass(29,t,sd*8,.5,R);I.timp(29,t,.45,R)}if(s<9)I.snare(t,.05+.03*s,R);else I.tom([50,45,41][s-9],t,.36,R)}
    return}
  const tr=pass%2?2:0,raw=WCH[b],c=chAt(raw,s,12),root=c[0]+tr,q=c[1];
  swingKit(x,true);if(b%8===0&&s===0)I.cym(t,.12,R);
  if(s%3===0)I.bass(walk(raw,rootOf(WCH[(b+1)%16])+(b===15?(pass%2?-2:2):0),s/3,29)+tr,t,sd*2.6,.46,R);
  WMEL[b].forEach(([st,d,n,sh])=>{if(st===s){lead(n+tr,t,sd*d*.9,.14,M,sh?{shake:1}:null);if(d>=3)I.bell(n+tr,t,.035,R)}});
  if([1,3,9,11].includes(b)&&(s===6||s===8))I.brass(vo(root,q,58),t,sd*1.1,.17,M);
  if([0,2,4,8,10].includes(b)&&s===0)I.brass(vo(root,q,53),t,sd*5,.07,R,{dark:1,noscoop:1});
  if((b===7||b===15)&&s>=9)I.tom([52,47,43][s-9],t,.34,R);if(b===15&&s>=6&&s<9)I.snare(t,.2,R)}

const CUES={
  menu:{get bpm(){return ST.theme==='swing'?138:132},get swing(){return ST.theme==='swing'},get len(){return ST.theme==='swing'?16:34},gain:.8,get step(){return ST.theme==='swing'?swingStep:funkStep}},
  bed:{bpm:108,swing:true,len:16,gain:.46,step:bedStep},
  think:{bpm:120,swing:false,len:8,gain:.62,step:thinkStep},
  finale:{bpm:96,swing:false,len:8,gain:.95,step:finaleStep},
  winner:{bpm:152,swing:true,len:16,intro:4,gain:.88,step:winnerStep}};

/* ---------- one-shot stings ---------- */
const SHOTS={
  /* show open and button take their tempo from the current menu theme (funk 132, swing 138) */
  /* show open: roll, crash, and the band rips into a held chord that shakes and falls */
  open(t,D){const sd=60/CUES.menu.bpm/4;for(let k=0;k<8;k++)I.snare(t+k*sd,.06+.035*k,D);const h=t+8*sd,sw=ST.theme==='swing',r=sw?65:68;
    I.cym(h,.16,D);I.kick(h,.65,D);I.timp(fold(r,32),h,.5,D);I.bass(fold(r,32),h,sd*10,.5,D,1);
    I.brass(vo(r,'69',60),h,sd*11,.26,D,{shake:1,fall:1});lead(r+19,h,sd*11,.1,D,{shake:1,fall:1});
    vo(r,'69',72).forEach((n,k)=>I.bell(n,h+k*sd*1.5,.05,D));return 8*sd+sd*13},
  /* button ending: stab, stab, fall */
  button(t,D){const sd=60/CUES.menu.bpm/4,sw=ST.theme==='swing',r=sw?65:68;[0,3].forEach(k=>{I.brass(vo(r,'9',62),t+k*sd,sd*1.4,.2,D);I.kick(t+k*sd,.5,D)});
    const h=t+6*sd;I.brass(vo(r,'69',62),h,sd*5,.22,D,{fall:1});I.bass(fold(r,32),h,sd*4,.5,D,1);I.cym(h,.1,D,1);I.snare(h,.25,D);return sd*13},
  /* turn bumper: three short variants in the bed's key */
  bumper(t,D,v){const sd=60/108/3;v=(v|0)%3;
    if(v===0){I.tom(50,t,.26,D);I.tom(45,t+sd*2,.26,D);I.rim(t+sd*3,.2,D);I.vibes(82,t+sd*3,.05,D,.8)}
    else if(v===1){I.ride(t,.05,D);I.ride(t+sd*2,.04,D);I.brush(t+sd*3,.12,D,1);I.vibes(87,t+sd*3,.045,D,.8)}
    else{I.rim(t,.16,D);I.rim(t+sd*2,.16,D);I.kick(t+sd*3,.3,D);I.vibes(79,t+sd*3,.05,D,.8)}
    return sd*6}};

/* ---------- scheduler: note times are computed from the cue's start, late steps are dropped ---------- */
function Player(name,g,opts){opts=opts||{};const c=CUES[name];this.name=name;this.c=c;this.g=g;this.bpm=c.bpm;this.swing=c.swing;this.len=c.len;this.step=c.step;this.intro=c.intro||0;
  this.grid=this.swing?12:16;this.sd=60/this.bpm/(this.swing?3:4);const ctx=g.C,t=opts.at!=null?opts.at:ctx.currentTime;
  this.m=ctx.createGain();this.r=ctx.createGain();this.m.connect(g.MEL);this.r.connect(g.RHY);this.t0=t+.08;this.pos=0;this.end=0;this.off=!!opts.offline;
  this.s=ctx.createGain();this.s.connect(g.STG);this.buses=[this.m,this.r,this.s]; /* stinger-path send, for intros that must always be heard */
  this.buses.forEach(n=>{n.gain.setValueAtTime(0,t);n.gain.linearRampToValueAtTime(c.gain,t+(opts.offline?.01:.45))})}
Player.prototype.fade=function(){const t=this.g.C.currentTime;this.buses.forEach(n=>{const p=n.gain;p.cancelScheduledValues(t);p.setValueAtTime(p.value,t);p.linearRampToValueAtTime(0,t+.5)});this.end=t+.55};
Player.prototype.run=function(until){bind(this.g);const now=this.g.C.currentTime,lim=until!=null?until:now+.35;
  for(;;){const t=this.t0+this.pos*this.sd;if(t>=lim||(this.end&&t>=this.end))break;
    if(until!=null||t>now-.02){const bar=Math.floor(this.pos/this.grid),s=this.pos%this.grid,intro=bar<this.intro,lb=bar-this.intro;
      const x={b:intro?bar:lb%this.len,s,t:Math.max(t,now+.005),sd:this.sd,M:this.m,R:this.r,S:this.s,pass:intro?0:Math.floor(lb/this.len),intro,off:this.off};
      try{this.step(x)}catch(e){MU.errors++;MU.lastError=String(e&&e.message||e)}
      if(!this.off&&s%(this.grid/4)===0)beat(this,x,s/(this.grid/4))}
    this.pos++}};
function beat(p,x,bt){try{document.dispatchEvent(new CustomEvent('gq:beat',{detail:{cue:p.name,bar:x.b,beat:bt,when:x.t,bpm:p.bpm,pass:x.pass}}))}catch(e){}}
const players=[];let cur=null,timer=0;
const tick=safe(()=>{if(!LIVE||LIVE.C.state!=='running')return;const now=LIVE.C.currentTime;
  for(let i=players.length-1;i>=0;i--){const p=players[i];if(p.end&&now>p.end+.6){try{p.buses.forEach(n=>n.disconnect())}catch(e){}players.splice(i,1);continue}p.run()}
  if(!players.length){clearInterval(timer);timer=0}});
const pump=()=>{if(!timer)timer=setInterval(tick,50)};
const cueEvent=n=>{try{const c=CUES[n];MU.bpm=c?c.bpm:0;document.dispatchEvent(new CustomEvent('gq:cue',{detail:{name:n,bpm:MU.bpm,beatsPerBar:4,swing:!!(c&&c.swing)}}))}catch(e){}};
const talking=()=>{const c=$('cap');return MU.forceTalk!=null?!!MU.forceTalk:!!(c&&c.classList.contains('talk'))};
let quietSince=0;
const play=safe((name,delay)=>{MU.cue=name;if(!LIVE||!ST.on||!MU.started){MU.playing=null;return}
  if(cur&&cur.name===name&&!cur.end)return;
  /* the winner fanfare waits for a 600 ms gap in the host's line (3 s at most); it rides the stinger path, so even if
     the host is still talking when it starts it is heard (the melody bus would have silenced it) */
  if(name==='winner'&&!play.go){if(cur)cur.fade();cur=null;MU.playing=null;if(!play.w){play.t0=Date.now();quietSince=0;
      play.w=setInterval(safe(()=>{const tk=talking();if(tk)quietSince=0;else if(!quietSince)quietSince=Date.now();
        if(MU.cue!=='winner'){clearInterval(play.w);play.w=0;return}
        if((quietSince&&Date.now()-quietSince>=600)||Date.now()-play.t0>3000){clearInterval(play.w);play.w=0;play.go=1;play('winner');play.go=0}}),100)}return}
  if(cur)cur.fade();cur=null;if(!CUES[name]){MU.playing=null;cueEvent('none');return}
  if(name==='winner'){undip();if(MU.ducked)duckTo(true)} /* re-apply the duck with the fanfare's levels */
  cur=new Player(name,LIVE,delay?{at:LIVE.C.currentTime+delay}:null);players.push(cur);cur.run();pump();MU.playing=name;cueEvent(name)});
const stopAll=safe(()=>{players.forEach(p=>{if(!p.end)p.fade()});cur=null;MU.playing=null;cueEvent('none')});
let bv=0;
const shot=safe((name,v)=>{if(!LIVE||!ST.on||!MU.started||!SHOTS[name])return 0;bind(LIVE);const t=LIVE.C.currentTime+.04,d=LIVE.C.createGain();d.gain.value=name==='bumper'?.7:.9;d.connect(LIVE.STG);
  const len=SHOTS[name](t,d,v!=null?v:bv++);MU.lastShot={name,at:Date.now()};setTimeout(()=>{try{d.disconnect()}catch(e){}},(len+3)*1000);return len});

/* show open: stop the vamp, play the sting, and bring the theme back in from the top once it has landed */
const showOpen=safe(()=>{if(!LIVE||!ST.on||!MU.started)return;if(cur)cur.fade();cur=null;MU.playing=null;const len=shot('open');if(len)play('menu',len*.8)});
/* ---------- mix moves: duck under the host, dip for big effects ---------- */
let dkT=0,dkSafe=0;
/* levels under the host; during the winner cue the stinger path (which carries the fanfare) only dips a little */
const DUCK=cue=>cue==='winner'?{mel:0,rhy:.24,stg:.85,eq:-3}:{mel:0,rhy:.24,stg:.5,eq:-9};
const duckTo=safe(on=>{if(!LIVE)return;const t=LIVE.C.currentTime,a=on?.06:.3,dv=DUCK(MU.cue);MU.ducked=!!on;
  LIVE.MEL.gain.setTargetAtTime(on?dv.mel:1,t,a);LIVE.RHY.gain.setTargetAtTime(on?dv.rhy:1,t,a);LIVE.STG.gain.setTargetAtTime(on?dv.stg:1,t,a);LIVE.EQ.gain.setTargetAtTime(on?dv.eq:0,t,a);
  clearTimeout(dkSafe);if(on)dkSafe=setTimeout(()=>duckTo(false),15000)}); /* failsafe: never stay ducked longer than 15 s on one line */
const duck=safe(()=>{const t=talking();clearTimeout(dkT);if(t)duckTo(true);else dkT=setTimeout(()=>duckTo(false),MU.cue==='none'?0:650)});
const undip=safe(()=>{if(!LIVE)return;const t=LIVE.C.currentTime,g=LIVE.DIP.gain;g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(1,t+.1);MU.dipUntil=0});
const dip=safe(ms=>{if(!LIVE||MU.cue==='winner')return;const t=LIVE.C.currentTime,h=Math.max(.3,Math.min(6,(+ms||2000)/1000)),g=LIVE.DIP.gain;
  g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(.08,t+.15);g.setValueAtTime(.08,t+h);g.linearRampToValueAtTime(1,t+h+1);MU.dipUntil=Date.now()+h*1000});

/* ---------- turn bumper: gq:turn fires before the host's "Over to X" line, so wait and see.
   If the host is talking or has a line queued, drop it; otherwise play it once the host has stayed quiet for 700 ms. ---------- */
const hostBusy=()=>{if(talking())return true;if(MU.forceTalk!=null)return false;try{const ss=window.speechSynthesis;return !!(ss&&(ss.speaking||ss.pending))}catch(e){return false}};
let bumpT=0;
const bumperSoon=safe(()=>{clearInterval(bumpT);bumpT=0;if(MU.playing!=='bed'||hostBusy())return;const t0=Date.now();
  bumpT=setInterval(safe(()=>{if(MU.playing!=='bed'||hostBusy()){clearInterval(bumpT);bumpT=0;return}
    if(Date.now()-t0>=700){clearInterval(bumpT);bumpT=0;shot('bumper')}}),100)});
MU.bumperSoon=bumperSoon;
/* ---------- which cue? (game mode) ---------- */
let tension=false,answered=false,wasMenu=false;
const on=id=>{const e=$(id);return !!(e&&e.classList.contains('on'))};
function want(){if(MANUAL)return MU.cue;if(on('wov'))return 'winner';if(on('sov')||on('iov'))return 'menu';
  if(on('qov')){if(tension)return 'finale';return answered?'bed':'think'}return 'bed'}
let pend=0;const evalCue=safe(()=>{if(MANUAL||pend)return;pend=setTimeout(safe(()=>{pend=0;const w=want();
  if(wasMenu&&w==='bed'&&MU.playing==='menu'){const len=shot('button');wasMenu=false;play('bed',len*.75);return}wasMenu=w==='menu';play(w)}),30)});
const E={'gq:pick':()=>{tension=true;answered=false},'gq:wager':d=>{if(d&&(d.stage==='offer'||d.stage==='bet')){tension=true;answered=false}},
  'gq:question':d=>{answered=false;tension=!!(d&&d.final)||(tension&&d&&d.seal)},'gq:answer':d=>{if(!(d&&d.pending)){answered=true;tension=false}},
  'gq:win':()=>{tension=false},'gq:seal':()=>dip(2000),'gq:fxbusy':d=>dip(d&&d.ms),
  'gq:settings':d=>{if(d&&'sfx' in d&&!ST.user)setOn(!!d.sfx,true)},
  'gq:turn':d=>{if(d&&d.resumed)return;tension=false;answered=false;bumperSoon()},
  'gq:intro':()=>{tension=false;showOpen()}};
if(!MANUAL){Object.keys(E).forEach(n=>document.addEventListener(n,safe(e=>{E[n](e&&e.detail);evalCue()})));
  safe(()=>{const mo=new MutationObserver(evalCue);['sov','iov','qov','wov'].forEach(id=>{const e=$(id);if(e)mo.observe(e,{attributes:true,attributeFilter:['class']})});
    const c=$('cap');if(c)new MutationObserver(duck).observe(c,{attributes:true,attributeFilter:['class']})})()}

/* ---------- start on the first gesture, and recover after sleep, a tab switch or a new audio device ---------- */
function wake(){try{if(LIVE&&ST.on&&MU.started&&LIVE.C.state!=='running'&&!document.hidden)LIVE.C.resume().catch(()=>{})}catch(e){}}
const start=safe(()=>{if(!ST.on)return;if(!live())return;if(LIVE.C.state!=='running')LIVE.C.resume().catch(()=>{});
  if(!MU.started){MU.started=true;if(!MANUAL)evalCue()}});
if(!MANUAL)['pointerdown','keydown','touchstart'].forEach(ev=>addEventListener(ev,start,{capture:true,passive:true}));
document.addEventListener('visibilitychange',()=>{if(!document.hidden){wake();players.forEach(p=>{const now=LIVE?LIVE.C.currentTime:0;while(p.t0+p.pos*p.sd<now)p.pos++})}});
['pointerdown','keydown'].forEach(ev=>addEventListener(ev,wake,{capture:true,passive:true}));

/* ---------- controls ---------- */
const setOn=safe((v,auto)=>{if(!auto)ST.user=true;ST.on=!!v;MU.on=ST.on;save();if(ST.on){start();if(!MANUAL)play(want())}else stopAll();sync()});
const setV=safe(v=>{ST.vol=Math.max(0,Math.min(1,+v||0));MU.vol=ST.vol;ST.user=true;save();setVol();sync()});
const setTheme=safe(v=>{v=v==='swing'?'swing':'funk';if(v===ST.theme)return;ST.theme=v;MU.theme=v;save();if(MU.playing==='menu'){const c=cur;if(c)c.fade();cur=null;play('menu')}sync()});
let sync=()=>{};
const ui=safe(()=>{const p=$('fx-gpanel');
  if(p){const w=document.createElement('div');w.className='mu-ctl';
    w.innerHTML='<h3 style="margin-top:12px">Music</h3><label class="fx-chk"><input type="checkbox" id="mu-on"> <span>House band<small>Original game-show score; the tune drops out when the host speaks</small></span></label>'+
      '<label class="fx-row" for="mu-vol"><span>Music volume</span><output id="mu-volo"></output></label><input type="range" id="mu-vol" min="0" max="100" step="5">'+
      '<label class="fx-row" for="mu-theme"><span>Theme tune</span></label><select id="mu-theme"><option value="funk">Studio funk band</option><option value="swing">Swing orchestra</option></select>';
    p.appendChild(w);const cb=w.querySelector('#mu-on'),r=w.querySelector('#mu-vol'),o=w.querySelector('#mu-volo'),th=w.querySelector('#mu-theme');
    cb.addEventListener('change',safe(()=>setOn(cb.checked)));r.addEventListener('input',safe(()=>setV((+r.value||0)/100)));th.addEventListener('change',safe(()=>setTheme(th.value)));
    sync=()=>{cb.checked=!!ST.on;const v=Math.round(ST.vol*100);r.value=v;o.textContent=v+'%';r.disabled=!ST.on;th.value=ST.theme};sync();return}
  const b=document.createElement('button');b.type='button';b.id='mu-btn';
  b.style.cssText='position:fixed;left:12px;bottom:12px;z-index:60;width:44px;height:44px;border-radius:50%;border:0;background:#2a1640;color:#ffd84a;font:700 20px sans-serif;box-shadow:0 3px 10px #0006;cursor:pointer';
  b.addEventListener('click',safe(e=>{e.stopPropagation();setOn(!ST.on)}));document.body.appendChild(b);
  sync=()=>{b.textContent=ST.on?'♪':'×';b.setAttribute('aria-pressed',String(!!ST.on));b.title=b.ariaLabel='Music '+(ST.on?'on':'off')};sync()});
if(!MANUAL)ui();

/* ---------- public handles (sound-check page, tests, the lights) ---------- */
MU.cues=Object.keys(CUES);MU.shots=Object.keys(SHOTS);
MU.play=safe(n=>{ST.on=true;MU.on=true;start();MU.started=true;if(LIVE.C.state!=='running')LIVE.C.resume().catch(()=>{});play(n)});
MU.stop=stopAll;MU.shot=(n,v)=>{start();MU.started=true;return shot(n,v)};MU.setTheme=setTheme;MU.setOn=setOn;MU.setVol=setV;
MU.talk=v=>{MU.forceTalk=v==null?null:!!v;duck()};MU.showOpen=()=>{start();MU.started=true;showOpen()};MU.toBed=()=>{start();MU.started=true;const len=shot('button');play('bed',(len||0)*.75)};
/* offline render of a cue or a sting: returns peak and RMS so levels can be checked without ears */
MU.render=async(name,secs,o)=>{o=o||{};const sr=44100,ctx=new OfflineAudioContext(1,Math.ceil(sr*secs),sr),g=graph(ctx);g.OUT.gain.value=(o.vol!=null?o.vol:1)*.8;
  if(o.talk){const dv=DUCK(name);g.MEL.gain.value=dv.mel;g.RHY.gain.value=dv.rhy;g.STG.gain.value=dv.stg;g.EQ.gain.value=dv.eq}
  const th=ST.theme;if(o.theme)ST.theme=o.theme;const e0=MU.errors;
  try{if(SHOTS[name]){bind(g);const d=ctx.createGain();d.gain.value=.9;d.connect(g.STG);SHOTS[name](.05,d,o.v||0)}
    else{const p=new Player(name,g,{at:0,offline:true});if(o.bar){p.pos=o.bar*p.grid;p.t0-=p.pos*p.sd}if(o.urgency)MU.urgency=o.urgency;p.off=!o.urgency;p.run(secs-.05);MU.urgency=0}}
  finally{ST.theme=th;if(LIVE)bind(LIVE)}
  const buf=await ctx.startRendering(),d=buf.getChannelData(0);let pk=0,q=0;for(let i=0;i<d.length;i++){const a=Math.abs(d[i]);if(a>pk)pk=a;q+=d[i]*d[i]}
  const out={name,secs,peak:+pk.toFixed(3),rms:+Math.sqrt(q/d.length).toFixed(4),errors:MU.errors-e0};if(o.buffer)out.buffer=buf;return out};
})();
