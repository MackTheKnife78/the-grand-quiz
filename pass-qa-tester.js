// QA pass: play full games headlessly across player counts, lengths, difficulty, modes, extras, kid flags, viewports.
// Checks: no page errors, game reaches a win (no stuck phase), win screen fits, no horizontal overflow, save state valid.
const {chromium}=require('playwright');
const ROOT=process.env.GQ_ROOT||process.cwd();
const CFGS=[
 {n:2,target:3,diff:'mix',mode:'mc',extras:1,w:390,h:844},
 {n:6,target:3,diff:1,mode:'open',extras:1,w:390,h:844,kids:[1,3]},
 {n:4,target:4,diff:2,mode:'mc',extras:0,w:1280,h:800},
 {n:3,target:3,diff:3,mode:'open',extras:0,w:1280,h:800},
 {n:5,target:3,diff:'mix',mode:'mc',extras:1,w:390,h:844,kids:[0,1,2,3,4]},
];
const MAXSTEPS=+process.env.STEPS||6000; // random bot play with 6 players can need >2500 steps
async function play(b,c){
  const p=await b.newPage({viewport:{width:c.w,height:c.h}});const errs=[];const tag=JSON.stringify(c);
  p.on('pageerror',e=>errs.push(tag+' PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(tag+' '+m.text())});
  await p.addInitScript(()=>{try{localStorage.clear()}catch(e){}});
  await p.goto('file://'+ROOT+'/dist/index.html');await p.waitForTimeout(300);
  const seg=async(k,v)=>{await p.evaluate(()=>{const d=document.getElementById("advSet");if(d)d.open=true});await p.click(`.seg[data-k="${k}"] [data-v="${v}"]`)};
  await seg('n',c.n);await seg('host','off');await seg('sfx',0);await seg('diff',c.diff);await seg('mode',c.mode);await seg('target',c.target);await seg('extras',c.extras);
  for(const k of c.kids||[])await p.click(`[data-kid="${k}"]`);
  await p.click('#startBtn');
  let won=false,stuck=0,last='';
  for(let i=0;i<MAXSTEPS&&!won;i++){
    await p.waitForTimeout(25);
    const st=await p.evaluate(()=>{const S=window.__poly.S;if(!S)return null;return {ph:S.phase,done:S.q?S.q.done:null,t:S.q?window.__poly.Q[S.q.i].t:null,sig:S.phase+S.turn+(S.q?S.q.i+':'+S.q.done+S.q.timer:'')+S.players.map(x=>x.pos+':'+x.seals.filter(Boolean).length).join()}});
    if(!st){errs.push(tag+' no state');break}
    if(st.sig===last){if(++stuck>120){errs.push(tag+' STUCK in '+st.ph+' '+st.t);break}}else{stuck=0;last=st.sig}
    if(await p.isVisible('#wov.on')){won=true;break}
    const clk=async s=>{try{await p.click(s,{timeout:2500,force:false});return true}catch(e){try{await p.click(s,{timeout:300,force:true});errs.push(tag+' needed force click '+s);return true}catch(e2){return false}}};
    if(st.ph==='intro'){await clk('#introGo');continue}
    if(st.ph==='roll'){await clk('#rollBtn');await p.waitForTimeout(500);continue}
    if(st.ph==='choose'){await clk('[data-go]');await p.waitForTimeout(700);continue}
    if(st.ph==='oppick'){await clk('[data-op]');continue}
    if(st.ph==='wager'){await clk('[data-wg="'+(i%2)+'"]');continue}
    if(st.ph==='level'){await clk('[data-lv="'+(1+i%3)+'"]');continue}
    if(st.ph==='question'){
      if(st.done){await clk('#contBtn');continue}
      if(st.t==='closest'&&await p.$('#g0')){const n=c.n;for(let j=0;j<n;j++)await p.fill('#g'+j,String(10+j*7));await clk('#lockBtn');continue}
      /* open answers: the first judge button is "Got it wrong", so always clicking it meant 6-player open games could never finish; mark 2 of 3 right */
      if(await p.$('[data-judge]')){await clk(`[data-judge="${i%3?1:0}"]`);continue}
      for(const s of ['#tableDone','#lockBtn','#goBtn','#showBtn','[data-judge]','.opt:not([disabled])','#contBtn']){if(await p.$(s)){await clk(s);break}}
    }
  }
  if(process.env.V)console.log(tag,won?'won':'nowin');if(!won)errs.push(tag+' never reached a win in '+MAXSTEPS+' steps');
  else{
    await p.waitForTimeout(400);
    // let the card-in pop (it overshoots ~3% mid-animation) settle before measuring
    await p.evaluate(()=>Promise.all(document.getAnimations().filter(a=>{const t=a.effect&&a.effect.getTiming();return t&&t.iterations!==Infinity}).map(a=>a.finished.catch(()=>{}))));
    const m=await p.evaluate(()=>{const w=document.getElementById('win'),r=w.getBoundingClientRect(),card=w.closest('.card').getBoundingClientRect();
      return {sw:document.documentElement.scrollWidth,iw:innerWidth,rows:w.querySelectorAll('.stats tbody tr').length,np:window.__poly.S.players.length,cardR:card.right,saved:localStorage.getItem('grandquiz-v1')}});
    if(m.sw>m.iw+1)errs.push(tag+' horizontal overflow on win '+m.sw+'>'+m.iw);
    if(m.cardR>m.iw+1)errs.push(tag+' win card wider than viewport');
    if(m.rows!==m.np)errs.push(tag+' stats rows '+m.rows+' != '+m.np);
    if(m.saved){try{const s=JSON.parse(m.saved);if(s.phase!=='over')errs.push(tag+' finished game left a resumable save (phase '+s.phase+')')}catch(e){errs.push(tag+' corrupt save')}}
  }
  await p.close();return errs;
}
(async()=>{const b=await chromium.launch();let all=[];
 const rs=await Promise.all(CFGS.map(c=>play(b,c).catch(e=>[JSON.stringify(c)+' HARNESS '+e.message])));rs.forEach(r=>all=all.concat(r));
 console.log(all.slice(0,20));if(all.length)process.exitCode=1;await b.close()})();
