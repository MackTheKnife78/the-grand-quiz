// lines for answer-choice clips: every choice text once (o-<slug>) plus connector clips. Usage: node gen_opts.js out.tsv
const fs=require('fs');
const optKey=t=>'o-'+String(t).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,60);
const html=fs.readFileSync(__dirname+'/../dist/index.html','utf8');
const qs=html.split('<script type="text/plain" id="qs">')[1].split('</script>')[0];
const seen=new Map();
for(const l of qs.split('\n')){const p=l.trim().split('|');if(p.length!==10)continue;const t=p[1];
  if(!['mc','odd','ladder'].includes(t))continue;
  for(const x of [p[5],...p.slice(6,9)]){if(!x)continue;const s=x.trim();if(t!=='odd'&&s.split(/\s+/).length>6)continue;const k=optKey(s);if(!seen.has(k))seen.set(k,s)}}
const out=[['x-isit','Is it'],['x-or','or'],['x-isit-a','Is it A,'],['x-b','B,'],['x-c','C,'],['x-or-c','or C,'],['x-or-d','or D,']];
for(const [k,s] of seen)out.push([k,s.replace(/\?$/,'')+'?'.slice(1)]);
fs.writeFileSync(process.argv[2],out.map(r=>r.join('\t')).join('\n')+'\n');console.log('option lines',out.length);
