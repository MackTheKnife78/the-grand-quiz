// Smoothness regression checks (round 5). Deterministic: counts work instead of timing it, so it is not flaky on slow machines.
const {chromium}=require('playwright'),path=require('path');
const ROOT=process.env.GQ_ROOT||path.join(__dirname,'..'),URL='file://'+path.join(ROOT,'dist/index.html');
(async()=>{const b=await chromium.launch();const errs=[],ok=m=>console.log('PASS '+m),bad=m=>errs.push('ASSERT '+m);
const open=async(init)=>{const p=await b.newPage({viewport:{width:1366,height:768}});p.on('pageerror',e=>errs.push('PAGE '+e.message));if(init)await p.addInitScript(init);await p.goto(URL);await p.waitForTimeout(400);
  await p.click('#startBtn');await p.waitForTimeout(200);if(await p.isVisible('#introGo'))await p.click('#introGo');await p.waitForTimeout(400);return p};
// 1) idle board: few animations, and every infinite one runs on an HTML element or an outer <svg> (compositor-friendly), never on shapes inside an SVG
{const p=await open(()=>{window.GQ_NO_ART_LITE=1});
 const r=await p.evaluate(()=>{const A=document.getAnimations().filter(a=>a.effect&&a.effect.getTiming().iterations===Infinity);
   const inner=A.filter(a=>{const t=a.effect.target;return t instanceof SVGElement&&t.ownerSVGElement}).map(a=>a.animationName);
   const props=[...new Set(A.flatMap(a=>a.effect.getKeyframes().flatMap(k=>Object.keys(k))))].filter(k=>!['offset','easing','composite','computedOffset'].includes(k));
   return{n:A.length,inner,props}});
 r.n<=40?ok('idle infinite animations '+r.n+' (was ~300)'):bad('too many idle animations '+r.n);
 r.inner.length===0?ok('no animations inside SVGs'):bad('animations inside SVG shapes: '+[...new Set(r.inner)].join(','));
 const extra=r.props.filter(k=>!['opacity','transform'].includes(k));extra.length===0?ok('idle animations use opacity/transform only'):bad('idle animations animate '+extra.join(','));
// 2) idle style recalcs per second stay low
 const c=await p.context().newCDPSession(p);await c.send('Performance.enable');const m=async()=>Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
 const a=await m();await p.waitForTimeout(3000);const z=await m();const rps=(z.RecalcStyleCount-a.RecalcStyleCount)/3,lps=(z.LayoutCount-a.LayoutCount)/3;
 rps<=30?ok('idle style recalcs/s '+rps.toFixed(1)):bad('idle style recalcs/s '+rps.toFixed(1));lps<=8?ok('idle layouts/s '+lps.toFixed(1)):bad('idle layouts/s '+lps.toFixed(1));
// 3) a render with nothing changed keeps the same DOM nodes (no rebuild of hub, players, pawns)
 const same=await p.evaluate(()=>{const die=document.getElementById('die'),pl=document.querySelector('#players .pl'),pw=document.querySelector('.pawn');window.__poly.render&&window.__poly.render();
   document.dispatchEvent(new Event('gq:noop'));return {has:!!window.__poly.render,die:die===document.getElementById('die'),pl:pl===document.querySelector('#players .pl'),pw:pw===document.querySelector('.pawn')}});
 if(!same.has)bad('__poly.render hook missing');else (same.die&&same.pl&&same.pw)?ok('no-change render keeps DOM nodes'):bad('no-change render rebuilt DOM '+JSON.stringify(same));
// 4) a die roll + walk still updates the board (cache must not hide real changes)
 const pos0=await p.evaluate(()=>window.__poly.S.players[0].pos);await p.click('#rollBtn');await p.waitForFunction(()=>window.__poly.S.phase==='choose',null,{timeout:15000});
 const face=await p.evaluate(()=>[window.__poly.S.roll,document.querySelectorAll('#die .face i.on').length]);face[0]===face[1]?ok('die face matches roll '+face[0]):bad('die shows '+face[1]+' pips for roll '+face[0]);
 await p.click('[data-go]');await p.waitForFunction(()=>window.__poly.S.phase!=='moving',null,{timeout:15000});
 const mv=await p.evaluate(()=>{const S=window.__poly.S,pos=S.players[0].pos;return{pos,pawn:!!document.querySelector(`.tile[data-i="${pos}"] .pawns .pawn`)}});
 (mv.pos!==pos0&&mv.pawn)?ok('pawn drawn on its new square '+mv.pos):bad('pawn not on new square '+JSON.stringify(mv));
// 5) fireworks: particles stay under the cap and the canvas goes back to sleep
 await p.evaluate(()=>window.__poly.showWin(0));let mx=0;for(let i=0;i<20;i++){await p.waitForTimeout(250);mx=Math.max(mx,await p.evaluate(()=>window.__fx&&window.__fx.count?window.__fx.count():0))}
 mx<=450?ok('particles peak '+mx+' (cap 450)'):bad('particles over cap '+mx);
 await p.evaluate(()=>document.getElementById('againBtn').click());await p.waitForTimeout(4000);
 const left=await p.evaluate(()=>window.__fx&&window.__fx.count?window.__fx.count():0);left===0?ok('particle loop sleeps after the show'):bad('particles still alive '+left);
 await p.close()}
// 6) slow screen: the watchdog switches the backdrop to lite (paused), a fast one does not
{const p=await open(()=>{const spin=()=>{const t=performance.now();while(performance.now()-t<45);requestAnimationFrame(spin)};requestAnimationFrame(spin)});
 /* the probe samples ~120 frames from 1.5 s; at 45 ms a frame that is ~7 s, more on a busy machine */
 await p.waitForFunction(()=>document.body.classList.contains('art-lite'),null,{timeout:20000}).catch(()=>{});const r=await p.evaluate(()=>({lite:document.body.classList.contains('art-lite'),st:getComputedStyle(document.querySelector('#art-stage .art-cone')).animationPlayState}));
 r.lite&&r.st==='paused'?ok('slow screen gets lite backdrop'):bad('lite backdrop not engaged '+JSON.stringify(r));await p.close()}
console.log(errs.slice(0,10));if(errs.length)process.exitCode=1;await b.close()})();
