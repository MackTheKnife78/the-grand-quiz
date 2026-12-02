// r3 systems lane: lifeline refund on Hard, wager level, token routing/cap, 2-player catch-up, rounds
const {chromium}=require('playwright');
const root=process.env.GQ_ROOT;
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1200,height:900}});
const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const A=(c,msg)=>{if(!c)errs.push('ASSERT '+msg)};
await p.addInitScript(()=>{window.__ev=[];for(const n of ['gq:token','gq:round'])document.addEventListener(n,e=>window.__ev.push({n,...e.detail}))});
await p.goto('file://'+root+'/dist/index.html');await p.waitForTimeout(300);
async function start(n,target){
  await p.evaluate(([n,target])=>{localStorage.removeItem('grandquiz-v1');localStorage.setItem('grandquiz-v1-set',JSON.stringify({n,names:['A','B','C','D','',''],kids:[0,0,0,0,0,0],host:'off',sfx:0,target,extras:1,mode:'mc',diff:'mix',text:'n'}))},[n,target]);
  await p.reload();await p.waitForTimeout(300);await p.click('#startBtn');await p.waitForTimeout(150);
  if(await p.isVisible('#introGo'))await p.click('#introGo');await p.waitForTimeout(100);
  await p.evaluate(()=>{window.__ev.length=0});
}
const ev=()=>p.evaluate(()=>window.__ev.slice());
const clearEv=()=>p.evaluate(()=>{window.__ev.length=0});
// ask a fresh MC question for the current player (setup fn runs first in page)
async function askMC(o){await p.evaluate(o=>{const P=window.__poly,S=P.S;S.phase='roll';S.q=null;P.ask(Object.assign({types:['mc'],quiet:true},o))},o);await p.waitForTimeout(80)}
async function pick(right){const ok=await p.evaluate(r=>{const P=window.__poly,s=P.S.q,a=String(P.Q[s.i].a);
  const os=[...document.querySelectorAll('#qcard .opt:not([disabled])')];const el=os.find(o=>(s.opts[+o.dataset.o]===a||o.textContent.includes(a))===r)||null;
  if(!el)return false;el.click();return true},right);await p.waitForTimeout(80);return ok}
async function cont(){await p.click('#contBtn');await p.waitForTimeout(100)}

// 1. Lifeline on Hard pays no Hard token (50:50 and swap); control run pays one
await start(2,3);
for(const life of ['#l50','#lswap',null]){
  await p.evaluate(()=>{const S=window.__poly.S;S.turn=0;S.players[0].tok=1;S.players[0].streak=0});
  await askMC({c:0,seal:false,d:3,lv:3});await clearEv();
  if(life){A(await p.isVisible(life),'lifeline button '+life+' missing');await p.click(life);await p.waitForTimeout(100)}
  A(await pick(true),'no right option ('+life+')');await cont();
  const t=await p.evaluate(()=>window.__poly.S.players[0].tok),hard=(await ev()).filter(e=>e.n==='gq:token'&&e.why==='hard').length;
  if(life){A(t===0,life+' on Hard: tok '+t+' (want 0)');A(hard===0,life+' on Hard fired a hard token')}
  else{A(t===2,'control Hard: tok '+t+' (want 2)');A(hard===1,'control Hard: hard token events '+hard)}
}

// 2. Wager question is Medium in mixed difficulty
await start(2,3);
await p.evaluate(()=>{const S=window.__poly.S;S.turn=0;const pl=S.players[0];pl.seals=[true,true,false,false,false,false];pl.pos=12;S.phase='moving';window.__poly.land()});
await p.waitForTimeout(80);
if(await p.isVisible('[data-op="2"]'))await p.click('[data-op="2"]');
A(await p.isVisible('[data-wg="1"]'),'wager offer not shown');
A((await p.textContent('[data-wg="1"]')).includes('Medium'),'wager button does not say Medium');
await p.click('[data-wg="1"]');await p.waitForTimeout(80);
{const r=await p.evaluate(()=>{const P=window.__poly,s=P.S.q;return{d:P.Q[s.i].d,w:s.wager}});A(r.d===2&&r.w,'wager question level '+JSON.stringify(r)+' (want d 2)')}

// 3a. Steal token goes through giveTok (fires gq:token why 'steal'); 3b. at the cap nothing fires and tok stays 3
await start(3,3);
for(const cap of [false,true]){
  await p.evaluate(c=>{const S=window.__poly.S;S.turn=0;S.players.forEach(pl=>pl.tok=c?3:0)},cap);
  await askMC({c:1,seal:false,d:1});await clearEv();
  A(await pick(false),'no wrong option');
  const sp=await p.evaluate(()=>window.__poly.S.q.stealer);A(sp!=null,'steal did not open');
  A(await pick(true),'no right option for stealer');
  const r=await p.evaluate(()=>({stole:window.__poly.S.q.stole,toks:window.__poly.S.players.map(x=>x.tok)}));A(r.stole,'steal not registered');
  const te=(await ev()).filter(e=>e.n==='gq:token');
  if(!cap){A(te.length===1&&te[0].why==='steal'&&te[0].player===sp,'steal token events '+JSON.stringify(te));A(r.toks[sp]===1,'stealer tok '+r.toks[sp])}
  else{A(te.length===0,'token event at cap '+JSON.stringify(te));A(r.toks[sp]===3,'stealer tok at cap '+r.toks[sp])}
  await cont();
}
// 3c. "Didn't go over" at the cap: no token event, no "+1 token" in the verdict
await p.evaluate(()=>{const S=window.__poly.S;S.turn=0;S.players.forEach(pl=>pl.tok=0);S.players[1].tok=3;S.phase='roll';S.q=null;window.__poly.ask({c:0,seal:false,types:['closest'],d:'mix',quiet:true})});
await p.waitForTimeout(80);
if(await p.$('#lockBtn')){const a=await p.evaluate(()=>+window.__poly.Q[window.__poly.S.q.i].a),dl=Math.max(1,Math.abs(a)*.1);await clearEv();
  await p.fill('#g0',String(a+dl));await p.fill('#g1',String(a-2*dl));await p.fill('#g2',String(a+5*dl));await p.click('#lockBtn');await p.waitForTimeout(150);
  const r=await p.evaluate(()=>({u:window.__poly.S.q.under,v:(document.querySelector('#qcard .verdict')||{}).textContent||'',t:window.__poly.S.players[1].tok}));
  A(r.u===1,'under winner '+r.u+' (want 1)');A(!/\+1 token/.test(r.v),'verdict promises token at cap: '+r.v);A(r.t===3,'tok at cap '+r.t);
  A((await ev()).filter(e=>e.n==='gq:token').length===0,'token event fired for under at cap');await cont()}
else errs.push('ASSERT forced closest question missing');

// 4. Catch-up with 2 players at a one-seal gap, once per leader seal count
await start(2,3);
for(const k of [0,1]){
  await p.evaluate(()=>{const S=window.__poly.S;S.turn=0;S.players[0].seals[0]=true;S.players[1].tok=0});
  await askMC({c:1,seal:false,d:1});await clearEv();
  A(await pick(false),'no wrong option (catch-up)');
  if(await p.evaluate(()=>window.__poly.S.q.stealer!=null&&!window.__poly.S.q.done))A(await pick(false),'stealer had no wrong option');
  await cont();
  const r=await p.evaluate(()=>({t:window.__poly.S.players[1].tok,turn:window.__poly.S.turn})),cu=(await ev()).filter(e=>e.n==='gq:token'&&e.why==='catchup');
  A(r.turn===1,'turn did not pass to player 1');
  if(k===0){A(r.t===1,'2p catch-up tok '+r.t+' (want 1)');A(cu.length===1&&cu[0].player===1,'catch-up events '+JSON.stringify(cu))}
  else{A(r.t===0,'second catch-up at same leader count: tok '+r.t);A(cu.length===0,'second catch-up event fired')}
}

// 5. Rounds: gq:round fires once at the right seal counts; S.round survives save/reload and never decreases
for(const [target,r2,fin] of [[3,1,2],[4,2,3],[6,3,5]]){
  await start(2,target);const seen=[];
  for(let k=1;k<target;k++){
    await p.evaluate(()=>{const S=window.__poly.S;S.turn=0});
    await askMC({c:k-1,seal:true,d:1});await clearEv();
    A(await pick(true),'no right option (seal '+k+')');await cont();
    A(await p.evaluate(k=>window.__poly.S.players[0].seals.filter(Boolean).length===k,k),'seal not won at '+k);
    const re=(await ev()).filter(e=>e.n==='gq:round');re.forEach(e=>seen.push([k,e.round,e.name]));
  }
  const want=[[r2,2,'Round 2'],[fin,3,'Final Round']];
  A(JSON.stringify(seen)===JSON.stringify(want),'target '+target+' rounds '+JSON.stringify(seen)+' want '+JSON.stringify(want));
  A(await p.evaluate(()=>window.__poly.S.round)===3,'target '+target+' S.round not 3');
}
// lost seals must not lower the round; then save/reload keeps it
await p.evaluate(()=>{const S=window.__poly.S;S.turn=0;S.players[0].seals=[true,false,false,false,false,false]});
await askMC({c:1,seal:true,d:1});await clearEv();await pick(true);await cont();
A(await p.evaluate(()=>window.__poly.S.round)===3,'round went backwards');A((await ev()).filter(e=>e.n==='gq:round').length===0,'gq:round fired on a lower seal count');
await p.reload();await p.waitForTimeout(300);await p.click('#startBtn');await p.waitForTimeout(150);
if(await p.isVisible('#resumeBtn')){await p.click('#resumeBtn');await p.waitForTimeout(150);A(await p.evaluate(()=>window.__poly.S&&window.__poly.S.round)===3,'S.round lost on reload')}
else errs.push('ASSERT no resume button after reload');

await b.close();
if(errs.length){errs.forEach(e=>console.log(e));process.exit(1)}console.log('R3-SYSTEMS OK');
})().catch(e=>{console.log('ASSERT crashed',e);process.exit(1)});
