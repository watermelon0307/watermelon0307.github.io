import * as T from '../../vendor/three/three.min.js';
import {library,parts} from './miniature.mjs';
import {railway,blockParts,skies,railHeight,railInset} from './districts.mjs';
import {traveler,train,visitor} from './commuter.mjs';
import {light} from './engine.mjs';
import {pitch,lots,point,near,areas} from './grid.mjs';

export function street(canvas,context,lost,islands=null){
  const scene=new T.Scene(),renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:false,powerPreference:'low-power'});
  const camera=new T.OrthographicCamera(-8,8,8,-8,.1,168),ray=new T.Raycaster(),probe=new T.Vector3();
  const ground=new T.Plane(new T.Vector3(0,1,0),0);
  const lib=library(T),sky=new T.HemisphereLight(),sun=new T.DirectionalLight();
  scene.add(sun,sky);
  const water=lib.layer(scene),blocks=lib.layer(scene),track=lib.layer(scene);
  const car=lib.layer(scene,true),person=traveler(scene,lib),feet=lib.layer(person.group,true);
  const staticObjects=islands?[]:railway(),shadow=parts();
  shadow.drum('#516069',0,.023,0,.451,.033,.306);
  feet.put([shadow.list]);
  car.put([islands?islands.launch():train()]);
  let w=1,h=1,view='',colour='',steps,sign='',disposed=false,night=false;
  const cache=new Map();
  let guests,roster,orientation;
  function group(peers,angle){
    if(!peers?.length&&!guests)return;
    if(peers===roster&&orientation===angle)return;
    roster=peers;orientation=angle;
    guests??=lib.layer(scene,true);
    guests.put((peers||[]).map(p=>visitor(p,angle)));
  }
  function updateScene(city){
    const time=light(city);
    const seed=time.period+'-'+time.sky+'-'+(islands?islands.level(city):'');
    if(seed!==colour){
      colour=seed;
      const foggy=time.sky==='薄霧',rain=time.sky==='飄雨';
      const [back,haze,tide,lamp,hemi,shade,ambient,power]=skies[time.period];
      night=time.period===3;
      sky.color.set(hemi);sky.groundColor.set(shade);sky.intensity=ambient;
      sun.color.set(lamp);sun.intensity=power*(rain?.46:1);
      sun.position.set(time.period<2?-14:14,15,8);
      scene.background=new T.Color(rain?'#91adbe':back);
      scene.fog=new T.Fog(rain?'#a6b7ca':haze,foggy?55:60,foggy?73:rain?79:91);
      const model=parts();
      if(islands)islands.sea(model,city,tide,night);
      else{
        model.box(tide,98,-.77,67,450,.5,370);
        for(let i=0;i<160;i++){
          const x=i*17.53%265-36,z=i*23.926%29+126.812;
          model.box(night?'#365c7a':'#9edbd9',x,-.491,z,.85+i%3*.554,.029,.079);
        }
      }
      water.put([model.list]);
    }
    const changed=(islands?islands.revision(city):city.done.join(','))+'-'+night+'-'+(city.windowKey||'');
    if(changed!==sign){
      sign=changed;cache.clear();view='';
    }
  }
  function neighborhood(x,z,size,city){
    const a=Math.floor(x/pitch),b=Math.floor(z/pitch);
    const radius=Math.ceil((size+13)/pitch);
    const key=a+':'+b+':'+radius;
    if(key===view)return;
    view=key;
    const jobs=[staticObjects];
    for(const lot of islands?.blocks||lots){
      const dist=Math.max(Math.abs(lot.x/pitch-a),Math.abs(lot.z/pitch-b));
      if(dist>radius)continue;
      const detail=dist<2;
      const k=lot.x+':'+lot.z+':'+detail;
      if(!cache.has(k))cache.set(k,(islands?.blockParts||blockParts)(lot,city,night,detail));
      jobs.push(cache.get(k));
    }
    blocks.put(jobs);
  }
  function route(trail){
    if(steps===trail)return;
    steps=trail;
    const marker=parts();
    if(trail)for(const at of trail){
      const {x,z}=point(at);
      marker.drum('#ffab42',x,.104,z,.153,.067,.153,true);
    }
    track.put([marker.list]);
  }
  function resize(x,y,dpr){
    w=x;h=y;
    renderer.setPixelRatio(dpr);renderer.setSize(x,y,false);
  }
  function paint({city,x,z,angle,zoom,heading,stride,trail,ride}){
    if(disposed)return;
    updateScene(city);
    const aspect=w/h,sy=Math.max(6.9,Math.min(14,7.2/aspect))/zoom,sx=Math.min(36,sy*aspect);
    const height=sx/aspect;
    const rise=.72,base=Math.cos(rise)*58;
    neighborhood(x,z,Math.hypot(sx,height/Math.sin(rise)),city);
    camera.left=-sx;camera.right=sx;camera.top=height*1.19;camera.bottom=-height*.81;
    const focus=ride&&!islands?railHeight+1:1;
    camera.position.set(x+Math.sin(angle)*base,Math.sin(rise)*58+focus,z+Math.cos(angle)*base);
    camera.lookAt(x,focus,z);
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    lib.cut.value.set(x,focus,z).applyMatrix4(camera.matrixWorldInverse);
    person.dress(city.face);
    person.pose(x,z,heading,stride,city.waving);
    group(city.peers,angle);
    person.group.visible=!ride;
    if(islands)islands.moor(car.group,city,x,z,ride);
    else{
      const pin=near(city.at);
      const station=areas[pin?.kind===0?pin.area:0];
      car.group.position.set(ride?x:station.x+(station.x===165?-6.76:5.32),railHeight+.026,ride?z:station.z-railInset);
      car.group.rotation.y=ride?ride.angle:0;
    }
    route(trail);renderer.render(scene,camera);
  }
  function project(x,z,y=.18){
    probe.set(x,y,z).project(camera);
    return {x:(probe.x+1)*w/2,y:(1-probe.y)*h/2};
  }
  function tap(x,y){
    ray.setFromCamera({x:x/w*2-1,y:1-y/h*2},camera);
    if(!ray.ray.intersectPlane(ground,probe))return null;
    return {x:Math.round(probe.x),z:Math.round(probe.z)};
  }
  function contextLost(e){
    e.preventDefault();if(!disposed)lost();
  }
  canvas.addEventListener('webglcontextlost',contextLost);
  function dispose(){
    if(disposed)return;
    disposed=true;
    canvas.removeEventListener('webglcontextlost',contextLost);
    cache.clear();lib.dispose();renderer.dispose();
    context.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.width=canvas.height=0;
  }
  return {resize,paint,project,tap,dispose};
}
