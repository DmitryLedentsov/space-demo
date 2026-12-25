import {clamp,gaitStrideLength,stanceRatio,gaitFoot,advanceGait,vertexWeights,kneeGeometry} from './gait.js?v=8';
export function createRig(T,parent,geometry,data,material){
 const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),bones=[],byName={};
 function bone(name,x,y,z,owner=null){
  const b=new T.Bone();b.name=name;b.position.set(x,y,z);
  if(owner){b.position.sub(owner.rest);owner.b.add(b)}
  const entry={b,rest:V(x,y,z),index:bones.length};bones.push(b);byName[name]=entry;return entry;
 }
 const pelvis=bone('pelvis',0,.77,0),spine=bone('spine',0,1.05,0,pelvis),head=bone('head',0,1.47,0,spine);
 const legs=[],arms=[];
 for(const sign of [-1,1]){
  const side=sign<0?'L':'R';
  const thigh=bone('thigh'+side,sign*.138,.76,.012,pelvis);
  const shin=bone('shin'+side,sign*.15,.438,-.025,thigh);
  const foot=bone('foot'+side,sign*.145,.105,.025,shin);
  legs.push({thigh,shin,foot,sign});
  const upper=bone('upperArm'+side,sign*.249,1.31,.003,spine);
  const fore=bone('forearm'+side,sign*.352,1.067,-.017,upper);
  const hand=bone('hand'+side,sign*.396,.795,-.068,fore);
  arms.push({upper,fore,hand,sign});
 }
 const indices=new Uint16Array(data.index.length*4),weights=new Float32Array(indices.length);
 const perVertex=Array.from({length:data.v.length/3},(_,i)=>vertexWeights(data.v[i*3],data.v[i*3+1],data.v[i*3+2]));
 for(let i=0;i<data.index.length;i++){
  const w=perVertex[data.index[i]];
  for(let j=0;j<w.length;j++){indices[i*4+j]=byName[w[j][0]].index;weights[i*4+j]=w[j][1]}
 }
 geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
 const model=new T.SkinnedMesh(geometry,material);model.name='Astronaut / procedural skeletal rig';model.castShadow=model.receiveShadow=true;model.frustumCulled=false;
 model.add(pelvis.b);parent.add(model);model.updateWorldMatrix(true,true);model.bind(new T.Skeleton(bones));
 const q=new T.Quaternion(),direction=V(),pole=V(),knee=V(),target=V(),upperDir=V(),lowerDir=V(),rest1=V(),rest2=V(),combined=new T.Quaternion();
 function solveLeg(leg,offset,lift,terrain){
  const {thigh,shin,foot}=leg;
  target.copy(foot.rest).sub(pelvis.b.position);target.y+=lift+terrain;target.z-=offset;
  direction.copy(target).sub(thigh.b.position);
  rest1.copy(shin.b.position);rest2.copy(foot.b.position);
  const l1=rest1.length(),l2=rest2.length(),raw=direction.length();
  if(raw<1e-6)direction.set(0,-1,0);else direction.divideScalar(raw);
  const k=kneeGeometry(l1,l2,raw);
  pole.set(0,0,-1).addScaledVector(direction,direction.z);
  if(pole.lengthSq()<1e-6)pole.set(1,0,0).addScaledVector(direction,-direction.x);
  pole.normalize();knee.copy(thigh.b.position).addScaledVector(direction,k.along).addScaledVector(pole,k.bend);
  upperDir.copy(knee).sub(thigh.b.position).normalize();
  thigh.b.quaternion.setFromUnitVectors(rest1.normalize(),upperDir);
  lowerDir.copy(thigh.b.position).addScaledVector(direction,k.distance).sub(knee).normalize();
  q.copy(thigh.b.quaternion).invert();lowerDir.applyQuaternion(q);
  shin.b.quaternion.setFromUnitVectors(rest2.normalize(),lowerDir);
  combined.copy(thigh.b.quaternion).multiply(shin.b.quaternion);
  foot.b.quaternion.copy(combined).invert();
 }
 let phase=0,clock=0,blend=0,runMix=0,air=0,landing=0,idle=0,wasGround=true;
 const exp=(a,b,dt,rate)=>a+(b-a)*(1-Math.exp(-dt*rate));
 function update(dt,speed,options={}){
  const ground=options.grounded!==false,vertical=options.verticalSpeed||0,turn=options.turnRate||0;
  clock+=dt;const running=speed>2.65;
  blend=exp(blend,ground?clamp(speed/.65):0,dt,11);
  runMix=exp(runMix,running?1:0,dt,5);air=exp(air,ground?0:1,dt,10);
  if(ground&&!wasGround)landing=clamp(Math.abs(options.landingSpeed||vertical)/3,.30,1);
  landing*=Math.exp(-dt*8);wasGround=ground;
  idle=speed<.10&&ground?idle+dt:0;
  const stride=gaitStrideLength(speed),stance=stanceRatio(false)+(stanceRatio(true)-stanceRatio(false))*runMix;
  if(ground&&speed>.025)phase=advanceGait(phase,speed,dt,stride,stance);
  const wave=Math.sin(phase*Math.PI*2),breath=Math.sin(clock*2.15);
  pelvis.b.position.set(wave*.028*blend,.77-.10*blend-.045*runMix*blend-.09*landing-.045*air+Math.sin(phase*4*Math.PI)*.016*blend+breath*.004*(1-blend),0);
  spine.b.rotation.set(-.035-.14*runMix*blend-.075*landing, wave*.12*blend, wave*.045*blend-clamp(turn,-2.5,2.5)*.045);
  head.b.rotation.set(.025+breath*.025*(1-blend)+.08*air,Math.sin(clock*.85)*.26*clamp((idle-1.6)/1.2)-spine.b.rotation.y*.64,-spine.b.rotation.z*.65);
  for(let i=0;i<2;i++){
   const l=legs[i],p=phase+i*.5,foot=gaitFoot(p,stride,.125+.10*runMix,stance);
   const offset=foot.offset*blend+air*l.sign*.095,lift=foot.lift*blend+air*(.12+(l.sign>0?.10:0));
   const groundOffset=ground&&options.groundOffset?clamp(options.groundOffset(l.foot.rest.x,l.foot.rest.z-offset),-.15,.19):0;
   solveLeg(l,offset,lift,groundOffset*(1-air));
   const arm=arms[i],swing=Math.sin(p*Math.PI*2)*blend;
   arm.upper.b.rotation.set(-swing*(.46+.30*runMix)-air*.28,0,arm.sign*(.06+.14*air)+breath*.012);
   arm.fore.b.rotation.set(-.13-Math.max(0,swing)*(.38+.45*runMix)-air*.55,0,0);
   arm.hand.b.rotation.set(swing*.06,0,0);
  }
 }
 return {model,spine:spine.b,update};
}
