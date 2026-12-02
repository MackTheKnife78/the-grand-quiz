// R3 QA: keyboard rules. Digits / a-d pick multiple-choice answers, Enter never answers or scores by itself,
// Space never answers, M mutes the host, 1-3 pick a level and 1-2 pick the final wager.
// Every block fails if the behaviour it guards is broken again. Run: GQ_ROOT=<root> node tests/r3-qa-keys.js
const {chromium}=require('playwright');const path=require('path');
const root=process.env.GQ_ROOT||path.join(__dirname,'..');
(async()=>{const b=await chromium.launch();const errs=[];const ok=(c,m)=>{if(!c)errs.push('ASSERT '+m)};
try{
const ctx=await b.newContext({viewport:{width:1280,height:860}});await ctx.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));
const p=await ctx.newPage();p.setDefaultTimeout(8000);
p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push('CONSOLE '+m.text())});
await p.addInitScript(()=>{try{localStorage.removeItem('grandquiz-v1');localStorage.setItem('grandquiz-v1-set',JSON.stringify({n:3,names:['Ana','Ben','Cleo','','',''],kids:[0,0,0,0,0,0],host:'off',hostLast:'bal',sfx:0,diff:'mix',mode:'mc',extras:1,target:3}))}catch(e){}});
await p.goto('file://'+root+'/dist/index.html');await p.waitForTimeout(500);
await p.click('#startBtn');await p.waitForTimeout(300);if(await p.isVisible('#introGo'))await p.click('#introGo');
await p.waitForFunction(()=>window.__poly.S&&window.__poly.S.phase==='roll');
// test helpers inside the page: ask a question of a given type (forced through the deck), land player 0 on a square
await p.evaluate(()=>{const P=window.__poly;
  window.T={
    askType(t,opt={}){const S=P.S;S.turn=0;S.set.mode=opt.mode||'mc';S.q=null;
      const i=P.Q.findIndex((q,k)=>q.t===t&&(!opt.not||!opt.not.includes(k))&&(t!=='mc'||q.w.length===3));const q=P.Q[i];
      S.decks[`c${q.c}|${t}|${q.d}`]=[i];if(S.seen)delete S.seen[i];P.ask({c:q.c,seal:false,d:q.d,types:[t]});return i},
    landAt(pos){const S=P.S;S.turn=0;S.q=null;S.lv=null;S.wg=null;S.op=null;S.players[0].pos=pos;S.phase='moving';P.land();return S.phase},
    blur(){if(document.activeElement&&document.activeElement.blur)document.activeElement.blur()},
    st(){const s=P.S.q;return s?{done:s.done,shown:s.shown,by:s.by||{},tried:s.tried.slice(),picked:s.picked,lv:s.lv,wager:s.wager,d:P.Q[s.i].d}:null}};});
const st=()=>p.evaluate(()=>T.st());const phase=()=>p.evaluate(()=>window.__poly.S.phase);

// --- M mutes / unmutes the host
{const host=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('grandquiz-v1-set')).host);
 ok(await p.isVisible('#muteBtn'),'mute button visible on the board');
 await p.evaluate(()=>T.blur());await p.keyboard.press('m');const h1=await host();
 await p.keyboard.press('M');const h2=await host();
 ok(h1==='bal'&&h2==='off',`M toggles the host (off -> ${h1} -> ${h2}, expected bal then off)`);}

// --- digits and letters pick multiple-choice answers
{await p.evaluate(()=>T.askType('mc'));await p.keyboard.press('b');let s=await st();
 ok(s.by[1]!=null&&Object.keys(s.by).length===1,'key "b" picks option B on a multiple-choice question '+JSON.stringify(s.by));
 await p.evaluate(()=>T.askType('mc'));await p.keyboard.press('3');s=await st();
 ok(s.by[2]!=null&&Object.keys(s.by).length===1,'key "3" picks option C on a multiple-choice question '+JSON.stringify(s.by));
 await p.evaluate(()=>T.askType('tf'));await p.keyboard.press('a');s=await st();
 ok(Object.keys(s.by).length===0&&!s.done,'letter keys do not answer true/false');
 await p.keyboard.press('2');s=await st();ok(s.by[1]!=null&&s.done,'key "2" answers False on true/false');}

// --- Enter never answers a multiple-choice option that merely has focus, and never auto-scores an open answer
{await p.evaluate(()=>T.askType('mc'));await p.evaluate(()=>document.querySelector('.opt[data-o="0"]').focus());
 await p.keyboard.press('Enter');await p.keyboard.press('Enter');let s=await st();
 ok(Object.keys(s.by).length===0&&!s.done,'Enter on a focused (not keyboard-navigated) answer button must not answer');
 await p.evaluate(()=>T.askType('mc',{mode:'open'}));ok(await p.isVisible('#showBtn'),'open answer shows the reveal button');
 for(let k=0;k<3;k++){await p.keyboard.press('Enter');await p.waitForTimeout(60)}
 s=await st();ok(s.shown&&!s.done,`Enter x3 on an open answer reveals but must not score it (shown=${s.shown} done=${s.done})`);
 await p.evaluate(()=>document.querySelector('[data-judge="1"]').focus());await p.keyboard.press('Enter');s=await st();
 ok(!s.done,'Enter on a focused verdict button without keyboard navigation must not judge');}

// --- Space never answers
{await p.evaluate(()=>T.askType('mc'));await p.evaluate(()=>document.querySelector('.opt[data-o="1"]').focus());
 await p.keyboard.press(' ');let s=await st();ok(Object.keys(s.by).length===0&&!s.done,'Space on a focused answer button must not answer');
 await p.evaluate(()=>T.askType('mc',{mode:'open'}));await p.click('#showBtn');await p.evaluate(()=>document.querySelector('[data-judge="1"]').focus());
 await p.keyboard.press(' ');s=await st();ok(!s.done,'Space on a focused verdict button must not judge');}

// --- level keys 1-3 (square 1 is an ordinary subject square; extras on, difficulty "pick each turn")
for(const k of ['3','1','2']){const ph=await p.evaluate(()=>{const S=window.__poly.S;S.players[0].kid=false;return T.landAt(1)});
 ok(ph==='level',`landing on a subject square offers the level pick (phase ${ph})`);if(ph!=='level')break;
 await p.evaluate(()=>T.blur());await p.keyboard.press(k);const s=await st();
 ok((await phase())==='question'&&s&&s.lv===+k,`level key ${k} asks a level ${k} question (got ${JSON.stringify(s&&{lv:s.lv})})`);}

// --- wager keys 1 (play safe) and 2 (wager a seal): player 0 holds 2 of 3 seals and lands on the History seal square
for(const k of ['1','2']){const ph=await p.evaluate(()=>{const S=window.__poly.S,pl=S.players[0];pl.kid=false;pl.seals=[true,true,false,false,false,false];
   let ph=T.landAt(12);if(ph==='oppick')document.querySelector('[data-op]').click();return S.phase});
 ok(ph==='wager',`final seal offers the wager (phase ${ph})`);if(ph!=='wager')break;
 await p.evaluate(()=>T.blur());await p.keyboard.press(k);const s=await st();
 ok((await phase())==='question'&&s&&s.wager===(k==='2'),`wager key ${k} ${k==='2'?'bets a seal':'plays it safe'} (wager=${s&&s.wager})`);}
await ctx.close();
}catch(e){errs.push('ASSERT test crashed: '+e.message.split('\n')[0])}
await b.close();
if(errs.length){errs.forEach(e=>console.log(/^ASSERT/.test(e)?e:'ASSERT error: '+e));process.exit(1)}
console.log('R3-QA-KEYS OK')})();
