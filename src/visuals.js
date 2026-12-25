import * as T from 'three';
import {V,clamp,mix,smooth,rng,direction,texture,mat,basic,box,cyl,ico,sphere,mesh,beam,sprite} from './util.js?v=4';

import {attachShip} from './ship_asset.js?v=11';

// Forward -Z, upper +Y. The imported asset is already normalized to this frame.
export function createShip(scene,glow,variant=0){
 const root=new T.Group(),model=new T.Group();scene.add(root);root.add(model);
 const temporary=new T.Group();model.add(temporary);
 const placeholder=mesh(temporary,box(1.3,.7,2.4),mat(0x9b7856),0,0,0);
 mesh(temporary,box(4.5,.15,.65),mat(0x71624e),0,0,.1);
 let assetStatus='loading';
 attachShip(model,variant).then(()=>{temporary.visible=false;assetStatus='ready';temporary.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}});model.remove(temporary)}).catch(e=>{assetStatus='error';console.error('Ship asset:',e)});
 const enginePositions=[V(-1.494,.93,1.35),V(1.494,.93,1.35),V(0,.27,1.92)],exhaustDirection=V(0,0,1);
 const engineFx=[],liftFx=[];const flareGeo=new T.CylinderGeometry(.19,.045,1,10,1,true);flareGeo.translate(0,-.5,0);
 const jetMat=new T.ShaderMaterial({uniforms:{time:{value:0}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float time;varying vec2 vUv;void main(){float a=pow(vUv.y,1.2)*(.73+.27*sin(vUv.x*35.+vUv.y*16.-time*32.));gl_FragColor=vec4(mix(vec3(.12,.48,1.2),vec3(2.4,2.,1.4),pow(vUv.y,5.)),a);}',transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
 function nozzle(p,d,arr){const g=new T.Group();g.position.copy(p);g.quaternion.setFromUnitVectors(V(0,-1,0),d);model.add(g);const flame=new T.Mesh(flareGeo,jetMat);g.add(flame);const halo=sprite(g,glow,0x68bfff,1.15,0,-.08,0,0);arr.push({g,flame,halo});}
 for(const p of enginePositions)nozzle(p,exhaustDirection,engineFx);
 for(const x of [-.65,.65])nozzle(V(x,-1.02,.1),V(0,-1,0),liftFx);
 let time=0;
 function update(dt,power,bank=0,lift=0){time+=dt;jetMat.uniforms.time.value=time;for(const [list,p] of [[engineFx,power],[liftFx,lift]])for(const {g,flame,halo} of list){g.visible=p>.015;flame.scale.set(1+.12*Math.sin(time*28),.25+p*2.15,1);halo.material.opacity=p*.8}root.updateMatrixWorld(true)}
 return {root,model,enginePositions,exhaustDirection,update,get assetStatus(){return assetStatus}};
}

export function createSky(scene,glow){const r=rng(843),stars=new Float32Array(4200*3),sizes=new Float32Array(4200),colors=new Float32Array(4200*3);for(let i=0;i<sizes.length;i++){const d=direction(r).multiplyScalar(2600);stars.set([d.x,d.y,d.z],i*3);sizes[i]=r()<.018?1.5+r()*.8:.55+r()*.95;const tint=r();const v=.18+r()*.54;colors.set([v*(tint>.8?.65:1),v*(tint<.2?.74:1),v*(tint<.2?.55:1)],i*3)}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(stars,3));geo.setAttribute('aSize',new T.BufferAttribute(sizes,1));geo.setAttribute('color',new T.BufferAttribute(colors,3));const starMat=new T.ShaderMaterial({vertexShader:'attribute float aSize;attribute vec3 color;varying vec3 c;void main(){c=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=aSize;}',fragmentShader:'varying vec3 c;void main(){float a=pow(max(0.,1.-length(gl_PointCoord-.5)*2.),.65);gl_FragColor=vec4(c,a);}',transparent:true,depthWrite:false,blending:T.AdditiveBlending});const points=new T.Points(geo,starMat);points.frustumCulled=false;scene.add(points);
 const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 p;void main(){vec3 d=normalize(p);float band=exp(-pow(dot(d,normalize(vec3(.33,.86,.37)))*4.,2.));float n=sin(d.x*27.+sin(d.z*18.))*sin(d.y*23.+d.z*13.);float m=.55+.23*n+.12*sin(d.z*67.+d.x*34.);vec3 c=vec3(.002,.003,.008)+band*m*vec3(.008,.012,.021);gl_FragColor=vec4(c,1.);}'});
 const sky=new T.Mesh(sphere(2800,32),skyMat);sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky);
 const sunDir=V(-.72,.45,-.53).normalize(),sun=new T.Group();sun.position.copy(sunDir).multiplyScalar(2200);scene.add(sun);const disk=mesh(sun,sphere(72,40),basic(0xffcf80,{toneMapped:false}));disk.material.color.setRGB(3.2,2.1,1.1);disk.castShadow=disk.receiveShadow=false;sprite(sun,glow,0xffa45a,360,0,0,0,.56);sprite(sun,glow,0xffd69a,220,0,0,0,.9);return {sunDir,update(camera){sky.position.copy(camera.position);points.position.copy(camera.position);sun.position.copy(camera.position).addScaledVector(sunDir,2200)}};
}
function pool(scene,count,kind){const geo=new T.BufferGeometry(),positions=new Float32Array(count*3),sizes=new Float32Array(count),alpha=new Float32Array(count),colors=new Float32Array(count*3),ages=new Float32Array(count);
 for(const [key,val,n] of [['position',positions,3],['aSize',sizes,1],['aAlpha',alpha,1],['aColor',colors,3],['aAge',ages,1]])geo.setAttribute(key,new T.BufferAttribute(val,n).setUsage(T.DynamicDrawUsage));
 const material=new T.ShaderMaterial({uniforms:{height:{value:480},smoke:{value:kind==='smoke'?1:0}},vertexShader:'uniform float height;attribute float aSize,aAlpha,aAge;attribute vec3 aColor;varying float vAlpha,vAge;varying vec3 vColor;void main(){vAlpha=aAlpha;vAge=aAge;vColor=aColor;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(aSize*height*projectionMatrix[1][1]/max(.1,-p.z),1.,112.);}',fragmentShader:'uniform float smoke;varying float vAlpha,vAge;varying vec3 vColor;void main(){vec2 p=(gl_PointCoord-.5)*2.;float a;if(smoke>.5){float n=.15*sin(p.x*11.+p.y*7.+vAge*2.)*sin(p.y*9.-p.x*3.);a=pow(max(0.,1.-length(p)+n),1.7);}else{a=pow(max(0.,1.-length(p)),2.1)+.17*pow(max(0.,1.-abs(p.x)*9.-abs(p.y)),2.);}if(a*vAlpha<.005)discard;gl_FragColor=vec4(vColor,a*vAlpha);}',transparent:true,depthWrite:false,blending:kind==='smoke'?T.NormalBlending:T.AdditiveBlending,toneMapped:false});
 const points=new T.Points(geo,material);points.frustumCulled=false;points.renderOrder=kind==='smoke'?1:4;scene.add(points);const particles=Array.from({length:count},()=>({p:V(),v:V(),life:0,age:1,size:1,growth:0,a:1,c:V()}));let cursor=0;
 function emit(p,v,life,size,growth,a,c){const x=particles[cursor++%count];x.p.copy(p);x.v.copy(v);x.life=life;x.age=0;x.size=size;x.growth=growth;x.a=a;x.c.set(...c)}
 function update(dt,height){material.uniforms.height.value=height*.5;for(let i=0;i<count;i++){const x=particles[i];if(x.age>=x.life){alpha[i]=0;continue}x.age+=dt;x.p.addScaledVector(x.v,dt);const k=clamp(x.age/x.life);positions.set([x.p.x,x.p.y,x.p.z],i*3);sizes[i]=x.size+x.growth*x.age;alpha[i]=x.a*(1-k)**1.4*Math.min(1,x.age/.045+.25);ages[i]=x.age;colors.set([x.c.x,x.c.y,x.c.z],i*3)}for(const a of Object.values(geo.attributes))a.needsUpdate=true}
 return {emit,update};
}
export function createEffects(scene,ship,worlds){const smoke=pool(scene,500,'smoke'),sparks=pool(scene,650,'spark');const r=rng(377),p=V(),v=V(),up=V(),tmp=V();let exhaustCarry=0,dustCarry=0,ambientCarry=0,clock=0;
 function update(dt,state,height){clock+=dt;exhaustCarry+=dt*state.power*(20+state.power*65);while(exhaustCarry>=1){exhaustCarry--;const o=ship.enginePositions[Math.floor(r()*ship.enginePositions.length)];p.copy(o);ship.model.localToWorld(p);up.copy(ship.exhaustDirection||V(0,-1,0)).transformDirection(ship.model.matrixWorld);v.copy(up).multiplyScalar(3+r()*8+state.power*5).addScaledVector(state.velocity,1).add(direction(r).multiplyScalar(r()*1.2));sparks.emit(p,v,.24+r()*.44,.06+r()*.2,.36,.95,[.35+r()*.35,.72,1.4]);if(r()<.15&&state.near){smoke.emit(p,v.multiplyScalar(.32),.75+r()*.55,.23,.55,.18,[.35,.43,.47])}}
  if(state.alt<12&&state.near&&state.liftPower>.015){dustCarry+=dt*state.liftPower*(11+state.liftPower*32)*(1-clamp(state.alt/12));while(dustCarry>=1){dustCarry--;p.copy(state.position).addScaledVector(state.up,-Math.max(1,state.alt-.23));v.copy(direction(r));v.addScaledVector(state.up,-v.dot(state.up)).multiplyScalar(2+r()*4).addScaledVector(state.up,.2+r()*.7);const c=state.near.kind==='ice'?[.59,.66,.68]:state.near.kind==='moss'?[.35,.43,.31]:[.5,.32,.21];smoke.emit(p,v,1.1+r()*1.4,.45+r()*.3,1.4,.42,c)}}else dustCarry=0;
  ambientCarry+=dt*13;while(ambientCarry>=1){ambientCarry--;if(!state.near)break;const w=state.near;const sites=w.vents;if(!sites.length)break;const e=sites[Math.floor(r()*sites.length)];if(e.pos.distanceToSquared(state.position)>95**2)continue;p.copy(e.pos).addScaledVector(direction(r),.2);v.copy(e.up).multiplyScalar(.65+r()*.6).addScaledVector(direction(r),.24);if(e.kind==='smoke')smoke.emit(p,v,4+r()*4,.6,1.15,.42,[.23,.24,.22]);else sparks.emit(p,v,2+r()*3,.16,.08,.56,[.34,.9,.42]);}
  if(state.near&&state.alt<24&&r()<dt*16){p.copy(state.position).addScaledVector(direction(r),3+r()*15);v.copy(state.up).multiplyScalar(.08+r()*.2);sparks.emit(p,v,2+r()*3,.045+r()*.07,0,.37,state.near.kind==='moss'?[.65,1,.48]:[.9,.7,.39])}
  for(const w of worlds)for(const b of w.beacons)b.sprite.material.opacity=.13+.63*Math.pow(.5+.5*Math.sin(clock*2.3+b.phase),8);
  smoke.update(dt,height);sparks.update(dt,height);
 }
 function impact(origin,normal,speed){
  const count=Math.min(56,Math.ceil(speed*3));p.copy(origin).addScaledVector(normal,-.85);
  for(let i=0;i<count;i++){v.copy(direction(r));if(v.dot(normal)<0)v.negate();v.multiplyScalar(1+r()*Math.min(11,speed*.85)).addScaledVector(normal,.4);sparks.emit(p,v,.24+r()*.7,.045+r()*.13,.09,.9,[1.7,.58+r()*.28,.14]);}
  for(let i=0;i<12;i++){v.copy(direction(r));v.addScaledVector(normal,-v.dot(normal)).multiplyScalar(1+r()*speed*.35).addScaledVector(normal,.4+r()*.7);smoke.emit(p,v,1+r()*1.8,.4+r()*.4,.65,.38,[.48,.37,.27]);}
 }
 return {update,impact}

}
