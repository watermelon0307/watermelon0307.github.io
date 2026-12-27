import * as T from '../../../vendor/three/three.min.js';
import {stage} from '../living/orbit.mjs';
import {kit,batches} from '../living/toy-kit.mjs';
import {cheeseCat} from '../living/cheese-cat.mjs';
import {room} from './room-fittings.mjs';
import {accessories} from './room-tools.mjs';

const clamp=n=>Math.min(1,Math.max(0,n)),sin=Math.sin;
const smooth=n=>n*n*(3-2*n);
function pose(rig,tools,mode,t,still){
  const {hands,eyes,ears,cap,neck}=rig;
  const rest=mode==='rest',read=mode==='read',draw=mode==='draw',write=mode==='write'||draw;
  const type=mode==='type',music=mode==='listen',done=mode==='done';
  const pulse=t%5.92,flip=read?smooth(clamp((pulse-4.86)/1.03)):0;
  const reach=Math.sin(Math.PI*flip);
  tools.fold.visible=flip>0&&flip<1;
  tools.fold.rotation.z=.064+2.988*flip;
  const curl=-.123+.143*sin(t*4.7);
  const sx=draw?.255*sin(t*2.62):.169*sin(t*1.88),sz=draw?.139*sin(t*5.24):.064*sin(t*12);
  tools.pencil.position.set(.424+sx,.189,-.156+sz);
  tools.pencil.rotation.y=curl;
  const breath=sin(t*2.29),tilt=sin(t*1.37),nod=sin(t*4.71);
  neck.position.y=2.32+(rest?-.265+.049*breath:.023*breath);
  neck.rotation.x=rest?.438:read?.282+.061*tilt:write?.313+.016*nod:type?.196:music?.084*nod:-.02+.035*breath;
  neck.rotation.y=read?.158*sin(t*2.57):write?.139+.07*sx:type?.09*sin(t*2.655):music?.156*tilt:.082*tilt;
  neck.rotation.z=music?.125*nod:rest?-.193:done?.142:read?-.058+.04*reach:.043*sin(t*1.861);
  cap.rotation.z=-.33-.075*tilt;
  const blink=(t+.791)%4.12;
  for(let i=0;i<2;i++){
    const s=i*2-1,h=hands[i];
    eyes[i].scale.y=rest||music?.052:Math.max(.054,Math.min(1,Math.abs(blink-.103)/.103));
    ears[i].rotation.z=-s*(.425+(rest?.116:.061*sin(t*3.21+i)));
    h.position.y=2.07;
    h.rotation.set(.098,s*.117,s*.075);
    if(done){
      h.rotation.x=-.79+.063*nod;
      h.rotation.y=s*(.586+.18*breath);
    }else if(type){
      h.rotation.x=.092+.136*sin(12.91*t+i*Math.PI);
      h.rotation.y=-s*.138+.121*tilt;
    }else if(read){
      h.rotation.x=i?-.032-reach*.61:.003;
      h.rotation.y=i?.27-reach*.639:.124;
    }else if(write&&i){
      h.rotation.x=-.266+.046*sin(t*11);
      h.rotation.y=sx+.024;
      h.position.z=.71+sz;
    }else if(rest)h.rotation.y=-s*.311;
    else if(music)h.rotation.x=.046+.108*sin(t*4.71+i*Math.PI);
    if(!(write&&i))h.position.z=.58;
  }
  if(still)tools.fold.visible=false;
}

// 每次計時段改變由外部明確切換。暫停、減少動態效果、畫面離屏或視窗隱藏時停止動畫。
export function atelier(canvas,fail,ready){
  const {renderer,cam,world,scene}=stage(canvas);
  const k=kit(),set=k.group(world);
  const clock=room(set,k);
  const rig=cheeseCat(world,k);
  const tools=accessories(world,k,rig.head);
  const release=batches(world);
  const day=new T.DirectionalLight(0xfff1d5,1.706),rim=new T.DirectionalLight(0xffecc2,1.96);
  day.position.set(-5.2,8,4);rim.position.set(2,3,-4);
  const bulb=new T.PointLight(0xffc462,3.183,5.93,1.4);bulb.position.set(-1.836,2.723,1.633);
  scene.add(new T.HemisphereLight(0xfff9ee,0xffdbc7,1.614),day,rim,bulb);
  const quiet=matchMedia('(prefers-reduced-motion: reduce)');
  let mode='',paused,live=true,inside=true,first=true,dirty=true,frame=0,last=0,t=0,resize=true;
  function size(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return false;
    const full=canvas.parentElement.classList.contains('is-full'),ratio=w/h;
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,2,Math.sqrt(935000/(w*h))));
    renderer.setSize(w,h,false);
    const span=Math.max(full?8.218:5.82,(full?8.65:8.86)/ratio);
    const wide=full&&ratio>1.177;
    cam.top=span/2;cam.bottom=-cam.top;cam.right=span*ratio/2;cam.left=-cam.right;
    const x=wide?-Math.min(6,span*ratio*.214):.136;
    const y=full?(wide?3.05:3.114+span*.086):2.859;
    cam.position.set(x+1.869,y+4.127,15.21);
    cam.lookAt(x,y,.476);cam.updateProjectionMatrix();
    canvas.parentElement.classList.toggle('is-side',wide);
    return true;
  }
  const request=()=>{if(!frame&&live&&inside&&!document.hidden)frame=requestAnimationFrame(render);};
  const wake=()=>{dirty=true;last=0;request();};
  function render(ms){
    frame=0;
    if(!live||!inside||document.hidden)return;
    const still=quiet.matches||paused;
    if(!dirty&&still)return;
    if(!dirty&&ms-last<(mode==='ready'||mode==='rest'?98:55)){request();return;}
    if(resize){if(!size())return;resize=false;}
    dirty=false;
    if(!still&&last)t+=Math.max(0,Math.min(.095,(ms-last)/1000));
    last=ms;
    clock(new Date());
    pose(rig,tools,mode,quiet.matches?0:t,quiet.matches);
    try{renderer.render(scene,cam);}catch{fail();return;}
    if(first){first=false;ready();}
    if(!still)request();
  }
  const view=new IntersectionObserver(([e])=>{inside=e.isIntersecting;wake();});
  const bounds=new ResizeObserver(()=>{resize=true;wake();});
  bounds.observe(canvas);view.observe(canvas);
  canvas.addEventListener('webglcontextlost',fail);
  quiet.addEventListener('change',wake);
  document.addEventListener('visibilitychange',wake);
  return {
    change(act,held){
      if(mode===act&&paused===held)return;
      if(mode!==act)t=0;
      mode=act;paused=held;tools.choose(act);wake();
    },
    dispose(){
      if(!live)return;
      live=false;cancelAnimationFrame(frame);view.disconnect();bounds.disconnect();
      canvas.removeEventListener('webglcontextlost',fail);
      document.removeEventListener('visibilitychange',wake);
      quiet.removeEventListener('change',wake);
      release();k.dispose();renderer.dispose();renderer.forceContextLoss();
    }
  };
}
