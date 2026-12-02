const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1200,height:900}});
const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto('file://'+(process.env.GQ_ROOT||__dirname)+'/laptop/index.html');await p.waitForTimeout(500);
await p.click('#startBtn');const seen={};let wins=0,tableSeen=0,introSeen=0;
for(let i=0;i<(+process.env.N||400);i++){
  await p.waitForTimeout(60);
  const st=await p.evaluate(()=>{const S=window.__poly.S;return S?{ph:S.phase,t:S.q?window.__poly.Q[S.q.i].t:null,done:S.q?S.q.done:null}:null});
  if(!st)break;
  if(await p.isVisible('#wov.on')){wins++;if(!(await p.$('#win .stats')))errs.push('ASSERT no stats table on win');await p.click('#againBtn');continue}
  if(st.ph==='intro'){introSeen++;if(!(await p.isVisible('#iov.on')))errs.push('ASSERT intro phase without roll call');await p.click('#introGo');continue}
  if(st.ph==='roll'){await p.click('#rollBtn').catch(()=>{});await p.waitForTimeout(800);continue}
  if(st.ph==='choose'){await p.click('[data-go]');await p.waitForTimeout(1200);continue}
  if(st.ph==='oppick'){await p.click('[data-op]');continue}
  if(st.ph==='wager'){await p.click('[data-wg="'+(Math.random()<.5?1:0)+'"]');continue}
  if(st.ph==='level'){await p.click('[data-lv="'+(1+Math.floor(Math.random()*3))+'"]');continue}
  if(st.ph==='question'){seen[st.t]=(seen[st.t]||0)+1;
    if(st.done){await p.click('#contBtn');continue}
    if(await p.$('#ltable')){await p.click('#ltable');const tv=await p.$$('[data-tv]:not([disabled])');if(tv.length)await tv[0].click();await p.click('#tableDone');
      if(await p.isVisible('.tchart .tbar'))tableSeen++;else errs.push('ASSERT ask-the-table chart missing');continue}
    for(const s of ['#tableDone','#lockBtn','#goBtn','#showBtn','[data-judge]','.opt:not([disabled])','#contBtn']){if(await p.$(s)){await p.click(s);break}}
  }
}
// rivals choose: force a would-be winning seal landing; opponents' pick must set the question subject
{const r=await p.evaluate(()=>{const P=window.__poly,S=P.S;if(document.getElementById('wov').classList.contains('on'))return null;
  const pl=S.players[S.turn];pl.seals=[false,false,false,false,false,false];for(let j=1;j<S.set.target;j++)pl.seals[j]=true;pl.kid=false;pl.pos=0;S.phase='moving';P.land();
  return {ph:S.phase,n:document.querySelectorAll('[data-op]').length,miss:pl.seals.filter(x=>!x).length}});
 if(r){if(r.ph!=='oppick'||r.n!==r.miss)errs.push('ASSERT rivals-choose screen wrong '+JSON.stringify(r));
  const c=+(await p.getAttribute('[data-op]:last-child','data-op'));await p.click('[data-op]:last-child');await p.waitForTimeout(100);
  const got=await p.evaluate(()=>{const S=window.__poly.S;return S.wg?S.wg.c:S.q?S.q.c:-1});
  if(got!==c)errs.push('ASSERT picked subject '+c+' not used ('+got+')');}}
// closest number line: force a closest question, enter guesses, check the line and event
await p.evaluate(()=>{const S=window.__poly.S;S.phase='roll';S.q=null;window.__poly.ask({c:0,seal:false,types:['closest'],d:'mix',quiet:true})});
if(await p.$('#lockBtn')){const a=await p.evaluate(()=>+window.__poly.Q[window.__poly.S.q.i].a);const n=await p.evaluate(()=>window.__poly.S.players.length);
  for(let j=0;j<n;j++)await p.fill('#g'+j,String(a+[-2,.5,3,4,5,6][j]*Math.max(1,Math.abs(a)*.1)));
  await p.click('#lockBtn');await p.waitForTimeout(200);
  const dots=await p.$$eval('.nl .nldot',x=>x.length);if(dots!==n)errs.push('ASSERT number line dots '+dots+' != '+n);
  if(!(await p.$('.nl .nlans')))errs.push('ASSERT number line answer marker missing');
  const under=await p.evaluate(()=>window.__poly.S.q.under);if(n>2&&under==null)errs.push('ASSERT under bonus not awarded');
  await p.click('#contBtn');}else errs.push('ASSERT forced closest question missing');
// awards screen: force a deterministic end-of-game and check awards + stats + event
await p.evaluate(()=>{const P=window.__poly.S.players;P.forEach((pl,i)=>pl.st={q:i?4:6,ok:i?1:5,steals:i?0:2,hard:i?0:3,best:i?1:4,maxDef:0});window.__poly.showWin(0)});
await p.waitForTimeout(300);
const awn=await p.$$eval('#win .aw',x=>x.map(e=>e.querySelector('b').textContent));
for(const t of ['Sharpest Mind','Master Thief','Hot Streak','Daredevil'])if(!awn.includes(t))errs.push('ASSERT award missing '+t);
const rows=await p.$$eval('#win .stats tbody tr',x=>x.length),np=await p.evaluate(()=>window.__poly.S.players.length);
if(rows!==np)errs.push('ASSERT stats rows '+rows+' != players '+np);
await p.click('#againBtn');await p.waitForTimeout(200);
if(!(await p.isVisible('#iov.on')))errs.push('ASSERT play again did not open roll call');
await p.click('#introGo');await p.waitForTimeout(100);
if(await p.evaluate(()=>window.__poly.S.phase)!=='roll')errs.push('ASSERT roll call did not hand over to roll');
if((+process.env.N||400)>=100&&!tableSeen)errs.push('ASSERT ask-the-table never exercised');
// gq: events fired
const ev=await p.evaluate(()=>window.__poly.events.slice());
for(const n of (+process.env.N||400)>=6?['gq:turn','gq:roll','gq:move','gq:intro','gq:awards','gq:pick','gq:closest']:['gq:turn','gq:intro','gq:awards','gq:pick','gq:closest'])if(!ev.includes(n))errs.push('ASSERT missing event '+n);
// save/continue prompt: Start with a saved game in progress must ask, not overwrite
if(await p.isVisible('#wov.on'))await p.click('#againBtn');
await p.waitForTimeout(200);
await p.reload();await p.waitForTimeout(500);
const before=await p.evaluate(()=>localStorage.getItem('grandquiz-v1'));
await p.click('#startBtn');await p.waitForTimeout(200);
if(!(await p.isVisible('#confirmNewBtn'))||!(await p.isVisible('#resumeBtn')))errs.push('ASSERT no save/continue prompt');
if((await p.evaluate(()=>localStorage.getItem('grandquiz-v1')))!==before)errs.push('ASSERT save overwritten before confirm');
await p.click('#resumeBtn');await p.waitForTimeout(200);
if(await p.isVisible('#sov.on'))errs.push('ASSERT continue did not close setup');
await p.evaluate(()=>document.getElementById('newBtn').click());await p.click('#startBtn');await p.click('#confirmNewBtn');await p.waitForTimeout(200);
const fresh=await p.evaluate(()=>window.__poly.S.players.every(pl=>pl.seals.every(x=>!x)&&pl.pos===0));
if(!fresh)errs.push('ASSERT confirm-new did not start a fresh game');
await p.screenshot({path:(()=>{const path=require('path'),d=path.join(process.env.GQ_ROOT||__dirname,'shots');require('fs').mkdirSync(d,{recursive:true});return path.join(d,'smoke2-game.png')})()});
console.log(JSON.stringify(seen),'wins',wins,'table',tableSeen,'intro',introSeen);console.log(errs.slice(0,10));if(errs.length)process.exitCode=1;await b.close()})();
