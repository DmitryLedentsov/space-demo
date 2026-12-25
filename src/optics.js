import * as T from 'three';
import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

// PSX stays the final display treatment. Optical effects operate on the sharp
// linear beauty buffer and its actual depth, not a screen-space tilt-shift stripe.
export const LOOKS=[
 {name:'PSX',blur:0,radius:0,grade:0,fog:1,bloom:.25},
 {name:'PSX + ДИОРАМА',blur:.58,radius:2.6,grade:.30,fog:.9,bloom:.30,miniature:true},
 {name:'PSX + МАКРО',blur:.79,radius:4.1,grade:.43,fog:.8,bloom:.31,miniature:true},
 {name:'PSX + СУМЕРКИ',blur:.55,radius:3.5,grade:.12,fog:1.35,bloom:.39}
];
export function createBeautyTarget(renderer){
 const target=new T.WebGLRenderTarget(1,1,{type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true,stencilBuffer:false});
 target.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
 target.depthTexture.minFilter=target.depthTexture.magFilter=T.NearestFilter;
 return target;
}
const vertex='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const fragment="\nvarying vec2 vUv;\nuniform sampler2D beauty,depthMap;\nuniform mat4 inverseProjection,cameraWorld;\nuniform vec3 eye,sunDir,centers[3],tints[3];\nuniform float radii[3];\nuniform vec2 pixel;\nuniform float nearPlane,farPlane,focus,amount,radius,grade,fog,miniature,surfaceMix;\nfloat zAt(vec2 uv){float d=texture2D(depthMap,uv).r;return nearPlane*farPlane/max(.00001,farPlane-d*(farPlane-nearPlane));}\nfloat coc(float z){\n if(z>farPlane*.48)return 0.;\n float nearBlur=1.-smoothstep(focus*.36,focus*.82,z);\n float farBlur=smoothstep(focus*1.25,focus*3.1,z);\n if(miniature>.5){\n  float farReturn=1.-smoothstep(max(24.,focus*2.3),max(55.,focus*4.8),z);\n  farBlur=smoothstep(focus*1.30,focus*2.30,z)*farReturn*surfaceMix;\n }\n return max(nearBlur,farBlur)*amount;\n}\nvoid tap(vec2 offset,float z,float b,inout vec3 sum,inout float total){\n vec2 uv=clamp(vUv+offset,pixel*.5,vec2(1.)-pixel*.5);\n float sz=zAt(uv);\n float similar=1.-smoothstep(max(.25,z*.045),max(1.0,z*.17),abs(sz-z));\n float w=similar*smoothstep(0.,max(.001,b*.6),coc(sz));\n sum+=texture2D(beauty,uv).rgb*w;total+=w;\n}\nvec3 haze(vec3 col,vec3 ray,float limit){\n for(int i=0;i<3;i++){\n  float r=radii[i],outer=r+12.;\n  vec3 o=eye-centers[i];\n  float b=dot(o,ray),disc=b*b-dot(o,o)+outer*outer;\n  if(disc<=0.)continue;\n  float root=sqrt(disc),a=max(0.,-b-root),e=min(limit,-b+root);\n  if(e<=a)continue;\n  float stepLen=(e-a)/6.,optical=0.,light=0.;\n  for(int j=0;j<6;j++){\n   vec3 p=o+ray*(a+(float(j)+.5)*stepLen);\n   float height=max(0.,length(p)-r);\n   float density=exp(-height/3.5)*max(0.,1.-height/12.);\n   optical+=density*stepLen;\n   light+=density*stepLen*(.10+.90*smoothstep(-.25,.6,dot(normalize(p),sunDir)));\n  }\n  float lit=light/max(.001,optical);\n  float opacity=min(.32,1.-exp(-optical*.022*fog));\n  float forward=pow(max(0.,dot(ray,sunDir)),5.);\n  vec3 scatter=tints[i]*(.08+.54*lit)+vec3(.20,.13,.06)*forward*lit;\n  col=mix(col,scatter,opacity);\n }\n return col;\n}\nvoid main(){\n float z=zAt(vUv),b=coc(z);\n vec3 sharp=texture2D(beauty,vUv).rgb,col=sharp;\n if(b>.005){\n  vec2 r=pixel*radius*sqrt(b);vec3 sum=sharp;float total=1.;\n  tap(r*vec2(1.,0.),z,b,sum,total);tap(r*vec2(-1.,0.),z,b,sum,total);\n  tap(r*vec2(0.,1.),z,b,sum,total);tap(r*vec2(0.,-1.),z,b,sum,total);\n  tap(r*vec2(.707,.707),z,b,sum,total);tap(r*vec2(-.707,.707),z,b,sum,total);\n  tap(r*vec2(.707,-.707),z,b,sum,total);tap(r*vec2(-.707,-.707),z,b,sum,total);\n  col=mix(sharp,sum/total,b*.9);\n }\n vec4 p=inverseProjection*vec4(vUv*2.-1.,1.,1.);\n vec3 viewRay=normalize(p.xyz/p.w);\n vec3 ray=normalize((cameraWorld*vec4(viewRay,0.)).xyz);\n col=haze(col,ray,z/max(.001,-viewRay.z));\n float lum=dot(col,vec3(.2126,.7152,.0722));\n col=mix(col,mix(vec3(lum),col,1.10)*vec3(1.045,1.025,.96),grade);\n gl_FragColor=vec4(max(col,vec3(0.)),1.);\n}";
export class SpaceOptics extends Pass{
 constructor(renderer,scene,camera,worlds,sunDir){
  super();this.camera=camera;this.scene=scene;this.beauty=createBeautyTarget(renderer);this.look=LOOKS[0];this.focus=12;
  this.u={beauty:{value:null},depthMap:{value:null},inverseProjection:{value:camera.projectionMatrixInverse},cameraWorld:{value:camera.matrixWorld},eye:{value:camera.position},sunDir:{value:sunDir},centers:{value:worlds.map(w=>w.center)},tints:{value:worlds.map(w=>new T.Color(w.sky))},radii:{value:worlds.map(w=>w.radius)},pixel:{value:new T.Vector2(1,1)},nearPlane:{value:camera.near},farPlane:{value:camera.far},focus:{value:12},amount:{value:0},radius:{value:0},grade:{value:0},fog:{value:1},miniature:{value:0},surfaceMix:{value:1}};
  this.material=new T.ShaderMaterial({uniforms:this.u,vertexShader:vertex,fragmentShader:fragment,depthTest:false,depthWrite:false,toneMapped:false});
  this.quad=new FullScreenQuad(this.material);
 }
 setSize(w,h){w=Math.max(1,Math.floor(w));h=Math.max(1,Math.floor(h));this.beauty.setSize(w,h);this.u.pixel.value.set(1/w,1/h)}
 setEnvironment(height){this.u.surfaceMix.value=1-T.MathUtils.smoothstep(height,12,48)}
 setFocus(point,dt){this.camera.updateMatrixWorld();const view=point.clone().applyMatrix4(this.camera.matrixWorldInverse);const distance=Math.max(1,-view.z);this.focus=T.MathUtils.lerp(this.focus,distance,1-Math.exp(-dt*7))}
 render(renderer,writeBuffer,readBuffer){
  const u=this.u,l=this.look;renderer.setRenderTarget(this.beauty);const gl=renderer.getContext();if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Optics depth framebuffer incomplete');renderer.clear();renderer.render(this.scene,this.camera);u.beauty.value=this.beauty.texture;u.depthMap.value=this.beauty.depthTexture;u.focus.value=this.focus;u.amount.value=l.blur;u.radius.value=l.radius;u.grade.value=l.grade;u.fog.value=l.fog;u.miniature.value=l.miniature?1:0;
  renderer.setRenderTarget(this.renderToScreen?null:writeBuffer);this.quad.render(renderer);
 }
 dispose(){this.beauty.dispose();this.material.dispose();this.quad.dispose()}
}
