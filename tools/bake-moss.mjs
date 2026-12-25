// Offline asset authoring. Run node tools/bake-moss.mjs after changing the designs.
// Each named prop is a fixed, reusable mesh with baked vertex colours.
import * as T from 'three';
import {writeFileSync,mkdirSync} from 'node:fs';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),PI=Math.PI;
const color=(c)=>new T.Color(c);
function seeded(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
function buildLibrary(T){
 const assets={};let data,r;
 function start(seed){data={p:[],n:[],c:[],i:[]};r=seeded(seed)}
 function add(g,tint,pos=V(),scale=V(1,1,1),q=new T.Quaternion(),shade=.12,paint=null){
  const p=g.attributes.position,n=g.attributes.normal;const off=data.p.length/3,m=new T.Matrix4().compose(pos,q,scale),nm=new T.Matrix3().getNormalMatrix(m);const v=V(),nn=V(),c=color(tint);
  for(let i=0;i<p.count;i++){
   v.fromBufferAttribute(p,i);const local=v.clone();v.applyMatrix4(m);nn.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();
   const cc=c.clone().multiplyScalar(1-shade*.45+shade*(.50+.33*nn.y+.25*r()));
   if(paint)paint(cc,local,nn,i,g);
   data.p.push(...v.toArray());data.n.push(...nn.toArray());data.c.push(cc.r,cc.g,cc.b);
  }
  if(g.index)for(const i of g.index.array)data.i.push(i+off);else for(let i=0;i<p.count;i++)data.i.push(i+off);
  g.dispose();
 }
 function finish(name,radius,height,solid=false){assets[name]={radius,height,solid,...data}}
 function ell(x,y,z,sx,sy,sz,c,n=8,tilt=0,paint=null){const q=new T.Quaternion().setFromAxisAngle(V(0,0,1),tilt);add(new T.SphereGeometry(1,n,5),c,V(x,y,z),V(sx,sy,sz),q,.15,paint)}
 function tube(points,radii,c,n=7){
  const ps=[],uv=[],idx=[];
  for(let i=0;i<points.length;i++){
   const a=points[i],d=points[Math.min(i+1,points.length-1)].clone().sub(points[Math.max(0,i-1)]).normalize();
   const u=V(0,0,1).cross(d);if(u.lengthSq()<.001)u.set(1,0,0).cross(d);u.normalize();const v=d.clone().cross(u);
   for(let j=0;j<=n;j++){const t=j/n*2*PI,rr=radii[i]*(1+.07*Math.sin(j*2.7));const p=a.clone().addScaledVector(u,Math.cos(t)*rr).addScaledVector(v,Math.sin(t)*rr);ps.push(...p.toArray());uv.push(j/n,i/(points.length-1));}
  }
  for(let i=0;i<points.length-1;i++)for(let j=0;j<n;j++){const a=i*(n+1)+j,b=a+n+1;idx.push(a,b,a+1,b,b+1,a+1)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(ps,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  // Ring winding is corrected once at authoring, not double-sided at runtime.
  const test=V().fromBufferAttribute(g.attributes.normal,0),out=V().fromBufferAttribute(g.attributes.position,0).sub(points[0]);if(test.dot(out)<0){for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];g.setIndex(idx);g.computeVertexNormals()}
  add(g,c,V(),V(1,1,1),new T.Quaternion(),.22,(cc,p)=>{cc.multiplyScalar(.94+.09*Math.sin(p.y*8+p.x*13))});
 }
 function leaf(base,dir,length,width,c,curve=.22){
  dir=dir.clone().normalize();const side=V(0,1,0).cross(dir);if(side.lengthSq()<.01)side.set(1,0,0);side.normalize();const p=[],idx=[];
  const shape=[0,.78,1,.65,0],up=V(0,1,0);
  for(let i=0;i<5;i++){const t=i/4,center=base.clone().addScaledVector(dir,length*t).addScaledVector(up,Math.sin(t*PI)*curve*length);for(let j=-1;j<=1;j++){const v=center.clone().addScaledVector(side,j*width*.5*shape[i]);v.y-=Math.abs(j)*width*.12*shape[i];p.push(...v.toArray())}}
  for(let i=0;i<4;i++)for(let j=0;j<2;j++){const a=i*3+j,b=a+3;idx.push(a,a+1,b,b,a+1,b+1)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();
  const back=g.clone();const ix=Array.from(back.index.array);for(let i=0;i<ix.length;i+=3)[ix[i+1],ix[i+2]]=[ix[i+2],ix[i+1]];back.setIndex(ix);back.computeVertexNormals();
  const paint=(cc,p,nn,i)=>cc.multiplyScalar(i%3===1?1.13:.88+Math.floor(i/3)*.035);add(g,c,V(),V(1,1,1),new T.Quaternion(),.12,paint);add(back,c,V(),V(1,1,1),new T.Quaternion(),.12,paint);
 }
 function roots(c,wide=.65){for(let i=0;i<5;i++){const a=i*2*PI/5+.18,dx=Math.cos(a),dz=Math.sin(a);tube([V(0,.29,0),V(dx*wide*.55,.12,dz*wide*.55),V(dx*wide,.025,dz*wide)],[.15,.095,.025],c,5)}}
 function fan(base,amount,len,width,palette,offset=0){for(let i=0;i<amount;i++){const a=offset+i*2*PI/amount,dir=V(Math.cos(a),.12+(.12*(i%3)),Math.sin(a));leaf(base,dir,len*(.82+.24*r()),width,palette[i%palette.length],.22)}}
 const bark=0x6f5842,pal=[0x829e63,0xa7b66b,0x577d65,0xc1bd76];
 // Silhouette 1: a crooked broad-leaf tree with three layered umbrellas.
 start(71);roots(bark,.85);tube([V(),V(.09,1.0,0),V(-.22,2.1,.10),V(.19,3.35,.03),V(.1,3.8,0)],[.25,.19,.15,.105,.04],bark,9);
 for(const [x,y,z,ex,ey,ez] of [[-.12,1.65,.07,-1.05,2.42,.14],[.03,2.1,.06,.96,2.88,-.25],[.10,2.7,.04,-.35,3.55,.61]]){tube([V(x,y,z),V(ex*.65,ey-.25,ez*.7),V(ex,ey,ez)],[.115,.07,.025],bark,6);fan(V(ex,ey,ez),7,1.0,.62,pal,ey)}
 fan(V(.1,3.75,0),9,1.30,.74,pal);fan(V(.1,3.67,0),6,.75,.48,pal,.4);finish('sailwood',.37,3.9,true);
 // Silhouette 2: willow with hanging ribbon leaves and a bent trunk.
 start(82);roots(0x67564a,.72);tube([V(),V(-.18,1,0),V(.12,2.2,.1),V(.65,3,.12),V(.42,3.55,.12)],[.25,.19,.15,.105,.045],0x67564a,8);
 for(let i=0;i<7;i++){const a=i*2*PI/7,tip=V(.42+Math.cos(a)*1.13,3.14+.15*Math.sin(a*2),.12+Math.sin(a)*1.13);tube([V(.51,2.9,.12),tip.clone().lerp(V(.42,3.55,.12),.45),tip],[.08,.055,.018],0x796149,5);
  for(let k=0;k<4;k++){const b=tip.clone().add(V(Math.cos(a)*k*.15,-k*.08,Math.sin(a)*k*.15));leaf(b,V(Math.cos(a)*.3,-.93,Math.sin(a)*.3),.65+r()*.4,.26,[0x658a75,0x92b68a,0xc1bc82][k%3],.09)}
 }finish('ribbon_willow',.35,3.7,true);
 // Silhouette 3: tiny coral-like sapling with fleshy copper fans.
 start(93);roots(0x785b4b,.46);tube([V(),V(.12,.72,0),V(-.04,1.66,0)],[.17,.13,.04],0x785b4b,7);
 for(let i=0;i<5;i++){const a=i*2.4,tip=V(Math.cos(a)*.63,.88+i*.17,Math.sin(a)*.63);tube([V(.04,.55+i*.12,0),tip],[.075,.022],0x9b7856,5);fan(tip,4,.58,.34,[0xbc8f59,0xd4b26e,0x859d69],a)}
 finish('copper_sapling',.27,1.9,true);
 // Sculpted caps with underside gills; independent profiles and palettes.
 function fungus(name,seed,h,width,cap,stem,shape){
  start(seed);const p=V(.13,h,0);tube([V(),V(-.10,h*.36,.02),V(.07,h*.73,0),p],[width*.18,width*.11,width*.105,width*.15],stem,9);
  const pts=shape.map(([rad,y])=>new T.Vector2(rad*width,y*width));const g=new T.LatheGeometry(pts,18);
  add(g,cap,p,V(1,1,1),new T.Quaternion(),.22,(cc,v)=>{const a=Math.atan2(v.z,v.x);cc.lerp(color(0xe4b879),Math.max(0,v.y/width)*.23);if(v.y<.03)cc.lerp(color(0xe7ca86),.38+.10*Math.sin(a*18))});
  for(let i=0;i<12;i++){const a=i*2*PI/12,dir=V(Math.cos(a),0,Math.sin(a));const a0=p.clone().addScaledVector(dir,width*.16).add(V(0,-.055,0));const a1=p.clone().addScaledVector(dir,width*.84).add(V(0,-.08,0));tube([a0,a1],[.018*width,.009*width],0xceb08a,4)}
  for(let i=0;i<5;i++){const a=i*2.4;ell(.13+Math.cos(a)*width*.55,h+width*.29,Math.sin(a)*width*.55,width*.08,width*.025,width*.06,0xe7c991,6)}
  finish(name,width*.23,h+width*.58,true);
 }
 fungus('amber_cap',111,2.6,1.35,0xc38b51,0xb6b296,[[0,-.02],[.2,-.12],[.72,-.09],[1,.02],[.91,.24],[.61,.46],[.28,.56],[0,.58]]);
 fungus('jade_bell',113,1.85,.88,0x5b9a91,0x9ea88a,[[0,-.02],[.28,-.15],[.94,-.19],[1,-.04],[.78,.23],[.5,.51],[.23,.7],[0,.73]]);
 fungus('rose_shelf',117,1.1,.66,0xb97466,0xbeb092,[[0,0],[.4,-.07],[1,.02],[.88,.18],[.46,.28],[0,.3]]);
 start(124);for(let i=0;i<7;i++){const a=i*2.4,b=V(Math.cos(a)*.12,.04,Math.sin(a)*.12),d=V(Math.cos(a),.64,Math.sin(a));leaf(b,d,.49+r()*.49,.24,[0x708e64,0x9cb57a,0xc6ba72][i%3],.3)}finish('fern',.25,.65);
 start(125);for(let i=0;i<5;i++){const a=i*2.4,b=V(Math.cos(a)*.14,.02,Math.sin(a)*.14);leaf(b,V(Math.cos(a),.28,Math.sin(a)),.52+r()*.24,.25,0x719f8a,.2);ell(b.x*2,.15+r()*.14,b.z*2,.10,.12,.10,0xd5a765,6)}finish('lantern_bloom',.3,.5);
 start(126);for(let i=0;i<7;i++){const a=i*2.4;leaf(V(),V(Math.cos(a),.8,Math.sin(a)),.32+r()*.32,.10,[0x7d9d65,0xa8b778][i%2],.1)}finish('sedge',.22,.55);
 // Three weathered rock silhouettes; moss is painted on top-facing vertices.
 for(const [name,seed,sx,sy,sz] of [['moss_boulder',151,.85,.58,.71],['basalt_shard',153,.43,1.03,.46],['flat_stone',157,.72,.24,.52]]){
  start(seed);const g=new T.IcosahedronGeometry(1,1);const p=g.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=1+.09*Math.sin(x*11+y*7+z*13);p.setXYZ(i,x*k,Math.max(-.72,y*k),z*k)}g.computeVertexNormals();
  add(g,0x737d68,V(0,sy*.70,0),V(sx,sy,sz),new T.Quaternion(),.2,(cc,p,nn)=>cc.lerp(color(0x91a46b),Math.max(0,nn.y)*.65));finish(name,sx*.78,sy*1.65,true)
 }
 function cube(x,y,z,sx,sy,sz,c){add(new T.BoxGeometry(sx,sy,sz),c,V(x,y,z))}
 function rod(a,b,rr,c,n=7){const dir=b.clone().sub(a);add(new T.CylinderGeometry(rr,rr,dir.length(),n),c,a.clone().lerp(b,.5),V(1,1,1),new T.Quaternion().setFromUnitVectors(V(0,1,0),dir.normalize()))}
 // Expedition props: solid, fixed meshes with visual panel details.
 start(181);cube(0,.16,0,1.1,.32,.82,0x555d50);cube(0,.53,0,.98,.46,.74,0xa09265);for(const x of [-.38,.38])cube(x,.55,.39,.09,.52,.06,0x514b3d);cube(0,.60,.39,.27,.15,.04,0xc9a462);cube(0,.60,.417,.14,.08,.025,0x6e8d73);finish('supply_crate',.58,.81,true);
 start(182);for(const x of [-.42,.42])rod(V(x,0,-.25),V(x,.8,0),.075,0x6e624d);cube(0,.88,0,1.18,.48,.30,0x7b7862);cube(0,.92,-.17,.88,.25,.04,0xc3ac78);for(let i=0;i<3;i++)cube(-.27+i*.27,.93,-.20,.12,.08,.025,0x657f71);rod(V(.40,1.12,0),V(.54,1.84,.06),.034,0x96896c);ell(.54,1.84,.06,.08,.08,.08,0xe6b46d,6);finish('survey_console',.66,1.9,true);
 start(183);rod(V(),V(0,1.5,0),.085,0x737866);rod(V(0,1.43,0),V(.32,1.64,0),.065,0x737866);ell(.33,1.58,0,.18,.12,.16,0xb79b63,8);cube(.33,1.46,0,.23,.06,.19,0xeac88e);finish('path_lantern',.17,1.7);
 start(184);for(const x of [-.58,.58]){rod(V(x,0,-.45),V(x,1.0,-.45),.09,0x736d59);rod(V(x,0,.45),V(x,1.0,.45),.09,0x736d59)}cube(0,.8,0,1.4,.30,1.2,0x827d61);for(let i=0;i<5;i++)cube(-.52+i*.26,1.0,0,.21,.08,1.19,0xb7aa83);finish('boardwalk',.7,1.05);

 // "Samovar" field habitat: round hull, rusty collars, a window and external equipment.
 function ring(x,y,z,r,thick,c,axis=V(0,0,1)){
  add(new T.TorusGeometry(r,thick,5,16),c,V(x,y,z),V(1,1,1),new T.Quaternion().setFromUnitVectors(V(0,0,1),axis));
 }
 start(190);
 for(const x of [-1.22,1.22])for(const z of [-.85,.85]){rod(V(x,0,z),V(x*.88,.69,z*.85),.11,0x64645b);cube(x,.12,z,.48,.18,.44,0x746e5a)}
 ell(0,1.45,0,1.62,1.02,1.17,0xc0ad7b,16,0,(cc,p)=>{cc.lerp(color(0x9b865e),Math.max(0,-p.y)*.45)});
 ring(0,1.45,0,1.08,.085,0x776b50,V(1,0,0));ring(0,1.45,0,1.08,.065,0x8e7958,V(1,0,0));
 for(const x of [-.85,.85]){
  const z=-.94;ell(x,1.57,z,.36,.33,.13,0x4a615b,10);ring(x,1.57,z-.09,.30,.055,0x938562);
  cube(x,1.66,z-.20,.23,.06,.025,0xaac3a1);
 }
 cube(0,1.08,1.02,.68,1.15,.12,0x766c55);cube(0,1.15,1.10,.48,.90,.09,0x9c8b67);cube(.16,1.15,1.17,.07,.07,.05,0xe3b965);
 for(let i=0;i<4;i++){cube(0,.18+i*.16,1.62-i*.115,.70,.13,.28,0x95896a)}
 for(const x of [-.54,.54])rod(V(x,.19,1.75),V(x,.85,1.30),.04,0x656454);
 ell(-1.28,1.95,.36,.27,.54,.27,0xa58361,10);ring(-1.28,2.14,.36,.27,.045,0x71624e,V(0,1,0));
 rod(V(.65,2.17,.26),V(.75,3.10,.30),.045,0x776a52);ell(.75,3.10,.30,.07,.08,.07,0xf0c47e,8);
 cube(0,2.20,-.28,.52,.11,.44,0x8f8569);finish('samovar_habitat',1.72,3.2,true);
 // Abandoned circular scanner: broken ring supported by three feet.
 start(192);for(let i=0;i<3;i++){const a=i*2*PI/3;rod(V(Math.cos(a)*1.25,0,Math.sin(a)*1.25),V(Math.cos(a)*.64,1.05,Math.sin(a)*.64),.15,0x7d7862)}
 ell(0,.96,0,.81,.38,.81,0xa69b78,10);rod(V(0,1.05,0),V(0,2.30,0),.22,0x6a7166);
 const arc=new T.TorusGeometry(1.37,.17,6,24,PI*1.72);const aq=new T.Quaternion().setFromEuler(new T.Euler(.25,0,.22));add(arc,0xa09b76,V(0,2.44,0),V(1,1,1),aq);
 for(let i=0;i<10;i++){const a=i*PI*1.72/10;const p=V(Math.cos(a)*1.37,Math.sin(a)*1.37,0).applyQuaternion(aq).add(V(0,2.44,0));ell(p.x,p.y,p.z+.05,.10,.10,.10,i%3===0?0xc0ce9b:0x5d7970,6)}
 ell(0,2.42,0,.42,.42,.44,0x668d83,12);ring(0,2.42,.34,.29,.045,0x9fa68c);finish('broken_scanner',1.38,4.0,true);
 // Tall plant with closed, sculpted seed pods, distinct from caps and trees.
 start(195);roots(0x677a59,.53);tube([V(),V(.06,.68,0),V(-.12,1.40,.1),V(.10,2.25,0)],[.15,.11,.08,.028],0x76926a,8);
 for(let i=0;i<5;i++){const a=i*2.4,base=V(0,.45+i*.31,0),tip=base.clone().add(V(Math.cos(a)*.62,.24,Math.sin(a)*.62));tube([base,tip],[.047,.018],0x7a9870,5);ell(tip.x,tip.y+.09,tip.z,.19,.29,.19,[0xd6b36c,0xa4b87b,0x80a99b][i%3],8,.22);leaf(base,V(Math.cos(a),.22,Math.sin(a)),.52,.23,0x91aa72,.15)}
 finish('seed_spire',.22,2.32,true);
 return assets;
}
function pack(assets){
 const result={};for(const [name,a] of Object.entries(assets)){
  const n=a.p.length/3;const bytes=new Uint8Array(n*12+a.i.length*2),dv=new DataView(bytes.buffer);
  for(let i=0;i<n;i++){for(let k=0;k<3;k++){dv.setInt16(i*12+k*2,Math.round(a.p[i*3+k]*1000),true);dv.setInt8(i*12+6+k,Math.round(a.n[i*3+k]*127));dv.setUint8(i*12+9+k,Math.round(Math.max(0,Math.min(1,a.c[i*3+k]))*255));}}
  for(let i=0;i<a.i.length;i++)dv.setUint16(n*12+i*2,a.i[i],true);
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let encoded='';for(let i=0;i<bytes.length;i+=3){const v=bytes[i]<<16|(bytes[i+1]||0)<<8|(bytes[i+2]||0);encoded+=alphabet[v>>>18]+alphabet[v>>>12&63]+(i+1<bytes.length?alphabet[v>>>6&63]:'=')+(i+2<bytes.length?alphabet[v&63]:'=')}
  result[name]={vertices:n,triangles:a.i.length/3,radius:a.radius,height:a.height,solid:!!a.solid,data:encoded};
 }return result;
}
const library=pack(buildLibrary(T));
mkdirSync('assets',{recursive:true});writeFileSync('assets/moss-meshes.js','// Baked, fixed mesh assets. Do not edit by hand.\nexport default '+JSON.stringify(library)+';\n');
