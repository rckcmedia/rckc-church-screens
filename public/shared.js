// Shared slide rendering used by the operator screen and the output.
// A slide is drawn as two layers: background (theme colour/image/video, or a media file) and foreground (text).
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const u1920=v=>`calc(${v}/1920*100cqw)`;
function hexA(h,a){h=String(h||'#000').replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');const n=parseInt(h,16)||0;return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`}
// text shadow from the theme's shadow settings; k scales it (smaller for the reference line)
function shadowCSS(t,k=1){if(!t.shadow)return '';const u=u1920;return `text-shadow:${u((t.shadowX??0)*k)} ${u((t.shadowY??4)*k)} ${u((t.shadowBlur??18)*k)} ${hexA(t.shadowColor||'#000000',t.shadowOpacity??0.55)};`}
const FILL='position:absolute;inset:0;width:100%;height:100%;';
function themeBg(t){
  if(!t)return '#000';
  const g=t.bg2&&t.bg2!==t.bg?`radial-gradient(120% 120% at 30% 20%, ${t.bg2}, ${t.bg} 70%)`:t.bg;
  return t.bgImage?`url('${String(t.bgImage).replace(/'/g,"%27")}') center/cover no-repeat, ${t.bg}`:g;
}
// mode: 'thumb' (still frame), 'monitor' (plays, always muted), 'live' (plays, real audio settings)
// How a picture/video sits on the slide: fit (cover/contain/fill), size % and position offsets (% of the slide).
function mediaCSS(m){
  const k=(m.scale??100)/100,x=+m.x||0,y=+m.y||0;
  return `${FILL}object-fit:${m.fit||'cover'};transform:translate(${x}%,${y}%) scale(${k});transform-origin:50% 50%;`;
}
function videoTag(url,fit,mode,o={}){
  // Thumbnails show a still frame (made once per video) instead of a video player, which keeps the operator screen light.
  if(mode==='thumb'&&typeof getPoster==='function'){
    const p=getPoster(url,'video');
    return p?`<img ${o.data?'data-mel="1"':''} src="${p}" style="${o.css||FILL+'object-fit:'+(fit||'cover')}">`
      :`<div style="${FILL}background:#111;display:grid;place-items:center;color:#555;font-size:8cqw">▶</div>`;   // while the still frame is being made
  }
  const play=mode!=='thumb';
  return `<video ${o.data||''} src="${esc(url)}${play?'':'#t=0.5'}" ${play?'autoplay':''} ${o.loop!==false?'loop':''} ${mode==='live'&&o.mute===false?'':'muted'} playsinline preload="${play?'auto':'metadata'}" style="${o.css||FILL+'object-fit:'+(fit||'cover')+';background:#000'}"></video>`;
}
// Pictures placed on a theme (e.g. a logo) sit above the background and below the text.
// Pages call setShared(S) so these can look up the media library.
let SHARED_S=null;function setShared(st){SHARED_S=st;applyFonts(st)}
// Imported fonts (Settings → Fonts) are files in the media folder; each page loads them with @font-face.
let FONT_SIG=null;
function applyFonts(st){
  if(typeof document==='undefined')return;
  const list=((st&&st.fonts)||[]).filter(f=>f.url),sig=JSON.stringify(list.map(f=>[f.family,f.url,f.weight,f.italic]));if(sig===FONT_SIG)return;FONT_SIG=sig;
  let el=document.getElementById('cs-fonts');if(!el){el=document.createElement('style');el.id='cs-fonts';document.head.appendChild(el);
    if(document.fonts)document.fonts.addEventListener('loadingdone',()=>{try{if(typeof fitSlides==='function')fitSlides()}catch{}})}
  el.textContent=list.map(f=>`@font-face{font-family:'${String(f.family).replace(/['\\]/g,'')}';src:url('${f.url}');font-weight:${+f.weight||400};font-style:${f.italic?'italic':'normal'};font-display:block}`).join('\n');
}
function themeOverlays(t){return ((t&&t.overlays)||[]).map(o=>{const m=SHARED_S&&findMedia(SHARED_S,o.media);return m?{...m,ovid:o.id}:null}).filter(Boolean)}
function overlayHTML(t,mode){
  return themeOverlays(t).map(m=>m.type==='video'?videoTag(m.url,m.fit,mode==='live'?'monitor':mode,{loop:true,css:mediaCSS(m),data:`data-ov="${m.ovid}"`})
    :`<img data-ov="${m.ovid}" src="${esc(m.url)}" style="${mediaCSS(m)}">`).join('');
}
function overlayKey(t){return JSON.stringify(themeOverlays(t).map(m=>[m.ovid,m.url]))}
// restyle overlay pictures in place (so dragging one doesn't rebuild anything)
function restyleOverlays(root,t){const ms=themeOverlays(t);root.querySelectorAll('[data-ov]').forEach(el=>{const m=ms.find(x=>x.ovid===el.dataset.ov);if(m){const c=mediaCSS(m);if(el._css!==c){el._css=c;el.style.cssText=c}}})}
function bgHTML(t,media,opts={}){
  const mode=opts.mode||'thumb';
  if(opts.black)return `<div class="slide bg" style="${FILL}background:#000"></div>`;
  if(media){
    // the slide's theme shows around a picture/video that has been shrunk or moved
    const css=mediaCSS(media);
    const inner=media.type==='video'?videoTag(media.url,media.fit,mode,{loop:media.loop,mute:media.mute,data:'data-media="1" data-mel="1"',css})
      :`<img data-mel="1" src="${esc(mode==='thumb'&&typeof getPoster==='function'&&getPoster(media.url,'image')||media.url)}" style="${css}">`;   // thumbnails use a small copy once it's made
    const tv=t&&t.bgVideo?videoTag(t.bgVideo,'cover',mode==='live'?'monitor':mode,{loop:true}):'';
    return `<div class="slide bg" style="${FILL}overflow:hidden;background:${t?themeBg(t):'#000'}">${tv}${inner}${opts.noOv?'':overlayHTML(t,mode)}</div>`;
  }
  t=t||{};
  return `<div class="slide bg" style="${FILL}overflow:hidden;background:${themeBg(t)}">${t.bgVideo?videoTag(t.bgVideo,'cover',mode==='live'?'monitor':mode,{loop:true}):''}${opts.noOv?'':overlayHTML(t,mode)}</div>`;
}
// Foreground text layer (transparent). opts: hideText, ref
// scripture verse numbers (superscript digits) can have their own colour
/* ---------- formatted slide text ----------
 A slide's text is always kept as plain text; s.html is an optional formatted copy (bold, italic, underline,
 colour, font, size) that's used only while it still matches the plain text, so anything that edits the plain
 text (song editor, item editor…) simply shows it unformatted instead of showing something stale. */
function richText(h){return String(h||'').replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&')}
const RICH_SIZES={1:.6,2:.8,3:1,4:1.15,5:1.35,6:1.6,7:2};
// keeps only <b> <i> <u> <br> and <span> with colour / font / relative size; lines from editors (<div>, <p>) become <br>
function richClean(h){
  if(typeof document==='undefined')return esc(richText(h)).replace(/\n/g,'<br>');
  const tp=document.createElement('template');tp.innerHTML=String(h||'');
  return richWalk(tp.content).replace(/(<br>)+$/,'');
}
function richWalk(node){
  let out='';
  for(const n of node.childNodes){
    if(n.nodeType===3){out+=esc(n.nodeValue.replace(/\u00a0/g,' '));continue}
    if(n.nodeType!==1)continue;
    const tag=n.tagName;
    if(tag==='BR'){out+='<br>';continue}
    if(tag==='DIV'||tag==='P'){let inner=richWalk(n);if(inner==='<br>')inner='';if(out!=='')out+='<br>';out+=inner;continue}
    let inner=richWalk(n);if(inner==='')continue;
    const st=n.style||{},css=[];let b=tag==='B'||tag==='STRONG',i=tag==='I'||tag==='EM',u=tag==='U';
    const col=(n.getAttribute&&n.getAttribute('color'))||st.color,face=(n.getAttribute&&n.getAttribute('face'))||st.fontFamily;
    if(col&&/^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i.test(col.trim()))css.push('color:'+col.trim());
    if(face){const f=face.replace(/["']/g,'').split(',')[0].trim().replace(/[^\w \-]/g,'');if(f)css.push(`font-family:'${f}'`)}
    let em=null;const fs=n.getAttribute&&n.getAttribute('size');if(tag==='FONT'&&fs&&RICH_SIZES[fs])em=RICH_SIZES[fs];
    const sz=st.fontSize||'';let m;if((m=/^([\d.]+)em$/.exec(sz)))em=+m[1];else if((m=/^([\d.]+)%$/.exec(sz)))em=+m[1]/100;else if((m=/^([\d.]+)px$/.exec(sz)))em=+m[1]/16;
    if(em&&em!==1)css.push('font-size:'+Math.min(4,Math.max(.3,em)).toFixed(2).replace(/\.?0+$/,'')+'em');
    if(/bold|[6-9]00/.test(st.fontWeight||''))b=true;
    if(st.fontStyle==='italic')i=true;
    if(/underline/.test(st.textDecoration||st.textDecorationLine||''))u=true;
    if(css.length)inner=`<span style="${css.join(';')}">${inner}</span>`;
    if(u)inner=`<u>${inner}</u>`;if(i)inner=`<i>${inner}</i>`;if(b)inner=`<b style="font-weight:800">${inner}</b>`;
    out+=inner;
  }
  return out;
}
// the formatted copy, if it still matches the slide's text
function richOK(text,html){return !!html&&richText(html)===String(text??'')}
function numSpans(h,t){return t&&t.numColor?h.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,m=>`<span style="color:${t.numColor}">${m}</span>`):h}
function fgHTML(text,t,opts={}){
  t=t||{};const u=u1920;
  const jc={top:'flex-start',middle:'center',bottom:'flex-end'}[t.valign||'middle'];
  const show=!opts.hideText&&String(text??'').trim()!=='';
  const body=richOK(text,opts.html)?richClean(opts.html):esc(text);
  const size=t.size||88, rs=Math.round(size*.5);
  const font=`font-family:'${t.font||'Segoe UI'}',sans-serif;text-align:${t.align||'center'};color:${t.color||'#fff'};`;
  return `<div class="slide fg" style="container-type:inline-size;${FILL}overflow:hidden">
    <div class="bx" style="position:absolute;inset:0;overflow:hidden;display:flex;flex-direction:column;justify-content:${jc};padding:${u(100)} ${u(130)};">
      <div class="tx" data-size="${size}" style="white-space:pre-wrap;${font}font-weight:${t.weight||600};font-size:${u(size)};line-height:${t.lineHeight||1.25};${t.upper?'text-transform:uppercase;letter-spacing:.02em;':''}${t.italic?'font-style:italic;':''}${t.underline?'text-decoration:underline;text-underline-offset:.12em;':''}${shadowCSS(t)}">${show?numSpans(body,t):''}</div>
      ${show&&opts.ref?`<div class="rf" data-size="${rs}" style="margin-top:${u(34)};${font}font-weight:600;font-size:${u(rs)};letter-spacing:.04em;${t.refColor?`color:${t.refColor};`:'opacity:.78;'}${shadowCSS(t,.7)}">${esc(opts.ref)}</div>`:''}
    </div></div>`;
}
// Both layers together, for thumbnails and previews. opts: hideText, black, ref, media, mode
function slideHTML(text,t,opts={}){
  return `<div style="${FILL}container-type:inline-size;overflow:hidden">${bgHTML(t,opts.media,opts)}${opts.black?'':fgHTML(text,t,opts)}</div>`;
}
// Shrinks text that would overflow its slide (long verses, long lyric blocks).
function fitSlides(root){
  (root||document).querySelectorAll('.slide .bx').forEach(bx=>{
    const els=[...bx.querySelectorAll('[data-size]')];if(!els.length||!bx.clientHeight)return;
    els.forEach(e=>e.style.fontSize=u1920(e.dataset.size));
    let k=1;
    for(let i=0;i<18&&bx.scrollHeight>bx.clientHeight+1;i++){k*=.92;els.forEach(e=>e.style.fontSize=u1920(e.dataset.size*k))}
  });
}
function findTheme(S,id){return S.themes.find(t=>t.id===id)||S.themes[0]}
// A slide can carry its own text style on top of its theme (font, size, colour…)
function styledTheme(base,style){return style&&Object.keys(style).length?{...base,...style}:base}
const MEDIA_KEYS=['fit','scale','x','y'];
function findMedia(S,ref){
  const m=ref&&(S.media||[]).find(x=>x.id===ref.id);if(!m)return null;
  const o={};MEDIA_KEYS.forEach(k=>{if(ref[k]!==undefined)o[k]=ref[k]});
  return Object.keys(o).length?{...m,...o}:m;
}
function liveSlide(S){
  const L=S.live;if(!L)return null;
  if(L.kind==='media'){const m=findMedia(S,{id:L.id});return m?{text:'',theme:{bg:'#000',bg2:'#000'},label:m.name,media:m}:null}
  if(L.kind==='fav'){const f=S.favorites.find(x=>x.id===L.id);return f?{text:f.text,html:f.html,ref:f.ref,theme:styledTheme(findTheme(S,f.theme),f.style),label:f.label,media:findMedia(S,f.media)}:null}
  const it=S.items.find(i=>i.id===L.itemId)||(L.itemId==='temp'&&S.temp)||null;const s=it&&it.slides[L.idx];
  return s?{text:s.text,html:s.html,ref:s.ref,theme:styledTheme(findTheme(S,s.theme||it.theme),s.style),label:s.label,item:it,media:findMedia(S,s.media)}:null;
}
// Key that changes only when the background itself changes (so motion backgrounds keep playing across slides).
function bgKey(s,black){
  if(black||!s)return 'black';
  const t=s.theme||{},tk=[t.bg,t.bg2,t.bgImage,t.bgVideo].join('|');
  return s.media?'m:'+s.media.id+'|'+tk:'t:'+tk;   // size/position changes are applied in place, not as a new background
}

/* ---------- transitions ----------
   Each style says how the incoming layer starts (in) and the outgoing layer ends (out).
   seq: old fully leaves before new arrives (no overlap). hold: new fades in on top while old stays (backgrounds). */
const TRANSITIONS={
  cut:     {name:'Cut',cut:true},
  fade:    {name:'Fade',seq:true,in:{o:0},out:{o:0}},
  dissolve:{name:'Dissolve',in:{o:0},out:{o:0}},
  crossfade:{name:'Crossfade',hold:true,in:{o:0}},
  black:   {name:'Through black',seq:true,in:{o:0},out:{o:0}},
  slideup: {name:'Slide up',seq:true,in:{o:0,t:'translateY(6%)'},out:{o:0,t:'translateY(-6%)'}},
  slideleft:{name:'Slide left',seq:true,in:{o:0,t:'translateX(6%)'},out:{o:0,t:'translateX(-6%)'}},
  push:    {name:'Push',in:{t:'translateX(100%)'},out:{t:'translateX(-100%)'}},
  zoom:    {name:'Zoom',seq:true,in:{o:0,t:'scale(1.08)'},out:{o:0,t:'scale(.94)'}},
  blur:    {name:'Blur',seq:true,in:{o:0,f:'blur(1.2cqw)'},out:{o:0,f:'blur(1.2cqw)'}},
};
const TEXT_TRANSITIONS=['cut','fade','dissolve','slideup','slideleft','zoom','blur'];
const BG_TRANSITIONS=['cut','crossfade','black','push','zoom','blur'];
const DEFAULT_TRANSITIONS={text:{type:'fade',dur:0.45},bg:{type:'crossfade',dur:0.6}};
// Two stacked layers that hand over to each other using a transition. opts: base (z-index), clearOld, fit
// The new layer is filled while hidden; the transition starts once its pictures/videos can show a frame
// (max 1.5 s), so a new motion background never flashes the plain theme colour first.
// swap(html, tr, waitFor) — waitFor: an extra promise to wait for (e.g. text waiting for its background).
// After swap, P.ready resolves when the transition actually starts.
function layerReady(el,max){
  const waits=[];
  el.querySelectorAll('video').forEach(v=>{if(v.readyState<2)waits.push(new Promise(r=>{v.addEventListener('loadeddata',r,{once:true});v.addEventListener('error',r,{once:true})}))});
  el.querySelectorAll('img').forEach(i=>{if(!i.complete)waits.push(new Promise(r=>{i.addEventListener('load',r,{once:true});i.addEventListener('error',r,{once:true})}))});
  el.querySelectorAll('[style*="url("]').forEach(x=>{const m=/url\((['"]?)([^'")]+)\1\)/.exec(x.getAttribute('style')||'');if(m){const im=new Image();im.src=m[2];if(!im.complete)waits.push(new Promise(r=>{im.onload=im.onerror=r}))}});
  if(!waits.length)return Promise.resolve();
  return Promise.race([Promise.all(waits),new Promise(r=>setTimeout(r,max))]);
}
function makeLayerPair(a,b,opts){
  const P={front:a,back:b,timers:[],gen:0,pending:null,ready:Promise.resolve()};
  const set=(el,st={})=>{el.style.opacity=st.o??1;el.style.transform=st.t||'';el.style.filter=st.f||''};
  const tx=(el,ms)=>{el.style.transition=`opacity ${ms}ms ease, transform ${ms}ms cubic-bezier(.2,.8,.2,1), filter ${ms}ms ease`};
  const still=el=>{el.style.transition='none'};
  still(b);set(b,{o:0});
  P.swap=(html,tr,waitFor)=>{
    P.timers.forEach(clearTimeout);P.timers=[];
    // a previous swap still waiting for its media: the layer on screen is still the old one, so load into the hidden one again
    if(P.pending){const vis=P.pending;P.pending=null;P.back=P.front;P.front=vis}
    const fe=P.front,be=P.back,gen=++P.gen;
    still(fe);still(be);set(fe);              // snap any transition still running
    set(be,{o:0});be.innerHTML=html;if(opts.fit)fitSlides(be);
    be.style.zIndex=opts.base+1;fe.style.zIndex=opts.base;
    const sp=TRANSITIONS[tr&&tr.type]||TRANSITIONS.fade,D=Math.max(0,+(tr&&tr.dur)||0)*1000;
    const done=()=>{still(fe);set(fe,{o:0});if(opts.clearOld)fe.innerHTML=''};
    const start=()=>{
      if(gen!==P.gen)return;P.pending=null;
      if(sp.cut||D<20){set(be);done();return}
      set(be,sp.in);be.offsetHeight;
      if(sp.seq){tx(fe,D/2);set(fe,sp.out);P.timers.push(setTimeout(()=>{tx(be,D/2);set(be)},D/2))}
      else if(sp.hold){tx(be,D);set(be)}
      else{tx(fe,D);set(fe,sp.out);tx(be,D);set(be)}
      P.timers.push(setTimeout(done,D+30));
    };
    const media=be.querySelector('video,img,[style*="url("]');
    if(!media&&!waitFor){start();P.ready=Promise.resolve()}
    else{P.pending=fe;P.ready=Promise.all([layerReady(be,1500),waitFor||null]).then(start)}
    P.front=be;P.back=fe;return be;
  };
  P.cur=()=>P.front;
  return P;
}

/* ---------- alert strip (scrolling single line at the bottom) ----------
   Used by the output (real) and the operator's Live monitor (preview). Sizes are in 1920-wide design units. */
const DEFAULT_ALERT={on:false,text:'',seq:0,bg:'#b91c1c',color:'#ffffff',size:44,font:'Segoe UI',bold:true,speed:170,repeat:3,
  saved:['Parents of child #__, please come to the nursery','The vehicle with plate ___ has its lights on']};
function makeAlert(host,onDone){
  const box=document.createElement('div'),span=document.createElement('span');
  box.style.cssText='position:absolute;left:0;right:0;bottom:0;z-index:50;overflow:hidden;transform:translateY(105%);transition:transform .35s ease;pointer-events:none';
  span.style.cssText='position:absolute;left:0;top:50%;white-space:nowrap;will-change:transform';
  box.appendChild(span);host.appendChild(box);
  let anim=null,cur={},hideT;
  const hide=()=>{box.style.transform='translateY(105%)';clearTimeout(hideT);hideT=setTimeout(()=>{if(anim){anim.cancel();anim=null}},400)};
  const api={update(A){
    A=A||{};
    if(!A.on||!String(A.text||'').trim()){if(cur.on)hide();cur={on:false};return}
    const k=host.clientWidth/1920||0;if(!k)return;
    const sz=(A.size||44)*k,pad=Math.round(sz*.38);
    Object.assign(box.style,{background:A.bg||'#b91c1c',height:Math.round(sz*1.25+pad*2)+'px'});
    Object.assign(span.style,{color:A.color||'#fff',fontFamily:`'${A.font||'Segoe UI'}',sans-serif`,fontWeight:A.bold===false?500:700,fontSize:sz+'px',transform:anim?span.style.transform:''});
    span.style.marginTop=(-sz*.62)+'px';
    // restart the scroll for a new alert or when its size/speed/text changed
    const sig=[A.seq,A.text,A.size,A.speed,A.repeat,A.font,A.bold,host.clientWidth].join('|');
    if(sig===cur.sig&&anim)return;
    cur={on:true,sig};
    span.textContent=A.text;clearTimeout(hideT);box.style.transform='none';
    if(anim)anim.cancel();
    const W=host.clientWidth,tw=span.offsetWidth,px=(A.speed||170)*k;
    anim=span.animate([{transform:`translateX(${W}px)`},{transform:`translateX(${-tw}px)`}],{duration:Math.max(1500,(W+tw)/px*1000),iterations:A.repeat>0?A.repeat:Infinity,easing:'linear',fill:'forwards'});
    const seq=A.seq;anim.onfinish=()=>{hide();anim=null;cur={on:false};onDone&&onDone(seq)};
  }};
  return api;
}
