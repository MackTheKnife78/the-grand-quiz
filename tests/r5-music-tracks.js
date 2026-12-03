/* r5 music: recorded-instrument tracks are the default score, decode, loop seamlessly, sit at a sane level,
   and never fall back to a synthesized score (a broken track stays silent, the rest plays) */
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),os=require('os');
const root=process.env.GQ_ROOT||path.join(__dirname,'..');const url='file://'+root+'/dist/index.html';
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const errs=[],info=[];
const A=(ok,msg)=>{if(!ok)errs.push('ASSERT '+msg)};
const open=async u=>{const p=await b.newPage();p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push('CONSOLE '+m.text())});
  await p.goto(u);await p.waitForTimeout(300);await p.mouse.click(5,5);return p};
const rms=(p,ms)=>p.evaluate(async ms=>{let s=0,n=0;const t=performance.now();while(performance.now()-t<ms){s+=window.__music.rms()**2;n++;await new Promise(r=>setTimeout(r,40))}return Math.sqrt(s/n)},ms);

/* 1. default: tracks, every cue decodes */
{const p=await open(url);
 A(await p.evaluate(()=>!!window.GQ_MUSIC_TRACKS),'build has no GQ_MUSIC_TRACKS (build/music/tracks.json missing?)');
 await p.waitForFunction(()=>window.__music.tracks().ready.length===Object.keys(window.GQ_MUSIC_TRACKS).length,null,{timeout:15000}).catch(()=>{});
 const t=await p.evaluate(()=>window.__music.tracks());info.push('tracks '+JSON.stringify(t));
 A(t.mode==='tracks'&&t.failed.length===0&&t.ready.length===5,'tracks not all ready '+JSON.stringify(t));
 A(await p.evaluate(()=>window.__music.playing==='menu'),'menu track not playing');
 const r=await rms(p,2500);info.push('menu track rms '+r.toFixed(4));A(r>.008&&r<.25,'menu track level out of range '+r);
 /* 2. seams: decoded loop end lines up with loop start (no lag, no step bigger than the music's own) */
 const s=await p.evaluate(()=>{const T=window.GQ_MUSIC_TRACKS,ac=new OfflineAudioContext(2,44100,44100),out={};
  const dec=src=>{const bb=atob(src.slice(src.indexOf(',')+1)),u=new Uint8Array(bb.length);for(let i=0;i<bb.length;i++)u[i]=bb.charCodeAt(i);return ac.decodeAudioData(u.buffer)};
  return Promise.all(Object.keys(T).map(c=>dec(T[c].src).then(buf=>{const sr=buf.sampleRate,d0=buf.getChannelData(0),k=24,d=new Float32Array(d0.length);let acc=0;
   for(let i=0;i<d0.length;i++){acc+=d0[i];if(i>=k)acc-=d0[i-k];d[i]=acc/k}
   const w=Math.round(.05*sr),a=Math.round(T[c].loopStart*sr),e=Math.round(T[c].loopEnd*sr);let best=[1e9,0];
   for(let lag=-40;lag<=40;lag++){let df=0;for(let i=-w;i<w;i++)df+=(d[e+i+lag]-d[a+i])**2;if(df<best[0])best=[df,lag]}
   let en=0,df0=0,st=0;for(let i=-w;i<w;i++){en+=d[a+i]**2;df0+=(d[e+i]-d[a+i])**2}for(let i=a-400;i<a+400;i++)st=Math.max(st,Math.abs(d0[i+1]-d0[i]));
   out[c]={dur:buf.duration,lag:best[1],lp:10*Math.log10(df0/en),jump:Math.abs(d0[a]-d0[e-1]),step:st,end:T[c].loopEnd}}))).then(()=>out)});
 for(const [c,v] of Object.entries(s)){info.push('seam '+c+' lag '+v.lag+' lpdiff '+v.lp.toFixed(1)+'dB jump '+v.jump.toFixed(4)+' step '+v.step.toFixed(4));
  A(v.dur>=v.end,c+' decoded track shorter than its loop end');A(v.lag===0,c+' loop points misaligned by '+v.lag+' samples');
  A(v.lp<-12,c+' loop seam does not match ('+v.lp.toFixed(1)+' dB)');A(v.jump<=v.step,c+' click at the loop seam')}
 /* winner: fanfare then loop, not dipped */
 await p.click('#startBtn');await p.waitForTimeout(300);if(await p.$('#confirmNewBtn'))await p.click('#confirmNewBtn').catch(()=>{});
 if(await p.isVisible('#iov.on'))await p.click('#introGo');await p.waitForTimeout(500);
 A(await p.evaluate(()=>window.__music.playing==='bed'),'bed track not playing on the board');
 await p.evaluate(()=>{window.__poly.S.players.forEach(pl=>pl.st=pl.st||{q:1,ok:1,steals:0,hard:0,best:1,maxDef:0});window.__poly.showWin(0)});
 await p.waitForTimeout(800);A(await p.evaluate(()=>window.__music.playing==='winner'),'winner track not playing');
 const w=await rms(p,1500);A(w>.008,'winner fanfare silent '+w);
 /* no synthesized score any more: setMode is a no-op and the mode stays 'tracks' */
 await p.evaluate(()=>window.__music.setMode('synth'));await p.waitForTimeout(400);
 A(await p.evaluate(()=>window.__music.mode()==='tracks'&&window.__music.playing==='winner'),'setMode must not leave the recorded score');
 await p.evaluate(()=>localStorage.removeItem('grandquiz-music'));await p.close()}

/* 3. ?music=synth is ignored: everything audible is recorded */
{const p=await open(url+'?music=synth');await p.waitForTimeout(1500);
 const m=await p.evaluate(()=>({mode:window.__music.mode(),pl:window.__music.playing}));A(m.mode==='tracks'&&m.pl==='menu','?music=synth should still play the recorded menu '+JSON.stringify(m));
 A(await rms(p,1000)>.002,'recorded menu silent');await p.close()}

/* 4. a track that will not decode stays silent without breaking anything; the other cues still play */
{const html=fs.readFileSync(root+'/dist/index.html','utf8').replace(/("menu":\{[^}]*?"src":")data:audio\/mpeg;base64,[A-Za-z0-9+/=]+/,'$1data:audio/mpeg;base64,AAAAAAAA');
 const tmp=path.join(os.tmpdir(),'gq-music-broken.html');fs.writeFileSync(tmp,html);
 const p=await open('file://'+tmp);await p.waitForTimeout(2500);
 const m=await p.evaluate(()=>({mode:window.__music.mode(),pl:window.__music.playing,err:window.__music.trackErrors,t:window.__music.tracks()}));info.push('broken track '+JSON.stringify(m));
 A(m.mode==='tracks'&&m.err>0&&m.t.failed.includes('menu')&&!m.pl,'broken menu track should fail quietly '+JSON.stringify(m));
 await p.click('#startBtn');await p.waitForTimeout(300);if(await p.$('#confirmNewBtn'))await p.click('#confirmNewBtn').catch(()=>{});
 if(await p.isVisible('#iov.on'))await p.click('#introGo');await p.waitForTimeout(1200);
 A(await p.evaluate(()=>window.__music.playing==='bed'),'bed did not play after a broken menu track');
 A(await rms(p,1000)>.002,'bed silent after a broken menu track');await p.close();fs.unlinkSync(tmp)}

console.log(info.join('\n'));
const real=errs.filter(e=>!/EncodingError|Unable to decode/.test(e));
if(real.length){console.log(real.join('\n'));await b.close();process.exit(1)}
console.log('R5-MUSIC-TRACKS OK');await b.close()})().catch(e=>{console.log('ASSERT crashed: '+e.message);process.exit(1)});
