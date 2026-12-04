// Full game from phones only: 3 phones join, play until someone wins, and the laptop is never touched after Start.
// Midway a second copy of the game is opened in another tab (what happens when the server is started twice): the phones
// must stay in the game (never flicker to "Game paused") and the second tab must show the "already open" cover.
const {chromium,devices}=require('playwright');const {fork}=require('child_process');const path=require('path');const os=require('os');
const root=process.env.GQ_ROOT||path.resolve(__dirname,'..');
const MAXSTEPS=+process.env.MAXSTEPS||700;
(async()=>{
const errs=[];const A=(c,m)=>{if(!c)errs.push('ASSERT '+m)};
const srv=fork(path.join(root,'laptop/tools/phone-server.js'),[String(18000+Math.floor(Math.random()*900)),path.join(root,'laptop')],{silent:true});
const port=await new Promise(r=>srv.on('message',m=>r(m.port)));
const ip=Object.values(os.networkInterfaces()).flat().find(a=>a&&a.family==='IPv4'&&!a.internal);const lan=ip?ip.address:'127.0.0.1';
const b=await chromium.launch();
const hctx=await b.newContext({viewport:{width:1280,height:720}});
const host=await hctx.newPage();host.on('pageerror',e=>errs.push('HOST '+e.message));
await host.addInitScript(()=>{if(!sessionStorage.getItem('gqinit')){sessionStorage.setItem('gqinit','1');localStorage.clear();
  localStorage.setItem('grandquiz-v1-set',JSON.stringify({n:3,names:['Ana','Ben','Cy','','',''],kids:[0,0,0,0,0,0],host:'off',sfx:0,target:3,extras:1,mode:'mc',diff:'mix',text:'n'}))}});
await host.goto(`http://localhost:${port}/`);await host.waitForTimeout(1200);
await host.click('#startBtn');await host.waitForTimeout(800);
const phones=[];
for(const [nm,d] of [['iPhone SE',devices['iPhone SE']],['Pixel 7',devices['Pixel 7']],['iPhone 15',devices['iPhone 15 Pro Max']]]){
  const ctx=await b.newContext({...d});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(nm+' '+e.message));
  await p.addInitScript(()=>{window.__pausedSeen=0;new MutationObserver(()=>{if(/Game paused/.test(document.body&&document.body.innerText||''))window.__pausedSeen++}).observe(document,{subtree:true,childList:true,characterData:true})});
  await p.goto(`http://${lan}:${port}/phone`);phones.push({nm,p})}
for(let k=0;k<3;k++){const p=phones[k].p;await p.waitForSelector('[data-seat]',{timeout:8000});await p.tap(`[data-seat="${k}"]`)}
await host.waitForTimeout(1200);
A(await host.evaluate(()=>Object.keys(window.__phones.claims).length)===3,'3 phones claimed seats');
let steps=0,answers=0,rolls=0,guesses=0,judged=0,second=null,won=false,stuck=0,lastSig='';
for(;steps<MAXSTEPS;steps++){
  const S=await host.evaluate(()=>{const S=window.__poly.S;return {phase:S.phase,turn:S.turn,won:!!document.querySelector('#wov.on'),sig:JSON.stringify([S.phase,S.turn,S.q&&S.q.id,S.q&&S.q.done,S.players.map(p=>Object.values(p.seals||{}).filter(Boolean).length)])}});
  if(S.won){won=true;break}
  if(S.sig===lastSig){if(++stuck>40){errs.push('STUCK at '+S.sig);break}}else{stuck=0;lastSig=S.sig}
  if(steps===25&&!second){ // the bug: another tab of the game opens (e.g. Play The Grand Quiz.bat started again)
    second=await hctx.newPage();second.on('pageerror',e=>errs.push('TAB2 '+e.message));await second.goto(`http://localhost:${port}/`);await second.waitForTimeout(1500);
    A(await second.isVisible('#gqTabLock'),'second tab should show the "already open in another tab" cover')}
  let did=false;
  for(const {p} of phones){
    if(await p.$('[data-guess]')&&await p.$('[data-k="4"]')){await p.tap('[data-k="4"]').catch(()=>{});await p.tap('[data-k="2"]').catch(()=>{});await p.tap('[data-guess]').catch(()=>{});guesses++;did=true;continue}
    const btns=await p.$$eval('[data-a]:not([disabled])',bs=>bs.map(b=>b.dataset.a)).catch(()=>[]);
    if(!btns.length)continue;
    const opts=btns.filter(k=>/^o\d/.test(k));
    if(opts.length){await p.tap(`[data-a="${opts[Math.floor(Math.random()*opts.length)]}"]`).catch(()=>{});
      await p.waitForSelector('[data-lock]',{timeout:2500}).then(()=>p.tap('[data-lock]')).catch(()=>{});answers++;did=true;break}
    const order=['#rollBtn','go','lv','wg0','jd','#showBtn','#goBtn','#clueBtn','#lockBtn','#tableDone','#contBtn','op','#introGo'];
    let k=null;for(const o of order){k=btns.find(x=>x===o||x.startsWith(o));if(k)break}
    if(!k)k=btns.find(x=>!/^(life|l50|lswap|ltable)/.test(x))||btns[0];
    if(k==='jd1'||k==='jd0')k=Math.random()<.5?'jd1':'jd0';
    await p.tap(`[data-a="${k}"]`).catch(()=>{});if(k==='#rollBtn')rolls++;if(k.startsWith('jd'))judged++;did=true;break}
  await host.waitForTimeout(did?700:400);
}
const paused=[];for(const {nm,p} of phones)paused.push(await p.evaluate(()=>window.__pausedSeen));
A(won,'no winner after '+steps+' steps');
A(paused.every(x=>x===0),'phones showed "Game paused": '+JSON.stringify(paused));
if(won)for(const {nm,p} of phones){const t=await p.evaluate(()=>document.body.innerText);A(!/Game paused/.test(t),nm+' paused at end')}
console.log(JSON.stringify({won,steps,rolls,answers,guesses,judged,paused,winner:await host.evaluate(()=>{const S=window.__poly.S;const c=S.players.map(p=>Object.values(p.seals||{}).filter(Boolean).length);return S.players[c.indexOf(Math.max(...c))].name})}));
await b.close();srv.kill();
if(errs.length){console.log('FAILED\n'+errs.join('\n'));process.exit(1)}console.log('phone-fullgame ok');
})().catch(e=>{console.log('FAILED '+e.stack);process.exit(1)});
