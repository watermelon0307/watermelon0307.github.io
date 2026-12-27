import {width,height,bevel,padLayout} from './card-solid.mjs';
import {reduced} from '../../core/ui.mjs';

const pi=Math.PI;
const poses={
  front:{yaw:0,pitch:0,roll:0},
  angle:{yaw:-.36,pitch:.22,roll:-.085},
  edge:{yaw:-1.26,pitch:.19,roll:-.07},
  back:{yaw:pi,pitch:0,roll:0}
};
const delta=v=>Math.atan2(Math.sin(v),Math.cos(v));
const clamp=v=>Math.max(-.95,Math.min(.95,v));

// 無 WebGL 時疊合正反印面和薄金邊。貓掌另畫在副本，避免汙染輸出貼圖。
function layered(host,[front,reverse]){
  const card=document.createElement('div'),back=document.createElement('canvas');
  card.className='le-proof-stack';
  back.width=reverse.width;back.height=reverse.height;
  const g=back.getContext('2d');
  g.drawImage(reverse,0,0);
  g.translate(back.width/2,back.height/2);
  g.scale(-back.width/(width-2*bevel),-back.height/(height-2*bevel));
  for(const [x,y,rx,ry,a] of padLayout){
    const light=g.createLinearGradient(x+rx,y+ry,x-rx,y-ry);
    ['#db9747','#ffefaf','#dda14c','#ffde8e','#c58c3e'].forEach((c,i)=>light.addColorStop(i/4,c));
    g.fillStyle=light;g.beginPath();g.ellipse(x,y,rx,ry,a,0,2*pi);g.fill();
  }
  for(let i=-5;i<=5;i++){
    const edge=document.createElement('i');
    edge.style.transform='translateZ('+(i*.5)+'px)';
    card.append(edge);
  }
  card.append(front,back);
  host.replaceChildren(card);
  host.dataset.engine='layers';
  return {
    draw({yaw,pitch,roll}){
      card.style.transform=`rotateZ(${roll}rad) rotateX(${pitch}rad) rotateY(${yaw}rad)`;
      card.style.setProperty('--glow',50+66*Math.sin(yaw*1.8-pitch)+'%');
    },
    destroy(){card.remove();back.width=0;}
  };
}

// 只有拖動、換視角和尺寸改變時才重畫。
export function stage(host,prints,finish,choose){
  let pose=poses.angle,drag=null,frame=0,view,dead=false;
  const canvas=document.createElement('canvas');
  host.replaceChildren(canvas);
  const draw=next=>{
    pose=next;view?.draw(pose);
    host.style.setProperty('--span',String(.17+.83*Math.abs(Math.cos(pose.yaw))));
  };
  const flat=()=>{
    if(dead||host.dataset.engine==='layers')return;
    view?.destroy();
    view=layered(host,prints);
    draw(pose);
  };
  async function start(){
    let gl;
    try{
      gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
      if(!gl){flat();return;}
      const {mountCard}=await import('./card-mesh.mjs');
      if(dead||gl.isContextLost()){
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        flat();return;
      }
      view=mountCard(canvas,gl,prints,finish,flat);
      host.dataset.engine='mesh';
      draw(pose);
    }catch{
      if(gl&&!view)gl.getExtension('WEBGL_lose_context')?.loseContext();
      flat();
    }
  }
  const stop=()=>{cancelAnimationFrame(frame);frame=0;};
  function set(id){
    stop();drag=null;choose(id);
    const from=pose,to=poses[id],yaw=delta(to.yaw-from.yaw),start=performance.now();
    const animate=time=>{
      if(dead)return;
      const t=Math.max(0,(time-start)/360);
      if(t>=1||reduced.peek()){draw(to);frame=0;return;}
      const k=t*t*(3-2*t);
      draw({yaw:from.yaw+yaw*k,pitch:from.pitch+(to.pitch-from.pitch)*k,roll:from.roll+(to.roll-from.roll)*k});
      frame=requestAnimationFrame(animate);
    };
    animate(start);
  }
  const resize=new ResizeObserver(()=>{if(!dead)draw(pose);});
  resize.observe(host);
  start();
  return {
    set,
    begin(e){
      if(e.button!==0||drag)return;
      stop();host.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,pose};
    },
    move(e){
      if(drag?.id!==e.pointerId)return;
      const dx=(e.clientX-drag.x)/host.clientWidth,dy=(e.clientY-drag.y)/host.clientHeight;
      choose('');
      draw({...drag.pose,yaw:delta(drag.pose.yaw+dx*pi*1.6),pitch:clamp(drag.pose.pitch-dy*2)});
    },
    end(e){if(drag?.id===e.pointerId)drag=null;},
    key(e){
      const step=e.shiftKey?pi/4:pi/16;
      const xy={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,step],ArrowDown:[0,-step]}[e.key];
      if(xy){
        e.preventDefault();stop();choose('');
        draw({...pose,yaw:delta(pose.yaw+xy[0]),pitch:clamp(pose.pitch+xy[1])});
      }else if(e.key==='Home'||e.key==='End'||e.key==='Enter'){
        e.preventDefault();set(e.key==='Enter'?'angle':e.key==='End'?'back':'front');
      }
    },
    destroy(){
      dead=true;stop();resize.disconnect();view?.destroy();
      host.replaceChildren();delete host.dataset.engine;
    }
  };
}
