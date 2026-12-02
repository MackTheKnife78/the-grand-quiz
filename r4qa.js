// QA-fix shots: turn banner + seal win (laptop and TV); counts duplicate rollnum/land per roll
const {chromium}=require('playwright');const SH=require('path').join(process.env.GQ_ROOT||__dirname,'shots')+'/';require('fs').mkdirSync(SH,{recursive:true});
(async()=>{const b=await chromium.launch();const errs=[];
for(const [nm,w,h] of [['laptop',1366,800],['tv',1920,1080]]){
const ctx=await b.newContext({viewport:{width:w,height:h}});await ctx.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));const p=await ctx.newPage();
p.on('pageerror',e=>errs.push(nm+' '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(nm+' '+m.text())});
await p.addInitScript(()=>{try{localStorage.setItem('grandquiz-v1-set',JSON.stringify({n:3,names:['Ana','Ben','Cleo','','',''],host:'off',sfx:0}))}catch(e){}});
await p.goto('file://'+(process.env.GQ_ROOT||__dirname)+'/dist/index.html');await p.waitForTimeout(600);
await p.click('#startBtn');await p.waitForTimeout(600);if(await p.isVisible('#introGo'))await p.click('#introGo');await p.waitForTimeout(1600);
await p.evaluate(()=>{window.__rn=0;new MutationObserver(m=>m.forEach(r=>r.addedNodes.forEach(n=>{if(n.classList&&n.classList.contains('fx-rollnum'))window.__rn++}))).observe(document.body,{childList:true,subtree:true})});
await p.waitForFunction(()=>window.__poly.S&&window.__poly.S.phase==='roll',null,{timeout:8000}).catch(()=>errs.push(`ASSERT ${nm}: never reached the roll phase`));
await p.click('#rollBtn').catch(e=>errs.push(`ASSERT ${nm}: roll button: ${e.message.split('\n')[0]}`));await p.waitForFunction(()=>window.__rn>0,null,{timeout:4000}).catch(()=>{});await p.waitForTimeout(600);
{const rn=await p.evaluate(()=>window.__rn);console.log(nm,'rollnum spans per roll',rn);if(rn!==1)errs.push(`ASSERT ${nm}: expected exactly 1 roll number per roll, got ${rn}`)}
await p.evaluate(()=>document.dispatchEvent(new CustomEvent('gq:turn',{detail:{player:1}})));await p.waitForTimeout(450);await p.screenshot({path:SH+`r4-${nm}-turnbanner.png`});
await p.waitForTimeout(1500);
let busy=0;await p.evaluate(()=>{window.__busy=[];window.__gold=false;new MutationObserver(()=>{if(document.body.classList.contains('art-gold'))window.__gold=true}).observe(document.body,{attributes:true,attributeFilter:['class']});document.addEventListener('gq:fxbusy',e=>window.__busy.push(e.detail.ms))});
await p.evaluate(()=>document.dispatchEvent(new CustomEvent('gq:seal',{detail:{player:0,cat:3}})));await p.waitForTimeout(700);await p.screenshot({path:SH+`r4-${nm}-seal-stamp.png`});
await p.waitForTimeout(700);await p.screenshot({path:SH+`r4-${nm}-seal-gold.png`});
{const fb=await p.evaluate(()=>window.__busy),gold=await p.waitForFunction(()=>window.__gold,null,{timeout:3000}).then(()=>true,()=>false);console.log(nm,'fxbusy',fb,'gold',gold);
 if(fb.length!==1)errs.push(`ASSERT ${nm}: seal should announce gq:fxbusy once, got ${JSON.stringify(fb)}`);if(!gold)errs.push(`ASSERT ${nm}: seal did not turn the stage gold`)}
await ctx.close()}
console.log('errors',errs.length,errs.slice(0,5));await b.close();if(errs.length){errs.forEach(e=>console.log(/^ASSERT/.test(e)?e:'ASSERT page error: '+e));process.exit(1)}console.log('R4QA OK')})().catch(e=>{console.log('ASSERT crashed: '+e.message);process.exit(1)});
