import * as T from '../../../vendor/three/three.min.js';
import {cardMeshes,qualities,width,height} from './card-solid.mjs';

// 長形柔光箱在亮面形成反射，霧面散光，珠光依視角分色。金邊和浮雕用實際曲面法線著色。
const vertexShader=`
varying vec3 vNormal;
varying vec3 vEye;
varying vec2 vUV;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  vNormal=normalMatrix*normal;
  vEye=-p.xyz;
  vUV=uv;
  gl_Position=projectionMatrix*p;
}`;
const fragmentShader=`
uniform sampler2D printMap;
uniform float metal;
uniform float rough;
uniform float film;
varying vec3 vNormal;
varying vec3 vEye;
varying vec2 vUV;
void main(){
  vec3 N=normalize(vNormal);
  vec3 V=normalize(vEye);
  vec3 R=reflect(-V,N);
  float f=1.-clamp(dot(N,V),0.,1.);
  float spec=pow(f,5.);
  vec3 key=normalize(vec3(-.6,.86,.95));
  float fill=.74+.24*max(0.,dot(N,key))+.17*max(0.,dot(N,normalize(vec3(.4,-.1,1.))));
  float spread=.055+rough*rough*.36;
  float x=R.x+R.y*.48;
  float stripe=1.-smoothstep(.016,.016+spread,abs(x+.56));
  float strip2=1.-smoothstep(.015,.015+spread,abs(x-.94));
  float upper=smoothstep(-.48,1.,R.y);
  if(metal>.5){
    float reflection=.23+.34*upper+1.9*stripe+1.8*strip2;
    reflection+=.78*smoothstep(.02,.42,R.x-R.y)+.85*pow(max(0.,dot(R,key)),16.);
    vec3 tint=mix(vec3(.87,.43,.115),vec3(1.,.81,.425),smoothstep(-.2,.87,R.y));
    vec3 gold=tint*reflection+.29*spec+vec3(.09,.039,.002)*fill;
    gl_FragColor=vec4(pow(gold,vec3(.454545)),1.);
  }else{
    vec3 tex=pow(texture2D(printMap,vUV).rgb,vec3(2.2));
    vec3 rgb=tex*fill*(1.-.12*f);
    float frosted=1.-rough;
    vec3 light=vec3(1.,.992,.95);
    float reflection=.014*upper+.115*stripe+.075*strip2+.21*spec;
    if(film>.5){
      float phase=7.9*(x-.53*R.y)+vUV.x*2.1-vUV.y*.41;
      vec3 hues=.5+.5*cos(phase+vec3(.3,2.4,4.5));
      light=mix(light,1.74*hues,.56);
      rgb+=hues*(.044+.14*f);
    }
    rgb+=light*reflection*frosted;
    float grain=fract(sin(dot(floor(vUV*vec2(1264.,800.)),vec2(28.82,74.13)))*3252.62);
    rgb*=1.+(grain-.5)*rough*.047;
    gl_FragColor=vec4(pow(max(rgb,vec3(0.)),vec3(.454545)),1.);
  }
}`;

export function mountCard(canvas,gl,prints,finish,lose){
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:true});
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(26,1,10,800);
  const body=new T.Group();
  const maps=prints.map(cv=>{
    const map=new T.CanvasTexture(cv);
    map.flipY=false;map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    return map;
  });
  const shapes=cardMeshes().map((m,i)=>{
    const geo=new T.BufferGeometry();
    for(const [name,k] of [['position',3],['normal',3],['uv',2]]){
      if(m[name])geo.setAttribute(name,new T.BufferAttribute(m[name],k));
    }
    geo.setIndex(new T.BufferAttribute(m.index,1));
    const mat=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{
      printMap:{value:maps[i]||maps[0]},metal:{value:i>=2?1:0},rough:{value:qualities[finish].roughness},
      film:{value:finish==='foil'?1:0}
    }});
    const part=new T.Mesh(geo,mat);
    body.add(part);
    return part;
  });
  scene.add(body);
  let w=0,h=0;
  canvas.addEventListener('webglcontextlost',lose);
  function draw({yaw,pitch,roll}){
    const cw=Math.max(1,canvas.clientWidth),ch=Math.max(1,canvas.clientHeight);
    if(cw!==w||ch!==h){
      w=cw;h=ch;
      renderer.setPixelRatio(Math.min(2.6,Math.max(1.5,window.devicePixelRatio||1)));
      renderer.setSize(w,h,false);
      cam.aspect=w/h;
      cam.position.z=Math.max(width/(.88*cam.aspect),height/.72)/(2*Math.tan(cam.fov*Math.PI/360));
      cam.updateProjectionMatrix();
    }
    body.rotation.set(pitch,yaw,roll,'ZXY');
    renderer.render(scene,cam);
  }
  return {draw,destroy(){
    canvas.removeEventListener('webglcontextlost',lose);
    for(const part of shapes){part.geometry.dispose();part.material.dispose();}
    for(const map of maps)map.dispose();
    renderer.dispose();
    if(!gl.isContextLost())renderer.forceContextLoss();
  }};
}
