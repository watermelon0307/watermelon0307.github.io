'use strict';
/* Transparent studio photography for the pantry. The same shader and meshes
   as the live stage are drawn off screen, with no floor, sky, FX or HUD.
   No photographs, fridge entries or health data are read here. */
const FieldCamera=(()=>{
 const colors=['cT','dT','aT','bT','gT','eT'];
 const buffers=['msF','reF','aF','bF','gF','eF'];
 const depth=['cR','dR','fallbackR'];
 const slots=['w','h','aw','ah','gw','gh','msN',...colors,...buffers,...depth];
 const state=[...slots,'vp','shM','shQ','range','tris','draws','encodeShadow'];
 const copy=keys=>Object.fromEntries(keys.map(k=>[k,G[k]]));
 const square=size=>{
   const el=document.createElement('canvas');el.width=el.height=size;return el
 };
 const valid=()=>Stage.ok&&gl&&!gl.isContextLost();
 const canonical=(id,mode=0)=>{
   const a=mode?HarvestCuts.pose(id,mode):Harvest.pose(id);
   return [a[0]*DEG,clamp(.295+a[1],DEG,48*DEG)]
 };
 // A regular gallery orbits the subject. In the comparison viewer each
 // subject rotates about itself. Freeze the visible angle before any async work.
 function visible(board,index=0){
   if(!valid())return null;
   if(board===BluuCompare){
     const q=board.models?.[index];
     return !board.still&&q?[q.turn+W.orbit.y,clamp(q.pitch+W.orbit.p,-1.55,1.55)]:null
   }
   if(board!==Market||board.detailPhoto)return null;
   const u=V.norm(V.sub(W.view.eye,W.look));
   return [Math.atan2(u[0],u[2]),Math.asin(clamp(u[1],-1,1))]
 }
 class Booth{
   constructor(side){
     if(!valid()||!Number.isInteger(side)||side<64||side>1280)throw Error('Unavailable photo target');
     this.side=side;this.owner=G.empty;
     this.pass=Object.fromEntries(slots.map(k=>[k,null]));
     this.pass.w=this.pass.h=0;
     this.pixels=new Uint8Array(side*side*4)
   }
   release(){
     if(!this.pass)return;
     if(valid()&&this.owner===G.empty){
       for(const key of colors)if(this.pass[key])gl.deleteTexture(this.pass[key]);
       for(const key of buffers)if(this.pass[key])gl.deleteFramebuffer(this.pass[key]);
       for(const key of depth)if(this.pass[key])gl.deleteRenderbuffer(this.pass[key]);
       if(this.fbo)gl.deleteFramebuffer(this.fbo);
       if(this.tex)gl.deleteTexture(this.tex)
     }
     this.pass=this.fbo=this.tex=this.pixels=null
   }
   run(fn){
     if(!valid()||!this.pass||this.owner!==G.empty)throw Error('Stage changed');
     const original=copy(state);
     const fb=gl.getParameter(gl.FRAMEBUFFER_BINDING),viewport=gl.getParameter(gl.VIEWPORT);
     const side=this.side;
     try{
       Object.assign(G,this.pass);
       if(!this.fbo){
         G.resize(side,side);
         this.tex=G.tex(side,side);
         this.fbo=gl.createFramebuffer();
         gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);
         gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.tex,0);
         if(!this.fbo||gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('No photo framebuffer')
       }
       return fn()
     }finally{
       this.pass=copy(slots);
       Object.assign(G,original);
       gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
       gl.viewport(...viewport)
     }
   }
   picture(id,mode,angle,focus=null){
     if(![0,1,2].includes(mode)||!Pantry.get(id))throw Error('No such food study');
     // The gallery owns a small LRU. A separate short-lived rigid mesh
     // avoids evicting any live specimens while preparing a nine-tile card.
     return this.run(()=>{
       const mesh=mk(g=>mode?HarvestCuts.build(g,id,mode):Harvest.build(g,id));
       try{return this.draw(mesh,angle||canonical(id,mode),focus)}
       finally{Harvest.drop(mesh)}
     })
   }
   portion({mesh,cut},angle){
     // The object belongs to the live stage. It still needs the transparent
     // photo target and its own square viewport, but must never be dropped.
     return this.run(()=>this.draw(mesh,angle,null,cut))
   }
   draw(mesh,[yaw,tilt],focus,cut=null){
     const b=new Float32Array(mesh.buf),step=mesh.st>>2;
     const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
     const start=cut?cut.vertex*step:0,stop=cut?start+cut.vertices*step:b.length;
     for(let i=start;i<stop;i+=step)for(let k=0;k<3;k++){
       if(b[i+k]<lo[k])lo[k]=b[i+k];if(b[i+k]>hi[k])hi[k]=b[i+k]
     }
     const mid=V.lerp(lo,hi,.5),size=V.sub(hi,lo),s=1.49/Math.max(...size);
     const zero=[0,0,0],radius=4.47,eye=[0,0,radius];
     const q=Q.mul(Q.x(tilt),Q.y(-yaw));
     const w=M.mul(M.trs(zero,q,s),M.trs(V.mul(mid,-1),Q.id()));
     const V0=M.look(eye,zero);
     // Fit the actual projected vertices. Thin stems, tilted roots and
     // wide sections can be well outside a simple circular silhouette.
     let l=Infinity,r=-Infinity,t=-Infinity,d=Infinity;
     for(let i=start;i<stop;i+=step){
       const x=b[i],y=b[i+1],z=b[i+2];
       const dist=radius-(w[2]*x+w[6]*y+w[10]*z+w[14]);
       const u=(w[0]*x+w[4]*y+w[8]*z+w[12])/dist;
       const v=(w[1]*x+w[5]*y+w[9]*z+w[13])/dist;
       l=Math.min(l,u);r=Math.max(r,u);t=Math.max(t,v);d=Math.min(d,v)
     }
     const P=M.persp(FOV,1,.12,48);
     let amp=1.805/Math.max(r-l,t-d),ox=(l+r)*.5,oy=(t+d)*.5;
     if(focus){
       // Recast the landmark on this independent mesh. The detail is a new
       // perspective projection, never a magnified copy of a screenshot.
       const direction=Q.rot(Q.inv(q),[0,0,1]);
       const a=focus[3].map((v,j)=>[0,.72,0][j]+size[j]*v*s);
       const p=FoodLens.hit({o:V.mad(a,direction,4),d:V.mul(direction,-1)},{mesh,mid,s,size})||a;
       const target=Q.rot(q,V.sub(p,[0,.72,0]));
       ox=target[0]/(radius-target[2]);oy=target[1]/(radius-target[2]);
       amp*=clamp(focus[4]*.858,1.32,3.87)
     }
     P[0]=P[5]=amp;P[8]=amp*ox;P[9]=amp*oy;
     const env={...W.env,focus:zero,cutout:this.fbo,fog:[1,1,1,0],winZ:-30,wins:[],lamps:[],
       studioShadow:0,orbC:[0,0,0,0],fade:0,aoK:1.52,shR:1.67,vig:0,bend:0};
     const item={m:mesh,w,glow:0};
     if(cut){
       item.n=cut.count;item.indexByteOffset=cut.first*mesh.ix.BYTES_PER_ELEMENT
     }
     G.frame([item],{V:V0,P,eye},env);
     const side=this.side,out=square(side),ctx=out.getContext('2d');
     const data=ctx.createImageData(side,side),stride=side*4;
     gl.readPixels(0,0,side,side,gl.RGBA,gl.UNSIGNED_BYTE,this.pixels);
     if(!valid())throw Error('Photo target was lost');
     let ink=0;
     for(let y=0;y<side;y++){
       data.data.set(this.pixels.subarray(y*stride,(y+1)*stride),(side-y-1)*stride);
       for(let j=y*stride+3;j<(y+1)*stride;j+=32)ink+=this.pixels[j]
     }
     if(ink<1200)throw Error('No photograph');
     ctx.putImageData(data,0,0);return out
   }
 }
 return {Booth,canonical,visible}
})();
