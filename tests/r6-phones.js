// R6 phones-and-network lane regression test. Run: GQ_ROOT=<repo> flock /tmp/pw.lock node tests/r6-phones.js (after both builds)
// Checks: 1 no lost answers (aid resend + ack, Sending -> Locked in), 2 server not stalled by a slow phone (+ PowerShell twin
// static checks), 3 fast polling only while answers are open, 4 stable answer buttons, 5 letter-in-shape marks + "Selected",
// 6 room word route + /api/info word, 7 Join the show lobby, 8 play-along guesses + award, 9 phones silent.
const {chromium,devices}=require('playwright');const {fork,execSync}=require('child_process');const path=require('path');const fs=require('fs');const net=require('net');
const root=process.env.GQ_ROOT||path.resolve(__dirname,'..');
const errs=[];const A=(c,m)=>{if(c)console.log('ok '+m);else{errs.push(m);console.log('FAIL '+m)}return !!c};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=6000,step=100){const t=Date.now();for(;;){let v;try{v=await fn()}catch(e){v=null}if(v)return v;if(Date.now()-t>ms)return null;await sleep(step)}}
let srv;
(async()=>{
/* ---- 9 + 2 static: phone page silent, PowerShell server shape ---- */
for(const f of ['build/phone.html','laptop/phone.html']){const s=fs.readFileSync(path.join(root,f),'utf8');
  A(!/AudioContext|new Audio\b|speechSynthesis|<audio|\.play\(/.test(s),`9 ${f} plays no audio`);A(/navigator\.vibrate/.test(s),`9 ${f} still vibrates`)}
const ps=fs.readFileSync(path.join(root,'laptop/tools/server.ps1'),'utf8');
A(/\[switch\]\$Single/.test(ps)&&/GQ_SINGLE/.test(ps),'2 server.ps1 keeps a -Single / GQ_SINGLE fallback');
A(/CreateRunspacePool/.test(ps)&&/BeginInvoke/.test(ps),'2 server.ps1 serves connections on a runspace pool');
A(/\$S\.ApiMs = 500/.test(ps)&&/StartsWith\('\/api\/'\)/.test(ps),'2 server.ps1 /api reads time out at 500 ms');
A(/\$RoomWord = 'JACK'/.test(ps)&&/'\/join'/.test(ps)&&/302/.test(ps)&&/"word":"/.test(ps),'6 server.ps1 room word route and /api/info word');
A(/InAids/.test(ps),'1 server.ps1 dedupes by aid');
A(!/\?\?|\?\.|\bclass\s+\w+\s*\{|::new\(/.test(ps.replace(/#.*$/mg,'')),'2 server.ps1 uses no PowerShell 7-only syntax');
{let st=[],bad=0;const t=ps.replace(/#.*$/mg,'').replace(/'[^'\n]*'/g,"''").replace(/"(?:`.|[^"`\n])*"/g,'""');
  for(const ch of t){if('({['.includes(ch))st.push(ch);else if(')}]'.includes(ch)){const o=st.pop();if(!o||'({['.indexOf(o)!==')}]'.indexOf(ch))bad++}}
  A(!bad&&!st.length,`2 server.ps1 brackets balance (${bad} bad, ${st.length} open)`)}
try{execSync('command -v pwsh',{stdio:'ignore'});const out=execSync(`pwsh -NoProfile -Command "$e=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${path.join(root,'laptop/tools/server.ps1')}',[ref]$null,[ref]$e);$e.Count"`).toString().trim();A(out==='0','2 server.ps1 parses in pwsh')}catch(e){console.log('note pwsh not installed: parse check skipped')}

/* ---- server (Node twin) ---- */
({s:srv}=await new Promise((ok,no)=>{const s=fork(path.join(root,'laptop/tools/phone-server.js'),[String(19000+Math.floor(Math.random()*800)),path.join(root,'laptop')],{silent:true});s.on('message',m=>ok({s,port:m.port}));s.on('exit',c=>no(new Error('server exit '+c)))}).then(x=>{global.PORT=x.port;return x}));
const port=global.PORT,base=`http://127.0.0.1:${port}`;
const info=await (await fetch(base+'/api/info')).json();
A(info.word==='JACK'&&(!info.addr||info.join===`http://${info.addr}/JACK`),'6 /api/info has word JACK and the typed join link '+info.join);
for(const p of ['/JACK','/jack','/Jack/','/join']){const r=await fetch(base+p,{redirect:'manual'});A(r.status===302&&r.headers.get('location')==='/phone',`6 ${p} redirects to /phone`)}
A((await fetch(base+'/JACKS',{redirect:'manual'})).status===404,'6 other words are not found');
// aid dedupe while waiting in the inbox
await fetch(base+'/api/inbox');
for(let k=0;k<3;k++)await fetch(base+'/api/act',{method:'POST',body:JSON.stringify({k:'act',id:'o1',dev:'pX',aid:'pX.1'})});
await fetch(base+'/api/act',{method:'POST',body:JSON.stringify({k:'act',id:'o2',dev:'pX',aid:'pX.2'})});
const ib=await (await fetch(base+'/api/inbox')).json();A(ib.acts.length===2,'1 server keeps one copy per aid ('+ib.acts.length+' acts)');
// a slow phone: half a request body, never finished
const slow=net.connect(port,'127.0.0.1');await new Promise(r=>slow.on('connect',r));let slowClosed=0;slow.on('close',()=>slowClosed=Date.now());slow.on('error',()=>{});
const t0=Date.now();slow.write('POST /api/act HTTP/1.1\r\nHost: x\r\nContent-Length: 200\r\n\r\n{"k":');
const t1=Date.now();const r1=await fetch(base+'/api/state');A(r1.ok&&Date.now()-t1<300,`2 other requests are served while one phone stalls (${Date.now()-t1} ms)`);
await until(()=>slowClosed,3000,50);A(slowClosed&&slowClosed-t0<1500,`2 the stalled /api request is dropped after ~500 ms (${slowClosed-t0} ms)`);

/* ---- browser: laptop + 3 phones ---- */
const b=await chromium.launch();
const host=await b.newPage({viewport:{width:1280,height:720}});host.on('pageerror',e=>errs.push('HOST '+e.message));
const H=(f,a)=>host.evaluate(f,a);
await host.goto(`http://localhost:${port}/`);await H(()=>localStorage.clear());await host.reload();await host.waitForTimeout(900);
// 7 lobby
A(await host.isVisible('#gqJoin .gqWord'),'6 corner join card shows the room word');
A(await host.isVisible('#gqLobbyBtn'),'7 setup offers "Join the show"');
await host.click('#gqLobbyBtn');
A(await host.isVisible('#gqLobby'),'7 lobby opens full screen');
const lb=await H(()=>{const q=document.querySelector('#gqLobby .lqr svg').getBoundingClientRect();return {qh:q.height,vh:innerHeight,chunks:document.querySelectorAll('#gqLobby .gqAddr b').length,word:document.querySelector('#gqLobby .gqWord').textContent,go:document.querySelector('#gqLobbyGo').textContent}});
A(lb.qh>=lb.vh*0.36,`7 lobby QR is ~40% of the screen height (${Math.round(lb.qh/lb.vh*100)}%)`);
A(lb.chunks>=2&&lb.word==='JACK',`7 lobby shows the address in chunks (${lb.chunks}) and the word ${lb.word}`);
A(/Everyone in\? Start the show/.test(lb.go),'7 lobby has "Everyone in? Start the show"');
const phones=[];for(const nm of ['Pixel 7','iPhone SE','Galaxy S8']){const ctx=await b.newContext({...devices[nm]});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(nm+' '+e.message));
  await p.goto(`http://127.0.0.1:${port}/jack`);phones.push({nm,p,ctx})}
A(await until(()=>H(()=>/Phone 3 is in/.test(document.getElementById('gqLobbyNames').textContent)),5000),'7 lobby lists phones live as they join');
A(phones[0].p.url().endsWith('/phone'),'6 /jack opened the phone page');
await host.click('#gqLobbyGo');A(!(await host.isVisible('#gqLobby')),'7 "Start the show" closes the lobby');
A(await host.isVisible('#gqJoin svg'),'7 corner QR stays for latecomers');
await H(()=>{const ins=[...document.querySelectorAll('#setup input[type=text],#setup input:not([type])')];['Ana','Ben','Cy'].forEach((n,i)=>{if(ins[i]){ins[i].value=n;ins[i].dispatchEvent(new Event('input',{bubbles:true}))}})});
await host.click('#startBtn');await host.waitForTimeout(500);await H(()=>window.__poly.setHost(false));
for(let k=0;k<3;k++){const p=phones[k].p;await p.waitForSelector(`[data-seat="${k}"]`,{timeout:6000});await p.tap(`[data-seat="${k}"]`)}
A(await until(()=>H(()=>Object.keys(window.__phones.claims).length===3)),'1 three claims arrive (sent with aid + ack)');
await phones[0].p.waitForSelector('[data-a="#introGo"]',{timeout:8000});await phones[0].p.tap('[data-a="#introGo"]');
A(await until(()=>H(()=>window.__poly.S.phase==='roll')),'game reaches roll');
A(await until(()=>phones[0].p.evaluate(()=>window.__phone.pollMs===350)),'3 phone polls at 350 ms while no answers are open');
await H(()=>{window.__oc={o:0};document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('#qcard [data-o]'))window.__oc.o++},true)});
const before=await H(()=>window.__poly.S.players.map(p=>p.seals.filter(Boolean).length));
await H(()=>{window.__poly.S.turn=0;ask({c:0,seal:false,types:['mc'],d:1})});
const q=await until(()=>H(()=>{const S=window.__poly.S;return S.phase==='question'&&S.q?{a:window.__poly.Q[S.q.i].a,opts:S.q.opts.slice(),turn:S.turn}:null}));
const ci=q.opts.indexOf(q.a),wi=(ci+1)%q.opts.length;
const P0=phones[0].p,P1=phones[1].p,P2=phones[2].p;
await P0.waitForSelector('[data-a="o0"]',{timeout:6000});
// 3 fast polling
A(await until(()=>P0.evaluate(()=>window.__phone.pollMs===150)),'3 phone polls at 150 ms while answers are open');
A(await H(()=>window.__phones.answersOpen()),'3 laptop ticks fast (100 ms) while answers are open');
// 5 marks
const mk=await P0.$$eval('#mAns [data-a] .mk',e=>e.map(x=>x.dataset.shape+x.textContent.trim()));
A(mk.join(' ')===['▲A','◆B','●C','■D'].slice(0,q.opts.length).join(' '),'5 letter-in-shape marks '+mk.join(' '));
const fills=await P0.$$eval('#mAns .mk svg',e=>[...new Set(e.map(x=>getComputedStyle(x).fill))]);A(fills.length===2,'5 marks use two colours only (gold, cream): '+fills.join(' / '));
// 4 stable buttons: same elements across state changes and selection
await P0.evaluate(()=>{window.__btns=[...document.querySelectorAll('#mAns button')]});
await H(()=>{window.__poly.S.msg='tick '+Date.now();window.__poly.render&&window.__poly.render()});
await P0.waitForTimeout(600);
await P0.tap(`[data-a="o${ci}"]`);
const selTxt=await P0.$eval(`[data-a="o${ci}"]`,e=>({t:e.textContent,p:e.getAttribute('aria-pressed'),sel:e.classList.contains('sel')}));
A(/✓ Selected/.test(selTxt.t)&&selTxt.p==='true'&&selTxt.sel,'5 selected answer shows a check, the word Selected and aria-pressed');
A(await P0.evaluate(()=>window.__btns.every(b=>b.isConnected)&&window.__btns.length===document.querySelectorAll('#mAns button').length),'4 answer buttons are not redrawn on updates or selection');
// 8 play-along on the other phones (before the active player locks)
A(await P1.waitForSelector('[data-p]',{timeout:5000}).catch(()=>null),'8 waiting phone shows play-along buttons');
A(/Play along/i.test(await P1.innerText('#banner')),'8 waiting phone banner says Play along');
await P1.tap(`[data-p="${ci}"]`);await P1.tap('[data-lock]');
await P2.waitForSelector('[data-p]',{timeout:5000});await P2.tap(`[data-p="${wi}"]`);await P2.tap('[data-lock]');
A(await until(()=>P1.evaluate(()=>/Locked in/.test(document.getElementById('mAns').textContent))),'8 play-along guess shows Locked in once the laptop has it');
const st1=await until(async()=>{const j=await (await fetch(base+'/api/state')).json();return j.pa&&j.pa.have[2]?j:null});
A(st1.pa&&st1.pa.have[1]===1&&st1.pa.have[2]===1&&!st1.pa.picks,'8 /api/state tells who guessed, never what, before the reveal');
const bp=await P1.$$eval('[data-p]',e=>e.every(x=>x.disabled));A(bp,'8 a play-along guess cannot be changed');
// 1 lost answer: the first send is dropped on the network, the phone retries with the same aid
let aborted=0;await P0.route('**/api/act',r=>{if(!aborted){aborted=1;return r.abort()}return r.continue()});
await P0.tap('[data-lock]');
const sendingSeen=await until(()=>P0.evaluate(()=>/Sending…/.test(document.body.textContent)),1500,30);
A(sendingSeen,'1 phone shows Sending… until the laptop confirms');
A(await until(()=>H(()=>window.__poly.S.q&&window.__poly.S.q.done),6000),'1 the dropped answer still reaches the laptop (resent)');
await P0.waitForTimeout(2200);
A(aborted===1&&await H(()=>window.__oc.o)===1,'1 exactly one answer click on the laptop after a resend ('+await H(()=>window.__oc.o)+')');
// 8 reveal
A(await until(()=>H(()=>/had it/.test((document.getElementById('gqPhToast')||{}).textContent||''))),'8 laptop shows who also had it: '+await H(()=>(document.getElementById('gqPhToast')||{}).textContent));
A(await until(()=>P1.evaluate(()=>/guess was right/.test(document.body.textContent))),'8 right guesser sees it on the phone');
A(await until(()=>P2.evaluate(()=>/missed/.test(document.body.textContent)&&/had it/.test(document.body.textContent))),'8 wrong guesser sees a gentle miss and who had it');
const tally=await H(()=>window.__phones.tally);A(tally.Ben===1&&!tally.Cy,'8 tally per player '+JSON.stringify(tally));
const after=await H(()=>({seals:window.__poly.S.players.map(p=>p.seals.filter(Boolean).length),turn:window.__poly.S.turn}));
A(after.turn===q.turn&&JSON.stringify(after.seals)===JSON.stringify(before),'8 play-along changes no turn or badges');
A(await until(()=>P0.evaluate(()=>window.__phone.pollMs===350)),'3 phone back to 350 ms once answers close');
// 8 award at the end
await H(()=>window.__poly.showWin(0));
A(await until(()=>H(()=>/Sharpest at the table/.test(document.getElementById('win').textContent)&&/Ben/.test(document.querySelector('#win .pa-aw').textContent))),'8 winner screen has "Sharpest at the table: Ben"');
A(await until(()=>P2.evaluate(()=>/Sharpest at the table: Ben/.test(document.body.textContent))),'8 phones show Sharpest at the table');
// 9 nothing on the phone made sound
for(const {nm,p} of phones)A(await p.evaluate(()=>!window.AudioContext||!performance.getEntriesByType('resource').some(r=>/\.(mp3|wav|ogg)/.test(r.name))),'9 '+nm+' loaded no audio');
await b.close();srv.kill();
if(errs.length){console.log('FAILED\n'+errs.join('\n'));process.exit(1)}console.log('r6-phones ok');
})().catch(e=>{console.log('FAILED '+e.stack);try{srv&&srv.kill()}catch(_){}process.exit(1)});
