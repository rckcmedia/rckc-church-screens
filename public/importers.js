// Song importers: EasyWorship 6/7 databases (Songs.db + SongWords.db) and plain-text / SongSelect .txt files.
// Includes a small read-only SQLite reader so nothing extra needs installing.

/* ---------- minimal read-only SQLite reader ---------- */
function sqliteOpen(buf){
  const u8=buf instanceof Uint8Array?buf:new Uint8Array(buf),dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
  if(new TextDecoder().decode(u8.subarray(0,15))!=='SQLite format 3')throw new Error('Not a database file');
  let ps=dv.getUint16(16);if(ps===1)ps=65536;
  const usable=ps-u8[20],enc=dv.getUint32(56);
  const dec=enc===2?new TextDecoder('utf-16le'):enc===3?new TextDecoder('utf-16be'):new TextDecoder('utf-8');
  const page=n=>(n-1)*ps;
  function varint(o){let v=0;for(let i=0;i<9;i++){const b=u8[o+i];if(i===8){v=v*256+b;return [v,o+9]}v=v*128+(b&127);if(!(b&128))return [v,o+i+1]}return [v,o+9]}
  function payload(o,P){ // local part + overflow chain
    const X=usable-35;if(P<=X)return u8.subarray(o,o+P);
    const M=Math.floor((usable-12)*32/255)-23;let K=M+((P-M)%(usable-4));const local=K<=X?K:M;
    const out=new Uint8Array(P);out.set(u8.subarray(o,o+local));let got=local,next=dv.getUint32(o+local);
    while(next&&got<P){const po=page(next),take=Math.min(usable-4,P-got);out.set(u8.subarray(po+4,po+4+take),got);got+=take;next=dv.getUint32(po)}
    return out;
  }
  function record(p){
    const rv=new DataView(p.buffer,p.byteOffset,p.byteLength);let [hs,o]=(()=>{let v=0,i=0;for(;i<9;i++){const b=p[i];v=v*128+(b&127);if(!(b&128))break}return [v,i+1]})();
    const types=[];while(o<hs){let v=0,i=0;for(;i<9;i++){const b=p[o+i];v=v*128+(b&127);if(!(b&128))break}types.push(v);o+=i+1}
    let d=hs;const vals=[];
    for(const t of types){
      if(t===0){vals.push(null)}else if(t>=1&&t<=6){const n=[0,1,2,3,4,6,8][t];let v=0;for(let i=0;i<n;i++)v=v*256+p[d+i];if(p[d]&128)v-=Math.pow(2,8*n);vals.push(v);d+=n}
      else if(t===7){vals.push(rv.getFloat64(d));d+=8}else if(t===8){vals.push(0)}else if(t===9){vals.push(1)}
      else if(t>=12&&t%2===0){const n=(t-12)/2;vals.push(p.subarray(d,d+n));d+=n}
      else if(t>=13){const n=(t-13)/2;vals.push(dec.decode(p.subarray(d,d+n)));d+=n}
    }
    return vals;
  }
  function* rows(root){ // walks a table b-tree, yields [rowid, values]
    const stack=[root];
    while(stack.length){
      const n=stack.pop(),base=page(n),h=n===1?base+100:base,type=u8[h],cells=dv.getUint16(h+3);
      if(type===5){const kids=[];for(let i=0;i<cells;i++){const c=base+dv.getUint16(h+12+i*2);kids.push(dv.getUint32(c))}kids.push(dv.getUint32(h+8));for(let i=kids.length-1;i>=0;i--)stack.push(kids[i])}
      else if(type===13){for(let i=0;i<cells;i++){let c=base+dv.getUint16(h+8+i*2);let P,id;[P,c]=varint(c);[id,c]=varint(c);yield [id,record(payload(c,P))]}}
    }
  }
  const tables={};
  for(const [,v] of rows(1))if(v[0]==='table')tables[String(v[1]).toLowerCase()]={root:v[3],cols:sqlCols(v[4]||'')};
  return {tables,
    // all rows of a table as objects keyed by column name (lower case)
    all(name){const t=tables[name.toLowerCase()];if(!t)return null;const out=[];
      for(const [id,v] of rows(t.root)){const o={rowid:id};t.cols.forEach((c,i)=>{o[c.name]=c.ipk?id:(v[i]===undefined?null:v[i])});out.push(o)}return out}};
}
function sqlCols(sql){
  const a=sql.indexOf('('),b=sql.lastIndexOf(')');if(a<0)return [];
  const body=sql.slice(a+1,b),parts=[];let depth=0,cur='';
  for(const ch of body){if(ch==='(')depth++;if(ch===')')depth--;if(ch===','&&!depth){parts.push(cur);cur=''}else cur+=ch}parts.push(cur);
  return parts.map(x=>x.trim()).filter(x=>x&&!/^(primary|unique|check|foreign|constraint)\b/i.test(x)).map(x=>{
    const m=x.match(/^(?:"([^"]+)"|\[([^\]]+)\]|`([^`]+)`|(\S+))\s*(.*)$/s);
    return {name:(m[1]||m[2]||m[3]||m[4]).toLowerCase(),ipk:/^integer\s+primary\s+key/i.test((m[5]||'').trim())}});
}

/* ---------- RTF → plain text ---------- */
const CP1252={128:'€',130:'‚',131:'ƒ',132:'„',133:'…',134:'†',135:'‡',136:'ˆ',137:'‰',138:'Š',139:'‹',140:'Œ',142:'Ž',145:'‘',146:'’',147:'“',148:'”',149:'•',150:'–',151:'—',152:'˜',153:'™',154:'š',155:'›',156:'œ',158:'ž',159:'Ÿ'};
function rtfToText(rtf){
  if(!/^\s*\{\\rtf/.test(rtf))return String(rtf||'');
  let out='',i=0,depth=0,uc=1,pendingSkip=0;const skipAt=[];
  const skipGroup=()=>{if(skipAt[skipAt.length-1]!==depth)skipAt.push(depth)};  // skip the rest of the current {group}
  const SKIP=/^(fonttbl|colortbl|stylesheet|info|pict|header|footer|themedata|colorschememapping|latentstyles|datastore|xmlnsTbl|listtable|listoverridetable|rsidtbl|generator)$/;
  while(i<rtf.length){
    const ch=rtf[i];
    if(ch==='{'){depth++;i++;continue}
    if(ch==='}'){if(skipAt.length&&skipAt[skipAt.length-1]===depth){skipAt.pop()}depth--;i++;continue}
    const skipping=skipAt.length>0;
    if(ch==='\\'){
      const nx=rtf[i+1];
      if(nx==='\\'||nx==='{'||nx==='}'){if(!skipping)out+=nx;i+=2;continue}
      if(nx==="'"){const code=parseInt(rtf.substr(i+2,2),16);if(!skipping){if(pendingSkip)pendingSkip--;else out+=CP1252[code]||String.fromCharCode(code)}i+=4;continue}
      if(nx==='*'){skipGroup();i+=2;continue}
      const m=/^\\([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(i,i+40));
      if(!m){i+=2;continue}
      const w=m[1],n=m[2];i+=m[0].length;
      if(SKIP.test(w)){skipGroup();continue}
      if(skipping)continue;
      if(w==='par'||w==='line'||w==='sect'||w==='page')out+='\n';
      else if(w==='tab')out+='\t';
      else if(w==='uc')uc=+n;
      else if(w==='u'){let c=+n;if(c<0)c+=65536;out+=String.fromCharCode(c);pendingSkip=uc}
      continue;
    }
    if(ch==='\r'||ch==='\n'){i++;continue}
    if(!skipping){if(pendingSkip)pendingSkip--;else out+=ch}
    i++;
  }
  return out;
}

/* ---------- lyrics clean-up into Church Screens' format (blank line between sections, label first) ---------- */
const IMP_SECTION=/^\[?\s*((verse|chorus|pre-?chorus|bridge|tag|intro|outro|ending|refrain|interlude|vamp|coda|misc)\b[^\]]*?)\s*\]?:?\s*$/i;
function tidyLyrics(text){
  const lines=String(text).replace(/\r/g,'').split('\n').map(l=>l.replace(/\t/g,' ').replace(/\s+$/,'').trim());
  const blocks=[];let cur=[];
  const flush=()=>{if(cur.length)blocks.push(cur);cur=[]};
  for(const l of lines){if(!l){flush();continue}if(IMP_SECTION.test(l)&&cur.length)flush();cur.push(l)}
  flush();
  return blocks.map(b=>b.join('\n')).join('\n\n');
}

/* ---------- EasyWorship 6 / 7 ---------- */
function importEasyWorship(songsBuf,wordsBuf){
  const sdb=sqliteOpen(songsBuf),wdb=sqliteOpen(wordsBuf);
  const songs=sdb.all('song'),words=wdb.all('word');
  if(!songs)throw new Error('Songs.db doesn’t have a song table — is it the right file?');
  if(!words)throw new Error('SongWords.db doesn’t have a word table — is it the right file?');
  const byId={};for(const w of words){const id=w.song_id??w.songid;if(id!=null&&!byId[id])byId[id]=w.words}
  return songs.map(s=>{
    const id=s.rowid,raw=byId[id]??byId[s.song_id]??'';
    const lyr=tidyLyrics(rtfToText(typeof raw==='string'?raw:new TextDecoder().decode(raw||new Uint8Array())));
    return {title:String(s.title||'Untitled').trim(),author:String(s.author||'').trim(),copyright:String(s.copyright||'').trim(),ccli:String(s.vendor_id||s.reference_number||'').trim(),lyrics:lyr};
  }).filter(s=>s.lyrics.trim());
}

/* ---------- text files (plain or CCLI SongSelect) ---------- */
function importTextSong(text,fileName){
  let lines=String(text).replace(/^﻿/,'').replace(/\r/g,'').split('\n');
  const footer=lines.findIndex(l=>/^\s*(CCLI Song|CCLI License|For use solely with|©|\(c\)|Copyright)/i.test(l));
  let author='',ccli='';
  if(footer>=0){const f=lines.slice(footer);const m=f.join('\n').match(/CCLI Song\s*#?\s*(\d+)/i);if(m)ccli=m[1];
    const k=f.findIndex(l=>/^CCLI Song/i.test(l));if(k>=0&&f[k+1]&&!/^(©|For use|CCLI)/i.test(f[k+1]))author=f[k+1].trim();lines=lines.slice(0,footer)}
  while(lines.length&&!lines[0].trim())lines.shift();
  let title=(fileName||'').replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').trim();
  if(lines.length&&!IMP_SECTION.test(lines[0].trim())&&(lines[1]===undefined||!lines[1].trim())){title=lines[0].trim();lines=lines.slice(1)}
  return {title:title||'Untitled',author,ccli,lyrics:tidyLyrics(lines.join('\n'))};
}

if(typeof module!=='undefined')module.exports={sqliteOpen,rtfToText,tidyLyrics,importEasyWorship,importTextSong};

/* ---------- zip files (.zip, Quelea .qsp, OpenSongApp .osb) ---------- */
async function unzipAll(buf,onProgress){
  const u8=buf instanceof Uint8Array?buf:new Uint8Array(buf),dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
  let e=-1;for(let i=u8.length-22;i>=Math.max(0,u8.length-65558);i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break}
  if(e<0)throw new Error('This isn’t a zip file (if it’s a .7z or .rar file, download the .zip version instead)');
  let n=dv.getUint16(e+10,true),cd=dv.getUint32(e+16,true);
  if(cd===0xffffffff||n===0xffff){ // zip64
    const l=dv.getUint32(e-20,true)===0x07064b50?Number(dv.getBigUint64(e-12,true)):-1;
    if(l<0)throw new Error('This zip file is too large to read');n=Number(dv.getBigUint64(l+32,true));cd=Number(dv.getBigUint64(l+48,true));
  }
  const out=[];let p=cd;
  for(let k=0;k<n;k++){
    if(dv.getUint32(p,true)!==0x02014b50)break;
    const flags=dv.getUint16(p+8,true),method=dv.getUint16(p+10,true);let csize=dv.getUint32(p+20,true),lho=dv.getUint32(p+42,true);
    const nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true);
    const nameB=u8.subarray(p+46,p+46+nl),name=new TextDecoder(flags&0x800?'utf-8':'utf-8').decode(nameB);
    if(csize===0xffffffff||lho===0xffffffff){let x=p+46+nl;const xe=x+xl;while(x<xe){const id=dv.getUint16(x,true),sz=dv.getUint16(x+2,true);
      if(id===1){let q=x+4;if(dv.getUint32(p+24,true)===0xffffffff)q+=8;if(csize===0xffffffff){csize=Number(dv.getBigUint64(q,true));q+=8}if(lho===0xffffffff)lho=Number(dv.getBigUint64(q,true))}x+=4+sz}}
    p+=46+nl+xl+cl;
    if(name.endsWith('/'))continue;
    const ds=lho+30+dv.getUint16(lho+26,true)+dv.getUint16(lho+28,true),raw=u8.subarray(ds,ds+csize);
    let data=null;
    if(method===0)data=raw;
    else if(method===8){try{data=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())}catch{data=null}}
    if(data)out.push({name,data});
    if(onProgress&&k%200===0)onProgress(k,n);
  }
  return out;
}

/* ---------- song-file formats ---------- */
const OL_TYPES={v:'Verse',c:'Chorus',b:'Bridge',p:'Pre-Chorus',i:'Intro',e:'Ending',o:'Tag',t:'Tag'};
// "v1" → "Verse 1", "c" → "Chorus", "pc2" → "Pre-Chorus 2"
function olLabel(code){const m=String(code||'').trim().toLowerCase().match(/^(pc|pre-?chorus|[a-z])[a-z]*?(\d*)([a-z]?)$/);if(!m)return '';
  const t=m[1].startsWith('p')&&m[1]!=='p'?'Pre-Chorus':OL_TYPES[m[1][0]]||'Tag';return t+(m[2]?' '+m[2]:'')+(m[3]?m[3]:'')}
const cleanLine=l=>l.replace(/\{\/?[a-z0-9_]+\}/gi,'').replace(/\[(?:[A-G][#b♯♭]?[^\]\s]{0,7}(?:\/[A-G][#b]?)?)\]/g,'').replace(/\s{2,}/g,' ').trim();
// build our song from [{label, lines}] plus an optional play order of labels
function songFrom(meta,secs,order){
  const seen={},list=[];
  for(const s of secs){const lines=s.lines.map(cleanLine).filter(Boolean);if(!lines.length)continue;
    let lab=s.label||'Verse';if(seen[lab.toLowerCase()]){let k=2;while(seen[(lab+' '+k).toLowerCase()])k++;lab+=' '+k}seen[lab.toLowerCase()]=1;list.push({label:lab,lines})}
  // a lone "Chorus 1" / "Bridge 1" reads better as just "Chorus" / "Bridge"
  const ren={};for(const sec of list){const m=sec.label.match(/^(.*\S) 1$/);if(m&&!/^verse$/i.test(m[1])&&!list.some(o=>o!==sec&&o.label.toLowerCase().startsWith(m[1].toLowerCase()+' '))){ren[sec.label.toLowerCase()]=m[1];sec.label=m[1]}}
  if(order)order=order.map(l=>ren[l.toLowerCase()]||l);
  const lyrics=list.map(s=>s.label+'\n'+s.lines.join('\n')).join('\n\n');
  const song={title:String(meta.title||'Untitled').trim()||'Untitled',author:String(meta.author||'').trim(),copyright:String(meta.copyright||'').trim(),ccli:String(meta.ccli||'').trim(),lyrics};
  const ord=(order||[]).filter(l=>list.some(s=>s.label.toLowerCase()===l.toLowerCase()));
  const asWritten=list.map(s=>s.label.toLowerCase()).join('|');
  if(ord.length&&ord.map(l=>l.toLowerCase()).join('|')!==asWritten)song.order=ord;
  return song;
}
const xmlDoc=t=>{const d=new DOMParser().parseFromString(t,'application/xml');return d.getElementsByTagName('parsererror').length?null:d};
const kid=(el,name)=>{if(!el)return null;for(const c of el.children)if(c.localName.toLowerCase()===name)return c;return null};
const ktext=(el,name)=>{const c=kid(el,name);return c?c.textContent.trim():''};

// OpenLP 2 / 3 song database (.sqlite)
function importOpenLP(buf){
  const db=sqliteOpen(buf),songs=db.all('songs');
  if(!songs)throw new Error('This database has no songs table — is it an OpenLP song database?');
  const authors={},links={};
  (db.all('authors')||[]).forEach(a=>authors[a.id??a.rowid]=a.display_name||[a.first_name,a.last_name].filter(Boolean).join(' '));
  (db.all('authors_songs')||[]).forEach(l=>{(links[l.song_id]=links[l.song_id]||[]).push(authors[l.author_id])});
  const out=[];
  for(const s of songs){
    const doc=s.lyrics?xmlDoc(String(s.lyrics)):null;if(!doc)continue;
    const secs=[...doc.getElementsByTagName('verse')].map(v=>({code:(v.getAttribute('type')||'v')+(v.getAttribute('label')||''),
      lines:v.textContent.replace(/\r/g,'').split('\n').filter(l=>!/^\s*\[---\]\s*$/.test(l))}));
    secs.forEach(x=>x.label=olLabel(x.code));
    const order=String(s.verse_order||'').split(/\s+/).filter(Boolean).map(c=>{const x=secs.find(y=>y.code.toLowerCase()===c.toLowerCase())||secs.find(y=>y.code.toLowerCase()===c.toLowerCase()+'1');return x?x.label:olLabel(c)});
    const id=s.id??s.rowid;
    out.push(songFrom({title:s.title,author:(links[id]||[]).filter(Boolean).join(', '),copyright:s.copyright,ccli:s.ccli_number},secs,order));
  }
  return out.filter(x=>x.lyrics.trim());
}
// OpenSong song file: [V1] markers, lyric lines start with a space, "." chords, ";" comments; [V] with numbered lines = several verses
function parseOpenSong(doc){
  const r=doc.documentElement,raw=ktext(r,'lyrics').replace(/\r/g,'');if(!raw)return null;
  const secs=[];let cur=null;const multi={};
  const name=c=>{const m=c.trim().match(/^([A-Za-z]+)\s*(\d*)$/);if(!m)return c.trim();const t=m[1].toUpperCase(),k=t==='V'?'Verse':t==='C'?'Chorus':t==='B'?'Bridge':t==='P'||t==='PC'?'Pre-Chorus':t==='T'?'Tag':t==='I'?'Intro':t==='E'?'Ending':m[1];return k+(m[2]?' '+m[2]:'')};
  for(let l of raw.split('\n')){
    const m=l.match(/^\s*\[([^\]]+)\]\s*$/);
    if(m){cur={code:m[1].trim(),label:name(m[1]),lines:[]};secs.push(cur);continue}
    if(/^[.;]/.test(l))continue;
    l=l.replace(/\|\|/g,'').replace(/\|/g,'\n').replace(/_/g,'');
    const num=l.match(/^(\d)\s?(.*)$/);
    if(num&&cur){ // numbered lines inside one marker → separate verses
      const key=cur.code+'#'+num[1];let s=multi[key];
      if(!s){s={code:cur.code+num[1],label:name(cur.code.replace(/\d+$/,'')+num[1]),lines:[]};multi[key]=s;secs.push(s)}
      s.lines.push(...num[2].split('\n'));continue}
    if(!cur){cur={code:'V',label:'Verse',lines:[]};secs.push(cur)}
    cur.lines.push(...l.split('\n'));
  }
  const pres=ktext(r,'presentation').split(/\s+/).filter(Boolean).map(c=>{const x=secs.find(s=>s.code.toLowerCase()===c.toLowerCase())||secs.find(s=>s.code.toLowerCase()===c.toLowerCase()+'1');return x?x.label:name(c)});
  return songFrom({title:ktext(r,'title'),author:ktext(r,'author'),copyright:ktext(r,'copyright'),ccli:ktext(r,'ccli')},secs.filter(s=>s.lines.some(x=>x.trim())),pres);
}
// Quelea song (inside .qsp packs): <song><title/><author/><lyrics><section title="Verse 1"><lyrics>…</lyrics></section>…
function parseQuelea(doc){
  const r=doc.documentElement,secs=[];
  for(const sec of r.getElementsByTagName('section')){
    const inner=kid(sec,'lyrics');let txt=inner?inner.textContent:[...sec.childNodes].filter(n=>n.nodeType===3||n.nodeType===4).map(n=>n.textContent).join('');
    const lines=txt.replace(/\r/g,'').split('\n').filter(l=>!/^\s*([A-G][#b]?(m|maj|min|sus|dim|aug|add)?\d*(\/[A-G][#b]?)?\s*)+$/.test(l)); // drop chord-only lines
    let t=(sec.getAttribute('title')||'').trim();if(t&&!/^(verse|chorus|pre-?chorus|bridge|tag|intro|outro|ending|refrain|interlude|vamp|coda)\b/i.test(t))t='Verse '+t;
    secs.push({label:t||'Verse',lines});
  }
  if(!secs.length)return null;
  return songFrom({title:ktext(r,'title'),author:ktext(r,'author'),copyright:ktext(r,'copyright'),ccli:ktext(r,'ccli')},secs,[]);
}
// OpenLyrics (.xml, exported by OpenLP and others)
function parseOpenLyrics(doc){
  const r=doc.documentElement,props=kid(r,'properties'),titles=kid(props,'titles'),authors=kid(props,'authors');
  const lineText=el=>{let s='';for(const n of el.childNodes){if(n.nodeType===3||n.nodeType===4)s+=n.textContent;else if(n.localName==='br')s+='\n';else if(n.localName!=='comment'&&n.localName!=='chord')s+=lineText(n);else if(n.localName==='chord')s+=lineText(n)}return s};
  const secs=[...r.getElementsByTagName('verse')].map(v=>{const code=v.getAttribute('name')||'v1';
    return {code,label:olLabel(code),lines:[...v.getElementsByTagName('lines')].flatMap(l=>lineText(l).split('\n'))}});
  if(!secs.length)return null;
  const order=ktext(props,'verseorder').split(/\s+/).filter(Boolean).map(c=>{const x=secs.find(s=>s.code.toLowerCase()===c.toLowerCase());return x?x.label:olLabel(c)});
  return songFrom({title:titles?ktext(titles,'title'):'',author:authors?[...authors.children].map(a=>a.textContent.trim()).filter(Boolean).join(', '):'',
    copyright:ktext(props,'copyright'),ccli:ktext(props,'cclino')},secs,order);
}
function importSongXML(text){
  text=String(text).replace(/^﻿/,'');if(!/^\s*</.test(text))return null;
  const doc=xmlDoc(text);if(!doc)return null;const root=doc.documentElement.localName.toLowerCase();
  if(root!=='song')return null;
  if(doc.getElementsByTagName('section').length)return parseQuelea(doc);
  if(kid(doc.documentElement,'properties'))return parseOpenLyrics(doc);
  return parseOpenSong(doc);
}
// any of: OpenLP .sqlite, Quelea .qsp, OpenSong(App) .zip/.osb or single files, OpenLyrics .xml
async function importSongPack(file,onProgress){
  const name=file.name.toLowerCase(),buf=new Uint8Array(await file.arrayBuffer());
  if(/\.(7z|rar)$/.test(name))throw new Error('.7z and .rar files can’t be read here — download the .zip, .qsp or OpenLP .sqlite version instead');
  if(new TextDecoder().decode(buf.subarray(0,15))==='SQLite format 3')return importOpenLP(buf);
  if(buf[0]===0x50&&buf[1]===0x4b){
    const out=[],entries=await unzipAll(buf,onProgress),dec=new TextDecoder();
    for(const e of entries){try{const s=importSongXML(dec.decode(e.data));if(s&&s.lyrics.trim())out.push(s)}catch{}}
    return out;
  }
  const s=importSongXML(new TextDecoder().decode(buf));
  if(!s)throw new Error('Not a song file this importer understands');
  return s.lyrics.trim()?[s]:[];
}
if(typeof module!=='undefined')Object.assign(module.exports,{unzipAll,importOpenLP,importSongXML,importSongPack});
