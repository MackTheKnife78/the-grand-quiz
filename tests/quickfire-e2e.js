// Quick-Fire Round end to end: local server + big-screen page + three phones (touch) answering the same questions.
// Checks: phones on /phone follow the laptop into Quick-Fire, joining by name, answers are hidden until the reveal,
// one point per right answer, ties broken by speed, a late or doubled answer is ignored, and the final screen.
const {chromium,devices}=require('playwright');const {fork}=require('child_process');const path=require('path');const os=require('os');
const root=process.env.GQ_ROOT||path.resolve(__dirname,'..');
const SHOTS=process.env.SHOTS||'';
(async()=>{
const errs=[];const A=(c,m)=>{if(!c)errs.push('ASSERT '+m)};
const srv=fork(path.join(root,'laptop/tools/phone-server.js'),[String(18000+Math.floor(Math.random()*900)),path.join(root,'laptop')],{silent:true});
const port=await new Promise(r=>srv.on('message',m=>r(m.port)));
const ip=Object.values(os.networkInterfaces()).flat().find(a=>a&&a.family==='IPv4'&&!a.internal);const lan=ip?ip.address:'127.0.0.1';
const b=await chromium.launch();
try{
const host=await b.newPage({viewport:{width:1366,height:768}});host.on('pageerror',e=>errs.push('HOST '+e.message));
// board game first: the Quick-Fire button is there and switches the same tab
await host.goto(`http://localhost:${port}/`);await host.evaluate(()=>localStorage.clear());await host.reload();await host.waitForTimeout(900);
A(await host.isVisible('#quickSetup'),'Quick-Fire button missing on the setup screen');
// a phone opened on the board game's join link before the switch
const sizes=[['iPhone SE',devices['iPhone SE']],['Pixel 7',devices['Pixel 7']],['iPhone 15 Pro Max',devices['iPhone 15 Pro Max']]];
const phones=[];
for(const [nm,d] of sizes){const ctx=await b.newContext({...d});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(nm+' '+e.message));phones.push({nm,p})}
await phones[0].p.goto(`http://${lan}:${port}/phone`);await phones[0].p.waitForTimeout(600);
await host.click('#quickSetup');await host.waitForURL(/quickfire\.html/);await host.waitForTimeout(900);
A(await host.isVisible('.qrbox svg'),'QR code not on the Quick-Fire lobby');
A(await host.isDisabled('#startBtn'),'Start should wait for players');
await phones[0].p.waitForURL(/quickfire-phone\.html/,{timeout:6000}).catch(()=>errs.push('board phone did not follow into Quick-Fire'));
for(const k of [1,2])await phones[k].p.goto(`http://${lan}:${port}/phone`);
const names=['Ana','Ben','Ana'];
for(let k=0;k<3;k++){const p=phones[k].p;await p.waitForSelector('#nm',{timeout:8000});await p.fill('#nm',names[k]);await p.tap('#jf button[type=submit]')}
await host.waitForTimeout(1500);
const pl=await host.evaluate(()=>window.__qf.players.map(p=>p.name));
A(pl.length===3,'players joined '+pl.length);A(new Set(pl).size===3,'duplicate names not separated: '+pl.join(','));
for(const {p} of phones)A(/You.re in/i.test(await p.textContent('#banner')),'phone lobby banner');
if(SHOTS){await host.screenshot({path:`${SHOTS}/qf-lobby.png`});await phones[1].p.screenshot({path:`${SHOTS}/qf-phone-lobby.png`})}
// settings: 5 questions, 10 s, voice off (keeps the test fast)
await host.click('[data-set="count"][data-v="5"]');await host.click('[data-set="secs"][data-v="10"]');
await host.evaluate(()=>{window.__qf.P.voice=false});
await host.click('#startBtn');
const devs=await Promise.all(phones.map(x=>x.p.evaluate(()=>window.__qfp.dev)));
// per question: phone 0 answers right fast, phone 1 answers right slower (or wrong on Q2), phone 2 answers wrong (and never on Q4)
const expect={};devs.forEach(d=>expect[d]=0);
for(let n=1;n<=5;n++){
  await host.waitForFunction(k=>window.__qf.G.phase==='ask'&&window.__qf.qi===k-1,n,{timeout:20000});
  // the phone must not know the answer yet
  const snap=await host.evaluate(()=>window.__qf.snapshot());A(snap.right==null&&snap.answer==null,'answer leaked before reveal on Q'+n);
  const right=await host.evaluate(()=>window.__qf.cur.right),nopt=await host.evaluate(()=>window.__qf.cur.opts.length);
  const wrong=(right+1)%nopt;
  const tapAns=async(k,o)=>{const p=phones[k].p;await p.waitForSelector(`.o[data-o="${o}"]`,{timeout:6000});await p.tap(`.o[data-o="${o}"]`);await p.tap('#lockBtn')};
  if(n===1&&SHOTS){await phones[0].p.waitForSelector('.o',{timeout:6000});await phones[0].p.screenshot({path:`${SHOTS}/qf-phone-ask.png`});await host.screenshot({path:`${SHOTS}/qf-ask.png`})}
  await tapAns(0,right);expect[devs[0]]++;
  await host.waitForTimeout(300);
  if(n===2){await tapAns(1,wrong)}else{await tapAns(1,right);expect[devs[1]]++}
  if(n!==4)await tapAns(2,wrong);
  // a doubled / changed answer from phone 0 is ignored
  await phones[0].p.evaluate(([o,q])=>fetch('/api/act',{method:'POST',body:JSON.stringify({dev:window.__qfp.dev,k:'ans',qn:q,o})}),[(right+1)%nopt,n-1]);
  if(n===4){await host.evaluate(()=>window.__qf.skip())}// nobody waits for phone 2 in the test
  await host.waitForFunction(()=>window.__qf.G.phase==='reveal',null,{timeout:20000});
  await host.waitForTimeout(700);
  const v=await phones[0].p.textContent('.verdict').catch(()=>'');A(/Correct/.test(v),'phone 0 verdict Q'+n+': '+v);
  const v2=await phones[2].p.textContent('.verdict').catch(()=>'');A(n===4?/No answer/.test(v2):/Not this time/.test(v2),'phone 2 verdict Q'+n+': '+v2);
  if(n===2&&SHOTS){await host.screenshot({path:`${SHOTS}/qf-reveal.png`});await phones[1].p.screenshot({path:`${SHOTS}/qf-phone-reveal.png`})}
  // late answer after the reveal is ignored
  await phones[2].p.evaluate(([o,q])=>fetch('/api/act',{method:'POST',body:JSON.stringify({dev:window.__qfp.dev,k:'ans',qn:q,o})}),[right,n-1]);
  await host.evaluate(()=>window.__qf.skip());
}
await host.waitForFunction(()=>window.__qf.G.phase==='final',null,{timeout:20000});await host.waitForTimeout(1200);
const fin=await host.evaluate(()=>window.__qf.players.map(p=>({dev:p.dev,score:p.score,time:p.time})));
for(const f of fin)A(f.score===expect[f.dev],`score ${f.score} expected ${expect[f.dev]}`);
A(/Ana wins/.test(await host.textContent('.huge')),'winner title: '+await host.textContent('.huge'));
const r0=await phones[0].p.textContent('.rank');A(/1st/.test(r0),'phone 0 rank '+r0);
const r2=await phones[2].p.textContent('.rank');A(/3rd/.test(r2),'phone 2 rank '+r2);
if(SHOTS){await host.screenshot({path:`${SHOTS}/qf-final.png`});await phones[0].p.screenshot({path:`${SHOTS}/qf-phone-final.png`})}
// tie on points broken by speed: play again with both right every time, phone 1 always slower
await host.click('#againBtn');
for(let n=1;n<=5;n++){await host.waitForFunction(k=>window.__qf.G.phase==='ask'&&window.__qf.qi===k-1,n,{timeout:20000});
  const right=await host.evaluate(()=>window.__qf.cur.right);
  for(const k of [1,0]){const p=phones[k].p;await p.waitForSelector(`.o[data-o="${right}"]`,{timeout:6000});await p.tap(`.o[data-o="${right}"]`);if(k===1)await p.waitForTimeout(400);await p.tap('#lockBtn')}
  await host.evaluate(()=>window.__qf.skip());await host.waitForFunction(()=>window.__qf.G.phase==='reveal',null,{timeout:20000});await host.evaluate(()=>window.__qf.skip())}
await host.waitForFunction(()=>window.__qf.G.phase==='final',null,{timeout:20000});await host.waitForTimeout(800);
const t=await host.evaluate(()=>({tie:window.__qf.G.tie,first:[...window.__qf.players].sort((a,b)=>b.score-a.score||a.time-b.time)[0].dev}));
A(t.tie,'tie not detected');A(t.first===devs[0],'speed tie-break wrong');
// back to the lobby, then the board game: phones follow back
await host.click('#lobbyBtn');await host.waitForTimeout(400);A(await host.isVisible('.qrbox'),'lobby after Change players');
await host.click('#boardBtn');await host.waitForURL(u=>!/quickfire/.test(u.toString()));
await phones[0].p.waitForURL(/\/phone$/,{timeout:8000}).catch(()=>errs.push('phone did not follow back to the board game'));
}catch(e){errs.push('Error: '+e.message)}
await b.close();srv.kill();
if(errs.length){console.log('FAILED\n'+errs.join('\n'));process.exit(1)}
console.log('quickfire e2e ok: 3 phones, 10 questions, scoring, tie-break, mode switch');
})();
