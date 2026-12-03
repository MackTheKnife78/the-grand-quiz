/* ===== ART layer (art.js + "ART" section of fx.css) =====
   Original procedural vector art, all inline SVG (no remote images), crisp at any DPI:
   - stage backdrop: light wall + curtains + spotlight cones (fixed, behind everything)
   - marquee title with chasing bulbs (header + setup card), one shared <symbol> per bulb via <use>
   - Host emblem (mic + bow tie) for the caption bar
   - gold "jackpot" chase on seal wins, spotlight sweep on question entrance
   Motion is CSS transform/opacity only; honours body.fx-calm / body.fx-off and reduced motion.
   Never throws. */
(()=>{const safe=fn=>function(...a){try{return fn.apply(this,a)}catch(e){}};
try{
const NS='http://www.w3.org/2000/svg',$=id=>document.getElementById(id);
const RM=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches||document.body.classList.contains('fx-off')||document.body.classList.contains('fx-calm')}catch(e){return false}};
const CAT=['#1b8ac2','#df3f78','#c88a07','#8752cf','#24944f','#e8701d'];

/* ---------- shared symbols ---------- */
const DEFS=`<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
<radialGradient id="art-bulbG" cx="40%" cy="35%" r="65%"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#fff3c4"/><stop offset=".8" stop-color="#ffc83a"/><stop offset="1" stop-color="#c67c00"/></radialGradient>
<radialGradient id="art-haloG"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".9"/><stop offset="1" stop-color="#ffc83a" stop-opacity="0"/></radialGradient>
<symbol id="art-bulb" viewBox="-10 -10 20 20" overflow="visible"><circle r="9.5" fill="url(#art-haloG)" class="art-halo"/><circle r="4.6" fill="#3a2410"/><circle r="3.9" fill="url(#art-bulbG)"/><circle cx="-1.3" cy="-1.4" r="1.1" fill="#fff"/></symbol>
<linearGradient id="art-goldG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2b8"/><stop offset=".45" stop-color="#ffc83a"/><stop offset=".55" stop-color="#d99200"/><stop offset="1" stop-color="#ffdf7a"/></linearGradient>
<linearGradient id="art-panelG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b1556"/><stop offset="1" stop-color="#160a26"/></linearGradient>
<linearGradient id="art-textG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#fff4d6"/><stop offset=".52" stop-color="#ffd76a"/><stop offset="1" stop-color="#ffb21a"/></linearGradient>
<symbol id="art-emblem" viewBox="0 0 48 48">
 <circle cx="24" cy="24" r="23" fill="url(#art-goldG)"/><circle cx="24" cy="24" r="19.5" fill="#24102f"/>
 <g fill="#ffc83a">${Array.from({length:12},(_,i)=>{const a=i*Math.PI/6;return `<circle cx="${(24+Math.cos(a)*21.2).toFixed(2)}" cy="${(24+Math.sin(a)*21.2).toFixed(2)}" r="1.1" fill="#fff6d8"/>`}).join('')}</g>
 <rect x="19" y="8.5" width="10" height="17" rx="5" fill="url(#art-goldG)" stroke="#5a3a00" stroke-width="1"/>
 <path d="M19.6 14h8.8M19.6 17.5h8.8M19.6 21h8.8" stroke="#8a5a00" stroke-width="1" opacity=".7"/>
 <path d="M15.5 21.5a8.5 8.5 0 0 0 17 0" fill="none" stroke="#ffc83a" stroke-width="2.2" stroke-linecap="round"/>
 <path d="M24 30v3.4" stroke="#ffc83a" stroke-width="2.2"/>
 <path d="M14.5 34.2l7.6 3.2-7.6 3.4zM33.5 34.2l-7.6 3.2 7.6 3.4z" fill="#ff3d7f" stroke="#7a0f36" stroke-width=".8" stroke-linejoin="round"/>
 <rect x="21.6" y="35.4" width="4.8" height="4.2" rx="1.2" fill="#ff6a9a" stroke="#7a0f36" stroke-width=".8"/>
</symbol>
</defs></svg>`;
document.body.insertAdjacentHTML('afterbegin',DEFS);

/* ---------- stage backdrop ---------- */
const W=1600,H=900;
const wall=(()=>{let s='';const cols=22,rows=9,cw=W/cols,rh=440/rows;for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const g=(c+r)%4,col=CAT[(c*3+r)%6];s+=`<rect class="art-w${g}" x="${(c*cw+3).toFixed(1)}" y="${(r*rh+3).toFixed(1)}" width="${(cw-6).toFixed(1)}" height="${(rh-6).toFixed(1)}" rx="5" fill="${col}"/>`}return s})();
const folds=(x0,w,dir)=>{let s='';const n=7;for(let i=0;i<n;i++){const x=x0+i*w/n;s+=`<path d="M${x.toFixed(1)} 0 Q${(x+w/n/2).toFixed(1)} 450 ${(x+dir*14).toFixed(1)} 900 L${(x+w/n+dir*14).toFixed(1)} 900 Q${(x+w/n/2).toFixed(1)} 450 ${(x+w/n).toFixed(1)} 0Z" fill="url(#art-curtG)"/>`}return s};
/* Each moving part is its own full-screen <svg> layer, and the animation runs on that outer element.
   Animating opacity/transform on an outer layer is done by the GPU compositor; animating ~300 shapes inside
   one big SVG (the old way) forced a style recalc + full repaint of the backdrop on every frame. */
const VB=`viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"`;
const L=(cls,inner)=>`<svg class="art-l${cls?' '+cls:''}" ${VB}>${inner}</svg>`;
const wallG=g=>{let s='';const cols=22,rows=9,cw=W/cols,rh=440/rows;for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){if((c+r)%4!==g)continue;const col=CAT[(c*3+r)%6];s+=`<rect x="${(c*cw+3).toFixed(1)}" y="${(r*rh+3).toFixed(1)}" width="${(cw-6).toFixed(1)}" height="${(rh-6).toFixed(1)}" rx="5" fill="${col}"/>`}return `<g transform="translate(0 40)" fill-opacity=".55">${s}</g>`};
const bulbRow=k=>Array.from({length:33},(_,i)=>i%3!==k?'':`<use href="#art-bulb" x="${(i*50).toFixed(0)}" y="14" width="20" height="20" transform="translate(-10 -10)"/>`).join('');
const STAGE=`<div id="art-stage" aria-hidden="true">
${L('',`<defs>
<linearGradient id="art-bgG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#170a2a"/><stop offset=".55" stop-color="#2a0f3d"/><stop offset="1" stop-color="#0d0618"/></linearGradient>
<linearGradient id="art-curtG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4a0a26"/><stop offset=".45" stop-color="#b3174e"/><stop offset=".6" stop-color="#d8366a"/><stop offset="1" stop-color="#3d0820"/></linearGradient>
<linearGradient id="art-coneG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d8" stop-opacity=".55"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></linearGradient>
<radialGradient id="art-floorG" cx="50%" cy="100%" r="60%"><stop offset="0" stop-color="#ff3d7f" stop-opacity=".45"/><stop offset=".5" stop-color="#8752cf" stop-opacity=".2"/><stop offset="1" stop-color="#8752cf" stop-opacity="0"/></radialGradient>
<linearGradient id="art-wallFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#170a2a" stop-opacity="0"/><stop offset="1" stop-color="#170a2a" stop-opacity=".95"/></linearGradient>
</defs><rect width="${W}" height="${H}" fill="url(#art-bgG)"/>`)}
${[0,1,2,3].map(g=>L('art-wall art-w'+g,wallG(g))).join('')}
${L('',`<rect y="40" width="${W}" height="440" fill="url(#art-wallFade)"/><rect y="610" width="${W}" height="290" fill="url(#art-floorG)"/>
<g stroke="#ffc83a" stroke-opacity=".18" stroke-width="2" fill="none">${Array.from({length:13},(_,i)=>`<path d="M800 620 L${-400+i*200} 900"/>`).join('')}<path d="M0 700H1600M0 780H1600"/></g>`)}
${L('art-cone art-cone1','<polygon points="300,-20 330,-20 640,900 -20,900" fill="url(#art-coneG)"/>')}
${L('art-cone art-cone2','<polygon points="1270,-20 1300,-20 1620,900 960,900" fill="url(#art-coneG)"/>')}
${L('art-cone art-cone3','<polygon points="790,-20 810,-20 1050,900 550,900" fill="url(#art-coneG)" opacity=".6"/>')}
${L('',`<g>${folds(-30,190,-1)}</g><g>${folds(1440,190,1)}</g><path d="M0 0H1600V46Q1400 84 1200 50Q1000 84 800 50Q600 84 400 50Q200 84 0 46Z" fill="url(#art-curtG)"/>`)}
${[0,1,2].map(k=>L('art-b art-b'+k,bulbRow(k))).join('')}
</div>`;
document.body.insertAdjacentHTML('afterbegin',STAGE);document.body.classList.add('art-on');

/* ---------- marquee ---------- */
const marquee=(text,w,h,cls)=>{const r=26,pad=13,bulbs=[[],[],[]];
  /* bulbs evenly around a rounded rect perimeter */
  const x0=pad,y0=pad,x1=w-pad,y1=h-pad,rr=r-6,sw=x1-x0-2*rr,sh=y1-y0-2*rr,arc=Math.PI*rr/2,per=2*sw+2*sh+4*arc,n=Math.max(12,Math.round(per/26/3)*3),step=per/n;
  const at=d=>{const segs=[[sw,t=>[x0+rr+t,y0]],[arc,t=>{const a=-Math.PI/2+t/rr;return[x1-rr+Math.cos(a)*rr,y0+rr+Math.sin(a)*rr]}],[sh,t=>[x1,y0+rr+t]],[arc,t=>{const a=t/rr;return[x1-rr+Math.cos(a)*rr,y1-rr+Math.sin(a)*rr]}],
    [sw,t=>[x1-rr-t,y1]],[arc,t=>{const a=Math.PI/2+t/rr;return[x0+rr+Math.cos(a)*rr,y1-rr+Math.sin(a)*rr]}],[sh,t=>[x0,y1-rr-t]],[arc,t=>{const a=Math.PI+t/rr;return[x0+rr+Math.cos(a)*rr,y0+rr+Math.sin(a)*rr]}]];
    for(const[l,f]of segs){if(d<=l)return f(d);d-=l}return[x0+rr,y0]};
  for(let i=0;i<n;i++){const[x,y]=at(i*step);(bulbs[i%3]=bulbs[i%3]||[]).push(`<use href="#art-bulb" x="${(x-11).toFixed(1)}" y="${(y-11).toFixed(1)}" width="22" height="22"/>`)}
  /* panel + text are static; each bulb phase and the glint are separate overlays animated by the compositor */
  const vb=`viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false"`;
  const box=document.createElement('span');if(cls)box.className=cls;box.setAttribute('aria-hidden','true');
  box.innerHTML=`<svg class="art-mbase" ${vb}>
  <rect x="2" y="2" width="${w-4}" height="${h-4}" rx="${r}" fill="url(#art-panelG)" stroke="url(#art-goldG)" stroke-width="4"/>
  <rect x="${pad*2}" y="${pad*2}" width="${w-pad*4}" height="${h-pad*4}" rx="${r-12}" fill="none" stroke="#ffc83a" stroke-opacity=".45" stroke-width="1.5"/>
  <g class="art-mtext"><text x="${w/2}" y="${h/2+2}" text-anchor="middle" dominant-baseline="central" font-weight="700" font-size="${h*.42}" textLength="${w-pad*7}" lengthAdjust="spacingAndGlyphs" fill="#7a1240" transform="translate(0 4)">${text}</text>
  <text x="${w/2}" y="${h/2+2}" text-anchor="middle" dominant-baseline="central" font-weight="700" font-size="${h*.42}" textLength="${w-pad*7}" lengthAdjust="spacingAndGlyphs" fill="url(#art-textG)" stroke="#5b2bb0" stroke-width="1.2" paint-order="stroke">${text}</text></g>
</svg>${bulbs.map((b,k)=>`<svg class="art-mo art-b art-b${k}" ${vb} overflow="visible">${b.join('')}</svg>`).join('')}<span class="art-gclip" style="border-radius:${(r/w*100).toFixed(2)}%/${(r/h*100).toFixed(2)}%"><svg class="art-mo art-glint" ${vb}><path d="M0 0h40l-30 ${h}h-40z" fill="#fff"/></svg></span>`;
  return box};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const h1=document.querySelector('header.top h1');let title='The Grand Quiz';
if(h1){const t=h1.firstChild;if(t&&t.nodeType===3){title=t.textContent.trim()||title;const sp=document.createElement('span');sp.className='art-sr';sp.textContent=t.textContent;h1.replaceChild(sp,t)}
  else if(t&&t.classList&&t.classList.contains('art-sr'))title=t.textContent.trim()||title;
  const m=marquee(esc(title),560,120,'art-marq art-marq-h');h1.insertBefore(m,h1.querySelector('small'));h1.classList.add('art-h1')}
const card=document.querySelector('#sov .card.setup');
if(card&&!card.querySelector('.art-marq')){const m=marquee(esc(title),640,140,'art-marq art-marq-s');card.insertBefore(m,card.firstChild)}

/* ---------- Host emblem ---------- */
const host=document.querySelector('#cap .host');
if(host){host.innerHTML='<svg class="art-emblem" viewBox="0 0 48 48" aria-hidden="true"><use href="#art-emblem"/></svg>';host.classList.add('art-host')}

/* ---------- moments ---------- */
let goldT=0;
const gold=safe(()=>{if(document.body.classList.contains('fx-off'))return;const b=document.body.classList;b.remove('art-gold');void document.body.offsetWidth;b.add('art-gold');clearTimeout(goldT);goldT=setTimeout(()=>b.remove('art-gold'),RM()?1200:3200)});
/* seal: gold chase lands after the stamp (0ms) and the thud (550ms) so the three beats don't pile up */
document.addEventListener('gq:seal',()=>setTimeout(gold,RM()?0:1000));document.addEventListener('gq:win',gold);
/* spotlight sweep when the question overlay opens */
const qov=$('qov');
if(qov){const spot=document.createElement('div');spot.className='art-spot';spot.setAttribute('aria-hidden','true');qov.appendChild(spot);let was=false;
  new MutationObserver(safe(()=>{const on=qov.classList.contains('on');if(on&&!was&&!RM()){spot.classList.remove('go');void spot.offsetWidth;spot.classList.add('go')}was=on})).observe(qov,{attributes:true,attributeFilter:['class']})}
/* the seal celebration also flashes the backdrop wall: done in CSS via body.art-gold */
/* lights down: while a question is open the stage dims and holds still (body.gq-qopen, CSS in fx.css "lights down");
   on the reveal the lights come back with a short chase, or the full gold chase for a right answer */
let chaseT=0;const bc=document.body.classList;
const lightsUp=safe(ok=>{bc.remove('gq-qopen');if(document.body.classList.contains('fx-off'))return;
  if(ok)return gold();if(RM())return;bc.remove('art-chase');void document.body.offsetWidth;bc.add('art-chase');clearTimeout(chaseT);chaseT=setTimeout(()=>bc.remove('art-chase'),1300)});
document.addEventListener('gq:question',safe(()=>{bc.remove('art-chase','art-gold');bc.add('gq-qopen')}));
document.addEventListener('gq:undo',safe(()=>{if(qov&&qov.classList.contains('on'))bc.add('gq-qopen')}));
document.addEventListener('gq:answer',safe(e=>lightsUp(!!(e.detail&&(e.detail.correct||e.detail.stolen)))));
if(qov)new MutationObserver(safe(()=>{if(!qov.classList.contains('on'))bc.remove('gq-qopen')})).observe(qov,{attributes:true,attributeFilter:['class']});
/* frame-rate watchdog: a few seconds after start, sample ~2 s of frames; if this screen runs under ~30 fps
   (slow laptop, big TV on a weak GPU), pause the backdrop's motion (body.art-lite). Checked at most 3 times, only while the tab is visible. */
let lite=false,checks=0;
const probe=safe(()=>{if(lite||checks>=3||document.hidden||RM())return;checks++;const ft=[];let last=0;
  const f=t=>{if(last)ft.push(t-last);last=t;if(ft.length<120&&!document.hidden)requestAnimationFrame(f);else if(ft.length>=60){ft.sort((a,b)=>a-b);const med=ft[ft.length>>1];
    if(med>33){lite=true;document.body.classList.add('art-lite');document.dispatchEvent(new CustomEvent('gq:artlite',{detail:{median:Math.round(med)}}))}}};
  requestAnimationFrame(f)});
if(!window.GQ_NO_ART_LITE){setTimeout(probe,1500);setTimeout(probe,15000);setTimeout(probe,45000)}
window.__art={gold,marquee,get lite(){return lite}};
}catch(e){}})();
