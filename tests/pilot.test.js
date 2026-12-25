import test from 'node:test';
import assert from 'node:assert/strict';
import {PILOT,pilotIntent,pilotForce,smoothPilotForce,damageSystems} from '../src/flight.js';
const f={x:0,y:0,z:-1},r={x:1,y:0,z:0},u={x:0,y:1,z:0},zero={x:0,y:0,z:0},g={x:0,y:-4,z:0},healthy={hull:100,engine:1,assist:1,lift:1};
const close=(a,b,tol=1e-8)=>Math.abs(a-b)<tol;
function run(v,input,seconds,gravity=zero,health=healthy,groundMix=0,assist=true){
 v={...v};const p={...zero};const d=pilotIntent(f,r,u,input,groundMix);let thrust={...zero};
 for(let i=0;i<Math.round(seconds*60);i++){const desired=pilotForce(v,d,u,gravity,health,{assist});const a=thrust=smoothPilotForce(thrust,desired,u,health,1/60);for(const k of ['x','y','z']){v[k]+=(a[k]+gravity[k])/60;p[k]+=v[k]/60}}
 return {v,p};
}
test('WASD is transient; no throttle persists after release',()=>{
 const forward=run(zero,{forward:1},4);assert.ok(forward.v.z<-30);
 const stop=run(forward.v,{},4.5);assert.ok(Math.hypot(stop.v.x,stop.v.y,stop.v.z)<.3);
 assert.ok(stop.p.z<0&&stop.p.z> -65); // bounded braking, not a velocity snap
 const backward=run(zero,{forward:-1},3.5);assert.ok(backward.v.z>13);
});
test('six directions, boost and diagonal normalization',()=>{
 assert.equal(pilotIntent(f,r,u,{forward:1},0).z,-PILOT.forward);
 assert.equal(pilotIntent(f,r,u,{forward:1,boost:true},0).z,-PILOT.boost);
 assert.equal(pilotIntent(f,r,u,{vertical:1},0).y,PILOT.vertical);
 assert.equal(pilotIntent(f,r,u,{vertical:-1},0).y,-PILOT.vertical);
 const d=pilotIntent(f,r,u,{forward:1,strafe:1,vertical:1},0);
 assert.ok(close(Math.hypot(d.z/PILOT.forward,d.x/PILOT.strafe,d.y/PILOT.vertical),1));
});
test('near ground speed is lower; takeoff and descent use the same controller',()=>{
 const d=pilotIntent(f,r,u,{forward:1,boost:true},1);assert.equal(d.z,-PILOT.groundSpeed);
 const rise=run(zero,{vertical:1},2,g,healthy,1);assert.ok(rise.p.y>4&&rise.v.y>4);
 const hover=run(rise.v,{},4,g,healthy,1);assert.ok(Math.abs(hover.v.y)<.03);
 const descend=run(zero,{vertical:-1},2,g,healthy,1);assert.ok(descend.v.y<-4);
});
test('gravity compensation is limited, parking does not apply lift',()=>{
 const a=pilotForce(zero,zero,u,g,healthy,{assist:true});assert.equal(a.y,4);
 assert.equal(pilotForce(zero,zero,u,g,healthy,{parked:true}).y,0);
 const damaged={...healthy};damageSystems(damaged,100);
 const fall=run(zero,{},2,g,damaged);assert.ok(fall.v.y<-7);
 const emergency=run(zero,{vertical:1},2,g,damaged,1);assert.ok(emergency.v.y<0);
});
test('assist off preserves drift and forces stay bounded',()=>{
 const initial={x:12,y:2,z:-20};const after=run(initial,{},1,zero,healthy,0,false).v;
 for(const k of ['x','y','z'])assert.equal(after[k],initial[k]);
 const a=pilotForce({x:100,y:100,z:100},{x:-100,y:-100,z:-100},u,g,healthy,{assist:true});
 assert.ok(Math.hypot(a.x,a.z)<=PILOT.accel+1e-8);assert.ok(Math.abs(a.y)<=PILOT.verticalAccel);
});

test('engine spool prevents a one-frame acceleration jump and damage caps residual thrust',()=>{
 const target={x:14,y:10,z:0};
 const first=smoothPilotForce(zero,target,u,healthy,1/60);
 assert.ok(first.x>0&&first.x<2&&first.y<2);
 let thrust=first;for(let i=0;i<60;i++)thrust=smoothPilotForce(thrust,target,u,healthy,1/60);
 assert.ok(thrust.x>13.9);
 const reduced={...healthy};damageSystems(reduced,100);
 const damaged=smoothPilotForce(thrust,zero,u,reduced,1/60);
 assert.equal(damaged.x,0);assert.ok(damaged.y<=PILOT.verticalBrake*reduced.lift);
 const parked=smoothPilotForce(thrust,zero,u,healthy,1/60,{parked:true});
 assert.equal(parked.x,0);assert.equal(parked.y,0);
});
