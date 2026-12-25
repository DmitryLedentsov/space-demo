import * as T from 'three';
import {mat,mesh,cyl} from './util.js?v=4';
import {createRig} from './astronaut_rig.js?v=8';

// User FBX: normalized positions in mm, original polygon/UV indices.
const GEOMETRY=new URL('../assets/astronaut.geom.bin',import.meta.url);
const BASECOLOR=new URL('../assets/astronaut.basecolor.png',import.meta.url);
const N=387,U=540,C=1690;
export function decode(raw){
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
 const rig=createRig(T,root,geometry,data,mat(0xffffff,{map:tex,flatShading:true}));
 const lampMaterial=mat(0x92917b,{emissive:0xffe6ad,emissiveIntensity:0});
 const lamp=mesh(rig.spine,cyl(.036,.045,.045,7),lampMaterial,.115,.20,-.177);lamp.rotation.x=Math.PI/2;
 return {root,update:rig.update,setFlashlight(on){lampMaterial.emissiveIntensity=on?2.5:0}};

}
