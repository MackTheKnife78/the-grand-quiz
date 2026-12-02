const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:390,height:800}});
const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto('file://'+(process.env.GQ_ROOT||process.cwd())+'/dist/index.html');await p.waitForTimeout(400);
p.setDefaultTimeout(4000);
const jc=async sel=>{if(!(await p.evaluate(x=>{const e=document.querySelector(x);if(e)e.click();return !!e},sel)))throw new Error('missing '+sel)}; // JS click: on a phone the host caption can cover buttons
const ok=(c,m)=>{if(!c)errs.push('ASSERT '+m)};
// 1. restart mid-roll and mid-walk must not leak into the new game
await jc('#startBtn');await jc('#introGo');
await jc('#rollBtn');await p.waitForTimeout(150);
await p.evaluate(()=>document.getElementById('newBtn').click());await jc('#startBtn');await jc('#confirmNewBtn');
await p.waitForTimeout(1200);
let ph=await p.evaluate(()=>window.__poly.S.phase);ok(ph==='intro','mid-roll restart leaked, phase='+ph);
await jc('#introGo');await jc('#rollBtn');await p.waitForTimeout(2000);
await jc('[data-go]');await p.waitForTimeout(250);
await p.evaluate(()=>document.getElementById('newBtn').click());await jc('#startBtn');await jc('#confirmNewBtn');
await p.waitForTimeout(2500);
const r2=await p.evaluate(()=>{const S=window.__poly.S;return {ph:S.phase,q:!!S.q,pos:S.players.map(x=>x.pos)}});
ok(r2.ph==='intro'&&!r2.q&&r2.pos.every(x=>x===0),'mid-walk restart leaked '+JSON.stringify(r2));
// 2. double Continue must not throw or skip two turns
await jc('#introGo');
await p.evaluate(()=>{const P=window.__poly;P.S.phase='moving';P.land()});await p.waitForTimeout(100);
await p.evaluate(()=>{const P=window.__poly,S=P.S,q=P.Q[S.q.i];const j=S.q.opts.findIndex(o=>o===q.a);document.querySelectorAll('.opt')[j].click()});
await p.waitForFunction(()=>window.__poly.S.q&&window.__poly.S.q.done,null,{timeout:2500}).catch(()=>{}); /* r3: seal/final picks have a short locked-in pause before the reveal */
const before=await p.evaluate(()=>window.__poly.S.turn);ok(await p.evaluate(()=>window.__poly.S.q.done),'answer not done');
await p.evaluate(()=>{const c=document.getElementById('contBtn');if(c){c.click();c.click()}else{window.__q_missing=1}});
const t=await p.evaluate(()=>window.__poly.S.turn);
ok(t===(before+1)%3,'double continue turn '+before+'->'+t);
// 3. undo a judged answer (open mode)
await p.evaluate(()=>{const P=window.__poly,S=P.S;S.set.mode='open';S.phase='moving';S.turn=0;S.q=null});
await p.evaluate(()=>{const P=window.__poly;P.ask({c:0,seal:false,types:['mc'],d:2})});
await p.waitForTimeout(100);
await jc('#showBtn');await jc('[data-judge="1"]');
ok(!!(await p.$('#undoBtn')),'undo button missing after judge');
await jc('#undoBtn');
const u=await p.evaluate(()=>{const s=window.__poly.S.q;return {done:s.done,shown:s.shown}});
ok(!u.done&&u.shown,'undo did not reopen verdict '+JSON.stringify(u));
ok(!!(await p.$('[data-judge="0"]')),'judge buttons missing after undo');
await jc('[data-judge="0"]');await jc('#contBtn');
ok(!(await p.$('#undoBtn'))||!(await p.isVisible('#qov.on')),'undo stuck after continue');
console.log(JSON.stringify(errs));await b.close()})();
