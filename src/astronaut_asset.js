import * as T from 'three';
import {mat,mesh,cyl,clamp,smooth} from './util.js?v=4';

// User FBX: normalized positions in mm, original polygon/UV indices.
const GEOMETRY=new URL('../assets/astronaut.geom.bin',import.meta.url);
const BASECOLOR=new URL('../assets/astronaut.basecolor.png',import.meta.url);
const N=387,U=540,C=1690;
function decode(raw){
 if(raw.byteLength!==10162)throw new Error('Unexpected astronaut asset length: '+raw.byteLength);
 const dv=new DataView(raw),v=new Float32Array(N*3),uv=new Float32Array(U*2);
 for(let i=0;i<v.length;i++)v[i]=dv.getInt16(i*2,true)/1000;
 let offset=N*6;for(let i=0;i<uv.length;i++)uv[i]=dv.getUint8(offset+i)/255;offset+=U*2;
 const corners=[];let face=[],faces=0;
 for(let i=0;i<C;i++){
  const n=dv.getInt16(offset+i*2,true),vi=n<0?-n-1:n,ui=dv.getUint16(offset+C*2+i*2,true);
  if(vi>=N||ui>=U)throw new Error('Invalid astronaut mesh index');
  face.push([vi,ui]);if(n<0){for(let j=1;j<face.length-1;j++)corners.push(face[0],face[j],face[j+1]);faces++;face=[]}
 }
 if(corners.length!==2310||faces!==460)throw new Error('Unexpected astronaut triangle count');
 const position=new Float32Array(corners.length*3),texcoord=new Float32Array(corners.length*2),index=new Uint16Array(corners.length);
 corners.forEach(([vi,ui],i)=>{index[i]=vi;position.set(v.subarray(vi*3,vi*3+3),i*3);texcoord.set(uv.subarray(ui*2,ui*2+2),i*2)});
 return {v,position,texcoord,index};
}
export async function loadAstronautAsset(parent){
 const response=await fetch(GEOMETRY);
 if(!response.ok)throw new Error('Astronaut geometry HTTP '+response.status);
 const buffer=await new Response(response.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
 const data=decode(buffer);
 const tex=await new T.TextureLoader().loadAsync(BASECOLOR.href);tex.colorSpace=T.SRGBColorSpace;tex.magFilter=T.NearestFilter;tex.minFilter=T.NearestMipmapNearestFilter;tex.anisotropy=1;
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.BufferAttribute(data.position,3).setUsage(T.DynamicDrawUsage));
 geometry.setAttribute('uv',new T.BufferAttribute(data.texcoord,2));geometry.computeVertexNormals();geometry.computeBoundingSphere();
 const root=new T.Group();root.name='User FBX astronaut';parent.add(root);
 const model=mesh(root,geometry,mat(0xffffff,{map:tex,flatShading:true}));model.frustumCulled=false;
 const lampMaterial=mat(0x92917b,{emissive:0xffe6ad,emissiveIntensity:0});
 const lamp=mesh(root,cyl(.036,.045,.045,7),lampMaterial,.115,1.28,-.177);lamp.rotation.x=Math.PI/2;
 // Mesh has no skeleton; deform original shared vertices for a modest gait.
 let time=0,amplitude=0,previous=-1;
 const animated=new Float32Array(data.v.length);
 function update(dt,speed){
  amplitude+=(clamp(speed/2.5)*.54-amplitude)*(1-Math.exp(-dt*12));time+=dt*(2.5+speed*3.1);
  if(amplitude<.002&&previous===0)return;
  previous=amplitude<.002?0:1;
  for(let i=0;i<N;i++){
   const j=i*3,x=data.v[j],y=data.v[j+1],z=data.v[j+2],sign=x<0?-1:1;
   let yy=y,zz=z;
   const leg=(1-smooth(.70,.89,y))*smooth(.025,.075,Math.abs(x));
   const arm=smooth(.21,.32,Math.abs(x))*smooth(.75,.91,y)*(1-smooth(1.32,1.49,y));
   const hip=.77,shoulder=1.34,phase=Math.sin(time)*sign;
   if(leg>.001){const angle=phase*amplitude*leg,dy=yy-hip,c=Math.cos(angle),s=Math.sin(angle);yy=hip+dy*c-zz*s;zz=dy*s+zz*c;
    const knee=(1-smooth(.36,.51,y))*Math.max(0,phase)*amplitude*.6;const d=yy-.40,ck=Math.cos(knee),sk=Math.sin(knee);yy=.40+d*ck-zz*sk;zz=d*sk+zz*ck;}
   if(arm>.001){const angle=-phase*amplitude*.68*arm,dy=yy-shoulder,c=Math.cos(angle),s=Math.sin(angle);yy=shoulder+dy*c-zz*s;zz=dy*s+zz*c;}
   animated[j]=x;animated[j+1]=yy;animated[j+2]=zz;
  }
  for(let i=0;i<data.index.length;i++){const j=data.index[i]*3;data.position[i*3]=animated[j];data.position[i*3+1]=animated[j+1];data.position[i*3+2]=animated[j+2]}
  geometry.attributes.position.needsUpdate=true;geometry.computeVertexNormals();
 }
 return {root,update,setFlashlight(on){lampMaterial.emissiveIntensity=on?2.5:0}};
}
