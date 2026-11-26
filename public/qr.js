// Small QR code maker (byte mode, error correction level M, versions 1–10, up to ~210 characters).
// qrSVG(text) returns an <svg> string; qrMatrix(text) returns rows of 0/1.
const QR=(()=>{
  const EXP=new Array(512),LOG=new Array(256);
  {let x=1;for(let i=0;i<255;i++){EXP[i]=x;LOG[x]=i;x<<=1;if(x&256)x^=0x11d}for(let i=255;i<512;i++)EXP[i]=EXP[i-255]}
  const mul=(a,b)=>a&&b?EXP[LOG[a]+LOG[b]]:0;
  function rsGen(n){let g=[1];for(let i=0;i<n;i++){const ng=new Array(g.length+1).fill(0);for(let j=0;j<g.length;j++){ng[j]^=g[j];ng[j+1]^=mul(g[j],EXP[i])}g=ng}return g}
  function rsRem(data,n){const g=rsGen(n),r=new Array(n).fill(0);for(const d of data){const f=d^r[0];r.shift();r.push(0);if(f)for(let j=0;j<n;j++)r[j]^=mul(g[j+1],f)}return r}
  // level M: [error-correction bytes per block, [[block count, data bytes per block], ...]]
  const BLK=[null,[10,[[1,16]]],[16,[[1,28]]],[26,[[1,44]]],[18,[[2,32]]],[24,[[2,43]]],[16,[[4,27]]],[18,[[4,31]]],[22,[[2,38],[2,39]]],[22,[[3,36],[2,37]]],[26,[[4,43],[1,44]]]];
  const ALIGN=[null,[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50]];
  const MASKS=[(r,c)=>(r+c)%2===0,(r,c)=>r%2===0,(r,c)=>c%3===0,(r,c)=>(r+c)%3===0,(r,c)=>(Math.floor(r/2)+Math.floor(c/3))%2===0,
    (r,c)=>r*c%2+r*c%3===0,(r,c)=>(r*c%2+r*c%3)%2===0,(r,c)=>((r+c)%2+r*c%3)%2===0];

  function matrix(text){
    const bytes=[...new TextEncoder().encode(String(text))];
    let ver=1,cap=0;
    for(;ver<=10;ver++){cap=BLK[ver][1].reduce((s,[c,d])=>s+c*d,0);if(4+(ver<10?8:16)+bytes.length*8<=cap*8)break}
    if(ver>10)throw new Error('Text too long for a QR code');
    // data bits
    const bits=[],push=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push((v>>>i)&1)};
    push(4,4);push(bytes.length,ver<10?8:16);bytes.forEach(b=>push(b,8));
    push(0,Math.min(4,cap*8-bits.length));while(bits.length%8)bits.push(0);
    const data=[];for(let i=0;i<bits.length;i+=8)data.push(parseInt(bits.slice(i,i+8).join(''),2));
    for(let p=0;data.length<cap;p++)data.push(p%2?0x11:0xEC);
    // split into blocks, add error correction, interleave
    const [ec,groups]=BLK[ver],blocks=[];let k=0;
    for(const [c,d] of groups)for(let i=0;i<c;i++){const b=data.slice(k,k+d);k+=d;blocks.push([b,rsRem(b,ec)])}
    const fin=[],maxD=Math.max(...blocks.map(b=>b[0].length));
    for(let i=0;i<maxD;i++)for(const b of blocks)if(i<b[0].length)fin.push(b[0][i]);
    for(let i=0;i<ec;i++)for(const b of blocks)fin.push(b[1][i]);
    // function patterns
    const N=17+4*ver,m=[...Array(N)].map(()=>new Array(N).fill(0)),fn=[...Array(N)].map(()=>new Array(N).fill(false));
    const set=(r,c,v)=>{m[r][c]=v?1:0;fn[r][c]=true};
    for(const [R,C] of [[0,0],[0,N-7],[N-7,0]])for(let dr=-1;dr<=7;dr++)for(let dc=-1;dc<=7;dc++){
      const r=R+dr,c=C+dc;if(r<0||c<0||r>=N||c>=N)continue;
      const inside=dr>=0&&dr<=6&&dc>=0&&dc<=6;
      set(r,c,inside&&(dr===0||dr===6||dc===0||dc===6||(dr>=2&&dr<=4&&dc>=2&&dc<=4)))}
    for(let i=8;i<N-8;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
    const A=ALIGN[ver],L=A[A.length-1];
    for(const r of A)for(const c of A){
      if((r===6&&c===6)||(r===6&&c===L)||(r===L&&c===6))continue;
      for(let dr=-2;dr<=2;dr++)for(let dc=-2;dc<=2;dc++)set(r+dr,c+dc,Math.max(Math.abs(dr),Math.abs(dc))!==1)}
    for(let i=0;i<9;i++){fn[8][i]=true;fn[i][8]=true}
    for(let i=0;i<8;i++){fn[8][N-1-i]=true;fn[N-1-i][8]=true}
    set(N-8,8,1);
    if(ver>=7){let rem=ver;for(let i=0;i<12;i++)rem=(rem<<1)^((rem>>>11)*0x1F25);const vb=ver<<12|rem;
      for(let i=0;i<18;i++){const bit=(vb>>i)&1,a=N-11+i%3,b=Math.floor(i/3);set(b,a,bit);set(a,b,bit)}}
    // data in the zig-zag
    let bi=0;const total=fin.length*8;
    for(let right=N-1;right>=1;right-=2){
      if(right===6)right=5;
      const up=((right+1)&2)===0;
      for(let v=0;v<N;v++)for(let j=0;j<2;j++){
        const c=right-j,r=up?N-1-v:v;if(fn[r][c])continue;
        m[r][c]=bi<total?(fin[bi>>3]>>(7-(bi&7)))&1:0;bi++}
    }
    // try each mask and keep the easiest to scan
    const drawFormat=(g,mask)=>{const d=mask;let rem=d;for(let i=0;i<10;i++)rem=(rem<<1)^((rem>>>9)*0x537);const b=((d<<10)|rem)^0x5412,bit=i=>(b>>i)&1;
      for(let i=0;i<6;i++)g[i][8]=bit(i);g[7][8]=bit(6);g[8][8]=bit(7);g[8][7]=bit(8);for(let i=9;i<15;i++)g[8][14-i]=bit(i);
      for(let i=0;i<8;i++)g[8][N-1-i]=bit(i);for(let i=8;i<15;i++)g[N-15+i][8]=bit(i);g[N-8][8]=1};
    let best=null,bestScore=Infinity;
    for(let mk=0;mk<8;mk++){
      const g=m.map((row,r)=>row.map((v,c)=>fn[r][c]?v:v^(MASKS[mk](r,c)?1:0)));
      drawFormat(g,mk);const s=penalty(g,N);if(s<bestScore){bestScore=s;best=g}}
    return best;
  }
  function penalty(g,N){
    let s=0,dark=0;
    const line=get=>{let run=1;for(let i=1;i<N;i++){if(get(i)===get(i-1)){run++;if(run===5)s+=3;else if(run>5)s++}else run=1}};
    for(let i=0;i<N;i++){line(j=>g[i][j]);line(j=>g[j][i])}
    for(let r=0;r<N-1;r++)for(let c=0;c<N-1;c++){const v=g[r][c];if(v===g[r][c+1]&&v===g[r+1][c]&&v===g[r+1][c+1])s+=3}
    const P1=[1,0,1,1,1,0,1,0,0,0,0],P2=[0,0,0,0,1,0,1,1,1,0,1];
    for(let i=0;i<N;i++)for(let j=0;j+11<=N;j++)for(const P of [P1,P2]){
      if(P.every((p,k)=>g[i][j+k]===p))s+=40;if(P.every((p,k)=>g[j+k][i]===p))s+=40}
    for(const row of g)for(const v of row)dark+=v;
    s+=10*Math.floor(Math.abs(dark*100/(N*N)-50)/5);
    return s;
  }
  function svg(text,opt){
    const o=opt||{},m=matrix(text),N=m.length,q=4;let d='';
    m.forEach((row,r)=>row.forEach((v,c)=>{if(v)d+=`M${c+q} ${r+q}h1v1h-1z`}));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N+q*2} ${N+q*2}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="100%" height="100%" fill="${o.bg||'#fff'}"/><path d="${d}" fill="${o.fg||'#000'}"/></svg>`;
  }
  return {matrix,svg};
})();
const qrSVG=QR.svg,qrMatrix=QR.matrix;
if(typeof module!=='undefined')module.exports={qrSVG,qrMatrix};
