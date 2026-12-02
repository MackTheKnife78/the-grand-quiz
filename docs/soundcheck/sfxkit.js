/* The Grand Quiz - game-show effects kit (proposal). WebAudio synthesis only, all original.
   window.GQSFX.play(name) plays one effect; window.GQSFX.names lists them.
   These are the Sound Designer's replacements for the polite bells in the effects layer:
   a real ding and buzzer, an audience, a lock-in, a time's-up horn, a bell run, and so on.
   Not wired into the game: the effects layer (fx) owns triggering. Each function is self-contained
   so it can be pasted into that layer's cue table. */
(()=>{'use strict';
let C=null,OUT=null,NB=null;
function ctx(){if(C)return C;const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;C=new A();
  try{if(Object.prototype.hasOwnProperty.call(C,'createOscillator'))delete C.createOscillator}catch(e){}
  const comp=C.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=3;OUT=C.createGain();OUT.gain.value=.7;OUT.connect(comp).connect(C.destination);
  const b=C.createBuffer(1,C.sampleRate*2|0,C.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;NB=b;return C}
const mf=n=>440*Math.pow(2,(n-69)/12);
const gn=(dest,v)=>{const g=C.createGain();g.gain.value=v==null?0:v;g.connect(dest);return g};
const osc=(type,f,t,end,dest,det)=>{const o=C.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);if(det)o.detune.value=det;o.connect(dest);o.start(t);o.stop(end+.03);return o};
const noise=(t,end,dest)=>{const s=C.createBufferSource();s.buffer=NB;s.loop=true;s.connect(dest);s.start(t,Math.random());s.stop(end+.03);return s};
const filt=(type,f,q,dest)=>{const x=C.createBiquadFilter();x.type=type;x.frequency.value=f;x.Q.value=q||.7;x.connect(dest);return x};
const dec=(g,t,v,tc)=>{g.gain.setValueAtTime(v,t);g.gain.setTargetAtTime(0,t+.004,tc)};
const bell=(n,t,v,D,len)=>{const f=mf(n);[[1,1,len||.9],[2.76,.4,.4],[5.4,.2,.2]].forEach(([m,a,l])=>{const g=gn(D);dec(g,t,v*a,l/3);osc('sine',f*m,t,t+l*1.6,g)})};
const brass=(ns,t,d,v,D,fall)=>{const f=filt('lowpass',600,2.2,D),a=gn(f);f.frequency.setValueAtTime(500,t);f.frequency.linearRampToValueAtTime(3000,t+.04);f.frequency.linearRampToValueAtTime(1400,t+.3);
  a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(v/Math.sqrt(ns.length),t+.015);a.gain.setValueAtTime(v/Math.sqrt(ns.length),t+d*.7);a.gain.linearRampToValueAtTime(0,t+d);
  ns.forEach((n,i)=>{const o=osc('sawtooth',mf(n),t,t+d,a,i%2?8:-7);if(fall){o.frequency.setValueAtTime(mf(n),t+d*.45);o.frequency.exponentialRampToValueAtTime(mf(n)*Math.pow(2,-fall/12),t+d)}})};
const snare=(t,v,D)=>{const f=filt('bandpass',1900,.8,D),a=gn(f);dec(a,t,v,.045);noise(t,t+.2,a)};
/* per-hit variation so repeats don't sound machine-gunned: about +-20 cents and +-1 dB */
const vary=()=>({c:(Math.random()*2-1)*20,g:Math.pow(10,(Math.random()*2-1)/20)});
/* laptop-speaker helpers: a 150-300 Hz body (small speakers roll off below ~150 Hz) and a short ~1.5 kHz click */
const body=(f0,f1,t,len,v,D)=>{const a=gn(D);dec(a,t,v,len/3);const o=osc('triangle',f0,t,t+len,a);o.frequency.exponentialRampToValueAtTime(f1,t+len*.6);return o};
const tick=(t,v,D,f)=>{const bp=filt('bandpass',f||1500,4,D),a=gn(bp);dec(a,t,v,.006);noise(t,t+.03,a);osc('triangle',f||1500,t,t+.025,a)};
/* a vowel-shaped crowd "aww": detuned saws through two formant band-passes that glide from /a/ (700, 1200 Hz) to /u/ (300, 800 Hz) */
function aww(t,len,v,D){const pitches=[196,207,220,233,247,262];
  [[700,300,1],[1200,800,.6]].forEach(([fa,fu,w])=>{const f=filt('bandpass',fa,5,D);f.frequency.setValueAtTime(fa,t);f.frequency.setValueAtTime(fa,t+len*.25);f.frequency.exponentialRampToValueAtTime(fu,t+len*.85);
    const a=gn(f);a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(v*w,t+.15);a.gain.setValueAtTime(v*w,t+len*.55);a.gain.linearRampToValueAtTime(0,t+len);
    pitches.forEach((p,k)=>{const d0=(Math.random()*2-1)*25,st=t+Math.random()*.06,o=osc('sawtooth',p,st,t+len,a,d0);o.frequency.setValueAtTime(p,st);o.frequency.linearRampToValueAtTime(p*.89,t+len)})});
  const br=filt('bandpass',900,1,D),b=gn(br);b.gain.setValueAtTime(0,t);b.gain.linearRampToValueAtTime(v*.12,t+.15);b.gain.linearRampToValueAtTime(0,t+len);noise(t,t+len,b)}  /* a little breath */
const timp=(n,t,v,D)=>{const a=gn(D),f=mf(n);const o=osc('sine',f*1.04,t,t+1,a);o.frequency.exponentialRampToValueAtTime(f,t+.08);dec(a,t,v,.25)};
/* a crowd made of filtered noise with a slow random flutter for applause (up=true); up=false is the formant "aww" */
function crowd(t,len,v,D,up){if(!up)return aww(t,len,v*1.6,D);for(let k=0;k<3;k++){const f=filt('bandpass',up?1400+k*900:420+k*160,up?.7:1.4,D),a=gn(f);
    a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(v,t+(up?.25:.18));a.gain.setValueAtTime(v,t+len*.5);a.gain.linearRampToValueAtTime(0,t+len);
    if(up){const l=C.createOscillator(),lg=C.createGain();l.frequency.value=9+k*4.3;lg.gain.value=v*.45;l.connect(lg).connect(a.gain);l.start(t);l.stop(t+len+.05)}
    noise(t,t+len,a)}
  if(up)for(let k=0;k<len*22;k++){const tt=t+.1+Math.random()*(len-.3),f=filt('bandpass',1800+Math.random()*2200,3,D),a=gn(f);dec(a,tt,v*.5*Math.random(),.012);noise(tt,tt+.06,a)}}
const FX={
  ding(t,D){const r=vary(),c=r.c/100;bell(88+c,t,.5*r.g,D,1.1);bell(100+c,t,.12*r.g,D,.5)},                                    /* right answer */
  right(t,D){FX.ding(t,D);crowd(t+.15,1.6,.16,D,true)},                                    /* ding plus applause */
  /* wrong answer: about 3 dB under the ding; the low 55/110 Hz growl gets a 165-220 Hz body and a click so it reads on laptop speakers */
  buzzer(t,D){const r=vary(),v=.24*r.g,f=filt('lowpass',1100,1,D),a=gn(f);a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(v,t+.008);a.gain.setValueAtTime(v,t+.42);a.gain.linearRampToValueAtTime(0,t+.46);
    osc('sawtooth',110,t,t+.46,a,r.c-15);osc('sawtooth',110,t,t+.46,a,r.c+15);const lo=gn(a,.45);osc('square',55,t,t+.46,lo,r.c*.5);osc('square',165,t,t+.46,a,r.c+6);osc('sawtooth',220,t,t+.46,a,r.c-6);
    tick(t,.12*r.g,D,1500)},
  wrong(t,D){FX.buzzer(t,D);crowd(t+.3,1.1,.13,D,false)},                                  /* buzzer plus "aww" */
  timesup(t,D){[0,.2].forEach(d=>{const f=filt('lowpass',1000,1,D),a=gn(f);a.gain.setValueAtTime(.4,t+d);a.gain.setValueAtTime(.4,t+d+.15);a.gain.linearRampToValueAtTime(0,t+d+.18);osc('sawtooth',147,t+d,t+d+.18,a,-12);osc('sawtooth',147,t+d,t+d+.18,a,12)});
    brass([50,57],t+.45,.9,.3,D,5)},                                                       /* double buzz, then a sagging horn */
  /* answer locked in: the 82->48 Hz thump keeps its weight, plus a 300->150 Hz body and a 1.5 kHz click for small speakers */
  lockin(t,D){const a=gn(D);const o=osc('sine',82,t,t+.3,a);o.frequency.exponentialRampToValueAtTime(48,t+.2);dec(a,t,.6,.07);body(300,150,t,.22,.32,D);tick(t,.22,D,1500);const f=filt('lowpass',600,1,D),b=gn(f);dec(b,t,.25,.05);osc('sawtooth',98,t,t+.25,b,-8);osc('sawtooth',98,t,t+.25,b,8)},
  applause(t,D){crowd(t,3.2,.2,D,true)},
  aww(t,D){crowd(t,1.3,.18,D,false)},
  bellrun(t,D){[72,74,76,77,79,81,83,84].forEach((n,k)=>bell(n,t+k*.045,.28,D,.6));brass([60,64,67,72],t+.4,.7,.3,D);timp(36,t+.4,.4,D);crowd(t+.5,2,.14,D,true)},  /* seal won */
  vibraslap(t,D){const f=filt('bandpass',2200,5,D),a=gn(f),l=C.createOscillator(),lg=C.createGain();l.type='square';l.frequency.setValueAtTime(28,t);l.frequency.exponentialRampToValueAtTime(12,t+.7);lg.gain.value=.2;
    a.gain.setValueAtTime(.2,t);a.gain.linearRampToValueAtTime(0,t+.75);l.connect(lg).connect(a.gain);l.start(t);l.stop(t+.8);noise(t,t+.75,a)},   /* lifeline used */
  steal(t,D){for(let k=0;k<4;k++){const a=gn(D);dec(a,t+k*.15,.18,.05);osc('square',mf(k%2?79:76),t+k*.15,t+k*.15+.14,a);if(k%2)snare(t+k*.15,.18,D)}},  /* steal chance */
  stolen(t,D){const a=gn(D);dec(a,t,.4,.012);osc('triangle',820,t,t+.08,a);snare(t,.3,D);brass([62,65,69,74],t+.12,.45,.3,D)},
  wheel(t,D){let tt=t;for(let k=0;k<11;k++){const bp=filt('bandpass',1500,6,D),a=gn(bp);dec(a,tt,.5,.016);osc('triangle',1500,tt,tt+.1,a);tt+=.04+k*.012}bell(91,tt+.05,.4,D,.9)},  /* Host's Choice */
  register(t,D){const f=filt('highpass',5000,.7,D),a=gn(f);dec(a,t,.3,.02);noise(t,t+.08,a);bell(96,t+.05,.3,D,.5);bell(101,t+.16,.3,D,.7)},  /* wager placed, token won */
  timproll(t,D){for(let k=0;k<20;k++)timp(k%2?43:38,t+k*.07,.12+.02*k,D);const f=filt('highpass',4600,.5,D),a=gn(f);dec(a,t+1.45,.2,.4);noise(t+1.45,t+3,a)},  /* before the final question is read */
  click(t,D){const r=vary(),f=1000*Math.pow(2,r.c/1200),bp=filt('bandpass',f,5,D),a=gn(bp);dec(a,t,.4*r.g,.01);osc('triangle',f,t,t+.05,a)}
};
window.GQSFX={names:Object.keys(FX),play(name){try{if(!ctx()||!FX[name])return;if(C.state!=='running')C.resume().catch(()=>{});FX[name](C.currentTime+.03,OUT)}catch(e){window.GQSFX.error=String(e&&e.message||e)}},
  volume(v){if(ctx())OUT.gain.value=Math.max(0,Math.min(1,+v||0))}};
})();
