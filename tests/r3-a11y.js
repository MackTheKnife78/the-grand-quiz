// r3 accessibility lane: strip marker, pawn initials, focus flow, modal overlays, live region, list timer, calm mode, large text.
const {chromium}=require('playwright');
const root=process.env.GQ_ROOT;
(async()=>{const b=await chromium.launch();const errs=[];const A=(ok,msg)=>{if(!ok)errs.push('ASSERT '+msg)};
const p=await b.newPage({viewport:{width:1280,height:860}});
p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push('CONSOLE '+m.text())});
await p.goto('file://'+root+'/dist/index.html');await p.waitForTimeout(400);
await p.evaluate(()=>{localStorage.clear()});await p.reload();await p.waitForTimeout(400);
const act=()=>p.evaluate(()=>{const a=document.activeElement;return a?(a.id||a.tagName):null});
// host off keeps the run fast and deterministic
await p.click('#advSet summary');await p.click('[data-k=host] [data-v=off]');
await p.click('[data-k=text] [data-v=l]');
await p.click('#startBtn');await p.waitForTimeout(300);

/* 3a. roll call ends -> focus on Roll */
await p.click('#introGo');await p.waitForTimeout(150);
A(await act()==='rollBtn','focus after roll call is '+await act());

/* 2. every pawn shows a letter */
{const r=await p.$$eval('.pawn',x=>x.map(e=>e.textContent.trim()));A(r.length===3&&r.every(t=>t.length>=1),'pawn initials '+JSON.stringify(r))}

/* 4. modal overlay: Tab never reaches the header while a question is open */
await p.evaluate(()=>window.__poly.ask({c:0,seal:false,types:['mc'],d:'mix',quiet:true}));await p.waitForTimeout(150);
A(await p.evaluate(()=>document.querySelector('header.top').inert&&document.querySelector('main.wrap').inert),'header/main not inert under question');
A(await p.getAttribute('#qcard','role')==='dialog'&&await p.getAttribute('#qcard','aria-modal')==='true','qcard not role=dialog aria-modal');
{let bad=0;for(let i=0;i<20;i++){await p.keyboard.press('Tab');if(await p.evaluate(()=>!!(document.activeElement&&document.activeElement.closest('header.top,main.wrap'))))bad++}A(!bad,'Tab reached header/board '+bad+' times')}

/* 1. strip: NOW marker in text, 24px with Large text */
{const r=await p.evaluate(()=>{const n=document.querySelector('#qstrip .qs.now');return n?{t:n.textContent,fs:parseFloat(getComputedStyle(n).fontSize),others:[...document.querySelectorAll('#qstrip .qs:not(.now)')].some(e=>/NOW/.test(e.textContent))}:null});
 A(r&&/NOW/.test(r.t)&&/▶/.test(r.t),'strip marker text '+JSON.stringify(r));A(r&&r.fs>=24,'strip font with gq-big '+(r&&r.fs));A(r&&!r.others,'NOW shown on a non-current pill')}
await p.setViewportSize({width:390,height:844});await p.waitForTimeout(100);
{const fs=await p.evaluate(()=>parseFloat(getComputedStyle(document.querySelector('#qstrip .qs')).fontSize));A(fs>=12&&fs<=16,'phone strip font '+fs)}
await p.setViewportSize({width:1280,height:860});

/* 5. one persistent live region; rebuilt nodes carry no aria-live */
A(!(await p.$('#hub [aria-live], #qcard [aria-live]')),'aria-live on a rebuilt node');
await p.evaluate(()=>{window.__srNode=document.getElementById('sr')});
/* 3b. Continue -> focus on Roll (right answer = same player rolls again) */
await p.evaluate(()=>{const P=window.__poly,S=P.S,q=P.Q[S.q.i];const j=S.q.opts.indexOf(q.a);document.querySelector(`[data-o="${j}"]`).click()});await p.waitForTimeout(100);
await p.click('#contBtn');await p.waitForTimeout(150);
A(await act()==='rollBtn','focus after Continue is '+await act());
// wrong true/false answer ends the turn: "Over to" lands in the same #sr node
await p.evaluate(()=>window.__poly.ask({c:1,seal:false,types:['tf'],d:'mix',quiet:true}));await p.waitForTimeout(100);
await p.evaluate(()=>{const P=window.__poly,S=P.S,q=P.Q[S.q.i];const j=S.q.opts.findIndex(o=>o!==q.a);document.querySelector(`[data-o="${j}"]`).click()});await p.waitForTimeout(100);
await p.click('#contBtn');await p.waitForTimeout(150);
{const r=await p.evaluate(()=>({same:document.getElementById('sr')===window.__srNode,t:document.getElementById('sr').textContent,live:document.getElementById('sr').getAttribute('aria-live')}));
 A(r.same,'#sr node replaced');A(/Over to/.test(r.t),'#sr text '+JSON.stringify(r.t));A(r.live==='polite','#sr aria-live '+r.live)}
A(await act()==='rollBtn','focus after turn end is '+await act());

/* 3c. closest: focus g0, Enter moves on, last goes to Lock; non-numbers are refused */
await p.evaluate(()=>{const S=window.__poly.S;S.turn=0;window.__poly.ask({c:0,seal:false,types:['closest'],d:'mix',quiet:true})});await p.waitForTimeout(150);
A(await act()==='g0','closest focus is '+await act());
await p.keyboard.type('abc');await p.keyboard.press('Enter');A(await act()==='g1','Enter in g0 went to '+await act());
await p.keyboard.type('12');await p.keyboard.press('Enter');A(await act()==='g2','Enter in g1 went to '+await act());
await p.keyboard.type('13');await p.keyboard.press('Enter');A(await act()==='lockBtn','Enter in last guess went to '+await act());
await p.keyboard.press('Enter');await p.waitForTimeout(100);
{const r=await p.evaluate(()=>({done:window.__poly.S.q.done,note:(document.querySelector('#qcard .gbad')||{}).textContent,a:document.activeElement.id}));
 A(r.done===false,'non-number guess was locked');A(r.note==='Numbers only','no Numbers only note '+r.note);A(r.a==='g0','focus not back on bad guess '+r.a)}
await p.fill('#g0','about 50');await p.fill('#g1','$1,000');await p.fill('#g2','~30');await p.click('#lockBtn');await p.waitForTimeout(100);
{const r=await p.evaluate(()=>{const s=window.__poly.S.q;return{done:s.done,g:s.guesses}});A(r.done&&r.g[0]==='50'&&r.g[1]==='1000'&&r.g[2]==='30','cleaned guesses '+JSON.stringify(r))}
await p.click('#contBtn');await p.waitForTimeout(100);

/* 3d. level / oppick: card focused; keys 1-5 pick a rival subject */
await p.evaluate(()=>{const P=window.__poly,S=P.S,pl=S.players[S.turn];pl.kid=false;pl.seals=[false,false,true,true,false,false];pl.pos=0;S.phase='moving';P.land()});await p.waitForTimeout(100);
{const ph=await p.evaluate(()=>window.__poly.S.phase);A(ph==='oppick','expected oppick, got '+ph);A(await act()==='qcard','oppick focus '+await act());
 const want=await p.evaluate(()=>+document.querySelectorAll('#qcard [data-op]')[1].dataset.op);await p.keyboard.press('2');await p.waitForTimeout(100);
 const got=await p.evaluate(()=>{const S=window.__poly.S;return S.wg?S.wg.c:S.q?S.q.c:-1});A(got===want,'key 2 on oppick picked '+got+' not '+want);
 const ph2=await p.evaluate(()=>window.__poly.S.phase);A(ph2==='wager'||ph2==='question','after oppick phase '+ph2);if(ph2==='wager')A(await act()==='qcard','wager focus '+await act())}
await p.evaluate(()=>{const P=window.__poly,S=P.S;S.q=null;S.wg=null;S.phase='moving';S.players[S.turn].pos=1;S.players[S.turn].kid=false;P.land()});await p.waitForTimeout(100);
if(await p.evaluate(()=>window.__poly.S.phase==='level'))A(await act()==='qcard','level focus '+await act());

/* 3e. winner screen focuses Play again; 8. large text on stats header */
await p.evaluate(()=>{document.getElementById('qov').classList.remove('on');window.__poly.showWin(0)});await p.waitForTimeout(150);
A(await act()==='againBtn','win focus '+await act());
{const r=await p.evaluate(()=>{const c=getComputedStyle(document.querySelector('#win .stats th'));return{fs:parseFloat(c.fontSize),op:+c.opacity}});A(r.fs>=15&&r.op>=.85,'stats th '+JSON.stringify(r))}
await p.click('#againBtn');await p.waitForTimeout(150);
{const r=await p.evaluate(()=>{const c=getComputedStyle(document.querySelector('.rc-k'));return{fs:parseFloat(c.fontSize),op:+c.opacity}});A(r.fs>=15&&r.op>=.85,'.rc-k '+JSON.stringify(r))}
await p.click('#introGo');await p.waitForTimeout(100);
await p.evaluate(()=>{window.__poly.S.turn=0;window.__poly.ask({c:2,seal:false,types:['closest'],d:'mix',quiet:true})});await p.waitForTimeout(100);
for(let j=0;j<3;j++)await p.fill('#g'+j,String(10+j*5));await p.click('#lockBtn');await p.waitForTimeout(100);
{const r=await p.evaluate(()=>{const e=document.querySelector('.nldot span');if(!e)return null;const c=getComputedStyle(e);return{fs:parseFloat(c.fontSize),op:+c.opacity}});A(r&&r.fs>=15&&r.op>=.85,'.nldot span '+JSON.stringify(r))}
await p.click('#contBtn');await p.waitForTimeout(300);

/* 3f. resume -> focus on Roll */
{const sv=await p.evaluate(()=>localStorage.getItem('grandquiz-v1'));A(sv&&!/"phase":"over"/.test(sv),'no resumable save: '+(sv||'').slice(0,60)+' phase '+await p.evaluate(()=>window.__poly.S.phase))}
await p.reload();await p.waitForTimeout(400);await p.click('#resumeBtn',{timeout:5000});await p.waitForTimeout(150);
if(await p.evaluate(()=>window.__poly.S.phase==='roll'))A(await act()==='rollBtn','resume focus '+await act());else errs.push('ASSERT resume phase not roll');

/* 6. list timer: Relaxed 40 s; kids always relaxed; Off has no clock */
const listQ=()=>p.evaluate(()=>{const S=window.__poly.S;S.q=null;S.phase='roll';window.__poly.ask({c:3,seal:false,types:['list'],d:'mix',quiet:true})});
await p.click('#newBtn');await p.waitForTimeout(150);if(!(await p.isVisible('[data-k=timer]')))await p.click('#advSet summary');
await p.click('[data-k=timer] [data-v="40"]');
A(await p.evaluate(()=>JSON.parse(localStorage.getItem('grandquiz-v1-set')).timer)===40,'timer setting not saved');
await p.click('#startBtn');if(await p.isVisible('#confirmNewBtn'))await p.click('#confirmNewBtn');await p.waitForTimeout(150);await p.click('#introGo');
await listQ();await p.waitForTimeout(100);
A(/40 seconds/.test(await p.textContent('#goBtn')),'go button '+await p.textContent('#goBtn'));
await p.click('#goBtn');await p.waitForTimeout(150);
{const r=await p.evaluate(()=>({t:window.__poly.S.q.tmax,set:window.__poly.S.set.timer}));A(r.t===40&&r.set===40,'relaxed timer '+JSON.stringify(r))}
await p.click('#showBtn');
// normal 20 s but a kid player gets 40
await p.evaluate(()=>{const S=window.__poly.S;S.set.timer=20;S.players[S.turn].kid=true});await listQ();await p.waitForTimeout(100);await p.click('#goBtn');await p.waitForTimeout(100);
A(await p.evaluate(()=>window.__poly.S.q.tmax)===40,'kid list timer not relaxed');await p.click('#showBtn');
await p.evaluate(()=>{const S=window.__poly.S;S.set.timer=0;S.players[S.turn].kid=false});await listQ();await p.waitForTimeout(100);
A(!(await p.$('#goBtn'))&&!!(await p.$('#showBtn')),'timer Off still shows a countdown');
// countdown waits for the host line: host on with a voice that never ends, so the "Go!" line runs to its safety timeout
await p.evaluate(()=>{const S=window.__poly.S;S.set.timer=20;S.q=null;S.phase='roll';document.getElementById('qov').classList.remove('on');speechSynthesis.speak=()=>{}});await p.waitForTimeout(50);
await p.click('#muteBtn');await listQ();await p.waitForTimeout(100);await p.click('#goBtn');await p.waitForTimeout(1600);
{const r=await p.evaluate(()=>({t:window.__poly.S.q.timer,go:!!window.__poly.S.q.tgo}));A(r.t===20&&!r.go,'clock ran while the host spoke '+JSON.stringify(r))}
await p.waitForFunction(()=>window.__poly.S.q.tgo,null,{timeout:10000}).catch(()=>{});await p.waitForTimeout(1200);
{const r=await p.evaluate(()=>({t:window.__poly.S.q.timer,go:!!window.__poly.S.q.tgo}));A(r.go&&r.t<20,'clock did not start after the line '+JSON.stringify(r))}
await p.click('#showBtn');await p.evaluate(()=>{const S=window.__poly.S;S.q=null;S.phase='roll';document.getElementById('qov').classList.remove('on')});await p.waitForTimeout(50);await p.click('#muteBtn');

/* 7. calm mode: no shake, no thud on seal */
await p.evaluate(()=>{localStorage.setItem('grandquiz-fx',JSON.stringify({mode:'calm',vol:.8,cb:false}))});
await p.reload();await p.waitForTimeout(400);
await p.click('#resumeBtn').catch(()=>{});await p.waitForTimeout(150);
A(await p.evaluate(()=>document.body.classList.contains('fx-calm')),'calm class missing');
await p.evaluate(()=>{window.__cls=[];new MutationObserver(m=>m.forEach(x=>{const c=x.target.className;if(typeof c==='string'&&/fx-shake|fx-thud|fx-punch/.test(c))window.__cls.push(c)})).observe(document.body,{subtree:true,attributes:true,attributeFilter:['class']});
  const S=window.__poly.S;S.q=null;S.phase='roll';window.__poly.ask({c:0,seal:false,types:['mc'],d:'mix',quiet:true})});await p.waitForTimeout(100);
await p.evaluate(()=>{const P=window.__poly,S=P.S,q=P.Q[S.q.i];const j=S.q.opts.findIndex(o=>o!==q.a);document.querySelector(`[data-o="${j}"]`).click()});await p.waitForTimeout(200);
await p.evaluate(()=>{window.__fx.wrong();window.__fx.seal({name:'Red',col:'#ff4d5a'},0)});await p.waitForTimeout(900);
{const r=await p.evaluate(()=>({cls:window.__cls,rays:getComputedStyle(document.querySelector('#fx-seal .rays')).display}));A(!r.cls.length,'calm mode motion classes '+JSON.stringify(r.cls));A(r.rays==='none','calm seal rays '+r.rays)}

console.log(errs.join('\n'));if(errs.length){process.exitCode=1;console.log('R3-A11Y FAILED '+errs.length)}else console.log('R3-A11Y OK');await b.close()})();
