// 使用和小金庫相同的立體造型，不存取錢包資料。
import * as T from '../../../vendor/three/three.min.js';
import {stage} from '../living/orbit.mjs';
import {kit} from '../living/toy-kit.mjs';
import {cheeseCat} from '../living/cheese-cat.mjs';
import {lips} from './lips.mjs';

export function avatar(canvas,state,cue,fail,ready){
  const {renderer,scene,cam,world}=stage(canvas);
  renderer.setSize(278,236,false);
  Object.assign(cam,{left:-3.33,right:3.33,top:2.82,bottom:-2.82});
  cam.position.set(0,3.53,12);
  cam.lookAt(0,2.527,0);cam.updateProjectionMatrix();
  const sun=new T.DirectionalLight(0xfff7ed,1.95),rim=new T.DirectionalLight(0xffedd5,1.55);
  sun.position.set(-4,6,6);rim.position.set(5,2,-4);
  scene.add(new T.HemisphereLight(0xfff7ee,0xffdfbe,1.89),sun,rim);
  const k=kit(),rig=cheeseCat(world,k),{cat,neck,eyes,ears,hands,cap,mouth}=rig;
  const {ball,group,ring,disk,shadow}=k;
  // 背景是鏡頭前的圓形小舞台，換膚和縮放不影響五官。
  const backdrop=k.face(world,0xffedc5,0,2.161,-2.25,2.417,.077);
  const border=ring(world,0xffcf70,0,2.161,-2.204,2.414,.044);
  backdrop.rotation.x=Math.PI/2;border.rotation.z=.11;
  disk(world,0xd68434,0,.185,0,1.953,.18);
  disk(world,0xffcb65,0,.30,0,2.04,.154);
  ring(world,0xffdb82,0,.303,0,1.977,.091,true);
  shadow(world,0,.38,-.145,3.85,2.89,.53);
  ball(cat,0xfff6dc,0,1.43,.37,.67,.807,.38);
  const tail=group(cat,.648,.65,-.432);
  k.path(tail,0xffab48,.266,[[0,0,0],[.61,.032,.053],[.991,.32,.135],[1.192,.755,.09],[1.274,1.245,.01]]);
  ball(tail,0xfff3cf,1.27,1.239,.01,.28,.341,.28);
  for(const side of [-1,1]){
    const paw=group(cat,side*.592,.712,.532);
    ball(paw,0xffefcb,0,0,0,.44,.367,.504);
    for(const x of [-1,0,1])ball(paw,0xfffbef,x*.187,-.047,.313,.17,.214,.185);
  }
  for(const [i,arm] of hands.entries()){
    const side=i?1:-1;
    arm.position.set(side*.698,1.828,.228);
    arm.rotation.order='YXZ';
    arm.rotation.y=side*.23;
  }
  const quiet=matchMedia('(prefers-reduced-motion: reduce)');
  let raf=0,last=-100,alive=true,visible=true,previous,phaseAt=0,opening=0,width=0,pose={x:0,y:0,z:0,ear:0,arm:0};
  const wake=()=>{if(!raf&&alive&&visible&&!document.hidden)raf=requestAnimationFrame(draw);};
  function draw(ms){
    raf=0;
    if(!alive||!visible||document.hidden)return;
    const mode=state.current,still=quiet.matches,changed=previous!==mode;
    const talk=mode==='talk',hear=mode==='listen',think=mode==='wait';
    if(!changed&&!still&&ms-last<(talk?32:49)){wake();return;}
    const dt=Math.max(1,Math.min(80,ms-last)),mix=still||!previous?1:1-Math.exp(-dt/98);
    last=ms;
    if(changed){phaseAt=ms;previous=mode;}
    const elapsed=(ms-phaseAt)/1000,t=still?0:ms/1000;
    const goal={
      x:hear?-.052:think?.078:talk?.044*Math.sin(t*6.1):.009,
      y:think?.25+.062*Math.sin(t*1.3):hear?-.103:.067*Math.sin(t*1.23),
      z:hear?.153:think?-.178:talk?-.074+.05*Math.sin(t*2.6):.032*Math.sin(t*2),
      ear:hear?.186:think?-.064:0,arm:talk?.99:hear?.62:0
    };
    for(const key in goal)pose[key]+=(goal[key]-pose[key])*mix;
    const lip=talk&&!still?lips(cue.current,ms):{open:0,width:0};
    const speed=still?1:1-Math.exp(-dt/31);
    opening+=(lip.open-opening)*speed;width+=(lip.width-width)*speed;
    mouth(opening,width);
    const blinkPhase=(t+1.35)%4.73;
    const blink=blinkPhase>.18?1:Math.max(.049,Math.abs(blinkPhase-.09)/.09);
    eyes.forEach(eye=>{eye.scale.y=blink*(hear?1.094:think?.823:1);});
    ears.forEach((ear,i)=>{
      const twitch=still?0:.081*Math.exp(-elapsed*3.31)*Math.sin(elapsed*24);
      ear.rotation.z=(i?-1:1)*(.425-pose.ear+twitch);
    });
    neck.rotation.set(pose.x,pose.y,pose.z);
    cap.rotation.z=-.33+.061*Math.sin(t*2.32);
    hands[0].rotation.x=.88+.047*Math.sin(t*2.1);
    hands[1].rotation.x=.88-pose.arm*1.43;
    hands[1].rotation.y=.23+pose.arm*(.715+.118*Math.cos(t*6.3));
    hands[1].rotation.z=.073+pose.arm*.21;
    tail.rotation.z=.106+.127*Math.sin(t*2.09);
    cat.position.y=.022*Math.sin(t*2.5);
    try{renderer.render(scene,cam);}catch{fail();return;}
    if(ready){ready();ready=null;}
    if(!still)wake();
  }
  const view=new IntersectionObserver(([item])=>{visible=item.isIntersecting;wake();});
  view.observe(canvas);
  canvas.addEventListener('webglcontextlost',fail);
  quiet.addEventListener('change',wake);
  document.addEventListener('visibilitychange',wake);
  state.wake=wake;wake();
  return ()=>{
    if(!alive)return;
    alive=false;cancelAnimationFrame(raf);state.wake=null;
    canvas.removeEventListener('webglcontextlost',fail);
    quiet.removeEventListener('change',wake);
    document.removeEventListener('visibilitychange',wake);
    view.disconnect();k.dispose();renderer.dispose();renderer.forceContextLoss();
  };
}
