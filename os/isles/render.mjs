import {chart} from './chart.mjs';
import {offsetsFor,glyphs} from './palette.mjs';
import {target,lamp,hasLight,coats} from './atlas.mjs';

export class IslandView{
  constructor(el,opts){
    this.el=el;
    this.opts=opts;
    this.life=0;
    this.zoom=1;this.angle=.54;
    this.labels=new Map();
    this.actors=new Map();
    this.observer=new ResizeObserver(()=>this.measure());
    this.observer.observe(el);
    this.motion=matchMedia('(prefers-reduced-motion: reduce)');
    this.dead=false;
  }
  async mount(flat=false){
    const token=++this.life;
    const alive=()=>!this.dead&&token===this.life;
    const {el,opts}=this;
    this.reset();
    const canvas=document.createElement('canvas');
    this.names=document.createElement('div');
    this.names.className='markers';
    this.names.ariaHidden='true';
    canvas.setAttribute('aria-hidden','true');
    if(!flat){
      opts.mode('loading');
      let context;
      try{
        if(window.WebGL2RenderingContext)
          context=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'low-power'});
        if(!context)throw Error('flat');
        const {spatial}=await import('./spatial.mjs');
        if(!alive()){context.getExtension('WEBGL_lose_context')?.loseContext();return;}
        this.engine=spatial(canvas,context,{
          touched:(point,vr)=>alive()&&this.hit(point,vr),
          lost:()=>{if(alive())this.fallback();},
          xrState:on=>{if(alive()){this.xr=on;this.update(this.model);opts.xr(on);}}
        });
      }catch{
        context?.getExtension('WEBGL_lose_context')?.loseContext();
        if(alive())this.fallback();
        return;
      }
    }else this.engine=chart(canvas);
    if(!alive())return;
    this.flat=flat;
    el.replaceChildren(canvas,this.names);
    this.canvas=canvas;
    this.listen(canvas);
    this.measure();
    opts.mode(flat?'flat':'3d');
    this.frame();
    if(!flat&&navigator.xr?.isSessionSupported){
      try{if(await navigator.xr.isSessionSupported('immersive-vr')&&alive())opts.supported();}catch{}
    }
  }
  fallback(){
    this.opts.fallback();
    this.mount(true).catch(()=>this.opts.mode('error'));
  }
  listen(canvas){
    let start;
    const offset=e=>{
      const box=canvas.getBoundingClientRect();
      return {x:(e.clientX-box.left)*this.w/box.width,y:(e.clientY-box.top)*this.h/box.height};
    };
    canvas.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||!this.engine)return;
      start={...offset(e),angle:this.angle,moved:false};
      try{canvas.setPointerCapture(e.pointerId);}catch{}
    });
    canvas.addEventListener('pointercancel',()=>{start=null;});
    canvas.addEventListener('pointermove',e=>{
      if(!start||!e.isPrimary)return;
      const {x,y}=offset(e);
      if(Math.hypot(x-start.x,y-start.y)>7)start.moved=true;
      if(this.flat||!start.moved)return;
      this.angle=start.angle-(x-start.x)*Math.PI*1.6/this.w;
      this.next();
    });
    canvas.addEventListener('pointerup',e=>{
      if(!start||!e.isPrimary||!this.engine||this.canvas!==canvas)return;
      const {x,y}=offset(e),touch=!start.moved&&Math.hypot(x-start.x,y-start.y)<10;
      start=null;
      if(touch)this.hit(this.engine.pick(x,y),false);
    });
  }
  hit(point,vr){
    if(!point||!this.model)return;
    const {x,z}=point,m=this.model,a=m.people.find(p=>p.id===m.me);
    const dest=target(x,z,m.layout);
    if(!dest)return this.opts.miss();
    const code=lamp(a.x,a.z);
    if(vr&&code>=0&&code===lamp(dest.x,dest.z)&&!hasLight(m.lit,code))return this.opts.light(code);
    if(this.overview){this.overview=false;this.opts.overview(false);this.next();}
    this.opts.move(dest);
  }
  adjust(op){
    if(op==='rotate')this.angle+=Math.PI/2;
    else if(op==='wide'){
      this.overview=!this.overview;this.opts.overview(this.overview);
    }else{
      this.overview=false;this.opts.overview(false);
      this.zoom=op==='reset'?1:Math.max(.58,Math.min(2.3,this.zoom*(op==='in'?1.23:1/1.23)));
      if(op==='reset')this.angle=.54;
    }
    this.next();
  }
  measure(){
    if(this.dead||!this.engine)return;
    const w=this.el.clientWidth,h=this.el.clientHeight;
    if(!w||!h)return;
    this.w=w;this.h=h;
    const ratio=Math.min(2,window.devicePixelRatio||1,Math.sqrt(1800000/(w*h)));
    this.engine.resize(w,h,ratio);
    this.next();
  }
  update(model){
    if(!model||this.dead)return;
    this.model=model;
    const now=performance.now(),to=offsetsFor(model.people);
    for(const [id] of this.actors)if(!to.has(id)){
      this.labels.get(id)?.remove();
      this.labels.delete(id);this.actors.delete(id);
    }
    let ttl=Infinity;
    for(const p of model.people){
      let a=this.actors.get(p.id);
      if(!a){
        a={p,...to.get(p.id),start:-1e9,hop:0,end:to.get(p.id),from:to.get(p.id)};
        this.actors.set(p.id,a);
      }
      const dest=to.get(p.id);
      a.p=p;
      if(dest.x!==a.end.x||dest.z!==a.end.z){
        a.start=this.motion.matches||this.xr?-1e9:now;
        a.from={x:a.x,z:a.z};a.end=dest;
      }
      const until=Date.parse(p.at)+6000-this.opts.time();
      if(until>0)ttl=Math.min(ttl,until);
    }
    clearTimeout(this.timer);
    if(Number.isFinite(ttl))this.timer=setTimeout(()=>this.next(),Math.min(6020,ttl+12));
    if(this.xr)this.frame();
    else this.next();
  }
  next(){
    if(this.dead||!this.engine||this.tick)return;
    this.tick=requestAnimationFrame(()=>{this.tick=0;this.frame();});
  }
  frame(){
    if(this.dead||!this.model||!this.engine||!this.w||!this.h)return;
    const now=performance.now();
    let moving=false;
    for(const a of this.actors.values()){
      const s=this.xr||this.motion.matches?1:Math.min(1,(now-a.start)/320);
      const k=s*s*(3-2*s);
      a.x=(1-k)*a.from.x+k*a.end.x;
      a.z=(1-k)*a.from.z+k*a.end.z;
      a.hop=.5*Math.sin(Math.PI*s);
      moving||=s<1;
    }
    const focus=this.actors.get(this.model.me);
    if(!focus)return;
    let coords;
    try{coords=this.engine.frame(this.model,this.actors.values(),focus,this.zoom,this.overview,this.angle);}
    catch{
      if(!this.flat)return this.fallback();
      this.opts.mode('error');return;
    }
    this.drawNames(coords);
    if(moving&&!this.xr)this.next();
  }
  drawNames(coords){
    const spots=[],me=this.model.me,now=this.opts.time();
    for(const {p,x,y} of coords.sort((a,b)=>(b.p.id===me)-(a.p.id===me)||a.y-b.y)){
      let el=this.labels.get(p.id);
      if(!el){
        el=document.createElement('span');
        el.dir='auto';
        this.labels.set(p.id,el);
        this.names.append(el);
        el.classList.toggle('self',p.id===me);
        el.style.setProperty('--coat',coats[p.avatar%6]);
      }
      const active=p.wave!=null&&Date.parse(p.at)+6000>now;
      const name=(active?glyphs[p.wave]+' ':'')+(p.id===me?this.opts.me:p.name);
      if(el.textContent!==name)el.textContent=name;
      el.classList.toggle('signal',active);
      const skip=x<0||x>this.w||y<0||y>this.h||this.overview&&!active&&p.id!==me;
      if(skip){el.hidden=true;continue;}
      const center=Math.min(this.w-50,Math.max(50,x));
      let z=y-28;
      for(let j=0;j<8&&spots.some(p=>Math.abs(center-p.x)<101&&Math.abs(z-p.y)<25);j++)z-=25;
      el.hidden=z<1;
      if(!el.hidden){
        spots.push({x:center,y:z});
        el.style.transform='translate3d('+Math.round(center)+'px,'+Math.round(z)+'px,0) translateX(-50%)';
      }
    }
  }
  reset(){
    clearTimeout(this.timer);
    cancelAnimationFrame(this.tick);this.tick=0;
    this.xr=false;
    this.engine?.destroy();
    this.engine=null;
    this.el.replaceChildren();
    this.canvas=null;
    this.labels.clear();
  }
  destroy(){
    this.dead=true;this.life++;
    this.observer.disconnect();
    this.reset();
    this.model=null;
    this.actors.clear();
  }
}
