import * as T from '../../vendor/three/three.min.js';
import {buildRoom} from './furniture.js';

const vector=(x,y,z)=>new T.Vector3(x,y,z);
const clamp=T.MathUtils.clamp;
const keys=new Set(['w','s','a','d','arrowup','arrowdown','arrowleft','arrowright']);

// A compact navigation grid for floor taps. Reject diagonals that clip a corner.
function route(start,end,free) {
  const grid=v=>[Math.round(v.x*4),Math.round(v.z*4)];
  const [tx,tz]=grid(end), [sx,sz]=grid(start);
  const queue=[{x:sx,z:sz}], seen=new Set([sx+','+sz]);
  let nearest=queue[0],best=Infinity;
  for(const node of queue) {
    const dist=(node.x-tx)**2+(node.z-tz)**2;
    if(dist<best){best=dist;nearest=node;}
    if(!dist)break;
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      const x=node.x+dx,z=node.z+dz,k=x+','+z;
      if(seen.has(k)||!free(x/4,z/4))continue;
      if(dx&&dz&&(!free(x/4,node.z/4)||!free(node.x/4,z/4)))continue;
      seen.add(k);queue.push({x,z,prev:node});
    }
  }
  const path=[];
  for(let n=nearest;n.prev;n=n.prev) path.push(vector(n.x/4,1.65,n.z/4));
  return path;
}

export function explore(stage, fallback) {
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false});
  const canvas=renderer.domElement;
  canvas.setAttribute('aria-label','拖曳轉動視角，點擊地面走動或用方向鍵移動');
  canvas.tabIndex=0;
  const camera=new T.PerspectiveCamera(55,1,.05,45);
  const ray=new T.Raycaster();
  const floor=new T.Plane(vector(0,1,0),0);
  const home=vector(0,4.75,10.7), eye=vector(0,1.65,4.8);
  const pressed=new Set();
  const reset=document.createElement('button');
  reset.className='overview';reset.textContent='回全景';
  const stick=document.createElement('div');
  stick.className='stick';
  stick.setAttribute('aria-hidden','true');
  const knob=document.createElement('i');
  stick.append(knob);
  let steerX=0, steerZ=0;
  function steer(e){
    const rect=stick.getBoundingClientRect();
    const dx=e.clientX-rect.left-rect.width/2,dz=e.clientY-rect.top-rect.height/2;
    const len=Math.max(24,Math.hypot(dx,dz));
    steerX=dx/len;steerZ=dz/len;
    knob.style.transform='translate('+steerX*22+'px,'+steerZ*22+'px)';
    path=[];schedule();
  }
  function release(){steerX=steerZ=0;knob.style.transform='';}
  stick.addEventListener('pointerdown',e=>{stick.setPointerCapture(e.pointerId);steer(e);});
  stick.addEventListener('pointermove',e=>{if(stick.hasPointerCapture(e.pointerId))steer(e);});
  stick.addEventListener('lostpointercapture',release);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let world, pins, yaw, pitch, path=[], walking=false, drag, frame=0, last=0, alive=true;
  const free=(x,z)=> Math.abs(x)<=4 && z>=-4 && z<=5 &&
    !world.obstacles.some(([cx,cz,w,d])=>Math.abs(x-cx)<w&&Math.abs(z-cz)<d);

  function schedule(){
    if(alive && world && !frame && !document.hidden)frame=requestAnimationFrame(draw);
  }
  function draw(now){
    frame=0;
    const dt=clamp((now-last)/1000,0,.05);last=now;
    const held=(a,b)=>Number(pressed.has(a)||pressed.has(b));
    const u=steerX+held('d','arrowright')-held('a','arrowleft');
    const v=steerZ+held('s','arrowdown')-held('w','arrowup');
    const step=dt*3.6/Math.max(1,Math.hypot(u,v));
    if(u||v){
      const x=eye.x+step*(u*Math.cos(yaw)+v*Math.sin(yaw));
      const z=eye.z+step*(v*Math.cos(yaw)-u*Math.sin(yaw));
      if(free(x,eye.z))eye.x=x;
      if(free(eye.x,z))eye.z=z;
      schedule();
    }else if(path.length){
      const next=path[path.length-1], dist=eye.distanceTo(next);
      if(reduced.matches){eye.copy(path[0]);path=[];}
      else if(dist<=step){eye.copy(next);path.pop();}
      else eye.lerp(next,step/dist);
      schedule();
    }
    const goal=walking?eye:home;
    if(reduced.matches||camera.position.distanceToSquared(goal)<.0001)camera.position.copy(goal);
    else {camera.position.lerp(goal,1-Math.exp(-dt*11));schedule();}
    camera.rotation.set(pitch,yaw,0,'YXZ');
    const w=stage.clientWidth,h=stage.clientHeight;
    camera.fov=walking?73:clamp(2*Math.atan(.355*h/w)*180/Math.PI,44,84);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    for(const mesh of world.cutaway)mesh.visible=camera.position.z<5.56;
    renderer.render(world.scene,camera);
    const taken=[];
    // In overview retain every destination, even on short landscape screens.
    // In first person only show markers in the current field of view.

    world.anchors.forEach((anchor,i)=>{
      const p=anchor.clone().project(camera);
      let x=(p.x+1)*w/2,y=(1-p.y)*h/2;
      const pin=pins[i];
      const outside=p.z<0||p.z>1||x<18||x>w-18||y<12||y>h-24;
      x=clamp(x,41,w-41);
      y=clamp(y,21,h-43);
      const overlaps=()=>taken.some(([a,b])=>Math.abs(a-x)<79&&Math.abs(b-y)<51);
      if(!walking&&overlaps()){
        for(const [a,b] of taken){
          if(Math.abs(a-x)<79&&Math.abs(b-y)<51)y=b+52<h-42?b+52:b-52;
        }
      }
      const hidden=walking&&(outside||overlaps());
      if(pin.hidden!==hidden)pin.hidden=hidden;
      if(!hidden){
        taken.push([x,y]);
        const left=Math.round(x)+'px', top=Math.round(y)+'px';
        if(pin.style.left!==left)pin.style.left=left;
        if(pin.style.top!==top)pin.style.top=top;
      }
    });
  }
  function resize(){
    const w=stage.clientWidth,h=stage.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio,Math.sqrt(1350000/(w*h))));
    renderer.setSize(w,h,false);schedule();
  }
  function overview(){
    walking=false;pressed.clear();path=[];yaw=0;pitch=-.25;eye.set(0,1.65,4.8);
    release();stick.hidden=reset.hidden=true;schedule();
  }
  function walk(){
    if(!walking){walking=true;pitch=-.13;stick.hidden=reset.hidden=false;}
    path=[];schedule();
  }
  function pick(event){
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera({x:2*(event.clientX-rect.left)/rect.width-1,y:1-2*(event.clientY-rect.top)/rect.height},camera);
    const hit=ray.intersectObjects(world.scene.children,false).find(h=>!world.cutaway.includes(h.object)&&!h.object.isSprite&&!h.object.material.transparent);
    const index=hit?.object.userData.target;
    if(index>=0){pins[index].click();return;}
    if(hit && hit.object!==world.floor && hit.point.y>.1)return;
    const dest=ray.ray.intersectPlane(floor,new T.Vector3());
    if(!dest||Math.abs(dest.x)>5||dest.z>6||dest.z< -5)return;
    walk();path=route(eye,dest,free);
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,yaw,pitch,moved:false};
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||!canvas.hasPointerCapture(e.pointerId))return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(x,y)<6)return;
    drag.moved=true;
    if(!walking){walk();drag.pitch=pitch;}
    yaw=drag.yaw+x*.006;
    pitch=clamp(drag.pitch+y*.005,-1.21,.95);schedule();
  });
  canvas.addEventListener('pointerup',e=>{
    if(!drag||!e.isPrimary)return;
    if(!drag.moved)pick(e);
    drag=null;
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  function keydown(e){
    if(!alive||e.ctrlKey||e.altKey||e.metaKey)return;
    const k=e.key.toLowerCase();
    if(!keys.has(k))return;
    e.preventDefault();pressed.add(k);walk();
  }
  function stop(){release();pressed.clear();path=[];drag=null;cancelAnimationFrame(frame);frame=0;}
  function disposeRoom(){
    if(!world)return;
    const resources=new Set();
    world.scene.traverse(o=>{
      if(o.isMesh)resources.add(o.geometry);
      if(o.material){resources.add(o.material);if(o.material.map)resources.add(o.material.map);}
    });
    resources.forEach(r=>r.dispose());world=null;
  }
  function dispose(){
    alive=false;stop();observer.disconnect();disposeRoom();renderer.dispose();
    window.removeEventListener('keydown',keydown);
  }
  reset.addEventListener('click',overview);
  window.addEventListener('keydown',keydown);
  window.addEventListener('keyup',e=>pressed.delete(e.key.toLowerCase()));
  window.addEventListener('blur',stop);
  document.addEventListener('visibilitychange',()=>document.hidden?stop():schedule());
  document.addEventListener('wos:hidden',stop);
  document.addEventListener('wos:shown',schedule);
  window.addEventListener('pagehide',e=>{if(!e.persisted)dispose();});
  canvas.addEventListener('webglcontextlost',()=>{if(alive){dispose();fallback();}});
  const observer=new ResizeObserver(resize);
  observer.observe(stage);
  return {
    show(id,links){
      stop();disposeRoom();
      world=buildRoom(id);pins=links;
      stage.replaceChildren(canvas,...pins,stick,reset);
      overview();camera.position.copy(home);resize();
    },
    dispose
  };
}
