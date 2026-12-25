import test from 'node:test';
import assert from 'node:assert/strict';
import {gravityMagnitude,gravityAt,approach,atmosphereDrag,resolveContact,integrate,THRUST} from '../src/physics.js';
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
