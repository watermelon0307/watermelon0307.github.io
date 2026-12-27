import * as T from '../../../vendor/three/three.min.js';
import {stage,orbit} from '../living/orbit.mjs';
import {kit,batches} from '../living/toy-kit.mjs';
import {TIMES,LAND} from '../../pixel/isle.mjs';
import {friend,plant} from './habitat.mjs';
import {landmark} from './landmarks.mjs';

const tau=Math.PI*2;
const bounded=n=>Number.isFinite(n)?Math.min(1,Math.max(-1,n)):0;
const grass={dawn:0xacc96a,study:0xb1ce74,forest:0x80bf75,moon:0xb4abc8,muse:0xe4c079,fluff:0xcfcc80};
function ground(root,k,m){
  const {group,disk,ring,ball,box,shadow}=k,shore=group(root);
  shore.scale.z=.799;
  const land=LAND[m.theme]||LAND.milk,t=TIMES[m.time],winter=m.season==='winter';
  const leaf=land.grass||(winter?0xc9dfb8:m.season==='autumn'?0xd8cc71:grass[m.isle]);
  const sand=m.weather==='snow'?0xfefdf9:land.sand;
  const base=land.sea||t.sea;
  const sea=k.paint(base,{roughness:.23,emissive:new T.Color(base).multiplyScalar(.17)});
  box(root,sea,0,-1.119,0,95,.134,87);
  for(let i=0;i<27;i++){
    const a=i*2.4,r=5.639+i%4*.72;
    ball(root,t.sea2,Math.sin(a)*r,-1.045,Math.cos(a)*r,.14+i%4*.081,.014,.066);
  }
  disk(shore,sand,0,-.741,0,4.463,.677,4.7);
  ring(shore,sand,0,-.493,0,4.178,.363,true);
  disk(shore,leaf,0,-.184,0,3.961,.366,4.015);
  ring(shore,leaf,0,-.211,0,3.952,.208,true);
  ring(shore,t.sea2,0,-1.07,0,4.724,.129,true);
  for(let j=0;j<8;j++){
    const a=j*tau/8;
    ball(shore,j%2?0xcdad8b:0xf3d2ae,4.41*Math.cos(a),-.766,4.41*Math.sin(a),.292,.375,.333);
  }
  for(let i=0;i<21;i++){
    const a=i*2.39;
    const sprig=group(shore,3.684*Math.sin(a),.025,3.684*Math.cos(a));
    for(const j of [-1,0,1]){
      const leaf=ball(sprig,winter?0xfbf9eb:i%2?0x83b75b:0x709e61,.054*j,.068,0,.035,j?.087:.126,.041);
      leaf.rotation.z=-.59*j;
    }
    if(i%3===0)ball(sprig,0xffe484,0,.183,0,.062);
    shadow(sprig,0,.009,0,.481,.368,.19);
  }
}

function content(root,k,m){
  const size=.88+Math.max(0,Math.min(2,m.size||0))*.058,base=k.group(root);
  base.scale.setScalar(size);
  ground(base,k,m);
  // 立體平面由島的相對座標換算，使用者在像素模式搬動的物件會停在同一區。
  const spot=(u,v)=>k.group(base,3.999*bounded(u),0,3.143*bounded(v));
  for(const item of m.items){
    const prop=spot(item.u,item.v);
    prop.scale.setScalar(.91);
    landmark(prop,k,item,m.season);
  }
  for(const f of m.plants){
    const sprout=spot(f.u,f.v);
    sprout.userData.hit={i:f.i};
    sprout.scale.setScalar(.914);
    plant(sprout,k,f);
  }
  m.folk.forEach((f,i)=>{
    const pos=[[0,.163],[.31,-.041],[-.377,.055],[.624,.203],[-.682,.018]][i%5];
    const person=spot(...pos);
    person.userData.hit={who:f.who};
    person.rotation.y=i%2?-.267:.312;
    person.scale.setScalar(.809);
    friend(person,k,f);
  });
}

export function island(canvas,m,open){
  const system=stage(canvas),{scene,world}=system,k=kit();
  const night=m.time==='night';
  const key=new T.DirectionalLight(night?0xffdca2:0xfff2cc,night?1.61:2.181);
  key.position.set(-4,8,6);
  const rim=new T.DirectionalLight(night?0x9bc0ff:0xffe49c,1.49);rim.position.set(4,4,-4);
  scene.add(key,rim,new T.HemisphereLight(night?0xd7e3ff:0xfff8ec,0xffd8aa,night?1.086:1.729));
  content(world,k,m);
  const clear=batches(world);
  const lookup=hit=>{
    let node=hit.object;
    while(node){if(node.userData.hit)return node.userData.hit;node=node.parent;}
  };
  return orbit(canvas,system,{
    target:new T.Vector3(0,-.236,0),horizontal:10.422,vertical:7.291,
    yaw:.155,pitch:.591,minTilt:.13,maxTilt:1.413,nested:true,lookup,open,
    release(){clear();k.dispose();}
  });
}
