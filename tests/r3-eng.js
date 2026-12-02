// r3 eng lane: save hardening, save-on-settle, steal/land events, local fallback voice, version stamp, build from repo root.
const {chromium}=require('playwright');const path=require('path');const {execSync}=require('child_process');
const root=process.env.GQ_ROOT||path.resolve(__dirname,'..');const URL='file://'+root+'/dist/index.html';
const errs=[];const A=(ok,m)=>{if(!ok)errs.push('ASSERT '+m)};
(async()=>{
// build.py runs from the repo root (any cwd), and stamps a version
try{const out=execSync('python3 build/build.py checked GEHASP',{cwd:root,env:Object.assign({},process.env,{GQ_ROOT:root})}).toString();A(/version \d+\.\d+\.\d+\+/.test(out),'build.py from repo root printed no version: '+out.split('\n')[0])}catch(e){A(false,'build.py from repo root failed: '+e.message)}
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:1200,height:900}});
await ctx.addInitScript(()=>{
  window.__w=0;const si=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='grandquiz-v1')window.__w++;return si.call(this,k,v)};
  window.__ev=[];['gq:answer','gq:steal','gq:move','gq:land','gq:step'].forEach(n=>document.addEventListener(n,e=>{const d=e.detail||{};let x={n,d};
    if(n==='gq:land'){const S=window.__poly&&window.__poly.S;x.arrived=!!(S&&S.players[d.player].pos===d.pos&&document.querySelector(`.tile[data-i="${d.pos}"] .pawn`))}
    window.__ev.push(x)}));
});
const p=await ctx.newPage();
p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto(URL);await p.evaluate(()=>{localStorage.clear();localStorage.setItem('grandquiz-v1-set',JSON.stringify({host:'off',n:3,extras:1,mode:'mc'}))});
await p.reload();await p.waitForTimeout(400);
// version stamp visible in the rules panel
{const v=await p.evaluate(()=>({v:window.GQ_VERSION,t:(document.getElementById('gqVersion')||{}).textContent||'',inRules:!!document.querySelector('.panel .rules')&&!!document.querySelector('.panel #gqVersion')}));
 A(/^\d+\.\d+\.\d+\+/.test(v.v||''),'GQ_VERSION bad: '+v.v);A(v.t.includes(v.v),'version not shown in rules panel: '+v.t);A(v.inRules,'#gqVersion not in the rules panel');
 A(await p.isVisible('#gqVersion'),'#gqVersion not visible')}
await p.click('#startBtn');await p.waitForTimeout(200);if(await p.isVisible('#introGo'))await p.click('#introGo');await p.waitForTimeout(200);
const ph=()=>p.evaluate(()=>window.__poly.S.phase);
// save on settle + gq:land at arrival, over a few roll+move cycles
for(let k=0;k<3;k++){
  await p.evaluate(()=>{const S=window.__poly.S;document.getElementById('qov').classList.remove('on');S.q=null;S.phase='roll';S.roll=0;window.__w=0;window.__ev.length=0});
  await p.evaluate(()=>{document.activeElement&&document.activeElement.blur&&document.activeElement.blur()});
  await p.keyboard.press('Space'); /* Space rolls in the roll phase */for(let i=0;i<40&&(await ph())!=='choose';i++)await p.waitForTimeout(50);
  await p.click('[data-go]');
  // landing ring must not be on the destination while the pawn is still walking
  await p.waitForTimeout(100);
  const early=await p.evaluate(()=>{const m=window.__ev.find(e=>e.n==='gq:move');if(!m)return null;const S=window.__poly.S;return {walking:S.phase==='moving'&&S.players[m.d.player].pos!==m.d.to,ring:!!document.querySelector(`.tile[data-i="${m.d.to}"].fx-land`)}});
  if(early&&early.walking)A(!early.ring,'landing ring shown on destination before the pawn arrived');
  for(let i=0;i<60&&(await ph())==='moving';i++)await p.waitForTimeout(50);
  await p.waitForTimeout(400);
  const r=await p.evaluate(()=>({w:window.__w,land:window.__ev.filter(e=>e.n==='gq:land'),move:window.__ev.filter(e=>e.n==='gq:move'),steps:window.__ev.filter(e=>e.n==='gq:step').length}));
  A(r.w<=3,`save writes per roll+move ${r.w} > 3 (steps ${r.steps})`);A(r.w>=1,'no save after roll+move');
  A(r.move.length===1&&r.land.length===1,`gq:land count ${r.land.length} for ${r.move.length} move`);
  if(r.land[0]){A(r.land[0].arrived,'gq:land fired before the pawn arrived');A(r.move[0]&&r.land[0].d.pos===r.move[0].d.to,'gq:land pos != move.to')}
}
// steal: exactly one gq:answer per question; steal open + stolen; failed steal gets its own event
const stealRun=async(stealRight)=>{
  await p.evaluate(()=>{const P=window.__poly,S=P.S;document.getElementById('qov').classList.remove('on');S.phase='roll';S.q=null;window.__ev.length=0;P.ask({c:0,seal:false,types:['mc'],d:'mix',quiet:true})});
  await p.waitForTimeout(150);
  const o=await p.evaluate(()=>{const S=window.__poly.S,q=window.__poly.Q[S.q.i];return {opts:S.q.opts,a:q.a}});
  const right=o.opts.indexOf(o.a),wrong=o.opts.map((_,j)=>j).filter(j=>j!==right);
  A(right>=0&&wrong.length>=2,'mc question without 4 options');
  await p.click(`.opt[data-o="${wrong[0]}"]`);await p.waitForTimeout(150);
  A(await p.evaluate(()=>window.__poly.S.q.stealer!=null),'steal did not open');
  await p.click(`.opt[data-o="${stealRight?right:wrong[1]}"]`);await p.waitForTimeout(250);
  const ev=await p.evaluate(()=>window.__ev.filter(e=>e.n==='gq:answer'||e.n==='gq:steal').map(e=>({n:e.n,d:e.d})));
  const ans=ev.filter(e=>e.n==='gq:answer'),st=ev.filter(e=>e.n==='gq:steal');
  A(ans.length===1,`${stealRight?'stolen':'failed-steal'} question emitted ${ans.length} gq:answer`);
  A(st.filter(e=>e.d.stage==='open').length===1,'gq:steal open count');
  if(stealRight){A(st.filter(e=>e.d.stage==='stolen').length===1&&ans[0]&&ans[0].d.stolen,'stolen events wrong '+JSON.stringify(ev));A(!st.some(e=>e.d.failed),'failed fired on a stolen question')}
  else A(st.filter(e=>e.d.failed===true).length===1&&!st.some(e=>e.d.stage==='stolen'),'failed steal event missing '+JSON.stringify(ev));
};
await stealRun(true);await stealRun(false);
// save tampering: colour injection + verdict HTML, then resume
await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('grandquiz-v1'));s.players[0].col='red" data-pwn="1"';s.players[1].col='</style><b data-pwn="3">';
  s.q.done=true;s.q.verdict='<b data-pwn="2">x</b><img src=x onerror="window.__pwned=1">';s.phase='question';localStorage.setItem('grandquiz-v1',JSON.stringify(s))});
await p.reload();await p.waitForTimeout(400);
A(await p.isVisible('#resumeBtn'),'tampered save not offered for resume (should be repaired, not dropped)');
if(await p.isVisible('#resumeBtn')){await p.click('#resumeBtn');await p.waitForTimeout(400);
  const r=await p.evaluate(()=>({pwn:document.querySelectorAll('[data-pwn]').length,pwned:!!window.__pwned,cols:window.__poly.S.players.map(x=>x.col),
    vt:(document.querySelector('#qcard .verdict')||{}).textContent||'',img:document.querySelectorAll('#qcard .verdict img,#qcard .verdict b').length}));
  A(r.pwn===0,'[data-pwn] element present after resume');A(!r.pwned,'verdict onerror ran');A(r.img===0,'verdict rendered as HTML');
  A(r.vt.includes('<b data-pwn="2">'),'verdict text not shown as plain text: '+r.vt);
  A(r.cols.every(c=>/^#[0-9a-f]{6}$/i.test(c)),'colours not forced to palette '+r.cols)}
await p.close();
// fallback voice: local voices first, en-US then en-GB; online voice only when nothing local exists
{const q=await ctx.newPage();q.on('pageerror',e=>errs.push('PAGE3 '+e.message));
 await q.addInitScript(()=>{window.__vset='mixed';window.__said=[];
   const V={mixed:[{name:'Microsoft Aria Online (Natural) - English (United States)',lang:'en-US',localService:false},{name:'Google UK English Female',lang:'en-GB',localService:false},{name:'Microsoft Hazel',lang:'en-GB',localService:true},{name:'Microsoft David',lang:'en-US',localService:true}],
     gb:[{name:'Google US English',lang:'en-US',localService:false},{name:'Microsoft Hazel',lang:'en-GB',localService:true},{name:'Microsoft Zira',lang:'fr-FR',localService:true}],
     online:[{name:'Microsoft Aria Online (Natural)',lang:'en-US',localService:false}]};
   window.SpeechSynthesisUtterance=function(t){this.text=t};
   const ss=window.speechSynthesis;if(ss){ss.getVoices=()=>V[window.__vset];ss.speak=u=>{window.__said.push(u.voice&&u.voice.name);setTimeout(()=>u.onend&&u.onend(),10)};ss.cancel=()=>{}}});
 await q.goto(URL);await q.evaluate(()=>{localStorage.clear();localStorage.setItem('grandquiz-v1-set',JSON.stringify({host:'bal',voice:'browser'}))});await q.reload();await q.waitForTimeout(300);
 for(const [set,want] of [['mixed','Microsoft David'],['gb','Microsoft Hazel'],['online','Microsoft Aria Online (Natural)']]){
   await q.evaluate(s=>{window.__vset=s;window.__said=[]},set);
   if(await q.$('#testVoice'))await q.evaluate(()=>document.getElementById('testVoice').click()); /* inside the closed More options box */else{A(false,'no #testVoice button');break}
   await q.waitForTimeout(300);const said=await q.evaluate(()=>window.__said);
   A(said.length>0&&said[0]===want,`fallback voice (${set}) = ${said[0]} want ${want}`)}
 await q.close()}
await b.close();
if(errs.length){console.log(errs.join('\n'));process.exit(1)}
console.log('R3-ENG OK');
})().catch(e=>{console.log('ASSERT crash '+e.message);process.exit(1)});
