// token balance sim: plays real games headlessly with skill-based answers; VARIANT=3|4|off sets the streak-token threshold
// (default: whatever the build uses). Tokens are counted by source from gq:token events.
const {chromium}=require('playwright');const fs=require('fs');
let html=fs.readFileSync(process.env.GQ_ROOT+'/dist/index.html','utf8');
const HOOK=/p\.streak===(\d)&&S\.set\.extras&&giveTok\(p,'streak'\)/;
const hm=html.match(HOOK);if(!hm)throw new Error('hook not found');
const V=process.env.VARIANT||hm[1],G=+process.env.GAMES||3;
if(V!==hm[1])html=html.replace(HOOK,V==='off'?"false":`p.streak===${V}&&S.set.extras&&giveTok(p,'streak')`);
const tmp=process.env.GQ_ROOT+'/studio/sim-'+V+'.html';fs.writeFileSync(tmp,html);
(async()=>{const b=await chromium.launch();const res=[];
for(let g=0;g<G;g++){const p=await b.newPage({viewport:{width:1280,height:900}});
 await p.addInitScript(()=>{localStorage.setItem('grandquiz-v1-set',JSON.stringify({n:4,names:['A','B','C','D','',''],kids:[0,0,0,0,0,0],host:'off',sfx:0,target:3,extras:1,mode:'mc',diff:'mix',text:'n'}));
  window.__tok=[];document.addEventListener('gq:token',e=>window.__tok.push(e.detail.why))});
 await p.goto('file://'+tmp);await p.waitForTimeout(300);await p.click('#startBtn');await p.waitForTimeout(300);
 let turns=0,leadCh=0,lastLead=-1,won=null,steps=0;
 for(let i=0;i<3000&&won==null;i++){steps=i;
  const st=await p.evaluate(()=>{const P=window.__poly,S=P.S;if(!S)return null;const q=S.q;
   const lead=S.players.map(x=>Object.values(x.seals||{}).filter(Boolean).length);
   return {ph:S.phase,lv:q&&q.lv,done:q&&q.done,a:q?String(P.Q[q.i].a):null,lead}});
  if(!st)break;
  if(process.env.DBG&&i%40==0)console.log(i,st.ph,st.lv,st.done,await p.evaluate(()=>[...document.querySelectorAll('button:not([disabled])')].filter(b=>b.offsetParent&&!b.closest('#fx-gear')).map(b=>b.id||b.className+':'+b.textContent.trim().slice(0,14)).slice(0,6).join(' | ')));
  if(await p.isVisible('#wov.on')){won=st.lead.indexOf(Math.max(...st.lead));break}
  const mx=Math.max(...st.lead),ld=st.lead.filter(x=>x===mx).length===1?st.lead.indexOf(mx):-1;if(ld>=0&&ld!==lastLead){if(lastLead>=0)leadCh++;lastLead=ld}
  if(st.ph==='intro'){await p.click('#introGo').catch(()=>{});continue}
  if(st.ph==='roll'){turns++;await p.click('#rollBtn').catch(()=>{});await p.waitForTimeout(350);continue}
  if(st.ph==='choose'){await p.click('[data-go]').catch(()=>{});await p.waitForTimeout(500);continue}
  if(st.ph==='oppick'){await p.click('[data-op]').catch(()=>{});continue}
  if(st.ph==='wager'){await p.click('[data-wg="0"]').catch(()=>{});continue}
  if(await p.isVisible('[data-lv]')){const r=Math.random();await p.click(`[data-lv="${r<.4?1:r<.75?2:3}"]`).catch(()=>{});await p.waitForTimeout(150);continue}
  const opts=await p.$$('.opt:not([disabled])');
  if(opts.length&&!st.done){const pc={1:.8,2:.55,3:.3}[st.lv]||.55;const right=Math.random()<pc;let pick=null;
   for(const o of opts){const tx=(await o.innerText()).trim().toLowerCase();const isA=tx.includes(String(st.a).toLowerCase());if(right===isA){pick=o;break}}
   await (pick||opts[0]).click().catch(()=>{});await p.waitForTimeout(150);continue}
  if(await p.isVisible('#lockBtn')){await p.evaluate(a=>{document.querySelectorAll('#qov input').forEach(el=>{if(el.offsetParent){el.value=String(Math.round((+a||100)*(0.6+Math.random()*0.8)));el.dispatchEvent(new Event('input',{bubbles:true}))}})},st.a);await p.click('#lockBtn').catch(()=>{});await p.waitForTimeout(150);continue}
  if(await p.isVisible('[data-judge="1"]')){const pc={1:.8,2:.55,3:.3}[st.lv]||.55;await p.click(Math.random()<pc?'[data-judge="1"]':'[data-judge="0"]').catch(()=>{});continue}
  for(const s of ['#contBtn','#showBtn','#goBtn']){if(await p.isVisible(s)){await p.click(s).catch(()=>{});break}}
  await p.waitForTimeout(80);
 }
 const tok=await p.evaluate(()=>window.__tok);const by={};tok.forEach(w=>by[w]=(by[w]||0)+1);
 res.push({turns,leadCh,won,steps,tok:tok.length,by});console.log(JSON.stringify(res.at(-1)));await p.close()}
const avg=k=>(res.reduce((a,r)=>a+r[k],0)/res.length).toFixed(1);
console.log('VARIANT',V,'games',res.length,'finished',res.filter(r=>r.won!=null).length,'avg turns',avg('turns'),'avg tokens',avg('tok'),'avg lead changes',avg('leadCh'));
await b.close()})()
