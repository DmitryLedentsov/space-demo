import * as T from 'three';
import {V,mat,mesh,box,cyl,texture,clamp} from './util.js?v=4';
import {loadAstronautAsset} from './astronaut_asset.js?v=8';

// Painted low-res fabric, seams and worn panels rather than voxel blocks.
function suitTexture(){
 const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');
 g.fillStyle='#b7ad94';g.fillRect(0,0,64,64);
 let seed=381;const r=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 for(let i=0;i<650;i++){g.fillStyle=r()<.5?'#a29883':'#c3b9a2';g.fillRect(r()*64|0,r()*64|0,1+(r()*3|0),1+(r()*3|0))}
 g.fillStyle='#8c8574';g.fillRect(0,0,2,64);g.fillRect(62,0,2,64);g.fillRect(0,49,64,2);g.fillStyle='#d2c8ab';g.fillRect(5,4,54,1);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.magFilter=T.NearestFilter;t.minFilter=T.NearestMipmapNearestFilter;return t;
}
function oval(parent,m,x,y,z,sx,sy,sz,n=8){
 const o=mesh(parent,new T.SphereGeometry(1,n,5),m,x,y,z);o.scale.set(sx,sy,sz);return o;
}
function segment(parent,m,x,y,z,top,bottom,length,depth=1,n=7){
 const o=mesh(parent,cyl(top,bottom,length,n),m,x,y,z);o.scale.z=depth;return o;
}
export function createAstronaut(scene){
 const root=new T.Group();scene.add(root);root.visible=false;
 const suit=mat(0xe4ddca,{map:suitTexture()}),rubber=mat(0x45473e,{map:texture(992,'#aaa291')}),visor=mat(0x26373e,{roughness:.8,metalness:.08}),visorShine=mat(0x718c91,{emissive:0x263a42,emissiveIntensity:.3}),trim=mat(0x936348),metal=mat(0x5c6358),lamp=mat(0xd0c5a3,{emissive:0xffe6ad,emissiveIntensity:0}),backLight=mat(0x8eaa78,{emissive:0x8eaa78,emissiveIntensity:.55});
 const body=new T.Group();root.add(body);
 // Sloping shoulders, narrow hips, rounded pressure suit.
 segment(body,suit,0,1.05,0,.285,.205,.48,.67,8);
 oval(body,suit,0,1.25,0,.284,.14,.19);
 oval(body,rubber,0,.77,0,.207,.12,.15);
 segment(body,rubber,0,1.37,0,.18,.21,.11,.93,10);
 // A spherical shell with a curved visor patch on its front (-Z).
 const helmet=new T.Group();body.add(helmet);helmet.position.set(0,1.57,-.018);
 oval(helmet,suit,0,0,0,.255,.255,.245,12);
 const glass=mesh(helmet,new T.SphereGeometry(1,10,5,Math.PI*1.14,Math.PI*.72,Math.PI*.29,Math.PI*.43),visor);
 glass.scale.set(.261,.261,.251);
 const shine=mesh(helmet,new T.SphereGeometry(1,6,2,Math.PI*1.22,Math.PI*.23,Math.PI*.38,.12),visorShine);
 shine.scale.set(.264,.264,.254);
 for(const sign of [-1,1]){const e=segment(helmet,metal,sign*.245,-.02,0,.075,.075,.04,1,8);e.rotation.z=Math.PI/2}
 // Life-support tank, separate cylinders, hoses, small status indicator.
 oval(body,metal,0,1.06,.22,.205,.31,.16,8);
 for(const sign of [-1,1]){
  segment(body,rubber,sign*.136,1.04,.31,.062,.062,.36,1,7);
  oval(body,trim,sign*.136,1.25,.31,.062,.055,.062,7);
 }
 mesh(body,box(.13,.085,.025),backLight,0,1.14,.381);
 segment(body,trim,0,.82,.22,.17,.17,.07,.8,8);
 const panel=mesh(body,box(.22,.15,.06),metal,0,1.13,-.199);
 mesh(body,box(.043,.027,.014),backLight,-.054,1.15,-.236);
 const lampBody=segment(body,metal,.105,1.25,-.186,.066,.075,.10,1,8);lampBody.rotation.x=Math.PI/2;
 const lens=segment(body,lamp,.105,1.25,-.246,.052,.052,.018,1,10);lens.rotation.x=Math.PI/2;
 const spot=new T.SpotLight(0xffedcd,0,24,.44,.58,1.65);
 spot.position.set(.105,1.25,-.263);root.add(spot);
 const target=new T.Object3D();target.position.set(.105,.18,-9);root.add(target);spot.target=target;
 let torch=false,asset=null,assetStatus='loading';
 function setFlashlight(on){torch=!!on;spot.intensity=torch?27:0;lamp.emissiveIntensity=torch?2.5:0;asset?.setFlashlight(torch)}
 const arms=[],legs=[];
 for(const sign of [-1,1]){
  const arm=new T.Group();body.add(arm);arm.position.set(sign*.265,1.24,0);arm.rotation.z=sign*.12;
  oval(arm,suit,sign*.035,-.035,0,.103,.12,.103);
  segment(arm,suit,sign*.042,-.16,0,.096,.073,.25,.93,7);
  oval(arm,rubber,sign*.047,-.30,0,.072,.077,.071,7);
  const fore=new T.Group();arm.add(fore);fore.position.set(sign*.047,-.30,0);
  segment(fore,suit,0,-.11,0,.077,.09,.22,.9,7);
  oval(fore,rubber,0,-.258,-.02,.079,.095,.073,7);arms.push({arm,fore,sign});
  const leg=new T.Group();body.add(leg);leg.position.set(sign*.115,.76,0);
  segment(leg,suit,0,-.15,0,.123,.093,.29,.88,7);
  const shin=new T.Group();leg.add(shin);shin.position.set(0,-.29,0);
  oval(shin,rubber,0,0,0,.09,.088,.088,7);
  segment(shin,suit,0,-.15,0,.10,.079,.29,.9,7);
  oval(shin,rubber,0,-.36,-.055,.111,.105,.174,8);legs.push({leg,shin});
 }
 loadAstronautAsset(root).then(model=>{asset=model;assetStatus='loaded';body.visible=false;asset.setFlashlight(torch);console.info('User FBX astronaut loaded: 770 triangles');}).catch(error=>{assetStatus='fallback';console.warn('Astronaut asset unavailable, using procedural backup',error)});
 let time=0;
 function update(dt,speed,options={}){
  if(asset){asset.update(dt,speed,options);return;}
  const amp=clamp(speed/2.5)*.62;time+=dt*(2+speed*2.7);body.position.y=-Math.abs(Math.sin(time))*.025*amp;body.rotation.z=Math.sin(time)*amp*.035;
  for(let i=0;i<2;i++){const a=Math.sin(time+i*Math.PI)*amp;arms[i].arm.rotation.x=a*.68;arms[i].fore.rotation.x=-.13-Math.max(0,-a)*.48;legs[i].leg.rotation.x=-a;legs[i].shin.rotation.x=Math.max(0,a)*.85}
 }
 return {root,update,setFlashlight,get flashlight(){return torch},get assetStatus(){return assetStatus}};
}
