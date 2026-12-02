// R3 writer lane: host script rewrite, opener/sign-off, streak token line, How to play, lines.tsv sync
const {chromium}=require('playwright');const fs=require('fs');const cp=require('child_process');
const root=process.env.GQ_ROOT||'/home/user/v2';
const fails=[];const A=(c,m)=>{if(!c)fails.push(m)};
const BAD=/vault|curator|museum|plaque|exhibit|display case|galler|glass case|archive|statue|pillar|cabinet|scholar|alas|favourite|right then|colour/i;
const grabL=js=>eval('('+js.match(/const L=(\{[\s\S]*?\n\});/)[1]+')');
const GJS=fs.readFileSync(root+'/build/game.js','utf8'),L=grabL(GJS);
// fixed placeholders as line() fills them: {g} game, {h} host name, {z}/{Z} prize word singular/plural
const FIXED={g:eval(GJS.match(/const GAME=('[^']*')/)[1]),h:eval(GJS.match(/const HOST_NAME=('[^']*')/)[1]),z:eval('('+GJS.match(/const PRIZE=(\{[^}]*\})/)[1]+')').one,Z:eval('('+GJS.match(/const PRIZE=(\{[^}]*\})/)[1]+')').many};
const fixed=t=>t.replace(/\{([ghzZ])\}/g,(_,x)=>FIXED[x]);
// original pools: last commit before the writer change (falls back to HEAD when run before committing)
let oldJs;try{oldJs=cp.execSync('git -C '+root+' log --format=%H -1 --grep="^r3 writer" ',{encoding:'utf8'}).trim();
  oldJs=cp.execSync('git -C '+root+' show '+(oldJs?oldJs+'~1':'HEAD')+':build/game.js',{encoding:'utf8',maxBuffer:1e8})}catch(e){oldJs=null}
const L0=oldJs?grabL(oldJs):null;A(L0,'ASSERT could not load original game.js from git');
const NEW=['opener','signoff','streaktok','streaktok_g','list40'];
// 1. wording rules
for(const[k,pool]of Object.entries(L))pool.forEach((t,i)=>{A(!BAD.test(t),`ASSERT banned word in ${k}-${i}: ${t}`);
  if(/\{n\}/.test(t)||/_g$/.test(k))A(!(k.endsWith('_g')&&/\{n\}/.test(t)),`ASSERT {n} in _g pool ${k}-${i}`);
  A(!/pass the dice/i.test(t),`ASSERT "pass the dice" still in ${k}-${i}`);});
A(!/easy/i.test(L.wager.join(' ')),'ASSERT wager line still says easy');
// 2. pool sizes and placeholders unchanged
const ph=t=>(t.match(/\{[^hzZ]\}/g)||[]).sort().join(''); // {h}/{z}/{Z} replaced literal host/prize words, so they don't count as changes
if(L0){for(const k of Object.keys(L0)){A(L[k]&&L[k].length===L0[k].length,`ASSERT pool length changed: ${k}`);
    if(L[k])L0[k].forEach((t,i)=>A(ph(t)===ph(L[k][i]),`ASSERT placeholders changed ${k}-${i}`))}
  for(const k of Object.keys(L))A(L0[k]||NEW.includes(k),`ASSERT unexpected new pool ${k}`)}
for(const k of Object.keys(L))if(L[k+'_g'])A(L[k].length===L[k+'_g'].length,`ASSERT _g length mismatch ${k}`);
for(const k of NEW)A(L[k]&&L[k].length===1,`ASSERT new pool ${k} missing`);
// 3. repo files
A(!fs.existsSync(root+'/build/host-lines-proposed.js'),'ASSERT host-lines-proposed.js still present');
const body=fs.readFileSync(root+'/build/body.html','utf8');
A(!/colour/i.test(body),'ASSERT colour in body.html');
A(/With Extras on, winning a <span data-gq="one"><\/span> ends your turn/.test(body),'ASSERT seal-ends-turn rule not qualified');
// 4. lines.tsv: every L key (with placeholder expansions) present and identical
const tsv=new Map(fs.readFileSync(root+'/laptop/data/lines.tsv','utf8').split('\n').filter(Boolean).map(l=>{const i=l.indexOf('\t');return[l.slice(0,i),l.slice(i+1)]}));
const tmp=require('os').tmpdir()+'/r3w-lines.tsv';cp.execSync(`node ${root}/build/gen_lines.js ${tmp}`);
const gen=fs.readFileSync(tmp,'utf8').split('\n').filter(l=>l.startsWith('h-'));
for(const l of gen){const i=l.indexOf('\t'),k=l.slice(0,i);A(tsv.get(k)===l.slice(i+1),`ASSERT lines.tsv stale/missing ${k}`)}
for(const[k,pool]of Object.entries(L))pool.forEach((t,i)=>A([...tsv.keys()].some(x=>x===`h-${k}-${i}`||x.startsWith(`h-${k}-${i}-`)),`ASSERT no tsv key for ${k}-${i}`));
A(tsv.has('h-cb_steals-0-0-2'),'ASSERT cb_steals k=2 clip key missing');
for(const[k,t]of tsv)if(k.startsWith('h-'))A(!BAD.test(t),`ASSERT banned word in tsv ${k}`);
// 5. browser: opener, kicker, sign-off, streak token line, How to play
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1200,height:900}});
const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.addInitScript(()=>{window.__said=[];
  window.SpeechSynthesisUtterance=function(t){this.text=t};
  Object.defineProperty(window,'speechSynthesis',{value:{speaking:false,pending:false,getVoices:()=>[],cancel(){},speak(u){window.__said.push(u.text);setTimeout(()=>u.onend&&u.onend(),20)}}});
  window.__caps=[];document.addEventListener('DOMContentLoaded',()=>{const c=document.getElementById('capt');new MutationObserver(()=>window.__caps.push(c.textContent.slice((c.querySelector('b')||{textContent:''}).textContent.length))).observe(c,{childList:true,characterData:true,subtree:true})});
  localStorage.setItem('grandquiz-v1-set',JSON.stringify({host:'full',voice:'browser',n:2,extras:1}))});
await p.goto('file://'+root+'/dist/index.html');await p.waitForTimeout(400);
A(await p.$('.side .quick li'),'ASSERT .quick list missing');
A(await p.evaluate(()=>{const d=document.querySelector('details.rules-full');return d&&!d.open&&!!d.querySelector('#goal')&&/Full rules/.test(d.querySelector('summary').textContent)}),'ASSERT details.rules-full missing/open or #goal lost');
A(/M mutes the host/.test(await p.textContent('.side .quick')),'ASSERT quick-start does not mention M mute');
await p.click('#startBtn');await p.waitForTimeout(300);
const kick=await p.textContent('#intro .rc-k');A(kick==='Live from Studio Q','ASSERT kicker '+kick);
const opener=fixed(L.opener[0]);
const firstCap=await p.evaluate(()=>window.__caps.filter(Boolean)[0]);
A(firstCap===opener,'ASSERT first caption is not opener: '+firstCap);
A((await p.evaluate(()=>window.__said[0]))===opener,'ASSERT first spoken line is not opener');
await p.click('#introGo');await p.waitForTimeout(200);
// streak token: 4th correct answer in a row speaks the streaktok line
await p.evaluate(()=>{const P=window.__poly,S=P.S;const pl=S.players[S.turn];pl.streak=3;pl.tok=0;pl.kid=false;window.__said.length=0;
  P.ask({c:0,seal:false,types:['mc'],d:1,quiet:true})});
await p.waitForTimeout(200);
await p.evaluate(()=>{const P=window.__poly,q=P.Q[P.S.q.i];const o=[...document.querySelectorAll('.opt')].find(e=>e.textContent.trim().endsWith(q.a)||e.dataset.a===q.a);(o||document.querySelector('.opt')).click()});
await p.waitForTimeout(300);
const right=await p.evaluate(()=>window.__poly.S.q&&window.__poly.S.q.ok);
if(await p.$('#contBtn'))await p.click('#contBtn');
await p.waitForTimeout(1500);
const said=await p.evaluate(()=>window.__said.slice());
A(right===true,'ASSERT forced answer was not correct ('+right+')');if(right===true)A(said.some(t=>/^Four in a row! That's a free lifeline token/.test(t)),'ASSERT streaktok line not spoken: '+JSON.stringify(said));
// sign-off after the win
await p.evaluate(()=>{window.__said.length=0;window.__poly.showWin(0)});
let ok=false;for(let i=0;i<60&&!ok;i++){await p.waitForTimeout(250);ok=await p.evaluate(s=>window.__said.includes(s),fixed(L.signoff[0]))}
A(ok,'ASSERT sign-off not spoken after showWin');
const order=await p.evaluate(()=>window.__said.slice());A(order[order.length-1]===fixed(L.signoff[0]),'ASSERT sign-off is not the last line: '+JSON.stringify(order));
await b.close();
for(const e of errs)fails.push('ASSERT console: '+e);
if(fails.length){fails.forEach(f=>console.log(f));process.exit(1)}console.log('R3-WRITER OK');
})().catch(e=>{console.log('ASSERT crash',e);process.exit(1)});
