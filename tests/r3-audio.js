/* r3 audio lane (updated r6: one shared engine, effects by name): win choreography, time's-up horn, lock-in thunk, duck, resume cue state, music-off suspend, audio recovery */
const {chromium}=require('playwright');
const root=process.env.GQ_ROOT;
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});const p=await b.newPage({viewport:{width:1200,height:900}});
const errs=[],info=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const A=(ok,msg)=>{if(!ok)errs.push('ASSERT '+msg)};
const url='file://'+root+'/dist/index.html';
await p.goto(url);await p.waitForTimeout(500);
await p.mouse.click(5,5);await p.waitForTimeout(600);
const log=()=>p.evaluate(()=>window.__fx.audio.log.slice());
const clr=()=>p.evaluate(()=>{window.__fx.audio.log.length=0});
const rmsAvg=async ms=>p.evaluate(async ms=>{let s=0,n=0;const t=performance.now();while(performance.now()-t<ms){s+=window.__music.rms();n++;await new Promise(r=>setTimeout(r,40))}return s/n},ms);

/* audio recovery (lead-programmer R1): suspended contexts come back on visibilitychange; a closed fx context is rebuilt */
await p.evaluate(()=>window.__fx.play('coin'));await p.waitForTimeout(200);
{let st=await p.evaluate(()=>({fx:window.__fx.audio.state(),mu:window.__music.state()}));A(st.fx==='running'&&st.mu==='running','contexts running after first tap '+JSON.stringify(st));
 await p.evaluate(async()=>{await window.__fx.audio.ctx().suspend();await window.__music.ctx().suspend();document.dispatchEvent(new Event('visibilitychange'))});
 await p.waitForTimeout(1000);st=await p.evaluate(()=>({fx:window.__fx.audio.state(),mu:window.__music.state()}));A(st.fx==='running'&&st.mu==='running','contexts not resumed after suspend+visibilitychange '+JSON.stringify(st));
 await p.evaluate(async()=>{await window.__fx.audio.ctx().close()});await p.waitForTimeout(2600);
 await clr();await p.evaluate(()=>window.__fx.play('coin'));await p.waitForTimeout(300);
 st=await p.evaluate(()=>({fx:window.__fx.audio.state(),log:window.__fx.audio.log.slice()}));A(st.fx==='running'&&st.log.includes('coin'),'closed fx context not rebuilt '+JSON.stringify(st));info.push('recovery '+JSON.stringify(st))}

/* R4 duck: menu level drops under the host, melody gated, 12 s failsafe */
{const before=await rmsAvg(1500);await p.evaluate(()=>document.getElementById('cap').classList.add('talk'));await p.waitForTimeout(700);const under=await rmsAvg(1500);
 const d=await p.evaluate(()=>window.__music.ducked);info.push('menu rms '+before.toFixed(4)+' -> ducked '+under.toFixed(4));
 A(d===true,'music not flagged ducked under host');A(under<before*.5,'ducked menu rms did not drop enough '+before+' -> '+under);
 await p.waitForTimeout(10600);A(await p.evaluate(()=>window.__music.ducked===false),'12 s duck failsafe did not release');
 await p.evaluate(()=>document.getElementById('cap').classList.remove('talk'))}

/* effects are played by name (no pitch classifier left on any context) */
{await clr();const r=await p.evaluate(()=>{const c=new AudioContext();const o=c.createOscillator();const own=Object.prototype.hasOwnProperty.call(c,'createOscillator');c.close();return{own,named:window.GQ_SFX.play('seal')}});
 const l=await log();A(!r.own,'an AudioContext still has a patched createOscillator');A(r.named&&l.includes('seal'),'GQ_SFX.play(seal) did not play by name '+l)}

/* start a game */
await p.click('#startBtn');await p.waitForTimeout(300);if(await p.$('#confirmNewBtn'))await p.click('#confirmNewBtn');await p.waitForTimeout(300);
if(await p.isVisible('#iov.on'))await p.click('#introGo');await p.waitForTimeout(400);
const finalSetup=()=>p.evaluate(()=>{const S=window.__poly.S,pl=S.players[S.turn];pl.kid=false;pl.seals=[false,false,false,false,false,false];for(let j=1;j<S.set.target;j++)pl.seals[j]=true;S.phase='roll';S.q=null});

/* R2 time's-up horn: list question timeout logs 'timeup', not 'wrong' */
{await p.evaluate(()=>{const S=window.__poly.S;S.phase='roll';S.q=null;window.__poly.ask({c:0,seal:false,types:['list'],d:'mix',quiet:true})});await p.waitForTimeout(200);
 if(await p.$('#goBtn')){await p.click('#goBtn');await p.evaluate(()=>{window.__poly.S.q.timer=2});await clr();await p.waitForFunction(()=>window.__fx.audio.log.includes('timeup')||window.__fx.audio.log.includes('wrong'),null,{timeout:4000}).catch(()=>{});await p.waitForTimeout(300);
  const l=await log();A(l.includes('timeup')&&!l.includes('wrong'),'list timeout should log timeup not wrong: '+l);
  A(await p.evaluate(()=>!document.getElementById('cap').classList.contains('talk')),'host spoke over the time-up horn (no 700 ms wait)');
 }else A(false,'list question missing #goBtn')}

/* R3 lock-in thunk on Lock guesses */
{await p.evaluate(()=>{const S=window.__poly.S;S.phase='roll';S.q=null;window.__poly.ask({c:0,seal:false,types:['closest'],d:'mix',quiet:true})});await p.waitForTimeout(200);
 if(await p.$('#lockBtn')){await p.fill('#g0','1');await clr();await p.click('#lockBtn');await p.waitForTimeout(500);const l=await log();
  A(l[0]==='lock'&&(l.includes('right')||l.includes('wrong')),'lock guesses: expected lock then verdict, got '+l)}else A(false,'closest question missing #lockBtn')}

/* R5 + R1: final seal question (no sting, drumroll), MC lock-in pause, then the real winning-seal path */
{await finalSetup();await clr();
 await p.evaluate(()=>window.__poly.ask({c:0,seal:true,types:['mc'],d:'mix'}));await p.waitForTimeout(500);
 let l=await log();A(!l.includes('sting')&&l.includes('drumroll'),'final question should have no sting, one drumroll: '+l);
 await p.waitForTimeout(400);A(await p.evaluate(()=>window.__music.playing==='finale'),'final question music not finale');
 A(await p.evaluate(()=>!document.getElementById('cap').classList.contains('talk')),'host final line did not wait 1500 ms');
 const j=await p.evaluate(()=>{const S=window.__poly.S;return S.q.opts.indexOf(window.__poly.Q[S.q.i].a)});
 await clr();await p.click(`[data-o="${j}"]`);await p.waitForTimeout(250);l=await log();
 A(l.includes('lock')&&!l.includes('right'),'MC seal pick: lock thunk then a pause expected, got '+l);
 A(await p.evaluate(()=>!window.__poly.S.q.done),'MC suspense: answer resolved before the pause');
 await p.waitForTimeout(1000);l=await log();A(l.includes('right')&&await p.evaluate(()=>window.__poly.S.q.done),'MC seal pick not revealed after pause '+l);
 await clr();await p.evaluate(()=>{window.__t0=performance.now();window.__tw=0;document.addEventListener('gq:win',()=>{window.__t0=performance.now()},{once:true});
   const iv=setInterval(()=>{if(window.__music.playing==='winner'){window.__tw=performance.now()-window.__t0;clearInterval(iv)}},10)});await p.click('#contBtn');
 await p.waitForFunction(()=>window.__tw>0,null,{timeout:1500}).catch(()=>{});
 const dt=Math.round(await p.evaluate(()=>window.__tw||9999));l=await log();const m=await p.evaluate(()=>({pl:window.__music.playing,dip:window.__music.dipUntil||0,now:Date.now()}));
 info.push('winner after '+dt+'ms log '+l);
 A(m.pl==='winner'&&dt<800,'winner cue not playing quickly ('+dt+'ms) '+JSON.stringify(m));A(l.includes('win')&&!l.includes('seal'),'winning seal should log win only: '+l);
 A(!(m.dip>m.now),'winner fanfare is dipped');
 await p.waitForTimeout(2000);A(await p.evaluate(()=>!document.getElementById('cap').classList.contains('talk')),'host win line did not wait for the band')}

/* R6 release: music off -> context suspended, scheduler stopped; on -> running again */
{await p.evaluate(()=>document.querySelector('.fx-gbtn').click());await p.click('#mu-on');await p.waitForTimeout(1300);
 await p.waitForTimeout(500);let st=await p.evaluate(()=>({s:window.__music.state(),sch:window.__music.sched(),pl:window.__music.playing}));A(st.s==='running'&&!st.sch&&!st.pl,'music off should stop every player (the shared engine stays up for effects) '+JSON.stringify(st));
 await p.click('#mu-on');await p.waitForTimeout(800);st=await p.evaluate(()=>({s:window.__music.state(),sch:window.__music.sched(),pl:window.__music.playing}));A(st.s==='running'&&st.sch&&st.pl==='winner','music on should resume '+JSON.stringify(st));
 await p.evaluate(()=>document.querySelector('.fx-gbtn').click())}

/* R6 resume cue state: wager save -> finale; final seal question save -> finale; answered question -> bed */
const resumeWith=async(prep,label,want)=>{await p.click('#againBtn').catch(()=>{});await p.waitForTimeout(200);if(await p.isVisible('#iov.on'))await p.click('#introGo');await p.waitForTimeout(200);
  await finalSetup();await p.evaluate(prep);await p.evaluate(()=>localStorage.setItem('grandquiz-v1',JSON.stringify(window.__poly.S)));
  await p.reload();await p.waitForTimeout(500);await p.mouse.click(5,5);await p.click('#startBtn');await p.waitForTimeout(200);await p.click('#resumeBtn');await p.waitForTimeout(900);
  const m=await p.evaluate(()=>({pl:window.__music.playing,ph:window.__poly.S.phase}));info.push('resume '+label+' '+JSON.stringify(m));A(m.pl===want,'resume '+label+' expected '+want+' got '+JSON.stringify(m))};
await resumeWith(()=>{const S=window.__poly.S;S.phase='wager';S.wg={c:0,safe:3,easy:1}},'wager','finale');
await resumeWith(()=>{window.__poly.ask({c:0,seal:true,types:['mc'],d:'mix'})},'final question','finale');
await resumeWith(()=>{window.__poly.ask({c:0,seal:true,types:['mc'],d:'mix'});const q=window.__poly.S.q;q.done=true;q.ok=false;q.picked=0},'answered','bed');

console.log(info.join('\n'));
if(errs.length){console.log(errs.join('\n'));await b.close();process.exit(1)}
console.log('R3-AUDIO OK');await b.close()})();
