// 只在打開起司銀行時載入。靜止時不重繪，切換物件後只播放一段短動作。
import * as T from '../../../vendor/three/three.min.js';
import {stage} from '../living/orbit.mjs';
import {kit,batches} from '../living/toy-kit.mjs';
import {counter,chizu,strongbox,jar,purse,journal,printer} from './room-objects.mjs';

const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
const initial=[.119,.488];
export function buildRoom(canvas,choose,fail,show){
  const {renderer,scene,cam,world}=stage(canvas),k=kit();
  renderer.setPixelRatio(Math.min(2,Math.max(1.65,window.devicePixelRatio||1)));
  const ray=new T.Raycaster(),target=new T.Vector3(0,2.066,0);
  const fill=new T.HemisphereLight(0xfffaf8,0xffe3ce,2.02);
  const key=new T.DirectionalLight(0xfff5e6,1.76);
  const edge=new T.DirectionalLight(0xffebe4,1.6);
  key.position.set(-4.4,7,6.2);edge.position.set(4,6,-5);
  scene.add(fill,key,edge);
  key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-7.6,right:7.6,top:7,bottom:-7,near:.2,far:25});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.radius=3.4;key.shadow.normalBias=.025;key.shadow.bias=-.00036;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  counter(world,k);
  const acts={
    accounts:strongbox(world,k),desk:chizu(world,k),funds:jar(world,k),
    bank:purse(world,k),journal:journal(world,k),review:printer(world,k)
  };
  const disposeBatches=batches(world);
  const clock=Object.fromEntries(Object.keys(acts).map(s=>[s,0]));
  let [yaw,tilt]=initial,zoom=1,drag=null,ready=false,shown=true,raf=0,dirty=true;
  let tab='desk',progress=0,reduced=true,disposed=false,started=0,from;
  const on=()=>{if(!disposed&&!raf&&shown&&!document.hidden)raf=requestAnimationFrame(update);};
  function update(time){
    raf=0;
    if(disposed||!shown||document.hidden)return;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    if(canvas.width!==Math.floor(w*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
    const duration=570,part=reduced||!started?1:clamp((time-started)/duration,0,1);
    if(dirty){
      const ease=1-Math.pow(1-part,3);
      for(const [id,act] of Object.entries(acts)){
        const value=id===tab?1:0;
        clock[id]=part===1?value:from[id]+(value-from[id])*ease;
        act(clock[id],progress);
      }
      renderer.shadowMap.needsUpdate=true;
      dirty=part<1;
    }
    const width=Math.max(11.9,9.03*w/h)/zoom;
    cam.right=width/2;cam.left=-cam.right;cam.top=width*h/(2*w);cam.bottom=-cam.top;
    cam.position.set(18*Math.sin(yaw)*Math.cos(tilt),18*Math.sin(tilt),18*Math.cos(yaw)*Math.cos(tilt)).add(target);
    cam.lookAt(target);cam.updateProjectionMatrix();
    try{renderer.render(scene,cam);if(!ready)show();ready=true;}catch{fail();return;}
    if(dirty)on();
  }
  function rotate(x,y){
    yaw=clamp(x,-.66,.66);tilt=clamp(y,.14,.79);on();
  }
  function start(e){
    if(drag||e.button!==0||!ready)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,tilt,moved:false};
    canvas.setPointerCapture(e.pointerId);
  }
  function move(e){
    if(!drag||e.pointerId!==drag.id)return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(x,y)<6)return;
    drag.moved=true;
    rotate(drag.yaw-x*2.4/canvas.clientWidth,drag.tilt+y*1.35/canvas.clientHeight);
  }
  function up(e){
    if(!drag||e.pointerId!==drag.id)return;
    move(e);const tap=!drag.moved;drag=null;
    if(!tap||e.type!=='pointerup'||!ready)return;
    const rect=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2),cam);
    const hits=ray.intersectObjects(world.children,true);
    for(const hit of hits){
      let pick,visible=true;
      for(let n=hit.object;n;n=n.parent){
        if(!n.visible){visible=false;break;}
        if(n.userData.tab)pick=n.userData.tab;
      }
      if(!visible)continue;
      if(pick)choose(pick);
      break;
    }
  }
  function action(key){
    switch(key){
      case 'ArrowLeft':rotate(yaw-.155,tilt);break;
      case 'ArrowRight':rotate(yaw+.155,tilt);break;
      case 'ArrowUp':rotate(yaw,tilt+.119);break;
      case 'ArrowDown':rotate(yaw,tilt-.119);break;
      case '+':case '=':zoom=Math.min(1.43,zoom+.14);on();break;
      case '-':zoom=Math.max(.85,zoom-.14);on();break;
      case 'Home':zoom=1;rotate(...initial);break;
      default:return false;
    }
    return true;
  }
  const keydown=e=>{if(action(e.key))e.preventDefault();};
  const events={pointerdown:start,pointermove:move,pointerup:up,pointercancel:up,lostpointercapture:up,keydown,webglcontextlost:fail};
  for(const [type,fn] of Object.entries(events))canvas.addEventListener(type,fn);
  const resize=new ResizeObserver(on);
  resize.observe(canvas);
  const view=new IntersectionObserver(([entry])=>{shown=entry.isIntersecting;on();});
  view.observe(canvas);
  document.addEventListener('visibilitychange',on);
  return {
    set(id,ratio,still){
      if(tab!==id||!ready||still!==reduced){
        started=ready&&!still?performance.now():0;
        from={...clock};
      }
      reduced=still;tab=id;progress=ratio;
      dirty=true;on();
    },
    action,
    dispose(){
      disposed=true;cancelAnimationFrame(raf);
      for(const [type,fn] of Object.entries(events))canvas.removeEventListener(type,fn);
      document.removeEventListener('visibilitychange',on);
      view.disconnect();resize.disconnect();
      disposeBatches();k.dispose();key.shadow.dispose();
      renderer.dispose();renderer.forceContextLoss();
    }
  };
}
