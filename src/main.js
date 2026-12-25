import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {V,clamp,mix,smooth,glowTexture,retroGrid} from './util.js?v=4';
import {worlds as defs,createWorld,altitude,surface,relief} from './world.js?v=10';
import {createShip,createSky,createEffects} from './visuals.js?v=11';

import {createAstronaut} from './astronaut.js?v=8';
import {SpaceOptics,LOOKS} from './optics.js?v=8';
import {HULL_CLEARANCE,THRUST,BOOST,approach,gravityAt,atmosphereDrag,resolveContact,integrate,updateAngularRate,integrateAttitude,hullSupport} from './physics.js?v=7';

import {FLIGHT,PILOT,pilotIntent,pilotForce,smoothPilotForce,damageSystems,shipExtent} from './flight.js?v=14';
import {createCombat} from './combat.js?v=11';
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
let active=worlds[0],power=0,engineForce=0,nav=null,zoom=1,viewYaw=0,viewPitch=0,quality=1,clock=0;
let eva=false,landed=true,impact=0,lastImpact=-10,jumpHeld=false,stabilize=true;
let liftPower=0,shooting=false,freeLook=false,commandPower=0,manualBank=0,viewRollRate=0,cameraBoom=0,bodyTurnRate=0;
const health={hull:100,engine:1,assist:1,lift:1},previousPosition=V(),flightUp=V(0,1,0),flightHeading=V(0,0,-1),flightRight=V(1,0,0),landingUp=V(),landingHeading=V(),landingRight=V(),landingTarget=new T.Quaternion(),flightDesired=V(),moveForward=V(),moveRight=V(),moveUp=V(),freeForward=V(),freeUp=V(),aimForward=V(),aimRight=V(),aimUp=V(),bankQ=new T.Quaternion();
const viewQ=new T.Quaternion(),viewGoal=new T.Quaternion(),viewDelta=new T.Quaternion(),viewAxis=V(),viewRate=V(),groundQ=new T.Quaternion(),moveQ=new T.Quaternion(),bodyGoal=new T.Quaternion(),pilotThrust=V(),renderPosition=V();
const combat=createCombat(scene,glow,worlds,altitude,fx,toast);const playerState={id:'player',position,previous:previousPosition,velocity,forward:heading,right,health,landed:true,eva:false};
const evaOrbitUp=V(0,1,0),evaOrbitForward=V(0,0,-1),evaMoveForward=V(),evaMoveRight=V(),evaMove=V(),evaFacing=V(),evaCross=V(),footSample=V(),evaRight=V();
const evaTransport=new T.Quaternion();let flightView=null,evaLandingSpeed=0;
const angularRate=V(),rotationInput=V(),orbitUp=V(0,1,0),orbitForward=V(0,0,-1),orbitRight=V(1,0,0),orbitRay=V(),orbitOffset=V(),cameraFocus=V(),cameraSample=V(),localNormal=V(),inverseAttitude=new T.Quaternion();
const keys=new Set();const pressed=(...codes)=>codes.some(k=>keys.has(k));const keyAxis=(a,b)=>Number(pressed(...a))-Number(pressed(...b));
const controls=['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','Space','ControlLeft','ControlRight','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyF','KeyX','KeyT'];
function setNav(i){const target=worlds[i];if(!target)return;nav=nav?.target===target?null:{target};toast(nav?'Цель: '+target.name+' · ручной полёт':'Цель снята')}
function toggleStabilize(){stabilize=!stabilize;$('sas').textContent=stabilize?'T / ASSIST ВКЛ':'T / ASSIST ВЫКЛ';toast(stabilize?'Flight Assist: включён':'Flight Assist: свободный дрейф')}
function startCombat(){if(eva){toast('Сначала вернитесь на борт');return}combat.start(playerState,nearest(position))}
function toast(t){$('notice').textContent=t;$('notice').classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('notice').classList.remove('visible'),2700)}
let hud=true;
function reset(){
 active=worlds[0];const w=active;
 const site=w.sites[0].normal,axis=V(1,0,0);tangent(axis,site);
 let n=site.clone().addScaledVector(axis,-.26).normalize();
 for(let i=0;i<30;i++){const candidate=site.clone().addScaledVector(axis,-.24-.035*i).normalize();const p=surface(w,candidate,HULL_CLEARANCE);if(relief(w,candidate)>w.sea+.1&&!w.obstacles.some(o=>o.pos.distanceTo(p)<o.radius+4)){n=candidate;break}}
 position.copy(surface(w,n,1.36));up.copy(n);heading.copy(site).addScaledVector(up,-site.dot(up));tangent(heading,up);velocity.set(0,0,0);right.crossVectors(heading,up).normalize();basis.makeBasis(right,up,back.copy(heading).negate());ship.root.quaternion.setFromRotationMatrix(basis);ship.root.position.copy(position);updateBodyAxes();
 power=engineForce=liftPower=commandPower=manualBank=0;shooting=false;freeLook=false;dragging=false;Object.assign(health,{hull:100,engine:1,assist:1,lift:1});combat.clear();previousPosition.copy(position);angularRate.set(0,0,0);orbitUp.copy(up);orbitForward.copy(heading);viewQ.copy(ship.root.quaternion);viewGoal.copy(viewQ);bodyGoal.copy(viewQ);pilotThrust.set(0,0,0);viewRollRate=bodyTurnRate=cameraBoom=0;renderPosition.copy(position);flightView=null;evaLandingSpeed=0;nav=null;landed=true;impact=0;eva=false;astronaut.root.visible=false;astronaut.setFlashlight(false);astronautVel.set(0,0,0);viewYaw=viewPitch=0;lastImpact=-10;ship.update(0,0,0);
 toast('Возвращение к узлу 04');
}
function resize(){const w=innerWidth,h=innerHeight;const target=quality===1?420:280;const d=Math.min(1,target/Math.max(1,h));renderer.setPixelRatio(d);renderer.setSize(w,h);composer.setPixelRatio(d);composer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();finish.uniforms.resolution.value.set(w*d,h*d);retroGrid.value.set(w*d*.5,h*d*.5);renderCheck=true}
function setLook(i){lookIndex=i;optics.look=LOOKS[i];optics.enabled=i!==0;basePass.enabled=!optics.enabled;bloom.strength=optics.look.bloom;directFallback=false;renderCheck=true;shaderFailed=false;$('look').textContent='V / '+optics.look.name;}
function cycleLook(){setLook((lookIndex+1)%LOOKS.length);toast(optics.look.name)}
function cycleCamera(){cameraMode=(cameraMode+1)%2;$('camera-mode').textContent=cameraMode?'C / ОБЗОР':'C / ОРБИТА';toast(cameraMode?'Камера: обзор':'Камера: свободная орбита')}
function toggleTorch(){if(!eva){toast('Фонарь доступен в скафандре');return}astronaut.setFlashlight(!astronaut.flashlight);$('torch').textContent=astronaut.flashlight?'L / ФОНАРЬ ВКЛ':'L / ФОНАРЬ ВЫКЛ';toast(astronaut.flashlight?'Фонарь включён':'Фонарь выключен')}
function qualityToggle(){quality=quality===1?.7:1;sun.shadow.mapSize.set(quality===1?512:256,quality===1?512:256);sun.shadow.map?.dispose();sun.shadow.map=null;resize();toast(quality===1?'PSX / 420p':'PSX / 280p')}
addEventListener('keydown',e=>{if(controls.includes(e.code))e.preventDefault();keys.add(e.code);if(e.repeat)return;if(/^Digit[123]$/.test(e.code))setNav(Number(e.code.slice(-1))-1);if(e.code==='Escape'){nav=null;if(document.pointerLockElement===renderer.domElement)document.exitPointerLock?.();}if(e.code==='KeyF')toggleEva();if(e.code==='KeyR')reset();if(e.code==='KeyH'){hud=!hud;document.body.classList.toggle('hide-hud',!hud)}if(e.code==='KeyG')qualityToggle();if(e.code==='KeyV')cycleLook();if(e.code==='KeyC')cycleCamera();if(e.code==='KeyL')toggleTorch();if(e.code==='KeyT')toggleStabilize();if(e.code==='KeyJ')startCombat();if(e.code==='KeyM')audio.toggle()});
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>{keys.clear();shooting=false;freeLook=false;dragging=false});addEventListener('resize',resize);
let dragging=false,lx=0,ly=0,lockRequested=false,lockUnavailable=false;
const canvas=renderer.domElement;
function rotateView(dx,dy){
 if(eva){viewYaw=(viewYaw-dx*.0032)%(Math.PI*2);viewPitch=clamp(viewPitch+dy*.0030,-1.40,1.40);return}
 // Local screen axes, not a global yaw/pitch gimbal. Full rolls and loops.
 viewGoal.multiply(viewDelta.setFromAxisAngle(viewAxis.set(0,1,0),-dx*.0023));
 viewGoal.multiply(viewDelta.setFromAxisAngle(viewAxis.set(1,0,0),-dy*.0023)).normalize();
}
function advanceFlightView(dt){
 if(eva)return;
 viewRollRate=approach(viewRollRate,keyAxis(['KeyQ'],['KeyE'])*1.12,dt,.19);
 viewRate.set(keyAxis(['ArrowUp'],['ArrowDown'])*1.1,keyAxis(['ArrowLeft'],['ArrowRight'])*1.35,viewRollRate);
 integrateAttitude(viewGoal,viewRate,dt);
 viewQ.slerp(viewGoal,1-Math.exp(-dt/.075)).normalize();
}
function getFlightView(){
 flightHeading.set(0,0,-1).applyQuaternion(viewQ);
 flightRight.set(1,0,0).applyQuaternion(viewQ);
 flightUp.set(0,1,0).applyQuaternion(viewQ);
}
function beginFreeLook(){if(!freeLook){getFlightView();freeForward.copy(flightHeading);freeUp.copy(flightUp);freeLook=true}}
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{
 if(e.pointerType==='touch'||eva||e.button===2||e.altKey||e.button===0){
  if(e.button===2||e.altKey){if(!eva)beginFreeLook()}
  if(!eva&&e.button===0&&e.pointerType!=='touch'&&!e.altKey&&!freeLook)shooting=true;
  dragging=true;lx=e.clientX;ly=e.clientY;
  if(document.pointerLockElement!==canvas){
   try{canvas.setPointerCapture(e.pointerId)}catch{}
   if(!eva&&e.pointerType==='mouse'&&e.button===0&&!e.altKey&&!lockRequested&&!lockUnavailable&&canvas.requestPointerLock){
    lockRequested=true;shooting=false;
    try{const p=canvas.requestPointerLock();p?.catch?.(()=>{lockRequested=false;lockUnavailable=true})}catch{lockRequested=false;lockUnavailable=true}
   }
  }
 }
});
canvas.addEventListener('pointermove',e=>{
 if(document.pointerLockElement===canvas||!dragging)return;
 rotateView(e.clientX-lx,e.clientY-ly);lx=e.clientX;ly=e.clientY;
});
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas)rotateView(e.movementX,e.movementY)});
document.addEventListener('pointerlockchange',()=>{lockRequested=false;dragging=false;if(document.pointerLockElement!==canvas){shooting=false;freeLook=false}});
document.addEventListener('pointerlockerror',()=>{lockRequested=false;lockUnavailable=true});
function endPointer(e){
 if(!e||e.button===0||e.type==='pointercancel')shooting=false;
 if(!e||e.button===2||e.altKey||e.type==='pointercancel')freeLook=false;
 if(!e||!e.buttons||e.type==='pointercancel'){dragging=false;freeLook=false;shooting=false}
}
addEventListener('pointerup',endPointer);addEventListener('pointercancel',endPointer);
canvas.addEventListener('lostpointercapture',e=>{if(document.pointerLockElement!==canvas&&!e.buttons)endPointer()});
renderer.domElement.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.001),.67,2.4)},{passive:false});
for(const b of document.querySelectorAll('[data-key]')){const k=b.dataset.key;const release=()=>keys.delete(k);b.addEventListener('pointerdown',e=>{e.preventDefault();keys.add(k);b.setPointerCapture(e.pointerId)});for(const n of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(n,release)}
for(const b of document.querySelectorAll('[data-world]'))b.addEventListener('click',()=>setNav(+b.dataset.world));
$('sound').addEventListener('click',()=>audio.toggle());$('graphics').addEventListener('click',qualityToggle);$('eva').addEventListener('click',toggleEva);$('look').addEventListener('click',cycleLook);$('camera-mode').addEventListener('click',cycleCamera);$('torch').addEventListener('click',toggleTorch);$('sas').addEventListener('click',toggleStabilize);$('combat').addEventListener('click',startCombat);
const tmp=V(),radial=V(),desired=V(),quat=new T.Quaternion(),basis=new T.Matrix4(),back=V();
const gravity=V(),acceleration=V(),thrustAxis=V(),scratch=V();
function nearest(p){let best=null,h=Infinity;for(const w of worlds){const a=altitude(w,p);if(a<h){h=a;best=w}}return {world:best,alt:h}}
function tangent(v,n){v.addScaledVector(n,-v.dot(n));if(v.lengthSq()<1e-6){v.set(0,0,1).addScaledVector(n,-n.z);if(v.lengthSq()<1e-6)v.set(1,0,0).addScaledVector(n,-n.x)}return v.normalize()}
function transport(oldUp,forward,next,dt){const dest=next.clone();quat.setFromUnitVectors(oldUp,dest);const q=new T.Quaternion().identity().slerp(quat,1-Math.exp(-dt*3));oldUp.applyQuaternion(q).normalize();forward.applyQuaternion(q);tangent(forward,oldUp)}
function updateBodyAxes(){
 const q=ship.root.quaternion;up.set(0,1,0).applyQuaternion(q);heading.set(0,0,-1).applyQuaternion(q);right.set(1,0,0).applyQuaternion(q);thrustAxis.copy(heading);
}
function contactExtent(normal){return shipExtent(localNormal.copy(normal).applyQuaternion(inverseAttitude.copy(ship.root.quaternion).invert()))}
function hullContact(w,dt){let hit=false;radial.copy(position).sub(w.center).normalize();const h=altitude(w,position),clear=contactExtent(radial);
 if(h<=clear+.025){hit=true;if(h<clear)position.addScaledVector(radial,clear-h);const result=resolveContact(velocity,radial,dt);if(result.hard&&clock-lastImpact>.8){impact=result.impact;damageSystems(health,Math.min(35,(impact-6)*1.5));lastImpact=clock;toast('УДАР О ПОВЕРХНОСТЬ · '+impact.toFixed(1)+' м/с');fx.impact?.(position,radial,impact)}}
 // Approximate solid industrial props with capped radial cylinders. Side contacts push sideways.
 for(const o of w.obstacles){const off=scratch.copy(position).sub(o.pos),v=off.dot(o.normal);off.addScaledVector(o.normal,-v);const d=off.length(),r=o.radius+(d>1e-5?contactExtent(off.clone().divideScalar(d)):1.95),top=o.height+contactExtent(o.normal);
  if(d>=r||v<-.6||v>top)continue;
  const n=d>1e-5?off.divideScalar(d):tangent(off.set(1,0,0),o.normal);
  if(top-v<r-d&&v>o.height-.35){position.addScaledVector(o.normal,top-v);const result=resolveContact(velocity,o.normal,dt);if(result.hard&&clock-lastImpact>.8){impact=result.impact;damageSystems(health,Math.min(35,(impact-6)*1.5));lastImpact=clock;toast('УДАР О ПОСТРОЙКУ');fx.impact?.(position,o.normal,impact)}}
  else {position.addScaledVector(n,r-d);const result=resolveContact(velocity,n,dt);if(result.hard&&clock-lastImpact>.8){impact=result.impact;damageSystems(health,Math.min(35,(impact-6)*1.5));lastImpact=clock;toast('СТОЛКНОВЕНИЕ');fx.impact?.(position,n,impact)}}
 }
 return hit;
}
function toggleEva(){
 if(eva){
  if(astronautPos.distanceTo(position)>4.8){toast('Подойдите к гравицапе');return}
  if(!landed||velocity.length()>1.5){toast('Корабль ещё не остановился');return}
  eva=false;astronaut.root.visible=false;freeLook=false;shooting=false;angularRate.set(0,0,0);if(flightView){viewQ.copy(flightView.q);viewGoal.copy(flightView.goal);zoom=flightView.zoom;flightView=null}bodyGoal.copy(ship.root.quaternion);bodyTurnRate=viewRollRate=cameraBoom=0;pilotThrust.set(0,0,0);toast('На борту');return;
 }
 const n=nearest(position);if(!landed||n.alt>4.0||velocity.length()>1.25||engineForce>.5||liftPower>.12||angularRate.length()>.12){toast('Для выхода полностью остановитесь на поверхности');return}
 const w=n.world;const base=position.clone().sub(w.center).normalize();const side=right.clone();tangent(side,base);
 let spawn=null;for(const sign of [1,-1]){const d=base.clone().addScaledVector(side,sign*3.35/w.radius).normalize(),p=surface(w,d,.05);if(!w.obstacles.some(o=>o.pos.distanceTo(p)<o.radius+.65)){spawn=p;break}}
 if(!spawn){toast('Люк заблокирован');return}
 astronautPos.copy(spawn);astronautUp.copy(spawn).sub(w.center).normalize();astronautHeading.copy(heading);tangent(astronautHeading,astronautUp);evaOrbitUp.copy(astronautUp);camera.getWorldDirection(evaOrbitForward);evaOrbitForward.addScaledVector(evaOrbitUp,-evaOrbitForward.dot(evaOrbitUp));if(evaOrbitForward.lengthSq()<.025)evaOrbitForward.copy(astronautHeading);evaOrbitForward.normalize();astronautHeading.copy(evaOrbitForward);flightView={q:viewQ.clone(),goal:viewGoal.clone(),zoom};cameraBoom=0;pilotThrust.set(0,0,0);viewYaw=0;viewPitch=0;zoom=1;evaLandingSpeed=0;astronautVel.set(0,0,0);jumpHeld=pressed('Space');eva=true;shooting=false;freeLook=false;dragging=false;if(document.pointerLockElement===canvas)document.exitPointerLock?.();angularRate.set(0,0,0);astronaut.root.visible=true;toast('Выход на поверхность');
}
function alignEvaFrame(normal){
 evaTransport.setFromUnitVectors(evaOrbitUp,normal);evaOrbitForward.applyQuaternion(evaTransport);tangent(evaOrbitForward,normal);evaOrbitUp.copy(normal);
}
function walk(dt,f,turn,side,boost){
 const w=nearest(astronautPos).world,n=V().copy(astronautPos).sub(w.center).normalize();
 alignEvaFrame(n);transport(astronautUp,astronautHeading,n,dt);
 evaMoveForward.copy(evaOrbitForward).applyAxisAngle(n,viewYaw);tangent(evaMoveForward,n);
 evaMoveRight.crossVectors(evaMoveForward,n).normalize();
 // WASD relative to the view. Q/E remain aliases for sideways movement.
 const lateral=clamp(side-turn,-1,1);
 evaMove.copy(evaMoveForward).multiplyScalar(f).addScaledVector(evaMoveRight,lateral);
 if(evaMove.lengthSq()>1)evaMove.normalize();
 const h=altitude(w,astronautPos),ground=h<.12&&astronautVel.dot(n)<.6;
 const speed=boost?3.7:2.05;desired.copy(evaMove).multiplyScalar(speed);
 let turnRate=0;
 if(evaMove.lengthSq()>.025){
  evaFacing.copy(evaMove).normalize();tangent(astronautHeading,n);
  const angle=Math.atan2(evaCross.crossVectors(astronautHeading,evaFacing).dot(n),clamp(astronautHeading.dot(evaFacing),-1,1));
  turnRate=clamp(angle/dt,-6.8,6.8);astronautHeading.applyAxisAngle(n,turnRate*dt);
 }
 if(ground){
  const vertical=astronautVel.dot(n);astronautVel.addScaledVector(n,-vertical).lerp(desired,1-Math.exp(-dt*(evaMove.lengthSq()>.01?10:14)));
  if(pressed('Space')&&!jumpHeld)astronautVel.addScaledVector(n,2.9);
 }else{astronautVel.addScaledVector(desired,dt*.35)}
 jumpHeld=pressed('Space');gravityAt(worlds,astronautPos,acceleration);integrate(astronautPos,astronautVel,acceleration,dt);
 n.copy(astronautPos).sub(w.center).normalize();const a=altitude(w,astronautPos);let grounded=false;
 if(a<.05){astronautPos.addScaledVector(n,.05-a);const vn=astronautVel.dot(n);if(vn<0){evaLandingSpeed=Math.max(evaLandingSpeed,-vn);astronautVel.addScaledVector(n,-vn)}grounded=astronautVel.dot(n)<.35}
 else if(a<.09&&astronautVel.dot(n)<.25)grounded=true;
 for(const o of w.obstacles){const d=V().copy(astronautPos).sub(o.pos),v=d.dot(o.normal);d.addScaledVector(o.normal,-v);const l=d.length();if(v>-.6&&v<o.height&&l<o.radius+.33){if(l>1e-5)d.divideScalar(l);else tangent(d.set(1,0,0),n);astronautPos.addScaledVector(d,o.radius+.33-l);const vn=astronautVel.dot(d);if(vn<0)astronautVel.addScaledVector(d,-vn)}}
 const offset=V().copy(astronautPos).sub(position);offset.addScaledVector(n,-offset.dot(n));const l=offset.length();if(l<2.95&&Math.abs(astronautPos.clone().sub(position).dot(n))<2.5){if(l>1e-5)offset.divideScalar(l);else offset.copy(evaMoveRight);astronautPos.addScaledVector(offset,2.95-l);const vn=astronautVel.dot(offset);if(vn<0)astronautVel.addScaledVector(offset,-vn)}
 n.copy(astronautPos).sub(w.center).normalize();const finalH=altitude(w,astronautPos);
 if(finalH<.05){astronautPos.addScaledVector(n,.05-finalH);const vn=astronautVel.dot(n);if(vn<0)astronautVel.addScaledVector(n,-vn);grounded=astronautVel.dot(n)<.35}
 alignEvaFrame(n);tangent(astronautHeading,n);astronautUp.copy(n);evaRight.crossVectors(astronautHeading,n).normalize();basis.makeBasis(evaRight,n,back.copy(astronautHeading).negate());astronaut.root.quaternion.setFromRotationMatrix(basis);astronaut.root.position.copy(astronautPos);
 const verticalSpeed=astronautVel.dot(n),horizontalSpeed=Math.sqrt(Math.max(0,astronautVel.lengthSq()-verticalSpeed*verticalSpeed));
 astronaut.update(dt,horizontalSpeed,{grounded,verticalSpeed,turnRate,landingSpeed:evaLandingSpeed,groundOffset:(x,z)=>{
  footSample.copy(astronautPos).addScaledVector(evaRight,x).addScaledVector(astronautHeading,-z);return .05-altitude(w,footSample);
 }});
 evaLandingSpeed*=Math.exp(-dt*12);
}
function step(dt){
 previousPosition.copy(position);
 const near=nearest(position);active=near.alt<40?near.world:null;
 const f=keyAxis(['KeyW','ArrowUp'],['KeyS','ArrowDown']),turn=keyAxis(['KeyA','ArrowLeft'],['KeyD','ArrowRight']),side=keyAxis(['KeyE'],['KeyQ']),boost=pressed('ShiftLeft','ShiftRight');
 const forwardKey=keyAxis(['KeyW'],['KeyS']),strafe=keyAxis(['KeyD'],['KeyA']),vertical=keyAxis(['Space'],['ControlLeft','ControlRight','KeyX']);
 gravityAt(worlds,position,gravity);updateBodyAxes();acceleration.copy(gravity);let motorPower=0;liftPower=0;commandPower=0;
 if(!eva){
  getFlightView();
  const gMix=1-smooth(5,25,near.alt),commands=!!(forwardKey||strafe||vertical),firing=!freeLook&&(shooting||pressed('KeyZ'));
  landingUp.copy(position).sub(near.world.center).normalize();
  const sourceF=freeLook?freeForward:flightHeading,sourceU=freeLook?freeUp:flightUp;
  // Blend orthonormal frames as quaternions, avoiding a zero-vector flip
  // when the camera rolls upside down at the edge of the landing envelope.
  landingHeading.copy(sourceF).addScaledVector(landingUp,-sourceF.dot(landingUp));
  if(landingHeading.lengthSq()<.025){
   landingHeading.copy(sourceU).addScaledVector(landingUp,-sourceU.dot(landingUp)).multiplyScalar(sourceF.dot(landingUp)>0?-1:1);
  }
  tangent(landingHeading,landingUp);landingRight.crossVectors(landingHeading,landingUp).normalize();
  basis.makeBasis(landingRight,landingUp,back.copy(landingHeading).negate());groundQ.setFromRotationMatrix(basis);
  if(freeLook){aimRight.crossVectors(sourceF,sourceU).normalize();basis.makeBasis(aimRight,sourceU,back.copy(sourceF).negate());moveQ.setFromRotationMatrix(basis)}
  else moveQ.copy(viewQ);
  moveQ.slerp(groundQ,gMix);
  moveForward.set(0,0,-1).applyQuaternion(moveQ);moveRight.set(1,0,0).applyQuaternion(moveQ);moveUp.set(0,1,0).applyQuaternion(moveQ);
  flightDesired.copy(pilotIntent(moveForward,moveRight,moveUp,{forward:forwardKey,strafe,vertical,boost},gMix));
  const resting=near.alt<=contactExtent(landingUp)+.13&&velocity.length()<.8;
  const parked=(landed||resting)&&!commands;
  // Smooth angular response: retain the last requested attitude after
  // release instead of abruptly stopping a turn. Free-look freezes the target.
  if(parked||freeLook||health.hull<=0){bodyGoal.copy(ship.root.quaternion);bodyTurnRate=0}
  else{
   if(commands||firing||side||Math.abs(viewRollRate)>.02){
    const level=firing?0:gMix*(1-smooth(4,14,velocity.length()));
    landingTarget.copy(viewQ).slerp(groundQ,level);
    manualBank=approach(manualBank,-strafe*.16*(1-level),dt,.42);
    bankQ.setFromAxisAngle(back.set(0,0,1),manualBank);
    bodyGoal.copy(landingTarget).multiply(bankQ);
   }
   const angle=ship.root.quaternion.angleTo(bodyGoal);
   const maxRate=1.65*health.assist;
   bodyTurnRate=approach(bodyTurnRate,Math.min(maxRate,angle/.42),dt,.22);
   ship.root.quaternion.rotateTowards(bodyGoal,Math.min(angle,bodyTurnRate*dt));
   angularRate.set(0,0,0);updateBodyAxes();
  }
  const force=pilotForce(velocity,flightDesired,moveUp,gravity,health,{assist:stabilize,parked});
  pilotThrust.copy(smoothPilotForce(pilotThrust,force,moveUp,health,dt,{parked}));acceleration.add(pilotThrust);
  motorPower=clamp(pilotThrust.dot(heading)/PILOT.accel);
  liftPower=clamp(pilotThrust.dot(up)/PILOT.verticalAccel);
  commandPower=clamp(pilotThrust.length()/PILOT.accel);
 }
 acceleration.addScaledVector(velocity,-atmosphereDrag(near.alt,velocity.length()));integrate(position,velocity,acceleration,dt);
 let contact=false;for(const w of worlds){if(position.distanceToSquared(w.center)<(w.radius+25)**2)contact=hullContact(w,dt)||contact}
 if(contact&&!eva)angularRate.multiplyScalar(Math.exp(-dt*2));
 landed=contact&&velocity.length()<1.3;
 if(landed&&motorPower<.08&&liftPower<.08&&velocity.length()<.10)velocity.set(0,0,0);
 const after=nearest(position);active=after.alt<40?after.world:null;
 ship.root.position.copy(position);power=approach(power,motorPower,dt,.10);engineForce=power*FLIGHT.mainAccel;ship.update(dt,power,0,liftPower);
 if(eva)walk(dt,f,turn,side,boost);
 playerState.landed=landed;playerState.eva=eva;combat.step(dt,playerState,!freeLook&&(shooting||pressed('KeyZ')));
 return {near:after.alt<32?after.world:null,alt:after.alt,position,up:position.clone().sub(after.world.center).normalize(),thrustAxis,velocity,power,liftPower,landed};
}
function updateCamera(dt){
 const focus=eva?astronautPos:renderPosition;
 cameraFocus.copy(focus);if(eva)cameraFocus.addScaledVector(astronautUp,.95);
 const overview=cameraMode===1,distance=(eva?(overview?10:6.3):(overview?24:12.5))*zoom;
 const fov=mix(camera.fov,overview?46:63,1-Math.exp(-dt*5));if(Math.abs(fov-camera.fov)>.01){camera.fov=fov;camera.updateProjectionMatrix()}
 let viewUp;
 if(eva){
  viewUp=evaOrbitUp;orbitRay.copy(evaOrbitForward).negate().applyAxisAngle(viewUp,viewYaw);
  orbitRight.crossVectors(viewUp,orbitRay).normalize();
  orbitRay.applyAxisAngle(orbitRight,-clamp(viewPitch+(overview?.72:.36),-1.42,1.42)).normalize();
  orbitOffset.copy(orbitRay).multiplyScalar(distance);
 }else{
  getFlightView();viewUp=flightUp;
  // Camera looks along input direction immediately. An offset places the ship
  // below the aiming line without inheriting ship attitude or angular lag.
  orbitOffset.copy(flightHeading).multiplyScalar(-distance).addScaledVector(flightUp,(overview?5.4:2.5)*zoom);
  orbitRay.copy(orbitOffset).normalize();
 }
 const boom=orbitOffset.length();let safe=boom;
 for(let i=1;i<=24;i++){
  const d=boom*i/24;cameraSample.copy(cameraFocus).addScaledVector(orbitRay,d);
  if(worlds.some(w=>altitude(w,cameraSample)<.65)){
   let lo=boom*(i-1)/24,hi=d;for(let j=0;j<7;j++){const mid=(lo+hi)*.5;cameraSample.copy(cameraFocus).addScaledVector(orbitRay,mid);if(worlds.some(w=>altitude(w,cameraSample)<.65))hi=mid;else lo=mid}
   safe=Math.max(.85,lo-.08);break
  }
 }
 cameraBoom=cameraBoom<=0?safe:safe<cameraBoom?safe:approach(cameraBoom,safe,dt,.24);
 camera.position.copy(cameraFocus).addScaledVector(orbitRay,cameraBoom);
 for(const w of worlds){const h=altitude(w,camera.position);if(h<.75)camera.position.addScaledVector(tmp.copy(camera.position).sub(w.center).normalize(),.75-h)}
 camera.up.copy(viewUp);
 if(eva)camera.lookAt(cameraFocus);else camera.lookAt(cameraSample.copy(camera.position).addScaledVector(flightHeading,25));
 camera.updateMatrixWorld(true);sky.update(camera);updateCombatMarkers();optics.setEnvironment(nearest(camera.position).alt);optics.setFocus(cameraFocus,dt);
}
const markerVector=V();function updateCombatMarkers(){const reticle=document.querySelector('.reticle');if(!eva&&!freeLook&&!landed){markerVector.copy(position).addScaledVector(heading,85).project(camera);reticle.style.visibility=markerVector.z>=-1&&markerVector.z<=1&&Math.abs(markerVector.x)<.98&&Math.abs(markerVector.y)<.98?'visible':'hidden';reticle.style.left=(50+markerVector.x*50)+'%';reticle.style.top=(50-markerVector.y*50)+'%'}else{reticle.style.visibility='hidden';reticle.style.left='50%';reticle.style.top='50%'}const nodes=$('combat-markers').children;for(let i=0;i<nodes.length;i++){const node=nodes[i],bot=combat.bots[i];if(!bot?.alive||eva){node.hidden=true;continue}markerVector.copy(bot.p).project(camera);node.hidden=markerVector.z>1||markerVector.z< -1||Math.abs(markerVector.x)>.98||Math.abs(markerVector.y)>.98;node.style.left=(markerVector.x*.5+.5)*100+'%';node.style.top=(.5-markerVector.y*.5)*100+'%';node.textContent=Math.round(bot.p.distanceTo(position))+'м / '+Math.round(bot.health.hull)+'%'}}
function lightWorld(state){const focus=eva?astronautPos:position,near=nearest(focus);sun.position.copy(focus).addScaledVector(sky.sunDir,110);sun.target.position.copy(focus);sun.target.updateMatrixWorld();for(const w of worlds){const close=near.world===w&&near.alt<42;w.props.traverse(o=>{if(o.isInstancedMesh){o.castShadow=close;o.receiveShadow=close}});w.terrain.receiveShadow=close;w.terrain.castShadow=close;w.water.receiveShadow=close}hemi.intensity=active||eva?1.12:.85;
 // A conservative geometry-only haze in standard PSX, never a full-screen overlay.
 const camNear=nearest(camera.position),w=camNear.world;
 localFog.density=optics.enabled&&!directFallback?0:.012*(1-smooth(5,24,camNear.alt));localFog.color.setHex(0x10151c).lerp(new T.Color(w.sky),.15);}
function updateHud(state){document.body.classList.toggle('eva-mode',eva);const focus=eva?astronautPos:position,near=nearest(focus),zone=near.alt<40?near.world:null;
 $('zone').textContent=zone?zone.name:'МЕЖПЛАНЕТНОЕ ПРОСТРАНСТВО';$('caption').textContent=zone?zone.caption:'Система 09 / внешняя связь отсутствует';
 $('height').textContent=Math.max(0,near.alt).toFixed(1)+' м';$('speed').textContent=(eva?astronautVel.length():velocity.length()).toFixed(1)+' м/с';
 $('mode').textContent=eva?'ВНЕ КОРАБЛЯ':landed?'НА ПОВЕРХНОСТИ':health.hull<=0?'АВАРИЙНОЕ ПАДЕНИЕ':stabilize?'ПОЛЁТ / ASSIST':'СВОБОДНЫЙ ДРЕЙФ';
 $('signal').textContent=eva?'КОРАБЛЬ · '+astronautPos.distanceTo(position).toFixed(1)+' м':nav?'ЦЕЛЬ '+nav.target.name+' · '+Math.max(0,Math.round(altitude(nav.target,position)))+' м · УГОЛ '+Math.round(thrustAxis.angleTo(tmp.copy(nav.target.center).sub(position))*180/Math.PI)+'°':'СВЯЗЬ ПОТЕРЯНА';$('eva').textContent=eva?'F / НА БОРТ':'F / ВЫЙТИ';$('torch').disabled=!eva;$('torch').textContent=eva&&astronaut.flashlight?'L / ФОНАРЬ ВКЛ':'L / ФОНАРЬ ВЫКЛ';
 for(const el of document.querySelectorAll('[data-world]')){const w=worlds[+el.dataset.world];el.classList.toggle('current',zone===w);el.classList.toggle('target',nav?.target===w);el.querySelector('small').textContent=zone===w?'В ЗОНЕ':Math.max(0,Math.round(altitude(w,focus)))+' м'}$('power').style.width=Math.round(commandPower*100)+'%';$('hull').textContent=Math.round(health.hull)+'%';$('engine').textContent=Math.round(health.engine*100)+'%';$('hostiles').textContent=combat.enabled?combat.remaining+' / 3':'—';$('aim-dot').hidden=eva||freeLook||landed;$('aim-dot').style.left='50%';$('aim-dot').style.top='50%';
 $('eva-hint').textContent=eva?'WASD — ход относительно камеры · SPACE — прыжок · SHIFT — бег':document.pointerLockElement===canvas?'Мышь — обзор · ESC — освободить курсор':'Клик по миру — захват мыши · или перетаскивание';
}
function createAudio(){let ctx,master,osc,osc2,wind,filter,enabled=false;function toggle(){try{if(!ctx){ctx=new AudioContext();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);osc=ctx.createOscillator();osc.type='triangle';osc.frequency.value=43;osc2=ctx.createOscillator();osc2.type='sine';osc2.frequency.value=57;const g=ctx.createGain();g.gain.value=.18;osc.connect(g);osc2.connect(g);g.connect(master);osc.start();osc2.start();const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),data=buffer.getChannelData(0);let last=0;for(let i=0;i<data.length;i++){last=(last+.03*(Math.random()*2-1))/1.03;data[i]=last*5}wind=ctx.createBufferSource();wind.buffer=buffer;wind.loop=true;filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=170;const wg=ctx.createGain();wg.gain.value=.35;wind.connect(filter);filter.connect(wg);wg.connect(master);wind.start()}enabled=!enabled;ctx.resume();master.gain.setTargetAtTime(enabled?.22:0,ctx.currentTime,.25);$('sound').textContent=enabled?'ЗВУК: ВКЛ':'ЗВУК: ВЫКЛ';}catch{toast('Аудио недоступно')}}function update(p,near){if(!enabled||!ctx)return;osc.frequency.setTargetAtTime(38+p*27,ctx.currentTime,.12);osc2.frequency.setTargetAtTime(51+p*39,ctx.currentTime,.12);filter.frequency.setTargetAtTime((near?150:70)+p*230,ctx.currentTime,.15)}return {toggle,update}}
const audio=createAudio();reset();resize();let prev=performance.now(),carry=0,hudClock=0,lastState;
function darkFrame(){const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;if(gl.isContextLost())return false;const pixel=new Uint8Array(4);for(let y of [.12,.29,.46,.63,.80,.94])for(let x of [.13,.31,.5,.69,.87]){gl.readPixels(Math.floor(x*(w-1)),Math.floor(y*(h-1)),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);if(Math.max(pixel[0],pixel[1],pixel[2])>3)return false;}return true;}
function renderFrame(){
 if(directFallback){renderer.setRenderTarget(null);renderer.render(scene,camera);return;}
 try{composer.render();if(renderCheck||shaderFailed){const bad=shaderFailed||darkFrame();renderCheck=false;if(bad)throw new Error('Post-processing output is black or a shader failed');}}
 catch(error){console.warn('Recovering from post-process failure',error);renderer.setRenderTarget(null);if(optics.enabled){setLook(0);localFog.density=.007;try{composer.render();if(!shaderFailed&&!darkFrame()){renderCheck=false;toast('Оптика недоступна · базовый PSX');return;}}catch(e){console.warn(e)}}directFallback=true;optics.enabled=false;basePass.enabled=true;localFog.density=.007;renderer.setRenderTarget(null);renderer.render(scene,camera);toast('Резервный рендер · постобработка отключена');}
}
function animate(now){requestAnimationFrame(animate);const dt=clamp((now-prev)/1000,0,.06);prev=now;clock+=dt;advanceFlightView(dt);carry+=dt;while(carry>=1/60){lastState=step(1/60);carry-=1/60}if(!lastState)lastState=step(1/60);renderPosition.copy(previousPosition).lerp(position,clamp(carry*60));ship.root.position.copy(renderPosition);ship.root.updateMatrixWorld(true);updateCamera(dt);lightWorld(lastState);fx.update(dt,lastState,renderer.domElement.height);audio.update(Math.max(power,liftPower),!!active);hudClock+=dt;if(hudClock>.12){updateHud(lastState);hudClock=0}renderFrame()}
$('loading').classList.add('done');requestAnimationFrame(animate);
window.__spaceDemo={worlds,ship,getState:()=>({position:position.toArray(),velocity:velocity.toArray(),active:active?.name??null,altitude:nearest(position).alt,landed,eva,astronaut:astronautPos.toArray(),engineForce,impact,commandPower,freeLook,health:{...health},shipAsset:ship.assetStatus,hostiles:combat.remaining,nav:nav?.target.name??null,attitude:ship.root.quaternion.toArray(),angularRate:angularRate.toArray(),stabilize,thrustAxis:thrustAxis.toArray(),cameraQuaternion:camera.quaternion.toArray(),viewQuaternion:viewQ.toArray(),viewRollRate,bodyTurnRate,look:optics.look.name,cameraMode,flashlight:eva&&astronaut.flashlight,astronautAsset:astronaut.assetStatus,renderFallback:directFallback,drawCalls:renderer.info.render.calls}),setNav,reset,toggleEva,cycleLook,cycleCamera,toggleTorch,toggleStabilize,startCombat};
