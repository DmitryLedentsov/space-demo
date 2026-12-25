import * as T from 'three';
import library from '../assets/moss-meshes.js?v=9';
import {mat} from './util.js?v=9';
export const mossCatalog=library;
export function decodeMesh(a){
 const raw=atob(a.data),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),n=a.vertices;
 if(bytes.length!==n*12+a.triangles*6)throw Error('Invalid baked mesh length');
 const d=new DataView(bytes.buffer),p=new Float32Array(n*3),normal=new Float32Array(n*3),c=new Float32Array(n*3),idx=new Uint16Array(a.triangles*3);
 for(let i=0;i<n;i++)for(let k=0;k<3;k++){p[i*3+k]=d.getInt16(i*12+k*2,true)/1000;normal[i*3+k]=d.getInt8(i*12+6+k)/127;c[i*3+k]=d.getUint8(i*12+9+k)/255}
 for(let i=0;i<idx.length;i++){idx[i]=d.getUint16(n*12+i*2,true);if(idx[i]>=n)throw Error('Invalid mesh index')}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(p,3));geo.setAttribute('normal',new T.BufferAttribute(normal,3));geo.setAttribute('color',new T.BufferAttribute(c,3));geo.setIndex(new T.BufferAttribute(idx,1));geo.normalizeNormals();geo.computeBoundingSphere();return geo;
}
export function createMossLibrary(){
 const material=mat(0xffffff,{vertexColors:true,roughness:.92});const templates={};
 for(const [name,a] of Object.entries(library)){const g=new T.Group();const o=new T.Mesh(decodeMesh(a),material);g.add(o);g.userData={radius:a.radius,height:a.height,solid:a.solid};o.userData.castShadow=a.height>.8;templates[name]=g}
 return templates;
}
export function mossGroundTexture(material){
 const url=new URL('../assets/moss-ground.png',import.meta.url);
 const t=new T.TextureLoader().load(url.href,loaded=>{material.map=loaded;material.needsUpdate=true},undefined,error=>console.warn('Ground texture unavailable',error));t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(28,14);t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=4;return t;
}
