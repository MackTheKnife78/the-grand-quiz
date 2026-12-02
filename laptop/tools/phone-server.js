// The Grand Quiz phone-play server, Node version (same protocol as tools/server.ps1, used by the tests and on Mac/Linux).
// Usage: node tools/phone-server.js [port] [root]   (root defaults to the laptop folder, one level up from tools/)
// The game page (http://localhost:PORT/) posts its state here; phones on the same Wi-Fi open http://<laptop-ip>:PORT/phone,
// read that state and send answers back. Nothing leaves the local network.
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os');
const PORT0=+(process.argv[2]||process.env.GQ_PORT||8777);
const ROOT=path.resolve(process.argv[3]||path.join(__dirname,'..'));
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.webmanifest':'application/manifest+json'};
let state='{"none":1}',ver='0',inbox=[];const seen={};
const lanIPs=()=>{const out=[];for(const l of Object.values(os.networkInterfaces()))for(const a of l||[])if(a.family==='IPv4'&&!a.internal)out.push(a.address);
  return out.sort((a,b)=>rank(a)-rank(b))};
const rank=ip=>/^192\.168\.56\./.test(ip)?8:/^192\.168\./.test(ip)?0:/^10\./.test(ip)?1:/^172\.(1[6-9]|2\d|3[01])\./.test(ip)?2:/^169\.254\./.test(ip)?9:/^192\.168\.56\./.test(ip)?8:5;
let PORT=PORT0;
const isLocal=req=>{const a=req.socket.remoteAddress||'';return a==='127.0.0.1'||a==='::1'||a==='::ffff:127.0.0.1'};
const send=(res,code,body,type='application/json')=>{res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','Access-Control-Allow-Origin':'*'});res.end(body)};
const readBody=(req,max)=>new Promise((ok,no)=>{let b='';req.setEncoding('utf8');req.on('data',c=>{b+=c;if(b.length>max){no(new Error('too big'));req.destroy()}});req.on('end',()=>ok(b));req.on('error',no)});
const srv=http.createServer(async(req,res)=>{
  try{
    const u=new URL(req.url,'http://x'),p=u.pathname;
    if(p==='/api/info'){const ips=lanIPs();return send(res,200,JSON.stringify({ok:1,port:PORT,ips,url:ips.length?`http://${ips[0]}:${PORT}/phone`:null}))}
    if(p==='/api/state'&&req.method==='POST'){if(!isLocal(req))return send(res,403,'{"err":"host only"}');const b=await readBody(req,200000);state=b;ver=u.searchParams.get('v')||String(Date.now());return send(res,200,'{"ok":1}')}
    if(p==='/api/state'){const d=(u.searchParams.get('d')||'').slice(0,40);if(d)seen[d]=Date.now();if(u.searchParams.get('v')===ver)return send(res,204,'');return send(res,200,state)}
    if(p==='/api/act'&&req.method==='POST'){const b=await readBody(req,4000);JSON.parse(b);inbox.push(b);if(inbox.length>200)inbox.shift();return send(res,200,'{"ok":1}')}
    if(p==='/api/inbox'){if(!isLocal(req))return send(res,403,'{"err":"host only"}');const now=Date.now(),s={};for(const k in seen){const ago=now-seen[k];if(ago>600000)delete seen[k];else s[k]=ago}
      const out=`{"acts":[${inbox.join(',')}],"seen":${JSON.stringify(s)}}`;inbox=[];return send(res,200,out)}
    if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,'');
    let f=p==='/'?'/index.html':p==='/phone'||p==='/phone/'?'/phone.html':decodeURIComponent(p);
    const ext=path.extname(f).toLowerCase();if(!TYPES[ext]||f.includes('..')||/^\/tools\//i.test(f))return send(res,404,'not found','text/plain');
    const fp=path.join(ROOT,f);if(!fp.startsWith(ROOT))return send(res,404,'','text/plain');
    fs.stat(fp,(e,stt)=>{if(e||!stt.isFile())return send(res,404,'not found','text/plain');
      const range=/bytes=(\d*)-(\d*)/.exec(req.headers.range||'');const h={'Content-Type':TYPES[ext],'Cache-Control':ext==='.html'?'no-store':'max-age=60','Accept-Ranges':'bytes'};
      if(range){const s=range[1]?+range[1]:0,en=range[2]?Math.min(+range[2],stt.size-1):stt.size-1;res.writeHead(206,{...h,'Content-Range':`bytes ${s}-${en}/${stt.size}`,'Content-Length':en-s+1});return fs.createReadStream(fp,{start:s,end:en}).pipe(res)}
      res.writeHead(200,{...h,'Content-Length':stt.size});if(req.method==='HEAD')return res.end();fs.createReadStream(fp).pipe(res)});
  }catch(e){send(res,400,'{"err":"bad request"}')}
});
let tries=0;srv.on('error',e=>{if(e.code==='EADDRINUSE'&&tries++<10){PORT++;srv.listen(PORT,'0.0.0.0')}else{console.error(e.message);process.exit(1)}});
srv.listen(PORT,'0.0.0.0',()=>{const ips=lanIPs();console.log(`The Grand Quiz is on http://localhost:${PORT}/`);console.log(ips.length?`Phones join at http://${ips[0]}:${PORT}/phone`:'No Wi-Fi address found: phones cannot join.');if(process.send)process.send({port:PORT})});
