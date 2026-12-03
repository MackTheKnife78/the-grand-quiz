/* r6 sound lane: recorded effects by name, recorded applause (badge + final win only), one engine with Voice/Music/Effects
   buses, gentle speech-band ducking + Dialogue boost, think music that counts down to a final chord, the Quick-Fire
   sound module (__SOUND__), and silent phones. Prints "ok ..." per check; exit 1 / FAILED on any failure. */
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
const root=process.env.GQ_ROOT||path.join(__dirname,'..');const url='file://'+root+'/dist/index.html';
const fails=[];const ok=(c,m)=>{if(c)console.log('ok '+m);else{console.log('FAIL '+m);fails.push(m)}};
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
const errs=[];const page=async u=>{const p=await b.newPage({viewport:{width:1200,height:900}});p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push('CONSOLE '+m.text())});await p.goto(u);await p.waitForTimeout(400);await p.mouse.click(5,5);await p.waitForTimeout(500);return p};

/* 1. recorded effects, played by name */
const NEED=['sfx_board_correct','sfx_board_wrong','sfx_board_timeup','sfx_board_lock','sfx_board_badge','sfx_board_steal','sfx_board_dice','sfx_board_step','sfx_board_turn','sfx_board_winner',
  'sfx_sting_places','sfx_sting_screen','sfx_sting_history','sfx_sting_arts','sfx_sting_science','sfx_sting_sports','sfx_sting_hard','sfx_applause_badge','sfx_applause_win'];
const QNEED=['sfx_qf_join','sfx_qf_thinkstart','sfx_qf_allin','sfx_qf_reveal','sfx_qf_scoreboard','sfx_qf_drumroll','sfx_qf_podium','sfx_applause_win'];
const meta=JSON.parse(fs.readFileSync(root+'/build/sfx/sfx.json','utf8'));
{const files=fs.readdirSync(root+'/build/sfx').filter(f=>/^sfx_.*\.mp3$/.test(f));const kb=files.reduce((s,f)=>s+fs.statSync(root+'/build/sfx/'+f).size,0)/1024;
 ok(NEED.concat(QNEED).every(n=>files.includes(n+'.mp3')),'every board and Quick-Fire effect rendered ('+files.length+' files)');
 ok(kb<600,'effects total '+kb.toFixed(0)+' KB (< 600 KB)');
 const lv=Object.entries(meta.files).filter(([n,f])=>f.tier==='sting').map(([n,f])=>f.lufs);ok(lv.length>10&&Math.max(...lv)-Math.min(...lv)<=1,'stings normalised to one loudness ('+Math.min(...lv)+'..'+Math.max(...lv)+' LUFS)');
 ok(/Versilian/.test(meta.credits)&&/CC0/.test(meta.credits),'credits recorded in sfx.json')}
const p=await page(url);
{const r=await p.evaluate(async()=>{const E=window.GQ_SFX,out={};for(const n of E.files()){try{const b=await E.buffer(n);out[n]=b.duration}catch(e){out[n]=-1}}return out});
 const bad=Object.entries(r).filter(([n,d])=>!(d>.2&&d<(/think/.test(n)?12:7)));ok(NEED.every(n=>r[n]>0)&&!bad.length,'board page embeds and decodes '+Object.keys(r).length+' recorded effects '+(bad.length?JSON.stringify(bad):''))}
{const r=await p.evaluate(()=>{const E=window.GQ_SFX;E.log.length=0;const names=['right','wrong','timeup','lock','seal','win','steal','stolen','dice','hop','clock','turn','coin','call','award','vote','table-reveal','board-drumroll','streak','sting','whoosh','thud','pop','clack'];
  return{played:names.filter(n=>E.play(n,n==='sting'?{cat:3}:0)),log:E.log.slice()}});
 ok(r.played.length===24&&r.log.length===24,'every game moment plays by name ('+r.played.length+'/24)')}
{const L=await p.evaluate(()=>{const E=window.GQ_SFX;return{seal:E.layers('seal'),win:E.layers('win'),right:E.layers('right'),award:E.layers('award'),stolen:E.layers('stolen'),sting:[0,1,2,3,4,5].map(c=>E.layers('sting',{cat:c})[0]).concat(E.layers('sting',{hc:true}))}});
 ok(L.seal.includes('sfx_applause_badge')&&L.win.includes('sfx_applause_win'),'recorded applause on badge wins and the final win');
 ok(!['right','award','stolen'].some(k=>L[k].some(f=>/applause/.test(f))),'no applause on ordinary moments');
 ok(new Set(L.sting).size===7,'six subject stings and a hard-challenge sting')}

/* 2. one engine */
{const r=await p.evaluate(()=>{const E=window.GQ_SFX,c=E.ctx();const t=new AudioContext();const own=Object.prototype.hasOwnProperty.call(t,'createOscillator');t.close();
  return{same:window.__music.ctx()===c&&window.__fx.audio.ctx()===c,own,state:c.state,buses:['voice','music','effects'].every(n=>!!E.bus(n)),native:/native code/.test(String(window.AudioContext))}});
 ok(r.same&&r.state==='running','music, effects and fx share one AudioContext');ok(r.buses,'Voice, Music and Effects buses');ok(!r.own&&r.native,'no pitch-guessing patch on AudioContext')}
{const r=await p.evaluate(()=>{const s=document.documentElement.outerHTML;return{osc:/createOscillator\(\)/.test([...document.scripts].map(x=>x.textContent).join('\n'))}});ok(!r.osc,'no oscillators anywhere in the board page')}

/* 3. ducking: ~9 dB music dip with a speech-band cut, 6 dB effects dip, release after the hold; Dialogue boost deeper */
{await p.evaluate(()=>document.getElementById('cap').classList.add('talk'));await p.waitForTimeout(450);
 const d=await p.evaluate(()=>window.GQ_SFX.duckLevels());const db=x=>20*Math.log10(x);
 ok(Math.abs(db(d.music)+9)<1&&Math.abs(d.eq+6)<.6&&d.eqHz>=1000&&d.eqHz<=4000,'music ducks ~9 dB with a speech-band cut ('+db(d.music).toFixed(1)+' dB, EQ '+d.eq.toFixed(1)+' dB @'+d.eqHz+' Hz)');
 ok(Math.abs(db(d.fx)+6)<1,'effects duck ~6 dB ('+db(d.fx).toFixed(1)+')');
 ok(await p.evaluate(()=>window.__music.ducked===true),'__music.ducked follows the engine');
 await p.evaluate(()=>document.getElementById('cap').classList.remove('talk'));await p.waitForTimeout(500);
 const h=await p.evaluate(()=>window.GQ_SFX.duckLevels());ok(h.music<.6,'duck holds ~650 ms after the line ends');
 await p.waitForTimeout(1600);const r=await p.evaluate(()=>window.GQ_SFX.duckLevels());ok(r.music>.95&&Math.abs(r.eq)<.3,'duck releases');
 await p.evaluate(()=>document.querySelector('.fx-gbtn').click());ok(!!(await p.$('#fx-dlg')),'Dialogue boost in the gear');
 await p.click('#fx-dlg');await p.evaluate(()=>document.getElementById('cap').classList.add('talk'));await p.waitForTimeout(450);
 const bo=await p.evaluate(()=>({d:window.GQ_SFX.duckLevels(),v:window.GQ_SFX.bus('voice').gain.value,s:localStorage.getItem('grandquiz-sound')}));
 ok(db(bo.d.music)<-12&&bo.v>1.4&&/"boost":true/.test(bo.s),'Dialogue boost: deeper dip, voice lifted, remembered');
 await p.evaluate(()=>document.getElementById('cap').classList.remove('talk'));await p.click('#fx-dlg');await p.evaluate(()=>document.querySelector('.fx-gbtn').click())}
/* voice bus: a data: clip is routed and ducks the band while it plays */
{const r=await p.evaluate(async()=>{const src=window.GQ_SFX.data.files.sfx_board_correct;const a=new Audio(src);a.volume=.01;await a.play().catch(()=>{});await new Promise(r=>setTimeout(r,300));
  const on=window.GQ_SFX.ducked();a.pause();return{bus:!!a.__gqBus,on}});ok(r.bus&&r.on,'host clips route through the Voice bus and duck the music')}

/* 4. think music counts down: rapid list, bar 7 at T-5 s, final chord at zero, then time's up */
{await p.click('#startBtn');await p.waitForTimeout(300);if(await p.$('#confirmNewBtn'))await p.click('#confirmNewBtn').catch(()=>{});
 if(await p.isVisible('#iov.on'))await p.click('#introGo');await p.waitForTimeout(800);
 await p.evaluate(()=>{const S=window.__poly.S;S.phase='roll';S.q=null;window.__poly.ask({c:0,seal:false,types:['list'],d:'mix',quiet:true})});await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>window.__music.playing==='think'),'think loop while the host reads');
 if(await p.$('#goBtn')){await p.click('#goBtn');}
 await p.waitForFunction(()=>window.__poly.S.q&&window.__poly.S.q.tgo,null,{timeout:8000}).catch(()=>{});
 await p.evaluate(()=>{window.__poly.S.q.timer=8});await p.waitForTimeout(1500);
 ok(await p.evaluate(()=>window.__music.timedThink()),'timed think cue started on "Go!"');
 await p.evaluate(()=>window.GQ_SFX.log.length=0);
 await p.waitForFunction(()=>window.GQ_SFX.log.includes('timeup'),null,{timeout:12000}).catch(()=>{});
 const r=await p.evaluate(()=>({c:window.GQ_SFX.ctx().currentTime,z:window.GQ_SFX.chordAt()}));
 ok(r.z>0&&Math.abs(r.c-r.z)<.25,'final chord lands at zero (chord '+r.z.toFixed(2)+', clock hit zero at '+r.c.toFixed(2)+')');
 await p.waitForTimeout(300)}
/* lock-in fades the think music */
{await p.evaluate(()=>{const S=window.__poly.S;S.phase='roll';S.q=null;window.__poly.ask({c:0,seal:false,types:['mc'],d:'mix',quiet:true})});await p.waitForTimeout(1500);
 const was=await p.evaluate(()=>window.__music.playing);await p.evaluate(()=>window.GQ_SFX.play('lock'));await p.waitForTimeout(200);
 ok(was==='think'&&await p.evaluate(()=>window.__music.playing===null),'think music steps out on lock-in')}
await p.close();

/* 5. Quick-Fire module via __SOUND__ */
{const src=fs.readFileSync(root+'/build/build.py','utf8');const a=src.indexOf('def sound_block'),e=src.indexOf('\nhtml=open(',a);
 const code='import os,sys\nD=sys.argv[1]\ndef S(f): return os.path.join(D,f)\n'+src.slice(a,e)+'\nsys.stdout.write(sound_block("quickfire"))';
 const blk=cp.execFileSync('python3',['-c',code,root+'/build'],{maxBuffer:64<<20}).toString();
 const tmp=path.join(os.tmpdir(),'gq-r6-qf.html');fs.writeFileSync(tmp,'<!doctype html><html><body><div id="cap"></div>'+blk+'</body></html>');
 const q=await page('file://'+tmp);
 const r=await q.evaluate(async()=>{const E=window.GQ_SFX,out={};out.names=['lobby-join','think-start','all-in','reveal','scoreboard','drumroll','podium','applause-win'].map(n=>[n,E.has(n)&&E.layers(n).every(f=>E.data.files[f])]);
  out.variants=E.thinkVariants();out.seen=[];for(let i=0;i<3;i++){out.seen.push(E.think(0));await new Promise(r=>setTimeout(r,250))}E.stopThink(0);
  E.play('lobby-join');out.lobby=E.lobby(true);await new Promise(r=>setTimeout(r,300));E.lobby(false);
  const t0=E.ctx().currentTime;E.play('think-start',{secs:10});await new Promise(r=>setTimeout(r,1500));out.thinking=E.thinking();out.chord=E.chordAt();out.t0=t0;
  E.play('all-in');await new Promise(r=>setTimeout(r,100));out.after=E.thinking();return out});
 ok(r.names.every(x=>x[1]),'Quick-Fire cues all present: '+r.names.filter(x=>!x[1]).map(x=>x[0]).join(','));
 ok(r.variants.length>=3&&new Set(r.seen).size===3,'three think cues rotate ('+r.seen.join(',')+')');
 ok(r.thinking&&!r.after,'think-start starts the countdown cue, all-in stops it');
 ok(r.lobby===true,'lobby loop available');
 await q.close();fs.unlinkSync(tmp)}

/* 6. phones stay silent */
for(const f of ['phone.html','quickfire-phone.html']){const t=fs.existsSync(root+'/dist/'+f)?fs.readFileSync(root+'/dist/'+f,'utf8'):'';ok(t&&!/GQ_SFX|audio\/mpeg|new (window\.)?AudioContext|new Audio\(/.test(t),f+' has no audio')}

ok(!errs.length,'no page errors '+errs.slice(0,3).join(' | '));
await b.close();
if(fails.length){console.log('FAILED '+fails.length+': '+fails.join(' ; '));process.exit(1)}console.log('R6-SOUND OK')})().catch(e=>{console.log('FAILED crashed '+e.message);process.exit(1)});
