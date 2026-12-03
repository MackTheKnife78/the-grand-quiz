{
const GAME='The Grand Quiz'; // game name lives here only
const HOST_NAME='Jackpot Jack'; // host's name lives here only (it sits mid-sentence: "I'm your host, {h}." Use a lower-case "the" if the name has one; the caption badge shows it in capitals)
const PRIZE={one:'badge',many:'badges'}; // the thing players collect, singular and plural, lives here only
/* NM: the names as shown. Host lines use {h} host, {z} prize, {Z} prizes. Test hook: window.GQ_NAMES_OVERRIDE={host,one,many} (or the same JSON in localStorage 'gq-names-test') swaps them at startup. */
const NM=(()=>{let o=null;try{o=window.GQ_NAMES_OVERRIDE||JSON.parse(localStorage.getItem('gq-names-test')||'null')}catch(e){}o=o||{};
  const up1=t=>t.charAt(0).toUpperCase()+t.slice(1),host=o.host||HOST_NAME,one=o.one||PRIZE.one,many=o.many||PRIZE.many;
  return{host,one,many,Host:up1(host),One:up1(one),Many:up1(many),HOST:host.toUpperCase(),ONE:one.toUpperCase(),MANY:many.toUpperCase()}})();
window.GQ_NAMES=NM;
const CATS=[
{k:'G',name:'Places',say:'Places',col:'#1b8ac2',ic:'globe'},
{k:'E',name:'Screen & Sound',say:'Screen and Sound',col:'#df3f78',ic:'play'},
{k:'H',name:'History',say:'History',col:'#c88a07',ic:'glass'},
{k:'A',name:'Arts & Letters',say:'Arts and Letters',col:'#8752cf',ic:'quill'},
{k:'S',name:'Science & Nature',say:'Science and Nature',col:'#24944f',ic:'atom'},
{k:'P',name:'Sports & Games',say:'Sports and Games',col:'#e8701d',ic:'ball'}];
/* text-safe subject colours: white text on bright gold/orange is only ~3:1, so headers, tags and buttons with white text use these darker
   versions (white on #9a6800 = 4.8:1, on #c25410 = 4.6:1); tiles, lights and icons keep the bright ones. CSS: var(--ct,var(--c)). */
const TXTCOL={'#c88a07':'#9a6800','#e8701d':'#c25410'};
const tcol=c=>TXTCOL[c]||c;
function cardCol(col){const q=$('qcard');q.style.setProperty('--c',col);q.style.setProperty('--ct',tcol(col))}
const PCOLS=['#ff4d5a','#2ab0ff','#ffd02e','#6fe07a','#c38bff','#ff9d1a'];
const PCNAME=['Red','Blue','Yellow','Green','Purple','Orange'];
const DIFF={1:'Easy',2:'Medium',3:'Hard'};
const TNAME={mc:'Multiple choice',tf:'True or false',ladder:'Clue ladder',closest:'Closest number',first:'Which came first',odd:'Odd one out',list:'Rapid list'};
const REG=['mc','tf','first','odd'],SPECIAL=['ladder','closest','list','first','odd'];
const KEY='grandquiz-v1';
const EST={3:[[15,30],[20,35],[25,40],[30,50],[35,55]],4:[[25,40],[35,55],[40,65],[50,75],[55,85]],6:[[50,75],[65,100],[85,120],[100,140],[115,160]]};
const LENGTHS=[[3,'Quick'],[4,'Standard'],[6,'Long']];
document.title=GAME;document.querySelector('h1').firstChild.textContent=GAME;
document.querySelectorAll('[data-gq]').forEach(e=>{e.textContent=NM[e.dataset.gq]||''});
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ic=(n,cls='ic')=>`<svg class="${cls}" aria-hidden="true"><use href="#${n}"/></svg>`;
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const pickOne=a=>a[Math.floor(Math.random()*a.length)];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
/* FX hooks: custom events on document for the effects layer (fx.js). Never throws.
   gq:roll{value} gq:move{player,from,to,steps,dir} gq:step{player,pos} gq:question{type,cat,level,seal,hc}
   gq:answer{correct,player,cat,stolen,stealer} gq:seal{player,cat} gq:streak{player,n}
   gq:steal{player,stage:'open'|'stolen'|'failed',failed?} gq:land{player,pos} (pawn arrived) gq:turn{player} gq:win{player} gq:token{player,why} gq:wager{player,stage} gq:round{round,name}
   gq:intro{players:[{name,col}]} gq:table{player,stage:'open'|'result',votes} gq:awards{awards:[{id,title,players,value,text}]}
   gq:pick{player,cat} gq:closest{answer,guesses:[{player,value}],winner:[players],under} gq:undo{id,player} (a judged verdict was undone) */
const EVLOG=[];
function emit(name,detail={}){try{EVLOG.push(name);if(EVLOG.length>200)EVLOG.shift();document.dispatchEvent(new CustomEvent(name,{detail}))}catch(e){}}
const reduced=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return false}};
const STEP_MS=180; // token walk speed per square
const LET='ABCD';

/* ---------- questions ---------- */
const Q=[];let cc=0;
$('qs').textContent.split('\n').forEach(l=>{l=l.trim();if(!l)return;if(l[0]==='#'){cc=CATS.findIndex(c=>c.k===l[1]);return}
  const p=l.split('|');
  if(p.length===10)Q.push({id:p[0],c:cc,t:p[1],d:+p[2]||2,sub:p[3],q:p[4],a:p[5],w:p.slice(6,9).filter(Boolean),f:p[9]||''});
  else if(p.length===6)Q.push({id:'',c:cc,t:'mc',d:+p[0],sub:'',q:p[1],a:p[2],w:p.slice(3),f:''});
});
const isChoice=q=>['mc','tf','first','odd','ladder'].includes(q.t);
function optsFor(q){
  if(q.t==='tf')return['True','False'];
  if(q.t==='first')return shuffle([q.a,q.w[0]]);
  return shuffle([q.a,...q.w]);
}

/* ---------- board ---------- */
const N=36;
const TILES=Array.from({length:N},(_,i)=>{const o=i%6,s=Math.floor(i/6);
  if(o===0)return{t:'seal',c:s};if(o===3)return s%2?{t:'hc'}:{t:'again'};return{t:'cat',c:(s+o)%6}});
const rc=i=>i<10?[1,i+1]:i<18?[i-8,10]:i<28?[10,10-(i-18)]:[10-(i-27),1];
const tileName=i=>{const t=TILES[i];return t.t==='again'?'Free roll':t.t==='hc'?"Host's Choice":t.t==='seal'?CATS[t.c].name+' '+NM.one:CATS[t.c].name};
const tileIc=t=>t.t==='again'?'again':t.t==='hc'?'mic':t.t==='seal'?'star':CATS[t.c].ic;

/* ---------- host lines ---------- */
const L={
 intro:["Hello, hello, and welcome to {g}! I'm {h}, the lights are on, and the band is ready. Let's play!","Welcome, contestants! Lights up, band ready, brains on. It's showtime!","Hit the lights and cue the band! It's time for {g}, and tonight, you are the stars!"],
 up:["{n}! You're up!","Over to you, {n}!","{n}, step right up and roll!","It's your turn, {n}! Let's see it!","{n}, the spotlight is all yours!","Here we go, {n}. Roll when you're ready!"],
 again:["A free roll! I'm feeling generous tonight!","Free roll! Don't spend it all in one place!","Bonus roll! Off you go, roll it again!"],
 hc:["Host's Choice! I picked this one myself, just for you.","Host's Choice! Straight out of my lucky envelope!","Ooh, Host's Choice! That's my favorite square on the whole board."],
 right:["Spot on!","Correct! Give that brain a round of applause!","Ding, ding, ding! That's right!","Yes! Beautifully done!","That's the one!","Correct! Roll the replay, folks!","Right answer! Big brain!","Exactly right! Well played!","Yes indeed! Hit it, band!","Nailed it!",
  "Correct! Somebody did their homework!","Yes! Listen to that studio audience!","Ding, ding, ding! Brains, fully switched on!","Correct! Gold star, right here!"],
 wrong:["Ooh, not quite. But what a confident guess!","Ooh! Not this time.","So close! But no prize on this one.","Not quite. Next time!","Ah, no! Good try though!","A brave answer! Not the right one, but brave!","Sadly not. Shake it off!","Good thinking. Wrong answer, but good thinking!",
  "So close, I could hear the gears turning!","Not this time. But I still believe in you!","Wrong! But with real style!",
  "Not quite! So nearly, though!","Ooh, no. But a lovely guess!","Not this one. But the whole studio is rooting for you!",
  "No! But that enthusiasm gets full marks!","Not the one. Shake it off, you've got this!","That's a no. A friendly, gentle, smiling no!",
  "Wrong answer! Right idea, though!","Nope! But honestly, that was a very good wrong answer.","Not quite! That answer was a sneaky one."],
 streak:["That's {k} in a row, {n}! Ding, ding, ding!","{k} straight! {n} is on fire!","{k} in a row! Somebody cue the band for {n}!"],
 seal:["Ding, ding, ding! A shiny new {z}! Pin it on and show it off!","{n} wins the {s} {z}! Let's hear it, everybody!","The {s} {z} goes to {n}! Oh, that was earned!"],
 sealmiss:["Oh! That {z} will have to wait for another turn.","So close to that {z}! You'll get it next time."],
 final:["{n} is one {z} from victory. Shh. The room goes quiet.","This could be it, everyone. One more {z}, and {n} takes the crown!","Steady hands, {n}. This one... could win the game."],
 comeback:["And from the back of the pack... here comes {n}!","Oh, don't count {n} out. Not yet!"],
 steal:["The question is loose! {n}, can you steal it?","It's up for grabs! {n}, want to steal it?"],
 stolen:["Stolen! Smooth move, {n}! Take a lifeline token.","{n} swoops in and grabs it! What a steal!"],
 life:["A lifeline! Two wrong answers, politely shown the exit.","Lifeline used! Now, choose wisely."],
 swap:["Swap! Let's get you a fresh question.","A brand new question, coming right up!"],
 kid:["Here's one just for you! You can do this!"],
 levelpick:["Pick your level! Easy, medium, or hard. Get a hard one right, and you earn a lifeline token!"],
 closest:["Everybody, type in your best guess! Closest one wins!"],
 list:["You've got twenty seconds. Ready? Go!"],
 list40:["You've got forty seconds. Take your time. Ready? Go!"],
 closestwin:["And the closest guess was... {n}!"],
 win:["Our big winner tonight... {n}! Cue the confetti!","{n} wins {g}! Take a bow, champ!","And the winner is... {n}! Ding, ding, ding! What a game, everyone!"],
 catchup:["{n}, this show is not over yet! Here's a free lifeline token to help you catch up!","A catch-up token for {n}! Use it wisely."],
 wager:["The final wager! Play it safe, or bet one of your {Z} and answer one more question. Your call!"],
 wagerlost:["Oh no! The wager is lost, and so is one of your {Z}."],
 nudge:["A medium answer earns you a nudge! On your next roll, you can move one extra square."],
 up_g:["You're up!","Over to you!","Step right up and roll!","It's your turn! Let's see it!","Next contestant, the spotlight is all yours!","Here we go. Roll when you're ready!"],
 streak_g:["Another in a row! Ding, ding, ding!","Still going! This player is on fire!","Another one! Somebody cue the band!"],
 seal_g:["Ding, ding, ding! A shiny new {z}! Pin it on and show it off!","The {s} {z} is claimed! Let's hear it!","The {s} {z}! Oh, that was earned!"],
 final_g:["One {z} from victory. Shh. The room goes quiet.","This could be it, everyone. One more {z} takes the crown!","Steady hands. This one... could win the game."],
 comeback_g:["And from the back of the pack... here comes a challenger!","Oh, don't count this one out. Not yet!"],
 steal_g:["The question is loose! Next player, can you steal it?","It's up for grabs! Want to steal it?"],
 stolen_g:["Stolen! Smooth move! Take a lifeline token.","Swooped in and grabbed it! What a steal!"],
 closestwin_g:["And the closest guess goes to... this player!"],
 win_g:["Our big winner tonight! Cue the confetti!","We have a winner at {g}! Take a bow, champ!","And we have a winner! Ding, ding, ding! What a game, everyone!"],
 catchup_g:["This show is not over yet! Here's a free lifeline token to help you catch up!","A catch-up token! Use it wisely."],
 meet:["Please welcome... {n}!","Give it up for {n}!","And here's {n}! Good luck tonight!","Joining us tonight, it's {n}!","A big, warm welcome to {n}!"],
 meet_g:["Please welcome... our next contestant!","Give it up for this one!","And here's another challenger! Good luck tonight!","Joining us tonight, a brand new challenger!","A big, warm welcome to our next player!"],
 table:["Let's ask the table! Everybody else, on the count of three, point at your answer. One. Two. Three!"],
 tabled:["The table has spoken! But the final answer is all yours."],
 award_mind:["And the Sharpest Mind award goes to... {n}!","Sharpest Mind of the evening... {n}!"],
 award_mind_g:["And the Sharpest Mind award goes to... you! Take a bow!","Sharpest Mind of the evening! Take a bow!"],
 award_thief:["Master Thief of the evening... {n}! Nobody's question was safe tonight!"],
 award_thief_g:["Master Thief of the evening! Nobody's question was safe tonight!"],
 award_streak:["The Hot Streak award goes to... {n}! What a run!"],
 award_streak_g:["The Hot Streak award! What a run!"],
 award_comeback:["The Comeback Kid award goes to... {n}! Never, ever count them out!"],
 award_comeback_g:["The Comeback Kid award! Never, ever count them out!"],
 award_brave:["The Daredevil award goes to... {n}! Never once afraid of a hard question!"],
 award_brave_g:["The Daredevil award! Never once afraid of a hard question!"],
 oppick:["{n} is one {z} from victory! So everybody else, you pick the subject.","Hold on, {n}! Your rivals get to choose this one."],
 oppick_g:["One {z} from victory! So everybody else, you pick the subject.","Hold on! The rivals get to choose this one."],
 under:["And a bonus token for {n}! Closest, without going over!"],
 under_g:["And a bonus token for the closest guess, without going over!"],
 hard:["Ooh. This one's hard.","Ooh, a tricky one!","Careful now. This one's a tough one."],
 cb_steals:["That's {k} steals tonight, {n}! Should we check your pockets?","{n} strikes again! {k} steals and counting!","Another steal for {n}! That's {k} tonight!"],
 cb_steals_g:["Another steal! Should we check your pockets?","Strikes again! The loot pile keeps growing!","Another steal! Somebody has sticky fingers tonight!"],
 cb_streakend:["And the streak ends at {k}. Still very impressive, {n}!","{n}'s run ends at {k}. But what a run it was!"],
 cb_streakend_g:["And the streak ends. Still very impressive!","The run stops there. But what a run it was!"],
 cb_lifeline:["The lifeline paid off, {n}! Worth every penny!","Lifeline used, answer nailed! Smart play, {n}!"],
 cb_lifeline_g:["The lifeline paid off! Worth every penny!","Lifeline used, answer nailed! Smart play!"],
 cb_comeback:["Remember when {n} was two {Z} behind? Not any more!","{n} has climbed all the way back! What a comeback!"],
 cb_comeback_g:["Remember when this one was two {Z} behind? Not any more!","All the way back from behind! What a comeback!"],
 opener:["Cue the band! Good evening, everybody, and welcome to {g}! I'm your host, {h}. Six subjects, one big winner. Let's meet tonight's players!"],
 signoff:["That's our show, everybody! Wear those {Z} with pride, and keep on quizzing. I'm {h}. Goodnight!"],
 streaktok:["Four in a row! That's a free lifeline token, {n}!"],
 streaktok_g:["Four in a row! That's a free lifeline token!"]
};
// Show open: true = always the fixed L.opener; false = a random L.intro line (old behaviour)
const FIXED_OPENER=true;
/* ---------- studio round (board lane): more lines, coach tips, Final Round help ----------
   LB: lines added after the first recordings. They are appended to the L pools at startup, and their clip keys are
   b-<pool>-<i> (i counts from 0 inside LB) so existing h-<pool>-<n> recordings keep matching their text.
   The text of every LB line is listed in laptop/data/lines-studio.tsv for recording (same {n}/{s}/{k} suffix rules as h- keys).
   Tone: tease the question, the host, the dice and bold choices; never the player who missed. Kid players only get cheers. */
const LB={
 levelpick:["Pick your level! Go hard, and win a lifeline token.","Easy, medium, or hard? A hard one pays a token.","How brave are you feeling? Hard wins a token."],
 table:["Let's poll the room! On three, everybody point. One. Two. Three!","The table can help! Point on three. One. Two. Three!","Ask the table! Everybody else, point on three. One. Two. Three!"],
 tabled:["The votes are in! But it's your call.","There's the table's opinion. The final answer is yours.","The table has voted! Trust them, or trust yourself."],
 kid:["A special one, just for you!","You've got this one, superstar!","This one's got your name on it!","Big brain time! You can do it!"],
 closestwin:["Closest guess goes to {n}!","Nearest to the answer? That's {n}!","The closest guess belongs to {n}!"],
 closestwin_g:["Closest guess wins it!","Nearest to the answer! Well guessed!","That's the closest guess! Lovely estimating!"],
 list:["Twenty seconds on the clock. Go!","Name all you can in twenty seconds. Go!","Twenty seconds, starting now. Go!"],
 list40:["Forty seconds. Nice and easy. Go!","You've got forty seconds. Go!","Forty seconds on the clock. Take a breath. Go!"],
 wagerlost:["The wager didn't pay. One {z} goes back in the box.","Bold bet! This time, the house keeps a {z}.","Ooh, the wager is lost. That {z} comes off."],
 up:["Next up, it's {n}!","Roll 'em, {n}!","Lights on you, {n}!","The die is waiting, {n}!","Let's go, {n}!","Your move, {n}!"],
 up_g:["Next contestant, you're up!","Roll 'em!","Lights on you!","The die is waiting!","Let's go, next player!","Your move!"],
 hard:["Ooh, a toughie.","Hard one! Deep breath.","This one is a brain-bender.","Hard one. I'd need a hint!"],
 wrong:["I only know it from my card!","Sneaky question! I'll have words with it.","Who wrote that question? Oh right. Me.","I'd have said that too. Honest!","That one fooled me at rehearsal too.","Not it! That question wore a disguise.","Even my bow tie got that wrong.","That question is just showing off."],
 finalhelp:["Final Round! Anyone two {Z} behind gets a lifeline token and a nudge. Never count anybody out!"],
 coach_roll:["Pick a glowing square. You can go either way!"],
 coach_badge:["A star square! Get it right to win a {z}."],
 coach_question:["Answer right, and you roll again!"],
 coach_steal:["A miss can be stolen! Steal it, and win a token."],
 coach_hc:["Host's Choice! A surprise question from any subject."],
 coach_wager:["Wager a {z} for an easier question, or play it safe."],
 coach_table:["Everyone else points. The final answer is still yours."],
 coach_token:["Tokens buy lifelines: fifty-fifty, a swap, or ask the table!"],
 coach_list:["Name as many as you can, out loud!"]
};
const LBASE={};for(const k in LB){LBASE[k]=(L[k]||[]).length;L[k]=(L[k]||[]).concat(LB[k])}
/* lines retired from rotation (kept in L so h- clip indices never shift): the plainest "good try" wrong-answer lines */
const RETIRED={wrong:[3,4,6,9,11,12,15]};
/* pools whose LB lines tease (never drawn for kid players) */
const CHEEKY={wrong:1};
const clipKey=(k,idx)=>LBASE[k]!=null&&idx>=LBASE[k]?`b-${k}-${idx-LBASE[k]}`:`h-${k}-${idx}`;
const live=(k,i,kid)=>!(RETIRED[k]&&RETIRED[k].includes(i))&&!(kid&&CHEEKY[k]&&LBASE[k]!=null&&i>=LBASE[k]);
/* recently heard lines, kept across games on this laptop, so a new game night starts with lines not heard lately */
const HEARDK='grandquiz-heard';
let heard={};try{heard=JSON.parse(localStorage.getItem(HEARDK)||'{}')||{};if(typeof heard!=='object'||Array.isArray(heard))heard={}}catch(e){heard={}}
let heardT=0;const saveHeard=()=>{clearTimeout(heardT);heardT=setTimeout(()=>{try{localStorage.setItem(HEARDK,JSON.stringify(heard))}catch(e){}},400)};
function remember(k,idx){const n=L[k].length;if(n<2)return;const r=(Array.isArray(heard[k])?heard[k]:[]).filter(i=>i!==idx&&Number.isInteger(i)&&i<n);r.push(idx);heard[k]=r.slice(-Math.max(1,Math.floor(n*.6)));saveHeard()}
/* a fresh shuffle bag: lines heard recently (this or an earlier game) go to the bottom, the most recent last of all */
function freshBag(k){const r=Array.isArray(heard[k])?heard[k]:[];const all=shuffle(L[k].map((_,i)=>i).filter(i=>live(k,i)));
  const old=all.filter(i=>!r.includes(i)),rec=r.filter(i=>all.includes(i)).reverse();return rec.concat(old)} /* pop() takes from the end */
const bags={};
const FIXED_PH={g:GAME,h:NM.host,z:NM.one,Z:NM.many}; // fixed placeholders (keys are case-sensitive)
const fill=(t,v={})=>t.replace(/\{(\w)\}/g,(_,x)=>FIXED_PH[x]??v[x]??'');
function line(k,v={}){const pool=L[k];let idx;
  if(v.kid&&CHEEKY[k]){const ok=pool.map((_,i)=>i).filter(i=>live(k,i,true)&&i!==bags[k+'#kid']);idx=pickOne(ok);bags[k+'#kid']=idx}
  else{if(!bags[k]||!bags[k].length)bags[k]=freshBag(k);idx=bags[k].pop()}
  remember(k,idx);const t=pool[idx];
  const out=new String(fill(t,v));
  let key=clipKey(k,idx),ok=true;
  if(/\{n\}/.test(t)){const ci=PCNAME.indexOf(v.n);if(ci<0)ok=false;else key+='-'+ci}
  if(/\{s\}/.test(t)){key+='-'+CATS.findIndex(c=>c.say===v.s)}
  if(/\{k\}/.test(t)){if(v.k>6)ok=false;else key+='-'+v.k}
  out.clip=ok?key:null;out.k=k;
  // Custom names have no recorded clip: with the clip backend, speak the name-free variant and keep the name in the caption only.
  if(!ok&&L[k+'_g']&&backend()==='clips'){const gp=L[k+'_g'],gi=idx%gp.length,gt=gp[gi];
    const g=new String(fill(gt,v));let gk=clipKey(k+'_g',gi);
    if(/\{s\}/.test(gt))gk+='-'+CATS.findIndex(c=>c.say===v.s);
    g.clip=gk;g.k=k;g.cap=String(out);return g}
  return out}
/* Coach tips: the first time each thing happens (ever, on this laptop), Jack says a one-line tip and a TIP bubble shows it.
   Remembered in localStorage; setup > More options > Coach tips turns them off or shows them again. */
const COACHK='grandquiz-coach';
const coachSeen=()=>{try{const o=JSON.parse(localStorage.getItem(COACHK)||'{}');return o&&typeof o==='object'?o:{}}catch(e){return{}}};
let tipQ=[];
function coach(id){if(!+F.coach||!L['coach_'+id])return false;const o=coachSeen();if(o[id])return false;o[id]=1;try{localStorage.setItem(COACHK,JSON.stringify(o))}catch(e){}
  if(!tipQ.some(t=>t.id===id))tipQ.push({id,l:line('coach_'+id)});emit('gq:coach',{id});return true}
let coachT=0;
function showTip(t){let el=$('coach');if(!el){el=document.createElement('div');el.id='coach';el.setAttribute('aria-hidden','true');document.body.appendChild(el)}
  el.innerHTML=`<b>Tip</b><span>${esc(String(t.cap||t))}</span>`;el.classList.remove('on');void el.offsetWidth;el.classList.add('on');clearTimeout(coachT);coachT=setTimeout(()=>el.classList.remove('on'),7000);
  if(F.host==='off')announce('Tip: '+String(t.cap||t))}
/* speak any queued tips (inside a host() chain, so they never talk over another line) */
async function tips(){while(tipQ.length){const t=tipQ.shift();showTip(t.l);await say(t.l,{kind:'rule'})}}

/* ---------- sound effects ---------- */
let AC=null;
function tone(seq){try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();const t0=AC.currentTime;
  for(const[f,st,du,type='sine',g=.15]of seq){const o=AC.createOscillator(),gn=AC.createGain();o.type=type;o.frequency.value=f;gn.gain.setValueAtTime(0,t0+st);gn.gain.linearRampToValueAtTime(g*VOL(),t0+st+.02);gn.gain.exponentialRampToValueAtTime(.001,t0+st+du);o.connect(gn).connect(AC.destination);o.start(t0+st);o.stop(t0+st+du+.05)}}catch(e){}}
const VOL=()=>F.sfx?1:0;
const SFX={
 tick:()=>tone([[900,0,.04,'square',.04]]),
 sting:()=>tone([[523,0,.18,'triangle'],[659,.09,.18,'triangle'],[784,.18,.3,'triangle']]),
 right:()=>tone([[660,0,.15],[880,.12,.35]]),
 wrong:()=>tone([[220,0,.25,'sawtooth',.06],[180,.15,.35,'sawtooth',.05]]),
 seal:()=>tone([[523,0,.15,'triangle'],[659,.12,.15,'triangle'],[784,.24,.15,'triangle'],[1047,.36,.5,'triangle']]),
 win:()=>tone([[523,0,.2],[659,.15,.2],[784,.3,.2],[1047,.45,.6],[784,.75,.2],[1047,.9,.8]]),
 timeup:()=>tone([[330,0,.6,'sawtooth',.07],[247,0,.6,'sawtooth',.05]]), /* time's-up horn (fx re-voices 330 saw as 'timeup') */
 lock:()=>tone([[196,0,.08,'square',.06]]) /* lock-in thunk (fx re-voices 196 square as 'lock') */
};
/* audio choreography switches (audio-director R1/R3 CHOICEs) */
const WIN_ORDER='band';        /* 'band': fanfare first, host win line waits (A, recommended) | 'host': host speaks at once */
const MC_SUSPENSE='seal';      /* lock-in pause before an MC reveal: 'seal' (live seal + final only, recommended) | 'all' | 'off' */
const MC_SUSPENSE_MS=900;
let lockQ=null;

/* ---------- voice ---------- */
let TTS=null;
(async()=>{try{TTS=await window.claude?.use?.('tts')}catch(e){TTS=null}if(TTS&&F.voice==='auto'&&$('sov').classList.contains('on')&&$('startBtn')){keepNames();setup()}})();
const SS=window.speechSynthesis||null;
function browserVoice(){if(!SS)return null;const vs=SS.getVoices().filter(v=>/^en/i.test(v.lang));
  /* offline-safe: on-device voices first (online "Natural"/Google voices go silent without a network), then en-US, en-GB, any English */
  const loc=vs.filter(v=>v.localService!==false),pool=loc.length?loc:vs;
  return pool.find(v=>/^en[-_]US/i.test(v.lang))||pool.find(v=>/^en[-_]GB/i.test(v.lang))||pool[0]||null}
if(SS)SS.onvoiceschanged=()=>{};
const backend=()=>{if(F.host==='off')return'none';const c=window.POLY_CLIPS?'clips':null;
  if((F.voice==='clips'||F.voice==='auto')&&c)return'clips';if((F.voice==='studio'||F.voice==='auto')&&TTS)return'studio';if(F.voice==='browser'||F.voice==='auto'||F.voice==='studio')return SS?'browser':'none';return'none'};
let gen=0,curAudio=null;const CLIP_FALLBACK_MS=12000; // clip-chain safety timeout until a clip's duration is known
const hostVol=()=>{const v=+F.hostVol;return isFinite(v)?Math.max(0,Math.min(1,v)):1}; // R1: host volume (gear > Sound)
function speakRaw(text,clip){
  const b=backend();
  stopLeftover(); // never let a previous line (e.g. one that hit its safety timeout) keep playing under a new one
  const myGen=gen;
  return new Promise(res=>{
    let done=false,to=0;const fin=()=>{if(!done){done=true;clearTimeout(to);res()}};
    const words=text.split(/\s+/).length;to=setTimeout(fin,Math.max(2500,words*520/F.rate+2500));
    if(b==='clips'&&Array.isArray(clip)){clip=clip.slice();clearTimeout(to);
      /* each clip advances the chain exactly once (onended, onerror, play() rejection or the safety timeout, whichever comes first);
         the safety timeout follows the clip's real length once its metadata loads, so a long clip is never cut off or overlapped */
      let prev=null;
      const next=()=>{if(prev){try{prev.pause()}catch(e){}prev=null}if(done||gen!==myGen)return fin();const c=clip.shift();if(!c)return fin();const a=new Audio(window.POLY_CLIPS[c]);curAudio=a;prev=a;a.playbackRate=F.rate;a.volume=hostVol();
        let adv=false,t=0;const go=ms=>{if(adv)return;adv=true;clearTimeout(t);if(ms)setTimeout(next,ms);else next()};
        t=setTimeout(()=>go(0),CLIP_FALLBACK_MS);
        a.onloadedmetadata=()=>{if(!adv&&isFinite(a.duration)&&a.duration>0){clearTimeout(t);t=setTimeout(()=>go(0),a.duration*1000/(a.playbackRate||1)+1500)}};
        a.onended=()=>go(c.startsWith('x-')?40:160);a.onerror=()=>go(0);const pr=a.play();if(pr&&pr.catch)pr.catch(()=>go(0))};
      next();return}
    if(b==='clips'&&clip&&window.POLY_CLIPS[clip]){
      const a=new Audio(window.POLY_CLIPS[clip]);curAudio=a;a.playbackRate=F.rate;a.volume=hostVol();a.onended=fin;
      a.onloadedmetadata=()=>{if(!done&&isFinite(a.duration)){clearTimeout(to);to=setTimeout(fin,a.duration*1000/F.rate+1500)}};
      // fall back to the browser voice only if this clip is still the live line (not paused by skip/stop)
      let fell=false;const fallback=()=>{if(fell||done||curAudio!==a||gen!==myGen)return fin();fell=true;curAudio=null;speakBrowser(text,fin)};
      a.onerror=fallback;const pr=a.play();if(pr&&pr.catch)pr.catch(fallback);return}
    if(b==='studio'){studioBusy=true;const sid=++studioId;const end=()=>{if(sid===studioId)studioBusy=false;fin()};try{TTS.speak(text,{voice:'buttery',rate:F.rate,language:'en'}).then(end,end)}catch(e){end()}return}
    if(b==='browser'||b==='clips'){speakBrowser(text,fin);return}
    setTimeout(fin,F.host==='off'?0:Math.min(2600,600+words*120));
  });
}
function speakBrowser(text,fin){if(!SS){setTimeout(fin,800);return}const u=new SpeechSynthesisUtterance(text);const v=browserVoice();if(v)u.voice=v;u.rate=F.rate;u.pitch=1;u.volume=hostVol();u.onend=fin;u.onerror=fin;SS.speak(u)}
let studioBusy=false,studioId=0;
// stop only what is actually still sounding (a plain cancel() right before speak() can swallow the next utterance in some browsers)
function stopLeftover(){if(curAudio){try{curAudio.pause()}catch(e){}curAudio=null}try{if(SS&&(SS.speaking||SS.pending))SS.cancel()}catch(e){}if(studioBusy){studioBusy=false;try{TTS&&TTS.stop()}catch(e){}}}
function stopVoice(){studioBusy=false;try{SS&&SS.cancel()}catch(e){}try{TTS&&TTS.stop()}catch(e){}if(curAudio){try{curAudio.pause()}catch(e){}curAudio=null}}
const CANCEL={};
async function say(text,{clip,kind}={}){
  if(text&&text.clip!==undefined&&clip===undefined)clip=text.clip;const capText=text&&text.cap?text.cap:null;text=text?String(text):text;
  const g=gen;if(F.host==='off'||!text)return;
  if(F.host==='lean'&&kind==='banter')return;
  cap(capText||text);$('cap').classList.add('talk');
  await speakRaw(text,clip);
  if(g!==gen)throw CANCEL;
  $('cap').classList.remove('talk');
}
// cancellable pause inside a host() chain: throws CANCEL if skip() ran while waiting
async function pause(ms){const g=gen;await sleep(ms);if(g!==gen)throw CANCEL}
function skip(){gen++;stopVoice();$('cap').classList.remove('talk');capHide()}
async function host(fn){try{await fn()}catch(e){if(e!==CANCEL)console.error(e)}}
let lastText='';
function capH(on){const r=document.documentElement;if(on){const h=$('cap').offsetHeight;if(h)r.style.setProperty('--caph',(h+24)+'px')}document.body.classList.toggle('capon',!!on)}
function cap(t){lastText=t;$('capt').innerHTML=`<b>${esc(NM.HOST)}</b>${esc(t)}`;$('cap').classList.add('on');capH(true)}
let capTimer=null;function capHide(){clearTimeout(capTimer);capTimer=setTimeout(()=>{if(!$('cap').classList.contains('talk')){$('cap').classList.remove('on');capH(false)}},1800)}
function banterOK(){if(F.host==='full')return true;if(F.host!=='bal')return false;S.bt=(S.bt||0)+1;return S.bt%2===1}

/* ---------- state ---------- */
let S=null,busy=false;
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
const BANK=Q.length+':'+(Q[0]?Q[0].id:'')+':'+(Q.length?Q[Q.length-1].id:'');
/* a save is only offered if its shape is sane; anything else is erased so a bad save can never break every launch */
const saveOK=s=>!!(s&&Array.isArray(s.players)&&s.players.length>=1&&s.players.length<=6&&s.players.every(p=>p&&typeof p.name==='string'&&p.seals&&typeof p.seals==='object')&&
  Number.isInteger(s.turn)&&s.turn>=0&&s.turn<s.players.length&&typeof s.phase==='string'&&s.set&&typeof s.set==='object'&&(s.q==null||(typeof s.q==='object'&&Number.isInteger(s.q.i))));
const dropSave=()=>{try{localStorage.removeItem(KEY)}catch(e){}};
const endDot=s=>/[.!?]$/.test(s)?s:s+'.';
/* a save is untrusted text: player colours always come from the fixed palette, and the verdict is plain text (legacy saves held HTML entities) */
const unent=t=>String(t).replace(/&(amp|lt|gt|quot|#39);/g,(m,k)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"})[k]);
const loadSaved=()=>{try{const s=JSON.parse(localStorage.getItem(KEY));if(!s||s.phase==='over')return null;if(!saveOK(s)){dropSave();return null}
  s.players.forEach((p,i)=>{p.col=PCOLS[i%PCOLS.length]});if(s.q&&s.q.verdict!=null)s.q.verdict=typeof s.q.verdict==='string'?unent(s.q.verdict):'';return s}catch(e){dropSave();return null}};
const board=$('board'),hub=$('hub');
board.insertAdjacentHTML('afterbegin',TILES.map((t,i)=>{const[r,c]=rc(i);const col=t.c!=null?CATS[t.c].col:'';
  return `<div class="tile ${t.t}" data-i="${i}" style="grid-area:${r}/${c};${col?'--c:'+col:''}" title="${esc(tileName(i))}">${ic(tileIc(t))}<div class="pawns"></div></div>`}).join(''));
const tileEls=[...board.querySelectorAll('.tile')];
$('legend').innerHTML=CATS.map(c=>`<span><i class="sw" style="--c:${c.col}">${ic(c.ic)}</i>${esc(c.name)}</span>`).join('')+`<span><i class="sw" style="--c:conic-gradient(#1b8ac2,#df3f78,#c88a07,#8752cf,#24944f,#e8701d,#1b8ac2)">${ic('mic')}</i>Host's Choice</span>`;

function draw(c,types,d){
  const k=`c${c}|${types.join('')}|${d}`;
  if(!S.decks[k]||!S.decks[k].length){
    let ids=Q.map((q,i)=>i).filter(i=>Q[i].c===c&&types.includes(Q[i].t)&&(d==='mix'||Q[i].d===+d));
    if(!ids.length)ids=Q.map((q,i)=>i).filter(i=>Q[i].c===c&&types.includes(Q[i].t));
    if(!ids.length)ids=Q.map((q,i)=>i).filter(i=>Q[i].c===c);
    S.decks[k]=shuffle(ids);
  }
  // Never repeat a question until every one in the pool has been asked (decks of different level/type share questions),
  // and never ask the same one twice in a row across a reshuffle.
  const dk=S.decks[k],seen=S.seen||(S.seen={});
  const free=()=>{for(let x=dk.length-1;x>=0;x--)if(!seen[dk[x]])return x;return -1};
  let j=free();
  if(j<0){dk.forEach(id=>{if(id!==S.lastQ)delete seen[id]});j=free();if(j<0)j=dk.length-1}
  const id=dk.splice(j,1)[0];seen[id]=1;S.lastQ=id;return id;
}
/* Lifeline token award, capped at 3. Returns true (and fires the toast event) only if a token was really added. */
function giveTok(p,why){if((p.tok||0)>=3)return false;p.tok=(p.tok||0)+1;emit('gq:token',{player:S.players.indexOf(p),why});if(S.set&&S.set.extras)coach('token');return true}
const sealCount=p=>p.seals.filter(Boolean).length;
/* Host callbacks: at most one per turn. S.tn counts turns; S.cbAt remembers the turn a callback was used. */
function cbOK(){if(S.cbAt===(S.tn||0))return false;S.cbAt=S.tn||0;return true}
/* Per-player stats for the end-of-game awards (lazily created so older saves still load). */
const st=p=>p.st||(p.st={q:0,ok:0,steals:0,hard:0,best:0,maxDef:0});
function trackDef(){const max=Math.max(...S.players.map(sealCount));S.players.forEach(pl=>{const a=st(pl);a.maxDef=Math.max(a.maxDef,max-sealCount(pl))})}
const pname=p=>p.name;

/* ---------- accessibility helpers ---------- */
const STRIP_NOW='\u25B6 NOW'; // CHOICE: standings-strip turn marker. Options: '\u25B6 NOW' (default), 'NOW', '\u25B6'
/* pawn letters: first initial, or two letters when two players share an initial */
function pawnInitials(){const nm=S.players.map(p=>String(p.name||'?').trim()),one=nm.map(n=>(n[0]||'?').toUpperCase());
  return one.map((x,i)=>one.filter(y=>y===x).length>1?(nm[i].slice(0,2)||'?').replace(/^./,c=>c.toUpperCase()):x)}
/* one persistent live region (#sr in body.html): rebuilt nodes never carry aria-live */
let srLast='';
function announce(t){const r=$('sr');if(!r||!t)return;r.textContent=String(t)}
/* overlays are modal: while any .ov is on, the header and board are inert (synchronous so focus() right after works) */
function syncModal(){const on=!!document.querySelector('.ov.on');for(const el of [document.querySelector('header.top'),document.querySelector('main.wrap')])if(el&&el.inert!==on)el.inert=on}
try{new MutationObserver(syncModal).observe(document.body,{subtree:true,attributes:true,attributeFilter:['class']})}catch(e){}
function focusEl(el){if(!el)return;syncModal();try{el.focus({preventScroll:true})}catch(e){}}
function focusCard(){const qc=$('qcard');qc.setAttribute('tabindex','-1');focusEl(qc)}
/* after a turn ends, the roll call ends, or a game resumes: the next action is rolling, so put focus there */
function focusRoll(){if(document.querySelector('.ov.on'))return;focusEl($('rollBtn'))}
/* closest-number guesses: accept "about 50", "$1,000", "~30"; null if it still is not a number */
function cleanGuess(v){let t=String(v??'').trim();if(!t)return'';
  t=t.replace(/^(about|around|roughly|approximately|approx\.?|maybe|nearly|almost|circa|ca\.|like|over|under)\s+/i,'').replace(/^[$~\u2248\u00a3\u20ac]+\s*/,'').replace(/,/g,'').trim();
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)?t:null}

/* setH: only touch the DOM when the markup really changed. render() runs on every die tick and walk step,
   and rebuilding unchanged parts made the browser redo style and layout for the whole board each time. */
function setH(el,h){if(el&&el._h!==h){el._h=h;el.innerHTML=h}}
function render(){
  if(!S)return;
  const p=S.players[S.turn];
  const ini=pawnInitials();
  tileEls.forEach((el,i)=>{setH(el._pw||(el._pw=el.querySelector('.pawns')),S.players.map((pl,j)=>pl.pos===i?`<i class="pawn" style="--pc:${pl.col}" title="${esc(pl.name)}">${esc(ini[j])}</i>`:'').join(''));
    el.classList.toggle('target',S.phase==='choose'&&S.targets.includes(i));
    el.classList.toggle('cur',i===p.pos&&S.phase!=='over');
    const tg=S.phase==='choose'&&S.targets.includes(i);el.tabIndex=tg?0:-1;
    if(tg){el.setAttribute('role','button');el.setAttribute('aria-label','Move here: '+tileName(i))}else{el.removeAttribute('role');el.removeAttribute('aria-label')}});
  trackDef();
  const face=S.roll||1,pips={1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]}[face];
  let act='';
  if(S.phase==='roll')act=`<button class="btn" id="rollBtn">Roll the die</button>`;
  if(S.phase==='choose'){const mv=S.moves||S.targets.map((to,j)=>({to,dir:j?-1:1}));
    act=mv.map(m=>{const i=m.to,t=TILES[i],back=m.dir<0;return `<button class="btn alt dir" data-go="${i}"><span class="sw" style="--c:${t.c!=null?CATS[t.c].col:t.t==='hc'?'#c88a07':'var(--line)'}"></span>${back?'&larr; ':''}${esc(tileName(i))}${m.nudge?' (+1)':''}${back?'':' &rarr;'}</button>`}).join('')}
  hub.style.setProperty('--pc',p.col);document.title=S.phase==='over'?'The Grand Quiz':`${p.name}'s turn · The Grand Quiz`;
  setH(hub,`<div class="who"><span class="dot" style="--pc:${p.col}"></span>${esc(p.name)}'s turn</div>
  <button class="die" id="die" aria-label="Die showing ${face}" ${S.phase==='roll'?'':'disabled'}><span class="face">${Array.from({length:9},(_,i)=>`<i class="${pips.includes(i)?'on':''}"></i>`).join('')}</span></button>
  <div class="status">${esc(S.msg||'')}</div><div class="row">${act}</div>`);
  setH($('players'),S.players.map((pl,i)=>`<div class="pl ${i===S.turn?'now':''}"><span class="dot" style="--pc:${pl.col}"></span><b>${esc(pl.name)}${pl.kid?' (kid)':''}<span class="tok" title="Lifeline tokens">${'<i></i>'.repeat(pl.tok||0)}</span>${pl.nudge?'<span class="nudge" title="Nudge: may move one extra square on the next roll">+1</span>':''}</b>
    <div class="seals">${CATS.map((c,j)=>`<span class="sl ${pl.seals[j]?'got':''}" style="--c:${c.col}" title="${esc(c.name)}">${pl.seals[j]?ic(c.ic):''}</span>`).join('')}</div></div>`).join(''));
  {let q=document.getElementById('qstrip');if(!q){q=document.createElement('div');q.id='qstrip';q.setAttribute('aria-label','Standings');document.body.appendChild(q)}
   /* the current player is marked with text (STRIP_NOW), not by colour alone */
   setH(q,S.players.length>1?S.players.map((pl,i)=>`<div class="qs ${i===S.turn?'now':''}" style="--pc:${pl.col}"><i></i>${i===S.turn?`<em class="qsnow">${STRIP_NOW}</em>`:''}<span>${esc(pl.name)}</span><b>${sealCount(pl)}/${S.set.target}</b></div>`).join(''):'')}
  if(S.msg&&S.msg!==srLast){srLast=S.msg;announce(S.msg)}
  $('goal').textContent=S.set.target===6?`First to collect all six ${NM.many} wins.`:`First to collect any ${S.set.target===3?'three':S.set.target===4?'four':S.set.target} ${NM.many} wins.`;
  if(!busy&&S.phase!=='moving')save(); /* save on settle: never per die tick or walk step */
}

/* ---------- turn flow ---------- */
let rollT=0,walkT=0,landT=0,undoSnap=null;
/* Cancel any die roll, token walk or list timer still running, so starting or resuming a game mid-animation cannot leak into the new game. */
function abortFlight(){clearInterval(rollT);clearInterval(walkT);clearTimeout(landT);clearInterval(tInt);walk=null;busy=false;undoSnap=null}
function roll(){
  if(!S||S.phase!=='roll'||busy)return;busy=true;skip();
  const die=$('die');die.classList.add('spin');let n=0;
  const t=rollT=setInterval(()=>{S.roll=1+Math.floor(Math.random()*6);SFX.tick();
    const pips={1:[4],2:[0,8],3:[0,4,8],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]}[S.roll];
    die.querySelectorAll('i').forEach((el,i)=>el.className=pips.includes(i)?'on':'');
    if(++n>=9){clearInterval(t);busy=false;const p=S.players[S.turn];
      // Medium-level reward ("nudge"): this roll may also move one extra square
      const r=S.roll,nud=!!p.nudge;p.nudge=false;
      S.moves=[{to:(p.pos+r)%N,dir:1,steps:r},{to:(p.pos-r+N)%N,dir:-1,steps:r}];
      if(nud)S.moves.push({to:(p.pos+r+1)%N,dir:1,steps:r+1,nudge:1},{to:(p.pos-r-1+N)%N,dir:-1,steps:r+1,nudge:1});
      S.targets=S.moves.map(m=>m.to);S.phase='choose';
      S.msg=`You rolled ${r}.${nud?' Nudge: you may move '+(r+1)+' instead.':''} Pick a glowing square or a button below.`;render();
      emit('gq:roll',{value:r,player:S.turn,nudge:nud});if(coach('roll'))host(tips)}},70);
}
let walk=null; // {finish} while a token is walking; skippable
function move(dest){
  if(!S||S.phase!=='choose'||busy)return;
  const p=S.players[S.turn];
  const m=(S.moves||[]).find(x=>x.to===dest)||{to:dest,dir:dest===S.targets[0]?1:-1,steps:S.roll};
  const from=p.pos;let steps=m.steps;
  S.phase='moving';S.walkTo=m.to;S.msg='Moving…';render();save();busy=true; /* one save at walk start (render skips saving while moving) */ // walkTo: lets a resumed save finish this move
  emit('gq:move',{player:S.turn,from,to:m.to,steps:m.steps,dir:m.dir});
  let t=0;const done=()=>{clearInterval(t);walk=null;p.pos=m.to;busy=false;render();landT=setTimeout(land,reduced()?0:STEP_MS)};
  if(reduced()){done();return}
  t=walkT=setInterval(()=>{p.pos=(p.pos+m.dir+N)%N;SFX.tick();render();emit('gq:step',{player:S.turn,pos:p.pos});if(--steps<=0)done()},STEP_MS);
  walk={finish:done};
}
function land(){
  const p=S.players[S.turn],t=TILES[p.pos];emit('gq:land',{player:S.turn,pos:p.pos});
  if(t.t==='again'){S.phase='roll';S.roll=0;S.msg=`Free roll! ${p.name}, roll again.`;render();focusRoll();host(()=>say(line('again'),{kind:'banter'}));return}
  if(t.t==='hc')coach('hc');else if(t.t==='seal'&&!p.seals[t.c])coach('badge');
  if(t.t==='hc'){const c=Math.floor(Math.random()*6);return ask({c,seal:false,hc:true,types:SPECIAL,d:p.kid?1:S.set.diff})}
  const sealQ=t.t==='seal'&&!p.seals[t.c];
  // Opponents pick: on the seal that would win the game, the other players choose which missing subject it comes from
  if(sealQ&&!p.kid&&S.set.extras&&S.players.length>1&&sealCount(p)===S.set.target-1){const miss=p.seals.map((x,j)=>x?-1:j).filter(j=>j>=0);
    if(miss.length>1){S.phase='oppick';S.op={miss};render();showOpPick();return}}
  if(sealQ)return sealGo(t.c);
  if(p.kid)return ask({c:t.c,seal:t.t==='seal',d:1});
  if(S.set.extras&&S.set.diff==='mix'&&!sealQ){S.phase='level';S.lv={c:t.c};render();showLevel(t.c);return}
  ask({c:t.c,seal:t.t==='seal',d:sealQ&&S.set.diff==='mix'?3:S.set.diff});
}
/* Winning-seal attempt in subject c (c is a subject the player has not won yet). */
/* Wager question level in mixed-difficulty games (CHOICE: 2 = Medium, recommended; 1 = Easy makes the wager a no-brainer). */
const WAGER_LEVEL=2;
function sealGo(c){
  const p=S.players[S.turn];
  if(p.kid)return ask({c,seal:true,d:1});
  // Final wager: on a would-be winning seal, trade one held seal for an easier question
  const safeD=S.set.diff==='mix'?3:+S.set.diff;
  if(S.set.extras&&sealCount(p)===S.set.target-1&&sealCount(p)>0&&safeD>1){S.phase='wager';S.wg={c,safe:safeD,easy:S.set.diff==='mix'?WAGER_LEVEL:safeD-1};render();showWager();return}
  ask({c,seal:true,d:S.set.diff==='mix'?3:S.set.diff});
}
function showOpPick(){
  const p=S.players[S.turn],miss=S.op.miss;
  cardCol(p.col);
  $('qcard').innerHTML=`<div class="qh">${ic('star')}Final ${esc(NM.one)}<span class="tag">Rivals choose</span></div><div class="qb">
  <p class="note" style="margin:0 0 6px"><span class="dot" style="--pc:${p.col};display:inline-block;vertical-align:-3px"></span> ${esc(p.name)} is one ${esc(NM.one)} from victory</p>
  <p class="qt">Everyone else: pick the subject for ${esc(p.name)}'s winning ${esc(NM.one)}.</p>
  <div class="oppick">${miss.map(j=>`<button class="btn oppk" data-op="${j}" style="--c:${CATS[j].col};--ct:${tcol(CATS[j].col)}">${ic(CATS[j].ic)}${esc(CATS[j].name)}</button>`).join('')}</div></div>`;
  $('qov').classList.add('on');focusCard();
  host(()=>say(line('oppick',{n:p.name})));
}
function opPick(c){if(!S||S.phase!=='oppick'||!S.op||!S.op.miss.includes(c))return;skip();S.op=null;SFX.lock();
  emit('gq:pick',{player:S.turn,cat:c});sealGo(c)}
function showWager(){
  const w=S.wg,cat=CATS[w.c],p=S.players[S.turn];
  cardCol(cat.col);
  $('qcard').innerHTML=`<div class="qh">${ic('star')}${esc(cat.name)} ${esc(NM.one)}<span class="tag">Final wager</span></div><div class="qb">
  <p class="note" style="margin:0 0 6px"><span class="dot" style="--pc:${p.col};display:inline-block;vertical-align:-3px"></span> ${esc(p.name)}</p>
  <p class="qt">This ${esc(NM.one)} wins the game. Play it safe, or wager a ${esc(NM.one)}?</p>
  <div class="pick" style="grid-template-columns:1fr 1fr"><button class="btn alt" data-wg="0">Play it safe<small>${DIFF[w.safe]} question</small></button><button class="btn" data-wg="1">Wager a ${esc(NM.one)}<small>${DIFF[w.easy]} question, but a miss costs you one ${esc(NM.one)}</small></button></div></div>`;
  $('qov').classList.add('on');focusCard();emit('gq:wager',{player:S.turn,stage:'offer'});
  coach('wager');host(async()=>{await say(line('wager'));await tips()});
}
function showLevel(c){
  const cat=CATS[c],p=S.players[S.turn];
  cardCol(cat.col);
  $('qcard').innerHTML=`<div class="qh">${ic(cat.ic)}${esc(cat.name)}<span class="tag">Pick your level</span></div><div class="qb">
  <p class="note" style="margin:0 0 6px"><span class="dot" style="--pc:${p.col};display:inline-block;vertical-align:-3px"></span> ${esc(p.name)}</p>
  <p class="qt">How brave are you feeling?</p>
  <div class="pick"><button class="btn alt" data-lv="1">Easy<small>Roll again</small></button><button class="btn alt" data-lv="2">Medium<small>Roll again + nudge</small></button><button class="btn" data-lv="3">Hard<small>+ lifeline token</small></button></div></div>`;
  $('qov').classList.add('on');focusCard();
  host(async()=>{await say(`${cat.say}.`,{clip:`subj-${c}`});if(!S.lvTold){S.lvTold=1;await say(line('levelpick'))}});
}
function ask({c,seal,hc=false,types,d,lv=0,quiet=false,pre=null,wager=false}){
  const p=S.players[S.turn];
  types=types||REG;
  const i=draw(c,types,d),q=Q[i];
  S.q={i,id:q.id,c,seal,hc,d,lv,wager,opts:isChoice(q)?optsFor(q):[],picked:null,tried:[],gone:[],shown:false,clue:q.t==='ladder'?1:0,guesses:{},stealer:null,done:false,ok:null,timer:0,stole:false};
  S.phase='question';render();showQ();
  const cat=CATS[c],q2=Q[i];
  const final=seal&&!p.seals[c]&&sealCount(p)===S.set.target-1;
  emit('gq:question',{type:q.t,cat:c,level:q.d,seal:!!(seal&&!p.seals[c]),hc,final,player:S.turn});coach('question');
  host(async()=>{
    if(!final)SFX.sting();
    if(pre)await say(pre);
    if(hc)await say(line('hc'));
    if(final){await pause(1500);await say(line('final',{n:p.name}),{kind:'banter'})}
    else if(seal&&!p.seals[c])await say(`${cat.say} ${NM.one} question.`,{clip:`seal-${c}`});
    else if(!hc&&!quiet)await say(`${cat.say}, ${DIFF[q2.d].toLowerCase()}.`,{clip:`subj-${c}-${q2.d}`});
    if(q2.d===3&&!(seal&&!p.seals[c]))await say(line('hard'),{kind:'banter'});
    if(p.kid&&Math.random()<.3)await say(line('kid'),{kind:'banter'});
    await tips();
    await readQ();
  });
}
function spokenQ(q,s){
  const o=s.opts.filter((_,j)=>!s.gone.includes(j));
  const short=o.length&&o.every(x=>x.split(/\s+/).length<=6);
  switch(q.t){
    case'tf':return`True or false: ${q.q}`;
    case'ladder':return`Clue ${s.clue}: ${q.q.split(' ~ ')[s.clue-1]}`;
    case'closest':return`${q.q} ${line('closest')}`;
    case'list':return q.q;
    case'odd':return`Odd one out. Is it ${s.opts.slice(0,-1).join(', ')}, or ${s.opts[s.opts.length-1]}?`;
    case'first':return q.q;
    default:return S.set.mode==='mc'&&short?`${q.q} Is it ${s.opts.map((x,j)=>`${LET[j]}, ${x}`).slice(0,-1).join('; ')}; or ${LET[s.opts.length-1]}, ${s.opts[s.opts.length-1]}?`:q.q;
  }
}
/* answer choices in the recorded voice: each choice text is its own clip (o-<slug>), chained after the question clip with short
   connector clips. Used only when every clip in the chain exists; otherwise the question clip plays alone and choices stay on screen. */
const optKey=t=>'o-'+String(t).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60);
function choiceChain(q,s,k){
  if(!k||!window.POLY_CLIPS)return k;const o=s.opts;if(!o.length)return k;
  const short=o.every(x=>x.split(/\s+/).length<=6),odd=q.t==='odd';
  if(!odd&&!(S.set.mode==='mc'&&short&&!['tf','first','closest','list'].includes(q.t)))return k;
  const ch=[k];o.forEach((x,j)=>{const last=j===o.length-1;ch.push(odd?(j===0?'x-isit':last?'x-or':null):(j===0?'x-isit-a':last?'x-or-'+LET[j].toLowerCase():'x-'+LET[j].toLowerCase()));ch.push(optKey(x))});
  const c=ch.filter(Boolean);return c.every(x=>window.POLY_CLIPS[x])?c:k}
async function readQ(){if(!S||!S.q)return;const q=Q[S.q.i];const k=!q.id?null:q.t==='ladder'?`${q.id}-c${S.q.clue}`:`${q.id}-ask`;
  await say(spokenQ(q,S.q),{clip:choiceChain(q,S.q,k)})}

function showQ(){
  const s=S.q,q=Q[s.i],c=CATS[s.c],p=S.players[S.turn],done=s.done;
  const answerer=s.stealer!=null?S.players[s.stealer]:p;
  const tags=[DIFF[q.d],TNAME[q.t]];if(s.hc)tags.unshift("Host's Choice");if(s.seal)tags.push(p.seals[s.c]?`${NM.One} (already won)`:`${NM.One} question`);
  let top=`<p class="qt">${esc(q.t==='tf'?'True or false: '+q.q:q.q)}</p>`,body='',foot='';
  const choiceMode=isChoice(q)&&(S.set.mode==='mc'||['tf','first','odd'].includes(q.t));
  if(q.t==='ladder'){const cl=q.q.split(' ~ ');top=`<p class="note" style="margin:0 0 4px">Who or what am I? Answer early for bragging rights.</p><ol class="clues">${cl.slice(0,done?4:s.clue).map(x=>`<li>${esc(x)}</li>`).join('')}</ol>`}
  if(choiceMode&&s.table&&s.table.open&&!done){
    const voters=S.players.length-1,tot=s.table.v.reduce((x,y)=>x+y,0);
    top+=`<p class="note tnote">Ask the table: on three, everyone except ${esc(p.name)} points at an answer. Tap each answer once per person pointing at it (${tot} of ${voters} vote${voters===1?'':'s'}).</p>`;
    body=`<div class="${q.t==='tf'||q.t==='first'?'tf':''}">`+s.opts.map((o,j)=>`<button class="opt tv" data-tv="${j}" ${s.gone.includes(j)||s.tried.includes(j)||tot>=voters?'disabled':''}><kbd>${q.t==='tf'||q.t==='first'?j+1:LET[j]}</kbd>${esc(o)}<span class="tcount">${s.table.v[j]||''}</span></button>`).join('')+`</div>`;
    foot=`<button class="btn alt" id="tableReset">Reset votes</button><button class="btn" id="tableDone">Show the results</button>`;
  }else if(choiceMode){
    const tv=s.table&&!s.table.open?s.table.v:null,tmax=tv?Math.max(1,...tv):1;
    if(tv)top+=`<div class="tchart" aria-label="The table's votes">${s.opts.map((o,j)=>`<div class="tbar"><kbd>${q.t==='tf'||q.t==='first'?j+1:LET[j]}</kbd><span class="tb"><i style="--w:${tv[j]/tmax*100}%"></i></span><b>${tv[j]}</b></div>`).join('')}</div>`;
    body=`<div class="${q.t==='tf'||q.t==='first'?'tf':''}">`+s.opts.map((o,j)=>{let cl='';if(done){if(o===q.a)cl='right';else if(j===s.picked||s.tried.includes(j))cl='wrong'}else if(s.tried.includes(j))cl='tried';if(s.gone.includes(j))cl+=' gone';
      const by=s.by&&s.by[j]!=null?S.players[s.by[j]]:null,mk=done&&o===q.a?'<span class="mark ok" aria-label="correct">✓</span>':(done||s.tried.includes(j))&&by?'<span class="mark no" aria-label="wrong">✗</span>':'';
      return `<button class="opt ${cl}" data-o="${j}" ${done||s.tried.includes(j)||s.gone.includes(j)?'disabled':''}><kbd>${q.t==='tf'||q.t==='first'?j+1:LET[j]}</kbd><span class="otx">${esc(o)}</span>${by?`<small class="who"><span class="dot" style="--pc:${by.col}"></span>${esc(by.name)}</small>`:''}${mk}</button>`}).join('')+`</div>`;
    if(q.t==='ladder'&&!done&&s.clue<4)foot+=`<button class="btn alt" id="clueBtn">Next clue</button>`;
    if(done)foot+=`<button class="btn" id="contBtn">Continue</button>`;
  }else if(q.t==='closest'){
    const unit=q.w[0]?' '+q.w[0]:'';
    if(!done){body=`<div class="guess">${S.players.map((pl,j)=>`<label><span class="dot" style="--pc:${pl.col}"></span><input inputmode="decimal" id="g${j}" value="" data-v="${esc(s.guesses[j]??'')}" class="${s.guesses[j]?'hid':''}" placeholder="${s.guesses[j]?'Locked in ✓':'Guess'+unit}" aria-label="${esc(pl.name)} guess, hidden from other players">${esc(pl.name)}</label>`).join('')}</div>`;foot=`<button class="btn" id="lockBtn">Lock in guesses</button>`}
    else{const best=closestWinners(q,s);body=numberLine(q,s,best)+`<div class="ans">${esc(q.a)}${esc(unit)}</div><div class="guess">${S.players.map((pl,j)=>`<span class="${best.includes(j)?'win':''}"><span class="dot" style="--pc:${pl.col};display:inline-block;vertical-align:-3px"></span> ${esc(pl.name)}: ${esc(s.guesses[j]??'no guess')}${best.includes(j)?' ✓ closest':''}</span>`).join('')}</div>`;foot=`<button class="btn" id="contBtn">Continue</button>`}
  }else if(q.t==='list'){
    if(!s.shown){const secs=listSecs(),tm=s.tmax||secs||20;
      if(!secs&&!s.timer){body=`<p class="note">Everyone listens while ${esc(p.name)} names as many as possible. No time limit: reveal the list when ${esc(p.name)} is done.</p>`;foot=`<button class="btn" id="showBtn">Show the list</button>`}
      else{body=s.timer?`<div class="timer"><i id="tbar" style="width:${s.timer/tm*100}%"></i></div><p class="note">${s.timer} seconds left.${s.tgo?' Say them out loud!':' The clock starts when the host finishes.'}</p>`:`<p class="note">Everyone listens while ${esc(p.name)} names as many as possible in ${secs} seconds.</p>`;foot=s.timer?`<button class="btn alt" id="showBtn">Stop and reveal</button>`:`<button class="btn" id="goBtn">Start ${secs} seconds</button>`}}
    else{body=`<div class="ans">${esc(q.a.split(/\s*,\s*/).join(' · '))}</div><p class="note">Did ${esc(p.name)} name at least half of them?</p>`;foot=done?`${undoSnap&&s.judged?'<button class="btn lite" id="undoBtn">Undo answer</button>':''}<button class="btn" id="contBtn">Continue</button>`:`<button class="btn alt" data-judge="0">Fewer than half</button><button class="btn" data-judge="1">Half or more</button>`}
  }else{
    body=s.shown?`<div class="ans">${esc(q.a)}</div>`:`<p class="note">Say your answer out loud, then reveal it.</p>`;
    foot=done?`${undoSnap&&s.judged?'<button class="btn lite" id="undoBtn">Undo answer</button>':''}<button class="btn" id="contBtn">Continue</button>`:s.shown?`<button class="btn alt" data-judge="0">Got it wrong</button><button class="btn" data-judge="1">Got it right</button>`:`${q.t==='ladder'&&s.clue<4?'<button class="btn alt" id="clueBtn">Next clue</button>':''}<button class="btn" id="showBtn">Show answer</button>`;
  }
  if(done){const fid=qKey(q);foot=`<button class="btn lite" id="flagBtn"${flagged(fid)?' disabled':''}>${flagged(fid)?'Noted, thanks':'Doesn\'t look right?'}</button>`+foot}
  let lifes='';
  if(!done&&S.set.extras&&s.stealer==null&&(p.tok||0)>0&&!(s.table&&s.table.open)){
    const can5050=choiceMode&&s.opts.length===4&&!s.gone.length;
    lifes=`<div class="lifes">${can5050?`<button class="btn alt" id="l50">Lifeline: 50:50</button>`:''}${!s.picked&&!s.tried.length&&!s.shown?`<button class="btn alt" id="lswap">Lifeline: swap question</button>`:''}${choiceMode&&S.players.length>1&&!p.tableUsed&&!s.table&&!s.tried.length?`<button class="btn alt" id="ltable">Lifeline: ask the table</button>`:''}</div>`;
  }
  let verdict='';
  if(s.stealer!=null&&!done)verdict=`Steal attempt: ${esc(answerer.name)}`;
  if(done)verdict=esc(s.verdict||''); /* stored as plain text */
  const fact=done&&q.f?`<p class="fact"><b>Did you know?</b> ${esc(q.f)}</p>`:'';
  cardCol(c.col);
  $('qcard').innerHTML=`<div class="qh">${ic(s.hc?'mic':c.ic)}${esc(c.name)}<span class="heat h${q.d}" role="img" aria-label="Difficulty: ${DIFF[q.d]}" title="${DIFF[q.d]}"><i></i><i></i><i></i></span><span class="tag">${tags.map(esc).join(' · ')}</span></div>
  <div class="qb"><p class="note" style="margin:0 0 6px"><span class="dot" style="--pc:${answerer.col};display:inline-block;vertical-align:-3px"></span> ${esc(answerer.name)}${s.stealer!=null?' (stealing)':''}</p>
  ${top}${body}<div class="verdict">${verdict}</div>${fact}${lifes}<div class="foot">${foot}</div></div>`;
  $('qov').classList.add('on');
  if(done){const cb=$('contBtn');if(cb)try{cb.scrollIntoView({block:'nearest'})}catch(e){}}
  /* never park focus on an answer or verdict button, or Enter would answer/judge by itself; focus the card instead so Tab starts there */
  /* closest-number: focus the answering player's guess box (or the first one still open) so typing works straight away */
  const gi=q.t==='closest'&&!done?($('qcard').querySelector(`#g${S.turn}:not(.hid)`)||$('qcard').querySelector('.guess input:not(.hid)')):null;
  const f=gi||$('qcard').querySelector(done?'#contBtn':'#tableDone,#lockBtn,#goBtn,#showBtn');if(f)focusEl(f);else focusCard()
}
const numG=(s,j)=>parseFloat(String(s.guesses[j]??'').replace(/,/g,''));
function underWinner(q,s){const a=+q.a;let best=-Infinity,w=null;S.players.forEach((_,j)=>{const g=numG(s,j);if(!isNaN(g)&&g<=a&&g>best){best=g;w=j}});return w}
/* Closest-number reveal: guesses slide onto a number line, then the true answer drops in. */
function numberLine(q,s,best){
  const a=+q.a,gs=S.players.map((pl,j)=>({pl,j,v:numG(s,j)})).filter(g=>!isNaN(g.v));if(isNaN(a))return'';
  let lo=Math.min(a,...gs.map(g=>g.v)),hi=Math.max(a,...gs.map(g=>g.v));const span=(hi-lo)||Math.abs(a)||1;lo-=span*.08;hi+=span*.08;
  const x=v=>((v-lo)/(hi-lo)*100).toFixed(2),fmt=v=>v.toLocaleString();
  return `<div class="nl" aria-hidden="true"><div class="nltrack"></div>${gs.map((g,k)=>`<div class="nldot ${best.includes(g.j)?'best':''}" style="--x:${x(g.v)}%;--pc:${g.pl.col};--d:${(k*.12).toFixed(2)}s;--row:${k%2}"><i></i><span>${esc(g.pl.name)}: ${esc(fmt(g.v))}</span></div>`).join('')}<div class="nlans" style="--x:${x(a)}%"><i></i><b>${esc(fmt(a))}</b></div></div>`}
function closestWinners(q,s){const a=+q.a;let best=Infinity,w=[];S.players.forEach((_,j)=>{const g=parseFloat(String(s.guesses[j]??'').replace(/,/g,''));if(isNaN(g))return;const d=Math.abs(g-a);if(d<best-1e-9){best=d;w=[j]}else if(Math.abs(d-best)<1e-9)w.push(j)});return w}

function pick(j){
  const s=S.q;if(S.phase!=='question'||s.done)return;const q=Q[s.i];
  if(s.tried.includes(j)||s.gone.includes(j)||(s.table&&s.table.open))return;
  if(lockQ===s)return;
  skip();
  if(MC_SUSPENSE!=='off'&&lockQ!==true&&(MC_SUSPENSE==='all'||(s.seal&&!S.players[S.turn].seals[s.c]))){ /* lock-in thunk, a beat of suspense, then the reveal */
    lockQ=s;SFX.lock();$('qcard').querySelectorAll('[data-o]').forEach(o=>{o.disabled=true;if(+o.dataset.o===j)o.classList.add('lockin')});
    setTimeout(()=>{if(lockQ!==s)return;lockQ=null;if(!S||S.q!==s||s.done||S.phase!=='question')return;lockQ=true;try{pick(j)}finally{lockQ=null}},MC_SUSPENSE_MS);return}
  const right=s.opts[j]===q.a;s.by=s.by||{};s.by[j]=s.stealer!=null?s.stealer:S.turn;
  if(right){s.picked=j;finish(s.stealer==null,true);return}
  s.tried.push(j);
  const left=s.opts.map((_,k)=>k).filter(k=>!s.tried.includes(k)&&!s.gone.includes(k));
  if(s.stealer==null&&S.set.extras&&S.players.length>1&&left.length>1&&q.t!=='tf'&&q.t!=='first'){
    s.stealer=stealerFor();SFX.wrong();save();showQ();announce(`Wrong. Steal attempt: ${S.players[s.stealer].name}.`);
    emit('gq:steal',{player:s.stealer,stage:'open'}); /* no gq:answer yet: one gq:answer per question, sent when it resolves */
    coach('steal');host(async()=>{await say(line('wrong',{kid:S.players[S.turn].kid}));await say(line('steal',{n:S.players[s.stealer].name}));await tips()});return;
  }
  s.picked=j;finish(false,false);
}
function finish(activeOk,anyRight){
  const s=S.q,q=Q[s.i],p=S.players[S.turn];
  s.done=true;s.ok=activeOk;
  if(s.stealer!=null&&anyRight){s.stole=true;s.stoleTok=giveTok(S.players[s.stealer],'steal')}
  {const a=st(p);a.q++;if(activeOk)a.ok++;
   if(s.stealer!=null){const b=st(S.players[s.stealer]);b.q++;if(s.stole){b.ok++;b.steals++}}}
  if(q.t==='closest'){const w=closestWinners(q,s),u=underWinner(q,s);s.verdict=w.length?`Closest: ${w.map(j=>S.players[j].name).join(' and ')}.`:'No guesses.';
    // "Didn't go over" bonus: closest guess at or under the answer earns a lifeline token, if that player wasn't closest anyway (never affects seals)
    s.under=u!=null&&!w.includes(u)&&S.set.extras?u:null;
    if(s.under!=null){const up=S.players[s.under];s.underTok=giveTok(up,'under');s.verdict+=` Didn't go over: ${up.name}${s.underTok?' (+1 token)':''}.`}
    emit('gq:closest',{answer:+q.a,guesses:S.players.map((_,j)=>({player:j,value:numG(s,j)})).filter(g=>!isNaN(g.value)),winner:w,under:s.under})}
  else s.verdict=activeOk?'Correct!':(s.stole?`Stolen by ${S.players[s.stealer].name}!`:(isChoice(q)||q.t==='list'?`The answer: ${q.a}.`:''));
  save();
  (activeOk||s.stole?SFX.right:SFX.wrong)();
  showQ();
  {const v=$('qcard').querySelector('.verdict'),vt=v&&v.textContent.trim();if(vt){clearTimeout(capTimer);cap(vt);announce(vt)}}
  emit('gq:answer',{correct:!!activeOk,player:s.stealer!=null?s.stealer:S.turn,cat:s.c,stolen:!!s.stole,stealer:s.stealer});
  if(s.stole)emit('gq:steal',{player:s.stealer,stage:'stolen'});else if(s.stealer!=null)emit('gq:steal',{player:s.stealer,stage:'failed',failed:true});
  host(async()=>{
    await pause(350); // cancellable: a fast Continue must not let this stale reveal speak over the next line
    if(q.t==='closest'){const w=closestWinners(q,s);await say(endDot(`The answer is ${q.a}${q.w[0]?' '+q.w[0]:''}`),{clip:q.id?q.id+'-reveal':null});for(const j of w)await say(line('closestwin',{n:S.players[j].name}));if(s.under!=null&&s.underTok)await say(line('under',{n:S.players[s.under].name}),{kind:'banter'})}
    else if(activeOk)await say(s.usedLife&&banterOK()&&cbOK()?line('cb_lifeline',{n:p.name}):line('right'));
    else if(s.stole){const sp=S.players[s.stealer],k=st(sp).steals;await say(k>=2&&cbOK()?line('cb_steals',{n:sp.name,k}):stolenLine(sp.name,s.stoleTok))}
    else{if(s.stealer==null)await say(line('wrong',{kid:p.kid}));await say(endDot(`The answer is ${q.a}`),{clip:q.id?q.id+'-reveal':null})}
    if(q.f&&(F.host==='full'||(F.host==='bal'&&(q.d===3||Math.random()<.5))))await say(q.f,{clip:q.id?q.id+'-fact':null});
  });
}
/* The stolen pool has a variant that promises a token: at the token cap, draw a variant that doesn't. */
function stolenLine(n,paid){let l=line('stolen',{n});for(let i=0;i<4&&!paid&&/token/i.test(l);i++)l=line('stolen',{n});return l}
function lockGuesses(){const s=S.q;if(!s||s.done)return;let bad=null;
  S.players.forEach((_,j)=>{const el=$('g'+j);if(el){const v=el.value.trim()||el.dataset.v||'',c=cleanGuess(v);if(c===null){if(!bad)bad=el;s.guesses[j]='';el.value='';el.dataset.v='';el.classList.remove('hid');el.placeholder='Numbers only';el.setAttribute('aria-invalid','true');
      const lb=el.closest('label');if(lb&&!lb.querySelector('.gbad'))lb.insertAdjacentHTML('beforeend','<small class="gbad">Numbers only</small>')}else s.guesses[j]=c}});
  /* a guess that is not a number never locks silently: say so next to the box and keep the question open */
  if(bad){save();announce('Numbers only. Type a number for '+(bad.getAttribute('aria-label')||'').replace(/ guess.*$/,'')+'.');focusEl(bad);return}
  SFX.lock();skip();
  const w=closestWinners(Q[s.i],s);finish(w.includes(S.turn),w.length>0)}
/* Undo for a mis-tapped verdict: the host's "Got it right/wrong" tap can be reversed until Continue is pressed. */
function judge(ok){const s=S.q;if(!s||s.done||S.phase!=='question')return;skip();try{undoSnap=JSON.stringify(S)}catch(e){undoSnap=null}s.shown=true;s.judged=1;finish(ok,ok)}
function undoJudge(){if(!undoSnap)return;const sv=JSON.parse(undoSnap);undoSnap=null;skip();S=sv;render();showQ();emit('gq:undo',{id:S.q?S.q.id:null,player:S.turn})}
let tInt=null;
/* Rapid-list timer: setup choice Normal 20 s / Relaxed 40 s / Off (0). Kid players always get the relaxed time. */
const LIST_RELAXED=40;
function listSecs(){if(!S)return 20;const t=S.set.timer==null?20:+S.set.timer;if(!t)return 0;const p=S.players[S.turn];return p&&p.kid?Math.max(t,LIST_RELAXED):t}
function startList(){const s=S.q,secs=listSecs();if(!secs){s.shown=true;save();showQ();return}s.timer=s.tmax=secs;s.tgo=false;showQ();skip();clearInterval(tInt);
  /* the countdown starts only once the host's "Go!" line has finished (or was skipped) */
  const go=()=>{if(!S||S.q!==s||s.shown||s.tgo)return;s.tgo=true;const b0=$('tbar');if(b0)b0.parentElement.nextElementSibling.textContent=s.timer+' seconds left. Say them out loud!';clearInterval(tInt);
  tInt=setInterval(()=>{if(!S||!S.q||S.q!==s){clearInterval(tInt);return}if($('sov').classList.contains('on'))return; /* paused while the setup overlay is open */s.timer--;if(s.timer<=5&&s.timer>0)SFX.tick();
    if(s.timer<=0){clearInterval(tInt);s.shown=true;SFX.timeup();showQ();skip();host(async()=>{await pause(700);await say("Time! Here's the full list.",{clip:'h-time'})});return}
    const b=$('tbar');if(b){b.style.width=(s.timer/secs*100)+'%';b.parentElement.nextElementSibling.textContent=s.timer+' seconds left. Say them out loud!'}},1000)};
  /* the recorded line says "twenty seconds"; other lengths use a spoken variant (no recorded clip yet) */
  coach('list');host(async()=>{try{await tips();await say(secs===20?line('list'):secs===40?line('list40'):`You have ${secs} seconds. Ready? Go!`)}finally{go()}})}
function resolveTurn(){
  if(!S||!S.q||!S.q.done||S.phase!=='question')return;undoSnap=null;
  const s=S.q,p=S.players[S.turn],c=s.c,cat=CATS[c],ok=s.ok;
  $('qov').classList.remove('on');skip();
  const lines=[];
  if(s.wager)emit('gq:wager',{player:S.turn,stage:ok?'won':'lost'});
  if(ok){
    p.streak=(p.streak||0)+1;st(p).best=Math.max(st(p).best,p.streak);
    if(p.streak>=3)emit('gq:streak',{player:S.turn,n:p.streak});
    const liveSeal=s.seal&&!p.seals[c]; // an already-won seal tile is an ordinary question, so level rewards still apply
    if(s.lv===3&&!liveSeal&&!s.usedLife&&S.set.extras)giveTok(p,'hard'); // a lifeline on Hard forfeits the Hard token (no free refund)
    // Hot-streak reward: the 4th correct answer in a row earns a lifeline token (once per run, capped at 3 tokens)
    const streakTok=p.streak===4&&S.set.extras&&giveTok(p,'streak');
    if(s.lv===2&&!liveSeal&&S.set.extras){p.nudge=true;if(!S.ndTold){S.ndTold=1;lines.push(line('nudge'))}}
    if(s.seal&&!p.seals[c]){
      p.seals[c]=true;if(sealCount(p)<S.set.target)SFX.seal();emit('gq:seal',{player:S.turn,cat:c}); /* winning seal: the win jingle alone */
      if(sealCount(p)>=S.set.target){S.phase='over';S.q=null;render();showWin(p);return}
      const rn=bumpRound()?ROUND_NAMES[S.round]:null;
      const fh=rn&&S.round===3?finalHelp():null;if(fh){lines.push(fh.l);S.fhMsg=fh.msg}
      S.msg=`${p.name} won the ${cat.name} ${NM.one}!`;lines.push(line('seal',{n:p.name,s:cat.say}));if(streakTok)lines.push(line('streaktok',{n:p.name}));
      if(!p.cbCome&&st(p).maxDef>=2&&S.players.every(o=>sealCount(o)<=sealCount(p))&&cbOK()){p.cbCome=1;lines.push(line('cb_comeback',{n:p.name}))}
      if(S.set.extras){nextPlayer(lines,rn?rn+'!'+(S.fhMsg?' '+S.fhMsg:''):undefined);S.fhMsg=null;return}
      S.msg+=`${rn?' '+rn+'!':''} Roll again.`;
    }else{S.msg=`Correct! ${p.name}, roll again.${streakTok?' Four in a row: a free lifeline token!':''}`;if(streakTok)lines.push(line('streaktok',{n:p.name}));else if(p.streak>=3&&banterOK())lines.push(line('streak',{n:p.name,k:p.streak}))}
    S.q=null;S.roll=0;S.phase='roll';render();focusRoll();host(async()=>{for(const l of lines)await say(l,{kind:l.k==='nudge'||l.k==='streaktok'?'rule':'banter'});await tips()});
  }else{
    if((p.streak||0)>=3&&cbOK())lines.push(line('cb_streakend',{n:p.name,k:p.streak}));
    p.streak=0;
    if(s.wager){const held=p.seals.map((x,j)=>x?j:-1).filter(j=>j>=0);if(held.length){p.seals[pickOne(held)]=false;lines.push(line('wagerlost'))}}
    else if(s.seal&&!p.seals[c]&&banterOK())lines.push(line('sealmiss'));
    nextPlayer(lines,`${p.name} missed.`);
  }
}
/* Rounds from the leader's seal count: Round 2 at about half-way, Final Round one seal from victory. Never goes backwards. */
const ROUND_NAMES={2:'Round 2',3:'Final Round'};
function roundOf(max,target){return max>=target-1?3:max>=Math.ceil((target-1)/2)?2:1}
function bumpRound(){const r=roundOf(Math.max(...S.players.map(sealCount)),S.set.target),cur=S.round||1;
  if(r<=cur){S.round=cur;return false}S.round=r;emit('gq:round',{round:r,name:ROUND_NAMES[r]});return true}
/* Final Round help: when the Final Round opens, every player 2+ badges behind the leader gets a free lifeline token (cap 3)
   and a Medium nudge, and Jack calls it out. Extras only (tokens and nudges are extras). */
function finalHelp(){if(!S.set.extras||S.players.length<2||S.fhDone)return null;S.fhDone=1;
  const max=Math.max(...S.players.map(sealCount)),who=S.players.filter(pl=>max-sealCount(pl)>=2);if(!who.length)return null;
  who.forEach(pl=>{pl.fhTok=giveTok(pl,'final');pl.nudge=true});emit('gq:finalhelp',{players:who.map(pl=>S.players.indexOf(pl))});
  return{l:line('finalhelp'),msg:`Final Round help: ${who.map(pname).join(' and ')} ${who.length>1?'get':'gets'} a lifeline token and a nudge.`}}
function nextPlayer(lines,pre){
  const prev=S.players[S.turn];
  S.turn=(S.turn+1)%S.players.length;S.tn=(S.tn||0)+1;const n=S.players[S.turn];
  S.msg=`${pre?pre+' ':''}Over to ${n.name}.`;S.q=null;S.roll=0;S.phase='roll';
  const max=Math.max(...S.players.map(sealCount));
  const cu=catchUp(n);if(cu)S.msg+=` Catch-up: ${n.name} gets a free lifeline token.`;
  render();focusRoll();emit('gq:turn',{player:S.turn});
  host(async()=>{for(const l of lines)await say(l,{kind:l.k==='wagerlost'||l.k==='streaktok'||l.k==='finalhelp'?'rule':'banter'});
    await tips();
    if(cu)await say(line('catchup',{n:n.name}));
    else if(max-sealCount(n)>=2&&S.players.length>2&&Math.random()<.35&&banterOK())await say(line('comeback',{n:n.name}),{kind:'banter'});
    await say(line('up',{n:n.name}))});
}
/* Catch-up rule: at the start of your turn, if you hold the fewest seals (ties count) and the leader is 2+ seals ahead (1+ in 2-player games),
   take a free lifeline token (max 3). Once per leader seal count, so it can't be farmed every turn. */
function catchUp(p){
  if(!S.set.extras||S.players.length<2)return false;
  const mine=sealCount(p),counts=S.players.map(sealCount),max=Math.max(...counts),min=Math.min(...counts);
  if(mine!==min||max-mine<(S.players.length===2?1:2)||(p.cuAt||0)>=max||(p.tok||0)>=3)return false;
  p.cuAt=max;return giveTok(p,'catchup');
}
/* Steal order: the rival with the fewest seals gets first crack (ties go to whoever is next in turn order), so stealing helps whoever is behind. */
function stealerFor(){const n=S.players.length,c=S.players.map(sealCount);let best=(S.turn+1)%n,low=c[best];
  for(let k=2;k<n;k++){const j=(S.turn+k)%n;if(c[j]<low){low=c[j];best=j}}return best}
function life50(){const s=S.q,q=Q[s.i],p=S.players[S.turn];if(!(p.tok>0))return;p.tok--;
  s.usedLife=true;const wrong=s.opts.map((o,j)=>j).filter(j=>s.opts[j]!==q.a&&!s.tried.includes(j));s.gone=shuffle(wrong).slice(0,2);skip();render();showQ();host(()=>say(line('life')))}
function lifeSwap(){const s=S.q,p=S.players[S.turn];if(!(p.tok>0)||!s||s.shown||s.done)return;p.tok--;skip();const keep={c:s.c,seal:s.seal,hc:s.hc,types:s.hc?SPECIAL:REG,d:s.d,lv:s.lv,wager:s.wager,quiet:true,pre:line('swap')};render();ask(keep);if(S.q)S.q.usedLife=true}
/* Ask the table (lifeline, once per player per game, costs a token): quick show-of-hands version for one shared screen.
   The other players point at an answer on three; the active player tallies taps per option; a bar chart then sits above
   the options until the question ends. Voting never answers the question. */
function lifeTable(){const s=S.q,p=S.players[S.turn];if(!(p.tok>0)||p.tableUsed||s.table||S.players.length<2)return;
  p.tok--;p.tableUsed=true;s.usedLife=true;s.table={v:s.opts.map(()=>0),open:true};skip();render();showQ();
  emit('gq:table',{player:S.turn,stage:'open'});coach('table');host(async()=>{await say(line('table'));await tips()})}
function tableVote(j){const s=S.q;if(!s||!s.table||!s.table.open)return;const tot=s.table.v.reduce((x,y)=>x+y,0);
  if(tot>=S.players.length-1||s.gone.includes(j))return;s.table.v[j]++;SFX.tick();save();showQ()}
function tableDone(){const s=S.q;if(!s||!s.table||!s.table.open)return;s.table.open=false;skip();save();showQ();
  emit('gq:table',{player:S.turn,stage:'result',votes:s.table.v.slice()});host(()=>say(line('tabled'),{kind:'banter'}))}
/* End-of-game awards: computed from per-player stats. Ties share an award; an award everyone ties on is dropped. */
const AWARDS=[
 ['mind','Sharpest Mind','atom',(a)=>a.q>=3?Math.round(a.ok/a.q*100):-1,v=>v+'% correct',v=>v>0],
 ['thief','Master Thief','again',a=>a.steals,v=>v+(v===1?' steal':' steals'),v=>v>=1],
 ['streak','Hot Streak','star',a=>a.best,v=>v+' in a row',v=>v>=2],
 ['comeback','Comeback Kid','ball',(a,pl,max)=>a.maxDef-(max-sealCount(pl)),v=>'closed a '+v+'-'+NM.one+' gap',v=>v>=2],
 ['brave','Daredevil','glass',a=>a.hard,v=>v+' hard pick'+(v===1?'':'s'),v=>v>=1]];
function awards(){const P=S.players,max=Math.max(...P.map(sealCount)),out=[];
  for(const[id,title,icn,f,fmt,ok]of AWARDS){const vals=P.map(pl=>f(st(pl),pl,max)),best=Math.max(...vals);if(!ok(best))continue;
    const who=vals.map((v,j)=>v===best?j:-1).filter(j=>j>=0);if(who.length===P.length&&P.length>1)continue;
    out.push({id,title,ic:icn,players:who,value:best,text:fmt(best)})}
  return out.slice(0,4)}
/* Show-style opening roll call: one host line per contestant, cards light up in turn. Skippable at any time. */
function showIntro(){
  $('intro').innerHTML=`<p class="rc-k">Live from Studio Q</p><h2 class="rc-h">Tonight's contestants</h2><div class="rc">${S.players.map((pl,i)=>`<div class="rcp" style="--pc:${pl.col};--d:${(i*.18).toFixed(2)}s" data-rc="${i}"><span class="rcdot">${esc((pl.name[0]||'?').toUpperCase())}</span><b>${esc(pl.name)}</b><small>${PCNAME[i]}${pl.kid?' · kid':''}</small></div>`).join('')}</div>
  <div class="foot" style="justify-content:center"><button class="btn" id="introGo">Let's play!</button></div>`;
  $('iov').classList.add('on');const b=$('introGo');if(b)b.focus({preventScroll:true});
  emit('gq:intro',{players:S.players.map(pl=>({name:pl.name,col:pl.col}))});
  const hl=i=>document.querySelectorAll('#intro .rcp').forEach((el,j)=>el.classList.toggle('on',j===i));
  host(async()=>{await say(line(FIXED_OPENER?'opener':'intro'));for(let i=0;i<S.players.length;i++){hl(i);await say(line('meet',{n:S.players[i].name}),{kind:'banter'});await pause(150)}hl(-1)});
}
function endIntro(){if(!S||S.phase!=='intro')return;skip();$('iov').classList.remove('on');S.phase='roll';S.msg=`Roll the die to begin, ${S.players[0].name}.`;render();focusRoll();emit('gq:turn',{player:0,start:true});
  host(()=>say(line('up',{n:S.players[0].name})))}
function showWin(p){
  skip();SFX.win();trackDef();const aw=awards(),pi=S.players.indexOf(p);
  $('qov').classList.remove('on');
  $('win').innerHTML=`${ic('star','ic')}<div class="big" style="color:${p.col}">${esc(p.name)} wins!</div>
  <div class="seals">${CATS.map((c,j)=>`<span class="sl ${p.seals[j]?'got':''}" style="--c:${c.col}">${p.seals[j]?ic(c.ic):''}</span>`).join('')}</div>
  ${aw.length?`<h3 class="aw-h">Tonight's awards</h3><div class="awards">${aw.map((a,k)=>`<div class="aw" style="--d:${(.5+k*.35).toFixed(2)}s;--pc:${S.players[a.players[0]].col}">${ic(a.ic)}<b>${esc(a.title)}</b><span>${a.players.map(j=>esc(S.players[j].name)).join(' & ')}</span><small>${esc(a.text)}</small></div>`).join('')}</div>`:''}
  <table class="stats"><thead><tr><th>Player</th><th>${esc(NM.Many)}</th><th>Correct</th><th>Steals</th><th>Best streak</th></tr></thead><tbody>${S.players.map(pl=>{const a=st(pl);return `<tr class="${pl===p?'champ':''}"><td><span class="dot" style="--pc:${pl.col};display:inline-block;vertical-align:-3px"></span> ${esc(pl.name)}</td><td>${sealCount(pl)}</td><td>${a.q?Math.round(a.ok/a.q*100)+'%':'–'} <small>(${a.ok}/${a.q})</small></td><td>${a.steals}</td><td>${a.best}</td></tr>`}).join('')}</tbody></table>
  <div class="foot" style="justify-content:center"><button class="btn alt" id="setupBtn">Change players</button><button class="btn" id="againBtn">Play again</button></div>`;
  $('win').querySelector('.ic').style.cssText='width:56px;height:56px;color:#ffb703';
  $('wov').classList.add('on');focusEl($('againBtn'));emit('gq:win',{player:pi});emit('gq:awards',{awards:aw.map(a=>({id:a.id,title:a.title,players:a.players,value:a.value,text:a.text}))});
  // headline award: prefer one the winner did not take, so the spotlight moves around the table
  const head=aw.find(a=>!a.players.includes(pi))||aw[0];
  host(async()=>{if(WIN_ORDER==='band'){const m=window.__music;await pause(m&&m.on&&m.started?3000:2400)}await say(line('win',{n:p.name}));if(head){await pause(300);await say(line('award_'+head.id,{n:S.players[head.players[0]].name}),{kind:'banter'})}await pause(300);await say(line('signoff'))});
}

/* ---------- "Doesn't look right?" flags (R7): kept on this device for whoever fixes the question list ---------- */
const FLAGK='grandquiz-flags';
const qKey=q=>q.id||String(q.q).slice(0,80);
function flags(){try{const a=JSON.parse(localStorage.getItem(FLAGK)||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}}
const flagged=id=>flags().some(f=>f.id===id);
function flagQ(){if(!S||!S.q)return;const q=Q[S.q.i],id=qKey(q),a=flags();
  if(!a.some(f=>f.id===id)){a.push({id,t:Date.now(),verdict:String(S.q.verdict||'').replace(/<[^>]*>/g,'').trim(),q:String(q.q).slice(0,140)});try{localStorage.setItem(FLAGK,JSON.stringify(a))}catch(e){}}
  const b=$('flagBtn');if(b){b.textContent='Noted, thanks';b.disabled=true}emit('gq:flag',{id,n:a.length})}
/* Play again after a resumed game: start from that game's own settings and players, not from the setup form (QA F14) */
function fromGame(){if(!S||!S.set||!S.players)return;Object.assign(F,{diff:S.set.diff,mode:S.set.mode,target:+S.set.target,extras:S.set.extras?1:0,n:S.players.length});
  S.players.forEach((pl,i)=>{F.names[i]=pl.name===PCNAME[i]?'':pl.name;F.kids[i]=pl.kid?1:0;const el=$('nm'+i);if(el)el.value=F.names[i]})}

/* ---------- setup ---------- */
const F={hostLast:'bal',n:3,names:['','','','','',''],kids:[0,0,0,0,0,0],diff:'mix',mode:'mc',target:3,host:'bal',voice:'auto',rate:1,extras:1,sfx:1,text:'n',display:'auto',hostVol:1,timer:20,coach:1};
try{Object.assign(F,JSON.parse(localStorage.getItem(KEY+'-set')||'{}'))}catch(e){}
if(!EST[F.target])F.target=3;
applyText();
/* Shared settings for music.js / fx.js: read window.GQ_SETTINGS or listen for 'gq:settings' {sfx, host, hostMode}. */
const settingsNow=()=>({sfx:!!+F.sfx,host:F.host!=='off',hostMode:F.host});
Object.defineProperty(window,'GQ_SETTINGS',{get:settingsNow,configurable:true});
function pushSettings(){const b=$('muteBtn');if(b)b.textContent=F.host==='off'?'Host: off':'Host: on';emit('gq:settings',settingsNow())}
let advOpen=false; // "More options" disclosure state survives setup() re-renders
document.addEventListener('toggle',e=>{if(e.target&&e.target.id==='advSet')advOpen=e.target.open},true);
function refocus(sel){const b=document.querySelector('#setup '+sel);if(b)b.focus({preventScroll:true})}
function setup(confirmNew=false){
  applyText();
  const saved=loadSaved(),tot=Q.length;
  if(confirmNew&&saved){ // Start pressed while a saved game exists: never overwrite silently
    const who=saved.players.map(pl=>`${esc(pl.name)} (${sealCount(pl)})`).join(', ');
    $('setup').innerHTML=`<h2>You have a saved game</h2><p class="note">${esc(NM.Many)} so far: ${who}. Starting a new game will erase it.</p>
    <div class="foot" style="justify-content:flex-start;flex-wrap:wrap"><button class="btn" id="resumeBtn">Continue saved game</button><button class="btn alt" id="confirmNewBtn">Erase it and start new game</button><button class="btn lite" id="backSetupBtn">Back</button></div>`;
    $('sov').classList.add('on');const b=$('resumeBtn');if(b)b.focus({preventScroll:true});return}
  const seg=(key,opts)=>`<div class="seg" data-k="${key}">${opts.map(([v,l])=>`<button type="button" data-v="${v}" aria-pressed="${String(F[key])===String(v)}">${l}</button>`).join('')}</div>`;
  const vopts=[['auto',TTS?'Studio voice':'Browser voice']];if(TTS)vopts.push(['browser','Browser voice']);if(window.POLY_CLIPS)vopts.unshift(['clips','Recorded host']);
  $('setup').innerHTML=`<h2>Set up a game</h2><p class="note">${tot.toLocaleString()} questions across six subjects, hosted by ${esc(NM.host)}.</p>
  ${saved?`<div class="foot" style="justify-content:flex-start"><button class="btn" id="resumeBtn">Continue saved game</button><button class="btn lite" id="eraseSaveBtn">Erase saved game</button></div>`:''}${resumeFail?'<p class="note" role="status">That saved game could not be opened, so it was cleared. Set up a new game below.</p>':''}
  <label class="l">Players</label>${seg('n',[[2,2],[3,3],[4,4],[5,5],[6,6]])}
  <div class="names" style="margin-top:10px">${Array.from({length:F.n},(_,i)=>`<div><span class="dot" style="--pc:${PCOLS[i]}"></span><input id="nm${i}" maxlength="18" placeholder="${PCNAME[i]}" value="${esc(F.names[i])}" aria-label="Name of player ${i+1}"><button type="button" class="kid" data-kid="${i}" aria-pressed="${!!F.kids[i]}" title="Kids get easy questions">Kid</button></div>`).join('')}</div>
  <label class="l">Game length</label>${seg('target',LENGTHS.map(([v,l])=>[v,`${l}: ${v} ${NM.many}`]))}
  <p class="note" id="estNote" style="margin:6px 0 0">${(()=>{const e=EST[F.target]&&EST[F.target][Math.min(6,Math.max(2,F.n))-2];return e?`About ${e[0]} to ${e[1]} minutes with ${F.n} players (longer if you chat between questions).`:''})()}</p>
  <label class="l">Text size</label>${seg('text',[['n','Normal'],['l','Large: easier to read from the sofa']])}
  <label class="l">Display</label>${seg('display',[['auto','Auto'],['tv','TV: big layout for across the room']])}
  <details class="adv" id="advSet"${advOpen?' open':''}><summary>More options <span class="advsum">${({full:'Full show',bal:'Balanced host',lean:'Questions only',off:'Host off'})[F.host]||'Balanced host'} · ${F.diff==='mix'?'Pick level each turn':'Fixed level'} · ${F.mode==='mc'?'Multiple choice':'Open answers'} · ${+F.extras?'Extras on':'Classic rules'}</span></summary>
  <label class="l">Host</label>${seg('host',[['full','Full show'],['bal','Balanced'],['lean','Questions only'],['off','Off']])}
  <label class="l">Voice</label>${seg('voice',vopts)}${seg('rate',[[1,'Normal speed'],[1.15,'A bit faster']])}
  <div class="foot" style="justify-content:flex-start;margin-top:8px"><button type="button" class="btn alt" id="testVoice">Test the host's voice</button></div>
  <label class="l">Difficulty</label>${seg('diff',[['mix','Pick each turn'],[1,'Easy'],[2,'Medium'],[3,'Hard']])}
  <label class="l">Answers</label>${seg('mode',[['mc','Multiple choice'],['open','Open: reveal and judge']])}
  <label class="l">Rapid-list timer</label>${seg('timer',[[20,'Normal: 20 s'],[40,'Relaxed: 40 s'],[0,'Off']])}
  <label class="l">Extras</label>${seg('extras',[[1,'Steals, lifelines, levels, catch-up, final wager'],[0,'Classic rules']])}
  <label class="l">Sound effects</label>${seg('sfx',[[1,'On'],[0,'Off']])}
  <label class="l">Coach tips</label>${seg('coach',[[1,'On: Jack explains things the first time'],[0,'Off']])}
  <div class="foot" style="justify-content:flex-start;margin-top:8px"><button type="button" class="btn alt" id="coachReset"${Object.keys(coachSeen()).length?'':' disabled'}>${Object.keys(coachSeen()).length?'Show the tips again':'All tips will show'}</button></div>
  </details>
  <div class="foot">${S&&S.phase!=='over'?'<button class="btn alt" id="cancelBtn">Back to game</button>':''}<button class="btn" id="startBtn">Start game</button></div>`;
  $('sov').classList.add('on');
}
function applyText(){document.body.classList.toggle('gq-big',F.text==='l');document.body.classList.toggle('gq-tv',F.display==='tv')}
/* a gear change while setup is open: re-render so its segments don't show stale values (not over the saved-game prompt) */
function refreshSetup(){if($('sov').classList.contains('on')&&$('startBtn')){keepNames();setup()}}
function keepNames(){for(let i=0;i<F.n;i++){const el=$('nm'+i);if(el)F.names[i]=el.value.trim()}try{localStorage.setItem(KEY+'-set',JSON.stringify(F))}catch(e){}}
function start(){
  keepNames();skip();abortFlight();tipQ=[];
  S={players:Array.from({length:F.n},(_,i)=>({name:F.names[i]||PCNAME[i],col:PCOLS[i],pos:0,kid:!!F.kids[i],tok:F.extras?1:0,streak:0,seals:[0,0,0,0,0,0].map(()=>false)})),
    turn:0,round:1,phase:'roll',roll:0,targets:[],msg:'Roll the die to begin.',decks:{},q:null,bank:BANK,set:{diff:F.diff,mode:F.mode,target:+F.target,extras:!!+F.extras,timer:F.timer==null?20:+F.timer}};
  S.phase='intro';S.msg="Tonight's contestants…";
  $('sov').classList.remove('on');$('wov').classList.remove('on');render();showIntro();
}

document.addEventListener('click',e=>{
  const t=e.target.closest('button,.tile');if(!t)return;
  if(t.id==='capSkip')return skip();
  if(t.id==='capRep'){const q=S&&S.q&&Q[S.q.i];skip();if(q&&!S.q.done)host(readQ);else if(lastText)host(()=>say(lastText));return}
  if(walk&&S&&S.phase==='moving'&&t.closest('#board')){walk.finish();return}
  if(t.id==='muteBtn'){if(F.host==='off')F.host=F.hostLast||'bal';else{F.hostLast=F.host;F.host='off'}keepNames();skip();pushSettings();return}
  if(t.id==='rollBtn'||t.id==='die')return roll();
  if(t.dataset.go!=null)return move(+t.dataset.go);
  if(t.classList.contains('tile')&&S&&S.phase==='choose'&&S.targets.includes(+t.dataset.i))return move(+t.dataset.i);
  if(t.dataset.wg!=null){if(!S||S.phase!=='wager'||!S.wg)return;const w=S.wg,bet=t.dataset.wg==='1';skip();S.wg=null;SFX.lock();
    if(bet)emit('gq:wager',{player:S.turn,stage:'bet'});ask({c:w.c,seal:true,d:bet?w.easy:w.safe,wager:bet});return}
  if(t.dataset.lv!=null){if(!S||S.phase!=='level')return;const lv=+t.dataset.lv,c=S.lv.c;skip();if(lv===3)st(S.players[S.turn]).hard++;ask({c,seal:TILES[S.players[S.turn].pos].t==='seal',d:lv,lv,quiet:true});return}
  if(t.dataset.o!=null)return pick(+t.dataset.o);
  if(t.id==='clueBtn'){S.q.clue=Math.min(4,S.q.clue+1);save();showQ();skip();host(readQ);return}
  if(t.id==='lockBtn')return lockGuesses();
  if(t.id==='goBtn')return startList();
  if(t.id==='contBtn')return resolveTurn();
  if(t.id==='undoBtn')return undoJudge();
  if(t.id==='showBtn'){clearInterval(tInt);S.q.shown=true;save();skip();showQ();if(Q[S.q.i].t!=='list')host(()=>say(endDot(`The answer is ${Q[S.q.i].a}`),{clip:Q[S.q.i].id?Q[S.q.i].id+'-reveal':null}));return}
  if(t.dataset.judge!=null)return judge(t.dataset.judge==='1');
  if(t.id==='l50')return life50();
  if(t.id==='lswap')return lifeSwap();
  if(t.id==='ltable')return lifeTable();
  if(t.dataset.tv!=null)return tableVote(+t.dataset.tv);
  if(t.id==='tableReset'){if(S&&S.q&&S.q.table&&S.q.table.open){S.q.table.v=S.q.table.v.map(()=>0);save();showQ()}return}
  if(t.id==='tableDone')return tableDone();
  if(t.id==='introGo')return endIntro();
  if(t.dataset.op!=null)return opPick(+t.dataset.op);
  if(t.id==='testVoice'){keepNames();skip();host(()=>say(`Good evening. I'm ${NM.host}, and I'll be your host tonight.`,{clip:'h-test'}));return}
  if(t.id==='newBtn'){if(S&&S.players)F.n=S.players.length;return setup()}
  if(t.id==='resumeBtn'){const sv=loadSaved();if(!sv){keepNames();return setup()}abortFlight();try{S=sv;skip();
    /* the question bank changed since this save: list positions no longer match, so remap by question id or drop the open question */
    if(S.bank!==BANK){S.decks={};S.seen={};if(S.q){const ni=S.q.id?Q.findIndex(x=>x.id===S.q.id):-1;if(ni>=0)S.q.i=ni;else{S.q=null;if(S.phase==='question'){S.phase='roll';S.msg=`The question list was updated since this game was saved. ${S.players[S.turn].name}, roll again.`}}}S.bank=BANK}
    if(S.q&&Q[S.q.i].t==='list'&&!S.q.shown)S.q.timer=0; /* timer interval does not survive a reload */
    if(!/^The question list/.test(S.msg||''))S.msg=`Welcome back! ${S.players[S.turn].name}, it's your turn.`+(S.phase==='choose'&&S.roll?` You rolled ${S.roll}. Pick a glowing square or a button below.`:'');
    $('sov').classList.remove('on');render();
    if(S.phase==='question'&&S.q)showQ();else if(S.phase==='level'&&S.lv)showLevel(S.lv.c);else if(S.phase==='wager'&&S.wg)showWager();else if(S.phase==='oppick'&&S.op)showOpPick();
    else if(S.phase==='moving'&&S.walkTo!=null){S.players[S.turn].pos=S.walkTo;S.walkTo=null;render();land()} /* finish the saved move: no free re-roll */
    else if(S.phase==='moving'||S.phase==='intro'){if(S.phase==='intro')S.msg='Roll the die to begin.';S.phase='roll';S.roll=0;render()}
    if(S.phase==='roll')focusRoll();
    emit('gq:turn',{player:S.turn,resumed:true});}catch(err){console.error(err);dropSave();S=null;resumeFail=true;keepNames();setup()}return}
  if(t.id==='eraseSaveBtn'){dropSave();keepNames();return setup()}
  if(t.id==='startBtn'){keepNames();if(loadSaved())return setup(true);return start()}
  if(t.id==='confirmNewBtn'){try{localStorage.removeItem(KEY)}catch(e){}S=null;return start()}
  if(t.id==='backSetupBtn')return setup();
  if(t.id==='cancelBtn'){$('sov').classList.remove('on');if(S&&S.phase==='roll')focusRoll();return}
  if(t.id==='againBtn'){fromGame();return start()}
  if(t.id==='flagBtn')return flagQ();
  if(t.id==='coachReset'){try{localStorage.removeItem(COACHK)}catch(e){}keepNames();setup();return refocus('.seg[data-k="coach"] [aria-pressed=true]')}
  if(t.id==='setupBtn'){$('wov').classList.remove('on');return setup()}
  if(t.dataset.kid!=null){keepNames();F.kids[+t.dataset.kid]=F.kids[+t.dataset.kid]?0:1;setup();return refocus(`[data-kid="${t.dataset.kid}"]`)}
  const sg=t.closest('.seg');
  if(sg){keepNames();const k=sg.dataset.k,v=t.dataset.v;F[k]=['n','target','rate','extras','sfx','timer','coach'].includes(k)?+v:v;if(k==='host'&&v!=='off')F.hostLast=v;keepNames();setup();refocus(`.seg[data-k="${k}"] [data-v="${v}"]`);if(k==='host'||k==='sfx')pushSettings()}
});
/* Space is the skip key. It must never answer: answer-type buttons ignore Space entirely, and no button
   is activated by Space while the host is talking. Button activation happens on keyup, so swallow both. */
const SPACE_NEVER='.opt,[data-judge],[data-lv],[data-wg],[data-tv],[data-op],#lockBtn,#l50,#lswap,#ltable,#tableDone,#tableReset';
let spaceEat=false,kbNav=false;
/* Enter must not answer by accident: a focused answer button only takes Enter after the player has moved focus with Tab or arrow keys during this question (screen-reader and keyboard players), and never while the host is talking. */
document.addEventListener('gq:question',()=>{kbNav=false});
document.addEventListener('keydown',e=>{if(/^(Tab|Arrow)/.test(e.key))kbNav=true;
  if(e.key!=='Enter'||!e.target||!e.target.closest||!e.target.closest(SPACE_NEVER))return;
  if(!kbNav||$('cap').classList.contains('talk')){e.preventDefault();e.stopPropagation()}},true);
document.addEventListener('keydown',e=>{
  if(e.key!==' '||!e.target||!e.target.closest||e.target.matches('input,textarea'))return;
  const talking=$('cap').classList.contains('talk'),answer=!!e.target.closest(SPACE_NEVER);
  if(talking||answer||walk){e.preventDefault();e.stopPropagation();spaceEat=true;if(talking)skip();else if(walk)walk.finish()}
},true);
document.addEventListener('keyup',e=>{if(e.key===' '&&spaceEat){e.preventDefault();e.stopPropagation();spaceEat=false}},true);
document.addEventListener('keydown',e=>{
  if(e.target.matches('input'))return;
  if(e.key==='Escape'&&walk){e.preventDefault();return walk.finish()}
  if($('iov').classList.contains('on')){if(e.key==='Escape'){e.preventDefault();skip()}return}
  if(e.key==='Escape'&&$('sov').classList.contains('on')&&$('cancelBtn')){e.preventDefault();$('sov').classList.remove('on');return}
  if($('sov').classList.contains('on')||$('wov').classList.contains('on')||!S)return;
  if((e.key==='Escape')||(e.key===' '&&$('cap').classList.contains('talk'))){e.preventDefault();return skip()}
  if(e.key==='r'&&S.phase==='question'){skip();host(readQ);return}
  if((e.key==='m'||e.key==='M')&&!e.ctrlKey&&!e.metaKey&&$('muteBtn')){e.preventDefault();$('muteBtn').click();return}
  if(S.phase==='wager'&&/^[12]$/.test(e.key)){const b=document.querySelector(`[data-wg="${+e.key-1}"]`);if(b)b.click();return}
  if(S.phase==='oppick'&&/^[1-5]$/.test(e.key)){const b=document.querySelectorAll('#qcard [data-op]')[+e.key-1];if(b){e.preventDefault();b.click()}return}
  if(S.phase==='level'&&/^[1-3]$/.test(e.key)){const b=document.querySelector(`[data-lv="${e.key}"]`);if(b)b.click();return}
  if(S.phase==='question'&&S.q&&!S.q.done){
    const q=Q[S.q.i];const k=e.key.toLowerCase();let j=-1;
    if(/^[1-4]$/.test(k))j=+k-1;else if(/^[a-d]$/.test(k)&&q.t!=='tf'&&q.t!=='first')j=k.charCodeAt(0)-97;
    if(j>=0&&S.q.table&&S.q.table.open){e.preventDefault();if(j<S.q.opts.length)tableVote(j);return}
    if(j>=0&&j<S.q.opts.length&&(S.set.mode==='mc'||['tf','first','odd'].includes(q.t))){e.preventDefault();pick(j)}
    return;
  }
  if(S.phase==='roll'&&e.key===' '&&!e.target.closest('button')){e.preventDefault();roll()}
  if(S.phase==='choose'){if(e.key==='ArrowRight')move(S.targets[0]);if(e.key==='ArrowLeft')move(S.targets[1])}
  if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('tile')){e.preventDefault();move(+e.target.dataset.i)}
});

let resumeFail=false;
const saved=loadSaved();
try{if(saved){F.n=saved.players.length;saved.players.forEach((p,i)=>F.names[i]=p.name||'')}}catch(e){dropSave()}
setup();pushSettings();setTimeout(pushSettings,0); // second push for listeners that load after game.js
{const v=$('gqVersion');if(v)v.textContent='v'+(window.GQ_VERSION||'dev')+(window.GQ_BUILD?' · built '+window.GQ_BUILD:'')} // build stamp (build.py) in the rules footer
window.__poly={Q,render,get S(){return S},setText:v=>{F.text=v?'l':'n';applyText();try{localStorage.setItem(KEY+'-set',JSON.stringify(F))}catch(e){}refreshSetup()},get bigText(){return F.text==='l'},
  setHost:on=>{if(!on===(F.host==='off'))return;if(on)F.host=F.hostLast||'bal';else{F.hostLast=F.host;F.host='off';skip()}keepNames();pushSettings();refreshSetup()},get hostOn(){return F.host!=='off'},setHostVol:v=>{F.hostVol=Math.max(0,Math.min(1,+v||0));if(curAudio)curAudio.volume=hostVol();keepNames()},get hostVol(){return hostVol()},
  setSfx:v=>{F.sfx=v?1:0;keepNames();pushSettings();refreshSetup()},get sfx(){return !!+F.sfx},flags:()=>flags(),clearFlags:()=>{try{localStorage.removeItem(FLAGK)}catch(e){}emit('gq:flag',{n:0})},events:EVLOG,awards:()=>awards(),showWin:i=>showWin(S.players[i]),land:()=>land(),ask:o=>ask(o),lines:{L,LB,LBASE,RETIRED,line,clipKey,heard:()=>heard},coach:{seen:coachSeen,tips:()=>tipQ.slice()}}; // showWin/awards exposed for smoke tests
/* closest-number guesses are hidden once entered, so later guessers can't copy them: the value moves to data-v on blur */
document.addEventListener('focusout',e=>{const el=e.target;if(!el||!el.matches||!el.matches('.guess input'))return;const v=el.value.trim();if(!v)return;
  if(cleanGuess(v)!==null){el.removeAttribute('aria-invalid');const nb=el.closest('label')&&el.closest('label').querySelector('.gbad');if(nb)nb.remove()}
  el.dataset.v=v;el.value='';el.placeholder='Locked in ✓';el.classList.add('hid');if(S&&S.q&&!S.q.done){const j=+el.id.slice(1);S.q.guesses[j]=v;save()}},true);
document.addEventListener('focusin',e=>{const el=e.target;if(el&&el.matches&&el.matches('.guess input.hid'))el.placeholder='Type to change'},true);
/* Enter in a guess box moves to the next player's box; from the last one it goes to Lock in (a deliberate move, so Enter may then lock) */
document.addEventListener('keydown',e=>{const el=e.target;if(e.key!=='Enter'||!el||!el.matches||!el.matches('.guess input'))return;e.preventDefault();
  const all=[...document.querySelectorAll('#qcard .guess input')],nx=all[all.indexOf(el)+1];if(nx)return focusEl(nx);kbNav=true;focusEl($('lockBtn'))});
}
