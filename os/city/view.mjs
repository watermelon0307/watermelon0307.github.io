import {chart} from './paper.mjs';
import {near,point,trace,service,areas,pins,railInset} from './grid.mjs';
import {nextPlace} from './jobs.mjs';

const turn=Math.PI*2,home=-.635,empty=Object.freeze([]);
const span=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const ring=r=>r-Math.round(r/turn)*turn;
const blend=(a,b,t)=>t===1?b:a+(b-a)*t;
const railway=i=>({x:areas[i].x-railInset,z:areas[i].z-railInset});

// Only animate a committed move. Reduced motion, a skipped ride and an
// interrupted frame all end at exactly the same verified journal position.
export function travel(prev,op,payload,atlas){
  if(op==='walk'){
    const path=(atlas?.trace||trace)(prev.at,payload.moves);
    if(!path)return null;
    const n=path.length-1;
    return {duration:Math.min(5500,n*105,590+n*43),path:path.map(point),trail:path};
  }
  if(op==='ride'){
    if(atlas)return atlas.crossing(prev,payload.area);
    const origin=near(prev.at),to=payload.area;
    if(origin?.kind!==0)return null;
    const stops=service(origin.area,to);
    if(stops.length<2)return null;
    return {duration:(stops.length-1)*1230,path:stops.map(railway),trail:empty,rail:true};
  }
  return null;
}
export function frame(motion,progress){
  const n=motion.path.length-1,t=span(progress,0,1);
  const phase=(motion.rail?t*t*(3-2*t):t)*n;
  const i=Math.min(n-1,Math.floor(phase)),f=phase-i;
  const a=motion.path[i],b=motion.path[i+1];
  const dx=b.x-a.x,dz=b.z-a.z;
  return {x:blend(a.x,b.x,f),z:blend(a.z,b.z,f),heading:Math.atan2(dx,dz),
    ride:motion.rail?{angle:a.yaw==null?Math.atan2(-dz,dx):blend(a.yaw,b.yaw,f)}:null,
    stride:Math.sin(t*Math.PI*Math.min(n,21)),elapsed:t*motion.duration,trail:motion.trail};
}

export class View{
  constructor(el,city,events,atlas=null){
    this.atlas=atlas;
    this.el=el;this.city=city;this.events=events;
    this.angle=home;this.zoom=1;this.mode='';this.busy=false;
    this.epoch=0;this.raf=0;this.renderer=null;this.disposed=false;
    this.abort=new AbortController();
    const signal=this.abort.signal;
    this.reduce=matchMedia('(prefers-reduced-motion: reduce)');
    this.reduce.addEventListener('change',()=>{if(this.reduce.matches)this.finish();},{signal});
    this.ro=new ResizeObserver(()=>this.resize());
    this.ro.observe(el);
    const cancel=()=>{this.pointer=null;};
    el.addEventListener('pointerdown',e=>{
      if(e.target!==this.canvas||e.button!==0||this.motion||this.busy||!this.renderer)return;
      if(!e.isPrimary)return cancel();
      e.preventDefault();
      this.canvas.setPointerCapture(e.pointerId);
      this.pointer={id:e.pointerId,x:e.clientX,y:e.clientY,angle:this.angle,moved:false};
    },{signal});
    el.addEventListener('pointermove',e=>{
      const p=this.pointer;
      if(!p||p.id!==e.pointerId)return;
      const dx=e.clientX-p.x,dy=e.clientY-p.y;
      if(!p.moved&&Math.hypot(dx,dy)<6)return;
      p.moved=true;
      if(this.mode==='3d'){
        this.angle=ring(p.angle-dx*turn/Math.max(600,this.w*1.72));
        this.invalidate();
      }
    },{signal});
    el.addEventListener('pointerup',e=>{
      const p=this.pointer;
      if(!p||p.id!==e.pointerId)return;
      cancel();
      if(p.moved||this.motion||this.busy||!this.renderer||Math.hypot(e.clientX-p.x,e.clientY-p.y)>7)return;
      const box=el.getBoundingClientRect();
      const aim=this.renderer.tap((e.clientX-box.left)*this.w/box.width,(e.clientY-box.top)*this.h/box.height);
      if(aim)this.events.tap(aim);
    },{signal});
    for(const name of ['pointercancel','lostpointercapture'])el.addEventListener(name,cancel,{signal});
    el.addEventListener('wheel',e=>{
      if(this.busy||e.ctrlKey||!this.renderer||e.deltaY===0)return;
      e.preventDefault();this.shift(e.deltaY>0?-.085:.085);
    },{signal,passive:false});
  }
  async renderAs(flat=false){
    if(this.disposed)return;
    this.finish();
    const epoch=++this.epoch;
    this.pointer=null;this.busy=true;
    this.events.mode('loading');
    this.renderer?.dispose();this.renderer=null;
    this.canvas?.remove();
    const create=()=>{
      const el=document.createElement('canvas');
      el.setAttribute('aria-hidden','true');return el;
    };
    let node=create();
    const active=()=>!this.disposed&&epoch===this.epoch;
    if(!flat){
      let context;
      try{
        context=node.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'low-power'});
        if(!context)throw Error('graphics');
        const [{street},islands]=await Promise.all([import('./street.mjs'),this.atlas?import('./tide-street.mjs'):null]);
        if(!active()||context.isContextLost())throw Error('graphics');
        this.renderer=street(node,context,()=>{
          if(active())this.fallback();
        },islands);
        this.mode='3d';
      }catch{
        context?.getExtension('WEBGL_lose_context')?.loseContext();
        if(!active())return;
        node=create();flat=true;this.events.fallback();
      }
    }
    if(flat){
      this.renderer=chart(node,this.atlas);this.mode='flat';
    }
    this.canvas=node;this.el.prepend(node);
    this.busy=false;this.events.mode(this.mode);
    this.resize(true);
  }
  fallback(){
    if(this.disposed||this.mode!=='3d')return;
    this.events.fallback();
    this.renderAs(true).catch(()=>this.events.failed());
  }
  resize(force=false){
    if(this.disposed||!this.renderer)return;
    const w=Math.max(1,this.el.clientWidth),h=Math.max(1,this.el.clientHeight);
    const ratio=Math.max(.55,Math.min(2,devicePixelRatio||1,Math.sqrt(1950000/(w*h)),4096/w,4096/h));
    if(!force&&this.w===w&&this.h===h&&this.ratio===ratio)return;
    this.w=w;this.h=h;this.ratio=ratio;
    try{
      this.renderer.resize(w,h,ratio);
      this.draw(performance.now());
    }catch{
      if(this.mode==='3d')this.fallback();
      else this.events.failed();
    }
  }
  shift(delta=0,orbit=0){
    if(this.disposed)return;
    this.zoom=span(this.zoom+delta,.52,1.93);
    if(this.mode==='3d')this.angle=ring(this.angle+orbit);
    this.invalidate();
  }
  center(vista=false){
    this.angle=vista?-.69:home;this.zoom=vista?.52:1;
    this.invalidate();
  }
  direction(k){
    const labels='NESW',turns=this.mode==='3d'?Math.round(this.angle/(Math.PI/2)):0;
    return labels[(labels.indexOf(k)-turns+4)%4];
  }
  invalidate(){
    if(this.disposed||this.raf||!this.renderer)return;
    this.raf=requestAnimationFrame(time=>{
      this.raf=0;
      try{this.draw(time);}
      catch{if(this.mode==='3d')this.fallback();else this.events.failed();}
    });
  }
  update(city,op,payload){
    if(this.disposed)return;
    const motion=this.reduce.matches?null:travel(this.city,op,payload,this.atlas);
    this.city=city;
    if(motion&&this.renderer){
      this.motion={...motion,start:performance.now()};
      this.events.moving(true);
    }
    this.invalidate();
  }
  finish(){
    if(!this.motion)return;
    this.motion=null;
    this.events.moving(false);
    this.invalidate();
  }
  draw(time){
    if(!this.renderer||this.disposed)return;
    const {city,angle,zoom,motion}=this;
    const t=motion?(time-motion.start)/motion.duration:1;
    const moving=t<1;
    const pose=moving?frame(motion,t):{...point(city.at),heading:angle,stride:0,ride:null,trail:empty,elapsed:0};
    this.renderer.paint({city,angle,zoom,mode:'street',...pose});
    if(moving){
      this.invalidate();return;
    }
    this.events.position(this.mode==='3d'?angle:0,zoom);
    this.place();
    if(motion){this.motion=null;this.events.moving(false);}
  }
  place(){
    const at=(this.atlas?.near||near)(this.city.at),target=(this.atlas?.nextPlace||nextPlace)(this.city);
    const labels=[],pos=point(this.city.at);
    for(const pin of this.atlas?.pins||pins){
      if(Math.abs(pos.x-pin.x)>65||Math.abs(pos.z-pin.z)>65)continue;
      const p=this.renderer.project(pin.x,pin.z);
      const here=pin===at;
      if(here||p.x<26||p.y<82||p.x>this.w-26||p.y>this.h-96)continue;
      labels.push({pin,goal:pin===target,x:p.x,y:p.y});
    }
    this.events.labels(labels);
  }
  dispose(){
    this.disposed=true;this.epoch++;
    cancelAnimationFrame(this.raf);this.abort.abort();this.ro.disconnect();
    this.renderer?.dispose();this.renderer=this.pointer=this.motion=null;
    this.canvas?.remove();
  }
}
