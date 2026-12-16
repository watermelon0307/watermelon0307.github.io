import * as T from '../../vendor/three/three.min.js';
import {buildSet,fov} from './rooms-models.js';
import {cutaway,floorData} from './cutaway.js';
import {gpu,prepare} from './prepare.js';

// Share a single WebGL context between all five interiors, including a swipe.
// The outgoing room keeps its unlit design render while the next set is loaded.
export function roomStage(){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  const canvas=renderer.domElement;
  canvas.setAttribute('aria-hidden','true');
  canvas.className='room-view';
  const camera=new T.PerspectiveCamera(fov,941/1672,.05,35);
  const ray=new T.Raycaster(),pointer=new T.Vector2();
  let request,pending=null,world=null,view=null,paused=false,still=false,drag=0,drifting=0,t=0;
  let initial=true,preparing=false;
  let frame=0,timer=0,last=0,serial=0,lost=false;
  const compact=navigator.deviceMemory<=4||document.documentElement.classList.contains('wk-lite');
  function stop(){
    cancelAnimationFrame(frame);clearTimeout(timer);
    frame=timer=0;
  }
  function loop(){
    if(preparing||frame||!world||paused||lost)return;
    clearTimeout(timer);
    frame=requestAnimationFrame(draw);
  }
  function draw(now){
    frame=0;
    if(!world||paused||lost)return;
    const dt=Math.min(.08,(now-last)/1000);last=now;
    if(!still)t+=dt;
    drifting=still?0:T.MathUtils.damp(drifting,drag,16,dt);
    // Only the camera moves. A common convergence plane keeps each object
    // under its label without turning the room or introducing a joystick.
    camera.position.set(drifting+(still?0:.035*Math.sin(t*.54)),still?0:.012*Math.sin(t*.63),0);
    camera.lookAt(0,0,-6.15);
    world.update(still?0:t,drifting);
    renderer.render(world.scene,world.camera||camera);
    if(!still)timer=setTimeout(loop,Math.abs(drifting-drag)>.01?0:43);
  }
  function resize(){
    if(!view)return;
    const w=view.clientWidth,h=view.clientHeight;
    if(!w||!h)return;
    const scale=Math.min(2,devicePixelRatio,Math.sqrt((compact?660000:1250000)/(w*h)));
    world.resize?.(w,h);
    renderer.setSize(Math.round(w*scale),Math.round(h*scale),false);
    loop();
  }
  const observer=new ResizeObserver(resize);
  function detach(){
    preparing=false;serial++;request?.abort();pending=null;stop();observer.disconnect();
    canvas.remove();view=null;world?.dispose();world=null;
  }
  async function mount(node,id,night,reduced,step){
    detach();
    if(!node)return;
    pending=[node,id,night,reduced,step];
    if(lost)return;
    const images=Array.from(node.querySelectorAll('img')),ticket=serial;
    const single=node.classList.contains('portrait');
    request=new AbortController();
    const {signal}=request;
    const floors=await Promise.all(images.map(async img=>{
      await img.decode();
      return single?null:floorData(img,signal);
    }));
    if(ticket!==serial||!node.isConnected||lost)return;
    // Yield to the compositor before creating buffers for the next room.
    await new Promise(done=>requestAnimationFrame(done));
    if(ticket!==serial||!node.isConnected||lost)return;
    still=reduced;drag=0;drifting=still?0:-step*.19;last=performance.now()-16;
    world=single?buildSet(id,images[0],night):cutaway(floors);
    // 編譯期間保留原始插畫與入口。切層、換房或失去繪圖環境後，
    // 舊的非同步工作不得再掛回畫布或改動下一間房的排程。
    if(gpu.soft && initial){
      preparing=true;
      const current=()=>ticket===serial && node.isConnected && !lost;
      try { await prepare(renderer,world.scene,world.camera||camera,current); }
      catch { /* 正式繪製會重試 */ }
      if(!current())return;
      preparing=false;
      initial=false;
      last=performance.now()-16;
    }
    view=node;observer.observe(node);
    resize();
    if(!paused){stop();draw(performance.now());}
    if(single)images[0].after(canvas);else node.prepend(canvas);
    pending=null;
  }
  function pick(x,y){
    if(!world?.targets||lost||!view)return;
    const rect=canvas.getBoundingClientRect();
    pointer.set(2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height);
    ray.setFromCamera(pointer,camera);
    const hit=ray.intersectObjects(world.targets,false)[0];
    const app=hit?.object.userData.app;
    return app&&view.querySelector('a[data-source="'+app+'"]');
  }
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();lost=true;stop();canvas.hidden=true;
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    lost=false;canvas.hidden=false;
    if(pending&&pending[0].isConnected)mount(...pending).catch(()=>detach());
    else resize();
  });
  return {
    mount,pick,detach,
    light(dark){world?.setNight?.(dark);loop();},
    slide(amount){drag=T.MathUtils.clamp(amount,-1,1)*.37;if(!still)loop();},
    pause(value){paused=value;if(paused)stop();else loop();},
    reduce(value){still=value;loop();},
    dispose(){detach();renderer.dispose();}
  };
}
