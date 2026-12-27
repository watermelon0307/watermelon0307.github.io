import * as T from '../../../vendor/three/three.min.js';

// 只在視角、大小或貼圖改變時繪製。不開常駐動畫，離開頁面時釋放所有貼圖和事件。
export function stage(canvas){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if(!gl)throw Error('WebGL 2');
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-4,4,4,-4,.1,70);
  const world=new T.Group();scene.add(world);
  return {renderer,scene,cam,world};
}
export function orbit(canvas,{renderer,scene,cam,world},{target,vertical,horizontal,open,lookup,release,nested=false,yaw=.25,pitch=.49,minTilt=.14,maxTilt=1.26}){
  let angle=yaw,tilt=pitch,zoom=1,raf=0,drag=null;
  function render(){
    raf=0;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    renderer.setSize(width,height,false);
    const scale=Math.max(vertical,horizontal*height/width)/zoom;
    cam.left=-scale*width/(2*height);cam.right=-cam.left;cam.top=scale/2;cam.bottom=-scale/2;
    cam.position.set(16*Math.sin(angle)*Math.cos(tilt),16*Math.sin(tilt),16*Math.cos(angle)*Math.cos(tilt)).add(target);
    cam.lookAt(target);cam.updateProjectionMatrix();renderer.render(scene,cam);
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(render);}
  const resize=new ResizeObserver(schedule);resize.observe(canvas);render();
  function start(e){
    if(drag||e.button>0)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,angle,tilt};canvas.setPointerCapture(e.pointerId);
  }
  function move(e){
    if(e.pointerId!==drag?.id)return;
    angle=drag.angle+(drag.x-e.clientX)*.013;
    tilt=T.MathUtils.clamp(drag.tilt+(e.clientY-drag.y)*.007,minTilt,maxTilt);
    schedule();
  }
  function end(e){
    if(e.pointerId!==drag?.id)return;
    const click=Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7;
    drag=null;if(!click||e.type==='pointercancel')return;
    const b=canvas.getBoundingClientRect(),ray=new T.Raycaster();
    ray.setFromCamera({x:(e.clientX-b.left)/b.width*2-1,y:1-(e.clientY-b.top)/b.height*2},cam);
    const hit=ray.intersectObjects(world.children,nested)[0],key=hit&&lookup(hit);
    if(key)open(key);
  }
  const events={pointerdown:start,pointermove:move,pointerup:end,pointercancel:end};
  for(const [event,fn] of Object.entries(events))canvas.addEventListener(event,fn);
  return {
    // 照片只含場景，捨去貼在上面的按鈕與氣泡。不用為了拍照一直保留繪圖緩衝區。
    shot(){
      if(raf)cancelAnimationFrame(raf);
      render();
      const copy=document.createElement('canvas');
      copy.width=canvas.width;copy.height=canvas.height;
      copy.getContext('2d').drawImage(canvas,0,0);
      return copy;
    },
    refresh:schedule,rotate:n=>{angle+=n;schedule();},zoom:n=>{zoom=T.MathUtils.clamp(zoom+n,.76,1.65);schedule();},
    reset:()=>{angle=yaw;tilt=pitch;zoom=1;schedule();},
    dispose(){
      for(const [event,fn] of Object.entries(events))canvas.removeEventListener(event,fn);
      resize.disconnect();cancelAnimationFrame(raf);release();renderer.dispose();
    }
  };
}
