const http=require('http'),fs=require('fs'),path=require('path'),os=require('os'),zlib=require('zlib');
const PUB=path.join(__dirname,'public');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.svg':'image/svg+xml','.mp4':'video/mp4','.m4v':'video/mp4','.mov':'video/quicktime','.webm':'video/webm','.bmp':'image/bmp','.ttf':'font/ttf','.otf':'font/otf','.woff':'font/woff','.woff2':'font/woff2','.ttc':'font/collection'};
let state=null,FILE,MEDIA,BDIR,BKDIR,DATA,saveT;
const BIBLES={};const LOWER={};
function loadBibles(){for(const f of fs.readdirSync(BDIR).filter(f=>f.endsWith('.json'))){try{const b=JSON.parse(fs.readFileSync(path.join(BDIR,f),'utf8'));BIBLES[b.id]=b}catch(e){console.error('bad bible',f)}}}
const norm=t=>t.toLowerCase().replace(/[^a-z0-9\s']/g,' ');
function lowerOf(id){if(!LOWER[id]){const out=[];BIBLES[id].books.forEach((chs,b)=>chs.forEach((vs,c)=>vs.forEach((t,v)=>{if(t)out.push([b,c+1,v+1,norm(t)])})));LOWER[id]=out}return LOWER[id]}
function today(){const d=new Date();return d.toISOString().slice(0,10)}
function migrate(st){
  if(!st.bible)st.bible={tr:null,perSlide:1,numbers:true};
  if(!st.media)st.media=[];
  if(!st.decks)st.decks=[];
  if(!st.alert)st.alert={on:false,text:'',seq:0,bg:'#b91c1c',color:'#ffffff',size:44,font:'Segoe UI',bold:true,speed:170,repeat:3,saved:['Parents of child #__, please come to the nursery','The vehicle with plate ___ has its lights on']};
  if(!st.settings)st.settings={mode:'dark',accent:'#5b8cff',live:'#ef4444',scale:1,font:'Segoe UI',appName:'Church Screens',icon:{type:'logo',symbol:'✦',image:'',bg:'accent',c1:'#5b8cff',c2:'#9b6bff'}};
  // the old default star becomes the new Church Screens logo (a custom symbol or picture is kept)
  {const ic=st.settings.icon;if(ic&&ic.type==='symbol'&&(ic.symbol||'✦')==='✦'&&(ic.bg||'accent')==='accent'&&!st.settings.logoMigrated){ic.type='logo'}st.settings.logoMigrated=true}
  if(!st.vctl)st.vctl={seq:0,state:'play'};
  if(!st.transitions)st.transitions={text:{type:'fade',dur:0.45},bg:{type:'crossfade',dur:0.6}};
  if(!st.services){const id='sv'+Date.now().toString(36);st.services=[{id,name:'Sunday Service',date:today(),items:st.items||[]}];st.current=id}
}
function json(res,o,code){res.writeHead(code||200,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});res.end(JSON.stringify(o))}
const clients=new Map();
function defaults(){return require('./public/defaults.js')}
exports.onState=null;exports.onOpenOutput=null;exports.onUpdate=null;
let UPD={state:'dev',current:(()=>{try{return require('./package.json').version}catch{return ''}})()};
exports.setUpdate=o=>{UPD={...UPD,...o,at:Date.now()};if(o.state&&o.state!=='downloading'&&o.state!=='ready'&&o.state!=='error')delete UPD.error};let DISPLAYS=[];exports.setDisplays=d=>{DISPLAYS=d||[]};exports.mediaPath=u=>MEDIA&&u?path.join(MEDIA,path.basename(String(u))):null;exports.getState=()=>state;
// The output, lower third and phone remote connect with ?lite=1: they get everything except the song
// library and saved services, which they never use, so big libraries don't slow every update down.
const liteState=()=>({...state,songs:[],services:[]});
const msg=(from,lite)=>'data: '+JSON.stringify({from,state:lite?liteState():state})+'\n\n';
function push(from){let full=null,lite=null;clients.forEach((isLite,r)=>{if(isLite)r.write(lite=lite||msg(from,true));else r.write(full=full||msg(from,false))})}
// Saving writes a temporary file first and then swaps it in, so a power cut mid-save can never leave a half-written file.
function writeState(){const tmp=FILE+'.tmp';fs.writeFileSync(tmp,JSON.stringify(state));fs.renameSync(tmp,FILE)}
function save(){clearTimeout(saveT);saveT=setTimeout(()=>{saveT=null;try{writeState()}catch(e){console.error(e)}},300)}
// save straight away (used when the app closes, so the last change isn't lost)
exports.flush=()=>{if(saveT){clearTimeout(saveT);saveT=null;try{writeState()}catch(e){console.error(e)}}};
let NOTICE='';   // a one-time message for the operator screen (e.g. "your data was restored from a backup")
// only this computer may change things; other devices (OBS on another PC, the phone remote) can read and use /api/cmd
const isLocal=req=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
const readBody=req=>new Promise((ok,no)=>{const c=[];req.on('data',d=>c.push(d));req.on('end',()=>ok(Buffer.concat(c)));req.on('error',no)});

/* ---------- backups ----------
   File = gzip( "CSBK1\n" + 10-digit manifest length + "\n" + manifest JSON + the files' bytes back to back ) */
function manifestFor(withMedia,label){
  const files=[];
  for(const f of fs.readdirSync(BDIR).filter(f=>f.endsWith('.json')))files.push({kind:'bible',name:f,size:fs.statSync(path.join(BDIR,f)).size});
  if(withMedia)for(const f of fs.readdirSync(MEDIA))try{const st=fs.statSync(path.join(MEDIA,f));if(st.isFile())files.push({kind:'media',name:f,size:st.size})}catch{}
  return {format:'church-screens-backup',version:1,created:new Date().toISOString(),label:label||'',state,files};
}
const fileDir=k=>k==='bible'?BDIR:MEDIA;
function headerBuf(man){const m=Buffer.from(JSON.stringify(man));return Buffer.concat([Buffer.from('CSBK1\n'+String(m.length).padStart(10,'0')+'\n'),m])}
async function streamBackup(res,withMedia){
  const man=manifestFor(withMedia),gz=zlib.createGzip({level:6});
  res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="church-screens-backup-${today()}.csbackup"`});
  gz.pipe(res);gz.write(headerBuf(man));
  for(const f of man.files)await new Promise(ok=>{const rs=fs.createReadStream(path.join(fileDir(f.kind),f.name));rs.on('end',ok);rs.on('error',ok);rs.pipe(gz,{end:false})});
  gz.end();
}
function parseBackup(gzBuf){
  const buf=zlib.gunzipSync(gzBuf);
  if(buf.slice(0,6).toString()!=='CSBK1\n')throw new Error('This is not a Church Screens backup file');
  const len=+buf.slice(6,16).toString(),man=JSON.parse(buf.slice(17,17+len).toString('utf8'));
  let off=17+len;const files=man.files.map(f=>{const data=buf.slice(off,off+f.size);off+=f.size;return {...f,data}});
  if(!man.state||man.state.v!==2)throw new Error('The backup has no usable data');
  return {man,files};
}
function makeAuto(label){
  try{
    const man=manifestFor(false,label),parts=[headerBuf(man)];
    for(const f of man.files)parts.push(fs.readFileSync(path.join(BDIR,f.name)));
    const slug=String(label||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,30);
    fs.writeFileSync(path.join(BKDIR,`auto-${Date.now()}${slug?'-'+slug:''}.csbackup`),zlib.gzipSync(Buffer.concat(parts)));
    const all=fs.readdirSync(BKDIR).filter(f=>f.startsWith('auto-')).sort();
    all.slice(0,Math.max(0,all.length-20)).forEach(f=>{try{fs.unlinkSync(path.join(BKDIR,f))}catch{}});
  }catch(e){console.error('auto backup failed',e)}
}
function autoList(){return fs.readdirSync(BKDIR).filter(f=>/^auto-\d+/.test(f)).sort().reverse().map(f=>{const m=f.match(/^auto-(\d+)-?(.*)\.csbackup$/)||[];
  return {name:f,time:+m[1],label:(m[2]||'').replace(/-/g,' ').replace(/^./,c=>c.toUpperCase()),size:fs.statSync(path.join(BKDIR,f)).size}})}
function applyBackup({man,files}){
  makeAuto('Before restore');
  for(const f of fs.readdirSync(BDIR).filter(f=>f.endsWith('.json')))try{fs.unlinkSync(path.join(BDIR,f))}catch{}
  for(const k in BIBLES)delete BIBLES[k];for(const k in LOWER)delete LOWER[k];
  let media=0;
  for(const f of files){const dest=path.join(fileDir(f.kind),path.basename(f.name));
    if(f.kind==='bible')fs.writeFileSync(dest,f.data);
    else if(f.kind==='media'&&!fs.existsSync(dest)){fs.writeFileSync(dest,f.data);media++}}
  loadBibles();state=man.state;migrate(state);writeState();push(null);
  try{exports.onState&&exports.onState(state)}catch{}
  return media;
}

/* ---------- phone remote ---------- */
let REMOTE={pin:''};
// Wrong PIN guesses: after 5 wrong tries a device has to wait 5 minutes, so the 4-digit PIN can't be guessed by trying them all.
const TRIES={},MAX_TRIES=5,LOCK_MS=5*60*1000;
const ipOf=req=>String(req.socket.remoteAddress||'');
function pinLocked(req){const t=TRIES[ipOf(req)];if(!t||!t.until)return 0;const left=t.until-Date.now();if(left>0)return Math.ceil(left/1000);delete TRIES[ipOf(req)];return 0}
function pinOK(req,pin){
  if(isLocal(req))return true;
  if(pinLocked(req))return false;
  if(REMOTE.pin&&String(pin||'')===REMOTE.pin){delete TRIES[ipOf(req)];return true}
  const t=TRIES[ipOf(req)]=TRIES[ipOf(req)]||{n:0};if(++t.n>=MAX_TRIES)t.until=Date.now()+LOCK_MS;
  return false;
}
function newPin(){REMOTE.pin=String(Math.floor(1000+Math.random()*9000));try{fs.writeFileSync(path.join(DATA,'remote.json'),JSON.stringify(REMOTE))}catch{}}
let BOOKS=[];try{BOOKS=eval(fs.readFileSync(path.join(PUB,'bible.js'),'utf8').match(/const BOOKS=(\[[\s\S]*?\]\]);/)[1])}catch{}
const SUP='⁰¹²³⁴⁵⁶⁷⁸⁹',sup=n=>String(n).split('').map(d=>SUP[d]).join('');
function itemOf(id){return (state.items||[]).find(i=>i.id===id)||(id==='temp'&&state.temp&&state.temp.id==='temp'?state.temp:null)}
function goLive(itemId,idx){state.live={kind:'item',itemId,idx};state.liveSeq=((state.liveSeq||0)+1)%1e9;state.vctl={seq:((state.vctl&&state.vctl.seq)||0)+1,state:'play',restart:false};state.layers.text=true;state.layers.black=false}
// a verse shown on its own (from the Bible tab) carries on verse by verse
function tempVerse(d){
  const t=state.temp,sc=t&&t.scripture,sl=t&&t.slides[state.live.idx];if(!sc||!sl)return false;
  const v=d>0?(sl.v2||sl.v1)+1:sl.v1-1,b=BIBLES[sc.tr],ch=b&&b.books[sc.b]&&b.books[sc.b][sc.c-1];if(!ch||v<1||!ch[v-1])return false;
  const abbr=b.abbr||'',name=(BOOKS[sc.b]||['?'])[0],ref=`${name} ${sc.c}:${v}`;
  state.temp={...t,title:ref+(abbr?` (${abbr})`:''),scripture:{...sc,v1:v,v2:v},slides:[{id:Math.random().toString(36).slice(2,10),v1:v,v2:v,label:`${sc.c}:${v}`,text:((state.bible||{}).numbers!==false?sup(v)+' ':'')+ch[v-1],ref:ref+(abbr?' · '+abbr:'')}]};
  goLive('temp',0);return true;
}
function step(d){
  const L=state.live,items=state.items||[];
  if(!L||L.kind!=='item'){if(d>0){const it=items.find(i=>i.slides&&i.slides.length);if(it)goLive(it.id,0)}return}
  if(L.itemId==='temp'){const t=itemOf('temp');if(t&&L.idx+d>=0&&L.idx+d<t.slides.length)goLive('temp',L.idx+d);else tempVerse(d);return}
  const k=items.findIndex(i=>i.id===L.itemId),it=items[k];
  if(it&&L.idx+d>=0&&L.idx+d<it.slides.length)return goLive(it.id,L.idx+d);
  for(let j=k+d;j>=0&&j<items.length;j+=d)if(items[j].slides.length)return goLive(items[j].id,d>0?0:items[j].slides.length-1);
}
function runCmd(c){
  const L=state.layers;
  if(c.cmd==='next')step(1);else if(c.cmd==='prev')step(-1);
  else if(c.cmd==='go'){const it=itemOf(c.itemId);if(it&&it.slides[c.idx])goLive(it.id,+c.idx)}
  else if(c.cmd==='fav'){const f=(state.favorites||[]).find(x=>x.id===c.id);
    if(f&&f.kind==='item'){if(f.item&&(f.item.slides||[]).length){state.temp={...JSON.parse(JSON.stringify(f.item)),id:'temp',favId:f.id};goLive('temp',0)}}
    else if(f){state.live={kind:'fav',id:c.id};state.liveSeq=((state.liveSeq||0)+1)%1e9;L.text=true;L.black=false}}
  else if(c.cmd==='text')L.text=!L.text;else if(c.cmd==='black')L.black=!L.black;else if(c.cmd==='lower')L.lower=!L.lower;
  else return false;
  save();push(null);return true;
}
let VPOS={};
// Pictures/videos dragged straight into a service are "this service only". Once no saved service
// (or anything else) uses one, it's removed along with its file.
function cleanTempMedia(){
  const temp=(state.media||[]).filter(m=>m.temp);if(!temp.length)return;
  const rest=JSON.stringify({...state,media:(state.media||[]).filter(m=>!m.temp)});
  const gone=temp.filter(m=>!rest.includes('"'+m.id+'"'));if(!gone.length)return;
  state.media=state.media.filter(m=>!gone.includes(m));
  const still=JSON.stringify(state);
  for(const m of gone){const f=String(m.url||'').replace(/^\/media\//,'');if(f&&!still.includes('/media/'+f)){try{fs.unlinkSync(path.join(MEDIA,path.basename(f)))}catch{};try{fs.unlinkSync(path.join(DATA,'thumbs',path.basename(f)+'.jpg'))}catch{}}}
  save();
}
// Reads the saved data. If the file is missing it's a first run (sample content). If it's there but damaged,
// it's kept aside and the newest automatic backup is loaded instead, so the library is never silently replaced.
function loadState(){
  const read=f=>{const s=JSON.parse(fs.readFileSync(f,'utf8'));if(!s||s.v!==2)throw new Error('not usable');return s};
  if(!fs.existsSync(FILE)){
    // a save that was interrupted right before the swap leaves only the temporary file
    try{const s=read(FILE+'.tmp');fs.renameSync(FILE+'.tmp',FILE);return s}catch{}
    return defaults();
  }
  try{return read(FILE)}catch(e){console.error('saved data could not be read',e)}
  const kept='presenter-state.damaged-'+Date.now()+'.json';
  try{fs.renameSync(FILE,path.join(DATA,kept))}catch{}
  for(const f of autoList()){
    try{const {man}=parseBackup(fs.readFileSync(path.join(BKDIR,f.name)));
      NOTICE=`The saved data couldn’t be read, so the automatic backup from ${new Date(f.time).toLocaleString()} was loaded. Anything changed after that may need redoing.`;
      return man.state}catch{}
  }
  NOTICE='The saved data couldn’t be read and no backup was found, so the app started fresh. The damaged file was kept in the data folder as '+kept+'.';
  return defaults();
}
function ips(){return Object.values(os.networkInterfaces()).flat().filter(i=>i&&i.family==='IPv4'&&!i.internal).map(i=>i.address)}
exports.start=(port,dataDir)=>new Promise(ok=>{
  dataDir=dataDir||path.join(__dirname,'data');DATA=dataDir;
  fs.mkdirSync(dataDir,{recursive:true});
  FILE=path.join(dataDir,'presenter-state.json');MEDIA=path.join(dataDir,'media');fs.mkdirSync(MEDIA,{recursive:true});
  BKDIR=path.join(dataDir,'backups');fs.mkdirSync(BKDIR,{recursive:true});
  state=loadState();
  migrate(state);
  if(NOTICE)try{writeState()}catch(e){console.error(e)}   // save the recovered data straight away
  // every launch starts on a blank, unsaved service (it isn't added to All services unless it's saved)
  state.scratch={id:'scratch',name:'',date:today(),items:[]};state.current='scratch';state.items=state.scratch.items;
  if(state.live&&state.live.kind==='item')state.live=null;
  cleanTempMedia();
  BDIR=path.join(dataDir,'bibles');fs.mkdirSync(BDIR,{recursive:true});loadBibles();
  try{REMOTE=JSON.parse(fs.readFileSync(path.join(dataDir,'remote.json'),'utf8'))}catch{}if(!REMOTE.pin)newPin();
  makeAuto('App started');
  let lastAuto=JSON.stringify(state);setInterval(()=>{const now=JSON.stringify(state);if(now!==lastAuto){lastAuto=now;makeAuto('')}},60*60*1000);
  // Any unexpected problem with one request is answered with an error instead of stopping the whole server.
  http.createServer((req,res)=>{
    try{handle(req,res)}catch(e){console.error('request failed',req.url,e);try{if(!res.headersSent)res.statusCode=500;res.end()}catch{}}
  }).listen(port,'0.0.0.0',ok);
  function handle(req,res){
    let url;try{url=decodeURIComponent(req.url.split('?')[0])}catch{res.statusCode=400;return res.end('Bad address')}
    if(url==='/events'){
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Access-Control-Allow-Origin':'*'});
      const isLite=/[?&]lite=1/.test(req.url);res.write(msg(null,isLite));clients.set(res,isLite);req.on('close',()=>clients.delete(res));return;
    }
    const Q=new URL(req.url,'http://x').searchParams;
    const local=isLocal(req);
    const LOCAL_ONLY=['/api/update','/api/update-check','/api/update-install','/api/vpos','/api/displays','/api/output-open','/api/state','/api/upload','/api/restore','/api/remote-pin','/api/remote-info','/api/backup','/api/backup-info'];
    if(!local&&(LOCAL_ONLY.includes(url)||(url==='/api/bibles'&&req.method!=='GET')))return json(res,{error:'Only allowed on the computer running Church Screens'},403);
    if(url==='/api/backup-info'){let n=0,bytes=0;for(const f of fs.readdirSync(MEDIA))try{const st=fs.statSync(path.join(MEDIA,f));if(st.isFile()){n++;bytes+=st.size}}catch{}return json(res,{mediaCount:n,mediaBytes:bytes,auto:autoList()})}
    if(url==='/api/backup'){streamBackup(res,Q.get('media')!=='0').catch(e=>{console.error(e);res.end()});return}
    if(req.method==='POST'&&url==='/api/restore'){
      (async()=>{try{
        const auto=Q.get('auto');const buf=auto?fs.readFileSync(path.join(BKDIR,path.basename(auto))):await readBody(req);
        json(res,{ok:true,media:applyBackup(parseBackup(buf))});
      }catch(e){json(res,{error:e.message||String(e)},400)}})();return;
    }
    if(url==='/api/update')return json(res,UPD);
    if(req.method==='POST'&&(url==='/api/update-check'||url==='/api/update-install')){
      if(!exports.onUpdate)return json(res,{ok:false});
      if(url==='/api/update-check')UPD={...UPD,state:'checking',error:undefined};
      try{exports.onUpdate(url==='/api/update-check'?'check':'install')}catch{}return json(res,{ok:true})}
    if(url==='/api/vpos'){
      if(req.method==='POST'){readBody(req).then(b=>{try{const j=JSON.parse(b);VPOS={url:String(j.url||''),t:+j.t||0,d:+j.d||0,paused:!!j.paused,at:Date.now()}}catch{}json(res,{ok:true})});return}
      return json(res,{...VPOS,age:Date.now()-(VPOS.at||0)});
    }
    if(url==='/api/displays')return json(res,{displays:DISPLAYS,app:!!exports.onOpenOutput});
    if(req.method==='POST'&&url==='/api/output-open'){try{exports.onOpenOutput&&exports.onOpenOutput()}catch{}return json(res,{ok:true})}
    if(url==='/api/remote-info')return json(res,{ips:ips(),port,pin:REMOTE.pin});
    if(req.method==='POST'&&url==='/api/remote-pin'){newPin();return json(res,{ok:true})}
    if(url==='/api/remote-check'){const ok=pinOK(req,Q.get('pin'));return json(res,{ok,locked:ok?0:pinLocked(req)})}
    if(req.method==='POST'&&url==='/api/cmd'){
      if(!pinOK(req,req.headers['x-pin']))return json(res,{error:'pin',locked:pinLocked(req)},401);
      readBody(req).then(b=>{let c={};try{c=JSON.parse(b.toString()||'{}')}catch{}json(res,{ok:runCmd(c)})})
        .catch(e=>{console.error('remote command failed',e);json(res,{ok:false},500)});return;
    }
    if(url==='/api/notice'){const text=local?NOTICE:'';if(local)NOTICE='';return json(res,{text})}
    if(url==='/api/bibles'&&req.method==='GET')return json(res,Object.values(BIBLES).map(b=>({id:b.id,name:b.name,abbr:b.abbr,verses:b.count})));
    if(url==='/api/bibles'&&req.method==='POST'){
      const chunks=[];req.on('data',c=>chunks.push(c));
      req.on('end',()=>{try{const b=JSON.parse(Buffer.concat(chunks).toString('utf8'));
        b.id=(b.abbr||'bible').toLowerCase().replace(/[^a-z0-9]/g,'')+'-'+Date.now().toString(36);
        b.count=b.books.reduce((n,chs)=>n+chs.reduce((m,vs)=>m+vs.filter(Boolean).length,0),0);
        fs.writeFileSync(path.join(BDIR,b.id+'.json'),JSON.stringify(b));BIBLES[b.id]=b;json(res,{id:b.id,count:b.count})}catch(e){json(res,{error:String(e)},400)}});return;
    }
    if(url==='/api/bibles'&&req.method==='DELETE'){const id=Q.get('id');if(BIBLES[id]){delete BIBLES[id];delete LOWER[id];try{fs.unlinkSync(path.join(BDIR,path.basename(id)+'.json'))}catch{}}return json(res,{ok:true})}
    if(url==='/api/bible'){const b=BIBLES[Q.get('id')];if(!b)return json(res,{error:'not found'},404);return json(res,{id:b.id,name:b.name,abbr:b.abbr,chapters:b.books.map(chs=>chs.map(vs=>vs.length))})}
    if(url==='/api/passage'){const b=BIBLES[Q.get('id')];const ch=b&&b.books[+Q.get('b')]&&b.books[+Q.get('b')][+Q.get('c')-1];return json(res,{verses:ch||[]})}
    if(url==='/api/search'){
      const id=Q.get('id');if(!BIBLES[id])return json(res,{total:0,results:[]});
      const q=norm(Q.get('q')||'').trim(),words=q.split(/\s+/).filter(Boolean);if(!words.length)return json(res,{total:0,results:[]});
      const hits=[];for(const r of lowerOf(id)){if(words.every(w=>r[3].includes(w)))hits.push(r)}
      hits.sort((a,b)=>(b[3].includes(q)?1:0)-(a[3].includes(q)?1:0));
      return json(res,{total:hits.length,results:hits.slice(0,150).map(([b,c,v])=>[b,c,v,BIBLES[id].books[b][c-1][v-1]])});
    }
    if(req.method==='POST'&&url==='/api/alert-done'){
      let b='';req.on('data',c=>b+=c);
      req.on('end',()=>{try{const {seq}=JSON.parse(b);if(state.alert&&state.alert.on&&state.alert.seq===seq){state.alert.on=false;save();push(null)}}catch{};json(res,{ok:true})});return;
    }
    if(url==='/api/info'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({ips:ips(),port}))}
    if(req.method==='POST'&&url==='/api/state'){
      let b='';req.on('data',c=>b+=c);
      req.on('end',()=>{try{state=JSON.parse(b);save();push(req.headers['x-client']||null);try{exports.onState&&exports.onState(state)}catch(e){console.error(e)}res.end('ok')}catch{res.statusCode=400;res.end()}});return;
    }
    if(req.method==='POST'&&url==='/api/upload'){
      const ext=(path.extname(decodeURIComponent(req.headers['x-filename']||'')).toLowerCase().match(/^\.[a-z0-9]{2,5}$/)||['.png'])[0];
      const name=Date.now().toString(36)+Math.random().toString(36).slice(2,6)+ext;
      const ws=fs.createWriteStream(path.join(MEDIA,name));req.pipe(ws);
      ws.on('finish',()=>{res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({url:'/media/'+name}))});
      ws.on('error',e=>{console.error('upload failed',e);try{fs.unlinkSync(path.join(MEDIA,name))}catch{};json(res,{error:'The file could not be saved (is the disk full?)'},500)});return;
    }
    // Small still pictures for video/picture thumbnails, made once by the operator screen and kept in the data folder
    // (thumbs/<media file name>.jpg) so they show straight away after a restart.
    if(url.startsWith('/thumb/')){
      const f=path.join(DATA,'thumbs',path.basename(url)+'.jpg');
      if(req.method==='POST'){
        if(!local)return json(res,{error:'Only allowed on the computer running Church Screens'},403);
        readBody(req).then(b=>{if(!b.length||b.length>2e6)return json(res,{error:'bad thumbnail'},400);
          try{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,b);json(res,{ok:true})}catch(e){json(res,{error:String(e)},500)}}).catch(()=>json(res,{error:'upload failed'},400));
        return;
      }
      return fs.readFile(f,(e,d)=>{if(e){res.statusCode=404;return res.end()}res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'max-age=86400'});res.end(d)});
    }
    let file;
    if(url.startsWith('/media/')){
      file=path.join(MEDIA,path.basename(url));
      return fs.stat(file,(e,st)=>{
        if(e){res.statusCode=404;return res.end()}
        const type=TYPES[path.extname(file).toLowerCase()]||'application/octet-stream',m=/bytes=(\d*)-(\d*)/.exec(req.headers.range||'');
        if(m){const start=m[1]?+m[1]:st.size-(+m[2]),end=m[1]&&m[2]?Math.min(+m[2],st.size-1):st.size-1;
          if(start>=st.size||start<0){res.writeHead(416,{'Content-Range':'bytes */'+st.size});return res.end()}
          res.writeHead(206,{'Content-Type':type,'Content-Range':`bytes ${start}-${end}/${st.size}`,'Accept-Ranges':'bytes','Content-Length':end-start+1,'Cache-Control':'max-age=3600'});
          fs.createReadStream(file,{start,end}).on('error',()=>res.end()).pipe(res);
        }else{res.writeHead(200,{'Content-Type':type,'Accept-Ranges':'bytes','Content-Length':st.size,'Cache-Control':'max-age=3600'});fs.createReadStream(file).on('error',()=>res.end()).pipe(res)}
      });
    }
    else if(url==='/'||url==='/operator')file=path.join(PUB,'operator.html');
    else if(url==='/output')file=path.join(PUB,'output.html');
    else if(url==='/lower')file=path.join(PUB,'lower.html');
    else if(url==='/remote')file=path.join(PUB,'remote.html');
    else file=path.join(PUB,path.basename(url));
    fs.readFile(file,(e,d)=>{
      if(e){res.statusCode=404;return res.end('Not found')}
      res.writeHead(200,{'Content-Type':TYPES[path.extname(file).toLowerCase()]||'application/octet-stream','Cache-Control':'no-cache','Access-Control-Allow-Origin':'*'});res.end(d);
    });
  }
});
