const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const errs=[];
try{
for(const w of [1200,390]){const p=await b.newPage({viewport:{width:w,height:844}});
p.on('pageerror',e=>errs.push('PAGE '+e.message));
await p.goto('file://'+process.env.GQ_ROOT+'/dist/index.html');await p.waitForTimeout(400);
await p.click('[data-k=text] [data-v=l]');
if(!await p.evaluate(()=>document.body.classList.contains('gq-big')))errs.push('no gq-big');
await p.click('#startBtn');await p.waitForTimeout(300);if(await p.isVisible('#confirmNewBtn'))await p.click('#confirmNewBtn');await p.waitForTimeout(200);await p.click('#introGo');await p.waitForTimeout(300);
await p.click('#rollBtn');await p.waitForFunction(()=>window.__poly.S.phase==='choose',null,{timeout:15000}).catch(()=>{});
const r=await p.evaluate(()=>{const t=[...document.querySelectorAll('.tile[role=button]')];return {n:t.length,lab:t.every(x=>x.getAttribute('aria-label')&&x.tabIndex===0),ov:document.documentElement.scrollWidth>innerWidth+1}});
if(!r.n||!r.lab)errs.push('tile roles '+JSON.stringify(r));if(r.ov)errs.push('overflow at '+w);
if(w===1200){await p.focus('.tile[role=button]');await p.keyboard.press('Space');await p.waitForTimeout(1500);
 const ph=await p.evaluate(()=>window.__poly.S.phase);if(ph==='choose')errs.push('space did not move tile')}
await p.close()}
}catch(e){errs.push('EXCEPTION '+e.message.split('\n')[0])}
for(const e of errs)console.log('ASSERT '+e);
if(errs.length){process.exitCode=1;console.log('PASS-A11Y FAILED '+errs.length)}else console.log('PASS-A11Y OK');await b.close()})();
