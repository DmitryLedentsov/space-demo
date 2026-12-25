// Small-world Newtonian dynamics. Units: metres, seconds, acceleration m/s².
export const HULL_CLEARANCE=1.15;
export const THRUST=8.4;
export const BOOST=12.8;
export const GRAVITIES={rust:3.8,moss:3.0,ice:2.4};
export const approach=(current,target,dt,tau)=>target+(current-target)*Math.exp(-dt/tau);
export function gravityMagnitude(radius,distance,surfaceG){
 const d=Math.max(radius*.5,distance);
 return surfaceG*(radius/d)**2;
}
export function gravityAt(worlds,position,out){
 out.set(0,0,0);
 for(const w of worlds){
  const x=w.center.x-position.x,y=w.center.y-position.y,z=w.center.z-position.z;
  const d=Math.hypot(x,y,z);
  if(d<1e-6)continue;
  const k=gravityMagnitude(w.radius,d,GRAVITIES[w.kind]??3)/d;
  out.x+=x*k;out.y+=y*k;out.z+=z*k;
 }
 return out;
}
// Drag is proportional to velocity only inside an atmosphere. Never a velocity target.
export function atmosphereDrag(height,speed){
 if(height>=36)return 0;
 const density=Math.exp(-Math.max(0,height)/10)*(1-Math.max(0,height)/36);
 return density*(.018+.004*speed);
}
// Impulses are only applied at contact, not in free flight.
export function resolveContact(velocity,normal,dt,impactThreshold=6){
 const vn=velocity.dot(normal),impact=Math.max(0,-vn);
 if(vn<0)velocity.addScaledVector(normal,-vn*(impact>impactThreshold?1.18:1));
 const normalSpeed=velocity.dot(normal);
 const friction=Math.exp(-dt*(impact>impactThreshold?2:6));
 velocity.multiplyScalar(friction).addScaledVector(normal,normalSpeed*(1-friction));
 return {impact,hard:impact>impactThreshold};
}
export function integrate(position,velocity,acceleration,dt){
 velocity.addScaledVector(acceleration,dt);position.addScaledVector(velocity,dt);
}


// Body-frame angular rates (rad/s). SAS damps rates only, never seeks an attitude.
// With SAS off and no input, angular momentum is preserved in this simplified
// spherical-inertia model. No gravity vector is used by the attitude controller.
export const MAX_ANGULAR_RATE=1.2;
export function updateAngularRate(rate,input,dt,stabilize=true){
 for(const axis of ['x','y','z']){
  const u=input[axis];
  if(Math.abs(u)>1e-6)rate[axis]+=u*2.35*dt;
  else if(stabilize)rate[axis]*=Math.exp(-dt*7.5);
  rate[axis]=Math.max(-MAX_ANGULAR_RATE,Math.min(MAX_ANGULAR_RATE,rate[axis]));
  if(stabilize&&Math.abs(rate[axis])<.0005)rate[axis]=0;
 }
 return rate;
}
// Quaternion exponential of a local angular displacement, right-multiplied.
// Works with THREE.Quaternion or a plain object for deterministic headless tests.
export function integrateAttitude(q,rate,dt){
 const speed=Math.hypot(rate.x,rate.y,rate.z);
 if(speed<1e-10||dt===0)return q;
 const a=speed*dt*.5,s=Math.sin(a)/speed;
 const x=rate.x*s,y=rate.y*s,z=rate.z*s,w=Math.cos(a);
 const ox=q.x,oy=q.y,oz=q.z,ow=q.w;
 const nx=ow*x+ox*w+oy*z-oz*y,ny=ow*y-ox*z+oy*w+oz*x,nz=ow*z+ox*y-oy*x+oz*w,nw=ow*w-ox*x-oy*y-oz*z;
 const len=Math.hypot(nx,ny,nz,nw);
 if(typeof q.set==='function')q.set(nx/len,ny/len,nz/len,nw/len);
 else Object.assign(q,{x:nx/len,y:ny/len,z:nz/len,w:nw/len});
 return q;
}
// Approximate convex hull support for arbitrary attitude. Only used at contact.
// Includes engine pods, landing skids, hull rim, canopy and antenna.
const HULL_POINTS=[
 [-1.97,-.55,.38],[1.97,-.55,.38],[-1.5,-.87,.38],[1.5,-.87,.38],
 [-1.16,-.97,.73],[1.16,-.97,.73],[-1.35,.04,0],[1.35,.04,0],
 [0,.04,-1.65],[0,.04,1.65],[0,1.05,-.35],[.48,1.62,.81],
 [-1.1,.9,1.05],[0,-.55,0]
];
export function hullSupport(localNormal){
 let extent=0;for(const [x,y,z] of HULL_POINTS)extent=Math.max(extent,-(localNormal.x*x+localNormal.y*y+localNormal.z*z));
 return Math.max(.85,extent+.10);
}
