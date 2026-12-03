// Phone UI touch checks. Story type: UI + Integration (touch layout, secrecy, seats, reconnect). Gate: BLOCKING.
// Starts laptop/tools/phone-server.js, opens the laptop page and six touch devices (Playwright descriptors, hasTouch),
// forces game states from the laptop page and checks finger rules, swipe/double-tap safety, seats, closest-number
// secrecy, answer leaks in /api/state and reconnects. Phones are driven with page.tap()/touchscreen/CDP touch only.
// Rebuild first:  python3 build/build.py checked GEHASP && LAPTOP=1 python3 build/build.py checked GEHASP
// Run:            node tests/phone-ui.js        (SHOTS=/some/dir to change the screenshot folder)
// Stable hooks used: data-seat, data-a, data-lock, data-k, data-guess on the phone; #swap (Switch player) on the phone.
const {chromium,devices}=require('playwright');const {fork}=require('child_process');const path=require('path');const os=require('os');const fs=require('fs');
const root=process.env.GQ_ROOT||path.resolve(__dirname,'..');
const SHOTS=process.env.SHOTS||'/tmp/claude-0/qa-bot';fs.mkdirSync(SHOTS,{recursive:true});
const errs=[],warns=[];const A=(c,m)=>{if(!c){errs.push('ASSERT '+m);console.log('  x '+m)}return !!c};const W=m=>warns.push('WARN '+m);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=6000,step=150){const t=Date.now();for(;;){let v;try{v=await fn()}catch(e){v=null}if(v)return v;if(Date.now()-t>ms)return null;await sleep(step)}}
const DEVS=[['iPhone SE',devices['iPhone SE']],['Galaxy S8',devices['Galaxy S8']],['Pixel 7',devices['Pixel 7']],
  ['iPhone 15 Pro Max',devices['iPhone 15 Pro Max']],['iPad Mini',devices['iPad Mini']],['Pixel 7 landscape',devices['Pixel 7 landscape']]];
const fname=s=>s.replace(/[^A-Za-z0-9]+/g,'_');
const PRIMARY='[data-lock],[data-guess],[data-a="#rollBtn"],[data-a="#contBtn"]';

let srv,port;
function startServer(p){return new Promise((ok,no)=>{const s=fork(path.join(root,'laptop/tools/phone-server.js'),[String(p),path.join(root,'laptop')],{silent:true});
  s.on('message',m=>ok({s,port:m.port}));s.on('exit',c=>no(new Error('server exited '+c)))})}
const getState=async()=>{const r=await fetch(`http://127.0.0.1:${port}/api/state`,{cache:'no-store'});return r.status===200?r.json():null};

/* finger rules on whatever the phone shows now; ctx names the screen */
async function fingerRules(ph,ctx){
  const nm=ph.nm+' @'+ctx;
  const r=await ph.p.evaluate(PRIMARY=>{
    const vw=innerWidth,vh=innerHeight;
    const bs=[...document.querySelectorAll('button')].filter(b=>{const r=b.getBoundingClientRect();return b.offsetParent&&r.width>0&&r.height>0&&getComputedStyle(b).visibility!=='hidden'});
    const box=b=>{const r=b.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,h:r.height,w:r.width,txt:(b.textContent||'').trim().slice(0,18),
      prim:b.matches(PRIMARY),ans:b.matches('[data-a^="o"]'),fs:parseFloat(getComputedStyle(b).fontSize),scr:(()=>{for(let e=b.parentElement;e;e=e.parentElement){const o=getComputedStyle(e).overflowY;if((o==='auto'||o==='scroll')&&e.scrollHeight>e.clientHeight+1)return e.id||e.className||e.tagName}return ''})(),clip:(()=>{for(let e=b.parentElement;e;e=e.parentElement){const o=getComputedStyle(e).overflowY;if((o==='auto'||o==='scroll')&&e.scrollHeight>e.clientHeight+1){const c=e.getBoundingClientRect();return r.top<c.top-0.5||r.bottom>c.bottom+0.5}}return false})(),fsIn:Math.min(...[...b.querySelectorAll('span')].map(s=>parseFloat(getComputedStyle(s).fontSize)).concat([999]))}};
    const html=getComputedStyle(document.documentElement),body=getComputedStyle(document.body);
    const meta=document.querySelector('meta[name=viewport]');
    return {vw,vh,sw:document.documentElement.scrollWidth,bodySw:document.body.scrollWidth,boxes:bs.map(box),
      htmlTA:html.touchAction,bodyTA:body.touchAction,htmlOB:html.overscrollBehaviorY||html.overscrollBehavior,meta:meta&&meta.content||''}},PRIMARY);
  const B=r.boxes;
  for(const b of B){
    A(b.h>=44,`${nm}: button "${b.txt}" is ${b.h.toFixed(0)} px tall (<44)`);
    if(b.h>=44&&b.h<56)W(`${nm}: button "${b.txt}" is ${b.h.toFixed(0)} px tall (<56 target)`);
    A(b.l>=-1&&b.r<=r.vw+1,`${nm}: button "${b.txt}" outside viewport width (${b.l.toFixed(0)}..${b.r.toFixed(0)} of ${r.vw})`);
    if(b.ans)A(Math.min(b.fs,b.fsIn)>=18,`${nm}: answer "${b.txt}" font ${Math.min(b.fs,b.fsIn)} px (<18)`)}
  const ovl=[],tight=[];
  for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++){const a=B[i],b=B[j];
    const dx=Math.max(b.l-a.r,a.l-b.r),dy=Math.max(b.t-a.b,a.t-b.b);
    if(dx<0&&dy<0){if(a.scr!==b.scr&&(a.scr||b.scr))W(`${nm}: "${(a.scr?a:b).txt}" is partly under "${(a.scr?b:a).txt}" (scroll to reach)`);else ovl.push(`"${a.txt}"/"${b.txt}"`);continue}
    const gap=Math.max(dx,dy);if(gap<7.5){if((a.clip||b.clip)&&a.scr!==b.scr){W(`${nm}: "${(a.clip?a:b).txt}" is partly scrolled out of view next to "${(a.clip?b:a).txt}"`);continue}tight.push({g:gap,p:`"${a.txt}"/"${b.txt}"`})}}
  A(!ovl.length,`${nm}: overlapping buttons ${ovl.slice(0,4).join(', ')}${ovl.length>4?` (+${ovl.length-4})`:''}`);
  tight.sort((x,y)=>x.g-y.g);A(!tight.length,`${nm}: ${tight.length} button pairs closer than 8 px, tightest ${tight.slice(0,3).map(t=>t.p+' '+t.g.toFixed(1)+'px').join(', ')}`)
  A(r.sw<=r.vw+1&&r.bodySw<=r.vw+1,`${nm}: horizontal scroll (scrollWidth ${r.sw}/${r.bodySw} > ${r.vw})`);
  for(const b of B.filter(b=>b.prim)){const cy=(b.t+b.b)/2;
    A(cy>=r.vh/2,`${nm}: primary "${b.txt}" not in bottom half (centre y ${cy.toFixed(0)} of ${r.vh})`);
    A(b.b<=r.vh+1,`${nm}: primary "${b.txt}" below the fold (bottom ${b.b.toFixed(0)} > ${r.vh}), needs scrolling`)}
  if(!/manipulation/.test(r.htmlTA)){if(/manipulation/.test(r.bodyTA))W(`${nm}: touch-action manipulation only on body, not html`);else A(false,`${nm}: no touch-action: manipulation on html/body`)}
  A(r.htmlOB==='none',`${nm}: html overscroll-behavior is "${r.htmlOB}", want none`);
  A(/width=device-width/.test(r.meta),`${nm}: viewport meta missing/incomplete "${r.meta}"`);
  return r}
const shot=(ph,what)=>ph.p.screenshot({path:`${SHOTS}/${what}-${fname(ph.nm)}.png`}).catch(e=>W('screenshot '+what+' '+ph.nm+' '+e.message));

(async()=>{
const ip=Object.values(os.networkInterfaces()).flat().find(a=>a&&a.family==='IPv4'&&!a.internal);const lan=ip?ip.address:'127.0.0.1';
({s:srv,port}=await startServer(18000+Math.floor(Math.random()*900)));
const b=await chromium.launch();
const host=await b.newPage({viewport:{width:1280,height:720}});host.on('pageerror',e=>errs.push('HOST pageerror '+e.message));
const H=f=>host.evaluate(f);
await host.goto(`http://localhost:${port}/`);await H(()=>localStorage.clear());await host.reload();await host.waitForTimeout(800);
await H(()=>{const ins=[...document.querySelectorAll('#setup input[type=text],#setup input:not([type])')];['Ana','Ben','Cy'].forEach((n,i)=>{if(ins[i]){ins[i].value=n;ins[i].dispatchEvent(new Event('input',{bubbles:true}))}})});
await host.click('#startBtn');await host.waitForTimeout(600);
await H(()=>{window.__poly.setHost(false)});
const installCounter=()=>H(()=>{if(window.__oc)return;window.__oc={o:0};document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('#qcard [data-o]'))window.__oc.o++},true)});
await installCounter();
const names=await H(()=>window.__poly.S.players.map(p=>p.name));
console.log('players',names.join(','),'lan',lan,'port',port);

/* ---- phones ---- */
const phones=[];
for(const [nm,d] of DEVS){A(d&&d.hasTouch,nm+' descriptor without touch');const ctx=await b.newContext({...d});const p=await ctx.newPage();
  p.on('pageerror',e=>errs.push(nm+' pageerror '+e.message));await p.goto(`http://${lan}:${port}/phone`);
  const dev=await p.evaluate(()=>localStorage.getItem('grandquiz-phone-dev'));phones.push({nm,p,ctx,dev})}
const claimsNow=()=>H(()=>({...window.__phones.claims}));
async function claim(ph,seat){
  if(!await ph.p.isVisible(`[data-seat="${seat}"]`)){if(await ph.p.isVisible('#swap'))await ph.p.tap('#swap');}
  if(!await ph.p.waitForSelector(`[data-seat="${seat}"]`,{timeout:5000}).catch(()=>null))return A(false,`${ph.nm}: seat ${seat} button not shown`);
  await ph.p.tap(`[data-seat="${seat}"]`);
  // taking over a seat held by another phone asks to confirm (data-yes); tap Yes when it appears
  if(await ph.p.waitForSelector('[data-yes]',{timeout:1200}).catch(()=>null)){if(!ph.confirmShot){ph.confirmShot=1;await fingerRules(ph,'takeover confirm')}await ph.p.tap('[data-yes]')}
  return A(await until(async()=>(await claimsNow())[names[seat]]===ph.dev),`${ph.nm}: laptop did not give seat ${seat} (${names[seat]}) to this phone`)}

// 1. seat pick on every device
for(const ph of phones){A(await ph.p.waitForSelector('[data-seat]',{timeout:6000}).catch(()=>null),ph.nm+': seat pick not shown');
  await fingerRules(ph,'seat pick');await shot(ph,'1-seat-pick')}
for(let k=0;k<3;k++)await claim(phones[k],k);
A(Object.keys(await claimsNow()).length===3,'3 seats claimed');
// a phone that has a seat shows its own name, not the seat list
for(let k=0;k<3;k++)A(await until(async()=>!(await phones[k].p.isVisible('[data-seat]'))),`${phones[k].nm}: still on seat pick after joining`);
// intro -> roll
await phones[1].p.waitForSelector('[data-a="#introGo"]',{timeout:8000}).catch(()=>A(false,'no intro button on phone'));
await phones[1].p.tap('[data-a="#introGo"]').catch(()=>{});
A(await until(()=>H(()=>window.__poly.S.phase==='roll')),'phase roll after intro');

// 2. per device: take over the turn seat, roll screen, forced MC question (leak, swipe, select, double-tap lock), result
let firstLeakChecked=false;
for(const ph of phones){
  const turn=await H(()=>window.__poly.S.turn);
  const prev=Object.entries(await claimsNow()).find(([n])=>n===names[turn]);const prevDev=prev&&prev[1];
  if(!await claim(ph,turn))continue;
  if(prevDev&&prevDev!==ph.dev){const old=phones.find(x=>x.dev===prevDev);
    if(old)A(await until(()=>old.p.isVisible('[data-seat]'),4000),`${old.nm}: after ${ph.nm} took over seat ${turn} the old phone does not go back to seat pick`)}
  // roll screen
  if(!A(await ph.p.waitForSelector('[data-a="#rollBtn"]:not([disabled])',{timeout:5000}).catch(()=>null),`${ph.nm}: no Roll button on its turn`))continue;
  await fingerRules(ph,'roll');await shot(ph,'2-roll');
  // force a multiple-choice question (no roll/move needed)
  await H(()=>{window.__oc.o=0;ask({c:0,seal:false,types:['mc'],d:1})});
  const q=await until(()=>H(()=>{const S=window.__poly.S;return S.phase==='question'&&S.q?{i:S.q.i,a:window.__poly.Q[S.q.i].a,opts:S.q.opts.slice(),t:window.__poly.Q[S.q.i].t}:null}));
  if(!A(q,`${ph.nm}: forced question did not open`))continue;
  if(!A(await ph.p.waitForSelector('[data-a^="o"]',{timeout:6000}).catch(()=>null),`${ph.nm}: no answer buttons on phone`))continue;
  await sleep(500);
  // answer leak: /api/state must not tell which option is correct
  const st=await getState();
  if(A(st&&st.card&&!st.card.done,`${ph.nm}: /api/state has no open card`)){
    const bad=[];const walk=(o,pth)=>{if(typeof o==='string'){if(o.trim()&&(o.trim()===q.a||(o.includes(q.a)&&q.a.length>3))&&!/^acts\[\d+\]\.label$/.test(pth))bad.push(pth+'='+o.slice(0,60))}
      else if(o&&typeof o==='object')for(const k in o)walk(o[k],Array.isArray(o)?`${pth}[${k}]`:(pth?pth+'.':'')+k)};
    walk(st,'');const cq=st.card.q||'';
    A(!bad.filter(x=>!(x.startsWith('card.q=')&&cq.includes(q.a)&&!cq.startsWith(q.a))).length,`${ph.nm}: correct answer "${q.a}" appears outside the options in /api/state: ${bad.join(' | ')}`);
    const ans=(st.acts||[]).filter(a=>a.kind==='answer');A(ans.length===q.opts.length,`${ph.nm}: ${ans.length} answer acts for ${q.opts.length} options`);
    const keys=new Set(ans.map(a=>Object.keys(a).sort().join(',')));A(keys.size<=1,`${ph.nm}: answer acts differ in fields (${[...keys].join(' / ')}) — may mark the correct one`);
    for(const f of ['ok','correct','right','win','ans'])A(!(f in st.card)||!st.card[f],`${ph.nm}: card.${f} set before reveal (${JSON.stringify(st.card[f])})`);
    firstLeakChecked=true}
  // swipe safety: drag starting on an answer button
  const cdp=await ph.ctx.newCDPSession(ph.p);
  const ob=await ph.p.$eval('[data-a^="o"]',e=>{const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}});
  const touch=async(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
  await touch('touchStart',ob.x,ob.y);for(let s=1;s<=8;s++){await touch('touchMove',ob.x+(s%2),ob.y-s*12);await sleep(16)}await touch('touchEnd');
  await touch('touchStart',ob.x,ob.y);for(let s=1;s<=6;s++){await touch('touchMove',ob.x+s*15,ob.y);await sleep(16)}await touch('touchEnd');
  await sleep(900);
  const after=await H(()=>{const s=window.__poly.S.q;return {i:s&&s.i,done:s&&s.done,tried:s?s.tried.length:-1,picked:s&&s.picked,oc:window.__oc.o}});
  A(after.i===q.i&&!after.done&&after.tried===0&&after.picked==null&&after.oc===0,`${ph.nm}: a swipe on an answer sent an answer to the laptop ${JSON.stringify(after)}`);
  if(await ph.p.isVisible('[data-lock]')||await ph.p.isVisible('[data-a^="o"].sel'))W(`${ph.nm}: a swipe on an answer selected it (not sent)`);
  // select the correct answer, then double-tap Lock it in
  const ci=q.opts.indexOf(q.a);
  if(await ph.p.isVisible('[data-a^="o"].sel')&&!await ph.p.isVisible(`[data-a="o${ci}"].sel`))await ph.p.tap('[data-a^="o"].sel');
  if(!await ph.p.isVisible(`[data-a="o${ci}"].sel`))await ph.p.tap(`[data-a="o${ci}"]`);
  if(!A(await ph.p.waitForSelector('[data-lock]',{timeout:3000}).catch(()=>null),`${ph.nm}: no Lock it in after selecting`))continue;
  A(after.oc===0&&await H(()=>window.__oc.o)===0,`${ph.nm}: selecting an answer already sent it`);
  await fingerRules(ph,'answer selected');await shot(ph,'3-answer-selected');
  const lb=await ph.p.$eval('[data-lock]',e=>{e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}});
  await ph.p.touchscreen.tap(lb.x,lb.y);await sleep(60);await ph.p.touchscreen.tap(lb.x,lb.y);
  await until(()=>H(()=>window.__poly.S.q&&window.__poly.S.q.done),6000);await sleep(1200);
  const res=await H(()=>({oc:window.__oc.o,tried:window.__poly.S.q.tried.length,done:window.__poly.S.q.done}));
  A(res.oc===1,`${ph.nm}: double-tap on Lock it in gave ${res.oc} answer clicks on the laptop (want 1)`);
  A(await ph.p.evaluate(()=>!window.visualViewport||window.visualViewport.scale===1),`${ph.nm}: double-tap zoomed the page`);
  // result
  if(!A(await ph.p.waitForSelector('[data-a="#contBtn"]:not([disabled])',{timeout:8000}).catch(()=>null),`${ph.nm}: no Continue on result (done=${res.done})`))continue;
  await sleep(300);await fingerRules(ph,'result');await shot(ph,'4-result');
  await ph.p.tap('[data-a="#contBtn"]');
  A(await until(()=>H(()=>window.__poly.S.phase==='roll'),8000),`${ph.nm}: Continue did not return to roll`)}
A(firstLeakChecked,'answer leak check never ran');

// 3. closest-number secrecy, two rounds: phones 0-2 then 3-5 (taking over seats 0-2)
async function closestRound(group,tag){
  for(let k=0;k<3;k++)await claim(group[k],k);
  await until(()=>H(()=>window.__poly.S.phase==='roll'),6000);
  await H(()=>ask({c:0,seal:false,hc:true,types:['closest'],d:1}));
  const ok=await until(()=>H(()=>{const S=window.__poly.S;return S.phase==='question'&&S.q&&window.__poly.Q[S.q.i].t==='closest'}));
  if(!A(ok,tag+': forced closest question did not open'))return;
  const guesses=['7391','8462','9573'];
  for(const ph of group)A(await ph.p.waitForSelector('[data-k="1"]',{timeout:6000}).catch(()=>null),`${ph.nm}: no keypad on closest question`);
  for(const ph of group){await fingerRules(ph,'keypad');await shot(ph,'5-closest-keypad')}
  for(let k=0;k<3;k++){const ph=group[k];
    for(const ch of guesses[k])await ph.p.tap(`[data-k="${ch}"]`);
    await ph.p.tap('[data-guess]');
    await until(()=>H(k=>!!window.__poly.S.q.guesses[k]||window.__poly.S.q.done,k),5000);
    if(k<2){await sleep(700);
      const mine=guesses.slice(0,k+1);
      for(let o=0;o<3;o++){if(o===k)continue;const html=await group[o].p.content();
        for(let m=0;m<=k;m++)if(m!==o)A(!html.includes(mine[m]),`${tag}: ${group[m].nm}'s guess ${mine[m]} visible in ${group[o].nm}'s DOM before reveal`)}
      const lap=await H(()=>({vals:[...document.querySelectorAll('input')].map(i=>i.value).join('|'),text:document.body.innerText}));
      for(const g of mine){A(!lap.vals.includes(g),`${tag}: guess ${g} visible in a laptop input before reveal`);A(!lap.text.includes(g),`${tag}: guess ${g} in laptop visible text before reveal`)}
      const st=await getState();A(!JSON.stringify(st).match(new RegExp(mine.join('|'))),`${tag}: a guess appears in /api/state before reveal`);
      A(!(await H(()=>window.__poly.S.q.done)),`${tag}: closest question closed before everyone guessed`)}}
  A(await until(()=>H(()=>window.__poly.S.q&&window.__poly.S.q.done),5000),`${tag}: no auto lock-in after all 3 guessed`);
  await group[0].p.waitForSelector('[data-a="#contBtn"]:not([disabled])',{timeout:8000}).catch(()=>A(false,tag+': no Continue after closest reveal'));
  await group[0].p.tap('[data-a="#contBtn"]').catch(()=>{});
  A(await until(()=>H(()=>window.__poly.S.phase==='roll'),8000),tag+': Continue after closest did not return to roll')}
await closestRound(phones.slice(0,3),'closest A');
await closestRound(phones.slice(3,6),'closest B (takeover)');

// 4. switching player: phone 3 switches from seat 0 to seat 1 (takes over), seat 0 is left free
await claim(phones[3],1);
const cl=await claimsNow();A(cl[names[1]]===phones[3].dev&&cl[names[0]]!==phones[3].dev,`switch: claims after switching ${JSON.stringify(cl)}`);
await claim(phones[3],0);await claim(phones[4],1);

// 5. reconnect: laptop reload mid-game, then server restart on the same port
const seatOfPhone=async ph=>{const st=await getState();return st&&st.players?st.players.findIndex(p=>p.dev===ph.dev):-2};
const want=await claimsNow();const before=phones.slice(3).map(ph=>names.findIndex(n=>want[n]===ph.dev));
for(const [k,ph] of phones.slice(3).entries())A(await until(async()=>(await seatOfPhone(ph))===before[k],4000),`${ph.nm}: /api/state seat does not match laptop claims before reload`);
await host.reload();await host.waitForTimeout(1200);
if(await host.isVisible('#resumeBtn')){await host.click('#resumeBtn');await host.waitForTimeout(800)}
await installCounter();await H(()=>{try{window.__poly.setHost(false)}catch(e){}});
A(await until(()=>H(()=>window.__poly.S&&window.__poly.S.players&&window.__poly.S.phase!=null&&!document.querySelector('#sov.on'))),'laptop reload: game not resumed');
for(const [k,ph] of phones.slice(3).entries()){
  A(await until(async()=>(await seatOfPhone(ph))===before[k],6000),`laptop reload: ${ph.nm} lost seat ${before[k]}`);
  A(await until(async()=>!(await ph.p.isVisible('[data-seat]')),4000),`laptop reload: ${ph.nm} shows seat pick again`)}
srv.kill();await new Promise(r=>srv.once('exit',r));await sleep(3500);
let restarted=null;for(let t=0;t<10&&!restarted;t++){try{restarted=await startServer(port)}catch(e){await sleep(500)}}
if(A(restarted&&restarted.port===port,`server restart on port ${port} failed (${restarted&&restarted.port})`)){srv=restarted.s;
  for(const [k,ph] of phones.slice(3).entries()){
    A(await until(async()=>(await seatOfPhone(ph))===before[k],12000),`server restart: ${ph.nm} did not recover seat ${before[k]}`);
    A(await until(async()=>!(await ph.p.isVisible('[data-seat]'))&&!/Lost the game/.test(await ph.p.innerText('body')),8000),`server restart: ${ph.nm} UI did not recover`)}
  // the turn player's phone can still act after the restart
  const turn=await H(()=>window.__poly.S.turn);const cl2=await claimsNow();const holder=phones.find(ph=>ph.dev===cl2[names[turn]]);
  if(holder&&await H(()=>window.__poly.S.phase==='roll'))A(await holder.p.waitForSelector('[data-a="#rollBtn"]:not([disabled])',{timeout:6000}).catch(()=>null),`server restart: ${holder.nm} has no Roll button on its turn`)}

console.log([...new Set(warns)].map(w=>w.replace(/ @[^:]+:/,':')).filter((w,i,a)=>a.indexOf(w)===i).join('\n'));
await b.close();srv.kill();
if(errs.length){console.log('FAILED\n'+errs.join('\n'));process.exit(1)}console.log('phone-ui ok');
})().catch(async e=>{console.log('FAILED '+e.stack+(errs.length?'\n'+errs.join('\n'):''));try{srv&&srv.kill()}catch(_){}process.exit(1)});
