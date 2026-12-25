// Original authored pixel-art textures, baked offline. No runtime random foliage.
import {mkdirSync,writeFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),mix=(a,b,t)=>a+(b-a)*t;
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
const rgb=h=>[h>>16&255,h>>8&255,h&255];
function hash(x,y,s){let a=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,1274126177)|0;a=Math.imul(a^(a>>>13),1274126177);return ((a^(a>>>16))>>>0)/4294967295}
function n(x,y,s,cell=7){const a=Math.floor(x/cell),b=Math.floor(y/cell),u=x/cell-a,v=y/cell-b;const q=t=>t*t*(3-2*t);return mix(mix(hash(a,b,s),hash(a+1,b,s),q(u)),mix(hash(a,b+1,s),hash(a+1,b+1,s),q(u)),q(v))}
function canvas(w,h){const data=new Uint8Array(w*h*4);return {w,h,data,put(x,y,c,a=255){x|=0;y|=0;if(x<0||y<0||x>=w||y>=h)return;const i=(y*w+x)*4;data.set([...c,a],i)}}}
function capsule(c,a,b,r1,r2,seed){
 const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;
 for(let y=Math.floor(Math.min(a[1],b[1])-Math.max(r1,r2)-1);y<=Math.max(a[1],b[1])+Math.max(r1,r2)+1;y++)for(let x=Math.floor(Math.min(a[0],b[0])-Math.max(r1,r2)-1);x<=Math.max(a[0],b[0])+Math.max(r1,r2)+1;x++){
  const t=clamp(((x-a[0])*dx+(y-a[1])*dy)/l),rx=x-a[0]-dx*t,ry=y-a[1]-dy*t,r=mix(r1,r2,t),dist=Math.hypot(rx,ry);
  if(dist>r)continue;
  const side=(rx*dy-ry*dx)/Math.sqrt(l),grain=n(x*.9,y*.32,seed,3),groove=hash(Math.floor(x*.85+y*.12),Math.floor(y/9),seed);
  const k=clamp(Math.floor((.54-side/r*.24+grain*.22-(groove<.13?.24:0))*5),0,4);
  const p=[0x302b24,0x4b4032,0x69543e,0x89704e,0xa48a61];c.put(x,y,rgb(dist>r-.75&&side>0?p[0]:p[k]));
 }
}
function branch(c,points,widths,seed){for(let i=0;i<points.length-1;i++)capsule(c,points[i],points[i+1],widths[i],widths[i+1],seed+i)}
// Authored crown silhouettes, individual overlapping lobes, shaded pixel clusters.
// Each lobe has coherent depth and light; no scattering isolated squares.
function crown(c,cx,cy,rx,ry,palette,seed,style){
 const r=rng(seed),lobes=[];
 for(let i=0;i<22;i++){
  const a=i*2.399963,rad=Math.sqrt((i+.5)/22)*.80;lobes.push([Math.cos(a)*rx*rad,Math.sin(a)*ry*rad,rx*(.19+r()*.16),ry*(.23+r()*.20)]);
 }
 for(let y=Math.floor(cy-ry*1.25);y<=cy+ry*1.25;y++)for(let x=Math.floor(cx-rx*1.25);x<=cx+rx*1.25;x++){
  let best=-99;
  for(const [lx,ly,ax,ay] of lobes){const xx=(x-cx-lx)/ax,yy=(y-cy-ly)/ay;best=Math.max(best,1-xx*xx-yy*yy)}
  const rough=(n(x,y,seed,3)-.5)*.54+(hash(x,y,seed)-.5)*.09;
  if(best+rough<0)continue;
  const top=clamp(.65-(y-cy)/ry*.31-(x-cx)/rx*.13),group=n(x,y,seed+7,5),fine=n(x,y,seed+21,2);
  let shade=clamp(Math.floor((top*.60+group*.28+fine*.15)*palette.length),0,palette.length-1);
  if(best+rough<.11)shade=Math.max(0,shade-2);
  if(group>.68&&fine>.59&&top>.45)shade=Math.min(palette.length-1,shade+1);
  if(style==='lichen'&&hash(x,y,seed+4)>.991&&shade>=2)c.put(x,y,rgb(0xb9ac72));else c.put(x,y,rgb(palette[shade]));
 }
}
function tree(variant){
 const c=canvas(128,160);
 const palettes=[
 [0x273b30,0x344c39,0x456047,0x617b53,0x83945d,0xa1ad70],
 [0x263933,0x38544b,0x4c6c5a,0x648671,0x85a17e,0xa7b28a],
 [0x343b2b,0x4b5035,0x666641,0x858052,0xa79a61,0xbfb479]];
 const p=palettes[variant],seed=37+variant*101;
 if(variant===0){
  branch(c,[[64,155],[62,123],[68,96],[59,66],[64,39]],[8,6,5,3.8,1.3],seed);
  branch(c,[[65,111],[47,83],[29,68]],[4.4,3.2,1.2],seed+3);
  branch(c,[[65,99],[84,77],[103,57]],[4.0,2.4,.9],seed+8);
  branch(c,[[61,72],[45,48],[30,40]],[3.3,2.0,.8],seed+14);
  branch(c,[[62,70],[79,47],[93,31]],[3.5,2,.8],seed+20);
  for(const [x,y,rx,ry,s] of [[28,63,26,16,1],[98,58,25,18,3],[34,39,26,17,5],[90,30,27,19,7],[64,24,29,20,9],[61,49,32,19,12]])crown(c,x,y,rx,ry,p,seed+s,'lichen');
 }else if(variant===1){
  branch(c,[[62,155],[67,124],[61,91],[74,61],[84,44]],[9,7,5,3.5,1.1],seed);
  branch(c,[[62,110],[44,85],[27,66]],[4.2,2.8,1],seed+5);
  branch(c,[[71,78],[89,64],[106,71]],[3.4,2.2,1],seed+10);
  branch(c,[[75,62],[60,45],[44,39]],[3,2,.8],seed+14);
  for(const [x,y,rx,ry,s] of [[29,66,23,20,1],[102,70,23,21,3],[48,44,27,20,5],[83,35,29,24,7],[63,66,24,18,9]])crown(c,x,y,rx,ry,p,seed+s,'lichen');
  const r=rng(seed);for(let i=0;i<15;i++){const x=17+r()*92,y=62+r()*19,l=8+r()*18;for(let j=0;j<l;j++){const xx=x+Math.sin(j*.13+i)*2;for(let k=0;k<2;k++)c.put(xx+k,y+j,rgb(p[(i+j/6|0)%3+1]))}}
 }else{
  branch(c,[[62,155],[56,125],[65,92],[64,62],[54,43]],[8,6.5,4.2,3,1.2],seed);
  branch(c,[[60,125],[42,103],[23,91]],[4,2.4,.8],seed+4);
  branch(c,[[65,91],[84,73],[107,62]],[3.8,2.5,1],seed+6);
  for(const [x,y,rx,ry,s] of [[23,84,21,15,1],[101,60,24,18,3],[55,38,28,21,5],[77,65,23,18,7],[40,67,24,15,9]])crown(c,x,y,rx,ry,p,seed+s,'lichen');
 }
 branch(c,[[63,148],[49,153],[39,157]],[5,2.8,.7],seed+40);
 branch(c,[[63,149],[78,154],[88,157]],[4.5,2.5,.7],seed+41);
 return c;
}
function fern(){
 const c=canvas(64,64),p=[0x2d4435,0x466449,0x6a8556,0x9ca86d];
 for(const [ex,ey] of [[5,26],[14,9],[29,4],[42,9],[57,22],[60,37],[8,43]]){
  const dx=ex-32,dy=ey-60;
  for(let i=0;i<16;i++){const t=i/15,x=32+dx*t,y=60+dy*t-Math.sin(t*Math.PI)*5;c.put(x,y,rgb(p[2]));if(i<2||i>13)continue;const width=Math.sin(t*Math.PI)*8;for(let j=1;j<=width;j++){const a=j/width,xx=x+j*(dy/60),yy=y-j*(dx/60)+a*4;for(let k=0;k<2;k++){c.put(xx,yy+k,rgb(p[j>width*.65?1:2]));c.put(x-j*dy/60,y+j*dx/60+a*4+k,rgb(p[j>width*.65?0:1]))}}}
 }
 return c;
}
function tile(type){
 const c=canvas(128,128);
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  // periodic coordinate noise: texture wraps without a seam
  const periodic=(cell,seed)=>{const a=x/cell,b=y/cell,X=Math.floor(a),Y=Math.floor(b),f=128/cell,q=t=>t*t*(3-2*t),h=(i,j)=>hash((i+f)%f,(j+f)%f,seed);return mix(mix(h(X,Y),h(X+1,Y),q(a-X)),mix(h(X,Y+1),h(X+1,Y+1),q(a-X)),q(b-Y))};
  const a=periodic(16,31),b=periodic(4,64),d=periodic(2,89),fine=hash(x,y,71);
  let p,k;
  if(type==='ground'){
   p=[0x727461,0x868572,0x99977c,0xada88a,0xc0b89b,0xd0c7a6];
   k=clamp(Math.floor((a*.49+b*.30+d*.16+fine*.05)*p.length),0,p.length-1);
   if(b>.70&&d>.64)k=Math.min(k+1,5);
   if(b<.25&&d<.35)k=Math.max(k-1,0);
  }else if(type==='cap'){
   p=[0x57432f,0x77583e,0x94704b,0xb38a5b,0xc6a06b,0xdfbb83];
   const stain=periodic(32,44),ridge=Math.sin(x*Math.PI/4)*.06;
   k=clamp(Math.floor((a*.48+stain*.18+b*.19+d*.09+fine*.06+ridge)*6),0,5);
   if(b>.75&&d>.62)k=Math.min(5,k+1);
  }else if(type==='gill'){
   p=[0x514839,0x71624b,0x938063,0xb5a179,0xc9b58e,0xe0cda0];
   k=clamp(Math.floor((.46+.25*Math.sin(x/128*Math.PI*2*32)+.13*a+.12*b+.05*fine)*6),0,5);
  }else if(type==='stem'){
   p=[0x5d5746,0x79715a,0x978c70,0xb3a688,0xcbbd9c,0xddd0ad];
   k=clamp(Math.floor((.14+a*.32+b*.25+.16*Math.sin(x*Math.PI/4)+.09*fine+.12*y/128)*6),0,5);
  }else{
   p=[0x55584c,0x6d7160,0x818574,0x999a83,0xadae92,0xbfc0a4];
   const crack=Math.abs(a-.49)<.035&&b<.58;
   k=clamp(Math.floor((a*.48+b*.31+d*.13+fine*.08)*6)-(crack?2:0),0,5);
  }
  c.put(x,y,rgb(p[k]));
 }return c;
}
function png(c){
 const raw=new Uint8Array(c.h*(c.w*4+1));for(let y=0;y<c.h;y++)raw.set(c.data.subarray(y*c.w*4,(y+1)*c.w*4),y*(c.w*4+1)+1);
 const crc=a=>{let v=0xffffffff;for(const b of a){v^=b;for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0)}return(v^0xffffffff)>>>0};
 const u32=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255],chunk=(name,body)=>{const a=Uint8Array.from([...name].map(x=>x.charCodeAt(0)).concat(Array.from(body)));return Uint8Array.from([...u32(body.length),...a,...u32(crc(a))])};
 return Uint8Array.from([137,80,78,71,13,10,26,10,...chunk('IHDR',Uint8Array.from([...u32(c.w),...u32(c.h),8,6,0,0,0])),...chunk('IDAT',deflateSync(raw)),...chunk('IEND',new Uint8Array())]);
}
mkdirSync('assets/pixel',{recursive:true});
for(const [name,c] of [['tree-lichen',tree(0)],['tree-willow',tree(1)],['tree-amber',tree(2)],['fern',fern()],...['ground','cap','gill','stem','stone'].map(k=>[k,tile(k)])])writeFileSync('assets/pixel/'+name+'.png',png(c));
