'use strict';
// This editor lives only inside the open camera sheet. No IDs, traces,
// original names or pixels are put into localStorage, IndexedDB or prompts.
(()=>{
 Object.assign(IC,{
  lfRotate:'<path d="M5 8a8 8 0 1 1-.9 6M4 3v5h5"/><rect x="9" y="9" width="6" height="6" rx="1.3"/>',
  lfCrop:'<path d="M6 3v13a2 2 0 0 0 2 2h13M3 6h13a2 2 0 0 1 2 2v13M12 12l9-9"/>',
  lfMask:'<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M7 12h10" stroke-width="4"/>',
  lfUndo:'<path d="M4 10h11a5 5 0 0 1 0 10h-4M9 5l-5 5 5 5"/>',
  lfRedo:'<path d="M20 10H9a5 5 0 0 0 0 10h4m2-15 5 5-5 5"/>'
 });
 const maxBytes=25*1024*1024,maxSide=3200,maxMasks=20;
 const width=r=>r[2]-r[0],height=r=>r[3]-r[1];
 const limit=(v,a,b)=>Math.min(b,Math.max(a,v));
 const copy=s=>({angle:s.angle,crop:s.crop.slice(),areas:s.areas.map(a=>a.slice()),id:s.id});
 const active=o=>o.id<0?o.crop:o.areas[o.id];
 const size=o=>o.angle%2?[o.h,o.w]:[o.w,o.h];
 const inside=(r,[x,y])=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3];
 const current=o=>!o.closed&&Sheet.top()===o;
 const allowed=o=>current(o)&&!o.parent.closed&&BluuDay.enabled('dayLens')&&BluuLens.take(o.form)===o.file;
 const layer=(w,h)=>{
   const canvas=document.createElement('canvas');
   canvas.width=w;canvas.height=h;
   const ctx=canvas.getContext('2d',{alpha:false});
   if(!ctx)throw Error('canvas');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
   return {canvas,ctx}
 };
 function release(canvas){
   if(canvas){canvas.width=0;canvas.height=0}
 }
 // A single flattened, upright bitmap. Block vector documents with embedded
 // resources, honour camera orientation, and discard all EXIF on output.
 async function read(o){
   const file=o.file;
   if(!file.size||file.size>maxBytes)throw Error('large');
   if(!/^image\/(?:jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.type))throw Error('type');
   const im=new Image();
   const url=o.url=URL.createObjectURL(file);
   try{
     im.src=url;
     await im.decode();
     if(!current(o))return;
     const w=im.naturalWidth,h=im.naturalHeight;
     if(!w||!h)throw Error('decode');
     const s=Math.min(1,maxSide/Math.max(w,h),Math.sqrt(7200000/(w*h)));
     o.w=Math.max(1,Math.floor(w*s));o.h=Math.max(1,Math.floor(h*s));
     const {canvas,ctx}=layer(o.w,o.h);
     o.image=canvas;
     ctx.imageSmoothingQuality='high';
     ctx.drawImage(im,0,0,o.w,o.h);
     o.crop=[0,0,o.w,o.h];o.ready=true
   }finally{
     im.removeAttribute('src');
     URL.revokeObjectURL(url);o.url=''
   }
 }
 function drawImage(o,ctx){
   ctx.save();
   if(o.angle===1)ctx.transform(0,1,-1,0,o.h,0);
   if(o.angle===2)ctx.transform(-1,0,0,-1,o.w,o.h);
   if(o.angle===3)ctx.transform(0,-1,1,0,0,o.w);
   ctx.drawImage(o.image,0,0);
   ctx.restore()
 }
 function output(o){
   // Integer crop on the full local raster. Fully opaque redaction, burnt
   // into the replacement pixels before any codec, recognition or preview.
   const r=o.crop,w=width(r),h=height(r),{canvas,ctx}=layer(w,h);
   ctx.translate(-r[0],-r[1]);drawImage(o,ctx);
   ctx.fillStyle='#1f3047';
   for(const a of o.areas)ctx.fillRect(a[0]-2,a[1]-2,width(a)+4,height(a)+4);
   return canvas
 }
 const packed=(canvas,type)=>new Promise((resolve,reject)=>{
    canvas.toBlob(b=>b?resolve(b):reject(Error('encode')),type,.975)
 });
 async function confirm(o){
   if(!current(o)||o.busy||!o.ready||o.drag)return;
   if(!allowed(o))return Sheet.close();
   if(!o.preview){
     o.preview=true;o.zoom=false;
     refresh(o,true);
     return
   }
   o.busy=true;
   const button=$('#modal [data-lf="ok"]');
   button.disabled=true;
   button.textContent='處理中…';
   let canvas;
   try{
     canvas=output(o);
     let encoded=await packed(canvas,'image/png');
     if(!current(o))return;
     if(encoded.size>11*1024*1024)encoded=await packed(canvas,'image/jpeg');
     if(!allowed(o)){if(current(o))Sheet.close();return}
     const jpg=encoded.type==='image/jpeg';
     const edited=new File([encoded],jpg?'布嚕相片.jpg':'布嚕相片.png',{type:encoded.type});
     const dt=new DataTransfer();
     dt.items.add(edited);
     const f=o.form;
     f.elements.doc.files=dt.files;
     if(f.elements.doc.files[0]?.size!==edited.size)throw Error('assign');
     // Restore the form before bubbling change to the shared thumbnail
     // listener. Setting .files on a detached input does not trigger it.
     Sheet.close();
     f.elements.doc.dispatchEvent(new Event('change',{bubbles:true}));
     toast('已套用，原圖保留在裝置')
   }catch{
     if(current(o)){
       $('#modal .lfError').textContent='無法套用，請重新選圖';
       button.disabled=false;button.textContent='再試一次'
     }
   }finally{o.busy=false;release(canvas)}
 }
 function store(o,before){
   o.undo.push(before);if(o.undo.length>40)o.undo.shift();
   o.redo.length=0
 }
 function position(el,r,W,H){
   el.style.left=r[0]*100/W+'%';el.style.top=r[1]*100/H+'%';
   el.style.width=width(r)*100/W+'%';el.style.height=height(r)*100/H+'%'
 }
 function paint(o){
   if(!current(o)||!o.box||!o.ready)return;
   const [W,H]=size(o),r=active(o);
   position(o.cropBox,o.crop,W,H);
   position(o.target,r,W,H);
   for(let i=0;i<o.areas.length;i++){
     let m=o.marks.children[i];
     if(!m){m=document.createElement('i');o.marks.append(m)}
     position(m,o.areas[i],W,H)
   }
   while(o.marks.children.length>o.areas.length)o.marks.lastElementChild.remove();
   o.target.dataset.kind=o.id<0?'crop':'mask';
   const what=o.id<0?'裁切框':'遮蓋 '+(o.id+1);
   const info=width(r)+' × '+height(r);
   o.metric.textContent=what+'　'+info;
   $('.lfMove',o.target).setAttribute('aria-label','移動'+what+'，'+info);
   for(const b of o.box.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String((b.dataset.mode==='crop')===(o.id<0)));
   $('[data-lf="undo"]',o.box).disabled=!o.undo.length||!!o.drag;
   $('[data-lf="redo"]',o.box).disabled=!o.redo.length||!!o.drag;
   $('[data-lf="delete"]',o.box).hidden=o.id<0;
   $('[data-lf="next"]',o.box).hidden=o.areas.length<2;
   $('.lfGuide',o.box).textContent=o.id<0?'拖曳四角，留下需要的部分':'遮住私人資訊，拖曳調整範圍';
   $('#modal [data-lf="ok"]').disabled=!!o.drag
 }
 function frame(o){
   const [W,H]=size(o);
   const w=o.preview?width(o.crop):W,h=o.preview?height(o.crop):H;
   const view=o.room;
   const fit=Math.min(view.clientWidth/w,view.clientHeight/h);
   const s=o.preview&&o.zoom?Math.max(fit*2,Math.min(1,fit*8)):fit;
   if(!s)return;
   const cw=Math.max(.5,w*s),ch=Math.max(.5,h*s);
   o.plane.style.width=cw+'px';o.plane.style.height=ch+'px';
   const d=Math.min(2,window.devicePixelRatio||1,4096/Math.max(cw,ch),Math.sqrt(7200000/(cw*ch)));
   const key=[o.angle,o.preview,cw,ch,d].join('/');
   if(o.rendered===key)return;
   o.rendered=key;
   const cv=o.surface;
   cv.width=Math.max(1,Math.round(cw*d));cv.height=Math.max(1,Math.round(ch*d));
   const ctx=cv.getContext('2d');
   ctx.imageSmoothingQuality='high';
   ctx.scale(cv.width/w,cv.height/h);
   if(o.preview){
     const image=output(o);
     try{ctx.drawImage(image,0,0)}finally{release(image)}
   }else drawImage(o,ctx)
 }
 function change(o,act){
   const [w,h]=size(o);
   const r=copy(o);
   if(act==='turn'){
     const turn=q=>[h-q[3],q[0],h-q[1],q[2]];
     o.angle=(o.angle+1)%4;o.areas=o.areas.map(turn);o.crop=turn(o.crop)
   }else if(act==='mask'){
     if(o.areas.length>=maxMasks)return toast('這張最多遮住 20 處');
     const c=o.crop,l=width(c),v=height(c),d=o.areas.length%5;
     const x=Math.floor(c[0]+l*.21),y=Math.floor(c[1]+v*(.43+.16*(d<=2?d:2-d)));
     o.areas.push([x,y,Math.min(w,x+Math.ceil(l*.58)),Math.min(h,y+Math.ceil(v*.136))]);
     o.id=o.areas.length-1
   }else if(act==='crop'){
     o.id=-1;paint(o);return
   }else if(act==='next'){
     o.id=(o.id+1)%o.areas.length;paint(o);return
   }else if(act==='delete'&&o.id>=0){
     o.areas.splice(o.id,1);o.id=o.areas.length-1
   }else if(act==='fit'){
     if(o.id===-1&&width(o.crop)===w&&height(o.crop)===h)return;
     o.crop=[0,0,w,h];o.id=-1
   }else if(act==='undo'||act==='redo'){
     if(!o[act].length)return;
     o[act==='undo'?'redo':'undo'].push(r);
     Object.assign(o,o[act].pop());
     frame(o);paint(o);return
   }else return;
   store(o,r);frame(o);paint(o)
 }

 // Coordinates refer to the upright original raster, never CSS or device pixels.
 function setBox(o,r){if(o.id===-1)o.crop=r;else o.areas[o.id]=r}
 function shift(o,r,key,x,y){
   const [w,h]=size(o),[a,b,c,d]=r;
   if(!key){
     x=limit(x,-a,w-c);y=limit(y,-b,h-d);
     return [a+x,b+y,c+x,d+y]
   }
   const m=Math.max(1,Math.round(30*w/Math.max(1,o.plane.offsetWidth)));
   const dx=Math.min(m,width(r)),dy=Math.min(m,height(r));
   return [key.includes('w')?limit(a+x,0,c-dx):a,key.includes('n')?limit(b+y,0,d-dy):b,
           key.includes('e')?limit(c+x,a+dx,w):c,key.includes('s')?limit(d+y,b+dy,h):d]
 }
 function stop(o,cancel){
   const d=o.drag;
   if(!d)return;
   o.drag=null;
   if(o.plane.hasPointerCapture(d.key))o.plane.releasePointerCapture(d.key);
   if(cancel)Object.assign(o,d.before);
   else if(d.moved&&active(o).some((v,i)=>d.a[i]!==v))store(o,d.before);
   if(o.box?.isConnected)paint(o)
 }
 function bind(o){
   o.controller=new AbortController();
   const on=(el,type,f,opt={})=>el.addEventListener(type,f,{...opt,signal:o.controller.signal});
   const box=o.box=$('#modal .lfEditor');
   o.plane=$('.lfPlane',box);o.room=$('.lfRoom',box);
   o.surface=$('.lfCanvas',box);
   o.rendered='';
   on($('#modal .panel'),'click',e=>{
     const b=e.target.closest('button[data-lf]');
     if(!b||o.busy||o.drag||!current(o))return;
     const a=b.dataset.lf;
     if(a==='ok')confirm(o);
     else if(a==='edit'){o.preview=false;refresh(o,true)}
     else if(a==='zoom'&&o.preview){
       o.zoom=!o.zoom;
       const view=o.room;
       view.classList.toggle('lfZoomed',o.zoom);
       b.setAttribute('aria-pressed',String(o.zoom));
       b.textContent=o.zoom?'縮回':'放大';
       frame(o);
       view.scrollLeft=(view.scrollWidth-view.clientWidth)/2;
       view.scrollTop=(view.scrollHeight-view.clientHeight)/2;
       $('.lfGuide',o.box).textContent=o.zoom?'滑動查看細節':'只會使用修整後的圖片'
     }
     else if(!o.preview){
       change(o,a);
       if(b.hidden||b.disabled)$('.lfMove',o.target).focus({preventScroll:true})
     }
   });
   const resize=()=>{
     if(!current(o)||!o.room?.isConnected)return;
     stop(o,true);frame(o)
   };
   resize();
   if(typeof ResizeObserver!=='undefined'){
     let size=[o.room.clientWidth,o.room.clientHeight].join('/');
     o.observer=new ResizeObserver(()=>{
       if(!o.room?.isConnected)return;
       const next=[o.room.clientWidth,o.room.clientHeight].join('/');
       if(next!==size){size=next;resize()}
     });
     o.observer.observe(o.room)
   }else on(window,'resize',resize);
   if(o.preview)return;
   o.target=$('.lfTarget',box);
   o.marks=$('.lfMarks',box);
   o.cropBox=$('.lfCrop',box);
   o.metric=$('.lfMetric',box);
   paint(o);
   on(o.plane,'pointerdown',e=>{
     if(!current(o)||o.busy||o.drag||!e.isPrimary||e.button!==0)return;
     e.preventDefault();
     const before=copy(o);
     const corner=e.target.closest('[data-corner]')?.dataset.corner||'';
     const bounds=o.plane.getBoundingClientRect();
     const [w,h]=size(o),sx=w/bounds.width,sy=h/bounds.height;
     const p=[(e.clientX-bounds.left)*sx,(e.clientY-bounds.top)*sy];
     let draw=false;
     if(!corner){
       const hit=o.areas.map(q=>inside(q,p)).lastIndexOf(true);
       if(hit!==-1)o.id=hit;
       else if(o.id===-1&&!inside(o.crop,p))draw=true;
       else if(o.id!==-1&&!inside(active(o),p))draw=true
     }
     const a=active(o).slice();
     o.drag={before,corner,bounds,sx,sy,p,a,draw,key:e.pointerId,x:e.clientX,y:e.clientY};
     o.plane.setPointerCapture(e.pointerId);
     paint(o)
   });
   const move=e=>{
     const d=o.drag;
     if(!d||e.pointerId!==d.key)return;
     const dx=e.clientX-d.x,dy=e.clientY-d.y;
     if(!d.moved&&Math.hypot(dx,dy)<3)return;
     const x=Math.round(dx*d.sx),y=Math.round(dy*d.sy);
     if(d.draw){
       const [w,h]=size(o);
       const a=limit(Math.round(d.p[0]),0,w),b=limit(Math.round(d.p[1]),0,h);
       const c=limit(a+x,0,w),f=limit(b+y,0,h);
       if(Math.abs(a-c)<Math.min(w,Math.ceil(26*d.sx))||Math.abs(b-f)<Math.min(h,Math.ceil(26*d.sy)))return;
       setBox(o,[Math.min(a,c),Math.min(b,f),Math.max(a,c),Math.max(b,f)])
     }else setBox(o,shift(o,d.a,d.corner,x,y));
     d.moved=true;
     paint(o)
   };
   on(o.plane,'pointermove',move);
   on(o.plane,'pointerup',e=>{if(o.drag?.key===e.pointerId){move(e);stop(o,false)}});
   for(const type of ['lostpointercapture','pointercancel'])on(o.plane,type,e=>{if(o.drag?.key===e.pointerId)stop(o,true)});
   on(window,'blur',()=>stop(o,true));
   on(box,'keydown',e=>{
     if(o.drag||e.altKey||o.busy||!current(o))return;
     const k=e.key;
     if((e.ctrlKey||e.metaKey)&&k.toLowerCase()==='z'){
       e.preventDefault();change(o,e.shiftKey?'redo':'undo');return
     }
     if(!e.target.closest('.lfTarget'))return;
     if(e.key==='Delete'&&o.id>=0){e.preventDefault();change(o,'delete');return}
     const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[k];
     if(!d)return;
     e.preventDefault();
     const step=e.shiftKey?Math.max(10,Math.round(Math.max(o.w,o.h)/40)):1;
     const r=active(o),next=shift(o,r,e.target.dataset.corner||'',step*d[0],step*d[1]);
     if(r.some((v,i)=>v!==next[i])){store(o,copy(o));setBox(o,next);paint(o)}
   })
 }
 function detach(o){
   o.controller?.abort();o.controller=null;
   o.observer?.disconnect();o.observer=null;
   stop(o,true);release(o.surface);
   for(const key of ['box','target','metric','room','plane','surface','cropBox','marks'])o[key]=null
 }
 function refresh(o,focus){
   if(!current(o))return;
   detach(o);
   Sheet.refresh();
   const m=$('#modal .body');
   if(o.ready&&focus&&m){
     m.scrollTop=0;
     $('.lfTop',m)?.focus({preventScroll:true})
   }
 }
 const btn=(k,t,i)=>h`<button type="button" data-lf="${k}" aria-label="${t}" title="${t}">${ic(i)}</button>`;
 function body(o){
   if(!o.ready)return h`<div class="lfWait" role="status">${ic('paper')}<strong>${o.error||'正在打開照片…'}</strong></div>`;
   return h`<div class="lfEditor">
    <div class="lfTop" tabindex="-1">${o.preview?h`<strong>確認遮蓋與範圍</strong><div><span class="lfMetric">${width(o.crop)} × ${height(o.crop)}</span><button type="button" data-lf="zoom" aria-pressed="${!!o.zoom}">${o.zoom?'縮回':'放大'}</button></div>`:
       h`<span class="lfMetric" role="status"></span><div>${btn('turn','順時針旋轉','lfRotate')}${btn('undo','復原','lfUndo')}${btn('redo','重做','lfRedo')}</div>`}
    </div>
    <div class="lfScreen"><div class="lfRoom${o.preview&&o.zoom?' lfZoomed':''}"><div class="lfPlane">
     <canvas class="lfCanvas" role="img" aria-label="${o.preview?'修整預覽':'本機照片'}"></canvas>
     ${o.preview?'':h`<div class="lfMarks"></div><div class="lfCrop"></div>
      <div class="lfTarget" role="group" aria-label="拖曳或按方向鍵微調">
        <button type="button" class="lfMove" title="按方向鍵微調"></button>
        ${[['nw','左上'],['ne','右上'],['sw','左下'],['se','右下']].map(([c,t])=>h`<button type="button" data-corner="${c}" aria-label="${t}角" title="按方向鍵調整${t}角"></button>`)}
      </div>`}
    </div></div></div>
    ${o.preview?h`<p class="lfGuide">${o.zoom?'滑動查看細節':'只會使用修整後的圖片'}</p>`:h`
     <div class="lfControls">
       <button type="button" data-mode="crop" data-lf="crop">${ic('lfCrop')}裁切</button>
       <button type="button" data-lf="mask">${ic('lfMask')}加遮蓋</button>
       <button type="button" data-lf="fit">整張</button>
     </div>
     <div class="lfAside">
       <span class="lfGuide"></span>
       <button type="button" data-lf="next">下一處</button>
       <button type="button" data-lf="delete">移除</button>
     </div>`}
    <div class="lfError" role="alert"></div>
   </div>`
 }
 ACTS.dlFrame=b=>{
   const f=b?.form,parent=Sheet.top();
   if(!f?.isConnected||!parent||parent.id!==f.id||!current(parent)||parent.busy||!BluuDay.enabled('dayLens'))return;
   const file=BluuLens.take(f);
   if(!file)return;
   const o={parent,file,form:f,title:'裁切與遮蓋',protected:true,undo:[],redo:[],angle:0,areas:[],id:-1,body:()=>body(o),
     foot:()=>o.ready?h`<div class="lfSave">
       ${o.preview?h`<button type="button" class="btn s" data-lf="edit">再調整</button>`:h`<span>只在本機處理</span>`}
       <button type="button" class="btn" data-lf="ok">${o.preview?'使用這張':'預覽結果'}${ic('right')}</button>
     </div>`:'',
     after(){if(o.ready){detach(o);bind(o)}},
     onClose(){
       o.closed=true;detach(o);
       if(o.url)URL.revokeObjectURL(o.url);
       release(o.image);o.image=o.form=o.file=o.parent=null;o.areas=[];o.undo=[];o.redo=[]
     }
   };
   Sheet.open(o);
   read(o).catch(e=>{
     o.error=e.message==='large'?'請選 25 MB 以內的照片':'無法開啟，請換張照片'
   }).finally(()=>{if(current(o))refresh(o,false)})
 }
})();
