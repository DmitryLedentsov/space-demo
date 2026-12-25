// Locomotion is driven by actual travelled distance, not time alone.
// Separate stance and swing, as in The Last Summer's character_motion helpers.
export const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
export const smooth=(v)=>{v=clamp(v);return v*v*(3-2*v)};
export const gaitStrideLength=speed=>clamp(.40+speed*.11,.43,.80);
export const stanceRatio=run=>run?.52:.64;
export function gaitFoot(phase,stride,lift,stance){
 const p=((phase%1)+1)%1;
 if(p<stance)return {offset:stride*(.5-p/stance),lift:0,stance:true};
 const t=(p-stance)/(1-stance);
 return {offset:stride*(smooth(t)-.5),lift:Math.sin(Math.PI*t)*lift,stance:false};
}
export function advanceGait(phase,speed,dt,stride,stance){
 return (phase+Math.max(0,speed)*Math.max(0,dt)*stance/Math.max(.05,stride))%1;
}
// Weight partition for this specific unrigged FBX, normalized to at most 4 bones.
export function vertexWeights(x,y,z){
 const a=Math.abs(x),side=x<0?'L':'R',s=(l,h,v)=>smooth((v-l)/(h-l));
 const arm=s(.23,.325,a)*(1-s(1.34,1.47,y))*s(.57,.68,y);
 const leg=(1-s(.68,.85,y))*(1-arm);
 const core=Math.max(0,1-arm-leg),head=s(1.43,1.53,y)*(1-s(.16,.23,z)),spine=s(.80,1.08,y);
 const foot=1-s(.07,.20,y),shin=1-s(.37,.51,y);
 const fore=1-s(.99,1.14,y),hand=1-s(.73,.85,y);
 const weights=[
  ['pelvis',core*(1-head)*(1-spine)],['spine',core*(1-head)*spine],['head',core*head],
  ['thigh'+side,leg*(1-shin)],['shin'+side,leg*shin*(1-foot)],['foot'+side,leg*shin*foot],
  ['upperArm'+side,arm*(1-fore)],['forearm'+side,arm*fore*(1-hand)],['hand'+side,arm*fore*hand]
 ].filter(x=>x[1]>1e-6).sort((a,b)=>b[1]-a[1]).slice(0,4);
 const total=weights.reduce((sum,w)=>sum+w[1],0)||1;
 return weights.map(([id,w])=>[id,w/total]);
}
// Distance along the hip-to-ankle vector and perpendicular knee bend.
export function kneeGeometry(l1,l2,distance){
 const d=clamp(distance,Math.abs(l1-l2)+.003,l1+l2-.003);
 const along=(l1*l1-l2*l2+d*d)/(2*d);
 return {distance:d,along,bend:Math.sqrt(Math.max(0,l1*l1-along*along))};
}
