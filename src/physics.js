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
