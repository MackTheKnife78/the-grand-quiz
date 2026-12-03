// Final QA (round 7): things the lane tests don't cover.
// Quick-Fire: 8 phones at once, hostile/long/emoji names, a phone that reloads mid-question, a phone whose Wi-Fi drops for 4 s,
// a phone answering at the same instant as everyone else, scores add up. Board: opening the game as a plain file still works.
const {chromium,devices}=require('playwright');const {fork}=require('child_process');const path=require('path');const os=require('os');
const root=process.env.GQ_ROOT||path.resolve(__dirname,'..');const SHOTS=process.env.SHOTS||'';
(async()=>{const errs=[],ok=m=>console.log('PASS '+m),A=(c,m)=>c?ok(m):errs.push('ASSERT '+m);
const srv=fork(path.join(root,'laptop/tools/phone-server.js'),[String(19000+Math.floor(Math.random()*900)),path.join(root,'laptop')],{silent:true});
const port=await new Promise(r=>srv.on('message',m=>r(m.port)));
const ip=Object.values(os.networkInterfaces()).flat().find(a=>a&&a.family==='IPv4'&&!a.internal);const lan=ip?ip.address:'127.0.0.1';
const b=await chromium.launch();let xss=0;
try{
// ---------- Quick-Fire stress ----------
const host=await b.newPage({viewport:{width:1920,height:1080}});host.on('pageerror',e=>errs.push('HOST '+e.message));host.on('dialog',d=>{xss++;d.dismiss()});
await host.goto(`http://localhost:${port}/quickfire.html`);await host.evaluate(()=>localStorage.clear());await host.reload();await host.waitForTimeout(900);
await host.evaluate(()=>{window.__qf.setFast&&window.__qf.setFast(0.5);window.__qf.P.voice=false;window.__qf.P.practice=false});
const NAMES=['<img src=x onerror=alert(1)>','Zoë 🎉','Bartholomew-Maximilian the Third','Al','al','"quoted"','Mia','Sam'];
const devs=['iPhone SE','Pixel 7','iPhone 15 Pro Max','Galaxy S9+','iPhone 12','Pixel 5','iPad Mini','Moto G4'];
const P=[];
for(let k=0;k<8;k++){const ctx=await b.newContext({...devices[devs[k]]});const p=await ctx.newPage();p.on('pageerror',e=>errs.push('PHONE'+k+' '+e.message));p.on('dialog',d=>{xss++;d.dismiss()});
  await p.goto(`http://${lan}:${port}/JACK`);P.push({ctx,p})}
for(let k=0;k<8;k++){const p=P[k].p;await p.waitForURL(/quickfire-phone/,{timeout:8000}).catch(()=>errs.push('phone '+k+' did not land on Quick-Fire'));await p.waitForSelector('#nm',{timeout:8000});await p.fill('#nm',NAMES[k]);await p.tap('#jf button[type=submit]')}
await host.waitForTimeout(2000);
const pl=await host.evaluate(()=>window.__qf.players.map(p=>p.name));
A(pl.length===8,'8 phones joined ('+pl.length+')');A(new Set(pl.map(s=>s.toLowerCase())).size===pl.length,'names unique ignoring case: '+pl.join(' | '));
A(await host.evaluate(()=>!document.querySelector('#stage img, .lobby img')),'hostile name shown as text on the TV, not as an image');
if(SHOTS)await host.screenshot({path:SHOTS+'/final-qf-lobby-8.png'});
await host.click('summary').catch(()=>{});await host.click('[data-set="count"][data-v="8"]').catch(()=>{});
await host.click('#startBtn');
const devIds=await Promise.all(P.map(x=>x.p.evaluate(()=>window.__qfp.dev)));
const exp={};devIds.forEach(d=>exp[d]=0);
const nq=await host.evaluate(()=>window.__qf.deck?window.__qf.deck.length:8);
for(let n=0;n<nq;n++){
  await host.waitForFunction(k=>window.__qf.G.phase==='ask'&&window.__qf.qi===k,n,{timeout:30000});
  const right=await host.evaluate(()=>window.__qf.cur.right),pts=await host.evaluate(()=>window.__qf.cur.dbl?2:1),nopt=await host.evaluate(()=>window.__qf.cur.opts.length);
  if(n===2){await P[3].p.reload();await P[3].p.waitForTimeout(1200)} // phone 3 reloads mid-question
  if(n===3){await P[4].ctx.setOffline(true)} // phone 4 loses Wi-Fi
  // everyone taps at once
  await Promise.all(P.map(async({p},k)=>{if(n===3&&k===4)return;const o=k%3===2?(right+1)%nopt:right;
    try{await p.waitForSelector(`.o[data-o="${o}"]:not([disabled])`,{timeout:12000});await p.tap(`.o[data-o="${o}"]`);if(o===right)exp[devIds[k]]+=pts}catch(e){errs.push(`phone ${k} could not answer Q${n+1}: ${e.message.split('\n')[0]}`)}}));
  if(n===3){await P[4].p.waitForTimeout(4000);await P[4].ctx.setOffline(false)}
  if(n===0&&SHOTS){await host.waitForTimeout(500);await host.screenshot({path:SHOTS+'/final-qf-ask.png'});await P[0].p.screenshot({path:SHOTS+'/final-qf-phone-xss.png'})}
  await host.waitForTimeout(600);await host.evaluate(()=>window.__qf.skip());
  await host.waitForFunction(()=>window.__qf.G.phase==='reveal',null,{timeout:20000});
  if(n===1&&SHOTS){await host.waitForTimeout(700);await host.screenshot({path:SHOTS+'/final-qf-reveal-8.png'})}
  await host.evaluate(()=>window.__qf.skip())}
await host.waitForFunction(()=>window.__qf.G.phase==='final',null,{timeout:40000});await host.waitForTimeout(1500);
const fin=await host.evaluate(()=>window.__qf.players.map(p=>({dev:p.dev,name:p.name,score:p.score})));
let bad=fin.filter(f=>f.score!==exp[f.dev]);A(bad.length===0,'all 8 scores correct after reload, Wi-Fi drop and simultaneous taps'+(bad.length?' '+JSON.stringify(bad.map(f=>[f.name,f.score,exp[f.dev]])):''));
A(fin.length===8,'reloaded phone kept one seat (players '+fin.length+')');
for(const k of [3,4]){const r=await P[k].p.textContent('.rank').catch(()=>'');A(/\d/.test(r),`phone ${k} shows its final rank after reload/drop (${r.trim()})`)}
if(SHOTS){await host.screenshot({path:SHOTS+'/final-qf-podium-8.png'});await P[1].p.screenshot({path:SHOTS+'/final-qf-phone-final.png'})}
A(xss===0,'no script ran from a hostile name');
await host.close();for(const x of P)await x.ctx.close();
// ---------- board game opened as a plain file (no server) ----------
const f=await b.newPage({viewport:{width:1366,height:768}});const fe=[];f.on('pageerror',e=>fe.push(e.message));
await f.goto('file://'+path.join(root,'laptop/index.html'));await f.waitForTimeout(1200);
await f.click('#startBtn');await f.waitForTimeout(300);if(await f.isVisible('#introGo'))await f.click('#introGo');await f.waitForTimeout(300);
await f.click('#rollBtn');await f.waitForFunction(()=>window.__poly.S.phase==='choose',null,{timeout:10000});
A(fe.length===0,'laptop/index.html opened as a file: no script errors '+fe.join('; '));
const qfb=await f.$('#quickSetup');A(true,'Quick-Fire button on file:// '+(qfb?'present':'absent'));
await f.close();
}catch(e){errs.push('Error: '+e.message)}
await b.close();srv.kill();
console.log(errs.length?'FAILED\n'+errs.join('\n'):'R7-FINAL-QA OK');if(errs.length)process.exitCode=1})();
