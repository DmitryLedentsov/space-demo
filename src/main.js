import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {V,clamp,mix,smooth,glowTexture,retroGrid} from './util.js?v=4';
import {worlds as defs,createWorld,altitude,surface,relief} from './world.js?v=5';
import {createShip,createSky,createEffects} from './visuals.js?v=5';

import {createAstronaut} from './astronaut.js?v=6';
import {SpaceOptics,LOOKS} from './optics.js?v=6';
import {HULL_CLEARANCE,THRUST,BOOST,approach,gravityAt,atmosphereDrag,resolveContact,integrate} from './physics.js?v=4';

const $=id=>document.getElementById(id);
const scene=new T.Scene();scene.background=new T.Color(0x04070c);
const camera=new T.PerspectiveCamera(63,1,.13,4000);
// Try the browser's default adapter first, then alternative adapter preferences.
function createRenderer(){
 const failures=[];
 for(const preference of ['default','low-power','high-performance']){
  const canvas=document.createElement('canvas');
  let reason='';
  canvas.addEventListener('webglcontextcreationerror',e=>{reason=e.statusMessage||''});
  try{
   const context=canvas.getContext('webgl2',{alpha:false,depth:true,stencil:false,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:false,powerPreference:preference,failIfMajorPerformanceCaveat:false});
   if(!context){failures.push(preference+': '+(reason||'context unavailable'));continue}
   const r=new T.WebGLRenderer({canvas,context,antialias:false,powerPreference:preference,failIfMajorPerformanceCaveat:false});
   console.info('WebGL2 initialized with adapter preference:',preference);
   return r;
  }catch(e){failures.push(preference+': '+(reason||e.message))}
 }
 console.error('WebGL2 adapter attempts:',failures);
 throw new Error('Браузер не предоставил WebGL 2 ни с одним графическим адаптером. Подробности: консоль браузера / chrome://gpu.');
}
const renderer=createRenderer();renderer.setPixelRatio(1);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.13;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.domElement.id='viewport';document.body.prepend(renderer.domElement);
const hdr=renderer.extensions.has('EXT_color_buffer_float');
// Keep the composer color-only. Never clone a sampled depth attachment into its ping-pong buffers.
const composer=new EffectComposer(renderer,new T.WebGLRenderTarget(1,1,{type:hdr?T.HalfFloatType:T.UnsignedByteType}));const basePass=new RenderPass(scene,camera);composer.addPass(basePass);const bloom=new UnrealBloomPass(new T.Vector2(640,360),.25,.42,.86);
const finish=new ShaderPass({uniforms:{tDiffuse:{value:null},resolution:{value:new T.Vector2()},retro:{value:1}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform sampler2D tDiffuse;uniform vec2 resolution;uniform float retro;varying vec2 vUv;void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;vec2 p=vUv-.5;float v=1.-.24*smoothstep(.22,.74,length(p*vec2(1.,.85)));vec2 px=floor(gl_FragCoord.xy);vec2 p0=mod(px,2.);vec2 p1=mod(floor(px*.5),2.);float b0=2.*p0.x+3.*p0.y-4.*p0.x*p0.y;float b1=2.*p1.x+3.*p1.y-4.*p1.x*p1.y;float d=(4.*b0+b1+.5)/16.;c*=v;c=floor(clamp(c,0.,1.)*31.+d)/31.;gl_FragColor=vec4(c,1.);}'});
const glow=glowTexture();const sky=createSky(scene,glow);
const hemi=new T.HemisphereLight(0x9caac2,0x514b44,1.06);scene.add(hemi);
const sun=new T.DirectionalLight(0xffdfaf,2.7);sun.castShadow=true;sun.shadow.mapSize.set(512,512);Object.assign(sun.shadow.camera,{left:-46,right:46,top:46,bottom:-46,near:1,far:240});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.14;sun.shadow.bias=-.00015;sun.shadow.radius=2;scene.add(sun,sun.target);
const worlds=defs.map(d=>createWorld(scene,d,glow));const ship=createShip(scene,glow),fx=createEffects(scene,ship,worlds);
const astronaut=createAstronaut(scene);
const optics=new SpaceOptics(renderer,scene,camera,worlds,sky.sunDir);optics.enabled=false;composer.addPass(optics);bloom.enabled=hdr;composer.addPass(bloom);composer.addPass(new OutputPass());composer.addPass(finish);
let lookIndex=0,cameraMode=0,renderCheck=true,shaderFailed=false,directFallback=false;
const localFog=new T.FogExp2(0x141b1d,0);scene.fog=localFog;
// Shader errors must not silently turn the entire game black.
renderer.debug.onShaderError=(gl,program,vertex,fragment)=>{shaderFailed=true;console.error('Space shader error',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment));};
const position=V(),velocity=V(),heading=V(0,0,-1),up=V(0,1,0),right=V(1,0,0);
const astronautPos=V(),astronautVel=V(),astronautHeading=V(0,0,-1),astronautUp=V(0,1,0);
let active=worlds[0],power=0,engineForce=0,nav=null,zoom=1,viewYaw=0,viewPitch=0,quality=1,clock=0,initialized=false;
let eva=false,landed=true,impact=0,lastImpact=-10,pitchAngle=0,rollAngle=0,turnRate=0,jumpHeld=false,navStage='lift';
const keys=new Set();const pressed=(...codes)=>codes.some(k=>keys.has(k));const keyAxis=(a,b)=>Number(pressed(...a))-Number(pressed(...b));
const controls=['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','Space','ControlLeft','ControlRight','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyF'];
function setNav(i){const target=worlds[i];if(!target)return;if(eva){toast('Сначала вернитесь к кораблю');return}nav={target,stage:'lift'};navStage=active&&active!==target?'lift':'transfer';if(active===target)navStage='approach';toast('Автокурс: '+target.name)}
function toast(t){$('notice').textContent=t;$('notice').classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('notice').classList.remove('visible'),2700)}
let hud=true;
function reset(){
 active=worlds[0];const w=active;
 const site=w.sites[0].normal,axis=V(1,0,0);tangent(axis,site);
 let n=site.clone().addScaledVector(axis,-.26).normalize();
 for(let i=0;i<30;i++){const candidate=site.clone().addScaledVector(axis,-.24-.035*i).normalize();const p=surface(w,candidate,HULL_CLEARANCE);if(relief(w,candidate)>w.sea+.1&&!w.obstacles.some(o=>o.pos.distanceTo(p)<o.radius+4)){n=candidate;break}}
 position.copy(surface(w,n,HULL_CLEARANCE+.04));up.copy(n);heading.copy(site).addScaledVector(up,-site.dot(up));tangent(heading,up);velocity.set(0,0,0);right.crossVectors(heading,up).normalize();basis.makeBasis(right,up,back.copy(heading).negate());ship.root.quaternion.setFromRotationMatrix(basis);ship.root.position.copy(position);
 power=engineForce=turnRate=pitchAngle=rollAngle=0;nav=null;landed=true;impact=0;eva=false;astronaut.root.visible=false;astronaut.setFlashlight(false);astronautVel.set(0,0,0);initialized=false;viewYaw=viewPitch=0;lastImpact=-10;ship.update(0,0,0);
 toast('Возвращение к узлу 04');
}
function resize(){const w=innerWidth,h=innerHeight;const target=quality===1?420:280;const d=Math.min(1,target/Math.max(1,h));renderer.setPixelRatio(d);renderer.setSize(w,h);composer.setPixelRatio(d);composer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();finish.uniforms.resolution.value.set(w*d,h*d);retroGrid.value.set(w*d*.5,h*d*.5);renderCheck=true}
function setLook(i){lookIndex=i;optics.look=LOOKS[i];optics.enabled=i!==0;basePass.enabled=!optics.enabled;bloom.strength=optics.look.bloom;directFallback=false;renderCheck=true;shaderFailed=false;$('look').textContent='V / '+optics.look.name;}
function cycleLook(){setLook((lookIndex+1)%LOOKS.length);toast(optics.look.name)}
function cycleCamera(){cameraMode=(cameraMode+1)%2;$('camera-mode').textContent=cameraMode?'C / ОБЗОР':'C / СЛЕДОВАНИЕ';toast(cameraMode?'Камера: обзор':'Камера: следование')}
function toggleTorch(){if(!eva){toast('Фонарь доступен в скафандре');return}astronaut.setFlashlight(!astronaut.flashlight);$('torch').textContent=astronaut.flashlight?'L / ФОНАРЬ ВКЛ':'L / ФОНАРЬ ВЫКЛ';toast(astronaut.flashlight?'Фонарь включён':'Фонарь выключен')}
function qualityToggle(){quality=quality===1?.7:1;sun.shadow.mapSize.set(quality===1?512:256,quality===1?512:256);sun.shadow.map?.dispose();sun.shadow.map=null;resize();toast(quality===1?'PSX / 420p':'PSX / 280p')}
addEventListener('keydown',e=>{if(controls.includes(e.code))e.preventDefault();keys.add(e.code);if(e.repeat)return;if(/^Digit[123]$/.test(e.code))setNav(Number(e.code.slice(-1))-1);if(e.code==='Escape')nav=null;if(e.code==='KeyF')toggleEva();if(e.code==='KeyR')reset();if(e.code==='KeyH'){hud=!hud;document.body.classList.toggle('hide-hud',!hud)}if(e.code==='KeyG')qualityToggle();if(e.code==='KeyV')cycleLook();if(e.code==='KeyC')cycleCamera();if(e.code==='KeyL')toggleTorch();if(e.code==='KeyM')audio.toggle()});
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear());addEventListener('resize',resize);
let dragging=false,lx=0,ly=0;renderer.domElement.addEventListener('pointerdown',e=>{dragging=true;lx=e.clientX;ly=e.clientY;renderer.domElement.setPointerCapture(e.pointerId)});
renderer.domElement.addEventListener('pointermove',e=>{if(!dragging)return;viewYaw=clamp(viewYaw-(e.clientX-lx)*.005,-Math.PI,Math.PI);viewPitch=clamp(viewPitch+(e.clientY-ly)*.004,-.55,.7);lx=e.clientX;ly=e.clientY});
for(const event of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(event,()=>dragging=false);
renderer.domElement.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.001),.67,2.4)},{passive:false});
for(const b of document.querySelectorAll('[data-key]')){const k=b.dataset.key;const release=()=>keys.delete(k);b.addEventListener('pointerdown',e=>{e.preventDefault();keys.add(k);b.setPointerCapture(e.pointerId)});for(const n of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(n,release)}
for(const b of document.querySelectorAll('[data-world]'))b.addEventListener('click',()=>setNav(+b.dataset.world));
$('sound').addEventListener('click',()=>audio.toggle());$('graphics').addEventListener('click',qualityToggle);$('eva').addEventListener('click',toggleEva);$('look').addEventListener('click',cycleLook);$('camera-mode').addEventListener('click',cycleCamera);$('torch').addEventListener('click',toggleTorch);
const tmp=V(),radial=V(),desired=V(),targetPos=V(),quat=new T.Quaternion(),basis=new T.Matrix4(),back=V(),cameraTarget=V(),cameraLook=V(),lookSmooth=V(),camUp=V(),flightForward=V();
const gravity=V(),acceleration=V(),thrustAxis=V(),modelUp=V(),modelForward=V(),modelRight=V(),targetQuat=new T.Quaternion(),scratch=V(),desiredVelocity=V(),pilotForce=V();
function nearest(p){let best=null,h=Infinity;for(const w of worlds){const a=altitude(w,p);if(a<h){h=a;best=w}}return {world:best,alt:h}}
function tangent(v,n){v.addScaledVector(n,-v.dot(n));if(v.lengthSq()<1e-6){v.set(0,0,1).addScaledVector(n,-n.z);if(v.lengthSq()<1e-6)v.set(1,0,0).addScaledVector(n,-n.x)}return v.normalize()}
function transport(oldUp,forward,next,dt){const dest=next.clone();quat.setFromUnitVectors(oldUp,dest);const q=new T.Quaternion().identity().slerp(quat,1-Math.exp(-dt*3));oldUp.applyQuaternion(q).normalize();forward.applyQuaternion(q);tangent(forward,oldUp)}
function orient(axis,dt){modelUp.copy(axis).normalize();if(modelUp.lengthSq()<.5)modelUp.copy(up);modelForward.copy(heading);tangent(modelForward,modelUp);modelRight.crossVectors(modelForward,modelUp).normalize();basis.makeBasis(modelRight,modelUp,back.copy(modelForward).negate());targetQuat.setFromRotationMatrix(basis);ship.root.quaternion.slerp(targetQuat,1-Math.exp(-dt*1.9));thrustAxis.set(0,1,0).applyQuaternion(ship.root.quaternion)}
function hullContact(w,dt){let hit=false;radial.copy(position).sub(w.center).normalize();const h=altitude(w,position),tilt=Math.abs(thrustAxis.dot(radial)),clear=HULL_CLEARANCE+(.55*(1-tilt));
 if(h<=clear+.025){hit=true;if(h<clear)position.addScaledVector(radial,clear-h);const result=resolveContact(velocity,radial,dt);if(result.hard&&clock-lastImpact>.8){impact=result.impact;lastImpact=clock;toast('УДАР О ПОВЕРХНОСТЬ · '+impact.toFixed(1)+' м/с');fx.impact?.(position,radial,impact)}}
 // Approximate solid industrial props with capped radial cylinders. Side contacts push sideways.
 for(const o of w.obstacles){const off=scratch.copy(position).sub(o.pos),v=off.dot(o.normal);off.addScaledVector(o.normal,-v);const d=off.length(),r=o.radius+1.25,top=o.height+HULL_CLEARANCE;
  if(d>=r||v<-.6||v>top)continue;
  const n=d>1e-5?off.divideScalar(d):tangent(off.set(1,0,0),o.normal);
  if(top-v<r-d&&v>o.height-.35){position.addScaledVector(o.normal,top-v);const result=resolveContact(velocity,o.normal,dt);if(result.hard&&clock-lastImpact>.8){impact=result.impact;lastImpact=clock;toast('УДАР О ПОСТРОЙКУ');fx.impact?.(position,o.normal,impact)}}
  else {position.addScaledVector(n,r-d);const result=resolveContact(velocity,n,dt);if(result.hard&&clock-lastImpact>.8){impact=result.impact;lastImpact=clock;toast('СТОЛКНОВЕНИЕ');fx.impact?.(position,n,impact)}}
 }
 return hit;
}
function autopilot(dt,near){const target=nav.target,dist=position.distanceTo(target.center),h=altitude(target,position),n=targetPos.copy(target.center).sub(position).normalize();
 if(navStage==='lift'&&near.world!==target&&near.alt<60){nav.stage='lift';desiredVelocity.copy(position).sub(near.world.center).normalize().multiplyScalar(15);}
 else {
  if(navStage==='lift')navStage='transfer';
  if(h<42)navStage='approach';
  if(navStage==='approach'){
   nav.stage='approach';const speed=clamp((h-HULL_CLEARANCE)*.30,.65,9);desiredVelocity.copy(n).multiplyScalar(speed);
   if(h<2.1&&velocity.length()<1.5&&landed){nav=null;return pilotForce.set(0,0,0)}
  }else{
   nav.stage='transfer';const speed=Math.min(25,Math.sqrt(Math.max(0,2*2.7*(h-12))));
   desiredVelocity.copy(n).multiplyScalar(speed);
   for(const w of worlds){if(w===target)continue;const away=position.clone().sub(w.center),d=away.length();if(d<w.radius+58){away.normalize();const inward=desiredVelocity.dot(away);if(inward<0)desiredVelocity.addScaledVector(away,-inward);desiredVelocity.addScaledVector(away,Math.max(0,(w.radius+58-d)*.25));}}
  }
 }
 pilotForce.copy(desiredVelocity).sub(velocity).multiplyScalar(navStage==='approach'?1.5:.65).sub(gravity);if(pilotForce.length()>BOOST)pilotForce.setLength(BOOST);return pilotForce
}
function toggleEva(){
 if(eva){
  const n=nearest(position);if(astronautPos.distanceTo(position)>3.6){toast('Подойдите к гравицапе');return}
  if(!landed||velocity.length()>1.5){toast('Корабль ещё не остановился');return}
  eva=false;astronaut.root.visible=false;initialized=false;viewYaw=viewPitch=0;toast('На борту');return;
 }
 const n=nearest(position);if(!landed||n.alt>2.7||velocity.length()>1.25||engineForce>.5){toast('Для выхода полностью остановитесь на поверхности');return}
 const w=n.world;const base=position.clone().sub(w.center).normalize();const side=right.clone();tangent(side,base);
 let spawn=null;for(const sign of [1,-1]){const d=base.clone().addScaledVector(side,sign*2.65/w.radius).normalize(),p=surface(w,d,.05);if(!w.obstacles.some(o=>o.pos.distanceTo(p)<o.radius+.65)){spawn=p;break}}
 if(!spawn){toast('Люк заблокирован');return}
 astronautPos.copy(spawn);astronautUp.copy(spawn).sub(w.center).normalize();astronautHeading.copy(heading);tangent(astronautHeading,astronautUp);astronautVel.set(0,0,0);jumpHeld=pressed('Space');eva=true;nav=null;astronaut.root.visible=true;initialized=false;viewYaw=viewPitch=0;toast('Выход на поверхность');
}
function walk(dt,f,turn,side,boost){
 const w=nearest(astronautPos).world,n=astronautPos.clone().sub(w.center).normalize();
 transport(astronautUp,astronautHeading,n,dt);astronautHeading.applyAxisAngle(astronautUp,turn*dt*1.9);tangent(astronautHeading,n);
 const ar=V().crossVectors(astronautHeading,n).normalize(),h=altitude(w,astronautPos),ground=h<.12&&astronautVel.dot(n)<.6;
 const speed=boost?3.7:2.05;desired.copy(astronautHeading).multiplyScalar(f*speed).addScaledVector(ar,side*speed*.8);if(desired.length()>speed)desired.setLength(speed);
 if(ground){const vertical=astronautVel.dot(n);astronautVel.addScaledVector(n,-vertical).lerp(desired,1-Math.exp(-dt*9));if(pressed('Space')&&!jumpHeld)astronautVel.addScaledVector(n,2.9)}else{astronautVel.addScaledVector(desired,dt*.35)}
 jumpHeld=pressed('Space');gravityAt(worlds,astronautPos,acceleration);integrate(astronautPos,astronautVel,acceleration,dt);
 n.copy(astronautPos).sub(w.center).normalize();const a=altitude(w,astronautPos);if(a<.05){astronautPos.addScaledVector(n,.05-a);const vn=astronautVel.dot(n);if(vn<0)astronautVel.addScaledVector(n,-vn)}
 for(const o of w.obstacles){const d=V().copy(astronautPos).sub(o.pos),v=d.dot(o.normal);d.addScaledVector(o.normal,-v);const l=d.length();if(v>-.6&&v<o.height&&l<o.radius+.33){if(l>1e-5)d.divideScalar(l);else tangent(d.set(1,0,0),o.normal);astronautPos.addScaledVector(d,o.radius+.33-l);const vn=astronautVel.dot(d);if(vn<0)astronautVel.addScaledVector(d,-vn)}}
 // The parked craft is also a solid object for the walker.
 const offset=V().copy(astronautPos).sub(position);offset.addScaledVector(n,-offset.dot(n));const l=offset.length();if(l<1.8&&Math.abs(astronautPos.clone().sub(position).dot(n))<2.5){if(l>1e-5)offset.divideScalar(l);else offset.copy(ar);astronautPos.addScaledVector(offset,1.8-l)}
 tangent(astronautHeading,n);astronautUp.copy(n);ar.crossVectors(astronautHeading,n).normalize();basis.makeBasis(ar,n,back.copy(astronautHeading).negate());astronaut.root.quaternion.setFromRotationMatrix(basis);astronaut.root.position.copy(astronautPos);astronaut.update(dt,ground?astronautVel.length():0);
}
function step(dt){
 const near=nearest(position);active=near.alt<40?near.world:null;
 const f=keyAxis(['KeyW','ArrowUp'],['KeyS','ArrowDown']),turn=keyAxis(['KeyA','ArrowLeft'],['KeyD','ArrowRight']),side=keyAxis(['KeyE'],['KeyQ']),boost=pressed('ShiftLeft','ShiftRight'),fire=pressed('Space'),brake=pressed('ControlLeft','ControlRight');
 if(active){radial.copy(position).sub(active.center).normalize();transport(up,heading,radial,dt)}
 gravityAt(worlds,position,gravity);
 let requested=0;desired.copy(up);
 if(!eva){
  if(nav&&(f||turn||side||fire||brake))nav=null;
  if(nav){const force=autopilot(dt,near);if(force.lengthSq()>.001){desired.copy(force).normalize();requested=force.length();const course=V().copy(desiredVelocity);if(course.lengthSq()>.05){tangent(course,up);heading.lerp(course,1-Math.exp(-dt*.8));tangent(heading,up)}}else if(!nav)toast('Посадка завершена')}
  else {
   turnRate=approach(turnRate,turn*.85,dt,.35);heading.applyAxisAngle(up,turnRate*dt);tangent(heading,up);right.crossVectors(heading,up).normalize();
   if(active){pitchAngle=approach(pitchAngle,f*.83,dt,.55);rollAngle=approach(rollAngle,side*.73,dt,.55)}
   else{pitchAngle=(pitchAngle+f*dt*.8)%(Math.PI*2);rollAngle=(rollAngle+side*dt*.65)%(Math.PI*2)}
   desired.copy(up).applyAxisAngle(right,-pitchAngle).applyAxisAngle(heading,rollAngle).normalize();
   if(fire)requested=boost?BOOST:THRUST;
   if(brake&&velocity.length()>.8){desired.copy(velocity).normalize().negate();requested=THRUST;}
  }
 }
 if(eva||landed&&requested===0){desired.copy(up);pitchAngle=approach(pitchAngle,0,dt,.6);rollAngle=approach(rollAngle,0,dt,.6)}
 orient(desired,dt);
 // Do not accelerate while thrust is still pointing the wrong way during retrograde/autopilot maneuvers.
 if((nav||brake)&&requested>0)requested*=clamp((desired.dot(thrustAxis)-.25)/.75);
 engineForce=approach(engineForce,requested,dt,requested>engineForce?.65:.38);if(engineForce<.01&&requested===0)engineForce=0;
 acceleration.copy(gravity).addScaledVector(thrustAxis,engineForce);const drag=atmosphereDrag(near.alt,velocity.length());acceleration.addScaledVector(velocity,-drag);
 integrate(position,velocity,acceleration,dt);
 let contact=false;for(const w of worlds){if(position.distanceToSquared(w.center)<(w.radius+25)**2)contact=hullContact(w,dt)||contact}
 landed=contact&&velocity.length()<1.3;
 if(landed&&engineForce<.08&&velocity.length()<.10)velocity.set(0,0,0);
 const after=nearest(position);active=after.alt<40?after.world:null;
 ship.root.position.copy(position);power=clamp(engineForce/THRUST);ship.update(dt,power,0);
 if(eva)walk(dt,f,turn,side,boost);
 return {near:after.alt<32?after.world:null,alt:after.alt,position,up:after.world?position.clone().sub(after.world.center).normalize():up,velocity,power,landed};
}
function updateCamera(dt,state){
 const focus=eva?astronautPos:position,forward=eva?astronautHeading:heading,vertical=eva?astronautUp:up;
 const high=active?smooth(12,40,state.alt):1;const overview=cameraMode===1;const distance=(eva?(overview?8.2:5.8):overview?mix(19,28,high):active?mix(12,19,high):19)*zoom;
 const fov=mix(camera.fov,overview?46:63,1-Math.exp(-dt*5));if(Math.abs(fov-camera.fov)>.01){camera.fov=fov;camera.updateProjectionMatrix();}
 flightForward.copy(forward).applyAxisAngle(vertical,viewYaw);const rr=V().crossVectors(flightForward,vertical).normalize();flightForward.applyAxisAngle(rr,viewPitch);
 cameraTarget.copy(focus).addScaledVector(flightForward,-distance).addScaledVector(vertical,(eva?(overview?7.2:3.0):overview?mix(17,21,high):active?mix(7.5,11,high):7.5)*zoom);
 for(const w of worlds){const a=altitude(w,cameraTarget);if(a<1.4)cameraTarget.addScaledVector(tmp.copy(cameraTarget).sub(w.center).normalize(),1.4-a)}
 cameraLook.copy(focus).addScaledVector(flightForward,overview?(eva?.5:2):eva?1.7:active?5.5:7).addScaledVector(vertical,eva?1.0:-1.3);
 const k=1-Math.exp(-dt*4.8);if(!initialized){camera.position.copy(cameraTarget);lookSmooth.copy(cameraLook);camUp.copy(vertical);initialized=true}else{camera.position.lerp(cameraTarget,k);lookSmooth.lerp(cameraLook,k);camUp.lerp(vertical,1-Math.exp(-dt*4)).normalize()}
 if(camUp.lengthSq()<.5)camUp.copy(vertical);for(const w of worlds){const h=altitude(w,camera.position);if(h<1.4)camera.position.addScaledVector(tmp.copy(camera.position).sub(w.center).normalize(),1.4-h)}camera.up.copy(camUp);camera.lookAt(lookSmooth);sky.update(camera);optics.setFocus(eva?astronautPos.clone().addScaledVector(astronautUp,1.05):position,dt);
}
function lightWorld(state){const focus=eva?astronautPos:position,near=nearest(focus);sun.position.copy(focus).addScaledVector(sky.sunDir,110);sun.target.position.copy(focus);sun.target.updateMatrixWorld();for(const w of worlds){const close=near.world===w&&near.alt<42;w.props.traverse(o=>{if(o.isInstancedMesh){o.castShadow=close;o.receiveShadow=close}});w.terrain.receiveShadow=close;w.terrain.castShadow=close;w.water.receiveShadow=close}hemi.intensity=active||eva?1.12:.85;
 // A conservative geometry-only haze in standard PSX, never a full-screen overlay.
 const camNear=nearest(camera.position),w=camNear.world;
 localFog.density=optics.enabled&&!directFallback?0:.012*(1-smooth(5,24,camNear.alt));localFog.color.setHex(0x10151c).lerp(new T.Color(w.sky),.15);}
function updateHud(state){const focus=eva?astronautPos:position,near=nearest(focus),zone=near.alt<40?near.world:null;
 $('zone').textContent=zone?zone.name:'МЕЖПЛАНЕТНОЕ ПРОСТРАНСТВО';$('caption').textContent=zone?zone.caption:'Система 09 / внешняя связь отсутствует';
 $('height').textContent=Math.max(0,near.alt).toFixed(1)+' м';$('speed').textContent=(eva?astronautVel.length():velocity.length()).toFixed(1)+' м/с';
 $('mode').textContent=eva?'ВНЕ КОРАБЛЯ':nav?('АВТОКУРС / '+nav.target.name):landed?'НА ПОВЕРХНОСТИ':engineForce>.1?'РЕАКТИВНАЯ ТЯГА':'БАЛЛИСТИЧЕСКИЙ ПОЛЁТ';
 $('signal').textContent=eva?'КОРАБЛЬ · '+astronautPos.distanceTo(position).toFixed(1)+' м':nav?'КУРС '+nav.target.name:'СВЯЗЬ ПОТЕРЯНА';$('eva').textContent=eva?'F / НА БОРТ':'F / ВЫЙТИ';$('torch').disabled=!eva;$('torch').textContent=eva&&astronaut.flashlight?'L / ФОНАРЬ ВКЛ':'L / ФОНАРЬ ВЫКЛ';
 for(const el of document.querySelectorAll('[data-world]')){const w=worlds[+el.dataset.world];el.classList.toggle('current',zone===w);el.classList.toggle('target',nav?.target===w);el.querySelector('small').textContent=zone===w?'В ЗОНЕ':Math.max(0,Math.round(altitude(w,focus)))+' м'}$('power').style.width=Math.round(power*100)+'%';
 $('eva-hint').textContent=eva?'W/S — ход · A/D — поворот · Q/E — боком · SPACE — прыжок':landed?'F — выйти из гравицапы':'Без тяги корабль падает. CTRL — реактивное торможение.';
}
function createAudio(){let ctx,master,osc,osc2,wind,filter,enabled=false;function toggle(){try{if(!ctx){ctx=new AudioContext();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);osc=ctx.createOscillator();osc.type='triangle';osc.frequency.value=43;osc2=ctx.createOscillator();osc2.type='sine';osc2.frequency.value=57;const g=ctx.createGain();g.gain.value=.18;osc.connect(g);osc2.connect(g);g.connect(master);osc.start();osc2.start();const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),data=buffer.getChannelData(0);let last=0;for(let i=0;i<data.length;i++){last=(last+.03*(Math.random()*2-1))/1.03;data[i]=last*5}wind=ctx.createBufferSource();wind.buffer=buffer;wind.loop=true;filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=170;const wg=ctx.createGain();wg.gain.value=.35;wind.connect(filter);filter.connect(wg);wg.connect(master);wind.start()}enabled=!enabled;ctx.resume();master.gain.setTargetAtTime(enabled?.22:0,ctx.currentTime,.25);$('sound').textContent=enabled?'ЗВУК: ВКЛ':'ЗВУК: ВЫКЛ';}catch{toast('Аудио недоступно')}}function update(p,near){if(!enabled||!ctx)return;osc.frequency.setTargetAtTime(38+p*27,ctx.currentTime,.12);osc2.frequency.setTargetAtTime(51+p*39,ctx.currentTime,.12);filter.frequency.setTargetAtTime((near?150:70)+p*230,ctx.currentTime,.15)}return {toggle,update}}
const audio=createAudio();reset();resize();let prev=performance.now(),carry=0,hudClock=0,lastState;
function darkFrame(){const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;if(gl.isContextLost())return false;const pixel=new Uint8Array(4);for(let y of [.12,.29,.46,.63,.80,.94])for(let x of [.13,.31,.5,.69,.87]){gl.readPixels(Math.floor(x*(w-1)),Math.floor(y*(h-1)),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);if(Math.max(pixel[0],pixel[1],pixel[2])>3)return false;}return true;}
function renderFrame(){
 if(directFallback){renderer.setRenderTarget(null);renderer.render(scene,camera);return;}
 try{composer.render();if(renderCheck||shaderFailed){const bad=shaderFailed||darkFrame();renderCheck=false;if(bad)throw new Error('Post-processing output is black or a shader failed');}}
 catch(error){console.warn('Recovering from post-process failure',error);renderer.setRenderTarget(null);if(optics.enabled){setLook(0);localFog.density=.007;try{composer.render();if(!shaderFailed&&!darkFrame()){renderCheck=false;toast('Оптика недоступна · базовый PSX');return;}}catch(e){console.warn(e)}}directFallback=true;optics.enabled=false;basePass.enabled=true;localFog.density=.007;renderer.setRenderTarget(null);renderer.render(scene,camera);toast('Резервный рендер · постобработка отключена');}
}
function animate(now){requestAnimationFrame(animate);const dt=clamp((now-prev)/1000,0,.06);prev=now;clock+=dt;carry+=dt;while(carry>=1/60){lastState=step(1/60);carry-=1/60}if(!lastState)lastState=step(1/60);updateCamera(dt,lastState);lightWorld(lastState);fx.update(dt,lastState,renderer.domElement.height);audio.update(power,!!active);hudClock+=dt;if(hudClock>.12){updateHud(lastState);hudClock=0}renderFrame()}
$('loading').classList.add('done');requestAnimationFrame(animate);
window.__spaceDemo={worlds,ship,getState:()=>({position:position.toArray(),velocity:velocity.toArray(),active:active?.name??null,altitude:nearest(position).alt,landed,eva,astronaut:astronautPos.toArray(),engineForce,impact,nav:nav?.target.name??null,look:optics.look.name,cameraMode,flashlight:eva&&astronaut.flashlight,astronautAsset:astronaut.assetStatus,renderFallback:directFallback,drawCalls:renderer.info.render.calls}),setNav,reset,toggleEva,cycleLook,cycleCamera,toggleTorch};
