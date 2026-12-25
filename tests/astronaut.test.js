import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import * as T from 'three';
import {decode} from '../src/astronaut_asset.js';
import {createRig} from '../src/astronaut_rig.js';
import {gaitFoot,gaitStrideLength,stanceRatio,advanceGait,kneeGeometry,vertexWeights} from '../src/gait.js';
test('gait has continuous stance/swing, zero lift on stance and travel-driven phase',()=>{
 const stride=gaitStrideLength(2.05),stance=stanceRatio(false);
 assert.equal(gaitFoot(.2,stride,.15,stance).lift,0);
 assert.ok(gaitFoot(.8,stride,.15,stance).lift>0);
 assert.ok(Math.abs(gaitFoot(stance-1e-8,stride,.15,stance).offset-gaitFoot(stance,stride,.15,stance).offset)<1e-6);
 assert.ok(Math.abs(gaitFoot(1-1e-8,stride,.15,stance).offset-gaitFoot(0,stride,.15,stance).offset)<1e-6);
 assert.equal(advanceGait(.3,0,1,stride,stance),.3);
 assert.ok(Math.abs(advanceGait(0,stride/stance,.5,stride,stance)-.5)<1e-9);
});
test('knee triangle maintains fixed bone lengths even for unreachable targets',()=>{
 for(const distance of [.01,.4,.7,2]){
  const l1=.325,l2=.337,k=kneeGeometry(l1,l2,distance);
  assert.ok(Math.abs(Math.hypot(k.along,k.bend)-l1)<1e-8);
  assert.ok(Math.abs(Math.hypot(k.distance-k.along,k.bend)-l2)<1e-8);
 }
});
test('supplied astronaut mesh binds and all animated states remain finite',()=>{
 const raw=inflateSync(readFileSync(new URL('../assets/astronaut.geom.bin',import.meta.url)));
 const data=decode(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
 assert.equal(data.index.length/3,770);
 for(let i=0;i<data.v.length;i+=3){const weights=vertexWeights(data.v[i],data.v[i+1],data.v[i+2]);assert.ok(weights.length<=4&&weights.length>0);assert.ok(Math.abs(weights.reduce((a,b)=>a+b[1],0)-1)<1e-8)}
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.BufferAttribute(data.position,3));geometry.setAttribute('uv',new T.BufferAttribute(data.texcoord,2));geometry.computeVertexNormals();
 const root=new T.Group();root.position.set(45,-38,90);root.rotation.set(.7,.3,-1.2);
 const rig=createRig(T,root,geometry,data,new T.MeshStandardMaterial()),m=rig.model,p=new T.Vector3(),v=new T.Vector3();
 assert.equal(m.skeleton.bones.length,15);
 for(let i=0;i<data.index.length;i++){p.fromBufferAttribute(geometry.attributes.position,i);v.copy(p);m.applyBoneTransform(i,v);assert.ok(v.distanceTo(p)<1e-5)}
 for(const [speed,grounded] of [[0,true],[2.05,true],[3.7,true],[2,false],[0,true]]){
  for(let n=0;n<60;n++){
   rig.update(1/60,speed,{grounded,verticalSpeed:grounded?0:2,groundOffset:()=>0,landingSpeed:2.9});root.updateMatrixWorld(true);
   for(let i=0;i<data.index.length;i++){
    p.fromBufferAttribute(geometry.attributes.position,i);v.copy(p);m.applyBoneTransform(i,v);
    assert.ok([v.x,v.y,v.z].every(Number.isFinite));assert.ok(v.distanceTo(p)<1.3);assert.ok(v.y>-.2);
   }
  }
 }
});
