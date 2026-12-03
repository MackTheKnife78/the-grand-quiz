/* ===== FX layer: drives animation/particles from DOM observation + optional gq:* events.
   Never throws (every entry point is wrapped), never touches game state. ===== */
(()=>{
const noop=()=>{};
const safe=fn=>function(...a){try{return fn.apply(this,a)}catch(e){/* fx must never break the game */}};
try{
const RMQ=window.matchMedia?matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
/* fx settings (own key; never touches the game's settings) */
const FXK='grandquiz-fx';
const NM=window.GQ_NAMES; /* host name and prize words, set in game.js (HOST_NAME, PRIZE) */
const SET=Object.assign({mode:'full',vol:.8,cb:false},(()=>{try{return JSON.parse(localStorage.getItem(FXK)||'{}')||{}}catch(e){return{}}})());
const saveSet=()=>{try{localStorage.setItem(FXK,JSON.stringify(SET))}catch(e){}};
const rm=()=>!!RMQ.matches||SET.mode!=='full';
const CAT=[{col:'#1b8ac2',name:'Places',ic:'globe'},{col:'#df3f78',name:'Screen & Sound',ic:'play'},{col:'#c88a07',name:'History',ic:'glass'},{col:'#8752cf',name:'Arts & Letters',ic:'quill'},{col:'#24944f',name:'Science & Nature',ic:'atom'},{col:'#e8701d',name:'Sports & Games',ic:'ball'}];
const RAINBOW=CAT.map(c=>c.col);
const GOLD='#ffc83a';
const $=id=>document.getElementById(id);
const S=()=>{try{return window.__poly&&window.__poly.S}catch(e){return null}};
const last={};let EV=false,EVI=false,cardK=null;const gate=(k,ms=900)=>{const n=performance.now();if(last[k]&&n-last[k]<ms)return false;last[k]=n;return true};
const restart=(el,cls)=>{if(!el)return;el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls)};
const later=(fn,ms)=>setTimeout(safe(fn),ms);
const catIdx=c=>{if(typeof c==='number')return c;const i=CAT.findIndex(x=>x.name===c||x.name[0]===c);return i<0?null:i};
const player=p=>{const s=S();if(p==null)return s?s.players[s.turn]:null;if(typeof p==='number')return s&&s.players[p]||null;if(typeof p==='string')return s&&s.players.find(x=>x.name===p)||{name:p,col:'#ff3d7f'};return p};
const center=el=>{const r=el.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2,r]};

/* ---------- sound: recorded effects played BY NAME through the shared engine (build/sound.js) ----------
   The engine owns the one AudioContext, the Effects bus, the volume plan and the ducking under the host; here we only
   decide which effect a moment gets. Nothing is synthesized and nothing is guessed from pitch. The game's
   "Sound effects: Off" setting and the gear's Effects volume are applied by the engine. */
const SND=()=>window.GQ_SFX||null;
let QCTX=null;
const sfxOn=()=>{try{const f=JSON.parse(localStorage.getItem('grandquiz-v1-set')||'null');return !f||!('sfx' in f)||!!f.sfx}catch(e){return true}};
const AUDIO={log:(SND()&&SND().log)||[],ok:!!SND()};
const setVol=safe(()=>{const E=SND();if(E)E.setEffectsVol(+SET.vol||0)});
const ensure=()=>{const E=SND();if(!E)return null;const a=E.ctx();if(a&&a.state!=='running')E.resume();return a};
AUDIO.state=()=>{const E=SND();return E?E.state():'none'};AUDIO.wake=()=>{const E=SND();if(E)E.wake()};AUDIO.ctx=()=>{const E=SND();return E?E.ctx():null};
/* fx moment -> engine name (the engine maps names to the recorded files) */
const CUE={dice:'dice',hop:'hop',clock:'clock',sting:'sting',right:'right',wrong:'wrong',seal:'seal',steal:'steal',stolen:'stolen',streak:'streak',
  win:'win',drumroll:'board-drumroll',timeup:'timeup',lock:'lock',coin:'coin',call:'call',award:'award',vote:'vote',reveal:'table-reveal'};
const cue=safe((name,arg,delay=0)=>{const go=safe(()=>{const E=SND();if(!E){AUDIO.log.push(name);return}E.play(CUE[name]||name,arg,{log:name})});delay?later(go,delay*1000):go()});
/* small unlogged touches under the animations */
const AU={whoosh:safe(()=>{const E=SND();if(E)E.play('whoosh')}),thud:safe(()=>{const E=SND();if(E)E.play('thud')}),
  pop:safe(()=>{const E=SND();if(E)E.play('pop')}),clack:safe(()=>{const E=SND();if(E)E.play('clack')})};
setVol();
/* next player's turn: a quiet harp pickup (not on resume) */
document.addEventListener('gq:turn',safe(e=>{const d=e&&e.detail;if(d&&d.resumed)return;if(gate('sturn',2500))cue('turn')}));

/* ---------- particle canvas (single canvas, capped, sleeps when idle) ---------- */
const cv=document.createElement('canvas');cv.id='fx-canvas';cv.setAttribute('aria-hidden','true');document.body.appendChild(cv);
const ctx=cv.getContext('2d');let W=0,H=0,DPR=1;
let LOD=0;/* reserved: fixed at 0 (the QL governor below handles slow machines) */
const size=safe(()=>{W=innerWidth;H=innerHeight;/* cap backing store to ~2.1M px (1080p) so a 4K/retina TV does not clear and blend 8M px per frame */const d=Math.max(.5,Math.min(2,window.devicePixelRatio||1,Math.sqrt(2.1e6/Math.max(1,W*H)),LOD>=2?1:9));cv.width=Math.round(W*d);cv.height=Math.round(H*d);DPR=d;ctx.setTransform(d,0,0,d,0,0)});
size();addEventListener('resize',size);
const P=[];const MAX=450;let raf=0,lt=0;
/* frame-time governor: QL (1..0.35) scales every burst; drops when the rolling frame time is slow (old laptop / 4K TV), recovers when smooth */
let QL=1,ema=16.7,gf=0;
const scaleN=n=>SET.mode==='off'?0:Math.max(1,Math.round((rm()?n*.15:n)*QL));
let inTick=false;
function add(p){if(document.hidden)return;if(P.length>=MAX){if(inTick)return;P.splice(0,P.length-MAX+1)}P.push(Object.assign({vx:0,vy:0,g:0,drag:.99,rot:Math.random()*6.28,vr:0,s:4,life:1,fade:.4,k:'dot'},p,{max:p.life||1}));if(!raf){lt=performance.now();raf=requestAnimationFrame(tick)}}
function star(x,y,r){ctx.beginPath();for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,rr=i%2?r*.45:r;ctx.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr)}ctx.closePath();ctx.fill()}
const tick=safe(function(t){
  const raw=t-lt;if(raw>0&&raw<120&&P.length>40){ema=ema*.9+raw*.1;if(++gf%12===0){if(ema>26)QL=Math.max(.35,QL-.12);else if(ema<19)QL=Math.min(1,QL+.06)}}
  const dt=Math.min(.04,raw/1000||.016);lt=t;inTick=true;ctx.clearRect(0,0,W,H);
  /* pass 1: move, drop dead ones in place (no splice), draw the normal-blend kinds (confetti, rockets).
     pass 2: draw all glowing kinds (dots, stars) under one 'lighter' blend. Switching the blend mode per
     particle made the canvas flush hundreds of times a frame. */
  const n0=P.length;let w=0;const dead=[];ctx.globalCompositeOperation='source-over';
  for(let i=0;i<n0;i++){const p=P[i];p.life-=dt;
    if(p.life<=0){if(p.onDie)dead.push(p);continue}
    const dr=Math.pow(p.drag,dt*60);p.vx*=dr;p.vy=p.vy*dr+p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.rot+=p.vr*dt;P[w++]=p;
    if(p.k==='conf'){ctx.globalAlpha=Math.min(1,p.life/p.fade);ctx.fillStyle=p.c;const cs=Math.cos(p.rot),sn=Math.sin(p.rot),sy=Math.cos(p.rot*2.3);ctx.setTransform(cs*DPR,sn*DPR,-sn*sy*DPR,cs*sy*DPR,p.x*DPR,p.y*DPR);ctx.fillRect(-p.s/2,-p.s/3,p.s,p.s*.66)}
    else if(p.k==='rocket'){ctx.setTransform(DPR,0,0,DPR,0,0);ctx.globalAlpha=Math.min(1,p.life/p.fade);ctx.fillStyle=p.c;ctx.beginPath();ctx.arc(p.x,p.y,2.5,0,6.283);ctx.fill()}}
  /* particles added during this frame (rocket trails) were pushed after n0: keep them */
  for(let i=n0;i<P.length;i++)P[w++]=P[i];P.length=w;
  ctx.setTransform(DPR,0,0,DPR,0,0);ctx.globalCompositeOperation='lighter';
  for(let i=0;i<w;i++){const p=P[i];if(p.k==='conf'||p.k==='rocket')continue;const a=Math.min(1,p.life/p.fade);ctx.globalAlpha=a;ctx.fillStyle=p.c;
    if(p.k==='star')star(p.x,p.y,p.s*(.5+.5*a));else{ctx.beginPath();ctx.arc(p.x,p.y,Math.max(.3,p.s*(p.shrink?a:1)),0,6.283);ctx.fill()}}
  ctx.globalCompositeOperation='source-over';
  /* rocket trails: spawned after drawing so the arrays above stay stable */
  for(let i=0;i<w;i++){const p=P[i];if(p.k==='rocket'&&Math.random()<.7)add({k:'dot',x:p.x,y:p.y,vx:(Math.random()-.5)*30,vy:20,c:'#ffd98a',s:1.6,life:.35,fade:.35})}
  for(const p of dead)safe(p.onDie)(p);
  ctx.globalAlpha=1;inTick=false;
  if(P.length)raf=requestAnimationFrame(tick);else{raf=0;ctx.clearRect(0,0,W,H)}
});
const pick=a=>a[Math.floor(Math.random()*a.length)];
const FX={
  confetti:safe((x,y,cols,n=80,spread=1)=>{for(let i=0;i<scaleN(n);i++){const a=-Math.PI/2+(Math.random()-.5)*2.2*spread,v=280+Math.random()*420;
    add({k:'conf',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:620,drag:.965,vr:(Math.random()-.5)*14,s:7+Math.random()*7,c:pick(cols),life:1.6+Math.random()*1.2,fade:.6})}}),
  sparks:safe((x,y,cols,n=30,sp=240)=>{for(let i=0;i<scaleN(n);i++){const a=Math.random()*6.283,v=sp*(.3+Math.random()*.9);
    add({k:Math.random()<.35?'star':'dot',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:120,drag:.93,s:2+Math.random()*3.5,c:pick(cols),life:.5+Math.random()*.6,fade:.5,shrink:1})}}),
  ring:safe((r,cols,n=24)=>{const cx=r.left+r.width/2,cy=r.top+r.height/2;for(let i=0;i<scaleN(n);i++){const a=i/n*6.283,v=110+Math.random()*60;
    add({k:'dot',x:cx+Math.cos(a)*r.width*.4,y:cy+Math.sin(a)*r.height*.4,vx:Math.cos(a)*v,vy:Math.sin(a)*v,drag:.9,s:2.5,c:pick(cols),life:.55,fade:.5,shrink:1})}}),
  rocket:safe((cols)=>{if(SET.mode==='off')return;const x=W*(.15+Math.random()*.7),ty=H*(.12+Math.random()*.3),y=H+10,tm=.9+Math.random()*.3;
    add({k:'rocket',x,y,vx:(Math.random()-.5)*60,vy:-(y-ty)/tm-260*tm/2,g:260,drag:1,c:'#fff3c4',life:tm,fade:.01,onDie:p=>{AU.pop();const c=pick(cols),c2=pick(cols);
      for(let i=0;i<scaleN(70);i++){const a=Math.random()*6.283,v=60+Math.random()*260;add({k:i%5?'dot':'star',x:p.x,y:p.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:110,drag:.95,s:2+Math.random()*2.5,c:i%3?c:c2,life:1+Math.random()*.8,fade:.7,shrink:1})}}})})
};

/* ---------- DOM fixtures ---------- */
const mk=(id,html)=>{let e=$(id);if(!e){e=document.createElement('div');e.id=id;e.setAttribute('aria-hidden','true');e.innerHTML=html;document.body.appendChild(e)}return e};
const banner=mk('fx-banner','<div class="bn"><small></small><span></span></div>');
const toastEl=mk('fx-toast','');
const sealEl=mk('fx-seal','<div class="rays"></div><div class="badge"><svg aria-hidden="true"><use href="#star"/></svg></div><div class="lbl"><small></small><span></span></div>');
let banT=0,toastT=0,sealT=0;

const cardIn=safe(k=>{const card=$('qcard');if(!card||k===cardK)return false;cardK=k;restart(card,'fx-in');later(()=>card.classList.remove('fx-in'),600);return true});
const showBanner=safe((pl,sub)=>{if(!pl||!gate('banner',1200))return;if($('wov')&&$('wov').classList.contains('on'))return;
  banner.style.setProperty('--pc',pl.col||'#ff3d7f');banner.querySelector('small').textContent=sub||'UP NEXT';banner.querySelector('span').textContent=`${pl.name}'s turn`;
  restart(banner,'go');clearTimeout(banT);banT=later(()=>banner.classList.remove('go'),rm()?1000:1250);if(!rm())AU.whoosh()});
/* toasts queue (one at a time) so a +1 token never wipes a wager/streak message that is still on screen */
const TQ=[];let tBusy=false;
const nextToast=safe(()=>{const t=TQ.shift();if(!t){tBusy=false;return}tBusy=true;toastEl.textContent=t[0];toastEl.style.background=t[1]||'';restart(toastEl,'go');clearTimeout(toastT);
  /* after 1.25s hand over if someone is waiting, otherwise let the full 1.8s animation finish */
  toastT=later(()=>{if(TQ.length){toastEl.classList.remove('go');nextToast()}else toastT=later(()=>{toastEl.classList.remove('go');nextToast()},600)},1250)});
const toast=safe((txt,bg)=>{if(TQ.some(t=>t[0]===txt)||(tBusy&&toastEl.textContent===txt))return;if(TQ.length>=3)TQ.shift();TQ.push([txt,bg]);if(!tBusy)nextToast()});
/* big moments (streak / steal): game-show slam word, flash and camera punch. Overlay only (pointer-events none), never delays the turn;
   waits for the seal stamp if one is on screen so the two never stack. */
const momentEl=mk('fx-moment','<div class="fl"></div><div class="mw"><small></small><b></b></div>');
let momT=0;
const moment=safe((word,sub,col,o={})=>{let tries=0;const run=safe(()=>{if(sealEl.classList.contains('go')&&++tries<14){later(run,250);return}
  momentEl.style.setProperty('--mc',col||GOLD);momentEl.classList.toggle('hot',!!o.hot);momentEl.querySelector('small').textContent=sub||'';momentEl.querySelector('b').textContent=word;
  restart(momentEl,'go');clearTimeout(momT);momT=later(()=>momentEl.classList.remove('go'),rm()?1000:1300);
  if(!rm()&&o.punch){restart(document.body,'fx-punch');later(()=>document.body.classList.remove('fx-punch'),500)}
  const cx=W/2,cy=H*.3;if(o.cue)cue(o.cue);
  FX.sparks(cx,cy,o.cols||[col,GOLD,'#fff'],o.n||30,o.sp||360);if(o.conf)FX.confetti(cx,cy+40,[col,GOLD,'#fff'],o.conf,1.3)});later(run,o.wait||60)});
const streakMoment=safe((name,n,col)=>{const w=n>=5?'UNSTOPPABLE!':n>=4?'ON FIRE!':'HAT TRICK!';
  moment(w,`${name?String(name).toUpperCase()+' - ':''}${n} IN A ROW`,'#ff7a1a',{hot:1,punch:1,n:24+n*8,sp:300+n*30,cols:['#ff7a1a','#ffb703','#fff3c4'],conf:n>=4?Math.min(80,n*18):0})});
const stealMoment=safe((name,col,stolen)=>moment(stolen?'STOLEN!':'STEAL CHANCE!',name||'',col||'#8752cf',{punch:stolen,n:stolen?36:20,sp:300,wait:stolen?60:380,conf:stolen?40:0}));
const sealCelebrate=safe((pl,c)=>{c=catIdx(c);if(c==null||!gate('seal',1500))return;const cat=CAT[c];
  /* staging: 0ms stamp -> 550ms thud/shake/confetti -> ~1000ms gold light chase (art.js). Tell music to dip. */
  try{document.dispatchEvent(new CustomEvent('gq:fxbusy',{detail:{ms:2400,why:'seal'}}))}catch(e){}
  sealEl.style.setProperty('--c',cat.col);sealEl.querySelector('use').setAttribute('href','#'+cat.ic);
  sealEl.querySelector('small').textContent=(pl&&pl.name?pl.name.toUpperCase()+' WINS THE':NM.ONE+' WON');sealEl.querySelector('.lbl span').textContent=cat.name+' '+NM.one;
  restart(sealEl,'go');clearTimeout(sealT);sealT=later(()=>sealEl.classList.remove('go'),2200);
  later(()=>{if(!rm()){AU.thud();restart(document.body,'fx-thud')}const cx=W/2,cy=H*.45;FX.sparks(cx,cy,[cat.col,GOLD,'#fff'],60,420);FX.confetti(cx,cy,[cat.col,GOLD,'#fff',cat.col],90,1.3)},rm()?0:550);
  later(()=>document.body.classList.remove('fx-thud'),1100)});
const correctFx=safe(c=>{if(!gate('ans',700))return;const card=$('qcard');c=catIdx(c);const col=c!=null?CAT[c].col:(card&&getComputedStyle(card).getPropertyValue('--c').trim())||GOLD;
  restart(card,'fx-good');const el=(card&&(card.querySelector('.opt.right')||card.querySelector('.verdict')))||card;
  if(el){const[x,y,r]=center(el);FX.confetti(x,r.top,[col,GOLD,'#fff','#ff3d7f'],70,.9);FX.sparks(x,y,[col,GOLD,'#fff'],26,300)}});
const wrongFx=safe(()=>{if(!gate('ans',700))return;const card=$('qcard');if(!card)return;card.classList.add('fx-bad');if(!rm())restart(card,'fx-shake')});
const landFx=safe(i=>{if(!gate('land',700))return;const t=document.querySelector(`.tile[data-i="${i}"]`);if(!t)return;restart(t,'fx-land');later(()=>t.classList.remove('fx-land'),850);
  const c=getComputedStyle(t).getPropertyValue('--c').trim();const cols=c&&c[0]==='#'?[c,'#fff',GOLD]:RAINBOW;FX.ring(t.getBoundingClientRect(),cols,22);FX.sparks(...center(t).slice(0,2),cols,14,200)});
const rollNum=safe(v=>{const d=$('die');if(!d||!v||!gate('rollfx',700))return;if(!rm())restart(d,'fx-settle');AU.clack();const n=document.createElement('span');n.className='fx-rollnum';n.textContent=v;d.appendChild(n);later(()=>n.remove(),1150);
  const[x,y]=center(d);FX.sparks(x,y,[GOLD,'#fff','#ff3d7f'],18,220)});
let fwT=null;
const fireworks=safe(()=>{if(!gate('win',3000))return;clearInterval(fwT);const card=document.querySelector('#wov .card');
  if(card){const[x,,r]=center(card);FX.confetti(x,r.top+20,[...RAINBOW,GOLD,'#fff'],140,1.4)}
  if(rm())return;let n=0;fwT=setInterval(safe(()=>{if(!$('wov')||!$('wov').classList.contains('on')||++n>16){clearInterval(fwT);return}FX.rocket([...RAINBOW,GOLD,'#fff']);if(n%2)FX.rocket([...RAINBOW,GOLD])}),520)});

/* ---------- state diffing over DOM mutations (works without any gq: events) ---------- */
let prev=null;
const snap=s=>({phase:s.phase,turn:s.turn,roll:s.roll,pos:s.players.map(p=>p.pos),seals:s.players.map(p=>p.seals.slice()),streak:s.players.map(p=>p.streak||0),
  qi:s.q?s.q.i:null,qdone:s.q?!!s.q.done:false,qok:s.q?!!(s.q.ok||s.q.stole):false,qstole:s.q?!!s.q.stole:false,qtried:s.q?s.q.tried.length:0,stealer:s.q?s.q.stealer:null,np:s.players.length,qc:s.q?s.q.c:null});
const decorate=safe(s=>{
  const rows=document.querySelectorAll('#players .pl');
  rows.forEach((row,i)=>{const p=s.players[i];if(!p)return;row.style.setProperty('--pc',p.col);
    const st=p.streak||0,b=row.querySelector('b');if(!b)return;let f=b.querySelector('.fx-flame');
    if(st>=2){if(!f){f=document.createElement('span');f.dataset.fx=1;f.className='fx-flame';f.title='Streak';b.appendChild(f)}f.classList.toggle('big',st>=4);const h='<i></i>x'+st;if(f.innerHTML!==h)f.innerHTML=h}else if(f)f.remove()});
  const card=$('qcard');if(card&&s.q)card.classList.toggle('fx-hc',!!s.q.hc);
  if(SET.cb)cbDecorate(s);
});
const pawnEl=(s,i)=>{const pos=s.players[i].pos,t=document.querySelector(`.tile[data-i="${pos}"] .pawns`);if(!t)return null;let k=0;for(let j=0;j<i;j++)if(s.players[j].pos===pos)k++;return t.children[k]||null};
const check=safe(()=>{
  const s=S();if(!s||!s.players){prev=null;return}
  decorate(s);
  const n=snap(s),o=prev;prev=n;if(!o||o.np!==n.np)return;
  // roll settled
  if(!EV&&o.phase==='roll'&&n.phase==='choose'&&n.roll)rollNum(n.roll);
  // stepping pawn
  n.pos.forEach((p,i)=>{if(p!==o.pos[i]){const el=pawnEl(s,i);if(el&&!rm())el.classList.add('fx-hop');const t=document.querySelector(`.tile[data-i="${p}"]`);if(t&&n.phase==='moving'){const[x,y]=center(t);FX.sparks(x,y,[s.players[i].col,'#fff'],6,120)}}});
  if(!EV&&o.phase==='moving'&&n.phase!=='moving')landFx(n.pos[n.turn]);
  // question entrance
  if(n.qi!=null&&n.qi!==o.qi){const card=$('qcard');if(card){cardIn('q'+n.qi);card.classList.add('fx-fresh');card.classList.remove('fx-bad','fx-good','fx-shake');later(()=>card.classList.remove('fx-fresh'),900);
    const ov=$('qov');if(ov&&n.qc!=null)ov.style.setProperty('--fx-c',CAT[n.qc].col)}}
  if((n.phase==='level'||n.phase==='wager')&&o.phase!==n.phase)cardIn(n.phase+':'+n.turn+':'+n.pos[n.turn]+':'+performance.now());
  // wrong pick that opened a steal
  if(n.qi===o.qi&&n.qtried>o.qtried&&!n.qdone&&!rm())restart($('qcard'),'fx-shake');
  if(n.stealer!=null&&o.stealer==null&&n.qi===o.qi){const st=s.players[n.stealer];if(st&&gate('steal',1500))stealMoment(st.name,st.col,false)}
  // answer resolved
  if(!EV&&n.qi===o.qi&&n.qdone&&!o.qdone){if(n.qok)correctFx(n.qc);else wrongFx()}
  // seals
  n.seals.forEach((arr,i)=>arr.forEach((v,c)=>{if(v&&!o.seals[i][c]){if(!EV)sealCelebrate(s.players[i],c);const sl=document.querySelectorAll('#players .pl')[i];const e=sl&&sl.querySelectorAll('.sl')[c];if(e&&!rm())later(()=>restart(e,'fx-new'),400)}}));
  // streaks
  n.streak.forEach((v,i)=>{if(!EV&&v>=3&&v>o.streak[i]&&gate('streak',1500)){streakMoment(s.players[i].name,v);const f=document.querySelectorAll('#players .pl')[i];const fl=f&&f.querySelector('.fx-flame');if(fl)restart(fl,'pop')}});
  // turn change
  /* turn banner: driven by gq:turn only */
});

/* timer urgency poll (cheap; only reads state) */
setInterval(safe(()=>{const s=S(),tb=document.querySelector('#qcard .timer');if(!tb)return;const q=s&&s.q;tb.classList.toggle('fx-urgent',!!(q&&q.timer>0&&q.timer<=5&&!q.shown))}),250);

const mo=new MutationObserver(check);
const watch=safe(()=>{
  ['board','hub','players','qcard'].forEach(id=>{const e=$(id);if(e)mo.observe(e,{childList:true,subtree:id!=='qcard'})});
  ['qov','wov','sov'].forEach(id=>{const e=$(id);if(e)mo.observe(e,{attributes:true,attributeFilter:['class']})});
  const w=$('wov');if(w)new MutationObserver(safe(()=>{if(w.classList.contains('on'))fireworks();else{clearInterval(fwT)}})).observe(w,{attributes:true,attributeFilter:['class']});
  // first game start: welcome banner when setup closes
  const so=null;if(so)new MutationObserver(safe(()=>{if(!so.classList.contains('on')){const s=S();if(s&&s.players&&s.phase==='roll')later(()=>showBanner(s.players[s.turn],"LET'S PLAY"),250)}})).observe(so,{attributes:true,attributeFilter:['class']});
});
watch();check();

/* ---------- optional engine events ---------- */
const on=(n,fn)=>document.addEventListener(n,safe(e=>{if(n!=='gq:fxbusy')EV=true;fn(e.detail||{})}));
on('gq:roll',d=>rollNum(d.value));
on('gq:land',d=>{if(d.pos!=null)landFx(d.pos)}); /* ring when the pawn arrives, not at departure */
on('gq:question',d=>{QCTX={cat:d.cat,hc:!!d.hc,final:!!d.final};if(d.final&&gate('sfinal',3000))cue('drumroll',1.2,.1);const card=$('qcard'),s=S();if(card){cardIn('q'+(s&&s.q?s.q.i:performance.now()));if(d.type==='hc'||d.hc)card.classList.add('fx-hc')}});
on('gq:answer',d=>{if(d.pending){if(!rm())restart($('qcard'),'fx-shake');return}(d.correct||d.stolen)?correctFx(d.cat):wrongFx()});
on('gq:seal',d=>sealCelebrate(player(d.player),d.cat));
on('gq:streak',d=>{if((d.n||0)>=3&&gate('sstreak',1500))cue('streak');if((d.n||0)>=3&&gate('streak',1500)){const p=player(d.player);streakMoment(p&&p.name,d.n)}});
on('gq:steal',d=>{if(d.failed||d.stage==='failed')return;const p=player(d.player),nm=p&&p.name?p.name:'';const bg=p&&p.col?`linear-gradient(90deg,${p.col},#5b2bb0)`:'';
  if(d.stage==='stolen'){if(gate('sstolen',1200))cue('stolen',0,.3)}else if(gate('ssteal',1200))cue('steal',0,.45);
  if(d.stage==='stolen'){last.steal=performance.now();stealMoment(nm||'a rival',p&&p.col,true)}else if(gate('steal',1500))stealMoment(nm,p&&p.col,false)});
on('gq:token',d=>{cue('coin',0,.5);const p=player(d.player);if(gate('token',1200))later(()=>toast(`${p&&p.name?p.name+': ':''}+1 lifeline token`,'linear-gradient(90deg,#c88a07,#ffc83a)'),d.why==='hard'?0:600)});
on('gq:wager',d=>{if(d.stage==='won'&&gate('wager',1500))later(()=>toast('Wager won!','linear-gradient(90deg,#24944f,#ffc83a)'),300)});
on('gq:turn',d=>showBanner(player(d.player)));
on('gq:win',()=>fireworks());
on('gq:round',d=>{if(d.name)moment(String(d.name).toUpperCase()+'!',d.round===3?'ONE '+NM.ONE+' FROM VICTORY':'',GOLD,{punch:d.round===3,n:30,sp:320,wait:400})});


/* ---------- colour-blind helper: icons on empty seal slots, initials on pawns ---------- */
const initials=safe(names=>{const out=names.map(n=>(String(n||'?').trim()[0]||'?').toUpperCase());return out.map((x,i)=>out.filter(y=>y===x).length>1?String(names[i]||'?').trim().slice(0,2).replace(/^./,c=>c.toUpperCase()):x)});
const cbDecorate=safe(s=>{
  document.querySelectorAll('#players .pl, #win .seals').forEach(row=>row.querySelectorAll('.sl').forEach((sl,j)=>{const c=CAT[j%6];if(!sl.classList.contains('got')&&!sl.querySelector('svg'))sl.insertAdjacentHTML('beforeend',`<svg class="ic fx-cbi" aria-hidden="true"><use href="#${c.ic}"/></svg>`)}));
  const ini=initials(s.players.map(p=>p.name))||[];s.players.forEach((p,i)=>{const el=pawnEl(s,i);if(el&&el.dataset.n!==ini[i])el.dataset.n=ini[i]});
});

/* ---------- settings gear ---------- */
const applySet=safe(()=>{const b=document.body.classList;b.toggle('fx-calm',SET.mode==='calm');b.toggle('fx-off',SET.mode==='off');b.toggle('fx-cb',!!SET.cb);setVol();
  if(SET.mode==='off'){P.length=0;clearInterval(fwT)}const s=S();if(s&&s.players&&SET.cb)cbDecorate(s);
  if(!SET.cb)document.querySelectorAll('.fx-cbi').forEach(e=>e.remove())});
const gear=document.createElement('div');gear.id='fx-gear';
gear.innerHTML=`<button type="button" class="fx-gbtn" aria-expanded="false" aria-controls="fx-gpanel" title="Effects and sound settings"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1L15 3.5h-4L10.7 6a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1c.5.4 1.1.8 1.7 1l.3 2.5h4l.3-2.5c.6-.2 1.2-.6 1.7-1l2.4 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg><span class="fx-sr">Effects and sound settings</span></button>
<div class="fx-gpanel" id="fx-gpanel" role="dialog" aria-label="Effects and sound settings" hidden>
  <h3>Show effects</h3>
  <div class="fx-seg" role="radiogroup" aria-label="Effects intensity">${[['full','Full'],['calm','Calm'],['off','Off']].map(([v,l])=>`<button type="button" role="radio" data-fxmode="${v}">${l}</button>`).join('')}</div>
  <h3 style="margin-top:12px">Sound</h3>
  <div class="fx-snd" id="fx-snd-host"><label class="fx-chk"><input type="checkbox" id="fx-host"> <span>Host voice<small>The host reads questions and answers aloud (M key)</small></span></label>
  <label class="fx-row" for="fx-hvol"><span>Host volume</span><output id="fx-hvolo"></output></label><input type="range" id="fx-hvol" min="0" max="100" step="5"></div>
  <div class="fx-snd" id="fx-snd-music"></div>
  <div class="fx-snd" id="fx-snd-sfx"><label class="fx-chk"><input type="checkbox" id="fx-sfx"> <span>Sound effects<small>Dice, answers, ${NM.many} and fanfares</small></span></label>
  <label class="fx-row" for="fx-vol"><span>Effects volume</span><output id="fx-volo"></output></label>
  <input type="range" id="fx-vol" min="0" max="100" step="5">
  <button type="button" class="fx-test" id="fx-test">Play a test sound</button></div>
  <label class="fx-chk"><input type="checkbox" id="fx-dlg"> <span>Dialogue boost<small>Lifts the host and pulls the music and effects further back while he talks. For noisy rooms and young players</small></span></label>
  <label class="fx-chk"><input type="checkbox" id="fx-big"> <span>Large text<small>Bigger questions, answers and host captions, for reading from the sofa</small></span></label>
  <label class="fx-chk"><input type="checkbox" id="fx-cb"> <span>Colour-blind helper<small>Adds subject icons and patterns where colour carries meaning</small></span></label>
  <h3 style="margin-top:12px">Flagged questions <span id="fx-flagn"></span></h3>
  <p class="fx-note" id="fx-flagnone">None yet. Press "Doesn't look right?" on an answer to note a question that seems wrong.</p>
  <ul class="fx-flags" id="fx-flags"></ul>
  <div class="fx-flagbtns"><button type="button" class="fx-test" id="fx-flagcopy">Copy list</button> <button type="button" class="fx-test" id="fx-flagclear">Clear</button></div>
</div>`;
document.body.appendChild(gear);
const gbtn=gear.querySelector('.fx-gbtn'),gpanel=gear.querySelector('.fx-gpanel');
const syncGear=safe(()=>{gear.querySelectorAll('[data-fxmode]').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.fxmode===SET.mode)));
  const v=Math.round((+SET.vol||0)*100);gear.querySelector('#fx-vol').value=v;gear.querySelector('#fx-volo').textContent=v+'%';gear.querySelector('#fx-cb').checked=!!SET.cb;{const bt=gear.querySelector('#fx-big');if(bt)bt.checked=!!(window.__poly&&window.__poly.bigText);}
  const G=window.__poly||{},so=sfxOn(),hc=gear.querySelector('#fx-host'),hr=gear.querySelector('#fx-hvol'),hv=Math.round((G.hostVol==null?1:G.hostVol)*100);
  {const dl=gear.querySelector('#fx-dlg'),E=SND();dl.checked=!!(E&&E.boost());dl.disabled=!E}gear.querySelector('#fx-sfx').checked=so;gear.querySelector('#fx-vol').disabled=!so;hc.checked=G.hostOn!==false;hr.value=hv;hr.disabled=!hc.checked;gear.querySelector('#fx-hvolo').textContent=hv+'%';syncFlags()});
const flagList=()=>{try{const a=JSON.parse(localStorage.getItem('grandquiz-flags')||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}};
const flagText=a=>a.map(f=>`${f.id}\t${new Date(f.t).toISOString().slice(0,16).replace('T',' ')}\t${f.verdict||''}\t${f.q||''}`).join('\n');
const syncFlags=safe(()=>{const a=flagList(),ul=gear.querySelector('#fx-flags');gear.querySelector('#fx-flagn').textContent=a.length?`(${a.length})`:'';gear.querySelector('#fx-flagnone').hidden=!!a.length;
  gear.querySelector('.fx-flagbtns').hidden=!a.length;ul.textContent='';a.forEach(f=>{const li=document.createElement('li');li.textContent=`${f.q||f.id}${f.verdict?' ('+f.verdict+')':''}`;li.title=f.id;ul.appendChild(li)})});
const openGear=safe(o=>{gpanel.hidden=!o;gbtn.setAttribute('aria-expanded',String(!!o));gear.classList.toggle('open',!!o);if(o){syncGear();const b=gear.querySelector('[aria-checked="true"]');if(b)b.focus()}});
gbtn.addEventListener('click',safe(e=>{e.stopPropagation();openGear(gpanel.hidden)}));
gear.addEventListener('click',safe(e=>{const m=e.target.closest('[data-fxmode]');if(m){SET.mode=m.dataset.fxmode;saveSet();applySet();syncGear()}
  if(e.target.closest('#fx-test')){ensure();later(()=>cue('right'),60)}}));
gear.querySelector('#fx-vol').addEventListener('input',safe(e=>{SET.vol=(+e.target.value||0)/100;saveSet();setVol();syncGear()}));
gear.querySelector('#fx-vol').addEventListener('change',safe(()=>cue('coin')));
gear.querySelector('#fx-dlg').addEventListener('change',safe(e=>{const E=SND();if(E)E.setBoost(e.target.checked);syncGear()}));
gear.querySelector('#fx-big').addEventListener('change',safe(e=>{if(window.__poly&&window.__poly.setText)window.__poly.setText(e.target.checked)}));
gear.querySelector('#fx-sfx').addEventListener('change',safe(e=>{const G=window.__poly;if(G&&G.setSfx)G.setSfx(e.target.checked);const E=SND();if(E)E.refresh();syncGear()}));
gear.querySelector('#fx-host').addEventListener('change',safe(e=>{const G=window.__poly;if(G&&G.setHost)G.setHost(e.target.checked);syncGear()}));
gear.querySelector('#fx-hvol').addEventListener('input',safe(e=>{const G=window.__poly;if(G&&G.setHostVol)G.setHostVol((+e.target.value||0)/100);syncGear()}));
gear.querySelector('#fx-flagcopy').addEventListener('click',safe(()=>{const t=flagText(flagList()),b=gear.querySelector('#fx-flagcopy');const ok=()=>{b.textContent='Copied';later(()=>{b.textContent='Copy list'},1500)};
  const fb=()=>{const ta=document.createElement('textarea');ta.value=t;gear.appendChild(ta);ta.select();try{document.execCommand('copy');ok()}catch(e){}ta.remove()};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(ok,fb);else fb()}));
gear.querySelector('#fx-flagclear').addEventListener('click',safe(()=>{const G=window.__poly;if(G&&G.clearFlags)G.clearFlags();else localStorage.removeItem('grandquiz-flags');syncGear()}));
['gq:settings','gq:flag'].forEach(n=>document.addEventListener(n,safe(()=>{if(!gpanel.hidden)syncGear()})));
gear.querySelector('#fx-cb').addEventListener('change',safe(e=>{SET.cb=!!e.target.checked;saveSet();applySet()}));
/* keep gear keys away from the game's shortcuts (digits pick answers, Space skips the host) */
gear.addEventListener('keydown',safe(e=>{if(e.key==='Escape'){openGear(false);gbtn.focus()}else if(e.key.startsWith('Arrow')&&e.target.closest('.fx-seg')){const bs=[...gear.querySelectorAll('[data-fxmode]')],i=bs.indexOf(e.target),d=e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1;const n=bs[(i+d+bs.length)%bs.length];if(n){n.click();n.focus()}e.preventDefault()}e.stopPropagation()}));
gear.addEventListener('keyup',e=>e.stopPropagation());
document.addEventListener('pointerdown',safe(e=>{if(!gpanel.hidden&&!gear.contains(e.target))openGear(false)}),true);
applySet();syncGear();

/* ---------- new screens: roll call (gq:intro), ask the table (gq:table), awards (gq:awards) ----------
   Works by event OR by spotting the screen in the DOM. Explicit hooks the game can add:
   data-fx="intro|table|awards" on the screen root, data-fx-item on each row/card, data-fx-bar on vote bars.
   Fallback heuristics: common ids/classes, or the topmost open overlay that isn't setup/question/winner. */
const SCREENS={intro:'[data-fx="intro"],#iov,#intro,#rollcall,#rollCall,#roll-call,.rollcall,.roll-call',
  awards:'[data-fx="awards"],#aov,#awards,#awardsOv,.awards',
  table:'[data-fx="table"],.tchart,#tov,#table,#askTable,#ask-table,.ask-table,.table-vote,.tvote'};
const vis=el=>{if(!el||!el.isConnected)return false;const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).visibility!=='hidden'};
const findScreen=safe((k,fallback)=>{const list=[...document.querySelectorAll(SCREENS[k])].filter(vis);if(list.length)return list[0];if(!fallback)return null;
  if(k==='table'&&vis($('qcard')))return $('qcard');return [...document.querySelectorAll('.ov.on')].filter(o=>!['qov','sov','wov'].includes(o.id)&&vis(o)).pop()||null});
const SKIP=/^(svg|use|path|i|b|small|kbd|br|span|input|label|option)$/i;
const itemsOf=root=>{if(!root)return[];const ex=root.querySelectorAll('[data-fx-item],.rcp,.aw,.tbar');if(ex.length)return[...ex];let best=[],bn=1;
  root.querySelectorAll('*').forEach(e=>{if(SKIP.test(e.tagName)||e.closest('#fx-gear'))return;const kids=[...e.children].filter(c=>!SKIP.test(c.tagName));if(kids.length>bn&&kids.length<=14){bn=kids.length;best=kids}});return best};
const barsOf=root=>{if(!root)return[];const ex=root.querySelectorAll('[data-fx-bar],.tb>i');if(ex.length)return[...ex];
  return[...root.querySelectorAll('[class*="bar"] > *, .bar, [class*="vote"] i, [style*="width:"], [style*="width: "]')].filter(e=>/%/.test(e.style.width||'')&&!e.closest('.timer'))};
const shell=root=>root?(root.classList.contains('ov')?root.querySelector('.card')||root:root):null;
const stagger=(items,cls,step)=>items.forEach((e,i)=>{e.style.setProperty('--fx-i',i);e.style.setProperty('--fx-step',step+'s');restart(e,cls)});
const screenIn=safe((k,d={})=>{
  const root=findScreen(k,true);if(!root)return false;const sh=shell(root);
  if(k==='intro'){
    if(gate('scr-intro',1500)){restart(sh,'fx-show-in');root.classList.add('fx-scr-intro');const it=itemsOf(sh);stagger(it,'fx-roll',.28);
      it.forEach((e,i)=>later(()=>{const[x,y]=center(e);FX.sparks(x,y,[GOLD,'#fff',...RAINBOW],12,180)},350+i*280));cue('call',0);later(()=>cue('call',4),140)}
    if(d.player!=null){const it=itemsOf(sh),e=it[d.player];if(e){it.forEach(x=>x.classList.remove('fx-called'));restart(e,'fx-called');cue('call',d.player);const[x,y]=center(e);FX.sparks(x,y,[GOLD,'#fff'],18,220)}}
  }else if(k==='awards'){
    if(!gate('scr-awards',2500))return true;restart(sh,'fx-show-in');root.classList.add('fx-scr-awards');const it=itemsOf(sh);const step=rm()?.15:.5,lead=rm()?0:2.3;
    it.forEach((e,i)=>{e.style.setProperty('--fx-lead',lead+'s');later(()=>{if(!e.isConnected)return;cue('award',i);const[x,y,r]=center(e);FX.confetti(x,r.top,[...RAINBOW,GOLD,'#fff'],40,.8);FX.sparks(x,y,[GOLD,'#fff'],18,260)},(lead+i*step)*1000+200)});
    stagger(it,'fx-award',step);
    later(()=>{if(!sh.isConnected)return;cue('reveal');const[x,,r]=center(sh);FX.confetti(x,r.top,[...RAINBOW,GOLD,'#fff'],90,1.2)},(lead+it.length*step)*1000+400);
  }else if(k==='table'){
    const st=String(d.stage||d.phase||'').toLowerCase(),bars=barsOf(sh);
    if(/reveal|result|done|end|winner/.test(st)||d.reveal||d.result!=null||d.winner!=null){
      if(!gate('scr-table-rev',1500))return true;bars.forEach(b=>{b.classList.remove('fx-bar-win');b.classList.toggle('fx-bar-wait',!rm())});const dr=rm()?0:.9;if(dr)cue('drumroll',dr);restart(sh,'fx-table-tense');
      later(()=>{sh.classList.remove('fx-table-tense');bars.forEach(b=>b.classList.remove('fx-bar-wait'));cue('reveal');stagger(bars,'fx-bar',.08);let top=null,w=-1;bars.forEach(b=>{const v=parseFloat(b.style.getPropertyValue('--w'))||parseFloat(b.style.width)||b.getBoundingClientRect().width;if(v>w){w=v;top=b}});
        const row=top&&(top.closest('[data-fx-item]')||top.parentElement);if(top){top.classList.add('fx-bar-win');if(row)restart(row,'fx-row-win');const pr=(top.parentElement||top).getBoundingClientRect(),x=pr.left+pr.width*Math.min(1,(parseFloat(top.style.getPropertyValue('--w'))||100)/100),y=pr.top+pr.height/2;FX.sparks(x,y,[GOLD,'#fff',...RAINBOW],40,320);FX.confetti(x,y,[...RAINBOW,GOLD],50,.8)}},dr*1000);
    }else if(/vote|cast|pick/.test(st)){cue('vote');stagger(bars,'fx-bar',0);}
    else if(gate('scr-table',1500)){if(sh.id!=='qcard'){restart(sh,'fx-show-in');stagger(bars,'fx-bar',.08)}root.classList.add('fx-scr-table');cue('call',2);later(()=>cue('call',4),120);later(()=>cue('call',6),240)}
  }
  return true});
on('gq:intro',d=>{EVI=true;later(()=>screenIn('intro',d),30)});
on('gq:awards',d=>later(()=>screenIn('awards',d),30));
on('gq:table',d=>later(()=>screenIn('table',d),30));
/* DOM-spotting fallback: a cheap visibility poll, transitions only */
const seen={};
let rcOn=-1;
setInterval(safe(()=>{const hl=[...document.querySelectorAll('#intro .rcp')].findIndex(e=>e.classList.contains('on'));if(hl!==rcOn){rcOn=hl;if(hl>=0){const e=document.querySelectorAll('#intro .rcp')[hl];if(!EVI)cue('call',hl);const[x,y]=center(e);FX.sparks(x,y,[GOLD,'#fff',e.style.getPropertyValue('--pc')||GOLD],16,200)}}
  for(const k of ['intro','awards']){const v=!!findScreen(k,false);if(v&&!seen[k])screenIn(k,{});seen[k]=v}}),400);

window.__fx=Object.assign({},FX,{banner:showBanner,toast,seal:sealCelebrate,correct:correctFx,wrong:wrongFx,land:landFx,roll:rollNum,fireworks,count:()=>P.length,moment,quality:()=>QL,canvasPx:()=>cv.width*cv.height,sfx:CUE,play:cue,audio:AUDIO,settings:SET,applySettings:applySet,screen:screenIn,openSettings:()=>openGear(true)});
}catch(e){/* fx init failed: game continues without effects */}
})();
