import * as T from 'three';
import {V,mat,mesh,box,cyl,texture,clamp} from './util.js?v=4';

// Low-resolution painted suit on a small articulated PS1-style mesh.
function suitTexture(){const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d');g.fillStyle='#b9b29a';g.fillRect(0,0,32,32);g.fillStyle='#938e7c';for(let i=0;i<32;i+=8){g.fillRect(0,i,32,1);g.fillRect(i,0,1,32)}g.fillStyle='#544d43';g.fillRect(0,29,32,3);g.fillStyle='#d5ccad';g.fillRect(3,3,12,8);g.fillStyle='#7d6044';g.fillRect(21,3,7,3);g.fillStyle='#6b695e';g.fillRect(22,17,6,9);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.magFilter=T.NearestFilter;t.minFilter=T.NearestMipmapNearestFilter;return t}
export function createAstronaut(scene){const root=new T.Group();scene.add(root);root.visible=false;
 const suit=mat(0xe4ddca,{map:suitTexture(),roughness:1,metalness:0}),rubber=mat(0x47443c,{map:texture(992,'#aaa291'),roughness:1}),visor=mat(0x252f35,{roughness:.8,metalness:.08}),visorShine=mat(0x798a88,{roughness:1}),trim=mat(0x9b6244,{roughness:1}),lamp=mat(0xc9bb77,{emissive:0xa5ad62,emissiveIntensity:1});
 const torso=mesh(root,box(.48,.57,.30),suit,0,1.04,0);mesh(root,box(.45,.15,.29),rubber,0,.69,0);mesh(root,box(.35,.47,.23),rubber,0,1.08,.24);mesh(root,box(.09,.29,.26),trim,-.18,1.06,.24);mesh(root,box(.08,.07,.08),lamp,.1,1.19,.385);
 const helmet=mesh(root,new T.SphereGeometry(.31,8,5),suit,0,1.56,0);helmet.scale.set(1,.95,1);mesh(root,box(.42,.22,.11),visor,0,1.59,-.245);mesh(root,box(.25,.035,.01),visorShine,-.035,1.65,-.306);
 const arms=[],legs=[];for(const sign of [-1,1]){
  const arm=new T.Group();root.add(arm);arm.position.set(sign*.30,1.28,0);mesh(arm,box(.18,.31,.20),suit,0,-.17,0);mesh(arm,box(.17,.18,.18),rubber,0,-.38,0);arms.push(arm);
  const leg=new T.Group();root.add(leg);leg.position.set(sign*.14,.73,0);mesh(leg,box(.22,.34,.23),suit,0,-.19,0);mesh(leg,box(.20,.25,.23),suit,0,-.45,0);mesh(leg,box(.24,.16,.34),rubber,0,-.64,-.045);legs.push(leg);
 }
 let time=0;function update(dt,speed){time+=dt*(2+speed*2.7);const amp=clamp(speed/2.5)*.58;for(let i=0;i<2;i++){const a=Math.sin(time+i*Math.PI)*amp;arms[i].rotation.x=a*.8;legs[i].rotation.x=-a}torso.rotation.z=Math.sin(time)*amp*.045}
 return {root,update};
}
