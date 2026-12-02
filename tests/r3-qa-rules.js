// R3 QA: game rules. Steal order, no steal on true/false / this-or-that / after 50:50, 50:50 removes exactly two wrong
// answers, a lost wager costs exactly one seal, kids only get easy questions, undo on a judged list question rolls back
// stats (and emits gq:undo), Swap is hidden once the answer is shown, the list timer pauses under the setup overlay, and
// the recorded-clip chain plays one clip at a time even when a clip is longer than 8 s (mocked HTMLAudioElement).
// Every block fails if the behaviour it guards is broken again. Run: GQ_ROOT=<root> node tests/r3-qa-rules.js
const {chromium}=require('playwright');const path=require('path');
const root=process.env.GQ_ROOT||path.join(__dirname,'..');
const SET={n:4,names:['Ana','Ben','Cleo','Dev','',''],kids:[0,0,0,0,0,0],host:'off',hostLast:'bal',sfx:0,diff:'mix',mode:'mc',extras:1,target:3};
(async()=>{const b=await chromium.launch();const errs=[];const ok=(c,m)=>{if(!c)errs.push('ASSERT '+m)};
const open=async(set,init)=>{const ctx=await b.newContext({viewport:{width:1280,height:860}});await ctx.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));
  const p=await ctx.newPage();p.setDefaultTimeout(8000);
  p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push('CONSOLE '+m.text())});
  await p.addInitScript(s=>{try{localStorage.removeItem('grandquiz-v1');localStorage.setItem('grandquiz-v1-set',s)}catch(e){}},JSON.stringify(set));
  if(init)await p.addInitScript(init);
  await p.goto('file://'+root+'/dist/index.html');await p.waitForTimeout(500);
  await p.click('#startBtn');await p.waitForTimeout(300);if(await p.isVisible('#introGo'))await p.click('#introGo');
  await p.waitForFunction(()=>window.__poly.S&&window.__poly.S.phase==='roll',null,{timeout:30000});
  await p.evaluate(()=>{const P=window.__poly;window.T={
    askType(t,opt={}){const S=P.S;S.turn=0;S.set.mode=opt.mode||'mc';S.q=null;
      const i=P.Q.findIndex(q=>q.t===t&&(t!=='mc'||q.w.length===3)&&(!opt.short||q.id&&[q.a,...q.w].every(x=>x.split(/\s+/).length<=6)));const q=P.Q[i];
      S.decks[`c${q.c}|${t}|${q.d}`]=[i];if(S.seen)delete S.seen[i];P.ask({c:q.c,seal:false,d:q.d,types:[t]});return i},
    landAt(pos){const S=P.S;S.turn=0;S.q=null;S.lv=null;S.wg=null;S.op=null;S.players[0].pos=pos;S.phase='moving';P.land();return S.phase},
    wrong(){const s=P.S.q,a=P.Q[s.i].a;return s.opts.findIndex((o,j)=>o!==a&&!s.tried.includes(j)&&!s.gone.includes(j))},
    pickWrong(){const j=T.wrong();document.querySelector(`.opt[data-o="${j}"]`).click();return j},
    stats(i){const a=P.S.players[i].st||{};return {q:a.q||0,ok:a.ok||0}}}});
  return {ctx,p}};
try{
{const {ctx,p}=await open(SET);

// --- steal goes to the rival with the fewest seals (ties: next in turn order)
for(const [seals,want] of [[[0,2,0,1],2],[[0,1,2,0],3],[[0,0,0,1],1],[[2,1,1,1],1]]){
  const got=await p.evaluate(sc=>{const S=window.__poly.S;S.players.forEach((pl,i)=>{pl.seals=[0,1,2,3,4,5].map(j=>j<sc[i]);pl.tok=0});
    T.askType('mc');T.pickWrong();return S.q.stealer},seals);
  ok(got===want,`stealer for seal counts ${seals} should be player ${want}, got ${got}`)}

// --- no steal on true/false or this-or-that
for(const t of ['tf','first']){const r=await p.evaluate(t=>{const S=window.__poly.S;S.players.forEach(pl=>{pl.seals=[0,0,0,0,0,0].map(()=>false);pl.tok=0});
    T.askType(t);T.pickWrong();return {stealer:S.q.stealer,done:S.q.done}},t);
  ok(r.stealer==null&&r.done,`${t}: a wrong answer ends the question with no steal (${JSON.stringify(r)})`)}

// --- 50:50 removes exactly two wrong answers (never the right one), and a miss after 50:50 offers no steal
for(let k=0;k<8;k++){const r=await p.evaluate(()=>{const P=window.__poly,S=P.S;S.players[0].tok=1;T.askType('mc');
    const l=document.getElementById('l50');if(!l)return {no50:true};l.click();const s=S.q,a=P.Q[s.i].a;
    const gone=s.gone.slice(),goneWrong=gone.every(j=>s.opts[j]!==a),tok=S.players[0].tok;T.pickWrong();
    return {gone:gone.length,uniq:new Set(gone).size,goneWrong,tok,stealer:s.stealer,done:s.done}});
  if(r.no50){ok(false,'50:50 button missing with a token in hand');break}
  ok(r.gone===2&&r.uniq===2&&r.goneWrong,`50:50 must remove exactly two wrong answers (${JSON.stringify(r)})`);
  ok(r.tok===0,'50:50 costs one token');
  ok(r.stealer==null&&r.done,`no steal after 50:50 (${JSON.stringify(r)})`)}

// --- a lost wager removes exactly one seal (and does not award the wagered one)
{const r=await p.evaluate(async()=>{const S=window.__poly.S,pl=S.players[0];S.players.forEach(x=>{x.kid=false;x.tok=0});pl.seals=[true,true,false,false,false,false];
   let ph=T.landAt(12);if(ph==='oppick')document.querySelector('[data-op]').click();if(S.phase!=='wager')return {ph:S.phase};
   document.querySelector('[data-wg="1"]').click();const c=S.q.c,wager=S.q.wager;
   for(let n=0;n<3&&!S.q.done;n++){if(T.wrong()<0)break;T.pickWrong();for(let w=0;w<20&&!S.q.done;w++)await new Promise(r=>setTimeout(r,100)) /* r3 audio: locked-in pause on seal/final picks */}
   if(!S.q.done)return {notDone:true};await new Promise(r=>setTimeout(r,50)); /* let the (host-off) read-out chain settle, as a real tap would */const stole=S.q.stole;document.getElementById('contBtn').click();
   return {wager,stole,n:pl.seals.filter(Boolean).length,won:pl.seals[c],turn:S.turn}});
 ok(r.wager===true,'wager key/button sets up a wager question '+JSON.stringify(r));
 ok(r.n===1&&r.won===false,`lost wager must cost exactly one seal: had 2, now ${r.n} (${JSON.stringify(r)})`);
 ok(r.turn===1,'turn passes after a lost wager')}

// --- kids only get easy questions (every square, including seal squares on a would-be winning seal)
{const bad=await p.evaluate(async()=>{const P=window.__poly,S=P.S,pl=S.players[0],out=[];
   for(let pos=0;pos<36;pos++){pl.kid=true;pl.seals=[true,true,false,false,false,false];const ph=T.landAt(pos);
     if(ph==='question'){const d=P.Q[S.q.i].d;if(d!==1)out.push(`square ${pos}: level ${d}`)}else if(ph!=='roll')out.push(`square ${pos}: phase ${ph}`);await new Promise(r=>setTimeout(r,20))}
   pl.kid=false;return out});
 ok(bad.length===0,'kids must get level-1 questions with no level pick / wager / rivals choose: '+bad.slice(0,4).join('; '))}

// --- Swap is offered before the answer is shown, hidden after
{const r=await p.evaluate(()=>{const S=window.__poly.S;S.players[0].tok=1;T.askType('mc',{mode:'open'});const before=!!document.getElementById('lswap');
   document.getElementById('showBtn').click();return {before,after:!!document.getElementById('lswap'),shown:S.q.shown}});
 ok(r.before,'swap lifeline offered on an unrevealed open answer');
 ok(r.shown&&!r.after,'swap lifeline must be hidden once the answer is shown '+JSON.stringify(r))}

// --- undo on a judged list question rolls back stats and emits gq:undo with the question id
{await p.evaluate(()=>{const S=window.__poly.S;S.players[0].tok=0;window.__undo=[];document.addEventListener('gq:undo',e=>window.__undo.push(e.detail));T.askType('list');
   document.getElementById('goBtn').click();document.getElementById('showBtn').click()});
 const before=await p.evaluate(()=>({st:T.stats(0),id:window.__poly.S.q.id}));
 await p.click('[data-judge="1"]');const mid=await p.evaluate(()=>({st:T.stats(0),done:window.__poly.S.q.done}));
 ok(mid.done&&mid.st.q===before.st.q+1&&mid.st.ok===before.st.ok+1,'judging a list question counts it '+JSON.stringify(mid));
 ok(await p.isVisible('#undoBtn'),'undo offered after judging a list question');
 await p.click('#undoBtn');const aft=await p.evaluate(()=>({st:T.stats(0),done:window.__poly.S.q.done,shown:window.__poly.S.q.shown,ev:window.__undo}));
 ok(!aft.done&&aft.shown&&JSON.stringify(aft.st)===JSON.stringify(before.st),`undo must roll back the verdict and stats (${JSON.stringify(before.st)} -> ${JSON.stringify(aft.st)})`);
 ok(aft.ev.length===1&&aft.ev[0].id===before.id,'undo emits one gq:undo with the question id '+JSON.stringify(aft.ev))}

// --- the list countdown pauses while the setup overlay is open, and resumes after
{await p.evaluate(()=>{T.askType('list');document.getElementById('goBtn').click()});await p.waitForTimeout(1100);
 await p.evaluate(()=>document.getElementById('newBtn').click());const t0=await p.evaluate(()=>window.__poly.S.q.timer);
 await p.waitForTimeout(2600);const t1=await p.evaluate(()=>window.__poly.S.q.timer);
 ok(await p.isVisible('#sov.on'),'setup overlay opened mid-question');
 ok(t1===t0,`list timer must not run while setup is open (${t0} -> ${t1})`);
 await p.click('#cancelBtn');await p.waitForTimeout(2300);const t2=await p.evaluate(()=>window.__poly.S.q.timer);
 ok(t2<=t1-2,`list timer resumes after closing setup (${t1} -> ${t2})`)}
await ctx.close()}

// --- clip chain: a 9 s question clip must finish before the next clip starts; every chain clip plays once, in order
{const mock=()=>{const log=window.__alog=[];let live=0;window.__overlap=0;
  window.POLY_CLIPS=new Proxy({},{get:(t,k)=>typeof k==='string'&&!/^(then|toJSON)$/.test(k)?'mock:'+k:undefined});
  window.Audio=class{constructor(src){this.src=src;this.key=String(src).slice(5);this.playbackRate=1;this.paused=true;this.duration=NaN;log.push({ev:'new',k:this.key,t:performance.now()})}
    play(){if(!this.paused)return Promise.resolve();this.paused=false;if(++live>1)window.__overlap++;log.push({ev:'play',k:this.key,t:performance.now()});
      const dur=/-ask$/.test(this.key)?9:0.25;setTimeout(()=>{this.duration=dur;this.onloadedmetadata&&this.onloadedmetadata()},30);
      this._t=setTimeout(()=>{if(this.paused)return;this.paused=true;live--;log.push({ev:'ended',k:this.key,t:performance.now()});this.onended&&this.onended()},dur*1000/(this.playbackRate||1));return Promise.resolve()}
    pause(){clearTimeout(this._t);if(!this.paused){this.paused=true;live--;log.push({ev:'pause',k:this.key,t:performance.now()})}}
    addEventListener(){}removeEventListener(){}}};
 const {ctx,p}=await open({...SET,n:2,host:'lean',voice:'clips',rate:1},mock);
 await p.keyboard.press('Escape');await p.waitForTimeout(300); // skip() whatever the host is still saying, so only one host chain runs
 const info=await p.evaluate(()=>{window.__alog.length=0;window.__overlap=0;const i=T.askType('mc',{short:true});return {id:window.__poly.Q[i].id,n:window.__poly.S.q.opts.length}});
 const last=await p.waitForFunction(id=>{const l=window.__alog;const k=l.findIndex(e=>e.k===id+'-ask'&&e.ev==='new');return k>=0&&l.slice(k).filter(e=>e.ev==='ended'&&/^o-/.test(e.k)).length>=4?true:false},info.id,{timeout:25000}).then(()=>true,()=>false);
 await p.waitForTimeout(400);
 const r=await p.evaluate(id=>{const l=window.__alog,k=l.findIndex(e=>e.k===id+'-ask'&&e.ev==='new'),ch=l.slice(k);
   return {overlap:window.__overlap,made:ch.filter(e=>e.ev==='new').map(e=>e.k),askEnd:ch.find(e=>e.k===id+'-ask'&&e.ev!=='new'&&e.ev!=='play'),askPlay:ch.find(e=>e.k===id+'-ask'&&e.ev==='play')}},info.id);
 ok(last,'clip chain finished (question clip + 4 answer clips) within 25 s');
 ok(r.overlap===0,`two clips played at once ${r.overlap} time(s) (a 9 s clip was overrun by the next one)`);
 ok(r.askEnd&&r.askEnd.ev==='ended'&&r.askEnd.t-r.askPlay.t>=8900,'the 9 s question clip must play to its end '+JSON.stringify(r.askEnd&&{ev:r.askEnd.ev,ms:Math.round(r.askEnd.t-r.askPlay.t)}));
 const exp=1+2*info.n;ok(r.made.length===exp&&new Set(r.made).size===exp,`each chain clip plays exactly once (${exp} expected): ${r.made.join(',')}`);
 ok(r.made[1]==='x-isit-a'&&/^o-/.test(r.made[2])&&r.made[exp-2]==='x-or-d','chain order: question, "is it A", option, ..., "or D", option: '+r.made.join(','));
 await ctx.close()}
}catch(e){errs.push('ASSERT test crashed: '+e.message.split('\n')[0])}
await b.close();
if(errs.length){errs.forEach(e=>console.log(/^ASSERT/.test(e)?e:'ASSERT error: '+e));process.exit(1)}
console.log('R3-QA-RULES OK')})();
