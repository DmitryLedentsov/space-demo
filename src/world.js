import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {V,clamp,mix,smooth,rng,direction,noise,fbm,texture,mat,basic,box,cyl,ico,sphere,mesh,beam,align,sprite} from './util.js?v=4';

export const worlds=[
 {name:'РЖАВЧИНА',caption:'Заброшенный промышленный узел',center:[0,0,0],radius:64,seed:181,base:0x9b6243,low:0x624b3c,high:0xb6a079,sky:0x9a735b,water:0x303f3c,kind:'rust'},
 {name:'МХАРЬ',caption:'Биологическая зона / сигнал не установлен',center:[105,7,-315],radius:52,seed:951,base:0x5d7150,low:0x334a43,high:0x9b9570,sky:0x739c79,water:0x233d3a,kind:'moss'},
 {name:'ТИХИЙ',caption:'Ледяной спутник / станция 04',center:[-224,24,-189],radius:41,seed:713,base:0x85969a,low:0x4c616d,high:0xc2c5bd,sky:0x759db3,water:0x344c62,kind:'ice'}
];
export function relief(w,n){const s=w.seed*.031,x=n.x,y=n.y,z=n.z;
 const a=fbm(x*3.1+s,y*3.1,z*3.1),b=fbm(x*7.7,y*7.7+s,z*7.7),c=noise(x*22+s,y*22,z*22);
 const mountain=Math.pow(smooth(.44,.77,a),1.55)*(w.kind==='ice'?12:15);
 return (a-.52)*10+(b-.5)*5+mountain+(c-.5)*.8;
}
export function surface(w,n,offset=0){return w.center.clone().addScaledVector(n,w.radius+Math.max(relief(w,n),w.sea)+offset)}
export function altitude(w,p){const d=p.clone().sub(w.center),len=d.length();return len-w.radius-Math.max(w.sea,relief(w,d.normalize()))}
function batch(root){root.updateMatrixWorld(true);const buckets=new Map();root.traverse(o=>{if(!o.isMesh||o.material.transparent)return;const m=o.material;if(!buckets.has(m))buckets.set(m,[]);let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrixWorld);buckets.get(m).push(g)});
 const result=new T.Group();for(const [m,gs] of buckets){const g=mergeGeometries(gs,false);for(const a of gs)a.dispose();if(!g)continue;const o=new T.Mesh(g,m);o.castShadow=o.receiveShadow=true;result.add(o)}return result;
}
// Hand-painted pixel foliage cutouts; crossed planes instead of polygonal ball crowns.
function foliageTexture(w){
 const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=rng(w.seed+821);
 const palette=w.kind==='moss'?['#35433a','#465442','#59624b','#767657','#929078']:['#363932','#4a4b36','#5c5b40','#756c4a','#90825c'];
 function limb(x,y,dx,dy){g.strokeStyle='#514438';g.lineWidth=2;g.beginPath();g.moveTo(x,y);g.lineTo(x+dx,y+dy);g.stroke();for(let i=0;i<36;i++){const t=r(),xx=x+dx*t+(r()-.5)*17,yy=y+dy*t+(r()-.5)*12;const s=2+(r()*5|0);g.fillStyle=palette[(r()*palette.length)|0];g.fillRect(xx|0,yy|0,s,2+(r()*4|0));}}
 limb(31,59,-19,-25);limb(31,59,20,-28);limb(30,53,-9,-41);limb(31,50,12,-38);limb(30,44,-22,-12);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.magFilter=T.NearestFilter;t.minFilter=T.NearestMipmapNearestFilter;return t;
}
function makeMaterials(w){const t=texture(w.seed,'#b0a18a',true),stone=texture(w.seed+3,'#b4aba0');
 return {iron:mat(0x756854,{map:t}),rust:mat(0x9d5032,{map:t}),roof:mat(0x514b44,{map:t}),dark:mat(0x292f2e),cream:mat(0xc0ad89,{map:t}),wood:mat(0x655346,{map:stone}),rock:mat(w.kind==='ice'?0x879ba6:w.kind==='moss'?0x535f49:0x65534a,{map:stone,flatShading:true}),glass:mat(0x415b60,{metalness:.5,roughness:.22}),lamp:mat(0xf4af56,{emissive:0xff9a32,emissiveIntensity:2.5}),green:mat(0x8dbf80,{emissive:0x6bb85d,emissiveIntensity:1.6}),bark:mat(w.kind==='moss'?0x62544b:0x514238,{map:stone}),leaf:mat(0xffffff,{map:foliageTexture(w),alphaTest:.5,side:T.DoubleSide,roughness:1}),cap:mat(0x8b7b52,{map:stone,flatShading:true})};
}
function factory(g,M,r,kind){const a=mesh(g,box(6,.48,5),M.dark,0,.24,0);mesh(g,box(5.5,2.6,4.2),M.iron,0,1.7,0);mesh(g,box(5.8,.22,4.5),M.rust,0,3.1,0);mesh(g,box(5.6,.24,4.3),M.roof,0,3.32,0);
 for(let i=0;i<5;i++){mesh(g,box(.65,.75,.07),M.dark,-1.85+i*.91,2.1,2.13);mesh(g,box(.5,.52,.08),r()<.32?M.lamp:M.glass,-1.85+i*.91,2.1,2.17);mesh(g,box(.08,2.7,.1),M.cream,-2.3+i*1.14,1.7,2.18)}
 mesh(g,box(1.05,1.65,.14),M.roof,1,.98,2.18);mesh(g,box(.4,.1,.2),M.lamp,1,1.97,2.27);
 for(let k=0;k<2;k++){const x=-1.7+k*1.4;mesh(g,cyl(.31,.43,4.4,8),M.rust,x,4.7,-1.15);mesh(g,cyl(.43,.43,.22,8),M.iron,x,6.8,-1.15);mesh(g,cyl(.33,.33,.06,8),M.dark,x,6.93,-1.15)}
 for(let i=0;i<4;i++){mesh(g,box(.1,.2,1.2),M.cream,2.75,3.55,-1.6+i*1.05)}
}
function tank(g,M,r){mesh(g,cyl(2,2,.34,12),M.dark,0,.17,0);mesh(g,cyl(1.65,1.65,3.7,12),M.iron,0,2.1,0);mesh(g,cyl(.72,1.65,.85,12),M.roof,0,4.37,0);
 for(const y of [.6,2.1,3.85])mesh(g,cyl(1.73,1.73,.14,12),M.rust,0,y,0);
 for(let i=0;i<8;i++)mesh(g,box(.18,.12,.19),M.cream,1.73,1+i*.36,.1);
 beam(g,V(-1.5,.4,0),V(-3,.4,0),.21,M.rust);beam(g,V(-3,.4,0),V(-3,1.7,0),.21,M.rust);mesh(g,box(.4,.15,.4),M.lamp,0,4.85,0);
}
function tower(g,M){const corners=[[-1,-1],[1,-1],[1,1],[-1,1]];for(let i=0;i<4;i++){const [x,z]=corners[i],[X,Z]=corners[(i+1)%4];beam(g,V(x,0,z),V(x*.35,10,z*.35),.11,M.iron);for(let y=0;y<9;y+=3){const k=1-y*.065,k2=1-(y+3)*.065;beam(g,V(x*k,y,z*k),V(X*k2,y+3,Z*k2),.065,M.rust);beam(g,V(x*k,y,z*k),V(X*k,y,Z*k),.07,M.iron)}}mesh(g,box(1.5,.2,1.5),M.dark,0,8.8,0);mesh(g,cyl(.08,.09,3.2,6),M.cream,0,11.1,0);mesh(g,box(.2,.2,.2),M.lamp,0,12.8,0);for(let i=0;i<3;i++)beam(g,V(-1.2,9+i*.6,0),V(1.2,9+i*.6,0),.06,M.iron)}
function dish(g,M){mesh(g,cyl(.36,.8,2,8),M.rust,0,1,0);const d=new T.Group();g.add(d);d.position.y=2.2;d.rotation.z=.65;
 const geo=new T.LatheGeometry([new T.Vector2(0,0),new T.Vector2(.45,.05),new T.Vector2(1.1,.23),new T.Vector2(1.7,.65),new T.Vector2(1.78,.74)],16);const dm=M.cream;dm.side=T.DoubleSide;mesh(d,geo,dm);for(let i=0;i<3;i++){const a=i*2.094;beam(d,V(Math.cos(a)*1.6,.7,Math.sin(a)*1.6),V(0,1.45,0),.05,M.iron)}mesh(d,sphere(.16,8),M.green,0,1.45,0);
}
function shack(g,M,r){mesh(g,box(3.2,1.7,2.5),M.cream,0,.9,0);mesh(g,box(3.6,.26,2.8),M.rust,0,1.95,0,0,0,.09);mesh(g,box(.65,1.3,.09),M.dark,.65,.75,1.28);mesh(g,box(.85,.55,.09),M.glass,-.7,1.15,1.28);mesh(g,box(.12,.12,.2),M.lamp,.7,1.65,1.34);mesh(g,cyl(.17,.17,1.4,6),M.roof,-1,2.5,-.7)}
function rock(g,M,r){for(let i=0;i<3;i++){const o=mesh(g,ico(1,0),M.rock,(r()-.5)*1.4,.15+r()*.3,(r()-.5)*1.4,r(),r()*6,r());o.scale.set(.5+r()*1.3,.5+r()*1.3,.5+r()*1.3)}}
function tree(g,M,r,kind){const h=2.7+r()*2.2;beam(g,V(0,0,0),V(.15,h*.66,0),.16,M.bark,5);for(let j=0;j<4;j++){const a=j*2.4+r()*.4,yy=h*(.37+j*.12),v=V(Math.cos(a)*(.85-j*.10),yy+.9,Math.sin(a)*(.85-j*.10));beam(g,V(.05,yy-.3,0),v,.065,M.bark,4);}
 if(kind!=='ice'){for(let i=0;i<3;i++){const a=i*Math.PI/3;mesh(g,new T.PlaneGeometry(h*.86,h*.95),M.leaf,.1,h*.64,0,0,a,0)}}
 else{for(let j=0;j<3;j++){const a=j*2.1;beam(g,V(0,h*.48,0),V(Math.cos(a)*.8,h*.88,Math.sin(a)*.8),.07,M.bark,4)}}
}
function mushroom(g,M,r){const h=1.5+r()*2.5;mesh(g,cyl(.13,.25,h,7),M.bark,0,h*.5,0,0,0,.08);const cap=mesh(g,sphere(1,8),M.cap,.1,h,0);cap.scale.set(h*.61,h*.23,h*.61);const rim=mesh(g,cyl(h*.61,h*.54,.12,12),M.green,.1,h-.11,0);rim.material=M.green;}
function crystal(g,M,r){for(let i=0;i<3;i++){const h=1+r()*2.4,o=mesh(g,cyl(.04,.45,h,5),M.glass,(r()-.5),h*.43,(r()-.5),r()*.4,0,r()*.3-.15);o.material=M.glass}}
function atmosphere(w){const R=w.radius+18;const m=new T.ShaderMaterial({uniforms:{tint:{value:new T.Color(w.sky)},center:{value:w.center},radius:{value:w.radius},outer:{value:R},sunDir:{value:V(-.72,.45,-.53).normalize()}},vertexShader:'varying vec3 wp;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}',fragmentShader:'uniform vec3 tint,center,sunDir;uniform float radius,outer;varying vec3 wp;void main(){vec3 ro=cameraPosition-center,rd=normalize(wp-cameraPosition);float b=dot(ro,rd);float q=dot(ro,ro)-outer*outer;float disc=max(0.,b*b-q);float near=max(0.,-b-sqrt(disc)),far=max(0.,-b+sqrt(disc));float ground=b*b-(dot(ro,ro)-radius*radius);if(ground>0.&&-b-sqrt(ground)>0.)far=min(far,-b-sqrt(ground));float path=max(0.,far-near);vec3 p=ro+rd*(near+path*.42);float sun=.12+.88*smoothstep(-.4,.6,dot(normalize(p),sunDir));float density=exp(-max(0.,length(p)-radius)/8.);float a=1.-exp(-path*density*.032);gl_FragColor=vec4(tint*(.48+sun*.72),a*sun*.62); #include <colorspace_fragment>\n}'.replace('; #include',';\n#include'),transparent:true,side:T.BackSide,depthWrite:false,depthTest:false,blending:T.NormalBlending});const o=new T.Mesh(new T.SphereGeometry(R,64,40),m);o.position.copy(w.center);o.renderOrder=3;return o}
function atmosphereOutside(w){const R=w.radius+12;const m=new T.ShaderMaterial({uniforms:{tint:{value:new T.Color(w.sky)},center:{value:w.center}},vertexShader:'varying vec3 wp;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}',fragmentShader:'varying vec3 wp;uniform vec3 tint,center;void main(){vec3 n=normalize(wp-center),v=normalize(cameraPosition-wp);float rim=pow(1.-abs(dot(n,v)),3.2);gl_FragColor=vec4(tint,rim*.62);}',transparent:true,depthWrite:false,side:T.FrontSide,blending:T.AdditiveBlending});const o=new T.Mesh(new T.SphereGeometry(R,64,40),m);o.position.copy(w.center);o.renderOrder=2;return o}
export function createWorld(scene,def,glow){const w={...def,center:V(...def.center),sea:def.kind==='ice'?-2.0:-1.6,sites:[],vents:[],beacons:[],obstacles:[]};const r=rng(w.seed),R=w.radius;
 const geo=new T.SphereGeometry(R,144,96),p=geo.attributes.position,cols=new Float32Array(p.count*3),c=new T.Color(),base=new T.Color(w.base),low=new T.Color(w.low),high=new T.Color(w.high);for(let i=0;i<p.count;i++){const n=V().fromBufferAttribute(p,i).normalize(),h=relief(w,n);p.setXYZ(i,n.x*(R+h),n.y*(R+h),n.z*(R+h));const b=fbm(n.x*19+w.seed,n.y*19,n.z*19);c.copy(base).lerp(low,(1-smooth(.19,.49,b))*.72).lerp(high,smooth(.49,.81,b)*.7+smooth(1,9,h)*.15);c.multiplyScalar(.84+.23*noise(n.x*91,n.y*91,n.z*91));cols.set([c.r,c.g,c.b],i*3)}geo.setAttribute('color',new T.BufferAttribute(cols,3));geo.computeVertexNormals();
 const detail=texture(w.seed,'#b9b1a2');detail.repeat.set(28,14);
 const terrain=new T.Mesh(geo,mat(0xffffff,{vertexColors:true,map:detail,roughness:.98}));terrain.position.copy(w.center);terrain.receiveShadow=true;terrain.castShadow=false;scene.add(terrain);w.terrain=terrain;
 const water=new T.Mesh(new T.SphereGeometry(R+w.sea,96,64),mat(w.water,{roughness:.95,metalness:0}));water.position.copy(w.center);water.receiveShadow=true;scene.add(water);w.water=water;
 w.atmo=atmosphere(w);w.outer=atmosphereOutside(w);scene.add(w.atmo,w.outer);w.atmo.visible=false;
 const M=makeMaterials(w);const templates=[rock,tree,w.kind==='moss'?mushroom:crystal,shack,factory,tank,tower,dish].map((fn,i)=>{const g=new T.Group();fn(g,M,r,w.kind);return batch(g)});
 const instances=new Map();const temp=new T.Object3D();
 function place(id,n,scale=1,angle=r()*6.28,offset=0){const pos=surface(w,n,offset);temp.position.copy(pos);align(temp,n,angle);temp.scale.setScalar(scale);temp.updateMatrix();for(const o of templates[id].children){const key=o.uuid;if(!instances.has(key))instances.set(key,{o,matrices:[]});instances.get(key).matrices.push(temp.matrix.clone())}return pos}
 // Structured locations with radial tangent coordinates, authored arrangement and nearby clutter.
 const start=V(0,.965,-.26).normalize();const siteDirs=[start,direction(r),direction(r),direction(r),direction(r)];
 for(let i=0;i<siteDirs.length;i++){let n=siteDirs[i];for(let j=0;j<20&&i!==0&&relief(w,n)<w.sea+.3;j++)n=direction(r);const u=V(0,0,1).cross(n).normalize(),v=n.clone().cross(u).normalize();
  const near=(x,z)=>n.clone().addScaledVector(u,x/R).addScaledVector(v,z/R).normalize();
  w.sites.push({normal:n,pos:surface(w,n),name:i===0?'Узел 04':'Объект '+(i+4)});
  const layout=w.kind==='moss'?[[3,-5,1,1],[7,4,0,1.1],[6,0,-6,.8],[5,4,7,.7]]:[[4,-5,1,1],[5,4,0,1],[5,8,2,.8],[6,0,-7,1],[7,5,-6,1],[3,-5,8,1]];
  for(const [id,x,z,s] of layout){const q=near(x,z),pos=place(id,q,s,i*.8);w.obstacles.push({pos:pos.clone(),normal:q.clone(),radius:[0,0,0,2.1,3.8,2.3,1.9,2.0][id]*s,height:[0,0,0,3.6,7.1,5,13,4.2][id]*s});if(id===4){w.vents.push({pos:pos.clone().addScaledVector(q,7),up:q.clone(),kind:'smoke'})}if(id===6){const b=pos.clone().addScaledVector(q,12.8*s);w.beacons.push({pos:b,phase:r()*6.28,sprite:sprite(scene,glow,0xff7740,2.3,b.x,b.y,b.z,.65)})}}
  for(let j=0;j<19;j++){const a=r()*6.28,d=10+r()*7,q=near(Math.cos(a)*d,Math.sin(a)*d);if(relief(w,q)>w.sea+.2)place(r()<.7?0:1,q,.3+r()*.55)}
 }
 for(let i=0;i<790;i++){const n=direction(r),h=relief(w,n);if(h<w.sea+.15||w.sites.some(s=>s.normal.dot(n)>.978))continue;const zone=fbm(n.x*8+w.seed,n.y*8,n.z*8);if(zone<.42&&r()<.75)continue;const id=r()<.45?0:w.kind==='moss'?(r()<.6?2:1):r()<.78?1:2;place(id,n,.43+r()*1.1);if(w.kind==='moss'&&id===2&&r()<.08)w.vents.push({pos:surface(w,n,2),up:n.clone(),kind:'spore'})}
 w.props=new T.Group();scene.add(w.props);for(const {o,matrices} of instances.values()){const mesh=new T.InstancedMesh(o.geometry,o.material,matrices.length);for(let i=0;i<matrices.length;i++)mesh.setMatrixAt(i,matrices[i]);mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.castShadow=mesh.receiveShadow=true;w.props.add(mesh)}
 return w}
