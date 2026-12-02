// r4 art screenshots: setup, board, question, seal at laptop + TV
const {chromium}=require('playwright');const SH=__dirname+'/shots/';
(async()=>{const b=await chromium.launch();const errs=[];
for(const [nm,w,h] of [['laptop',1366,800],['tv',1920,1080]]){
const ctx=await b.newContext({viewport:{width:w,height:h}});await ctx.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));const p=await ctx.newPage();
p.on('pageerror',e=>errs.push(nm+' '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(nm+' '+m.text())});
await p.addInitScript(()=>{try{localStorage.setItem('grandquiz-v1-set',JSON.stringify({n:3,names:['Ana','Ben','Cleo','','',''],host:'off',sfx:0}))}catch(e){}});
await p.goto('file://'+__dirname+'/dist/index.html');await p.waitForTimeout(700);
await p.screenshot({path:SH+`r4-${nm}-setup.png`});
await p.click('#startBtn');await p.waitForTimeout(600);if(await p.isVisible('#introGo'))await p.click('#introGo');await p.waitForTimeout(500);
await p.evaluate(()=>{document.getElementById('capt').innerHTML='<b>JACKPOT JACK</b>Welcome to the stage, contestants!';document.getElementById('cap').classList.add('on')});
await p.screenshot({path:SH+`r4-${nm}-board.png`});
await p.click('#rollBtn').catch(()=>{});await p.waitForTimeout(900);await p.click('[data-go]').catch(()=>{});
for(let i=0;i<30;i++){await p.waitForTimeout(200);if(await p.isVisible('#qov.on')){const lv=await p.$('[data-lv="1"]');if(lv){await lv.click();continue}break}}
await p.waitForTimeout(350);await p.screenshot({path:SH+`r4-${nm}-question-sweep.png`});await p.waitForTimeout(900);await p.screenshot({path:SH+`r4-${nm}-question.png`});
await p.evaluate(()=>document.getElementById('qov').classList.remove('on'));
await p.evaluate(()=>document.dispatchEvent(new CustomEvent('gq:seal',{detail:{player:0,cat:2}})));await p.waitForTimeout(900);await p.screenshot({path:SH+`r4-${nm}-seal.png`});
await ctx.close()}
console.log('errors',errs.length,errs.slice(0,5));await b.close()})();
