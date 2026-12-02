// FX smoke test: plays a 3-player game, fires gq:* events by hand, captures key moments.
const {chromium}=require('playwright');
const SH=require('path').join(process.env.GQ_ROOT||__dirname,'shots')+'/';require('fs').mkdirSync(SH,{recursive:true});
(async()=>{const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:1280,height:860},deviceScaleFactor:1});await ctx.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.addInitScript(()=>{try{localStorage.setItem('grandquiz-v1-set',JSON.stringify({n:3,names:['Ana','Ben','Cleo','','',''],host:'off',sfx:0}))}catch(e){}});
await p.goto('file://'+(process.env.GQ_ROOT||__dirname)+'/dist/index.html');await p.waitForTimeout(600);
await p.click('[data-k="n"] [data-v="3"]',{timeout:3000}).catch(()=>{});p.setDefaultTimeout(8000);
await p.click('#startBtn');await p.waitForTimeout(700);if(await p.isVisible('#introGo'))await p.click('#introGo');await p.waitForTimeout(300);
const st=()=>p.evaluate(()=>{const S=window.__poly.S;return S?{ph:S.phase,done:S.q?S.q.done:null}:null});
const shot=async n=>{await p.screenshot({path:SH+'fx-'+n+'.png'});console.log('shot',n)};
const has=await p.evaluate(()=>!!window.__fx&&!!document.getElementById('fx-canvas'));console.log('fx loaded',has);
await shot('board');
let got={},correct=0,wrong=0;
for(let i=0;i<70;i++){
  await p.waitForTimeout(80);const s=await st();if(process.env.DBG)console.log(i,Date.now()%100000,JSON.stringify(s));if(!s)break;
  if(await p.isVisible('#wov.on'))break;
  if(s.ph==='roll'){await p.click('#rollBtn').catch(()=>{});await p.waitForTimeout(250);if(!got.roll){await shot('dice-tumble');got.roll=1}await p.waitForTimeout(600);continue}
  if(s.ph==='choose'){await p.click('[data-go]').catch(()=>{});await p.waitForTimeout(420);if(!got.move){await shot('hop');got.move=1}await p.waitForTimeout(1300);continue}
  if(s.ph==='level'){await p.click('[data-lv="1"]');await p.waitForTimeout(300);continue}
  if(s.ph==='wager'){const w=await p.$('#qcard .btn');if(w)await w.click();await p.waitForTimeout(300);continue}
  if(s.ph==='question'){
    if(!got.q){await p.waitForTimeout(700);await shot('question');got.q=1}
    if(s.done){await p.waitForTimeout(250);await p.click('#contBtn').catch(()=>{});await p.waitForTimeout(400);continue}
    // pick the right answer most of the time so seals/streaks happen
    const r=await p.evaluate(()=>{const S=window.__poly.S,q=window.__poly.Q[S.q.i];const ok=Math.random()<.8;
      const opts=[...document.querySelectorAll('#qcard .opt:not([disabled])')];if(opts.length){const want=opts.find(o=>(o.textContent.slice(1).trim()===q.a)===ok)||opts[0];want.click();return 'opt'}
      const j=document.querySelector('[data-judge="'+(ok?1:0)+'"]');if(j){j.click();return 'judge'}return null});
    if(!r){for(const sel of ['#lockBtn','#goBtn','#showBtn','#contBtn']){if(await p.$(sel)){await p.click(sel).catch(()=>{});break}}}
    await p.waitForTimeout(260);
    const d=await p.evaluate(()=>{const q=window.__poly.S.q;return q?{done:q.done,ok:q.ok||q.stole}:null});
    if(d&&d.done){if(d.ok){correct++;if(!got.right){await shot('correct-burst');got.right=1}}else{wrong++;if(!got.wrong){await shot('wrong');got.wrong=1}}}
  }
}
console.log('played: correct',correct,'wrong',wrong);
// manual events
await p.evaluate(()=>{const S=window.__poly.S;if(document.getElementById('qov').classList.contains('on'))return;});
await p.evaluate(()=>document.dispatchEvent(new CustomEvent('gq:turn',{detail:{player:1}})));await p.waitForTimeout(500);await shot('turn-banner');
await p.waitForTimeout(1500);
await p.evaluate(()=>document.dispatchEvent(new CustomEvent('gq:streak',{detail:{player:0,n:4}})));await p.waitForTimeout(300);await shot('streak-toast');
await p.waitForTimeout(1600);
await p.evaluate(()=>document.dispatchEvent(new CustomEvent('gq:seal',{detail:{player:0,cat:2}})));await p.waitForTimeout(800);await shot('seal');
await p.waitForTimeout(2200);
for(const [n,d] of [['gq:roll',{value:5}],['gq:move',{player:0,from:0,to:4}],['gq:question',{type:'mc',cat:1,level:2}],['gq:answer',{correct:true,player:0,cat:1}],['gq:answer',{correct:false,player:0,cat:1,pending:true}],['gq:steal',{player:2,stage:'open'}],['gq:steal',{player:2,stage:'stolen'}],['gq:token',{player:1,why:'hard'}],['gq:wager',{player:1,stage:'won'}],['gq:step',{player:0,pos:3}],['gq:bogus',null]])
  await p.evaluate(([n,d])=>document.dispatchEvent(new CustomEvent(n,{detail:d})),[n,d]);
await p.waitForTimeout(400);
// winner: force via state + real UI path if possible, else fire event on visible overlay
await p.evaluate(()=>{const w=document.getElementById('wov');if(!w.classList.contains('on')){const S=window.__poly.S;document.getElementById('qov').classList.remove('on');
  document.getElementById('win').innerHTML='<svg class="ic" style="width:56px;height:56px;color:#ffb703"><use href="#star"/></svg><div class="big" style="color:'+S.players[0].col+'">'+S.players[0].name+' wins!</div><div class="seals">'+[0,1,2,3,4,5].map(j=>'<span class="sl got" style="--c:'+['#1b8ac2','#df3f78','#c88a07','#8752cf','#24944f','#e8701d'][j]+'"></span>').join('')+'</div><p class="note">Ana: 3 · Ben: 1 · Cleo: 2</p>';
  w.classList.add('on')}document.dispatchEvent(new CustomEvent('gq:win',{detail:{player:0}}))});
await p.waitForTimeout(1900);await shot('winner');
const pc=await p.evaluate(()=>window.__fx.count());console.log('particles live at winner',pc);
// reduced motion pass
const c2=await b.newContext({viewport:{width:420,height:860},deviceScaleFactor:1,reducedMotion:'reduce'});await c2.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));const p2=await c2.newPage();
p2.on('pageerror',e=>errs.push('RM PAGE '+e.message));p2.on('console',m=>{if(m.type()==='error')errs.push('RM '+m.text())});
await p2.goto('file://'+(process.env.GQ_ROOT||__dirname)+'/dist/index.html');await p2.waitForTimeout(500);await p2.click('#startBtn');await p2.waitForTimeout(400);if(await p2.isVisible('#introGo'))await p2.click('#introGo');
await p2.evaluate(()=>document.dispatchEvent(new CustomEvent('gq:seal',{detail:{player:0,cat:4}})));await p2.waitForTimeout(500);
await p2.screenshot({path:SH+'fx-reduced-mobile.png'});
const rc=await p2.evaluate(()=>window.__fx.count());console.log('reduced-motion particles',rc);

// ===== round 2: settings gear, audio routing, colour-blind helper, new-screen hooks, four sizes =====
const fails=[];const ok=(c,m)=>{if(!c)fails.push(m);console.log(c?'PASS':'FAIL',m)};
const SZ=[['phone',390,844],['tablet',820,1180],['laptop',1280,800],['tv',1920,1080]];
for(const[n,w,h]of SZ){const c=await b.newContext({viewport:{width:w,height:h}});await c.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));const q=await c.newPage();
  q.on('pageerror',e=>errs.push(n+' PAGE '+e.message));q.on('console',m=>{if(m.type()==='error')errs.push(n+' '+m.text())});
  await q.addInitScript(()=>{if(window.name!=='r2'){window.name='r2';localStorage.clear();localStorage.setItem('grandquiz-v1-set',JSON.stringify({n:4,names:['Grandma Rose','Ben','Cleo','Dmitri','',''],host:'off',sfx:1}))}});
  await q.goto('file://'+(process.env.GQ_ROOT||__dirname)+'/dist/index.html');await q.waitForTimeout(500);
  await q.screenshot({path:SH+`r2-${n}-setup.png`});
  await q.click('#startBtn');await q.waitForTimeout(900);await q.screenshot({path:SH+`r2-${n}-rollcall.png`});
  if(await q.isVisible('#introGo'))await q.click('#introGo');await q.waitForTimeout(1900);
  await q.click('#rollBtn').catch(()=>{});await q.waitForTimeout(1100);
  if(n==='laptop'){const lg=await q.evaluate(()=>window.__fx.audio.log.slice());ok(lg.includes('dice'),'dice ticks re-voiced as rattle ('+lg.slice(0,4).join(',')+')');}
  await q.screenshot({path:SH+`r2-${n}-board.png`});
  // question card via the game's own flow, else skip
  await q.click('[data-go]').catch(()=>{});await q.waitForTimeout(3200);
  for(let k=0;k<3;k++){if(await q.isVisible('[data-lv="1"]'))await q.click('[data-lv="1"]');await q.waitForTimeout(300)}
  await q.waitForTimeout(700);if(await q.isVisible('#qov.on'))await q.screenshot({path:SH+`r2-${n}-question.png`});
  // gear
  if(await q.isVisible('#qov.on')&&q.viewportSize().width<=600)await q.evaluate(()=>document.querySelector('#fx-gear .fx-gbtn').click());else await q.click('#fx-gear .fx-gbtn');await q.waitForTimeout(350);ok(await q.isVisible('#fx-gpanel'),n+' gear opens');
  await q.click('#fx-cb');await q.waitForTimeout(200);await q.screenshot({path:SH+`r2-${n}-settings-cb.png`});
  if(n==='laptop'){
    ok(await q.evaluate(()=>document.body.classList.contains('fx-cb')&&JSON.parse(localStorage.getItem('grandquiz-fx')).cb===true),'colour-blind toggle applies + persists');
    await q.click('[data-fxmode="off"]');ok(await q.evaluate(()=>{window.__fx.confetti(100,100,['#fff'],80);return document.body.classList.contains('fx-off')&&window.__fx.count()===0}),'Off mode: no particles');
    await q.reload();await q.waitForTimeout(600);ok(await q.evaluate(()=>document.body.classList.contains('fx-off')&&document.body.classList.contains('fx-cb')),'settings survive reload');
    await q.evaluate(()=>{const s=JSON.parse(localStorage.getItem('grandquiz-fx'));s.mode='full';localStorage.setItem('grandquiz-fx',JSON.stringify(s));window.__fx.settings.mode='full';window.__fx.applySettings()});
    // events with no matching screen must not throw
    await q.evaluate(()=>{['gq:table','gq:awards','gq:intro'].forEach(e=>document.dispatchEvent(new CustomEvent(e,{detail:{stage:'result'}})))});
    // ask-the-table mock chart inside the question card
    await q.evaluate(()=>{document.getElementById('sov').classList.remove('on');const qo=document.getElementById('qov'),qc=document.getElementById('qcard');qo.classList.add('on');qc.style.setProperty('--c','#8752cf');
      qc.innerHTML='<div class="qh" style="--c:#8752cf">Ask the table</div><div class="qb"><div class="tchart">'+[3,1,0,2].map((v,j)=>'<div class="tbar"><kbd>'+'ABCD'[j]+'</kbd><span class="tb"><i style="--w:'+(v/3*100)+'%"></i></span><b>'+v+'</b></div>').join('')+'</div></div>';
      document.dispatchEvent(new CustomEvent('gq:table',{detail:{player:0,stage:'result',votes:[3,1,0,2]}}))});
    await q.waitForTimeout(1500);ok(await q.evaluate(()=>!!document.querySelector('.tb>i.fx-bar-win')),'table reveal marks winning bar');await q.screenshot({path:SH+'r2-table-reveal.png'});
    await q.evaluate(()=>document.getElementById('qov').classList.remove('on'));
  }
  if(n==='laptop'||n==='phone'){
    await q.evaluate(()=>{const w=document.getElementById('win');w.innerHTML='<div class="big">Ben wins!</div><h3 class="aw-h">Tonight\'s awards</h3><div class="awards">'+['Sharpshooter','Cat Burglar','Comeback Kid'].map((t,k)=>'<div class="aw" style="--pc:'+['#ff4d6d','#2fa4ff','#ffc83a'][k]+'"><b>'+t+'</b><span>Ben</span><small>Most answers right</small></div>').join('')+'</div>';
      document.getElementById('wov').classList.add('on');document.dispatchEvent(new CustomEvent('gq:awards',{detail:{awards:[]}}))});
    await q.waitForTimeout(4200);ok(await q.evaluate(()=>document.querySelectorAll('.aw.fx-award').length===3),n+' awards stamped');await q.screenshot({path:SH+`r2-${n}-awards.png`});
  }
  await c.close()}
console.log('r2 fails',fails);if(fails.length)errs.push(...fails);
console.log('errors',errs.length,errs.slice(0,10));await b.close();process.exit(errs.length?1:0)})();
