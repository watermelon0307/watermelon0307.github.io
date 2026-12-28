'use strict';
// In the expanded viewer, magnify the same mesh and orbit it in real time.
// Each pin uses the first visible triangle under the pointer. No screenshot
// scaling, GPU readback, or extra baked images are needed.
const FoodLens=(()=>{
 const B=BluuStudio;
 const center=[0,.72,0];
 // [label, yaw, pitch, normalized point relative to the mesh center, zoom, caption]
 const subjects=window.BluuLandmarks;
 function model(){
   const item=B.bounds(B.current.model);
   return {mesh:item.list[0].m,mid:item.center,size:item.size,s:1.49/Math.max(.01,...item.size)}
 }
 // The gallery places one indexed mesh at unit scale in model space. Work
 // directly on its interleaved buffer without allocating objects per face.
 function hit(ray,source=model()){
   const {mesh:m,mid,s}=source,step=m.st>>2,b=new Float32Array(m.buf),ix=m.ix;
   const [ox,oy,oz]=V.mad(mid,V.sub(ray.o,center),1/s),[x,y,z]=ray.d;
   let best=Infinity;
   for(let i=0;i<ix.length;i+=3){
     const a=ix[i]*step,j=ix[i+1]*step,k=ix[i+2]*step;
     const ax=b[a],ay=b[a+1],az=b[a+2];
     const ux=b[j]-ax,uy=b[j+1]-ay,uz=b[j+2]-az,vx=b[k]-ax,vy=b[k+1]-ay,vz=b[k+2]-az;
     const px=y*vz-z*vy,py=z*vx-x*vz,pz=x*vy-y*vx;
     const det=ux*px+uy*py+uz*pz;
     if(Math.abs(det)<1e-11)continue;
     const tx=ox-ax,ty=oy-ay,tz=oz-az;
     const u=(tx*px+ty*py+tz*pz)/det;
     if(u<0||u>1)continue;
     const qx=ty*uz-tz*uy,qy=tz*ux-tx*uz,qz=tx*uy-ty*ux;
     const v=(x*qx+y*qy+z*qz)/det;
     if(v<0||u+v>1)continue;
     const t=(vx*qx+vy*qy+vz*qz)/det;
     if(t>0&&t<best)best=t
   }
   return best===Infinity?null:V.mad(ray.o,ray.d,best*s)
 }
 const active=()=>Market.enlarged&&BluuShowcase.live===Market&&!Market.detailPhoto&&Stage.ok;
 const camera=(yaw,pitch)=>[Math.sin(yaw*DEG)*Math.cos(pitch*DEG),Math.sin(pitch*DEG),Math.cos(yaw*DEG)*Math.cos(pitch*DEG)];
 function feature(row){
   const [,yaw,pitch,uv]=row,src=model(),d=camera(yaw,pitch);
   const p=uv.map((v,j)=>center[j]+src.size[j]*v*src.s);
   return hit({o:V.mad(p,d,4),d:V.mul(d,-1)},src)||p
 }
 const lens={
   subjects,hit,feature,studySites:window.BluuStudySites,siteMode:false,
   selection:-1,t:1,value:1,desired:1,start:1,source:center,point:center,target:center,
   get cues(){return Market.study?[]:(this.siteMode?this.studySites:subjects)[Market.food.id]||[]},
   get detail(){return this.desired>1.001},
   get moving(){return this.t<1},
   get hint(){
     if(!this.detail)return '輕點食材放大局部';
     const slice=Market.study&&window.BluuCutGuide.table[Market.food.id];
     return this.cues[this.selection]?.[5]||(slice&&(Market.study===2?slice.cut:slice.hint))||'已放大選取位置，拖曳能從側面觀察。'
   },
   html(){
     return h`<div class="lensTools">
        <button data-a="foodSpot:-1" class="lensHome" aria-label="${this.detail?'回到全貌':'放大中心'}" aria-pressed="${String(this.detail)}">${ic('macro')}${this.detail?'全貌':this.cues.length?'放大':'放大中心'}</button>
        ${this.cues.map((v,i)=>h`<button data-a="foodSpot:${i}" aria-pressed="${String(this.selection===i)}">${v[0]}</button>`)}
        ${Market.study===2?PrepStudy.entry(Market.food.id):''}
       </div><div class="lensHint" role="status">${this.hint}</div>`
   },
   showSite(i){
     const key=Market.food.id;
     if(BluuShowcase.live!==Market||!this.studySites[key]?.[i]||!Stage.ok)return;
     Market.inspect(0);
     Market.enlarge(true);
     this.siteMode=true;
     this.choose(i);
     $('#foodLens [data-a="foodSpot:'+i+'"]')?.focus({preventScroll:true})
   },
   clear(){
     this.siteMode=false;this.selection=-1;this.source=this.point=this.target=center;
     this.desired=this.start=this.value=this.t=1;
     if(B.lens===this)B.lens=null
   },
   finish(){
     if(!this.detail&&!this.moving)return;
     this.to(center,1,-1)
   },
   to(p,mag,index){
     if(!active())return;
     this.selection=index;
     this.source=this.point;this.target=p;
     this.desired=mag;this.start=this.value;
     this.t=0;B.lens=this;
     Market.dirty=true;
     const panel=$('#foodLens');
     if(panel){
       const focus=panel.contains(document.activeElement)&&document.activeElement?.dataset?.a;
       panel.innerHTML=val(this.html());
       panel.classList.toggle('enlarging',this.detail);
       if(focus)panel.querySelector('[data-a="'+focus+'"]')?.focus({preventScroll:true})
     }
   },
   choose(i){
     if(!active())return;
     Market.drag();
     const row=this.cues[i];
     if(!row){
       if(this.detail){this.finish();return}
       const pick=hit(W.ray(.5,.5));
       this.to(pick||center,2.36,-1);
       W.zmT=1
     }else if(i===this.selection)this.finish();
     else{
       const p=feature(row);
       B.angle(row[1],row[2]*DEG-B.basePose.pitch,Life.reduced());
       W.zmT=1;this.to(p,row[4],i)
     }
   },
   tap(e){
     if(!active())return;
     const r=W.canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
     const p=hit(W.ray(x,y));
     if(!p||this.detail&&Math.hypot((x-.5)*r.width,(y-.5)*r.height)<26){
       if(this.detail)this.finish();
       return
     }
     this.to(p,2.49,-1);
     W.zmT=1
   },
   project(view,dt){
     // Off-axis perspective keeps the chosen surface under the centre as
     // the original model rotates. Optical zoom never clips through a shell.
     if(!active()||!B.floating)return;
     if(this.moving){
       this.t=Life.reduced()?1:Math.min(1,this.t+dt/.285);
       const w=this.t*this.t*(3-2*this.t);
       this.value=lerp(this.start,this.desired,w);
       this.point=V.lerp(this.source,this.target,w)
     }
     if(this.value<1.00001){if(!this.detail&&!this.moving)B.lens=null;return}
     const p=M.pt(view.V,this.point),m=view.P;
     m[0]*=this.value;m[5]*=this.value;
     m[8]=-p[0]*m[0]/p[2];m[9]=-p[1]*m[5]/p[2]
   }
 };
 ACTS.foodSpot=i=>lens.choose(Number(i));
 ACTS.foodSite=i=>lens.showSite(Number(i));
 return lens
})();
