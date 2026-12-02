// technical-artist pass test: toast queue, streak/steal moments, governor, reduced motion
const {chromium}=require('playwright');
const SH=process.env.SHOTS||'/tmp/';
(async()=>{const b=await chromium.launch();let bad=[];const ok=(c,m)=>{if(!c)bad.push(m);console.log(c?'ok  ':'FAIL',m)};
for(const rmot of [false,true]){
const ctx=await b.newContext({viewport:{width:rmot?390:1280,height:800},deviceScaleFactor:1,reducedMotion:rmot?'reduce':'no-preference'});
await ctx.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));
const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.addInitScript(()=>localStorage.setItem('grandquiz-v1-set',JSON.stringify({n:3,names:['Ana','Ben','Cleo','','',''],host:'off',sfx:0})));
await p.goto('file://'+process.env.GQ_ROOT+'/dist/index.html');await p.waitForTimeout(500);await p.click('#startBtn');await p.waitForTimeout(600);
if(await p.isVisible('#introGo'))await p.click('#introGo');await p.waitForTimeout(300);
const ev=(n,d)=>p.evaluate(([n,d])=>document.dispatchEvent(new CustomEvent(n,{detail:d})),[n,d]);
const tag=rmot?'[rm] ':'';
await ev('gq:streak',{player:0,n:4});await p.waitForTimeout(450);
ok(await p.evaluate(()=>document.getElementById('fx-moment').classList.contains('go')&&/ON FIRE/.test(document.querySelector('#fx-moment b').textContent)),tag+'streak 4 shows ON FIRE moment');
await p.screenshot({path:SH+'ta-streak'+(rmot?'-rm':'')+'.png'});
await p.waitForTimeout(1500);ok(await p.evaluate(()=>!document.getElementById('fx-moment').classList.contains('go')),tag+'moment clears itself');
await ev('gq:steal',{player:1,stage:'stolen'});await p.waitForTimeout(400);
ok(await p.evaluate(()=>/STOLEN/.test(document.querySelector('#fx-moment b').textContent)),tag+'stolen moment');
await p.screenshot({path:SH+'ta-steal'+(rmot?'-rm':'')+'.png'});
await p.waitForTimeout(1600);
// toast queue: second toast must not wipe the first
await p.evaluate(()=>{__fx.toast('First');__fx.toast('Second')});await p.waitForTimeout(300);
ok(await p.evaluate(()=>document.getElementById('fx-toast').textContent==='First'),tag+'toast queue keeps first on screen');
await p.waitForTimeout(1500);
const tt=await p.evaluate(()=>document.getElementById('fx-toast').textContent);ok(tt==='Second',tag+'queued toast shows next (got '+tt+')');
// moment waits for seal
await p.waitForTimeout(2000);
await ev('gq:seal',{player:0,cat:1});await ev('gq:streak',{player:0,n:3});await p.waitForTimeout(700);
ok(await p.evaluate(()=>!document.getElementById('fx-moment').classList.contains('go')),tag+'streak waits while seal stamp is up');
let played=false;for(let k=0;k<25&&!played;k++){await p.waitForTimeout(200);played=await p.evaluate(()=>document.getElementById('fx-moment').classList.contains('go'))}
ok(played,tag+'streak plays after seal');
ok(await p.evaluate(()=>{const q=__fx.quality();return q>0.3&&q<=1}),tag+'governor in range');
ok(errs.length===0,tag+'no page errors '+errs.join('|'));
await ctx.close()}
console.log(bad.length?'FAILED':'ALL PASS');await b.close();process.exit(bad.length?1:0)})();
