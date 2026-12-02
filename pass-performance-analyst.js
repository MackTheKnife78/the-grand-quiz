// Perf measurement: load, heap over long game, frame rate during effects, timers.
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required','--enable-precise-memory-info']});
const p=await b.newPage({viewport:{width:1200,height:900}});const errs=[];
p.on('pageerror',e=>errs.push('PAGE '+e.message));
p.setDefaultTimeout(1500);await p.addInitScript(()=>{window.__iv=new Set();const si=setInterval,ci=clearInterval;window.setInterval=(...a)=>{const id=si(...a);__iv.add(id);return id};window.clearInterval=id=>{__iv.delete(id);return ci(id)};
 const A=window.AudioContext;window.__nodes=0;['createOscillator','createBufferSource'].forEach(k=>{const o=A.prototype[k];A.prototype[k]=function(){window.__nodes++;return o.apply(this,arguments)}});});
const t0=Date.now();await p.goto('file://'+(process.env.GQ_ROOT||'.')+'/dist/index.html',{timeout:30000});
const nav=await p.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];return {dcl:Math.round(n.domContentLoadedEventEnd),load:Math.round(n.loadEventEnd),size:n.encodedBodySize||n.transferSize}});
await p.waitForTimeout(500);
const cdp=await p.context().newCDPSession(p);await cdp.send('Performance.enable');
const m=async()=>{const r=await cdp.send('Performance.getMetrics');const o={};r.metrics.forEach(x=>o[x.name]=x.value);await cdp.send('HeapProfiler.collectGarbage').catch(()=>{});return {heapMB:+(o.JSHeapUsedSize/1048576).toFixed(2),nodes:o.Nodes,listeners:o.JSEventListeners,docs:o.Documents,task:+o.TaskDuration.toFixed(2)}};
const m0=await m();
await p.click('#startBtn',{timeout:20000});
const N=+process.env.N||400;
for(let i=0;i<N;i++){await p.waitForTimeout(40);
  const st=await p.evaluate(()=>{const S=window.__poly.S;return S?{ph:S.phase,done:S.q?S.q.done:null}:null});if(!st)break;
  try{
  if(await p.isVisible('#wov.on')){await p.click('#againBtn');continue}
  if(st.ph==='intro'){await p.click('#introGo');continue}
  if(st.ph==='roll'){await p.click('#rollBtn');await p.waitForTimeout(500);continue}
  if(st.ph==='choose'){await p.click('[data-go]');await p.waitForTimeout(800);continue}
  if(st.ph==='oppick'){await p.click('[data-op]');continue}
  if(st.ph==='wager'){await p.click('[data-wg="1"]');continue}
  if(st.ph==='level'){await p.click('[data-lv="2"]');continue}
  if(st.ph==='question'){if(st.done){await p.click('#contBtn');continue}
    for(const s of ['#tableDone','#lockBtn','#goBtn','#showBtn','[data-judge]','.opt:not([disabled])','#contBtn']){if(await p.$(s)){await p.click(s,{timeout:500});break}}}
  }catch(e){}}
const m1=await m();
const live=await p.evaluate(()=>({intervals:__iv.size,audioNodesCreated:__nodes,particleDom:document.querySelectorAll('*').length}));
// frame rate during effects burst
const fps=await p.evaluate(()=>new Promise(res=>{const F=window.__fx;let n=0,t=performance.now(),mx=0,last=t;
 const burst=()=>{try{for(let i=0;i<6;i++){F.rocket&&F.rocket(['#f00','#0f0','#ff0']);}}catch(e){}};burst();const id=setInterval(burst,300);
 (function f(now){n++;mx=Math.max(mx,now-last);last=now;if(now-t<4000)requestAnimationFrame(f);else{clearInterval(id);res({fps:+(n/4).toFixed(1),worstFrameMs:+mx.toFixed(1)})}})(performance.now())}));
console.log(JSON.stringify({nav,m0,m1,live,fps,errs}));await b.close()})();
