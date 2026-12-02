const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const out=process.env.OUT||'/tmp';const errs=[];
for(const [w,h] of [[390,844],[1366,768],[1920,1080]]){
 const p=await b.newPage({viewport:{width:w,height:h}});p.on('pageerror',e=>errs.push('PAGE '+e.message));
 await p.goto('file://'+(process.env.GQ_ROOT||process.cwd())+'/dist/index.html');await p.waitForTimeout(500);
 await p.click('#startBtn');await p.waitForTimeout(300);
 if(await p.isVisible('#introGo'))await p.click('#introGo');await p.waitForTimeout(300);
 await p.screenshot({path:`${out}/board-${w}.png`});
 await p.evaluate(()=>{const S=window.__poly.S;S.phase='roll';S.q=null;window.__poly.ask({c:0,seal:false,types:['mc'],d:'mix',quiet:true})});
 await p.waitForTimeout(2500);await p.screenshot({path:`${out}/q-${w}.png`});
 const m=await p.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:innerWidth,opts:[...document.querySelectorAll('.opt')].map(o=>{const r=o.getBoundingClientRect();return [Math.round(r.left),Math.round(r.right),Math.round(r.bottom),Math.round(r.height)]}),ih:innerHeight}));
 console.log(w,JSON.stringify(m));
 const fails=m.opts.filter(o=>o[1]>m.iw+1||o[0]<-1||o[3]<44);if(fails.length)errs.push('ASSERT '+w+' option out of bounds/too small '+JSON.stringify(fails));
 if(m.sw>m.iw+1)errs.push('ASSERT '+w+' horizontal overflow');
 const st=await p.evaluate(()=>({n:document.querySelectorAll('#qstrip .qs').length,np:window.__poly.S.players.length,now:document.querySelectorAll('#qstrip .qs.now').length,vis:getComputedStyle(document.getElementById('qstrip')).display,lh:Math.min(...[...document.querySelectorAll('.lifes .btn')].map(b=>b.getBoundingClientRect().height))}));
 if(st.n!==st.np||st.now!==1||st.vis!=='flex')errs.push('ASSERT '+w+' standings strip wrong '+JSON.stringify(st));
 if(w===390&&st.lh<44)errs.push('ASSERT lifeline touch target '+st.lh);
 await p.close();}
console.log(JSON.stringify(errs));await b.close()})();
