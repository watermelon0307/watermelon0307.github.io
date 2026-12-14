// Dimensioned in metres, y up. Bake static parts into one draw per finish and
// interaction group. Sprite lights and particle layers stay independent.
import * as T from '../../vendor/three/three.min.js';
import {cloth, mist, caustics, underLight, drift} from './atmosphere.js';

export const pi=Math.PI, tau=2*pi;
export const vec=(x,y,z)=>new T.Vector3(x,y,z);
export function interior(water,night){
  let seed=22358;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const scene=new T.Scene(), obstacles=[], anchors=[], cutaway=[], batches=new Map();
  const motion=[], clock={value:0}, ripples=water?caustics(rand):null;
  const shaded=(opts={})=>{
    const mat=new T.MeshPhongMaterial({shininess:20,specular:0x171d31,...opts});
    if(water)underLight(mat,ripples,clock);
    return mat;
  };
  const solid=shaded({vertexColors:true});
  const metal=shaded({color:water?0x95bde9:0xc8b797,specular:0xfff1da,shininess:34});
  const pearl=shaded({color:0xf2f5fc,specular:0x989caa,shininess:53});
  const glow=new T.MeshBasicMaterial({color:water?0x91ebff:night?0xffeac1:0xfffdf7});
  const glass=new T.MeshPhongMaterial({color:0xb1ddff,transparent:true,opacity:.19,specular:0xffffff,shininess:42,depthWrite:false});
  const shadow=new T.MeshBasicMaterial({map:cloth(128,128,c=>mist(c,64,64,64,'#0a0e39bb')),transparent:true,depthWrite:false});
  const lightMap=cloth(128,128,c=>{
    mist(c,64,64,64,'#ffffff61');mist(c,64,64,27,'#ffffffab');
  });
  const lightMat=new T.SpriteMaterial({map:lightMap,color:water?0x48bcff:0xffeacc,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
  function light(x,y,z,power,color,radius=4) {
    const l=new T.PointLight(color,power,radius,1.75);
    l.position.set(x,y,z);scene.add(l);
  }
  scene.add(new T.HemisphereLight(water?0x6499ff:night?0x9db3ff:0xf0f7ff,water?0x3055cf:night?0x9274cb:0xc7d2f3,water?.82:night?.47:1.97));
  const sun=new T.DirectionalLight(water?0x589aff:night?0x7a99ff:0xfff9ef,night?1.25:1.8);
  sun.position.set(-4,7,-3);scene.add(sun);
  const rim=new T.DirectionalLight(water?0x92cfff:night?0xaba1ff:0xc6deff,water?.74:night?.44:.76);
  rim.position.set(5,3,2);scene.add(rim);
  let group=-1, frame=new T.Matrix4();
  function at(x,y,z,yaw,draw){
    const prev=frame;
    frame=prev.clone().multiply(new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z));
    draw();frame=prev;
  }
  function item(i,x,y,z,draw){
    const prev=group;
    group=i;anchors[i]=vec(x,y,z).applyMatrix4(frame);draw();group=prev;
  }
  function block(x,z,w,d){
    const p=vec(x,0,z).applyMatrix4(frame);
    obstacles.push([p.x,p.z,w*.5+.19,d*.5+.19]);
  }
  function part(g,color,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    const mat=color.isMaterial?color:solid;
    if(mat===solid){
      const rgb=new T.Color(color);
      const a=new Float32Array(g.attributes.position.count*3);
      for(let i=0;i<a.length;i+=3)rgb.toArray(a,i);
      g.setAttribute('color',new T.BufferAttribute(a,3));
    }
    if(rx)g.rotateX(rx);
    if(ry)g.rotateY(ry);
    if(rz)g.rotateZ(rz);
    g.translate(x,y,z);g.applyMatrix4(frame);
    const key=group+'/'+mat.id+'/'+!!g.index;
    if(!batches.has(key))batches.set(key,{group,mat,parts:[]});
    batches.get(key).parts.push(g);
  }
  function box(c,x,y,z,w,h,d,r=0,rx=0,rz=0){
    const n=r?6:1;
    const geo=new T.BoxGeometry(w,h,d,n,n,n);
    if(r){
      const p=geo.attributes.position, norm=geo.attributes.normal;
      const v=vec(),inner=vec(),limit=vec(w/2-r,h/2-r,d/2-r);
      const min=limit.clone().negate();
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i);
        inner.copy(v).clamp(min,limit);
        v.sub(inner).normalize();
        norm.setXYZ(i,v.x,v.y,v.z);
        v.multiplyScalar(r).add(inner);
        p.setXYZ(i,v.x,v.y,v.z);
      }
    }
    part(geo,c,x,y,z,rx,0,rz);
  }
  // Choose tessellation by actual size. Tiny beads and stems far outnumber
  // cushions and furniture, but only span a few pixels in the overview.
  const segments=r=>r<=.03?8:r<.11?12:r<.32?20:32;
  function ball(c,x,y,z,a,b=a,d=a,rz=0){
    const n=segments(Math.max(a,b,d));
    part(new T.SphereGeometry(1,n,Math.ceil(n*.61)).scale(a,b,d),c,x,y,z,0,0,rz);
  }
  const ring=(c,x,y,z,r,t,rx=0,arc=tau)=>part(new T.TorusGeometry(r,t,t<.012?4:6,r<.34?segments(r):48,arc),c,x,y,z,rx);
  const cylinder=(c,x,y,z,t,b,h,rx=0,rz=0)=>part(new T.CylinderGeometry(t,b,h,segments(Math.max(t,b))),c,x,y,z,rx,0,rz);
  const lathe=(c,x,y,z,profile)=>part(new T.LatheGeometry(profile.map(pt=>new T.Vector2(...pt)),24),c,x,y,z);
  const panel=(c,x,y,z,w,h,rx=0)=>part(new T.PlaneGeometry(w,h),c,x,y,z,rx);
  function curve(c,r,points){
    const path=new T.CatmullRomCurve3(points.map(p=>vec(...p)));
    part(new T.TubeGeometry(path,Math.max(6,points.length*3),r,6,false),c);
  }
  const shade=(x,z,w,d,y=.012)=>panel(shadow,x,y,z,w,d,-pi/2);
  function halo(x,y,z,size){
    const sprite=new T.Sprite(lightMat);
    sprite.position.set(x,y,z).applyMatrix4(frame);
    sprite.scale.setScalar(size);scene.add(sprite);
  }
  function vase(x,y,z,s){
    lathe(pearl,x,y,z,[[0,0],[.086*s,0],[.115*s,.09*s],[.1*s,.18*s],[.042*s,.25*s],[.04*s,.33*s],[.051*s,.35*s]]);
    for(let j=0;j<11;j++){
      const a=j*2.4,dx=Math.sin(a)*(.09+rand()*.21)*s,dz=Math.cos(a)*.16*s,h=(.56+rand()*.34)*s;
      curve(water?0x43bab6:0x598a83,.004*s,[[x,y+.3*s,z],[x+dx*.45,y+h*.7,z+dz*.6],[x+dx,y+h,z+dz]]);
      for(let i=0;i<4;i++)ball(j%3?0x729798:0xb2c8b5,x+dx*(.62+i*.1),y+h*(.69+i*.08),z+dz*.8,.027*s,.057*s,.024*s,i%2?.64:-.74);
      ball(j%2?0xffe5ea:0xf7fafc,x+dx,y+h,z+dz,.039*s,.047*s,.039*s);
    }
  }
  function cup(x,y,z){
    cylinder(pearl,x,y+.01,z,.144,.1,.018);
    lathe(pearl,x,y+.017,z,[[0,0],[.048,0],[.078,.06],[.083,.127],[.075,.13],[.072,.07]]);
    cylinder(0x82503d,x,y+.138,z,.076,.076,.005);
    ring(metal,x,y+.144,z,.08,.003,pi/2);ring(pearl,x+.089,y+.092,z,.042,.009);
  }
  function books(x,y,z,count){
    for(let i=0;i<count;i++)at(x,y+i*.062,z,Math.sin(i*30+2)*.23,()=>{
      box([0x516887,0xcabbb1,0x99aece][i%3],0,.03,0,.43,.061,.32,.006);
      box(0xfbf3da,.008,.03,.008,.418,.043,.315);
    });
  }
  function finish(floor){
    for(const {mat,group,parts} of batches.values()){
      const mesh=new T.Mesh(T.mergeGeometries(parts),mat);
      mesh.userData.target=group;
      scene.add(mesh);
      for(const g of parts)g.dispose();
    }
    batches.clear();
    const particles=drift(scene,water,rand);
    return {
      scene,anchors,obstacles,cutaway,floor,
      animate(dt){clock.value+=dt;particles(clock.value,dt);for(const update of motion)update(clock.value);},
      dispose(){ripples?.dispose();}
    };
  }
  return {scene,motion,shaded,part,at,box,ball,lathe,cylinder,curve,ring,panel,shade,halo,light,metal,pearl,glow,glass,rand,item,block,vase,cup,books,finish};
}
