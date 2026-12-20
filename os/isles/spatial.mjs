import * as T from '../../vendor/three/three.min.js';
import {studio} from './landscape.mjs';

// Loaded only after opting into exploration on a browser with WebGL2.
export function spatial(canvas,context,{touched,xrState,lost}){
  const renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:false,powerPreference:'low-power'});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-8,8,8,-8,.05,180);
  const ground=new T.Plane(new T.Vector3(0,1,0),0),aim=new T.Raycaster(),point=new T.Vector3();
  const rig=new T.Group(),eye=new T.PerspectiveCamera(65,1,.06,135);
  scene.add(rig);rig.add(eye);
  const bodies=new Map();
  let view,layoutKey,width=1,height=1,dead=false,inVR=false,session,latest,focus;
  let ratio=1,samples=0,cost=0,zoomed=false;
  function contextLost(e){
    e.preventDefault();
    if(!dead)lost();
  }
  canvas.addEventListener('webglcontextlost',contextLost);
  function resize(w,h,dpr){
    width=w;height=h;
    ratio=Math.min(dpr,zoomed?1:1.8);
    if(inVR)return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w,h,false);
  }
  function show(model,actors,center,zoom,overview,yaw){
    const id=JSON.stringify(model.layout);
    if(layoutKey!==id){
      view?.destroy();bodies.clear();
      view=studio(T,scene,model.layout);
      layoutKey=id;
    }
    view.lamps(model.lit);
    latest=model;
    focus=center;
    const present=new Set(),labels=[];
    if(!inVR){
      const aspect=width/height;
      const half=overview?Math.max(33,34/aspect):Math.max(6.65,7.46/aspect)/zoom;
      camera.top=half;camera.bottom=-half;camera.left=-half*aspect;camera.right=half*aspect;
      const u=overview?0:center.x,v=overview?0:center.z;
      const depth=overview?12:32;
      camera.position.set(u+Math.sin(yaw)*depth,overview?57:32,v+Math.cos(yaw)*depth);
      camera.lookAt(u,overview?.45:.82,v);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
    for(const {x,z,hop,p} of actors){
      present.add(p.id);
      let b=bodies.get(p.id);
      const mine=p.id===model.me;
      if(!b||b.outfit!==p.avatar){
        if(b)view.release(b.mesh);
        b={mesh:view.traveler(p.avatar,mine),outfit:p.avatar};
        bodies.set(p.id,b);
      }
      b.mesh.position.set(x,hop,z);
      b.mesh.rotation.y=inVR?Math.atan2(center.x-x,center.z-z):yaw-.24;
      b.mesh.visible=!(inVR&&mine);
      if(!inVR){
        point.set(x,2+hop,z).project(camera);
        labels.push({p,x:(1+point.x)*width/2,y:(1-point.y)*height/2});
      }
    }
    for(const [id,b] of bodies)if(!present.has(id)){view.release(b.mesh);bodies.delete(id);}
    if(inVR){
      rig.position.set(center.x,0,center.z);
    }else{
      const start=performance.now();
      renderer.render(scene,camera);
      if(samples>0)cost+=performance.now()-start;
      if(++samples===14&&cost>13*28&&ratio>1){
        zoomed=true;resize(width,height,1);renderer.render(scene,camera);
      }
    }
    return labels;
  }
  function intersect(){
    if(!aim.ray.intersectPlane(ground,point))return null;
    return {x:Math.round(point.x),z:Math.round(point.z)};
  }
  function pick(x,y){
    aim.setFromCamera({x:x/width*2-1,y:1-y/height*2},camera);
    return intersect();
  }
  const controllers=[];
  let active;
  function aimVR(hand){
    if(!hand?.visible)return null;
    hand.updateWorldMatrix(true,false);
    aim.ray.origin.setFromMatrixPosition(hand.matrixWorld);
    aim.ray.direction.set(0,0,-1).transformDirection(hand.matrixWorld);
    return intersect();
  }
  function select(event){
    const hand=event.target;
    if(dead||!inVR||!latest||session?.visibilityState==='hidden')return;
    active=hand;
    const hit=aimVR(hand);
    if(hit)touched(hit,true);
  }
  function vrLoop(){
    if(dead||!inVR||!view||!latest)return;
    if(!active?.visible)active=controllers.find(o=>o.visible);
    const pos=aimVR(active);
    view.cursor.visible=!!pos;
    if(pos)view.cursor.position.set(pos.x,0,pos.z);
    renderer.render(scene,eye);
  }
  function end(){
    if(!session)return;
    session=null;inVR=false;
    if(dead)return;
    renderer.setAnimationLoop(null);
    if(view)view.cursor.visible=false;
    for(const hand of controllers){
      hand.removeEventListener('selectstart',select);
      rig.remove(hand);
    }
    active=null;
    controllers.length=0;
    renderer.xr.enabled=false;
    resize(width,height,ratio);
    xrState(false);
  }
  async function vr(){
    if(session)return session.end();
    if(dead||!view||!focus||!navigator.xr)throw Error('unavailable');
    // A headset session is requested only by a direct user gesture. Pose,
    // eye and input data never leave this renderer. Only virtual grid
    // coordinates chosen with select are passed back to the normal controls.
    const s=await navigator.xr.requestSession('immersive-vr',{requiredFeatures:['local-floor']});
    if(dead){await s.end();return;}
    session=s;
    try{
      renderer.xr.enabled=true;
      renderer.xr.setReferenceSpaceType('local-floor');
      for(let i=0;i<2;i++){
        const hand=renderer.xr.getController(i);
        hand.addEventListener('selectstart',select);
        controllers.push(hand);rig.add(hand);
      }
      await renderer.xr.setSession(s);
      if(dead||session!==s){await s.end().catch(()=>{});return;}
      s.addEventListener('end',end,{once:true});
      if(s.visibilityState==='hidden')throw Error('hidden');
      inVR=true;
      xrState(true);
      renderer.setAnimationLoop(vrLoop);
    }catch(e){
      await s.end().catch(()=>{});
      end();
      throw e;
    }
  }
  function destroy(){
    dead=true;
    if(session){
      session.removeEventListener('end',end);
      session.end().catch(()=>{});
      session=null;
    }
    renderer.setAnimationLoop(null);
    for(const hand of controllers)hand.removeEventListener('selectstart',select);
    canvas.removeEventListener('webglcontextlost',contextLost);
    view?.destroy();bodies.clear();scene.clear();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return {resize,frame:show,pick,vr,destroy};
}
