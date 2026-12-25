import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {V,clamp,mix,smooth,glowTexture} from './util.js';
import {worlds as defs,createWorld,altitude,surface,relief} from './world.js';
import {createShip,createSky,createEffects} from './visuals.js';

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
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));const bloom=new UnrealBloomPass(new T.Vector2(800,600),.48,.65,.82);composer.addPass(bloom);composer.addPass(new OutputPass());
const finish=new ShaderPass({uniforms:{tDiffuse:{value:null},resolution:{value:new T.Vector2()},retro:{value:1}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform sampler2D tDiffuse;uniform vec2 resolution;uniform float retro;varying vec2 vUv;void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;vec2 p=vUv-.5;float v=1.-.24*smoothstep(.22,.74,length(p*vec2(1.,.85)));float grain=fract(sin(dot(floor(vUv*resolution),vec2(12.9898,78.233)))*43758.5453)-.5;c*=v;c=mix(c,floor(clamp(c+grain*.015,0.,1.)*47.+.5)/47.,.23*retro);gl_FragColor=vec4(c,1.);}'});composer.addPass(finish);
const glow=glowTexture();const sky=createSky(scene,glow);
const hemi=new T.HemisphereLight(0x9caac2,0x514b44,1.06);scene.add(hemi);
const sun=new T.DirectionalLight(0xffdfaf,2.7);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-46,right:46,top:46,bottom:-46,near:1,far:240});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.22;sun.shadow.bias=-.00015;sun.shadow.radius=2;scene.add(sun,sun.target);
const worlds=defs.map(d=>createWorld(scene,d,glow));const ship=createShip(scene,glow),fx=createEffects(scene,ship,worlds);
const position=surface(worlds[0],V(0,1,.075).normalize(),11),velocity=V(),heading=V(0,0,-1),up=position.clone().normalize(),right=V(1,0,0);
let active=worlds[0],desiredAlt=11,power=.2,nav=null,zoom=1,viewYaw=0,viewPitch=0,quality=1,clock=0,initialized=false;
const keys=new Set();const pressed=(...codes)=>codes.some(k=>keys.has(k));const keyAxis=(a,b)=>Number(pressed(...a))-Number(pressed(...b));
const controls=['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','Space','ControlLeft','ControlRight','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
function setNav(i){const target=worlds[i];if(!target)return;nav={target,stage:active&&active!==target?'lift':'cruise'};if(active===target){nav=null;desiredAlt=12;toast('Уже в зоне '+target.name);return}toast('Курс: '+target.name)}
function toast(t){$('notice').textContent=t;$('notice').classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('notice').classList.remove('visible'),2700)}
let hud=true;function reset(){active=worlds[0];position.copy(surface(active,V(0,1,.075).normalize(),11));up.copy(position).sub(active.center).normalize();heading.set(0,0,-1);heading.addScaledVector(up,-heading.dot(up)).normalize();velocity.set(0,0,0);desiredAlt=11;nav=null;initialized=false;viewYaw=viewPitch=0;toast('Возвращение к узлу 04')}
function resize(){const w=innerWidth,h=innerHeight;const d=Math.min(devicePixelRatio,1.25)*quality;renderer.setPixelRatio(d);renderer.setSize(w,h);composer.setPixelRatio(d);composer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();finish.uniforms.resolution.value.set(w*d,h*d)}
function qualityToggle(){quality=quality===1?.7:1;sun.shadow.mapSize.set(quality===1?1024:512,quality===1?1024:512);sun.shadow.map?.dispose();sun.shadow.map=null;resize();toast(quality===1?'Графика: высокая':'Графика: экономная')}
addEventListener('keydown',e=>{if(controls.includes(e.code))e.preventDefault();keys.add(e.code);if(e.repeat)return;if(/^Digit[123]$/.test(e.code))setNav(Number(e.code.slice(-1))-1);if(e.code==='Escape')nav=null;if(e.code==='KeyR')reset();if(e.code==='KeyH'){hud=!hud;document.body.classList.toggle('hide-hud',!hud)}if(e.code==='KeyG')qualityToggle();if(e.code==='KeyM')audio.toggle()});
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear());addEventListener('resize',resize);
let dragging=false,lx=0,ly=0;renderer.domElement.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')return;dragging=true;lx=e.clientX;ly=e.clientY;renderer.domElement.setPointerCapture(e.pointerId)});
renderer.domElement.addEventListener('pointermove',e=>{if(!dragging)return;viewYaw=clamp(viewYaw-(e.clientX-lx)*.005,-Math.PI,Math.PI);viewPitch=clamp(viewPitch+(e.clientY-ly)*.004,-.55,.7);lx=e.clientX;ly=e.clientY});
for(const event of ['pointerup','pointercancel','lostpointercapture'])renderer.domElement.addEventListener(event,()=>dragging=false);
renderer.domElement.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(e.deltaY*.001),.67,2.4)},{passive:false});
for(const b of document.querySelectorAll('[data-key]')){const k=b.dataset.key;const release=()=>keys.delete(k);b.addEventListener('pointerdown',e=>{e.preventDefault();keys.add(k);b.setPointerCapture(e.pointerId)});for(const n of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(n,release)}
for(const b of document.querySelectorAll('[data-world]'))b.addEventListener('click',()=>setNav(+b.dataset.world));
$('sound').addEventListener('click',()=>audio.toggle());$('graphics').addEventListener('click',qualityToggle);
const tmp=V(),radial=V(),desired=V(),targetPos=V(),quat=new T.Quaternion(),basis=new T.Matrix4(),back=V(),cameraTarget=V(),cameraLook=V(),lookSmooth=V(),camUp=V(),flightForward=V();
function nearest(p){let best=null,h=Infinity;for(const w of worlds){const a=altitude(w,p);if(a<h){h=a;best=w}}return {world:best,alt:h}}
function tangent(v,n){v.addScaledVector(n,-v.dot(n));if(v.lengthSq()<1e-6){v.set(0,0,1).addScaledVector(n,-n.z);if(v.lengthSq()<1e-6)v.set(1,0,0).addScaledVector(n,-n.x)}return v.normalize()}
function frameUp(next,dt,lock=true){const newUp=tmp.copy(up).lerp(next,1-Math.exp(-dt*8)).normalize();if(newUp.lengthSq()<.5)newUp.copy(next);quat.setFromUnitVectors(up,newUp);heading.applyQuaternion(quat);up.copy(newUp);if(lock)tangent(heading,up)}
function avoidGround(w){radial.copy(position).sub(w.center).normalize();let h=altitude(w,position),floor=2.5;
 for(const o of w.obstacles){const off=tmp.copy(position).sub(o.pos),vertical=off.dot(o.normal);off.addScaledVector(o.normal,-vertical);const d=off.length();if(d<o.radius+2.6&&vertical<o.height+3&&vertical>-.8){floor=Math.max(floor,o.height+2.5);if(d>o.radius+.2){desiredAlt=Math.max(desiredAlt,floor)}}}
 if(h<floor){position.addScaledVector(radial,floor-h);const vn=velocity.dot(radial);if(vn<0)velocity.addScaledVector(radial,-vn)}
}
function step(dt){const near=nearest(position);if(active&&altitude(active,position)>40)active=null;if(!active&&near.alt<30){active=near.world;desiredAlt=Math.max(2.5,near.alt)}if(active&&near.world!==active&&near.alt<altitude(active,position)-5){active=near.world;desiredAlt=Math.max(2.5,near.alt)}
 const f=keyAxis(['KeyW'],['KeyS']),turn=keyAxis(['KeyA','ArrowLeft'],['KeyD','ArrowRight']),strafe=keyAxis(['KeyE'],['KeyQ']),rise=keyAxis(['Space'],['ControlLeft','ControlRight']),pitch=keyAxis(['ArrowUp'],['ArrowDown']),boost=pressed('ShiftLeft','ShiftRight');
 if(nav&&(f||turn||strafe||rise||pitch))nav=null;
 let thrust=0;
 if(active){radial.copy(position).sub(active.center).normalize();frameUp(radial,dt);
  if(nav&&nav.target!==active){nav.stage='lift';desiredAlt+=dt*28;desired.copy(radial).multiplyScalar(23);thrust=.8}
  else if(nav&&nav.target===active){nav=null;desiredAlt=11;desired.set(0,0,0);toast('Прибытие: '+active.name)}
  else{heading.applyAxisAngle(up,turn*dt*1.65);tangent(heading,up);right.crossVectors(heading,up).normalize();desiredAlt=clamp(desiredAlt+rise*dt*(boost?25:13),2.5,120);const h=altitude(active,position),climb=clamp((desiredAlt-h)*2.5,-20,boost?32:17);desired.copy(heading).multiplyScalar(f*(boost?33:15)).addScaledVector(right,strafe*(boost?21:10)).addScaledVector(radial,climb);thrust=clamp(Math.abs(f)*.65+Math.abs(strafe)*.35+Math.abs(rise)*.5+(boost?.3:0));}
 }else if(nav){nav.stage='cruise';const target=nav.target;targetPos.copy(target.center).sub(position);const dist=targetPos.length(),n=targetPos.normalize(),h=altitude(target,position);heading.lerp(n,1-Math.exp(-dt*2.7)).normalize();tangent(up,heading);const speed=clamp((h-18)*1.5,10,89);for(const w of worlds){if(w===target)continue;const toward=w.center.clone().sub(position),along=toward.dot(n),clearance=w.radius+46;if(along>0&&along<dist&&toward.lengthSq()-along*along<clearance*clearance){const normal=toward.clone().normalize().negate(),t=n.clone().addScaledVector(normal,-n.dot(normal));if(t.lengthSq()<.001)t.copy(right);t.normalize();n.copy(t).addScaledVector(normal,clamp((clearance+8-toward.length())*.07,.15,1.3)).normalize();break}}heading.lerp(n,1-Math.exp(-dt*3)).normalize();tangent(up,heading);desired.copy(n).multiplyScalar(speed);thrust=.95;
 }else{heading.applyAxisAngle(up,turn*dt*1.35);right.crossVectors(heading,up).normalize();heading.applyAxisAngle(right,pitch*dt*1.25).normalize();up.crossVectors(right,heading).normalize();desired.copy(heading).multiplyScalar(f*(boost?93:48)).addScaledVector(right,strafe*28).addScaledVector(up,rise*28);thrust=clamp(Math.abs(f)*.7+Math.abs(rise)*.4+Math.abs(strafe)*.4+(boost?.3:0));}
 velocity.lerp(desired,1-Math.exp(-dt*(active?3.7:2.1)));position.addScaledVector(velocity,dt);for(const w of worlds){if(position.distanceToSquared(w.center)<(w.radius+24)**2)avoidGround(w)}
 if(active){radial.copy(position).sub(active.center).normalize();frameUp(radial,dt);tangent(heading,up)}right.crossVectors(heading,up).normalize();back.copy(heading).negate();basis.makeBasis(right,up,back);ship.root.quaternion.setFromRotationMatrix(basis);ship.root.position.copy(position);power=mix(power,.18+thrust*.82,1-Math.exp(-dt*5));ship.update(dt,power,turn*.19-strafe*.12);return {near:near.alt<32?near.world:null,alt:near.alt,position,up,velocity,power}}
function updateCamera(dt,state){const high=active?smooth(12,40,state.alt):1;const distance=(active?mix(13,20,high):19)*zoom;flightForward.copy(heading).applyAxisAngle(up,viewYaw);const rr=right.clone();rr.crossVectors(flightForward,up).normalize();flightForward.applyAxisAngle(rr,viewPitch);cameraTarget.copy(position).addScaledVector(flightForward,-distance).addScaledVector(up,(active?mix(8.5,12,high):7.5)*zoom);
 for(const w of worlds){const a=altitude(w,cameraTarget);if(a<2.8)cameraTarget.addScaledVector(tmp.copy(cameraTarget).sub(w.center).normalize(),2.8-a)}
 cameraLook.copy(position).addScaledVector(flightForward,active?6.7:8).addScaledVector(up,-1.7);
 const k=1-Math.exp(-dt*6.2);if(!initialized){camera.position.copy(cameraTarget);lookSmooth.copy(cameraLook);camUp.copy(up);initialized=true}else{camera.position.lerp(cameraTarget,k);lookSmooth.lerp(cameraLook,k);camUp.lerp(up,1-Math.exp(-dt*5)).normalize()}
 if(camUp.lengthSq()<.5)camUp.copy(up);camera.up.copy(camUp);camera.lookAt(lookSmooth);sky.update(camera);
}
function lightWorld(state){sun.position.copy(position).addScaledVector(sky.sunDir,110);sun.target.position.copy(position);sun.target.updateMatrixWorld();for(const w of worlds){const h=altitude(w,camera.position);w.atmo.visible=h<14;w.outer.visible=h>=14;const close=state.near===w;w.props.traverse(o=>{if(o.isInstancedMesh){o.castShadow=close;o.receiveShadow=close}});w.terrain.receiveShadow=close;w.terrain.castShadow=close;w.water.receiveShadow=close}
 hemi.intensity=active?1.03:.78;
}
function updateHud(state){$('zone').textContent=active?active.name:'МЕЖПЛАНЕТНОЕ ПРОСТРАНСТВО';$('caption').textContent=active?active.caption:'Система 09 / внешняя связь отсутствует';$('height').textContent=active?Math.max(0,state.alt).toFixed(1)+' м':'—';$('speed').textContent=Math.round(velocity.length())+' м/с';$('mode').textContent=nav?(nav.stage==='lift'?'ВЫХОД ИЗ АТМОСФЕРЫ':'АВТОКУРС / '+nav.target.name):active?'ПОВЕРХНОСТНЫЙ РЕЖИМ':'СВОБОДНЫЙ ПОЛЁТ';$('signal').textContent=nav?'КУРС '+nav.target.name:'СВЯЗЬ ПОТЕРЯНА';for(const el of document.querySelectorAll('[data-world]')){const w=worlds[+el.dataset.world];el.classList.toggle('current',active===w);el.classList.toggle('target',nav?.target===w);el.querySelector('small').textContent=active===w?'В ЗОНЕ':Math.max(0,Math.round(altitude(w,position)))+' м'}$('power').style.width=Math.round(power*100)+'%'}
function createAudio(){let ctx,master,osc,osc2,wind,filter,enabled=false;function toggle(){try{if(!ctx){ctx=new AudioContext();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);osc=ctx.createOscillator();osc.type='triangle';osc.frequency.value=43;osc2=ctx.createOscillator();osc2.type='sine';osc2.frequency.value=57;const g=ctx.createGain();g.gain.value=.18;osc.connect(g);osc2.connect(g);g.connect(master);osc.start();osc2.start();const buffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),data=buffer.getChannelData(0);let last=0;for(let i=0;i<data.length;i++){last=(last+.03*(Math.random()*2-1))/1.03;data[i]=last*5}wind=ctx.createBufferSource();wind.buffer=buffer;wind.loop=true;filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=170;const wg=ctx.createGain();wg.gain.value=.35;wind.connect(filter);filter.connect(wg);wg.connect(master);wind.start()}enabled=!enabled;ctx.resume();master.gain.setTargetAtTime(enabled?.22:0,ctx.currentTime,.25);$('sound').textContent=enabled?'ЗВУК: ВКЛ':'ЗВУК: ВЫКЛ';}catch{toast('Аудио недоступно')}}function update(p,near){if(!enabled||!ctx)return;osc.frequency.setTargetAtTime(38+p*27,ctx.currentTime,.12);osc2.frequency.setTargetAtTime(51+p*39,ctx.currentTime,.12);filter.frequency.setTargetAtTime((near?150:70)+p*230,ctx.currentTime,.15)}return {toggle,update}}
const audio=createAudio();resize();let prev=performance.now(),carry=0,hudClock=0,lastState;
function animate(now){requestAnimationFrame(animate);const dt=clamp((now-prev)/1000,0,.06);prev=now;clock+=dt;carry+=dt;while(carry>=1/60){lastState=step(1/60);carry-=1/60}if(!lastState)lastState=step(1/60);updateCamera(dt,lastState);lightWorld(lastState);fx.update(dt,lastState,renderer.domElement.height);audio.update(power,!!active);hudClock+=dt;if(hudClock>.12){updateHud(lastState);hudClock=0}composer.render()}
$('loading').classList.add('done');requestAnimationFrame(animate);
window.__spaceDemo={worlds,ship,getState:()=>({position:position.toArray(),velocity:velocity.toArray(),active:active?.name??null,altitude:nearest(position).alt,nav:nav?.target.name??null,drawCalls:renderer.info.render.calls}),setNav,reset};
