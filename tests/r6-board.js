// Round 6 board lane: lights down, built-in Fredoka, TV readability + safe frame, text-safe gold/orange, coach tips,
// Final Round help, host line pools (sizes, cheeky wrong lines, kid cheers, cross-game memory, b- clip keys), read-aloud rules.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const root=process.env.GQ_ROOT||path.join(__dirname,'..');
const URL='file://'+root+'/dist/index.html';
(async()=>{const b=await chromium.launch();const errs=[];const ok=m=>console.log('ok '+m);const A=(c,m)=>{if(c)ok(m);else errs.push('ASSERT '+m)};
const page=async(vp,init)=>{const p=await b.newPage({viewport:vp||{width:1366,height:768}});p.on('pageerror',e=>errs.push('PAGE '+e.message));
  p.on('console',m=>{if(m.type()==='error')errs.push('CONSOLE '+m.text())});await p.addInitScript(()=>{window.GQ_NO_ART_LITE=1});if(init)await p.addInitScript(init);await p.goto(URL);await p.waitForTimeout(400);return p};
const W=(p,ms)=>p.waitForTimeout(ms);
const startGame=async(p,o={})=>{await p.evaluate(o=>{localStorage.clear();if(o.set)localStorage.setItem('grandquiz-v1-set',JSON.stringify(o.set))},o);await p.reload();await W(p,400);
  await p.click('#startBtn');await W(p,150);if(await p.isVisible('#introGo'))await p.click('#introGo');await W(p,150)};

// ---------- 1. Fredoka built in ----------
{const html=fs.readFileSync(path.join(root,'dist/index.html'),'utf8');const m=html.match(/url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)/);
 A(!!m,'Fredoka woff2 data URL embedded');if(m)A(m[1].length<60000,'embedded font is modest ('+Math.round(m[1].length/1024)+' KB base64)');
 A(/Fredoka/.test(fs.readFileSync(path.join(root,'docs/CREDITS.md'),'utf8'))&&/Open Font License/.test(fs.readFileSync(path.join(root,'docs/CREDITS.md'),'utf8')),'OFL credit in docs/CREDITS.md');
 const p=await page();const f=await p.evaluate(async()=>{await document.fonts.load('700 40px Fredoka');await document.fonts.load('500 40px Fredoka');return [...document.fonts].filter(x=>x.family.replace(/"/g,'')==='Fredoka').map(x=>x.status)});
 A(f.includes('loaded'),'built-in Fredoka face loads offline ('+f.join(',')+')');
 const w=await p.evaluate(()=>{const c=document.createElement('canvas').getContext('2d');c.font='700 40px Fredoka';const a=c.measureText('The Grand Quiz').width;const o=['serif','sans-serif','monospace'].map(f=>{c.font='700 40px '+f;return c.measureText('The Grand Quiz').width});return [a,...o]});
 A(w.slice(1).every(x=>Math.abs(w[0]-x)>1.5),'title text renders in Fredoka, not a fallback ('+w.map(Math.round)+')');await p.close()}

// ---------- 2. lights down ----------
{const p=await page();await startGame(p,{set:{host:'off'}});
 const st=()=>p.evaluate(()=>{const g=s=>getComputedStyle(document.querySelector(s));return{q:document.body.classList.contains('gq-qopen'),op:+g('#art-stage').opacity,
   cone:g('#art-stage .art-cone').animationPlayState,wall:g('#art-stage .art-w0').animationPlayState,glint:g('.art-glint').animationPlayState,bulb:g('#art-stage .art-b').animationName,bulbOp:+g('#art-stage .art-b').opacity,
   hc:getComputedStyle(document.querySelector('.tile.hc'),'::after').animationPlayState,gold:document.body.classList.contains('art-gold'),chase:document.body.classList.contains('art-chase')}});
 const before=await st();A(!before.q&&before.op>.95&&before.cone==='running','stage lit and moving before a question');
 await p.evaluate(()=>window.__poly.ask({c:2,seal:false,types:['mc'],d:1,quiet:true}));await W(p,700);
 const s=await st();A(s.q,'body.gq-qopen while the question is open');A(s.op>.5&&s.op<.7,'stage dimmed to ~60% ('+s.op+')');
 A(s.cone==='paused'&&s.wall==='paused'&&s.glint==='paused'&&s.hc==='paused','cones, wall, title glint and Host\'s Choice shine paused');
 A(s.bulb==='none'&&s.bulbOp>.8,'bulbs lit and still');
 // right answer -> lights up + full gold chase
 await p.evaluate(()=>{const S=window.__poly.S,q=window.__poly.Q[S.q.i];const j=S.q.opts.indexOf(q.a);document.querySelector(`[data-o="${j}"]`).click()});await W(p,100);
 const r=await st();A(!r.q&&r.gold,'right answer: lights back up with the gold chase');
 await p.click('#contBtn');await W(p,100);
 await p.evaluate(()=>{const S=window.__poly.S;S.phase='roll';window.__poly.ask({c:5,seal:false,types:['mc'],d:1,quiet:true})});await W(p,100);
 A((await st()).q,'lights down again on the next question');
 await p.evaluate(()=>{const S=window.__poly.S,q=window.__poly.Q[S.q.i];S.players.forEach(pl=>pl.seals=[true,true,true,true,true,true]);const sp=S.set.extras;S.set.extras=false;const j=S.q.opts.findIndex(o=>o!==q.a);document.querySelector(`[data-o="${j}"]`).click();S.set.extras=sp});await W(p,100);
 const w=await st();A(!w.q&&w.chase&&!w.gold,'wrong answer: lights up with a short chase (no gold)');
 // reduced motion: dims, but no chase
 await p.emulateMedia({reducedMotion:'reduce'});await p.click('#contBtn');await W(p,50);
 await p.evaluate(()=>{const S=window.__poly.S;S.phase='roll';window.__poly.ask({c:1,seal:false,types:['mc'],d:1,quiet:true})});await W(p,50);
 A((await st()).q,'reduced motion: lights still go down');
 await p.evaluate(()=>{const S=window.__poly.S,q=window.__poly.Q[S.q.i];S.set.extras=false;const j=S.q.opts.findIndex(o=>o!==q.a);document.querySelector(`[data-o="${j}"]`).click()});await W(p,50);
 A(!(await st()).chase,'reduced motion: no chase on reveal');
 await p.close()}

// ---------- 3. contrast: darker gold / orange behind white text ----------
{const p=await page();await startGame(p,{set:{host:'off'}});
 const lum=h=>{const c=h.match(/\d+/g).slice(0,3).map(x=>{x=x/255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*c[0]+.7152*c[1]+.0722*c[2]};
 for(const [c,want] of [[2,'rgb(154, 104, 0)'],[5,'rgb(194, 84, 16)']]){
  await p.evaluate(c=>{const S=window.__poly.S;S.phase='roll';S.q=null;window.__poly.ask({c,seal:false,types:['mc'],d:1,quiet:true})},c);await W(p,50);
  const r=await p.evaluate(()=>{const h=document.querySelector('#qcard .qh'),k=document.querySelector('#qcard .opt kbd'),t=getComputedStyle(document.querySelector('.tile[data-i="2"]')).backgroundColor;
    return{h:getComputedStyle(h).backgroundImage.match(/rgb\([^)]*\)\)?$/)?.[0]||getComputedStyle(h).backgroundColor,kbd:getComputedStyle(k).backgroundColor,fg:getComputedStyle(h).color}});
  const bg=r.h.replace(/\)\)$/,')');A(bg===want,'subject '+c+' header uses the text-safe colour ('+bg+')');A(r.kbd===want,'subject '+c+' answer letters use the text-safe colour');
  const cr=(1.05)/(lum(want)+.05);A(cr>=4.5,'white on '+want+' contrast '+cr.toFixed(2)+':1');}
 const tile=await p.evaluate(()=>getComputedStyle(document.querySelector('.tile.cat[style*="#c88a07"]')).backgroundColor);A(tile==='rgb(200, 138, 7)','tiles keep the bright gold ('+tile+')');
 await p.close()}

// ---------- 4. coach tips ----------
{const p=await page();await startGame(p,{set:{host:'off'}});
 await p.click('#rollBtn');await p.waitForFunction(()=>window.__poly.S.phase==='choose',null,{timeout:8000});await W(p,100);
 const t=await p.evaluate(()=>({on:document.getElementById('coach')?.classList.contains('on'),txt:document.getElementById('coach')?.textContent,seen:window.__poly.coach.seen()}));
 A(t.on&&/either way/.test(t.txt),'first roll shows the coach bubble ('+t.txt+')');A(t.seen.roll===1,'tip remembered in localStorage');
 await p.evaluate(()=>{const S=window.__poly.S;S.phase='roll';window.__poly.ask({c:0,seal:false,types:['mc'],d:1,quiet:true})});await W(p,50);
 A((await p.evaluate(()=>window.__poly.coach.seen().question))===1,'first question tip fires');
 // steal open
 await p.evaluate(()=>{const S=window.__poly.S,q=window.__poly.Q[S.q.i];const j=S.q.opts.findIndex(o=>o!==q.a);document.querySelector(`[data-o="${j}"]`).click()});await W(p,50);
 A((await p.evaluate(()=>window.__poly.coach.seen().steal))===1,'steal tip fires when a steal opens');
 // second game on the same laptop: the roll tip does not come back
 await p.evaluate(()=>localStorage.removeItem('grandquiz-v1'));await p.reload();await W(p,400);await p.click('#startBtn');await W(p,150);if(await p.isVisible('#introGo'))await p.click('#introGo');await W(p,150);
 await p.click('#rollBtn');await p.waitForFunction(()=>window.__poly.S.phase==='choose',null,{timeout:8000});await W(p,100);
 A(!(await p.evaluate(()=>!!document.getElementById('coach')&&document.getElementById('coach').classList.contains('on'))),'roll tip not repeated next game');
 // setting: show them again
 await p.click('#newBtn');await W(p,100);if(!(await p.isVisible('#coachReset')))await p.click('#advSet summary');
 A(await p.isVisible('.seg[data-k="coach"]'),'Coach tips setting in More options');
 await p.click('#coachReset');await W(p,50);A((await p.evaluate(()=>Object.keys(window.__poly.coach.seen()).length))===0,'"Show the tips again" clears the remembered tips');
 await p.click('.seg[data-k="coach"] [data-v="0"]');await W(p,50);await p.click('#cancelBtn');
 await p.evaluate(()=>{const S=window.__poly.S;S.phase='roll';S.roll=0;window.__poly.render()});await p.click('#rollBtn');await p.waitForFunction(()=>window.__poly.S.phase==='choose',null,{timeout:8000});
 A(!(await p.evaluate(()=>window.__poly.coach.seen().roll)),'Coach tips Off: no tips');
 // full rules folded away
 A(await p.evaluate(()=>!document.querySelector('details.rules-full').open&&document.querySelectorAll('details.rules-full ol li').length>=12),'full rules list behind a "Full rules" toggle');
 await p.close()}

// ---------- 5. Final Round help ----------
{const p=await page();await startGame(p,{set:{host:'off',n:3,target:4,extras:1,coach:0}});
 const r=await p.evaluate(()=>{const P=window.__poly,S=P.S;S.round=2;S.turn=0;
   S.players[0].seals=[true,true,false,false,false,false];S.players[1].seals=[true,false,false,false,false,false];S.players[2].seals=[true,true,false,false,false,false].map(()=>false);S.players[2].seals[3]=true;S.players[2].seals[4]=true;S.players.forEach(pl=>{pl.tok=1;pl.nudge=false});
   P.ask({c:2,seal:true,types:['mc'],d:1,quiet:true});const q=P.Q[S.q.i];const j=S.q.opts.indexOf(q.a);document.querySelector(`[data-o="${j}"]`).click();return true});
 await W(p,100);await p.click('#contBtn');await W(p,100);
 const s=await p.evaluate(()=>{const S=window.__poly.S;return{round:S.round,tok:S.players.map(x=>x.tok),nud:S.players.map(x=>!!x.nudge),ev:window.__poly.events.includes('gq:finalhelp'),msg:S.msg}});
 A(s.round===3,'Final Round opened');A(s.tok[1]>=2&&s.nud[1],'player 2 badges behind gets a token and a nudge ('+s.tok+' / '+s.nud+')');
 A(s.tok[2]===1&&!s.nud[2],'player only 1 behind gets nothing');A(s.tok[0]===1,'leader gets nothing');
 A(/Final Round help/.test(s.msg),'status message names who got help');A(s.ev,'gq:finalhelp event');
 await p.close()}

// ---------- 6. host lines ----------
{const p=await page();
 const r=await p.evaluate(()=>{const X=window.__poly.lines,L=X.L,live=k=>L[k].filter((_,i)=>!(X.RETIRED[k]||[]).includes(i));const out={};
   for(const k of ['levelpick','table','tabled','kid','closestwin','list','list40','wagerlost'])out[k]=live(k).length;
   out.up=live('up').length;out.up_g=live('up_g').length;out.right=live('right').length;out.wrong=live('wrong').length;out.cheeky=X.LB.wrong.length;
   // kid players never get a cheeky line
   let kidBad=0;for(let i=0;i<200;i++){const l=X.line('wrong',{kid:true});if(/^b-/.test(l.clip))kidBad++}
   // b- keys and texts
   const keys=[];for(const k in X.LB)X.LB[k].forEach((t,i)=>keys.push([k,i,t]));
   const lv=X.line('levelpick');
   return{out,kidBad,keys,lvClip:lv.clip,lvText:String(lv)}});
 for(const k of ['levelpick','table','tabled','kid','closestwin','list','list40','wagerlost'])A(r.out[k]>=4,'pool '+k+' has '+r.out[k]+' lines');
 A(r.out.up>=12&&r.out.up_g>=12&&r.out.right>=12&&r.out.wrong>=12,'every-turn pools 12+ (up '+r.out.up+', up_g '+r.out.up_g+', right '+r.out.right+', wrong '+r.out.wrong+')');
 const frac=r.out.cheeky/r.out.wrong;A(frac>.3&&frac<.45,'about a third of wrong lines are cheeky ('+r.out.cheeky+'/'+r.out.wrong+')');
 A(r.kidBad===0,'kid players never draw a cheeky wrong line');
 // lines-studio.tsv has every b- line, text as the game fills it
 const tsv=Object.fromEntries(fs.readFileSync(path.join(root,'laptop/data/lines-studio.tsv'),'utf8').split('\n').filter(Boolean).map(l=>l.split('\t')));
 const PC=['Red','Blue','Yellow','Green','Purple','Orange'],fix=t=>t.replace(/\{z\}/g,'badge').replace(/\{Z\}/g,'badges').replace(/\{h\}/g,'Jackpot Jack').replace(/\{g\}/g,'The Grand Quiz');
 let miss=[];for(const [k,i,t] of r.keys){const ks=/\{n\}/.test(t)?PC.map((n,j)=>[`b-${k}-${i}-${j}`,fix(t.split('{n}').join(n))]):[[`b-${k}-${i}`,fix(t)]];for(const [kk,tt] of ks)if(tsv[kk]!==tt)miss.push(kk)}
 A(miss.length===0,'lines-studio.tsv holds every new line under its b- clip key'+(miss.length?' (missing '+miss.slice(0,5)+')':''));
 A(Object.keys(tsv).every(k=>k.startsWith('b-')||k.startsWith('qf-')),'lines-studio.tsv keys all start with b- (board) or qf- (Quick-Fire)');
 A(/^(h|b)-levelpick-\d+$/.test(r.lvClip)&&(r.lvClip.startsWith('h-')||tsv[r.lvClip]===r.lvText),'levelpick clip key maps to its text ('+r.lvClip+')');
 // read-aloud: every-turn lines short, no "..." in new lines
 const everyTurn=['up','up_g','wrong','hard','kid','right'];
 const long=r.keys.filter(([k,i,t])=>everyTurn.includes(k)&&t.split(/\s+/).length>7).map(x=>x[2]);A(long.length===0,'new every-turn lines are 7 words or fewer'+(long.length?' '+long:''));
 A(r.keys.every(([k,i,t])=>!/\.\.\.|…/.test(t)),'no new line relies on "..." for a pause');
 // cross-game memory: lines heard in this session sink to the bottom of the next night's bag
 const heard=await p.evaluate(()=>{const X=window.__poly.lines;const got=[];for(let i=0;i<6;i++)got.push(X.L.up.indexOf(String(X.line('up',{n:'Zed'})).replace('Zed','{n}')));return got});
 await W(p,600);await p.reload();await W(p,400);
 const next=await p.evaluate(()=>{const X=window.__poly.lines;return{h:X.heard().up||[],first:X.L.up.indexOf(String(X.line('up',{n:'Zed'})).replace('Zed','{n}'))}});
 A(next.h.length>=6&&heard.every(i=>next.h.includes(i)),'recently heard lines stored across games ('+next.h.length+')');
 A(!heard.includes(next.first),'a new game night starts with an unheard line');
 await p.close()}

// ---------- 7. TV readability + safe frame + cream ----------
{const p=await page({width:1920,height:1080});await startGame(p,{set:{host:'bal',display:'tv',n:4,voice:'browser'}});
 await p.evaluate(()=>{if(window.speechSynthesis)speechSynthesis.speak=u=>{};});
 const eff=sel=>p.evaluate(sel=>{const el=document.querySelector(sel);if(!el)return null;return +getComputedStyle(el).fontSize.replace('px','')*(el.currentCSSZoom||1)},sel);
 const chk=async(sel,name)=>{const v=await eff(sel);A(v!=null&&v>=25.5,'TV: '+name+' '+(v==null?'missing':v.toFixed(1)+'px'))};
 await p.evaluate(()=>{const S=window.__poly.S;S.phase='roll';window.__poly.ask({c:2,seal:true,types:['mc'],d:1})});await W(p,300);
 await chk('#qcard .qh .tag','category tag');await chk('#qstrip .qs span','standings strip');await chk('#qcard .qt','question');await chk('#qcard .opt .otx','answers');await chk('#cap p','caption');
 const box=await p.evaluate(()=>{const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return{l:b.left,t:b.top,r:b.right,b:b.bottom}};return{strip:r('#qstrip'),cap:r('#cap'),gear:r('#fx-gear .fx-gbtn'),W:innerWidth,H:innerHeight}});
 const inside=(x,n)=>{if(!x)return A(false,'TV safe frame: '+n+' missing');const m=.045;A(x.l>=box.W*m&&x.t>=box.H*m&&x.r<=box.W*(1-m)&&x.b<=box.H*(1-m),'TV safe frame: '+n+' '+JSON.stringify(Object.fromEntries(Object.entries(x).map(([k,v])=>[k,Math.round(v)]))))};
 inside(box.strip,'score strip');inside(box.cap,'caption bar');inside(box.gear,'gear');
 const bg=await p.evaluate(()=>getComputedStyle(document.getElementById('qcard')).backgroundColor);A(bg!=='rgb(255, 255, 255)'&&bg!=='rgb(255, 248, 236)','TV: card is warm cream ('+bg+')');
 // card does not run under the strip or caption
 const ov=await p.evaluate(()=>{const c=document.getElementById('qcard').getBoundingClientRect(),s=document.getElementById('qstrip').getBoundingClientRect();return c.top>=s.bottom-2});A(ov,'TV: question card sits below the score strip');
 // number line names
 await p.evaluate(()=>{const S=window.__poly.S;S.q.done=true;S.phase='roll';S.q=null;document.getElementById('qov').classList.remove('on');window.__poly.ask({c:0,seal:false,types:['closest'],d:'mix',quiet:true})});await W(p,100);
 const n=await p.evaluate(()=>window.__poly.S.players.length);for(let j=0;j<n;j++)await p.fill('#g'+j,String(10+j*7));await p.click('#lockBtn');await W(p,200);
 await chk('.nldot span','number-line names');
 // roll call kicker and stats headers
 await p.evaluate(()=>{document.getElementById('qov').classList.remove('on');window.__poly.S.phase='intro'});await p.evaluate(()=>{window.__poly.S.q=null});
 await p.click('#newBtn').catch(()=>{});await W(p,100);if(await p.isVisible('#startBtn')){await p.click('#startBtn');await W(p,100);if(await p.isVisible('#confirmNewBtn'))await p.click('#confirmNewBtn');await W(p,200)}
 await chk('#intro .rc-k','roll-call kicker');if(await p.isVisible('#introGo'))await p.click('#introGo');
 await p.evaluate(()=>window.__poly.showWin(0));await W(p,200);await chk('#win .stats th','stats headers');await chk('#win .stats td','stats cells');
 await p.close()}

console.log(errs.length?errs.join('\n')+'\nFAILED':'ALL OK');if(errs.length)process.exitCode=1;await b.close()})();
