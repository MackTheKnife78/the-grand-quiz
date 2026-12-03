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
/* answer ids (aid): a phone resends the same tap until this page's snapshot lists its aid under ack[dev] ("Locked in ✓").
   doneAids drops a resend that arrives after the first copy was already carried out. */
const acks={},doneAids=new Set(),doneQ=[];
function ackAid(dev,aid){if(!aid)return;const a=acks[dev]=acks[dev]||[];if(!a.includes(aid)){a.push(aid);if(a.length>8)a.shift()}
  if(!doneAids.has(aid)){doneAids.add(aid);doneQ.push(aid);if(doneQ.length>400)doneAids.delete(doneQ.shift())}}
/* play-along: while the active player answers a choice question, the other phones lock a secret guess (bragging rights only).
   pa[qid] = {seat: option index}; paRes[qid] = result after the reveal; paTally = right guesses per player name this game. */
const PAK='grandquiz-playalong';let pa={},paRes={},paTally={};try{paTally=JSON.parse(localStorage.getItem(PAK)||'{}')||{}}catch(e){paTally={}}
const savePa=()=>{try{localStorage.setItem(PAK,JSON.stringify(paTally))}catch(e){}};
const on=id=>{const e=$(id);return !!(e&&e.classList.contains('on'))};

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
  const base={app:'grandquiz',info:info&&info.url,setup:on('sov'),over:on('wov'),names:names(),ack:acks};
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
      if(q.table&&q.table.open)snap.voted=(votes[q.id||q.i]||[]);
      /* play-along: before the reveal only WHO has guessed (never what); after it, everyone's guesses */
      const qid=String(q.id||q.i);
      if(paOpen(S))snap.pa={id:snap.card.id,turn:S.turn,have:P.map((_,j)=>pa[qid]&&pa[qid][j]!=null?1:0)};
      else if(q.done&&paRes[qid])snap.pa={id:snap.card.id,done:1,...paRes[qid]}}}
  if(on('wov')){const w=$('win');snap.win={title:txt(w.querySelector('.big'))};const sh=sharpest();if(sh)snap.win.sharp=sh}
  return snap}

function seatOf(dev){const S=G();if(!S||!S.players)return -1;return S.players.findIndex(p=>claims[p.name]===dev)}
function allowed(a,seat,S){
  if(seat<0)return false;const q=S.q,ans=S.phase==='question'&&q&&q.stealer!=null?q.stealer:S.turn;
  return a.who==='all'||(a.who==='turn'&&seat===S.turn)||(a.who==='ans'&&seat===ans)||(a.who==='others'&&seat!==S.turn)}

function handle(m){
  const S=G();if(!m||typeof m!=='object'||typeof m.dev!=='string')return;
  const aid=typeof m.aid==='string'?m.aid.slice(0,60):'';
  if(aid){if(doneAids.has(aid)){ackAid(m.dev,aid);return}ackAid(m.dev,aid)}
  if(m.k==='claim'){if(!S||!S.players)return;const p=S.players[+m.seat];if(!p)return;
    const cur=claims[p.name];if(cur&&cur!==m.dev&&!m.force)return;
    for(const n in claims)if(claims[n]===m.dev)delete claims[n];claims[p.name]=m.dev;saveClaims();toast(`${p.name} joined on a phone`);return}
  if(m.k==='leave'){for(const n in claims)if(claims[n]===m.dev)delete claims[n];saveClaims();return}
  if(!S||!S.players)return;
  if(m.k==='pa'){const seat=seatOf(m.dev),q=S.q;if(seat<0||seat===S.turn||!paOpen(S))return;
    const qid=String(q.id||q.i);if(String(m.id)!==String(q.id||q.i))return;const j=+m.o;
    if(!(j>=0&&j<q.opts.length)||(q.gone||[]).includes(j))return;
    const r=pa[qid]=pa[qid]||{};if(r[seat]!=null)return; /* one secret guess per question, no changing after a peek */
    r[seat]=j;return}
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

/* ---------- play-along guesses (bragging rights only: turns, Badges and tokens never change) ---------- */
const PA_TYPES=['mc','tf','odd','first'];
function paOpen(S){const q=S&&S.q;if(!q||S.phase!=='question'||q.done||q.stealer!=null||!on('qov'))return false;
  if(q.table&&q.table.open)return false;const Qq=window.__poly.Q[q.i];if(!Qq||!PA_TYPES.includes(Qq.t))return false;
  const c=$('qcard');return !!(c&&c.querySelector('[data-o]')&&!c.querySelector('.lockin'))}
const andList=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
function paReveal(){const S=G();if(!S||!S.q||!S.players)return;const q=S.q,qid=String(q.id||q.i),picks=pa[qid];if(!picks||paRes[qid])return;
  const Qq=window.__poly.Q[q.i];const ok=q.opts.indexOf(Qq.a);if(ok<0)return;
  const had=Object.keys(picks).map(Number).filter(j=>picks[j]===ok&&S.players[j]);
  for(const j of had){const n=S.players[j].name;paTally[n]=(paTally[n]||0)+1}savePa();
  const nm=had.map(j=>S.players[j].name);
  const line=nm.length?`${andList(nm)} ${q.ok?'also ':''}had it`:'';
  paRes[qid]={ok,picks:{...picks},had,line};
  if(line)toast(line,'★')}
function sharpest(){const S=G();if(!S||!S.players)return null;let best=0;for(const p of S.players)best=Math.max(best,paTally[p.name]||0);
  if(!best)return null;return {names:S.players.filter(p=>(paTally[p.name]||0)===best).map(p=>p.name),n:best}}
function paAward(){const sh=sharpest(),w=$('win');if(!sh||!w||w.querySelector('.aw.pa-aw'))return;const S=G();
  let box=w.querySelector('.awards');if(!box){const t=w.querySelector('table.stats');if(!t)return;const h=document.createElement('h3');h.className='aw-h';h.textContent="Tonight's awards";
    box=document.createElement('div');box.className='awards';t.parentNode.insertBefore(h,t);t.parentNode.insertBefore(box,t)}
  const p=S.players.find(x=>x.name===sh.names[0]);const d=document.createElement('div');d.className='aw pa-aw';
  d.style.setProperty('--d',(.5+box.children.length*.35).toFixed(2)+'s');if(p)d.style.setProperty('--pc',p.col);
  d.innerHTML=`<svg class="ic" aria-hidden="true"><use href="#star"/></svg><b>Sharpest at the table</b><span>${esc(sh.names.join(' & '))}</span><small>${sh.n} play-along guess${sh.n===1?'':'es'} right while waiting</small>`;
  box.appendChild(d)}
document.addEventListener('gq:answer',()=>{try{paReveal()}catch(e){console.error(e)}});
document.addEventListener('gq:intro',()=>{pa={};paRes={};paTally={};savePa()});
document.addEventListener('gq:awards',()=>{try{paAward()}catch(e){console.error(e)}});

/* ---------- laptop widget: a Phones button in the header, a join panel with a QR code ---------- */
const css=`#gqPhones{position:fixed;inset:0;z-index:70;display:none;place-items:center;background:rgba(18,8,18,.7);padding:14px}
#gqPhones.on{display:grid}#gqPhones .pp{background:var(--paper,#2a2034);color:var(--ink,#f5ece4);border-radius:22px;padding:22px 24px;max-width:560px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,.5);text-align:center}
#gqPhones h2{margin:0 0 4px;font:700 26px Fredoka,system-ui,sans-serif}#gqPhones .qr{background:#fff;display:inline-block;padding:12px;border-radius:16px;margin:10px 0}#gqPhones .qr svg{display:block;width:240px;height:240px}
#gqPhones .url{font:700 20px/1.3 ui-monospace,Consolas,monospace;word-break:break-all;margin:4px 0 10px}#gqPhones .seats{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:8px 0 14px}
#gqPhones .seat{display:flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;border:2px solid var(--pc);font-weight:700}#gqPhones .seat i{width:10px;height:10px;border-radius:50%;background:#888}#gqPhones .seat.live i{background:#3ddc84;box-shadow:0 0 8px #3ddc84}
#gqPhones .hint{font-size:14px;opacity:.8;margin:6px 0 14px}#gqJoin{position:fixed;right:14px;top:100px;z-index:69;background:#fff;color:#2b1b27;border-radius:18px;padding:10px 10px 8px;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.45);font:700 14px Fredoka,system-ui,sans-serif;display:none;cursor:pointer}
#gqJoin.on{display:block}#gqJoin svg{display:block;width:150px;height:150px;margin:0 auto 4px}#gqJoin small{display:block;font-weight:600;font-size:11px;opacity:.75}
#phonesBtn .pdot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#3ddc84;margin-left:6px;vertical-align:1px}
@media(max-width:900px){#gqJoin{display:none!important}}
.gqAddr{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:center;gap:4px 6px;font:800 26px/1.2 ui-monospace,Consolas,monospace;margin:6px 0}
.gqAddr b{background:rgba(255,255,255,.12);border-radius:10px;padding:2px 10px}.gqAddr i{font-style:normal;opacity:.7}
.gqWord{display:inline-block;font:800 30px/1.1 Fredoka,system-ui,sans-serif;letter-spacing:.18em;background:#ffc83a;color:#2b1b27;border-radius:12px;padding:4px 10px 4px 16px;margin:2px 0}
#gqJoin .gqAddr{font-size:13px;gap:2px 3px;margin:2px 0 0;color:#2b1b27}#gqJoin .gqAddr b{background:#f0e6ee;padding:1px 5px;border-radius:6px}#gqJoin .gqWord{font-size:16px;padding:2px 6px 2px 9px;border-radius:8px;margin-top:3px}
#gqLobby{position:fixed;inset:0;z-index:72;display:none;flex-direction:column;align-items:center;justify-content:center;gap:1.6vh;padding:3vh 4vw;
  background:radial-gradient(120% 80% at 50% 0%,#3a1840 0%,#170f1d 70%);color:#f5ece4;text-align:center;font-family:Fredoka,system-ui,sans-serif}
#gqLobby.on{display:flex}#gqLobby h2{margin:0;font:700 max(34px,5.5vh)/1.1 Fredoka,system-ui,sans-serif;color:#ffc83a;letter-spacing:.03em}
#gqLobby .lrow{display:flex;align-items:center;justify-content:center;gap:4vw;flex-wrap:wrap}
#gqLobby .lqr{background:#fff;padding:1.6vh;border-radius:22px}#gqLobby .lqr svg{display:block;width:40vh;height:40vh;max-width:70vw;max-height:70vw}
#gqLobby .lhow{max-width:46vw;font-size:max(20px,2.8vh);line-height:1.35}#gqLobby .lhow p{margin:.5em 0}#gqLobby .gqAddr{font-size:max(26px,4.4vh)}#gqLobby .gqWord{font-size:max(34px,5.6vh)}
#gqLobby .lnames{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;min-height:52px;font-size:max(20px,2.6vh);font-weight:700}
#gqLobby .lnames span{display:inline-flex;align-items:center;gap:8px;padding:8px 16px;border-radius:999px;background:rgba(255,255,255,.08);border:3px solid var(--pc,#4a3d56)}
#gqLobby .lnames span.live{background:rgba(61,220,132,.16)}#gqLobby .lnames i{width:14px;height:14px;border-radius:50%;background:#777}#gqLobby .lnames span.live i{background:#3ddc84;box-shadow:0 0 10px #3ddc84}
#gqLobby .lgo{font:700 max(22px,3vh) Fredoka,system-ui,sans-serif;padding:.6em 1.4em;border-radius:999px;border:0;background:linear-gradient(180deg,#ffd75e,#ffb703);color:#2b1b27;cursor:pointer;box-shadow:0 5px 0 #9a6800}
#gqLobbyBtn{margin-right:8px}
@media(prefers-reduced-motion:reduce){#gqLobby .lnames span{transition:none}}`;
/* the typed fallback: the address in big chunks, then the room word (http://192.168.1.23:8777/JACK) */
function addrHtml(){if(!info)return '';const a=info.addr||(info.url||'').replace(/^http:\/\//,'').replace(/\/phone$/,'');if(!a)return '';
  const [ip,port]=a.split(':');return `<span class="gqAddr" aria-label="Address ${esc(a)}">${ip.split('.').map(x=>`<b>${esc(x)}</b>`).join('<i>.</i>')}${port?`<i>:</i><b>${esc(port)}</b>`:''}${info.word?'<i>/</i>':''}</span>`}
const wordHtml=()=>info&&info.word?`<span class="gqWord" aria-label="Room word ${esc(info.word.split('').join(' '))}">${esc(info.word)}</span>`:'';
function qrSvg(url){try{const q=qrcode(0,'M');q.addData(url);q.make();return q.createSvgTag({cellSize:4,margin:0,scalable:true})}catch(e){return ''}}
function seatsHtml(){const S=G();if(!S||!S.players)return '<p class="hint">Players pick their name on their phone once the game has started.</p>';
  return `<div class="seats">${S.players.map(p=>{const d=claims[p.name],live=d&&seen[d]!=null&&seen[d]<6000;return `<span class="seat ${live?'live':''}" style="--pc:${p.col}"><i></i>${esc(p.name)}${d?(live?' · phone':' · phone (away)'):' · laptop'}</span>`}).join('')}</div>`}
function openPanel(){const box=$('gqPhones');if(!info||!info.url){box.querySelector('.pp').innerHTML=`<h2>Play on phones</h2><p class="hint">No Wi-Fi address was found on this laptop, so phones can't join right now. Connect the laptop to Wi-Fi and press New game.</p><button class="btn" id="gqPhClose">Close</button>`}
  else box.querySelector('.pp').innerHTML=`<h2>Play on phones</h2><p class="hint" style="margin:0">Join the same Wi-Fi as this laptop, then scan with the phone camera:</p>
  <div class="qr">${qrSvg(info.url)}</div><p class="hint" style="margin:0">No camera? Type this in the phone's browser:</p><div class="url">${addrHtml()}${wordHtml()}</div><div id="gqSeats">${seatsHtml()}</div>
  <p class="hint">Players without a phone keep using this screen. If phones can't connect, allow "The Grand Quiz server" (Windows PowerShell) through the firewall on private networks.</p><button class="btn" id="gqPhClose">Done</button>`;
  box.classList.add('on');const b=$('gqPhClose');if(b)b.focus({preventScroll:true})}
let tw=null;function toast(t,icon){let e=$('gqPhToast');if(!e){e=document.createElement('div');e.id='gqPhToast';e.style.cssText='position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:71;background:#1d1424;color:#fff;padding:10px 18px;border-radius:999px;font:700 16px Fredoka,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.4);pointer-events:none;transition:opacity .3s';document.body.appendChild(e)}
  e.textContent=(icon||'📱')+' '+t;e.style.opacity='1';clearTimeout(tw);tw=setTimeout(()=>e.style.opacity='0',2600)}
/* ---------- "Join the show" lobby: sofa-sized QR, chunked address + room word, live names ---------- */
function lobbyNames(){const S=G(),live=d=>d&&seen[d]!=null&&seen[d]<6000;
  if(S&&S.players&&!on('sov'))return S.players.map(p=>`<span class="${live(claims[p.name])?'live':''}" style="--pc:${esc(p.col)}"><i></i>${esc(p.name)}${claims[p.name]?'':' · laptop'}</span>`).join('');
  const n=Object.keys(seen).filter(d=>seen[d]<6000).length;
  return n?Array.from({length:n},(_,k)=>`<span class="live"><i></i>Phone ${k+1} is in</span>`).join(''):'<span><i></i>Waiting for the first phone…</span>'}
function openLobby(){const L=$('gqLobby');if(!L||!info||!info.url)return;
  L.innerHTML=`<h2>Join the show!</h2><div class="lrow"><div class="lqr">${qrSvg(info.url)}</div><div class="lhow">
    <p>1. Join this laptop's Wi-Fi.</p><p>2. Point the phone camera at the code.</p><p>No camera? Type:</p>${addrHtml()}<p style="margin-top:.2em">${wordHtml()}</p></div></div>
    <div class="lnames" id="gqLobbyNames" aria-live="polite">${lobbyNames()}</div>
    <p style="margin:0;opacity:.8;font-size:max(16px,2vh)">You pick your name on the phone once the game starts. Players without a phone use this screen.</p>
    <button class="lgo" type="button" id="gqLobbyGo">Everyone in? Start the show</button>`;
  L.classList.add('on');const b=$('gqLobbyGo');if(b)b.focus({preventScroll:true})}
const closeLobby=()=>{const L=$('gqLobby');if(L)L.classList.remove('on')};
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
  const j=document.createElement('div');j.id='gqJoin';j.title='Play on phones';j.addEventListener('click',()=>on('sov')?openLobby():openPanel());document.body.appendChild(j);
  const L=document.createElement('div');L.id='gqLobby';L.setAttribute('role','dialog');L.setAttribute('aria-modal','true');L.setAttribute('aria-label','Join the show');document.body.appendChild(L);
  L.addEventListener('click',e=>{if(e.target.id==='gqLobbyGo')closeLobby()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&L.classList.contains('on')){closeLobby();e.stopPropagation()}},true)}

/* setup screen: offer the Quick-Fire Round beside Start game (the setup dialog re-renders, so re-add it when it does) */
function quickSetup(){const sb=$('startBtn');if(!sb||$('quickSetup')||!on('sov'))return;const q=document.createElement('button');q.className='btn alt';q.id='quickSetup';q.type='button';
  q.textContent='Quick-Fire Round';q.title='Everyone answers the same question on their phone';q.addEventListener('click',e=>{e.stopPropagation();location.href='/quickfire.html'});sb.parentNode.insertBefore(q,sb);
  if(info&&info.url&&!$('gqLobbyBtn')){const l=document.createElement('button');l.className='btn alt';l.id='gqLobbyBtn';l.type='button';l.textContent='📱 Join the show';
    l.title='Big QR code and room word so everyone can join from the sofa';l.addEventListener('click',e=>{e.stopPropagation();openLobby()});sb.parentNode.insertBefore(l,q)}}
function sideUpdate(){quickSetup();
  /* while players are being set up or introduced, a QR card sits in the corner so phones can join */
  const j=$('gqJoin');if(!j)return;const show=!!(info&&info.url)&&(on('sov')||on('iov'));
  if(show&&!joinShown){j.innerHTML=`${qrSvg(info.url)}Play on your phone<small>or type</small>${addrHtml()}${wordHtml()}`;joinShown=true}
  j.classList.toggle('on',show);
  const b=$('phonesBtn');if(b){const S=G(),n=S&&S.players?S.players.filter(p=>{const d=claims[p.name];return d&&seen[d]!=null&&seen[d]<6000}).length:0;b.innerHTML=n?`Phones: ${n}<span class="pdot"></span>`:'Phones'}
  const ps=$('gqSeats');if(ps&&$('gqPhones').classList.contains('on'))ps.innerHTML=seatsHtml();
  const ln=$('gqLobbyNames');if(ln&&$('gqLobby').classList.contains('on')){const h=lobbyNames();if(ln.innerHTML!==h)ln.innerHTML=h}
  if($('gqLobby').classList.contains('on')&&!on('sov')&&!on('iov'))closeLobby()}

async function tick(){got=0;
  try{
    const s=snapshot(),j=JSON.stringify(s);
    /* re-send now and then even when nothing changed, so a restarted server (which starts empty) gets the game back */
    if(j!==lastJson||!online||Date.now()-lastPost>3000){if(j!==lastJson)ver++;lastJson=j;s.v=ver;
      const r=await fetch('/api/state?v='+ver,{method:'POST',body:JSON.stringify(s),headers:{'Content-Type':'text/plain'}});if(!r.ok)throw 0;lastPost=Date.now()}
    const r=await fetch('/api/inbox',{cache:'no-store'});if(r.ok){const d=await r.json();seen=d.seen||{};got=(d.acts||[]).length;for(const raw of d.acts||[])try{handle(raw)}catch(e){console.error(e)}}
    online=true}catch(e){online=false}
  sideUpdate();
  /* answers open: tick every 100 ms (and straight away after taps, so the phone's "Locked in ✓" comes back fast); otherwise 220 ms */
  setTimeout(tick,!online?2000:got?20:answersOpen()?100:220)}
let got=0;
function answersOpen(){const S=G();if(!S||!S.q||S.phase!=='question'||!on('qov'))return false;return !S.q.done}

fetch('/api/info',{cache:'no-store'}).then(r=>r.json()).then(d=>{if(!d||!d.ok)return;info=d;mount();tick();window.__phones={get info(){return info},get claims(){return claims},get ver(){return ver},snapshot,openLobby,closeLobby,get tally(){return {...paTally}},get pa(){return pa},answersOpen}}).catch(()=>{});
})();
