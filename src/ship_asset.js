import * as T from 'three';
import {mat} from './util.js?v=4';
const GEOM=new URL('../assets/ship.geom.bin',import.meta.url),RED=new URL('../assets/ship-red.png',import.meta.url),YELLOW=new URL('../assets/ship-yellow.png',import.meta.url);
export function decodeShip(buffer){
 const d=new DataView(buffer),n=d.getUint32(0,true),a=d.getUint32(4,true),b=d.getUint32(8,true);
 if(n!==4409||a+b!==3952*3||buffer.byteLength!==12+n*13+(a+b)*2)throw Error('Invalid ship geometry');
 const p=new Float32Array(n*3),uv=new Float32Array(n*2),normal=new Float32Array(n*3),index=new Uint16Array(a+b);
 for(let i=0;i<n;i++){const o=12+i*13;for(let j=0;j<3;j++){p[i*3+j]=d.getInt16(o+j*2,true)/1000;normal[i*3+j]=d.getInt8(o+10+j)/127}for(let j=0;j<2;j++)uv[i*2+j]=d.getUint16(o+6+j*2,true)/65535}
 for(let i=0;i<index.length;i++){index[i]=d.getUint16(12+n*13+i*2,true);if(index[i]>=n)throw Error('Ship index out of bounds')}
 return {p,uv,normal,index,a,b};
}
let cached;
function load(){
 if(!cached)cached=(async()=>{
  const r=await fetch(GEOM);if(!r.ok)throw Error('Ship geometry HTTP '+r.status);
  const buffer=await new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer(),d=decodeShip(buffer);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(d.p,3));g.setAttribute('uv',new T.BufferAttribute(d.uv,2));g.setAttribute('normal',new T.BufferAttribute(d.normal,3));g.normalizeNormals();g.setIndex(new T.BufferAttribute(d.index,1));g.addGroup(0,d.a,0);g.addGroup(d.a,d.b,1);g.computeBoundingBox();g.computeBoundingSphere();
  const maps=await Promise.all([RED,YELLOW].map(u=>new T.TextureLoader().loadAsync(u.href)));
  for(const t of maps){t.colorSpace=T.SRGBColorSpace;t.magFilter=T.NearestFilter;t.minFilter=T.NearestMipmapNearestFilter}
  const glass=mat(0x57777d,{roughness:.72,emissive:0x14252e,emissiveIntensity:.3});
  return {g,materials:maps.map(map=>[mat(0xffffff,{map,roughness:.88}),glass])};
 })();
 return cached;
}
export async function attachShip(parent,variant=0){
 const {g,materials}=await load(),o=new T.Mesh(g,materials[variant%2]);o.name='SpaceCollectors / original textured model';o.castShadow=o.receiveShadow=true;parent.add(o);return o;
}
