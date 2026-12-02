// Round 3 UX lane: one Sound section in the gear, Display: TV, resume mid-walk, Play again after resume, question flags, stale setup seg.
const {chromium}=require('playwright');
const root=process.env.GQ_ROOT||'/home/user/v2';
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:720}});
const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const A=(c,m)=>{if(!c)errs.push('ASSERT '+m)};
const ev=f=>p.evaluate(f);const W=ms=>p.waitForTimeout(ms);
const setRaw=()=>ev(()=>JSON.parse(localStorage.getItem('grandquiz-v1-set')||'{}'));
await p.goto('file://'+root+'/dist/index.html');await ev(()=>localStorage.clear());await p.reload();await W(400);
const gear=async o=>{const open=await ev(()=>!document.getElementById('fx-gpanel').hidden);if(open!==o)await p.click('#fx-gear .fx-gbtn');await W(50)};

// R1a: setup Sound effects Off leaves music alone (no hidden sfx->music link), also after a reload
await p.click('#advSet summary');await p.click('.seg[data-k="sfx"] [data-v="0"]');await W(100);
A((await setRaw()).sfx===0,'setup sfx Off not stored');
A(await ev(()=>window.__music.on===true),'music turned off by the sfx setting');
A(await ev(()=>{const m=JSON.parse(localStorage.getItem('grandquiz-music')||'{"on":true}');return m.on!==false}),'music storage turned off by sfx');
await p.reload();await W(400);
A(await ev(()=>window.__music.on===true),'music off after reload with sfx off');

// R1b: gear Effects toggle writes F.sfx and the setup seg follows (no stale seg)
await gear(true);
A(await p.isVisible('#fx-snd-music #mu-on'),'music controls not in the Sound section music row');
A(!(await p.$('#fx-sfxnote')),'old "switched off in the game setup" note still present');
A(!(await p.isChecked('#fx-sfx')),'gear Effects checkbox does not show sfx off');
await p.click('#fx-sfx');await W(100);
A((await setRaw()).sfx===1,'gear Effects toggle did not write F.sfx=1');
A(await ev(()=>window.__music.on===true),'music changed by Effects toggle');
A(await ev(()=>document.querySelector('#setup .seg[data-k="sfx"] [data-v="1"]').getAttribute('aria-pressed')==='true'),'setup sfx seg stale after gear toggle');

// F4: Large text in the gear updates the open setup's Text size seg
await p.click('#fx-big');await W(100);
A(await ev(()=>document.querySelector('#setup .seg[data-k="text"] [data-v="l"]').getAttribute('aria-pressed')==='true'),'setup Text size seg stale after gear Large text');
await p.click('#fx-big');await W(50);

// R1c: host volume 0 reaches the browser voice and recorded clips
await ev(()=>{const r=document.getElementById('fx-hvol');r.value=0;r.dispatchEvent(new Event('input',{bubbles:true}))});
A((await setRaw()).hostVol===0,'host volume not stored in F.hostVol');
await ev(()=>{window.__utt=[];if(window.speechSynthesis)speechSynthesis.speak=u=>{window.__utt.push(u);setTimeout(()=>u.onend&&u.onend(),20)}});
await gear(false);
if(!(await p.isVisible('#testVoice')))await p.click('#advSet summary');
await p.click('#testVoice');await W(200);
A(await ev(()=>window.__utt.length>0&&window.__utt[window.__utt.length-1].volume===0),'utterance volume not 0 (n='+(await ev(()=>window.__utt.length))+')');
await ev(()=>{window.POLY_CLIPS={'h-test':'data:audio/wav;base64,AAAA'};const O=window.Audio;window.__aud=[];window.Audio=function(src){const a=new O(src);window.__aud.push(a);return a}});
await p.click('#testVoice');await W(200);
A(await ev(()=>window.__aud.length>0&&window.__aud[0].volume===0),'host clip Audio volume not 0');
await ev(()=>{delete window.POLY_CLIPS});
// host on/off row mirrors the header button; leave the host off to keep the run quick
await gear(true);await p.click('#fx-host');await W(50);
A(await ev(()=>document.getElementById('muteBtn').textContent==='Host: off'),'gear Host voice toggle did not switch the host off');
await gear(false);

// R2: Display TV at 1280x720 -> body.gq-tv and a bigger question card
await p.click('.seg[data-k="display"] [data-v="tv"]');await W(50);
A(await ev(()=>document.body.classList.contains('gq-tv')),'TV display did not set body.gq-tv');
A((await setRaw()).display==='tv','display not persisted');
await p.click('[data-kid="1"]');
await p.click('#startBtn');await W(200);await p.click('#introGo');await W(100);
await ev(()=>window.__poly.ask({c:0,seal:false,types:['mc'],d:1,quiet:true}));await W(100);
const z=await ev(()=>{const q=document.getElementById('qcard'),tv=+getComputedStyle(q).zoom;document.body.classList.remove('gq-tv');const a=+getComputedStyle(q).zoom;document.body.classList.add('gq-tv');return [tv,a]});
A(z[0]>1&&z[1]===1,'qcard zoom TV/auto '+z);

// R7: flag on the reveal, stored once even if clicked twice, listed in the gear
for(let i=0;i<12&&!(await p.$('#flagBtn'));i++){for(const s of ['#lockBtn','#showBtn','[data-judge]','.opt:not([disabled])']){if(await p.$(s)){await p.click(s);break}}await W(150)}
A(!!(await p.$('#flagBtn')),'no #flagBtn on the answer reveal');
const qid=await ev(()=>window.__poly.S.q.id);
await p.click('#flagBtn');await ev(()=>{const x=document.getElementById('flagBtn');x.disabled=false;x.click()});await W(50);
const fl=await ev(()=>JSON.parse(localStorage.getItem('grandquiz-flags')||'[]'));
A(fl.filter(f=>f.id===qid).length===1&&fl.length===1,'flags not stored once: '+JSON.stringify(fl));
A(fl[0]&&typeof fl[0].t==='number'&&'verdict' in fl[0],'flag missing t/verdict');
await gear(true);
A(await ev(()=>document.querySelectorAll('#fx-flags li').length===1&&/\(1\)/.test(document.getElementById('fx-flagn').textContent)),'flag not listed in the gear');
A(await p.isVisible('#fx-flagcopy')&&await p.isVisible('#fx-flagclear'),'gear flag Copy/Clear missing');
await gear(false);
await p.click('#contBtn');await W(300);

// R5: resume shows Welcome back
await ev(()=>{const P=window.__poly,S=P.S;document.getElementById('qov').classList.remove('on');S.q=null;S.phase='roll';S.roll=0;S.msg='stale';});
await ev(()=>{document.getElementById('rollBtn').click()});await W(1000);
A(await ev(()=>window.__poly.S.phase==='choose'),'roll did not reach choose');
await p.reload();await W(400);await p.click('#resumeBtn');await W(200);
A(await ev(()=>/^Welcome back! .+, it's your turn\./.test(window.__poly.S.msg)),'resume msg: '+await ev(()=>window.__poly.S.msg));
A(await ev(()=>window.__poly.S.phase==='choose'),'resume in choose lost the roll');

// R5: save during 'moving', reload, resume -> pawn on the target, no free re-roll
await p.click('[data-go]');await W(60);
const sv=await ev(()=>JSON.parse(localStorage.getItem('grandquiz-v1')));
A(sv.phase==='moving'&&sv.walkTo!=null,'no moving save with walkTo: '+sv.phase+' '+sv.walkTo);
await p.reload();await W(400);await p.click('#resumeBtn');await W(300);
const r=await ev(()=>{const S=window.__poly.S;return {pos:S.players[S.turn].pos,ph:S.phase,msg:S.msg}});
A(r.pos===sv.walkTo,'resumed pawn at '+r.pos+' not target '+sv.walkTo);
A(r.ph!=='moving'&&(r.ph!=='roll'||/Free roll/.test(r.msg)),'resume mid-walk granted a re-roll: '+JSON.stringify(r));

// QA F14: Play again after resume uses the resumed game's settings and kid flags
const set0=await ev(()=>JSON.stringify(window.__poly.S.set));
await ev(()=>{document.getElementById('qov').classList.remove('on')});
await p.click('#newBtn');await W(100);
await p.click('.seg[data-k="target"] [data-v="6"]');await p.click('[data-kid="1"]');await p.click('#cancelBtn');await W(50);
await ev(()=>window.__poly.showWin(0));await W(200);await p.click('#againBtn');await W(200);
const s1=await ev(()=>({set:JSON.stringify(window.__poly.S.set),kid:window.__poly.S.players[1].kid}));
A(s1.set===set0,'Play again settings '+s1.set+' != resumed '+set0);
A(s1.kid===true,'Play again lost the kid flag');

await b.close();
if(errs.length){console.log(errs.join('\n'));process.exit(1)}
console.log('R3-UX OK');
})().catch(e=>{console.log('ASSERT crashed '+e.message);process.exit(1)});
