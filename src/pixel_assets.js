import * as T from 'three';
import {mat} from './util.js?v=4';

const urls={
 'tree-lichen':new URL('../assets/pixel/tree-lichen.png',import.meta.url).href,
 'tree-willow':new URL('../assets/pixel/tree-willow.png',import.meta.url).href,
 'tree-amber':new URL('../assets/pixel/tree-amber.png',import.meta.url).href,
 'fern':new URL('../assets/pixel/fern.png',import.meta.url).href,
 'ground':new URL('../assets/pixel/ground.png',import.meta.url).href,
 'cap':new URL('../assets/pixel/cap.png',import.meta.url).href,
 'gill':new URL('../assets/pixel/gill.png',import.meta.url).href,
 'stem':new URL('../assets/pixel/stem.png',import.meta.url).href,
 'stone':new URL('../assets/pixel/stone.png',import.meta.url).href
};
// Real authored RGBA PNGs. Preserve nearest sampling and the existing retro renderer.
export function pixelMat(name,opts={},fallback=null,repeat=null){
 const m=mat(0xffffff,{...opts,map:fallback});
 const url=urls[name];if(!url)throw Error('Unknown pixel asset '+name);
 const t=new T.TextureLoader().load(url,loaded=>{
  m.map=loaded;m.needsUpdate=true;
 },undefined,error=>console.warn('Pixel asset failed:',name,error));
 t.colorSpace=T.SRGBColorSpace;t.magFilter=T.NearestFilter;t.minFilter=T.NearestMipmapLinearFilter;
 if(repeat){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(...repeat)}
 return m;
}
export function pixelFoliage(kind,fallback){
 const colors=kind==='rust'?[0xc8b69b,0xc0ad8e,0xd1bb93]:[0xffffff,0xffffff,0xffffff];
 return ['tree-lichen','tree-willow','tree-amber'].map((name,i)=>pixelMat(name,{color:colors[i],alphaTest:.49,side:T.DoubleSide,roughness:1},fallback));
}
