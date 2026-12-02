const fs=require('fs');
const js=fs.readFileSync(__dirname+'/game.js','utf8');
const grab=(re)=>{const m=js.match(re);if(!m)throw new Error('missing '+re);return m[1]};
const GAME=eval(grab(/const GAME=('[^']*')/));
const HOST=eval(grab(/const HOST_NAME=('[^']*')/));
const PRIZE=eval('('+grab(/const PRIZE=(\{[^}]*\})/)+')');
const FIXED={g:GAME,h:HOST,z:PRIZE.one,Z:PRIZE.many}; // same fixed placeholders as line() in game.js (case-sensitive keys)
const fixed=t=>t.replace(/\{([ghzZ])\}/g,(_,x)=>FIXED[x]);
const L=eval('('+grab(/const L=(\{[\s\S]*?\n\});/)+')');
const CATS=eval(grab(/const CATS=(\[[\s\S]*?\]);/));
const PCNAME=eval(grab(/const PCNAME=(\[[^\]]*\]);/));
const DIFF={1:'easy',2:'medium',3:'hard'};
const html=fs.readFileSync(__dirname+'/../dist/index.html','utf8');
const qs=html.split('<script type="text/plain" id="qs">')[1].split('</script>')[0];
const out=[],add=(k,t)=>out.push(k+'\t'+t.replace(/\s+/g,' ').trim());
// host lines
add('h-test',`Good evening. I'm ${HOST}, and I'll be your host tonight.`);
add('h-time',"Time! Here's the full list.");
for(const [k,pool] of Object.entries(L))pool.forEach((t,i)=>{
  let vars=[{key:`h-${k}-${i}`,t}];
  const exp=(re,list,fn)=>{if(!re.test(t))return;vars=vars.flatMap(v=>list.map((x,j)=>({key:v.key+'-'+fn(j,x),t:v.t.split(re.source.replace(/\\/g,'')).join(x)})))};
  exp(/\{n\}/,PCNAME,(j)=>j);
  exp(/\{s\}/,CATS.map(c=>c.say),(j)=>j);
  exp(/\{k\}/,(k==='cb_steals'?['2']:[]).concat(['3','4','5','6']),(j,x)=>x); // cb_steals fires from the 2nd steal; streaks from 3
  for(const v of vars)add(v.key,fixed(v.t));
});
CATS.forEach((c,ci)=>{add(`subj-${ci}`,`${c.say}.`);add(`seal-${ci}`,`${c.say} ${PRIZE.one} question.`);[1,2,3].forEach(d=>add(`subj-${ci}-${d}`,`${c.say}, ${DIFF[d]}.`))});
const asks=[],reveals=[],facts=[];
for(const l of qs.split('\n')){const p=l.trim().split('|');if(p.length!==10)continue;
  const [id,t,d,sub,q,a,w1]=p,f=p[9];
  if(t==='ladder')q.split(' ~ ').forEach((c,i)=>asks.push([`${id}-c${i+1}`,`Clue ${i+1}: ${c}`]));
  else if(t==='tf')asks.push([`${id}-ask`,`True or false: ${q}`]);
  else if(t==='closest')asks.push([`${id}-ask`,`${q} ${L.closest[0]}`]);
  else if(t==='odd')asks.push([`${id}-ask`,`Odd one out. Which one doesn't belong?`]);
  else asks.push([`${id}-ask`,q]);
  reveals.push([`${id}-reveal`,(x=>/[.!?]$/.test(x)?x:x+'.')(`The answer is ${a}${t==='closest'&&w1?' '+w1:''}`)]);
  if(f)facts.push([`${id}-fact`,f]);
}
for(const [k,t] of [...asks,...reveals,...facts])add(k,t);
fs.writeFileSync(process.argv[2],out.join('\n')+'\n');
console.log('lines',out.length,'host',out.length-asks.length-reveals.length-facts.length,'asks',asks.length,'reveals',reveals.length,'facts',facts.length);
