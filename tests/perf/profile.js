// Performance profile of The Grand Quiz. Usage: node tests/perf/profile.js [page.html] [throttle]
// Emulates a slower laptop with CPU throttling (default 4x) and reports, per scenario:
// main-thread busy %, style/layout/paint-ish time, frames, dropped frames (>34ms), worst frame.
const {chromium}=require('playwright'),path=require('path');
const file=path.resolve(process.argv[2]||path.join(process.env.GQ_ROOT||path.join(__dirname,'../..'),'dist/index.html'));
const THR=+(process.argv[3]||process.env.THROTTLE||4);
(async()=>{
const b=await chromium.launch({args:['--enable-gpu-rasterization']});
const out={file:path.basename(file),throttle:THR,vp:{}};
for(const vp of [{width:1366,height:768,name:'laptop'},{width:1920,height:1080,name:'tv'}]){
const ctx=await b.newContext({viewport:{width:vp.width,height:vp.height}});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(e.message));
const c=await ctx.newCDPSession(p);await c.send('Performance.enable');await c.send('Emulation.setCPUThrottlingRate',{rate:THR});
await p.addInitScript(()=>{localStorage.clear();window.__fr=[];let l=0;const f=t=>{if(l)window.__fr.push(t-l);l=t;requestAnimationFrame(f)};requestAnimationFrame(f);
  window.__lt=[];try{new PerformanceObserver(l=>l.getEntries().forEach(e=>window.__lt.push(e.duration))).observe({type:'longtask',buffered:true})}catch(e){}});
const met=async()=>Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
const t0=Date.now();await p.goto('file://'+file,{waitUntil:'load'});const loadMs=Date.now()-t0;
const nav=await p.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];return{dcl:Math.round(n.domContentLoadedEventEnd),load:Math.round(n.loadEventEnd),longTasks:window.__lt.length,longMs:Math.round(window.__lt.reduce((a,b)=>a+b,0))}});
const R={load:{...nav,wall:loadMs}};
async function scen(name,fn,ms){await p.evaluate(()=>{window.__fr=[];window.__lt=[]});const a=await met();const w=Date.now();await fn();const rest=ms-(Date.now()-w);if(rest>0)await p.waitForTimeout(rest);const z=await met();const el=(Date.now()-w)/1000;
  const fr=await p.evaluate(()=>window.__fr.slice()),lt=await p.evaluate(()=>window.__lt.slice());
  const d=k=>(z[k]-a[k]);fr.sort((x,y)=>x-y);
  R[name]={secs:+el.toFixed(1),busyPct:Math.round(100*d('TaskDuration')/el),scriptMs:Math.round(1000*d('ScriptDuration')),styleMs:Math.round(1000*d('RecalcStyleDuration')),layoutMs:Math.round(1000*d('LayoutDuration')),layouts:d('LayoutCount'),styles:d('RecalcStyleCount'),
    fps:+(fr.length/el).toFixed(1),dropped:fr.filter(x=>x>34).length,worst:Math.round(fr[fr.length-1]||0),p95:Math.round(fr[Math.floor(fr.length*.95)]||0),longTasks:lt.length,nodes:z.Nodes}}
await scen('title',async()=>{},4000);
await p.click('#startBtn');await p.waitForTimeout(300);
const st=()=>p.evaluate(()=>window.__poly.S&&window.__poly.S.phase);
if(await st()==='intro'){await scen('rollcall',async()=>{},4000);await p.click('#introGo')}
await p.waitForTimeout(500);
await scen('board-idle',async()=>{},4000);
await scen('roll+walk',async()=>{await p.click('#rollBtn');await p.waitForFunction(()=>window.__poly.S.phase==='choose',null,{timeout:20000});await p.click('[data-go]');await p.waitForFunction(()=>window.__poly.S.phase!=='moving',null,{timeout:20000})},5000);
await p.waitForTimeout(1500);
await scen('question-open',async()=>{if(await st()!=='question'){await p.evaluate(()=>{const S=window.__poly.S;S.phase='roll';S.q=null;window.__poly.ask({c:1,seal:false,types:['mc'],d:'mix',quiet:true})})}},4000);
await scen('answer-reveal',async()=>{for(const s of ['.opt:not([disabled])','#lockBtn','#showBtn','[data-judge]']){if(await p.$(s)){await p.click(s).catch(()=>{});break}}},3000);
await scen('winner',async()=>{await p.evaluate(()=>window.__poly.showWin(0))},5000);
R.errors=errs;out.vp[vp.name]=R;await ctx.close()}
console.log(JSON.stringify(out,null,1));await b.close()})();
