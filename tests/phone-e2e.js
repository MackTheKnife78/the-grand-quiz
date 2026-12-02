// Phone play end to end: local server + laptop page + phones with touch (tap) on several phone sizes.
const {chromium,devices}=require('playwright');const {fork}=require('child_process');const path=require('path');const os=require('os');
const root=process.env.GQ_ROOT||path.resolve(__dirname,'..');
const SHOTS=process.env.SHOTS||'';
(async()=>{
const errs=[];const A=(c,m)=>{if(!c)errs.push('ASSERT '+m)};
const srv=fork(path.join(root,'laptop/tools/phone-server.js'),[String(18000+Math.floor(Math.random()*900)),path.join(root,'laptop')],{silent:true});
const port=await new Promise(r=>srv.on('message',m=>r(m.port)));
const ip=Object.values(os.networkInterfaces()).flat().find(a=>a&&a.family==='IPv4'&&!a.internal);const lan=ip?ip.address:'127.0.0.1';
const b=await chromium.launch();
const host=await b.newPage({viewport:{width:1280,height:720}});host.on('pageerror',e=>errs.push('HOST '+e.message));
await host.goto(`http://localhost:${port}/`);await host.evaluate(()=>localStorage.clear());await host.reload();await host.waitForTimeout(800);
A(await host.isVisible('#phonesBtn'),'Phones button missing on laptop');
A(await host.isVisible('#gqJoin svg'),'QR join card not shown during setup');
const info=await host.evaluate(()=>window.__phones&&window.__phones.info);A(info&&info.url&&info.url.includes('/phone'),'join url missing');
// three players
await host.evaluate(()=>{const ins=[...document.querySelectorAll('#setup input[type=text],#setup input:not([type])')];['Ana','Ben','Cy'].forEach((n,i)=>{if(ins[i]){ins[i].value=n;ins[i].dispatchEvent(new Event('input',{bubbles:true}))}})});
await host.click('#startBtn');await host.waitForTimeout(600);
const sizes=[['iPhone SE',devices['iPhone SE']],['Pixel 7',devices['Pixel 7']],['iPhone 15 Pro Max',devices['iPhone 15 Pro Max']]];
const phones=[];
for(const [nm,d] of sizes){const ctx=await b.newContext({...d});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(nm+' '+e.message));await p.goto(`http://${lan}:${port}/phone`);phones.push({nm,p});}
await phones[0].p.waitForTimeout(1200);
const names=await host.evaluate(()=>window.__poly.S.players.map(p=>p.name));
for(let k=0;k<3;k++){const p=phones[k].p;await p.waitForSelector('[data-seat]',{timeout:5000});await p.tap(`[data-seat="${k}"]`);}
await host.waitForTimeout(1200);
const cl=await host.evaluate(()=>Object.keys(window.__phones.claims).length);A(cl===3,'claims '+cl);
if(SHOTS)for(const {nm,p} of phones)await p.screenshot({path:`${SHOTS}/intro-${nm.replace(/ /g,'_')}.png`});
// intro -> let's play from a phone
await phones[1].p.waitForSelector('[data-a="#introGo"]',{timeout:8000}).catch(()=>errs.push('no intro button on phone'));
await phones[1].p.tap('[data-a="#introGo"]').catch(()=>{});await host.waitForTimeout(900);
A(await host.evaluate(()=>window.__poly.S.phase)==='roll','phase after intro '+await host.evaluate(()=>window.__poly.S.phase));
// play several turns entirely from phones
let answered=0,rolled=0,guessed=0;
for(let step=0;step<60;step++){
  const S=await host.evaluate(()=>{const S=window.__poly.S;return {phase:S.phase,turn:S.turn,q:S.q&&{t:window.__poly.Q[S.q.i].t,done:S.q.done,st:S.q.stealer}}});
  const who=S.phase==='question'&&S.q&&S.q.st!=null?S.q.st:S.turn;const ph=phones[who].p;
  await ph.waitForTimeout(600);
  if(await ph.$('[data-guess]')){ // closest: everyone guesses on their own phone
    for(const {p} of phones){if(await p.$('[data-k="4"]')){await p.tap('[data-k="4"]');await p.tap('[data-k="2"]');await p.tap('[data-guess]');guessed++}}await host.waitForTimeout(800);continue}
  const btns=await ph.$$eval('[data-a]:not([disabled])',bs=>bs.map(b=>b.dataset.a));
  if(!btns.length){await host.waitForTimeout(500);continue}
  const pickA=btns.find(k=>/^o\d/.test(k));
  if(pickA){await ph.tap(`[data-a="${pickA}"]`);await ph.waitForSelector('[data-lock]',{timeout:2000}).catch(()=>errs.push('no lock bar'));
    if(SHOTS&&!answered)await ph.screenshot({path:`${SHOTS}/answer-${phones[who].nm.replace(/ /g,'_')}.png`});
    await ph.tap('[data-lock]');answered++;await host.waitForTimeout(1500);continue}
  const order=['#rollBtn','go','lv1','wg0','#contBtn','#showBtn','jd1','#goBtn','#clueBtn','op'];let k=null;for(const o of order){k=btns.find(x=>x===o||x.startsWith(o));if(k)break}
  k=k||btns[0];
  if(SHOTS&&k==='#contBtn'&&answered===1)await ph.screenshot({path:`${SHOTS}/result-${phones[who].nm.replace(/ /g,'_')}.png`});
  if(k==='#rollBtn'){rolled++;if(SHOTS&&rolled===1)await ph.screenshot({path:`${SHOTS}/roll-${phones[who].nm.replace(/ /g,'_')}.png`})}
  // continue may belong to "all": tap from a different phone to check that works too
  const tapper=k==='#contBtn'?phones[(who+1)%3].p:ph;
  await tapper.waitForSelector(`[data-a="${k}"]:not([disabled])`,{timeout:3000}).catch(()=>{});
  await tapper.tap(`[data-a="${k}"]`).catch(e=>errs.push('tap '+k+' '+e.message.split('\n')[0]));
  await host.waitForTimeout(k==='#rollBtn'?1200:k.startsWith('go')?2600:900);
}
A(rolled>=3,'rolled only '+rolled);A(answered>=2,'answered only '+answered);
// tap targets: every button on each phone is at least 44px tall and fits the screen width
for(const {nm,p} of phones){const bad=await p.$$eval('button',bs=>bs.filter(b=>b.offsetParent).map(b=>{const r=b.getBoundingClientRect();return {h:r.height,w:r.width,r:r.right,t:b.textContent.trim().slice(0,20)}}).filter(r=>r.h<44||r.r>innerWidth+1));
  A(!bad.length,nm+' small/overflowing buttons '+JSON.stringify(bad));
  const ox=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);A(!ox,nm+' horizontal scroll')}
console.log(JSON.stringify({rolled,answered,guessed,claims:3}));
await b.close();srv.kill();
if(errs.length){console.log('FAILED\n'+errs.join('\n'));process.exit(1)}console.log('phone-e2e ok');
})().catch(e=>{console.log('FAILED '+e.stack);process.exit(1)});
