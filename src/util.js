import * as T from 'three';
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export const mix=(a,b,t)=>a+(b-a)*t;
export const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
export function rng(seed){let n=seed>>>0;return ()=>{n=(n+0x6D2B79F5)|0;let t=Math.imul(n^n>>>15,1|n);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
export function direction(r){const y=r()*2-1,a=r()*Math.PI*2,s=Math.sqrt(1-y*y);return V(s*Math.cos(a),y,s*Math.sin(a))}
function hash(x,y,z){let n=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(z,1442695041)|0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295}
export function noise(x,y,z){const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z);const f=t=>t*t*(3-2*t);const a=f(x-X),b=f(y-Y),c=f(z-Z);return mix(mix(mix(hash(X,Y,Z),hash(X+1,Y,Z),a),mix(hash(X,Y+1,Z),hash(X+1,Y+1,Z),a),b),mix(mix(hash(X,Y,Z+1),hash(X+1,Y,Z+1),a),mix(hash(X,Y+1,Z+1),hash(X+1,Y+1,Z+1),a),b),c)}
export function fbm(x,y,z){return noise(x,y,z)*.56+noise(x*2.07+13,y*2.07,z*2.07)*.27+noise(x*4.11,y*4.11+11,z*4.11)*.12+noise(x*8.23,y*8.23,z*8.23+7)*.05}
export function texture(seed,base='#80796e',metal=false){const r=rng(seed),c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d');ctx.fillStyle=base;ctx.fillRect(0,0,128,128);for(let i=0;i<6500;i++){const a=r()*.22;ctx.fillStyle=r()<.5?'rgba(0,0,0,'+a+')':'rgba(255,235,190,'+a+')';ctx.fillRect(r()*128|0,r()*128|0,1+r()*3|0,1+r()*3|0)}
 if(metal){for(let i=0;i<90;i++){ctx.strokeStyle='rgba(53,28,16,'+(r()*.24)+')';ctx.beginPath();const x=r()*128,y=r()*128;ctx.moveTo(x,y);ctx.lineTo(x+r()*3,y+r()*22);ctx.stroke()}ctx.strokeStyle='#39352d';ctx.lineWidth=2;ctx.strokeRect(1,1,126,126);ctx.strokeStyle='#b5aa91';ctx.lineWidth=1;ctx.strokeRect(3,3,122,122);for(const x of [6,122])for(const y of [6,122]){ctx.fillStyle='#322e27';ctx.fillRect(x-1,y-1,3,3)}}
 const low=document.createElement('canvas');low.width=low.height=128;const lc=low.getContext('2d');lc.imageSmoothingEnabled=false;lc.drawImage(c,0,0,64,64);const t=new T.CanvasTexture(low);t.colorSpace=T.SRGBColorSpace;t.magFilter=T.NearestFilter;t.minFilter=T.LinearMipmapLinearFilter;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=1;return t}
// Shared low-resolution geometry treatment, consistent across all opaque objects.
export const retroGrid={value:new T.Vector2(320,240)};
export function retroMaterial(m){
 m.onBeforeCompile=s=>{
  s.uniforms.psxGrid=retroGrid;
  s.vertexShader='uniform vec2 psxGrid;\n'+s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nif(gl_Position.w>0.15){vec2 ndc=gl_Position.xy/gl_Position.w;vec2 q=floor(ndc*psxGrid+0.5)/psxGrid;gl_Position.xy=mix(ndc,q,0.22)*gl_Position.w;}');
 };
 m.customProgramCacheKey=()=> 'retro-snap-v9';
 return m;
}
export const mat=(color,opts={})=>retroMaterial(new T.MeshStandardMaterial({color,roughness:1,metalness:0,...opts,metalness:Math.min(opts.metalness??0,.12),roughness:Math.max(opts.roughness??1,.58)}));
export const basic=(color,opts={})=>new T.MeshBasicMaterial({color,...opts});
export const box=(x,y,z)=>new T.BoxGeometry(x,y,z);
export const cyl=(r1,r2,h,n=10)=>new T.CylinderGeometry(r1,r2,h,n);
export const ico=(r=1,d=0)=>new T.IcosahedronGeometry(r,d);
export const sphere=(r=1,n=20)=>new T.SphereGeometry(r,n,Math.max(8,n/2));
export function mesh(parent,g,m,x=0,y=0,z=0,rx=0,ry=0,rz=0){const o=new T.Mesh(g,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}
export function beam(parent,a,b,r,m,n=6){const d=b.clone().sub(a);const o=mesh(parent,cyl(r,r,d.length(),n),m);o.position.copy(a).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());return o}
export function align(group,n,heading=0){group.quaternion.setFromUnitVectors(V(0,1,0),n);group.rotateY(heading);return group}
export function glowTexture(){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),d=g.createRadialGradient(64,64,0,64,64,64);d.addColorStop(0,'rgba(255,255,255,1)');d.addColorStop(.12,'rgba(255,255,255,.92)');d.addColorStop(.35,'rgba(255,255,255,.26)');d.addColorStop(.72,'rgba(255,255,255,.035)');d.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=d;g.fillRect(0,0,128,128);return new T.CanvasTexture(c)}
export function sprite(parent,map,color,size,x=0,y=0,z=0,opacity=1){const o=new T.Sprite(new T.SpriteMaterial({map,color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));o.position.set(x,y,z);o.scale.set(size,size,1);parent.add(o);return o}
