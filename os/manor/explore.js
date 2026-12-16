import * as T from '../../vendor/three/three.min.js';
import {buildSuite} from './suites.js';
import {buildRoom} from './furniture.js';
import {detectGPU} from '../w3d-gpu.js';

const gpu=await detectGPU();
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));

// 軟體繪圖時，第一張的材質會同步等顯卡。讓使用者先操作房間與家具入口，
// 等著色器完成再逐一查詢和上傳。換房或離開後不再碰舊場景的資源。
async function prepare(renderer,scene,camera,current){
  await pause(0);
  if(!current())return;
  renderer.compile(scene,camera);
  const gl=renderer.getContext();
  const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(sync){
    gl.flush();
    try{
      const until=performance.now()+15000;
      while(current()&&performance.now()<until){
        await pause(24);
        if(!current()||gl.getSyncParameter(sync,gl.SYNC_STATUS)===gl.SIGNALED)break;
      }
    }finally{gl.deleteSync(sync);}
  }
  for(const program of [...renderer.info.programs]){
    if(!current())return;
    program.getUniforms();
    program.getAttributes();
    await pause(0);
  }
  if(!current())return;
  const maps=new Set();
  scene.traverseVisible(obj=>{
    const map=obj.material?.map;
    if(map?.image?.width&&map.image.height&&map.image.complete!==false)maps.add(map);
  });
  for(const map of maps){
    if(!current())return;
    renderer.initTexture(map);
    await pause(0);
  }
}

const spacing=5.55;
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
  canvas.tabIndex=0;
  const camera=new T.PerspectiveCamera(55,1,.05,45);
  const ray=new T.Raycaster();
  const floor=new T.Plane(vector(0,1,0),0);
  const home=vector(0,4.75,10.7), eye=vector(0,1.65,4.8);
  const pressed=new Set();
  const root=stage.parentElement;
  const views=[...root.querySelectorAll('#views button')];
  let suite=false, view=1, paused=false, ambientTimer, time=0;
  function slide(index){
    view=clamp(index,0,2);
    home.x=spacing*(view-1);
    views.forEach((b,i)=>b.setAttribute('aria-pressed',String(view===i)));
    overview();
  }
  views.forEach((b,i)=>b.addEventListener('click',()=>slide(i)));
  const still=()=>reduced.matches || document.documentElement.classList.contains('wk-lite');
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
  const free=(x,z)=> Math.abs(x)<=(suite?7.85:4) && z>=-4 && z<=5 &&
    !world.obstacles.some(([cx,cz,w,d])=>Math.abs(x-cx)<w&&Math.abs(z-cz)<d);

  function schedule(){needsProjection=true;enqueue();}
  function enqueue(){
    if(alive && !paused && world && !frame && !document.hidden)frame=requestAnimationFrame(draw);
  }
  let needsProjection=true, preparing=false, rendered=false;
  function draw(now){
    frame=0;
    clearTimeout(ambientTimer);
    if(!stage.clientWidth||!stage.clientHeight)return;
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
    if(still()||camera.position.distanceToSquared(goal)<.0001)camera.position.copy(goal);
    else {camera.position.lerp(goal,1-Math.exp(-dt*11));schedule();}
    camera.rotation.set(pitch,yaw,0,'YXZ');
    const w=stage.clientWidth,h=stage.clientHeight;
    const moving=frame!==0;
    camera.fov=suite && !walking?clamp(2*Math.atan(.259*h/w)*180/Math.PI,53,67):walking?73:clamp(2*Math.atan(.355*h/w)*180/Math.PI,44,84);
    camera.aspect=w/h;camera.updateProjectionMatrix();
    for(const mesh of world.cutaway)mesh.visible=camera.position.z<5.56;
    if(!preparing && world.animate && !still()){
      world.animate(Math.min(.125,(now-time)/1000));
      time=now;
      if(!moving)ambientTimer=setTimeout(enqueue,55);
    }
    if(preparing)camera.updateMatrixWorld();
    else {
      renderer.render(world.scene,camera);
      rendered=true;
      if(canvas.style.visibility==='hidden'){
        canvas.style.visibility='';
        stage.style.background='';
      }
    }
    if(!moving && !needsProjection)return;
    needsProjection=moving;
    const taken=[];
    // In overview retain every destination, even on short landscape screens.
    // In first person only show markers in the current field of view.

    world.anchors.forEach((anchor,i)=>{
      const p=anchor.clone().project(camera);
      let x=(p.x+1)*w/2,y=(1-p.y)*h/2;
      const pin=pins[i];
      const outside=p.z<0||p.z>1||x<18||x>w-18||y<12||y>h-24;
      const panorama=suite&&!walking;
      const adjacent=panorama&&Math.abs(anchor.x-camera.position.x)>spacing/2;
      x=clamp(x,41,w-41);
      y=clamp(y,21,h-43);
      const gap=panorama&&h>590?65:51;
      const overlaps=()=>taken.some(([a,b])=>Math.abs(a-x)<79&&Math.abs(b-y)<gap);
      // Keep labels separated on compact screens, even for closely spaced objects
      // such as the laptop and its stool. Leave the neighbouring views unlabelled.
      if(panorama&&!outside&&!adjacent){
        if(w<=h || h>590)y=Math.min(y,h-(h>590?193:134));
        if(overlaps()){
          const cx=x,cy=y,direction=x<w*.5?-1:1;
          for(let step=1;step<=6&&overlaps();step++){
            x=clamp(cx+direction*step*12,42,w-42);
            if(overlaps()){x=cx;y=cy-step*12;}
            if(overlaps())y=cy;
          }
        }
      }
      if(!walking&&!suite&&overlaps()){
        for(const [a,b] of taken){
          if(Math.abs(a-x)<79&&Math.abs(b-y)<51)y=b+52<h-42?b+52:b-52;
        }
      }
      const hidden=(walking||suite)&&(outside||adjacent||overlaps());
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
    renderer.setPixelRatio(Math.min(suite?1.65:2,devicePixelRatio,Math.sqrt((suite?970000:1350000)/(w*h))));
    renderer.setSize(w,h,false);schedule();
  }
  function overview(){
    walking=false;pressed.clear();path=[];yaw=0;pitch=suite?-.052:-.25;eye.set(home.x,1.65,4.8);
    root.classList.remove('walking');
    release();stick.hidden=reset.hidden=true;schedule();
  }
  function walk(){
    if(!walking){walking=true;root.classList.add('walking');pitch=-.13;stick.hidden=reset.hidden=false;}
    path=[];schedule();
  }
  function pick(event){
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera({x:2*(event.clientX-rect.left)/rect.width-1,y:1-2*(event.clientY-rect.top)/rect.height},camera);
    const hit=ray.intersectObjects(world.scene.children,false).find(h=>h.object.isMesh&&!world.cutaway.includes(h.object)&&(!h.object.material.transparent||h.object.userData.target>=0));
    const index=hit?.object.userData.target;
    if(index>=0){pins[index].click();return;}
    if(hit && hit.object!==world.floor && hit.point.y>.1)return;
    const dest=ray.ray.intersectPlane(floor,new T.Vector3());
    if(!dest||Math.abs(dest.x)>(suite?8:5)||dest.z>6||dest.z< -5)return;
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
    if(suite&&!walking&&(drag.sliding||Math.abs(x)>Math.abs(y))){
      drag.sliding=true;
      home.x=clamp((view-1-x/stage.clientWidth)*spacing,-spacing,spacing);
      schedule();return;
    }
    if(!walking){walk();drag.pitch=pitch;}
    yaw=drag.yaw+x*.006;
    pitch=clamp(drag.pitch+y*.005,-1.21,.95);schedule();
  });
  canvas.addEventListener('pointerup',e=>{
    if(!drag||!e.isPrimary)return;
    if(drag.sliding){
      const shift=e.clientX-drag.x;
      slide(view+(Math.abs(shift)>32?-Math.sign(shift):0));
    }else if(!drag.moved)pick(e);
    drag=null;
  });
  canvas.addEventListener('lostpointercapture',()=>{if(drag?.sliding)slide(view);drag=null;});
  function keydown(e){
    if(!alive||e.ctrlKey||e.altKey||e.metaKey)return;
    const k=e.key.toLowerCase();
    if(!keys.has(k))return;
    e.preventDefault();pressed.add(k);walk();
  }
  function stop(){release();pressed.clear();path=[];drag=null;cancelAnimationFrame(frame);clearTimeout(ambientTimer);frame=0;}
  function disposeRoom(){
    if(!world)return;
    const resources=new Set();
    world.scene.traverse(o=>{
      if(o.geometry&&!o.isSprite)resources.add(o.geometry);
      if(o.material){resources.add(o.material);if(o.material.map)resources.add(o.material.map);}
    });
    resources.forEach(r=>r.dispose());world.dispose?.();world=null;
  }
  function dispose(){
    alive=false;stop();observer.disconnect();disposeRoom();renderer.dispose();
    stage.style.background='';
    window.removeEventListener('keydown',keydown);
  }
  reset.addEventListener('click',overview);
  window.addEventListener('keydown',keydown);
  window.addEventListener('keyup',e=>pressed.delete(e.key.toLowerCase()));
  window.addEventListener('blur',stop);
  window.addEventListener('focus',schedule);
  document.addEventListener('visibilitychange',()=>document.hidden?stop():schedule());
  document.addEventListener('wos:hidden',()=>{paused=true;stop();});
  document.addEventListener('wos:shown',()=>{paused=false;schedule();});
  reduced.addEventListener?.('change',schedule);
  window.addEventListener('pagehide',e=>{if(!e.persisted)dispose();});
  canvas.addEventListener('webglcontextlost',()=>{if(alive){dispose();fallback();}});
  const observer=new ResizeObserver(resize);
  observer.observe(stage);
  return {
    show(room,links,mode){
      stop();disposeRoom();
      suite=!!room.views;
      if(!suite||root.dataset.room!==room.id)view=1;
      home.set(0,suite?1.92:4.75,suite?5.15:10.7);
      canvas.setAttribute('aria-label',suite?'左右滑動切換視角，點地面走動，拖曳環視':'拖曳轉動視角，點擊地面走動或用方向鍵移動');
      world=suite?buildSuite(room.id,mode):buildRoom(room.id);pins=links;
      for(const pin of pins)pin.hidden=true;
      stage.replaceChildren(canvas,...pins,stick,reset);
      slide(view);camera.position.copy(home);resize();
      // 第一次繪製後共用材質程式。切換燈光時不能隱藏正在接收手勢的畫布。
      preparing=gpu.soft && !rendered;
      if(preparing){
        const target=world;
        const current=()=>alive && world===target;
        canvas.style.visibility='hidden';
        stage.style.background='var(--scenery) center / cover';
        prepare(renderer,target.scene,camera,current)
          .catch(()=>{ /* 正式繪製會重試 */ })
          .finally(()=>{if(current()){preparing=false;schedule();}});
      }
    },
    dispose
  };
}
