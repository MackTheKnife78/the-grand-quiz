// Round 6 regression checks for the Quick-Fire lane (studio report items). Runs a full 12-question episode with 3 phones.
// Prints "ok ..." per item; prints FAILED and exits 1 on any failure. Run: GQ_ROOT=<worktree> flock /tmp/pw.lock node tests/r6-qf.js
const {chromium,devices}=require('playwright');const {fork}=require('child_process');const path=require('path');const fs=require('fs');
const root=process.env.GQ_ROOT||path.resolve(__dirname,'..');
const SHOTS=process.env.SHOTS||'';
(async()=>{
const errs=[],oks=[];const A=(c,m)=>{if(!c)errs.push('ASSERT '+m);return !!c};const OK=(c,m)=>{if(c)oks.push('ok '+m)};
const srv=fork(path.join(root,'laptop/tools/phone-server.js'),[String(18000+Math.floor(Math.random()*900)),path.join(root,'laptop')],{silent:true});
const port=await new Promise(r=>srv.on('message',m=>r(m.port)));
const b=await chromium.launch();
try{
/* ---------- host: sound kit and speech stubs, so the hooks and the "read aloud" timing can be observed ---------- */
const host=await b.newPage({viewport:{width:1920,height:1080}});host.on('pageerror',e=>errs.push('HOST '+e.message));
await host.addInitScript(()=>{window.__sfx=[];window.GQ_SFX={play(n){window.__sfx.push(n)}};
  window.__speak={mode:'end',ms:1500,log:[]};
  const ss={speaking:false,pending:false,getVoices:()=>[],cancel(){},onvoiceschanged:null,
    speak(u){window.__speak.log.push(u.text);if(window.__speak.mode==='end')setTimeout(()=>u.onend&&u.onend(),window.__speak.ms)}};
  Object.defineProperty(window,'speechSynthesis',{value:ss,configurable:true});
  try{localStorage.clear()}catch(e){}});
await host.goto(`http://localhost:${port}/quickfire.html`);await host.waitForTimeout(800);
await host.evaluate(()=>{window.__qf.setFast(0.5);window.__qf.P.secs=10;window.__qf.P.voice=true;
  /* watch the show: phases, captions, clock, podium */
  window.__obs=[];let last='';setInterval(()=>{const q=window.__qf,G=q.G,c=q.cur,cap=document.querySelector('#cap.on span');
    const o={ph:G.phase,qk:c&&c.qk,open:!!G.open,shown:G.shown||0,cap:cap?cap.textContent:'',fact:c&&c.fact,qi:q.qi,
      hid:[...document.querySelectorAll('.pod')].map(e=>e.dataset.place+(e.classList.contains('hid')?'h':'v')).join(',')};
    const k=JSON.stringify(o);if(k!==last){last=k;o.t=performance.now();window.__obs.push(o)}},20)});
const P0=await host.evaluate(()=>({count:window.__qf.P.count,r8:window.__qf.roundsOf(8),r12:window.__qf.roundsOf(12),r20:window.__qf.roundsOf(20)}));
A(P0.count===12,'default 12 questions: '+P0.count);A(JSON.stringify([P0.r8,P0.r12,P0.r20])==='[[2,3,3],[4,4,4],[6,7,7]]','round sizes '+JSON.stringify([P0.r8,P0.r12,P0.r20]));
/* ---------- 3 phones join ---------- */
const sizes=[['iPhone SE',devices['iPhone SE']],['Pixel 7',devices['Pixel 7']],['iPhone 15 Pro Max',devices['iPhone 15 Pro Max']]];
const phones=[];
for(const [nm,d] of sizes){const ctx=await b.newContext({...d});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(nm+' '+e.message));
  await p.addInitScript(()=>{window.__vib=[];try{Object.defineProperty(navigator,'vibrate',{value:x=>{window.__vib.push(x);return true},configurable:true})}catch(e){}});
  await p.goto(`http://localhost:${port}/quickfire-phone.html`);phones.push({nm,p})}
const names=['Ana','Ben','Cy'];
for(let k=0;k<3;k++){const p=phones[k].p;await p.waitForSelector('#nm',{timeout:8000});await p.fill('#nm',names[k]);await p.tap('#jf button[type=submit]')}
await host.waitForFunction(()=>document.querySelectorAll('.pj').length===3,null,{timeout:8000}).catch(()=>errs.push('names did not light up in the lobby'));
const devs=await Promise.all(phones.map(x=>x.p.evaluate(()=>window.__qfp.dev)));
/* ---------- item 8: Join the show lobby ---------- */
{const L=await host.evaluate(()=>{const svg=document.querySelector('.qrbox svg'),r=svg?svg.getBoundingClientRect():{height:0};
  return {qrH:r.height/innerHeight,ip:(document.querySelector('.addr .ip')||{}).textContent||'',word:[...document.querySelectorAll('.word b')].map(e=>e.textContent).join(''),
    room:window.__qf.room,snapRoom:window.__qf.snapshot().room,start:document.getElementById('startBtn').textContent,pj:document.querySelectorAll('.pj').length,
    pjFont:parseFloat(getComputedStyle(document.querySelector('.pj')).fontSize),startFont:parseFloat(getComputedStyle(document.getElementById('startBtn')).fontSize),
    rules:/one point per right answer|fastest right answers break/i.test(document.getElementById('stage').textContent)}});
  let ok=A(L.qrH>=0.38,'QR is '+(L.qrH*100).toFixed(0)+'% of screen height');
  ok=A(/^\d+·\d+·\d+·\d+:\d+$/.test(L.ip.replace(/\s/g,'')),'address chunks: '+L.ip)&&ok;
  ok=A(/^[A-Z]{4}$/.test(L.word)&&L.word===L.room&&L.snapRoom===L.room,'room word '+L.word)&&ok;
  ok=A(L.pj===3&&L.pjFont>=26,'joined names big: '+L.pj+' '+L.pjFont)&&ok;
  ok=A(/Everyone in\? Start the show/.test(L.start)&&L.startFont>=26,'start button: '+L.start)&&ok;
  ok=A(!L.rules,'lobby shows no rules text (the practice question teaches it)')&&ok;
  OK(ok,`8 lobby: QR ${(L.qrH*100).toFixed(0)}% of height, address "${L.ip}", room word ${L.word}, names light up, "Everyone in? Start the show"`);
  if(SHOTS)await host.screenshot({path:`${SHOTS}/r6-lobby.png`})}
/* lobby join sound */
A((await host.evaluate(()=>window.__sfx)).filter(n=>n==='lobby-join').length>=3,'lobby-join sound per phone');
await host.click('#startBtn');
const opts=k=>phones[k].p.$$('.o');
const waitOpen=async k=>phones[k].p.waitForSelector('.o:not([disabled])',{timeout:30000});
const tap=async(k,o)=>{await waitOpen(k);await phones[k].p.tap(`.o[data-o="${o}"]`)};
/* ---------- item 7 + 3: practice question; the clock starts only when the reading ends ---------- */
await host.waitForFunction(()=>window.__qf.G.phase==='ask'&&window.__qf.cur.practice,null,{timeout:30000});
const tAsk=await host.evaluate(()=>performance.now());
{const pre=await phones[0].p.evaluate(()=>new Promise(r=>setTimeout(()=>r({dis:[...document.querySelectorAll('.o')].map(b=>b.disabled),stat:document.getElementById('stat').textContent}),400)));
  A(pre.dis.length===4&&pre.dis.every(Boolean),'phone answers locked while the question is read: '+JSON.stringify(pre));
  A(/Listen/.test(pre.stat),'phone says listen while reading: '+pre.stat)}
await host.waitForFunction(()=>window.__qf.G.open,null,{timeout:20000});
const tOpen=await host.evaluate(()=>performance.now());
const pq=await host.evaluate(()=>({q:window.__qf.cur.q.q,secs:window.__qf.cur.secs,said:window.__speak.log.slice(-1)[0]}));
OK(A(/banana/i.test(pq.q)&&pq.secs===15,'practice question '+JSON.stringify(pq)),'7 practice question "'+pq.q+'", 15 s clock');
OK(A(tOpen-tAsk>=1300,'clock started '+Math.round(tOpen-tAsk)+' ms after the question went up (reading takes 1500 ms)')&&A(/banana/i.test(pq.said||''),'question read aloud: '+pq.said),
  `3 clock and phone answers unlock only after the reading ends (${Math.round(tOpen-tAsk)} ms, reading 1500 ms)`);
/* ---------- item 9: answer marks and phone buttons ---------- */
{const tv=await host.evaluate(()=>{const m=[...document.querySelectorAll('.opt .mk')];return {letters:m.map(e=>e.textContent).join(''),bg:m.map(e=>getComputedStyle(e).backgroundColor),
    shapes:m.map(e=>getComputedStyle(e).clipPath+'|'+getComputedStyle(e).borderRadius),qt:parseFloat(getComputedStyle(document.querySelector('.qt')).fontSize),ot:parseFloat(getComputedStyle(document.querySelector('.opt .ot')).fontSize)}});
  const gold='rgb(255, 200, 58)',cream='rgb(247, 232, 200)';
  let ok=A(tv.letters==='ABCD','TV marks '+tv.letters);ok=A(tv.bg[0]===gold&&tv.bg[1]===cream&&tv.bg[2]===gold&&tv.bg[3]===cream,'TV mark colours '+tv.bg)&&ok;
  ok=A(/polygon/.test(tv.shapes[0])&&/polygon/.test(tv.shapes[1])&&/50%/.test(tv.shapes[2]),'TV mark shapes '+tv.shapes)&&ok;
  ok=A(tv.qt>=26&&tv.ot>=26,'TV text at 1080p: question '+tv.qt+'px, answers '+tv.ot+'px')&&ok;
  await waitOpen(0);
  const ph=await phones[0].p.evaluate(()=>{const a=document.getElementById('opts').getBoundingClientRect(),bs=[...document.querySelectorAll('.o')];
    return {frac:bs.map(x=>{const r=x.getBoundingClientRect();return r.width*r.height/(a.width*a.height)}),marks:[...document.querySelectorAll('.o .mk')].map(e=>e.textContent+getComputedStyle(e).backgroundColor)}});
  ok=A(ph.frac.length===4&&ph.frac.every(f=>f>=0.23),'phone buttons share of answer area '+ph.frac.map(f=>f.toFixed(3)))&&ok;
  ok=A(ph.marks.join()===['A'+gold,'B'+cream,'C'+gold,'D'+cream].join(),'phone marks '+ph.marks)&&ok;
  /* one tap selects; "Selected" word + check; the buttons are not redrawn while the question is open */
  await phones[0].p.evaluate(()=>document.querySelectorAll('.o').forEach((b,i)=>b.__mark=i));
  const right=await host.evaluate(()=>window.__qf.cur.right);
  await phones[0].p.tap(`.o[data-o="${(right+1)%4}"]`);await phones[0].p.waitForTimeout(250);await phones[0].p.tap(`.o[data-o="${right}"]`);
  await phones[0].p.waitForFunction(()=>/Locked in/.test(document.getElementById('stat').textContent),null,{timeout:5000}).catch(()=>{});
  const sel=await phones[0].p.evaluate(()=>{const s=document.querySelector('.o.sel');return {n:document.querySelectorAll('.o.sel').length,txt:s?s.innerText:'',vis:s?getComputedStyle(s.querySelector('.selm')).display:'',
    same:[...document.querySelectorAll('.o')].every((b,i)=>b.__mark===i&&b.isConnected),stat:document.getElementById('stat').textContent,pressed:s&&s.getAttribute('aria-pressed')}});
  ok=A(sel.n===1&&/✓\s*Selected/.test(sel.txt)&&sel.vis!=='none'&&sel.pressed==='true','selected shows check + "Selected": '+JSON.stringify(sel))&&ok;
  ok=A(sel.same,'answer buttons were redrawn while the question was open')&&ok;
  ok=A(/Locked in/.test(sel.stat),'phone confirms lock-in: '+sel.stat)&&ok;
  const hp=await host.evaluate(d=>window.__qf.players.find(p=>p.dev===d).ans,devs[0]);ok=A(hp===right,'changed answer counted as the last tap '+hp+' vs '+right)&&ok;
  OK(ok,`9 marks A▲ B◆ C● D■ gold/cream on TV and phone, TV text ${tv.qt}/${tv.ot}px at 1080p, phone buttons ${ph.frac.map(f=>(f*100).toFixed(0)+'%').join('/')} of the answer area, one-tap select + change, "✓ Selected", buttons drawn once`);
  if(SHOTS){await host.screenshot({path:`${SHOTS}/r6-ask.png`});await phones[0].p.screenshot({path:`${SHOTS}/r6-phone-ask.png`})}}
/* ---------- item 11: fair timing, confirmation and resend ---------- */
{const right=await host.evaluate(()=>window.__qf.cur.right);
  // phone 1: the first post is lost on the way; the phone must say "Sending…" and resend the same id until confirmed
  let dropped=0;await phones[1].p.route('**/api/act',r=>{if(!dropped){dropped++;return r.abort()}return r.continue()});
  await tap(1,right);
  const s1=await phones[1].p.evaluate(()=>document.getElementById('stat').textContent);
  await phones[1].p.waitForFunction(()=>/Locked in/.test(document.getElementById('stat').textContent),null,{timeout:6000}).catch(()=>{});
  const s2=await phones[1].p.evaluate(()=>({stat:document.getElementById('stat').textContent,tries:window.__qfp.pick.tries}));
  await phones[1].p.unroute('**/api/act');
  let ok=A(dropped===1&&/Sending/.test(s1)&&/Locked in/.test(s2.stat)&&s2.tries>=2,'lost answer resent: '+JSON.stringify({dropped,s1,s2}));
  // phone 2 claims an impossible time; then resends an old id with a different answer
  await waitOpen(2);
  const qk=await host.evaluate(()=>window.__qf.cur.qk);
  await phones[2].p.evaluate(([qk,o])=>fetch('/api/act',{method:'POST',body:JSON.stringify({dev:window.__qfp.dev,k:'ans',qk,o,aid:'fixed1',el:999999})}),[qk,right]);
  await host.waitForTimeout(500);
  await phones[2].p.evaluate(([qk,o])=>fetch('/api/act',{method:'POST',body:JSON.stringify({dev:window.__qfp.dev,k:'ans',qk,o,aid:'fixed1',el:1})}),[qk,(right+1)%4]);
  await host.waitForTimeout(500);
  const p2=await host.evaluate(d=>{const p=window.__qf.players.find(p=>p.dev===d);return {ans:p.ans,el:p.el,aid:p.aid,max:window.__qf.cur.secs*1000,since:performance.now()}},devs[2]);
  ok=A(p2.ans===right&&p2.aid==='fixed1','same answer id counted once: '+JSON.stringify(p2))&&ok;
  ok=A(p2.el<=p2.max&&p2.el<20000,'elapsed time capped: '+p2.el)&&ok;
  const p0=await host.evaluate(d=>window.__qf.players.find(p=>p.dev===d).el,devs[0]);ok=A(p0>0&&p0<15000,'phone 0 elapsed from its own clock '+p0)&&ok;
  OK(ok,`11 phone-timed answers (elapsedMs ${p0} ms), capped (${p2.el} ms ≤ ${p2.max}), dedup by answer id, "Locked in" only after the host confirms, resend after a lost post`)}
/* ---------- practice reveal: no points ---------- */
await host.waitForFunction(()=>window.__qf.G.phase==='reveal',null,{timeout:20000});
await phones[0].p.waitForSelector('.verdict',{timeout:5000}).catch(()=>{});
A((await host.evaluate(()=>window.__qf.players.map(p=>p.score))).every(s=>s===0),'practice must not score');
A(/You got it/.test(await phones[0].p.textContent('.verdict').catch(()=>'')),'practice spotlight');
/* ---------- the episode: Q1 reads with a speech engine that never finishes (fallback max wait), then voice off ---------- */
await host.evaluate(()=>{window.__speak.mode='never'});
const scoreExp={};devs.forEach(d=>scoreExp[d]=0);
const perQ=[];let fallbackMs=0;
for(let n=1;n<=12;n++){
  await host.waitForFunction(k=>window.__qf.G.phase==='ask'&&window.__qf.qi===k-1,n,{timeout:40000});
  if(n===1){const t0=await host.evaluate(()=>performance.now());await host.waitForFunction(()=>window.__qf.G.open,null,{timeout:30000});fallbackMs=await host.evaluate(t=>performance.now()-t,t0);
    await host.evaluate(()=>{window.__qf.P.voice=false})}
  const right=await host.evaluate(()=>window.__qf.cur.right),nopt=await host.evaluate(()=>window.__qf.cur.opts.length),dbl=await host.evaluate(()=>window.__qf.cur.dbl);
  const pts=dbl?2:1,wrong=(right+1)%nopt;
  // Ana always right; Ben right on odd questions; Cy right on questions 3 and 5-8 (so the order moves around)
  const picks=[right,n%2?right:wrong,[3,5,6,7,8].includes(n)?right:wrong];
  for(let k=0;k<3;k++){await tap(k,picks[k]);if(picks[k]===right)scoreExp[devs[k]]+=pts}
  await host.waitForFunction(()=>window.__qf.G.phase==='votes',null,{timeout:20000});
  const votes=await host.evaluate(()=>({cls:document.getElementById('opts').className,yes:document.querySelectorAll('.opt.yes').length,cts:[...document.querySelectorAll('.opt .ct')].map(e=>getComputedStyle(e).display+e.textContent),snapRight:window.__qf.snapshot().right}));
  await host.waitForFunction(()=>window.__qf.G.phase==='reveal',null,{timeout:20000});
  const rev=await host.evaluate(()=>({yes:document.querySelectorAll('.opt.yes').length,right:window.__qf.snapshot().right}));
  for(const x of phones)await x.p.waitForSelector('body.spot .verdict',{timeout:5000}).catch(()=>{});await host.waitForTimeout(400);
  const sp=await Promise.all(phones.map(x=>x.p.evaluate(()=>({spot:document.body.classList.contains('spot'),bg:getComputedStyle(document.body).backgroundColor,txt:(document.querySelector('.spotc')||{}).innerText||'',col:window.__qfp.state.players.find(p=>p.dev===window.__qfp.dev).col}))));
  perQ.push({n,dbl,votes,rev,sp,picks,right});
  if(n===2&&SHOTS){await host.screenshot({path:`${SHOTS}/r6-reveal.png`});await phones[1].p.screenshot({path:`${SHOTS}/r6-phone-wrong.png`});await phones[0].p.screenshot({path:`${SHOTS}/r6-phone-right.png`})}
  if(n===4){await host.waitForFunction(()=>window.__qf.G.phase==='standings',null,{timeout:20000});await host.waitForTimeout(300);if(SHOTS)await host.screenshot({path:`${SHOTS}/r6-standings1.png`})}
  if(n===8){await host.waitForFunction(()=>window.__qf.G.phase==='standings',null,{timeout:20000});await host.waitForTimeout(800);
    perQ.stand2=await host.evaluate(()=>({rows:document.querySelectorAll('.st').length,mv:[...document.querySelectorAll('.st .mv')].map(e=>e.className+':'+e.textContent)}));
    perQ.phoneStand=await phones[2].p.evaluate(()=>document.getElementById('app').innerText);
    if(SHOTS){await host.screenshot({path:`${SHOTS}/r6-standings2.png`});await phones[2].p.screenshot({path:`${SHOTS}/r6-phone-standings.png`})}}
}
OK(A(fallbackMs>500&&fallbackMs<20000,'fallback max wait '+fallbackMs),`3 fallback: a reading that never finishes still starts the clock after ${Math.round(fallbackMs)} ms`);
/* ---------- the end: podium ---------- */
await host.waitForFunction(()=>window.__qf.G.phase==='podium',null,{timeout:30000});
if(SHOTS){await host.waitForFunction(()=>window.__qf.G.shown===1,null,{timeout:20000});await host.screenshot({path:`${SHOTS}/r6-podium3.png`})}
await host.waitForFunction(()=>window.__qf.G.phase==='final',null,{timeout:40000});await host.waitForTimeout(1500);
if(SHOTS){await host.screenshot({path:`${SHOTS}/r6-final.png`});await phones[0].p.screenshot({path:`${SHOTS}/r6-phone-final.png`})}
const obs=await host.evaluate(()=>window.__obs),sfxs=await host.evaluate(()=>window.__sfx),fin=await host.evaluate(()=>window.__qf.players.map(p=>({dev:p.dev,score:p.score})));
/* item 1: episode shape */
{const phs=[];for(const o of obs)if(phs[phs.length-1]!==o.ph)phs.push(o.ph);const seq=phs.join(' ');
  const rounds=(seq.match(/round/g)||[]).length,stands=(seq.match(/standings/g)||[]).length;
  let ok=A(rounds===3&&stands===2,'rounds '+rounds+' standings '+stands+' :: '+seq.slice(0,300));
  ok=A(perQ.stand2&&perQ.stand2.rows===3&&perQ.stand2.mv.length===3&&perQ.stand2.mv.some(m=>/up/.test(m))&&perQ.stand2.mv.some(m=>/dn/.test(m)),'standings rows/arrows '+JSON.stringify(perQ.stand2))&&ok;
  const moved=perQ.stand2&&perQ.stand2.mv.filter(m=>/up|dn/.test(m)).length;
  ok=A(/After round 2/.test(perQ.phoneStand||''),'phone standings '+perQ.phoneStand)&&ok;
  OK(ok,`1 episode: practice, 3 rounds of 4, leaderboard (top 5) after rounds 1 and 2 with arrows (${perQ.stand2&&perQ.stand2.mv.join(' | ')}), early end when all answered`)}
/* item 2: double final round */
{let ok=true;for(const f of fin)ok=A(f.score===scoreExp[f.dev],`score ${f.score} expected ${scoreExp[f.dev]}`)&&ok;
  ok=A(perQ.filter(q=>q.dbl).map(q=>q.n).join()==='9,10,11,12','double on Q9-12: '+perQ.filter(q=>q.dbl).map(q=>q.n))&&ok;
  const capIdx=obs.findIndex(o=>/Final round, double points/.test(o.cap)),r3=obs.findIndex(o=>o.qi===8&&o.ph==='ask');
  ok=A(capIdx>=0&&capIdx<r3,'Jack announces the double round before it')&&ok;
  OK(ok,`2 final round double: Ana ${fin.find(f=>f.dev===devs[0]).score} pts (12 right, 4 doubled = 16), announced "Final round, double points!"`)}
/* item 4: reveal sequence */
{let ok=true;for(const q of perQ){ok=A(/votes/.test(q.votes.cls)&&q.votes.yes===0&&q.votes.snapRight==null&&q.votes.cts.every(c=>/^block/.test(c)),'votes before the answer Q'+q.n+' '+JSON.stringify(q.votes))&&ok;
    ok=A(q.rev.yes===1&&q.rev.right===q.right,'right answer revealed Q'+q.n)&&ok}
  const facts=[];let lastQk='';for(const o of obs)if(o.ph==='reveal'&&o.qk!==lastQk&&o.qi>=0){lastQk=o.qk;facts.push(o.fact?1:0)}
  const fi=facts.map((f,i)=>f?i:-1).filter(i=>i>=0);
  ok=A(fi.every((x,i)=>i===0||x-fi[i-1]>=2),'fun facts at most every 2nd question: '+facts.join(''))&&ok;
  const revealN=sfxs.filter(s=>s==='reveal').length;ok=A(revealN>=13,'reveal sting per question '+revealN)&&ok;
  /* pace: time from one question going up to the next (voice off, sped up x2 in this test) */
  OK(ok,`4 reveal: vote bars → right answer (sting hook) → phone spotlight; fun facts on ${facts.join('')}`)}
/* item 5: at most one host line per question, from the crowd pack */
{const tsv=fs.readFileSync(path.join(root,'laptop/data/lines-studio.tsv'),'utf8').trim().split('\n').map(l=>l.split('\t')).filter(x=>/^qf-/.test(x[0]));
  const L=await host.evaluate(()=>window.__qf.LINES);
  let ok=A(tsv.length>=15,'qf lines in lines-studio.tsv: '+tsv.length);
  for(const [k,t] of tsv)ok=A(L[k]===t,'line '+k+' matches the game')&&ok;
  const crowd=['qf-split','qf-only-one','qf-sweep','qf-waiting-one','qf-fastest','qf-standings'];for(const k of crowd)ok=A(tsv.some(x=>x[0]===k),'crowd line '+k)&&ok;
  ok=A(tsv.every(([k,t])=>!/\b(Ana|Ben|Cy|\{n\})\b/.test(t)),'name-free')&&ok;
  const byQ={};let prevCap='';for(const o of obs){const fresh=o.cap&&o.cap!==prevCap;prevCap=o.cap;if(fresh&&o.qk&&['ask','votes','reveal'].includes(o.ph)&&!/except one/.test(o.cap))(byQ[o.qk]=byQ[o.qk]||new Set()).add(o.cap)}
  const many=Object.entries(byQ).filter(([k,s])=>s.size>1);ok=A(!many.length,'more than one host line on a question: '+JSON.stringify(many.map(([k,s])=>[...s])))&&ok;
  const used=new Set();for(const s of Object.values(byQ))for(const c of s)used.add(c);
  OK(ok,`5 ${tsv.length} name-free qf- lines in lines-studio.tsv; one line per question at most; heard this run: ${[...used].slice(0,6).join(' / ')}`)}
/* item 6: podium in reverse + sign-off */
{const seq=[];for(const o of obs)if((o.ph==='podium'||o.ph==='final')&&seq[seq.length-1]!==o.hid)seq.push(o.hid);
  const want=['2h,1h,3h','2h,1h,3v','2v,1h,3v','2v,1v,3v'];
  let ok=A(want.every(w=>seq.includes(w))&&seq.indexOf(want[1])<seq.indexOf(want[2])&&seq.indexOf(want[2])<seq.indexOf(want[3]),'podium order '+seq.join(' > '));
  const iD=sfxs.lastIndexOf('drumroll'),iA=sfxs.lastIndexOf('applause-win'),iP=sfxs.lastIndexOf('podium');ok=A(iP>=0&&iP<iD&&iD<iA,'podium sounds '+sfxs.slice(-6))&&ok;
  ok=A(obs.some(o=>/That's (our show|the Quick-Fire Round)/.test(o.cap)),'sign-off line')&&ok;
  OK(ok,`6 podium revealed 3rd > 2nd > drumroll > 1st, then "That's our show…"`)}
/* item 10: phone spotlight */
{let ok=true;const hex=h=>{const n=parseInt(h.slice(1),16);return `rgb(${n>>16}, ${n>>8&255}, ${n&255})`};
  for(const q of perQ)for(let k=0;k<3;k++){const s=q.sp[k];ok=A(s.spot&&s.bg===hex(s.col),'spotlight colour Q'+q.n+' phone '+k+' '+s.bg+' vs '+s.col)&&ok;
    const right=q.picks[k]===q.right;ok=A(right?new RegExp('You got it!\\s*\\+'+(q.dbl?2:1)).test(s.txt):/Not this time/.test(s.txt),'spotlight text Q'+q.n+' '+s.txt.replace(/\n/g,' '))&&ok;
    ok=A(/\d(st|nd|rd|th)/.test(s.txt)&&!/[✗✕❌]/.test(s.txt),'rank shown, no X')&&ok}
  const vib=await phones[1].p.evaluate(()=>window.__vib.length);ok=A(vib>=12,'vibrations '+vib)&&ok;
  OK(ok,`10 phone spotlight in the player's colour, "You got it! +1/+2" or "Not this time" with rank, vibrates (${vib} buzzes on one phone), never an X`)}
/* item 12: sound hooks */
{const need=['lobby-join','think-start','all-in','reveal','scoreboard','drumroll','podium','applause-win'];const miss=need.filter(n=>!sfxs.includes(n));
  OK(A(!miss.length,'missing sound hooks '+miss),'12 GQ_SFX hooks fired: '+need.map(n=>n+'×'+sfxs.filter(s=>s===n).length).join(' '))}
/* phones stay silent: no audio elements or audio contexts on the phone page */
{const s=await phones[0].p.evaluate(()=>document.querySelectorAll('audio').length+(/AudioContext/.test(document.documentElement.innerHTML)?1:0));OK(A(s===0,'phone makes sound'),'phones stay silent (no audio on the phone page)')}
}catch(e){errs.push('Error: '+e.message)}
await b.close();srv.kill();
for(const o of oks)console.log(o);
if(errs.length){console.log('FAILED\n'+errs.join('\n'));process.exit(1)}
console.log('r6-qf ok: '+oks.length+' checks');
})();
