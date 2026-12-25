import * as T from 'three';
import {V,clamp,sprite} from './util.js?v=4';
import {createShip} from './visuals.js?v=11';
import {flightForce,damageSystems,segmentHit} from './flight.js?v=11';
import {gravityAt,integrate} from './physics.js?v=7';
export function createCombat(scene,glow,worlds,altitude,fx,notify){
 const bots=[],shots=[],maxShots=96,boltGeo=new T.CylinderGeometry(.065,.065,1,6),coreGeo=new T.CylinderGeometry(.028,.028,1,6);
 const materials=[0x76ceff,0xff884e].map(c=>new T.MeshBasicMaterial({color:c,transparent:true,opacity:.76,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
 const core=new T.MeshBasicMaterial({color:0xffffd6,toneMapped:false});
 for(let i=0;i<maxShots;i++){const root=new T.Group();scene.add(root);root.visible=false;const beam=new T.Mesh(boltGeo,materials[0]),center=new T.Mesh(coreGeo,core);root.add(beam,center);const halo=sprite(root,glow,0x9bdcff,.45,0,.7,0,.7);shots.push({root,beam,halo,p:V(),v:V(),life:0,owner:null})}
 const origin=V(),end=V(),dir=V(),g=V(),a=V(),f=V(),right=V(),up=V(),axis=V(),basis=new T.Matrix4(),q=new T.Quaternion(),tmp=V(),target=V(),delta=V(),old=V();
 let cooldown=0,clock=0,enabled=false,kills=0;
 function health(){return {hull:100,engine:1,assist:1,lift:1}}
 function clear(){for(const b of bots){scene.remove(b.ship.root)}bots.length=0;for(const s of shots){s.life=0;s.root.visible=false}cooldown=0;clock=0;enabled=false;kills=0}
 function fire(owner,p,heading,velocity,hostile){
  const shot=shots.find(s=>s.life<=0);if(!shot)return;
  shot.owner=owner;shot.p.copy(p);shot.v.copy(heading).multiplyScalar(118).add(velocity);shot.life=2.2;shot.root.visible=true;shot.beam.material=materials[hostile?1:0];shot.halo.material.color.setHex(hostile?0xff944f:0x9bdcff);shot.root.position.copy(p);shot.root.quaternion.setFromUnitVectors(V(0,1,0),shot.v.clone().normalize());shot.root.scale.set(1,2.4,1);
 }
 function start(player,near){
  clear();enabled=true;
  const n=player.position.clone().sub(near.world.center).normalize(),side=V(0,0,1).cross(n);if(side.lengthSq()<.01)side.set(1,0,0);side.normalize();const tangent=V().crossVectors(n,side).normalize();
  for(let i=0;i<3;i++){const ship=createShip(scene,glow,1),p=player.position.clone().addScaledVector(n,Math.max(35,65-near.alt)+i*13).addScaledVector(side,(i-1)*35).addScaledVector(tangent,38+i*17);ship.root.position.copy(p);ship.root.lookAt(player.position);ship.root.rotateY(Math.PI);bots.push({ship,p,v:V(),previous:p.clone(),health:health(),cool:1.5+i*.4,alive:true,id:i});}
  notify('Патруль обнаружен · 3 корабля');
 }
 function botStep(b,dt,player){
  b.previous.copy(b.p);const rel=target.copy(player.position).sub(b.p),dist=rel.length();const nearest=worlds.reduce((best,w)=>altitude(w,b.p)<altitude(best,b.p)?w:best,worlds[0]);const h=altitude(nearest,b.p),normal=tmp.copy(b.p).sub(nearest.center).normalize();
  if(!b.alive)return;
  target.copy(player.position).addScaledVector(player.velocity,Math.min(.65,dist/118));
  // Orbit / break away at short range. Avoid ground even when the player lands.
  dir.copy(target).sub(b.p).normalize();
  if(dist<18)dir.addScaledVector(normal,1.8).addScaledVector(V(0,1,0).cross(dir),.8).normalize();
  if(h<30)dir.addScaledVector(normal,(30-h)*.16).normalize();
  if(player.landed||player.eva){dir.copy(normal).cross(V(0,0,1));if(dir.lengthSq()<.01)dir.copy(normal).cross(V(1,0,0));dir.normalize().addScaledVector(normal,clamp((45-h)*.08,-.7,1)).normalize()}
  up.copy(normal);if(Math.abs(up.dot(dir))>.96)up.set(0,0,1);right.crossVectors(dir,up).normalize();if(right.lengthSq()<.01)right.set(1,0,0);up.crossVectors(right,dir).normalize();basis.makeBasis(right,up,axis.copy(dir).negate());q.setFromRotationMatrix(basis);b.ship.root.quaternion.rotateTowards(q,dt*1.65*b.health.assist);
  f.set(0,0,-1).applyQuaternion(b.ship.root.quaternion);right.set(1,0,0).applyQuaternion(b.ship.root.quaternion);up.set(0,1,0).applyQuaternion(b.ship.root.quaternion);
  const force=flightForce(b.v,f,right,up,{throttle:dist>35?.82:.48,assist:true,strafe:0},b.health);
  gravityAt(worlds,b.p,g);a.copy(g).add(force);integrate(b.p,b.v,a,dt);
  const floor=altitude(nearest,b.p);if(floor<3){b.p.addScaledVector(normal,3-floor);const vn=b.v.dot(normal);if(vn<0)b.v.addScaledVector(normal,-vn);damageSystems(b.health,dt*20);if(b.health.hull<=0){b.alive=false;b.ship.root.visible=false;kills++;fx.impact(b.p,normal,18);return}}
  b.ship.root.position.copy(b.p);b.ship.update(dt,force.power);
  b.cool-=dt;dir.copy(target).sub(b.p).normalize();if(!player.eva&&!player.landed&&dist<90&&dist>10&&f.dot(dir)>.985&&b.cool<=0){fire(b,b.p.clone().addScaledVector(f,2.2),f,b.v,true);b.cool=.65+(b.id%3)*.17}
 }
 function step(dt,player,shoot){
  clock+=dt;cooldown=Math.max(0,cooldown-dt);
  if(shoot&&!player.eva&&!player.landed&&player.health.hull>0&&cooldown<=0){const sign=Math.floor(clock*9)%2?1:-1;origin.copy(player.position).addScaledVector(player.forward,1.9).addScaledVector(player.right,sign*1.75);fire(player.id,origin,player.forward,player.velocity,false);cooldown=.11;}
  for(const b of bots)if(b.alive)botStep(b,dt,player);
  for(const s of shots){if(s.life<=0)continue;old.copy(s.p);end.copy(s.p).addScaledVector(s.v,dt);let hit=null,at=2;
   if(s.owner===player.id){for(const b of bots){if(!b.alive)continue;const t=segmentHit(old.clone().sub(b.previous),end.clone().sub(b.p),V(),2.35);if(t!==null&&t<at){at=t;hit=b}}}
   else if(!player.eva){const t=segmentHit(old.clone().sub(player.previous),end.clone().sub(player.position),V(),2.35);if(t!==null&&t<at){at=t;hit=player}}
   // Check terrain at substeps no longer than 0.8m.
   const count=Math.ceil(old.distanceTo(end)/.8);for(let i=0;i<=count;i++){const t=i/Math.max(1,count);if(t>=at)break;delta.copy(old).lerp(end,t);if(worlds.some(w=>altitude(w,delta)<.02)){at=t;hit='terrain';break}}
   if(hit){delta.copy(old).lerp(end,at);fx.impact(delta,s.v.clone().normalize().negate(),hit==='terrain'?3:7);if(hit===player){const previous=player.health.hull;damageSystems(player.health,9);if(previous>0&&player.health.hull===0)notify('Критическое повреждение · аварийная посадка');}
    else if(hit!=='terrain'){damageSystems(hit.health,18);if(hit.health.hull<=0){hit.alive=false;hit.ship.root.visible=false;kills++;fx.impact(hit.p,V(0,1,0),18);notify('Противник уничтожен · '+kills+'/3')}}
    s.life=0;s.root.visible=false;continue;
   }
   s.p.copy(end);s.life-=dt;s.root.position.copy(s.p);s.root.visible=s.life>0;
  }
 }
 return {start,clear,step,get enabled(){return enabled},get kills(){return kills},get remaining(){return bots.filter(b=>b.alive).length},bots};
}
