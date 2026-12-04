/* ---------- Phone play (host side) ----------
   Active only when the game is served by the local phone server (tools/server.ps1 on Windows, tools/phone-server.js elsewhere),
   i.e. opened at http://localhost:<port>/. Opened as a file or on claude.ai this does nothing and makes no network calls.
   Every ~250 ms it publishes a small snapshot of what is on screen (players, question, the buttons that can be pressed and who
   may press them) and collects taps from phones. A phone tap is carried out by clicking the same button on this screen, so the
   rules stay in one place (game.js) and the laptop and phones can be mixed freely. */
(()=>{
const LOCAL=location.protocol==='http:'&&/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
if(!LOCAL)return;
const G=()=>window.__poly&&window.__poly.S;
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const txt=el=>el?el.textContent.replace(/\s+/g,' ').trim():'';
const CLAIMK='grandquiz-phones';
let claims={};try{claims=JSON.parse(localStorage.getItem(CLAIMK)||'{}')||{}}catch(e){claims={}}
const saveClaims=()=>{try{localStorage.setItem(CLAIMK,JSON.stringify(claims))}catch(e){}};
let info=null,ver=Date.now()%1e9,lastJson='',lastPost=0,seen={},votes={},online=false,joinShown=false,autoLock=null;
const on=id=>{const e=$(id);return !!(e&&e.classList.contains('on'))};
/* one host tab at a time: if the game is open in two tabs (e.g. the server was started twice), both would talk to the phones
   and steal each other's taps, so phones flicker between the game and "Game paused". Tabs agree over a BroadcastChannel:
   the tab that already runs the game keeps the phones; any other tab shows a cover with "Use this tab". */
const HL=(()=>{let bc=null;try{bc=new BroadcastChannel('grandquiz-host')}catch(e){}
  if(!bc)return {lead:()=>true};
  const id=Math.random().toString(36).slice(2);let lead=false,ts=0,ov=null;
  const show=v=>{if(v&&!ov){ov=document.createElement('div');ov.id='gqTabLock';
      ov.style.cssText='position:fixed;inset:0;z-index:2147483000;background:rgba(12,8,34,.94);color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;font:600 20px system-ui,sans-serif';
      ov.innerHTML='<div style="max-width:560px"><div style="font-size:28px;font-weight:800;margin-bottom:10px">The Grand Quiz is already open in another tab</div><p style="opacity:.85;margin:0 0 18px">The phones are connected to that tab. Switch back to it, or close it and use this one.</p><button type="button" style="font:800 20px system-ui,sans-serif;padding:14px 28px;border:0;border-radius:14px;background:#ffcc33;color:#1a1033;cursor:pointer">Use this tab instead</button></div>';
      ov.querySelector('button').addEventListener('click',claim);document.body.appendChild(ov)}
    if(ov)ov.hidden=!v};
  function claim(){lead=true;ts=Date.now();show(false);bc.postMessage({t:'claim',id,ts})}
  bc.onmessage=e=>{const m=e.data||{};if(m.id===id)return;
    if(m.t==='who'){if(lead)bc.postMessage({t:'here',id,ts});return}
    if(m.t==='here'){lead=false;show(true);return}
    if(m.t==='claim'){if(!lead||m.ts>ts||(m.ts===ts&&m.id>id)){lead=false;show(true)}else bc.postMessage({t:'here',id,ts});return}
    if(m.t==='bye'&&!lead)setTimeout(()=>{if(!lead)bc.postMessage({t:'who',id})},Math.random()*300)};
  addEventListener('pagehide',()=>{if(lead)bc.postMessage({t:'bye',id})});
  bc.postMessage({t:'who',id});setTimeout(()=>{if(!ov||ov.hidden)claim()},450);
  return {lead:()=>lead,claim}})();
window.__hostLock=HL;

/* who may press a button: turn = player whose turn it is, ans = player answering now (a stealer during a steal),
   others = everyone but the turn player, all = anyone */
const RULES=[
  ['#rollBtn','turn','roll'],['[data-go]','turn','move'],
  ['#qcard [data-o]','ans','answer'],['#qcard #clueBtn','ans','clue'],
  ['#qcard [data-lv]','turn','level'],['#qcard [data-wg]','turn','wager'],['#qcard [data-op]','others','oppick'],
  ['#qcard [data-tv]','others','vote'],['#qcard #tableDone','turn','tabledone'],
  ['#qcard #l50','turn','life'],['#qcard #lswap','turn','life'],['#qcard #ltable','turn','life'],
  ['#qcard #goBtn','turn','go'],['#qcard #showBtn','turn','show'],['#qcard [data-judge]','turn','judge'],['#qcard #lockBtn','turn','lock'],
  ['#qcard #contBtn','all','cont'],['#intro #introGo','all','intro']];
const keyOf=el=>el.dataset.o!=null?'o'+el.dataset.o:el.dataset.go!=null?'go'+el.dataset.go:el.dataset.lv!=null?'lv'+el.dataset.lv:el.dataset.wg!=null?'wg'+el.dataset.wg:
  el.dataset.op!=null?'op'+el.dataset.op:el.dataset.tv!=null?'tv'+el.dataset.tv:el.dataset.judge!=null?'jd'+el.dataset.judge:'#'+el.id;
const selOf=k=>{const m=/^(o|go|lv|wg|op|tv|jd)(\d+)$/.exec(k);if(!m)return /^#[A-Za-z0-9]+$/.test(k)?k:null;
  return `[data-${{o:'o',go:'go',lv:'lv',wg:'wg',op:'op',tv:'tv',jd:'judge'}[m[1]]}="${m[2]}"]`};

function actsNow(S){
  const out=[];const qOn=on('qov'),iOn=on('iov');
  for(const [sel,who,kind] of RULES){
    if(sel.startsWith('#qcard')&&!qOn)continue;if(sel.startsWith('#intro')&&!iOn)continue;
    if((sel==='#rollBtn'||sel==='[data-go]')&&(qOn||on('sov')||on('wov')||iOn))continue;
    document.querySelectorAll(sel).forEach(el=>{if(el.disabled||el.closest('[hidden]'))return;
      const kbd=el.querySelector('kbd'),sm=el.querySelector('small:not(.who)');let label=txt(el.querySelector('.otx'))||'';
      if(!label){const c=el.cloneNode(true);c.querySelectorAll('kbd,small,.tcount,.mark').forEach(x=>x.remove());label=txt(c)}
      const a={k:keyOf(el),who,kind,label};if(kbd)a.key=txt(kbd);if(sm)a.sub=txt(sm);
      if(kind==='move'){const sw=el.querySelector('.sw');if(sw)a.col=sw.style.getPropertyValue('--c')}
      if(kind==='oppick'){a.col=el.style.getPropertyValue('--c')}
      if(el.classList.contains('lockin'))a.lock=1;
      out.push(a)})}
  return out}

/* display names (the retheme exposes window.GQ_NAMES; the game still calls Badges "seals" internally) */
const names=()=>{const n=window.GQ_NAMES||{};return {host:n.host||'Jackpot Jack',one:n.one||'Badge',many:n.many||'Badges'}};
/* subject name as shown in the card header, without the icon, difficulty glyph or tag line */
const subjOf=c=>{const h=c&&c.querySelector('.qh');if(!h)return '';const k=h.cloneNode(true);k.querySelectorAll('.heat,.tag,svg').forEach(x=>x.remove());return txt(k)};
/* context of the screen a phone tapped on: a tap is carried out only if the screen is still the same one
   (stops a stale or doubled tap from landing on the next question) */
function ctxNow(){const S=G();if(!S||!S.players)return '';const q=S.q;
  return [S.phase,S.turn,on('qov')?1:0,on('iov')?1:0,q&&S.phase==='question'?[q.id||q.i,q.stealer,q.done?1:0,q.shown?1:0,q.clue,q.table?(q.table.open?'o':'c'):'',(q.gone||[]).length,(q.tried||[]).length].join('.'):''].join('|')}

function snapshot(){
  const S=G();
  const base={app:'grandquiz',info:info&&info.url,setup:on('sov'),over:on('wov'),names:names()};
  if(!S||!S.players||!S.set){return {...base,game:0}}
  const P=S.players,sc=p=>p.seals.filter(Boolean).length,q=S.q,ans=q&&q.stealer!=null?q.stealer:S.turn;
  const snap={...base,game:1,phase:S.phase,turn:S.turn,ans:S.phase==='question'?ans:S.turn,target:S.set.target,msg:S.msg||'',ctx:ctxNow(),
    players:P.map((p,i)=>({n:p.name,col:p.col,s:sc(p),tok:p.tok||0,kid:p.kid?1:0,dev:claims[p.name]||null})),
    intro:on('iov'),acts:actsNow(S)};
  if(on('qov')){const c=$('qcard'),tag=txt(c.querySelector('.qh .tag'));
    /* only what is on the laptop screen right now: never the answer before the reveal */
    snap.card={col:c.style.getPropertyValue('--c'),subj:subjOf(c),q:txt(c.querySelector('.qt')),
      clues:[...c.querySelectorAll('.clues li')].map(txt),
      verdict:txt(c.querySelector('.verdict')),ans:txt(c.querySelector('.ans')),fact:txt(c.querySelector('.fact')).replace(/^Did you know\?\s*/,''),done:!!(q&&q.done&&S.phase==='question')};
    snap.card.head=[snap.card.subj,tag].filter(Boolean).join(' · ');
    if(S.phase!=='question'){snap.card.kind=S.phase;snap.card.tag=tag;
      if(S.phase==='wager'||S.phase==='oppick')snap.card.badge='final'}
    if(q&&S.phase==='question'){const Q=window.__poly.Q[q.i],tp=P[S.turn];snap.card.kind='question';snap.card.type=Q.t;snap.card.id=q.id||String(q.i);
      const heat=c.querySelector('.qh .heat');snap.card.lvl=(heat&&(heat.getAttribute('aria-label')||'').replace(/^Difficulty:\s*/i,''))||({1:'Easy',2:'Medium',3:'Hard'})[Q.d]||'';
      if(q.hc)snap.card.hc=1;if(q.wager)snap.card.wager=1;
      if(q.seal)snap.card.badge=tp.seals[q.c]?'won':sc(tp)===S.set.target-1?'final':'live';
      if(q.stealer!=null)snap.card.stealer=q.stealer;
      if(q.table&&q.table.open){const tot=q.table.v.reduce((x,y)=>x+y,0);snap.card.table={votes:tot,of:P.length-1}}
      if(Q.t==='closest'&&!q.done){snap.guess={unit:Q.w&&Q.w[0]||'',have:P.map((_,j)=>q.guesses[j]?1:0)}}
      if(Q.t==='list'&&!q.shown)snap.card.list={secs:q.timer||0,max:q.tmax||0,running:!!q.tgo};
      if(q.done)snap.card.ok=q.ok?1:q.stole?2:0;
      /* closest number after the reveal: everyone's guesses, as listed on the laptop */
      if(Q.t==='closest'&&q.done)snap.card.guesses=[...c.querySelectorAll('.guess > span')].map(e=>{const d=e.querySelector('.dot');return {t:txt(e),col:d?d.style.getPropertyValue('--pc'):'',w:e.classList.contains('win')?1:0}});
      if(q.table&&q.table.open)snap.voted=(votes[q.id||q.i]||[])}}
  if(on('wov')){const w=$('win');snap.win={title:txt(w.querySelector('.big'))}}
  return snap}

function seatOf(dev){const S=G();if(!S||!S.players)return -1;return S.players.findIndex(p=>claims[p.name]===dev)}
function allowed(a,seat,S){
  if(seat<0)return false;const q=S.q,ans=S.phase==='question'&&q&&q.stealer!=null?q.stealer:S.turn;
  return a.who==='all'||(a.who==='turn'&&seat===S.turn)||(a.who==='ans'&&seat===ans)||(a.who==='others'&&seat!==S.turn)}

function handle(m){
  const S=G();if(!m||typeof m!=='object'||typeof m.dev!=='string')return;
  if(m.k==='claim'){if(!S||!S.players)return;const p=S.players[+m.seat];if(!p)return;
    const cur=claims[p.name];if(cur&&cur!==m.dev&&!m.force)return;
    for(const n in claims)if(claims[n]===m.dev)delete claims[n];claims[p.name]=m.dev;saveClaims();toast(`${p.name} joined on a phone`);return}
  if(m.k==='leave'){for(const n in claims)if(claims[n]===m.dev)delete claims[n];saveClaims();return}
  if(!S||!S.players)return;
  /* tapped on a screen that has since changed (someone else got there first, or a doubled tap): drop it.
     Matched on the screen context rather than the snapshot version, so a countdown tick doesn't swallow a tap. */
  if(+m.v!==ver&&m.ctx!==ctxNow())return;
  const seat=seatOf(m.dev);
  if(m.k==='guess'){const q=S.q;if(seat<0||!q||q.done||S.phase!=='question'||window.__poly.Q[q.i].t!=='closest')return;
    const el=$('g'+seat);if(!el)return;const val=String(m.val==null?'':m.val).slice(0,24);
    if(typeof cleanGuess==='function'&&cleanGuess(val)==null)return;
    el.value=val;el.dispatchEvent(new FocusEvent('focusout',{bubbles:true}));
    /* everyone has guessed: lock in, as if the Lock in button was pressed */
    if(S.players.every((_,j)=>q.guesses[j])){clearTimeout(autoLock);autoLock=setTimeout(()=>{const b=$('lockBtn'),S2=G();if(b&&S2&&S2.q===q&&!q.done&&S2.players.every((_,j)=>q.guesses[j]))b.click()},700)}
    return}
  if(m.k==='act'){const a=actsNow(S).find(x=>x.k===m.id);if(!a||!allowed(a,seat,S))return;
    if(a.kind==='vote'){const q=S.q,id=q&&(q.id||q.i);
      /* one vote per phone; the laptop's Reset votes clears the record too */
      if(q&&q.table&&q.table.v.every(x=>!x))votes[id]=[];const vs=votes[id]=votes[id]||[];if(vs.includes(seat))return;vs.push(seat)}
    const sel=selOf(a.k);const scope=a.kind==='roll'||a.kind==='move'?document:a.kind==='intro'?$('intro'):$('qcard');
    const el=sel&&scope.querySelector(sel);if(el&&!el.disabled)el.click()}}

/* ---------- laptop widget: a Phones button in the header, a join panel with a QR code ---------- */
const css=`#gqPhones{position:fixed;inset:0;z-index:70;display:none;place-items:center;background:rgba(18,8,18,.7);padding:14px}
#gqPhones.on{display:grid}#gqPhones .pp{background:var(--paper,#2a2034);color:var(--ink,#f5ece4);border-radius:22px;padding:22px 24px;max-width:560px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,.5);text-align:center}
#gqPhones h2{margin:0 0 4px;font:700 26px Fredoka,system-ui,sans-serif}#gqPhones .qr{background:#fff;display:inline-block;padding:12px;border-radius:16px;margin:10px 0}#gqPhones .qr svg{display:block;width:240px;height:240px}
#gqPhones .url{font:700 20px/1.3 ui-monospace,Consolas,monospace;word-break:break-all;margin:4px 0 10px}#gqPhones .seats{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:8px 0 14px}
#gqPhones .seat{display:flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;border:2px solid var(--pc);font-weight:700}#gqPhones .seat i{width:10px;height:10px;border-radius:50%;background:#888}#gqPhones .seat.live i{background:#3ddc84;box-shadow:0 0 8px #3ddc84}
#gqPhones .hint{font-size:14px;opacity:.8;margin:6px 0 14px}#gqJoin{position:fixed;right:14px;top:100px;z-index:69;background:#fff;color:#2b1b27;border-radius:18px;padding:10px 10px 8px;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.45);font:700 14px Fredoka,system-ui,sans-serif;display:none;cursor:pointer}
#gqJoin.on{display:block}#gqJoin svg{display:block;width:150px;height:150px;margin:0 auto 4px}#gqJoin small{display:block;font-weight:600;font-size:11px;opacity:.75}
#phonesBtn .pdot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#3ddc84;margin-left:6px;vertical-align:1px}
@media(max-width:900px){#gqJoin{display:none!important}}`;
function qrSvg(url){try{const q=qrcode(0,'M');q.addData(url);q.make();return q.createSvgTag({cellSize:4,margin:0,scalable:true})}catch(e){return ''}}
function seatsHtml(){const S=G();if(!S||!S.players)return '<p class="hint">Players pick their name on their phone once the game has started.</p>';
  return `<div class="seats">${S.players.map(p=>{const d=claims[p.name],live=d&&seen[d]!=null&&seen[d]<6000;return `<span class="seat ${live?'live':''}" style="--pc:${p.col}"><i></i>${esc(p.name)}${d?(live?' · phone':' · phone (away)'):' · laptop'}</span>`}).join('')}</div>`}
function openPanel(){const box=$('gqPhones');if(!info||!info.url){box.querySelector('.pp').innerHTML=`<h2>Play on phones</h2><p class="hint">No Wi-Fi address was found on this laptop, so phones can't join right now. Connect the laptop to Wi-Fi and press New game.</p><button class="btn" id="gqPhClose">Close</button>`}
  else box.querySelector('.pp').innerHTML=`<h2>Play on phones</h2><p class="hint" style="margin:0">Join the same Wi-Fi as this laptop, then scan with the phone camera:</p>
  <div class="qr">${qrSvg(info.url)}</div><div class="url">${esc(info.url.replace(/^http:\/\//,''))}</div><div id="gqSeats">${seatsHtml()}</div>
  <p class="hint">Players without a phone keep using this screen. If phones can't connect, allow "The Grand Quiz server" (Windows PowerShell) through the firewall on private networks.</p><button class="btn" id="gqPhClose">Done</button>`;
  box.classList.add('on');const b=$('gqPhClose');if(b)b.focus({preventScroll:true})}
let tw=null;function toast(t){let e=$('gqPhToast');if(!e){e=document.createElement('div');e.id='gqPhToast';e.style.cssText='position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:71;background:#1d1424;color:#fff;padding:10px 18px;border-radius:999px;font:700 16px Fredoka,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.4);pointer-events:none;transition:opacity .3s';document.body.appendChild(e)}
  e.textContent='📱 '+t;e.style.opacity='1';clearTimeout(tw);tw=setTimeout(()=>e.style.opacity='0',2600)}
function mount(){
  const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
  const box=document.createElement('div');box.id='gqPhones';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','Play on phones');box.innerHTML='<div class="pp"></div>';document.body.appendChild(box);
  box.addEventListener('click',e=>{if(e.target===box||e.target.id==='gqPhClose')box.classList.remove('on')});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&box.classList.contains('on')){box.classList.remove('on');e.stopPropagation()}},true);
  const row=document.querySelector('header.top .row');if(row){const b=document.createElement('button');b.className='btn lite';b.id='phonesBtn';b.type='button';b.textContent='Phones';b.addEventListener('click',e=>{e.stopPropagation();openPanel()});row.insertBefore(b,row.firstChild);
    /* the other mode: everyone answers the same question on their phone (quickfire.html, served by the same server) */
    const q=document.createElement('button');q.className='btn lite';q.id='quickBtn';q.type='button';q.textContent='Quick-Fire';q.title='Quick-Fire Round: everyone answers the same question on their phone';
    q.addEventListener('click',e=>{e.stopPropagation();location.href='/quickfire.html'});row.insertBefore(q,b.nextSibling)}
  const sov=$('sov');if(sov&&window.MutationObserver)new MutationObserver(quickSetup).observe(sov,{childList:true,subtree:true});quickSetup();
  const j=document.createElement('div');j.id='gqJoin';j.title='Play on phones';j.addEventListener('click',openPanel);document.body.appendChild(j)}

/* setup screen: offer the Quick-Fire Round beside Start game (the setup dialog re-renders, so re-add it when it does) */
function quickSetup(){const sb=$('startBtn');if(!sb||$('quickSetup')||!on('sov'))return;const q=document.createElement('button');q.className='btn alt';q.id='quickSetup';q.type='button';
  q.textContent='Quick-Fire Round';q.title='Everyone answers the same question on their phone';q.addEventListener('click',e=>{e.stopPropagation();location.href='/quickfire.html'});sb.parentNode.insertBefore(q,sb)}
function sideUpdate(){quickSetup();
  /* while players are being set up or introduced, a QR card sits in the corner so phones can join */
  const j=$('gqJoin');if(!j)return;const show=!!(info&&info.url)&&(on('sov')||on('iov'));
  if(show&&!joinShown){j.innerHTML=`${qrSvg(info.url)}Play on your phone<small>${esc(info.url.replace(/^http:\/\//,''))}</small>`;joinShown=true}
  j.classList.toggle('on',show);
  const b=$('phonesBtn');if(b){const S=G(),n=S&&S.players?S.players.filter(p=>{const d=claims[p.name];return d&&seen[d]!=null&&seen[d]<6000}).length:0;b.innerHTML=n?`Phones: ${n}<span class="pdot"></span>`:'Phones'}
  const ps=$('gqSeats');if(ps&&$('gqPhones').classList.contains('on'))ps.innerHTML=seatsHtml()}

async function tick(){
  if(!HL.lead()){online=false;setTimeout(tick,500);return}
  try{
    const s=snapshot(),j=JSON.stringify(s);
    /* re-send now and then even when nothing changed, so a restarted server (which starts empty) gets the game back */
    if(j!==lastJson||!online||Date.now()-lastPost>3000){if(j!==lastJson)ver++;lastJson=j;s.v=ver;
      const r=await fetch('/api/state?v='+ver,{method:'POST',body:JSON.stringify(s),headers:{'Content-Type':'text/plain'}});if(!r.ok)throw 0;lastPost=Date.now()}
    const r=await fetch('/api/inbox',{cache:'no-store'});if(r.ok){const d=await r.json();seen=d.seen||{};for(const raw of d.acts||[])try{handle(raw)}catch(e){console.error(e)}}
    online=true}catch(e){online=false}
  sideUpdate();setTimeout(tick,online?220:2000)}

fetch('/api/info',{cache:'no-store'}).then(r=>r.json()).then(d=>{if(!d||!d.ok)return;info=d;mount();tick();window.__phones={get info(){return info},get claims(){return claims},get ver(){return ver},snapshot}}).catch(()=>{});
})();
