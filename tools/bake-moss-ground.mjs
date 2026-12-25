// Offline tileable hand-palette terrain texture.
import {writeFileSync,mkdirSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
const N=256,mix=(a,b,t)=>a+(b-a)*t,sm=t=>t*t*(3-2*t);
function hash(x,y,k){let n=Math.imul(x+137,374761393)+Math.imul(y+271,668265263)+Math.imul(k,1442695041)|0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295}
function noise(x,y,f,k){const X=Math.floor(x*f),Y=Math.floor(y*f),a=sm(x*f-X),b=sm(y*f-Y),h=(i,j)=>hash((i+f)%f,(j+f)%f,k);return mix(mix(h(X,Y),h(X+1,Y),a),mix(h(X,Y+1),h(X+1,Y+1),a),b)}
function texture(){
 const raw=new Uint8Array(N*(N*3+1));const pal=[[173,168,139],[207,207,168],[149,156,129],[222,210,177]];
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const u=x/N,v=y/N,a=noise(u,v,5,21),b=noise(u,v,14,31),c=noise(u,v,42,45),d=noise(u,v,96,81);
  const t=a*.57+b*.29+c*.14;const patch=Math.max(0,Math.min(1,(t-.36)*3.1)),p=pal[0].map((q,i)=>mix(q,pal[1][i],patch));
  const lichen=Math.max(0,(b-.63)*2.6)*Math.max(0,(c-.36)*1.8);
  const ridge=Math.max(0,1-Math.abs(c-.5)*15)*Math.max(0,(b-.48)*.8);
  const fine=(d-.5)*13+(hash(x,y,71)-.5)*7;
  const off=y*(N*3+1)+1+x*3;
  for(let i=0;i<3;i++)raw[off+i]=Math.max(0,Math.min(255,Math.round(mix(mix(p[i],pal[2][i],ridge),pal[3][i],lichen*.65)+fine)));
 }return raw;
}
function png(raw){
 const crc=(a)=>{let c=0xffffffff;for(const b of a){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0};
 const u32=n=>[n>>>24,n>>>16&255,n>>>8&255,n&255],chunk=(name,body)=>{const a=Uint8Array.from([...name].map(x=>x.charCodeAt(0)).concat(Array.from(body)));return Uint8Array.from([...u32(body.length),...a,...u32(crc(a))])};
 const header=chunk('IHDR',Uint8Array.from([...u32(N),...u32(N),8,2,0,0,0]));const idat=chunk('IDAT',deflateSync(raw));const end=chunk('IEND',new Uint8Array());return Uint8Array.from([137,80,78,71,13,10,26,10,...header,...idat,...end]);
}
mkdirSync('assets',{recursive:true});writeFileSync('assets/moss-ground.png',png(texture()));
