// Names: the host name (HOST_NAME) and the prize word (PRIZE) are one-line constants in build/game.js.
// (a) host lines in L only reach them through {h} / {z} / {Z}; (b) with the test hook window.GQ_NAMES_OVERRIDE the whole
// visible game follows the override; (c) without it the game uses the owner's names: JACKPOT JACK / badges, with no seal/Curator left.
const {chromium}=require('playwright');const fs=require('fs');
const root=process.env.GQ_ROOT||'/home/user/gq';
const fails=[];const A=(c,m)=>{if(!c)fails.push(m)};
const js=fs.readFileSync(root+'/build/game.js','utf8');
const grab=re=>{const m=js.match(re);A(m,'ASSERT missing '+re);return m&&m[1]};
// (a) same extraction as build/gen_lines.js
const L=eval('('+grab(/const L=(\{[\s\S]*?\n\});/)+')');
A(eval(grab(/const HOST_NAME=('[^']*')/))==='Jackpot Jack','ASSERT HOST_NAME default changed');
const PRIZE=eval('('+grab(/const PRIZE=(\{[^}]*\})/)+')');A(PRIZE.one==='badge'&&PRIZE.many==='badges','ASSERT PRIZE default changed');
let nh=0,nz=0;
for(const[k,pool]of Object.entries(L))pool.forEach((t,i)=>{A(!/curator|seals?\b/i.test(t),`ASSERT literal host/prize word in ${k}-${i}: ${t}`);
  if(/\{h\}/.test(t))nh++;if(/\{[zZ]\}/.test(t))nz++});
A(nh>=3&&nz>=15,`ASSERT too few placeholders ({h} ${nh}, {z}/{Z} ${nz})`);
const body=fs.readFileSync(root+'/build/body.html','utf8');A(!/curator|seal/i.test(body.replace(/data-gq/g,'')),'ASSERT literal host/prize word in body.html');
const BAD=/seal|curator/i;
(async()=>{const b=await chromium.launch();
async function run(ov){
  const p=await b.newPage({viewport:{width:1200,height:900}});const errs=[];
  p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await p.addInitScript(ov=>{if(ov)window.GQ_NAMES_OVERRIDE=ov;window.__said=[];window.SpeechSynthesisUtterance=function(t){this.text=t};
    Object.defineProperty(window,'speechSynthesis',{value:{speaking:false,pending:false,getVoices:()=>[],cancel(){},speak(u){window.__said.push(u.text);setTimeout(()=>u.onend&&u.onend(),5)}}});
    localStorage.clear();localStorage.setItem('grandquiz-v1-set',JSON.stringify({host:'full',voice:'browser',n:2,extras:1}))},ov||null);
  await p.goto('file://'+root+'/dist/index.html');await p.waitForTimeout(400);
  const r={errs};
  r.setup=await p.textContent('#setup');r.howto=await p.textContent('.side');
  await p.click('#startBtn');await p.waitForTimeout(300);
  r.badge=await p.evaluate(()=>{const e=document.querySelector('#capt b');return e&&e.textContent});
  await p.click('#introGo');await p.waitForTimeout(200);
  // forced seal (Classic flow, so the "won the ... seal" message stays on screen)
  await p.evaluate(()=>{const P=window.__poly,S=P.S;S.set.extras=0;S.players[S.turn].kid=false;P.ask({c:1,seal:true,types:['mc'],d:1,quiet:true})});
  await p.waitForTimeout(250);r.qtag=await p.textContent('#qcard .qh');
  await p.evaluate(()=>{const P=window.__poly,q=P.Q[P.S.q.i];const o=[...document.querySelectorAll('.opt')].find(e=>e.textContent.trim().endsWith(q.a)||e.dataset.a===q.a);(o||document.querySelector('.opt')).click()});
  for(let i=0;i<40;i++){await p.waitForTimeout(150);if(await p.$('#contBtn'))await p.click('#contBtn').catch(()=>{});if(await p.evaluate(()=>window.__poly.S.players[0].seals[1]))break}
  await p.waitForTimeout(300);r.msg=await p.evaluate(()=>window.__poly.S.msg);
  // winning-seal flow: rivals pick, then the wager card
  await p.evaluate(()=>{const P=window.__poly,S=P.S;S.set.extras=1;S.turn=1;const pl=S.players[1];pl.kid=false;for(let j=0;j<6;j++)pl.seals[j]=j<S.set.target-1;pl.pos=30;S.q=null;P.land()});
  await p.waitForTimeout(400);r.oppick=await p.textContent('#qcard');
  await p.evaluate(()=>{const b=document.querySelector('#qcard [data-op]');b&&b.click()});await p.waitForTimeout(400);r.wager=await p.textContent('#qcard');
  await p.evaluate(()=>{window.__fx&&window.__fx.seal({name:'Red'},2)});await p.waitForTimeout(100);r.fx=await p.evaluate(()=>{const e=document.getElementById('fx-seal');return e?e.textContent:''});
  await p.evaluate(()=>window.__poly.showWin(0));
  for(let i=0;i<60;i++){await p.waitForTimeout(250);if(await p.evaluate(()=>window.__said.some(t=>/Goodnight/.test(t))))break}
  r.win=await p.textContent('#win');r.text=await p.evaluate(()=>document.body.innerText);
  r.attrs=await p.evaluate(()=>[...document.querySelectorAll('[title],[aria-label]')].map(e=>(e.getAttribute('title')||'')+' '+(e.getAttribute('aria-label')||'')).join('|'));
  r.gear=await p.evaluate(()=>{const g=document.getElementById('fx-gear');return g?g.textContent:''});
  r.said=await p.evaluate(()=>window.__said.join('\n'));
  await p.close();return r}
// (b) override
const o=await run({host:'Buddy',one:'star',many:'stars'});
A(o.badge==='BUDDY','ASSERT caption badge with override: '+o.badge);
A(/hosted by Buddy\./.test(o.setup)&&/Quick: 3 stars/.test(o.setup),'ASSERT setup note/lengths not overridden: '+o.setup.slice(0,200));
A(/win that subject's star\./.test(o.howto)&&/Collect stars in different subjects/.test(o.howto),'ASSERT how-to-play not overridden');
A(/Star question/.test(o.qtag),'ASSERT question tag: '+o.qtag);
A(/won the Screen & Sound star!/.test(o.msg||''),'ASSERT seal win message: '+o.msg);
A(/is one star from victory/.test(o.oppick),'ASSERT rivals-pick card: '+o.oppick);
A(/wager a star\?/.test(o.wager)&&/Wager a star/.test(o.wager),'ASSERT wager card: '+o.wager);
A(/(History|Screen & Sound) star$/.test(o.fx),'ASSERT fx seal stamp: '+o.fx);
A(/Stars/i.test(o.win),'ASSERT win table header');
A(/Dice, answers, stars and fanfares/.test(o.gear),'ASSERT fx gear text: '+o.gear.slice(0,120));
A(/I'm your host, Buddy\./.test(o.said)&&/I'm Buddy\. Goodnight!/.test(o.said),'ASSERT host lines not overridden');
A(/Screen and Sound star question\./.test(o.said),'ASSERT spoken seal-question intro not overridden');
for(const[k,v]of Object.entries({text:o.text,attrs:o.attrs,gear:o.gear,said:o.said,fx:o.fx}))A(!BAD.test(v),`ASSERT /seal|curator/ still visible with override in ${k}: `+(v.match(/.{0,60}(seal|curator).{0,30}/i)||[''])[0]);
// (c) default
const d=await run(null);
A(d.badge==='JACKPOT JACK','ASSERT default caption badge: '+d.badge);
A(/hosted by Jackpot Jack\./.test(d.setup)&&/Quick: 3 badges/.test(d.setup),'ASSERT default setup text');
A(/win that subject's badge\./.test(d.howto)&&/Collect badges in different subjects/.test(d.howto),'ASSERT default how-to-play');
A(/Badge question/.test(d.qtag),'ASSERT default question tag: '+d.qtag);
A(/won the Screen & Sound badge!/.test(d.msg||''),'ASSERT default seal message: '+d.msg);
A(/is one badge from victory/.test(d.oppick),'ASSERT default rivals-pick card');
A(/wager a badge\?/.test(d.wager),'ASSERT default wager card');
A(/(History|Screen & Sound) badge$/.test(d.fx),'ASSERT default fx stamp: '+d.fx);
A(/I'm your host, Jackpot Jack\./.test(d.said)&&/I'm Jackpot Jack\. Goodnight!/.test(d.said),'ASSERT default opener/sign-off');
A(/Screen and Sound badge question\./.test(d.said),'ASSERT default spoken seal-question intro');
A(/Dice, answers, badges and fanfares/.test(d.gear),'ASSERT default gear text');
for(const[k,v]of Object.entries({text:d.text,attrs:d.attrs,gear:d.gear,said:d.said,fx:d.fx}))A(!BAD.test(v),`ASSERT /seal|curator/ still visible by default in ${k}: `+(v.match(/.{0,60}(seal|curator).{0,30}/i)||[''])[0]);
await b.close();
for(const e of [...o.errs,...d.errs])fails.push('ASSERT console: '+e);
if(fails.length){fails.forEach(f=>console.log(f));process.exit(1)}console.log('R3-NAMES OK');
})().catch(e=>{console.log('ASSERT crash',e);process.exit(1)});
