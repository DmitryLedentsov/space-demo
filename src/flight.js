// Render-independent flight controller. All vectors are world-frame xyz.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const FLIGHT={cruise:34,boost:68,reverse:5,mainAccel:18,brakeAccel:24,sideAccel:28,driftTime:.42,hoverAccel:12,hoverRange:52};
export const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
export function limit(x,y,z,max){const len=Math.hypot(x,y,z);const k=len>max&&len>0?max/len:1;return {x:x*k,y:y*k,z:z*k}}
export function throttleStep(value,delta,dt,brake=false){return brake?0:clamp(value+delta*dt*.65,0,1)}
export function flightForce(v,forward,right,up,input,health={engine:1,assist:1}){
 const speed=dot(v,forward),side=dot(v,right),vertical=dot(v,up);
 const target=input.brake?0:(input.boost?FLIGHT.boost:FLIGHT.cruise)*input.throttle;
 const motor=clamp(health.engine,0,1),assist=clamp(health.assist,0,1);
 const axial=input.cut?0:input.assist||input.brake?clamp((target-speed)/.65,-FLIGHT.brakeAccel,FLIGHT.mainAccel)*motor:FLIGHT.mainAccel*input.throttle*motor*(input.boost?1.35:1);
 const sideTarget=(input.strafe||0)*9,sideCorrection=input.assist&&!input.cut?(sideTarget-side)/FLIGHT.driftTime:0;
 const verticalCorrection=input.assist&&!input.cut?-vertical/FLIGHT.driftTime:0;
 const l=limit(sideCorrection,verticalCorrection,0,FLIGHT.sideAccel*assist);
 return {x:forward.x*axial+right.x*l.x+up.x*l.y,y:forward.y*axial+right.y*l.x+up.y*l.y,z:forward.z*axial+right.z*l.x+up.z*l.y,power:clamp(Math.max(0,axial)/FLIGHT.mainAccel,0,1)};
}
export function landingForce(v,desired,gravity,health=1,cut=false){
 if(cut)return {x:0,y:0,z:0,power:0};
 const a=limit((desired.x-v.x)*2.1-gravity.x,(desired.y-v.y)*2.1-gravity.y,(desired.z-v.z)*2.1-gravity.z,FLIGHT.hoverAccel*clamp(health,0,1));
 return {...a,power:clamp(Math.hypot(a.x,a.y,a.z)/FLIGHT.hoverAccel,0,1)};
}
export function damageSystems(h,amount){
 h.hull=Math.max(0,h.hull-amount);
 // Degraded propulsion/assist and lift; residual emergency capacity falls with damage.
 h.engine=clamp(h.hull/65,0,1);h.assist=clamp(h.hull/75,0,1);h.lift=clamp(h.hull/65,.12,1);
 return h;
}
// Continuous segment-sphere time in [0,1], null if missed. Relative motion
// can be accounted for by supplying a segment in the target's reference frame.
export function segmentHit(a,b,c,r){
 const x=a.x-c.x,y=a.y-c.y,z=a.z-c.z,dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
 const C=x*x+y*y+z*z-r*r;if(C<=0)return 0;const A=dx*dx+dy*dy+dz*dz;if(A<1e-12)return null;
 const B=x*dx+y*dy+z*dz,D=B*B-A*C;if(D<0)return null;const t=(-B-Math.sqrt(D))/A;return t>=0&&t<=1?t:null;
}
// Support vertices extracted from the symmetric convex hull of the supplied OBJ.
// Contact is based on the actual shape, not its oversized bounding box.
const HULL=[
[2.708,.298,-1.045],[2.672,.371,.269],[2.644,.217,-1.851],[2.708,.178,.269],[2.644,.178,-1.891],[2.708,.059,-1.045],[2.672,-.014,.269],[2.644,.139,-1.851],
[2.487,.746,-.693],[2.487,.838,.136],[2.65,.493,.184],[2.487,.873,-.277],[2.487,-.39,-.693],[2.487,-.482,.136],[2.65,-.137,.184],[2.487,-.516,-.277],
[0,-1.194,1.356],[0,-1.194,-.25],[.252,-1.112,1.356],[0,-1.127,1.409],[.213,-1.058,1.409],[.286,-1.158,1.025],[0,-1.251,1.025],[0,-1.251,.322],
[.258,.896,1.83],[0,.947,1.831],[.477,.75,1.829],[.675,.272,1.824],[.624,.531,1.827],[.259,-.352,1.818],[0,-.403,1.817],[.478,-.205,1.819],[.624,.014,1.821],
[1.494,1.228,1.188],[1.494,1.228,.452],[1.775,.841,1.188],[1.775,1.023,1.188],[1.668,1.171,1.188],[1.668,1.171,.452],[1.494,1.057,1.348],[1.613,.893,1.348],[1.613,.971,1.348],[1.568,1.033,1.348],[0,.275,1.925]];
export function shipExtent(n){let d=0;for(const [x,y,z] of HULL)d=Math.max(d,x*Math.abs(n.x)-y*n.y-z*n.z);return Math.max(.85,d)+.06}


// Player intent is transient, not a stored throttle. Both the velocity servo
// and direct-thrust mode use bounded accelerations and leave gravity in physics.
export const PILOT={forward:32,boost:61,reverse:14,strafe:18,vertical:15,groundSpeed:9,groundLift:5,accel:14,brake:18,verticalAccel:10,verticalBrake:13,response:.72,stopResponse:.66,forceResponse:.16};
const sat=v=>clamp(v,0,1);
export function pilotIntent(forward,right,up,input,groundMix=0){
 const k=sat(groundMix),boost=input.boost?PILOT.boost:PILOT.forward;
 let f=clamp(input.forward||0,-1,1),s=clamp(input.strafe||0,-1,1),y=clamp(input.vertical||0,-1,1);
 const length=Math.max(1,Math.hypot(f,s,y));f/=length;s/=length;y/=length;
 const fs=(f<0?PILOT.reverse:boost)*(1-k)+PILOT.groundSpeed*k;
 const ss=PILOT.strafe*(1-k)+PILOT.groundSpeed*k;
 const vs=PILOT.vertical*(1-k)+PILOT.groundLift*k;
 return {x:forward.x*f*fs+right.x*s*ss+up.x*y*vs,y:forward.y*f*fs+right.y*s*ss+up.y*y*vs,z:forward.z*f*fs+right.z*s*ss+up.z*y*vs};
}
export function pilotForce(v,target,normal,gravity,health,input={}){
 const engine=sat(health.engine),lift=sat(health.lift),assist=sat(health.assist);
 if(input.cut||input.parked)return {x:0,y:0,z:0,power:0,liftPower:0};
 const vertical=dot(target,normal),moving=Math.hypot(target.x,target.y,target.z)>.001;
 let x,y,z;
 if(input.assist!==false){
  const g=assist,response=moving?PILOT.response:PILOT.stopResponse;
  x=(target.x-v.x)/response-gravity.x*g;
  y=(target.y-v.y)/response-gravity.y*g;
  z=(target.z-v.z)/response-gravity.z*g;
 }else{
  // Optional flight-assist-off mode: keys command thrust, release preserves momentum.
  const scale=PILOT.accel/PILOT.forward;
  x=target.x*scale;y=target.y*scale;z=target.z*scale;
 }
 const vn=x*normal.x+y*normal.y+z*normal.z;
 const horizontal=limit(x-vn*normal.x,y-vn*normal.y,z-vn*normal.z,(!moving&&input.assist!==false?PILOT.brake:PILOT.accel)*engine*(input.assist===false?1:moving?.3+.7*assist:assist));
 const verticalCap=(!moving&&input.assist!==false?PILOT.verticalBrake:PILOT.verticalAccel)*lift*(input.assist===false?1:Math.abs(vertical)>.001?.3+.7*assist:assist);
 const av=clamp(vn,-verticalCap,verticalCap);
 return {x:horizontal.x+normal.x*av,y:horizontal.y+normal.y*av,z:horizontal.z+normal.z*av,power:sat(Math.hypot(horizontal.x,horizontal.y,horizontal.z)/PILOT.accel),liftPower:sat(Math.max(0,av)/PILOT.verticalAccel)};
}


// Engine spool: force is continuous across input changes, and damage limits
// apply immediately, even if the previous frame commanded full power.
export function smoothPilotForce(previous,target,normal,health,dt,input={}){
 if(input.parked||input.cut)return {x:0,y:0,z:0};
 const k=1-Math.exp(-Math.max(0,dt)/PILOT.forceResponse);
 const x=previous.x+(target.x-previous.x)*k,y=previous.y+(target.y-previous.y)*k,z=previous.z+(target.z-previous.z)*k;
 const v=x*normal.x+y*normal.y+z*normal.z;
 const horizontal=limit(x-v*normal.x,y-v*normal.y,z-v*normal.z,PILOT.brake*sat(health.engine));
 const av=clamp(v,-PILOT.verticalBrake*sat(health.lift),PILOT.verticalBrake*sat(health.lift));
 return {x:horizontal.x+normal.x*av,y:horizontal.y+normal.y*av,z:horizontal.z+normal.z*av};
}
