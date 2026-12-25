import test from 'node:test';
import assert from 'node:assert/strict';
import {gravityMagnitude,gravityAt,approach,atmosphereDrag,resolveContact,integrate,THRUST,updateAngularRate,integrateAttitude,hullSupport} from '../src/physics.js';
class Vec {
 constructor(x=0,y=0,z=0){this.set(x,y,z)}
 set(x,y,z){Object.assign(this,{x,y,z});return this}
 addScaledVector(v,k){this.x+=v.x*k;this.y+=v.y*k;this.z+=v.z*k;return this}
 multiplyScalar(k){this.x*=k;this.y*=k;this.z*=k;return this}
 dot(v){return this.x*v.x+this.y*v.y+this.z*v.z}
}
const w={radius:64,kind:'rust',center:new Vec()};
test('inverse-square attraction and vector summation',()=>{assert.equal(gravityMagnitude(64,64,3.8),3.8);assert.equal(gravityMagnitude(64,128,3.8),.95);const g=gravityAt([w,{...w,center:new Vec(128,0,0)}],new Vec(64,0,0),new Vec());assert.ok(Math.abs(g.x)<1e-10)});
test('engine-off fall accelerates; engine force ramps',()=>{const p=new Vec(0,75,0),v=new Vec(),a=new Vec();for(let i=0;i<60;i++)integrate(p,v,gravityAt([w],p,a),1/60);assert.ok(v.y< -2);assert.ok(p.y<74);assert.ok(approach(0,THRUST,.1,.65)<2);assert.ok(approach(0,THRUST,2,.65)>7)});
test('takeoff thrust exceeds gravity after spool',()=>{let thrust=0;const p=new Vec(0,65.15,0),v=new Vec(),a=new Vec(),normal=new Vec(0,1,0);for(let i=0;i<180;i++){thrust=approach(thrust,THRUST,1/60,.65);gravityAt([w],p,a);a.y+=thrust;integrate(p,v,a,1/60);if(p.y<65.15){p.y=65.15;resolveContact(v,normal,1/60)}}assert.ok(p.y>72);assert.ok(v.y>4)});
test('free-space velocity preserved; no atmospheric drag',()=>{const p=new Vec(),v=new Vec(4,0,0);for(let i=0;i<60;i++)integrate(p,v,new Vec(),1/60);assert.ok(Math.abs(p.x-4)<1e-10);assert.equal(v.x,4);assert.equal(atmosphereDrag(50,5),0)});
test('gentle contact rests; hard collision bounces and dissipates tangential speed',()=>{const n=new Vec(0,1,0),v=new Vec(1,-2,0);assert.equal(resolveContact(v,n,1/60).hard,false);assert.equal(v.y,0);assert.ok(v.x<1);const hard=new Vec(3,-10,0);const r=resolveContact(hard,n,1/60);assert.equal(r.hard,true);assert.ok(Math.abs(hard.y-1.8)<1e-10);assert.ok(hard.x<3)});

const identity=()=>({x:0,y:0,z:0,w:1});
const qDot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z+a.w*b.w;
function rotated(q,v){const x=q.x,y=q.y,z=q.z,w=q.w;const tx=2*(y*v.z-z*v.y),ty=2*(z*v.x-x*v.z),tz=2*(x*v.y-y*v.x);return new Vec(v.x+w*tx+y*tz-z*ty,v.y+w*ty+z*tx-x*tz,v.z+w*tz+x*ty-y*tx)}
test('full pitch yaw and roll are possible without a radial reference',()=>{
 for(const axis of ['x','y','z']){
  const q=identity(),r=new Vec();r[axis]=1;
  for(let i=0;i<720;i++)integrateAttitude(q,r,Math.PI*2/720);
  assert.ok(Math.abs(Math.abs(q.w)-1)<1e-9);
  assert.ok(Math.abs(q.x)+Math.abs(q.y)+Math.abs(q.z)<1e-9);
 }
});
test('SAS stops rotation, not attitude: no return to identity',()=>{
 const q=identity(),rate=new Vec(),input=new Vec(1,0,0);
 for(let i=0;i<90;i++){updateAngularRate(rate,input,1/60,true);integrateAttitude(q,rate,1/60)}
 input.set(0,0,0);
 for(let i=0;i<240;i++){updateAngularRate(rate,input,1/60,true);integrateAttitude(q,rate,1/60)}
 assert.equal(rate.x,0);assert.ok(Math.abs(q.x)>.4);
 const saved={...q};for(let i=0;i<240;i++){updateAngularRate(rate,input,1/60,true);integrateAttitude(q,rate,1/60)}
 assert.ok(Math.abs(qDot(saved,q)-1)<1e-9);
});
test('SAS off preserves spin; opposing torque can stop it',()=>{
 const rate=new Vec(0,0,.7),q=identity(),input=new Vec();
 for(let i=0;i<60;i++){updateAngularRate(rate,input,1/60,false);integrateAttitude(q,rate,1/60)}
 assert.equal(rate.z,.7);assert.ok(Math.abs(q.z-Math.sin(.35))<1e-9);
 updateAngularRate(rate,new Vec(0,0,-1),.7/2.35,false);assert.ok(Math.abs(rate.z)<1e-9);
});
test('gravity changes velocity but never attitude, thrust stays body-fixed',()=>{
 const q=identity();integrateAttitude(q,new Vec(1,0,0),Math.PI/2);
 const axis=rotated(q,new Vec(0,1,0));assert.ok(Math.abs(axis.z-1)<1e-9);
 const saved={...q},p=new Vec(0,90,0),v=new Vec(),a=new Vec();
 for(let i=0;i<120;i++){gravityAt([w],p,a);a.addScaledVector(axis,THRUST);integrate(p,v,a,1/60);integrateAttitude(q,new Vec(),1/60)}
 assert.ok(v.y<0&&v.z>10);assert.ok(Math.abs(qDot(saved,q)-1)<1e-9);
});
test('collision clearance changes with attitude, including inverted hull',()=>{
 assert.ok(hullSupport(new Vec(1,0,0))>hullSupport(new Vec(0,1,0)));
 assert.ok(hullSupport(new Vec(0,-1,0))>hullSupport(new Vec(0,1,0)));
});
