'use strict';
/* Interactive study of the individual cuts. Meshes are borrowed from
   the catalogue LRU and never copied to a second WebGL context. */
const PrepStudy=window.PrepStudy=(()=>{
 const B=BluuStudio,center=[0,.72,0];
 const smooth=q=>(q=clamp(q,0,1),q*q*(3-2*q));
 const label=n=>String(n).padStart(2,'0');
 Object.assign(IC,{
   prepGrid:'<g><rect x="3.5" y="3.5" width="6.5" height="6.5" rx="2"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="2"/><rect x="14" y="14" width="6.5" height="6.5" rx="2"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="2"/></g>',
   prepTray:'<path d="M4 13a8 3.5 0 1 0 16 0m-16 0a8 3.5 0 0 0 16 0M3 13q.8 7 9 7t9-7M8 5l4 3 4-3M12 8V2"/>',
   prepStep:'<path d="M5 5 15 12 5 19Z M19 5v14"/>',
   prepBack:'<path d="m19 5-10 7 10 7Z M5 5v14"/>'
 });
 // Keep the actual index stride. High-density vegetables use 32-bit
 // elements, whereas small fruits may use 16-bit indices.
 function measurements(m){
   const data=new Float32Array(m.buf),step=m.st>>2;
   return m.portions.map((cut,index)=>{
     const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
     const stop=(cut.vertex+cut.vertices)*step;
     for(let i=cut.vertex*step;i<stop;i+=step){
       for(let k=0;k<3;k++){
         lo[k]=Math.min(lo[k],data[i+k]);hi[k]=Math.max(hi[k],data[i+k])
       }
     }
     const mid=V.lerp(lo,hi,.5);
     let r2=0;
     for(let i=cut.vertex*step;i<stop;i+=step){
       const dx=data[i]-mid[0],dy=data[i+1]-mid[1],dz=data[i+2]-mid[2];
       r2=Math.max(r2,dx*dx+dy*dy+dz*dz)
     }
     return {...cut,index,mid,r:Math.max(.0001,Math.sqrt(r2)),size:V.sub(hi,lo),
       draw:{m,n:cut.count,indexByteOffset:cut.first*m.ix.BYTES_PER_ELEMENT},
       pick:{st:m.st,buf:m.buf,ix:m.ix.subarray(cut.first,cut.first+cut.count)}}
   })
 }
 function tiles(w,h,n){
   let best=0,cols=1;
   for(let j=1;j<=n;j++){
     const a=Math.min(w/j,h/Math.ceil(n/j));
     if(a>best+.0001){best=a;cols=j}
   }
   const rows=Math.ceil(n/cols),d=Math.min(362,best);
   return Array.from({length:n},(_,i)=>{
     const row=Math.floor(i/cols),nr=Math.min(cols,n-row*cols);
     return {x:w*.5+(i%cols-(nr-1)*.5)*d,y:h*.5+(row-(rows-1)*.5)*d,d}
   })
 }
 // A later piece is always at least as far above its resting position
 // as each prerequisite. Keep all triangles at their original scale.
 function timing(n){
   const gap=clamp(6.3/Math.max(1,n-2),.157,.496);
   const fall=n<4?.985:.692;
   return {gap,fall,end:(n-2)*gap+fall}
 }
 function fraction(i,t,time){
   if(i===0)return 1;
   const elapsed=t-time.gap*(i-1);
   // Exactly landed pieces must also be drawn in reduced-motion mode.
   return elapsed>=time.fall-.00001?1:clamp(elapsed/time.fall,0,1)
 }
 const S={
   active:false,playing:false,inspect:-1,page:'grid',rate:1,
   get total(){return this.items?.length||0},
   get loose(){return this.active&&this.inspect>=0},
   get moving(){return this.active&&(this.playing||this.enter<1)},
   get current(){return this.items?.[this.inspect]},
   get exported(){return this.loose?{mesh:this.mesh,cut:this.current,number:label(this.inspect+1)}:null},
   entry(id){
     if(Life.noGL||!HarvestCuts.divisible(id))return '';
     return h`<button data-a="prepOpen" class="prepEnter">${ic('prepGrid')}拆開看</button>`
   },
   open(){
     if(!Stage.ok||this.active||BluuShowcase.live!==Market||Market.detailPhoto||Market.study!==2)return;
     const name=Market.food.id,b=B.bounds(B.current.model),m=b?.list[0]?.m;
     if(!m?.portions?.length)return;
     this.wasFull=Market.enlarged;
     Market.drag();FoodLens.clear();
     if(!this.wasFull)Market.enlarge(true);
     this.before=[W.orbit.ty/DEG,W.orbit.tp,W.zmT];
     this.active=true;this.mesh=m;this.bounds=b;
     this.items=measurements(m);
     this.order=HarvestCuts.sequence(name,this.total);
     this.time=timing(this.total);this.clock=this.time.end;
     this.rate=1;this.playing=false;this.last=0;this.inspect=-1;this.page='grid';
     this.mount()
   },
   mount(focus){
     if(!this.active)return;
     this.enter=Life.reduced()?1:0;
     this.resetTime();
     W.zm=W.zmT=1;W.snap=1;
     Market.frame();
     BluuShowcase.overlay();
     this.frame=null;this.layout();
     const btn=focus&&$('#sceneUI [data-a="'+focus+'"]');
     (btn||$('#sceneUI [data-a=prepExit]'))?.focus({preventScroll:true});
     Market.dirty=true
   },
   close(){
     if(!this.active)return;
     const full=this.wasFull,prev=this.before;
     this.clear();Market.setSpin(false);
     if(!full)Market.enlarge(false);
     else{Market.frame();BluuShowcase.overlay()}
     B.angle(prev[0],prev[1],true);W.zm=W.zmT=prev[2];W.snap=1;
     Market.dirty=true;
     const entry=full?$('#foodLens [data-a=prepOpen]'):$('#foodStudy [data-a=prepOpen]');
     entry?.focus({preventScroll:true})
   },
   clear(){
     this.active=this.playing=false;this.inspect=-1;this.page='grid';
     this.items=this.mesh=this.before=this.frame=this.order=this.drawn=this.bounds=this.cells=null
   },
   resetTime(){this.now=performance.now()},
   tick(){
     if(!this.active)return;
     const now=performance.now(),dt=Math.min(.1,Math.max(0,(now-this.now)*.001));
     this.now=now;
     if(this.enter<1){this.enter=Life.reduced()?1:Math.min(1,this.enter+dt/.304);Market.dirty=true}
     if(!this.playing)return;
     if(document.hidden||Sheet.st.length){this.playing=false;this.sync();return}
     this.clock=Math.min(this.time.end,this.clock+this.rate*dt);
     if(this.clock>=this.time.end)this.playing=false;
     this.sync();Market.dirty=true
   },
   get landed(){
     if(!this.active)return 0;
     const {end,fall,gap}=this.time;
     if(this.clock>=end-.00001)return this.total;
     return 1+Math.max(0,1+Math.floor((this.clock-fall+.00001)/gap))
   },
   step(delta){
     if(!this.active||this.page!=='make')return;
     const {end,fall,gap}=this.time;
     const cursor=(this.clock-fall)/gap;
     const next=delta>0?this.landed+1:this.clock<.00001?1:Math.max(1,Math.ceil(cursor-.00001)+1);
     this.playing=false;
     this.clock=next<=1?0:Math.min(end,fall+(next-2)*gap);
     this.sync();Market.dirty=true
   },
   scrub(v){
     if(!this.active||!Number.isFinite(+v))return;
     this.playing=false;
     this.clock=this.time.end*clamp(+v/1000,0,1);
     this.sync();Market.dirty=true
   },
   play(){
     if(!this.active||this.page!=='make')return;
     if(this.clock>=this.time.end-.00001)this.clock=0;
     this.playing=!this.playing;
     this.resetTime();this.sync();Market.dirty=true
   },
   sync(){
     if(!this.active||this.page!=='make')return;
     const total=this.total,n=this.landed;
     const bar=$('#prepProgress');
     if(!bar)return;
     const value=Math.round(1000*this.clock/this.time.end);
     const fill=value/10+'%';
     if(+bar.value!==value)bar.value=String(value);
     if(bar.style.getPropertyValue('--done')!==fill)bar.style.setProperty('--done',fill);
     const msg=label(n)+' / '+label(total);
     if(bar.getAttribute('aria-valuetext')!==msg){
       $('#prepStep').textContent=msg;bar.setAttribute('aria-valuetext',msg)
     }
     const b=$('[data-a=prepPlay]'),a=this.playing?'暫停':n===total?'重播':'播放';
     if(b&&b.getAttribute('aria-label')!==a){
       b.setAttribute('aria-label',a);
       b.innerHTML=val(ic(this.playing?'pause':'play'))
     }
     const back=$('[data-a="prepStep:-1"]'),ahead=$('[data-a="prepStep:1"]');
     if(back.disabled!==(value===0))back.disabled=value===0;
     if(ahead.disabled!==(n===total))ahead.disabled=n===total
   },
   show(page,focus){
     if(!this.active||!['make','grid'].includes(page))return;
     Market.drag();this.page=page;this.inspect=-1;this.playing=false;
     if(page==='make'){
       this.clock=Life.reduced()?this.time.end:0;this.playing=!Life.reduced();
       B.angle(...Market.pose(),true)
     }
     this.mount(focus||'prepMode:'+page);
     this.sync()
   },
   pick(i,focus){
     if(!this.active||!Number.isInteger(i)||!this.items[i])return;
     Market.drag();this.playing=false;this.inspect=i;
     this.mount(focus||'prepBack')
   },
   back(){
     if(!this.active)return;
     if(!this.loose){this.close();return}
     const chosen=this.inspect;
     this.inspect=-1;
     this.mount(this.page==='grid'?'prepOne:'+chosen:'prepPlay');
     this.sync()
   },
   tap(e){
     if(!this.active||this.loose||!this.drawn)return;
     const r=W.canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
     if(this.page==='grid'){
       const {dx,dy}=this.frame||{};
       const i=this.cells?.findIndex(c=>Math.abs(c.x+dx-x)<=c.d/2&&Math.abs(c.y+dy-y)<=c.d/2);
       if(i>=0)this.pick(i);
       return
     }
     const ray=W.ray(x/r.width,y/r.height);
     let best=Infinity,chosen=-1;
     for(const {cut,at,s} of this.drawn){
       const offset=V.sub(center,at);
       const p=FoodLens.hit({o:V.add(ray.o,offset),d:ray.d},{mesh:cut.pick,mid:cut.mid,s});
       if(!p)continue;
       const d=V.len(V.sub(V.sub(p,offset),ray.o));
       if(d<best){best=d;chosen=cut.index}
     }
     if(chosen>=0)this.pick(chosen)
   },
   layout(){
     const tray=$('#prepViewport');
     if(!this.active||!tray)return;
     const box=tray.getBoundingClientRect(),rect=W.canvas.getBoundingClientRect();
     const w=box.width,h=box.height;
     this.frame={w,h,dx:box.left-rect.left,dy:box.top-rect.top,vw:rect.width,vh:rect.height};
     if(this.page==='grid'&&!this.loose){
       this.cells=tiles(w,h,this.total);
       const nodes=tray.querySelectorAll('button');
       this.cells.forEach(({x,y,d},i)=>{
         const b=nodes[i];if(!b)return;
         b.style.cssText='left:'+x+'px;top:'+y+'px;width:'+d+'px;height:'+d+'px';
         b.classList.toggle('compact',d<84)
       })
     }else this.cells=null;
     Market.dirty=true
   },
   draw(L,e){
     if(!this.active)return;
     if(!this.frame||this.frame.vw!==W.canvas.clientWidth||this.frame.vh!==W.canvas.clientHeight)this.layout();
     const box=this.frame;
     if(!box||!box.w||!box.h)return;
     const {V:view,P,eye}=W.view;
     const d=V.len(V.sub(eye,center)),px=2*d/(P[5]*box.vh);
     const right=[view[0],view[4],view[8]],up=[view[1],view[5],view[9]];
     const locate=(x,y)=>V.mad(V.mad(center,right,(2*(box.dx+x)/box.vw-1+P[8])*d/P[0]),up,(1-2*(box.dy+y)/box.vh+P[9])*d/P[5]);
     e.focus=center;e.shR=3.36;
     const origin=locate(box.w/2,box.h/2);
     const draw=(cut,at,s,alpha=1)=>{
       const w=M.trs(V.mad(at,cut.mid,-s),Q.id(),s);
       L.push({...cut.draw,w,alpha});
       this.drawn.push({at,s,cut})
     };
     this.drawn=[];
     if(this.loose){
       const c=this.current;
       const s=Math.min(box.w,box.h)*px*.397/(c.r*W.zm);
       draw(c,origin,s*(.891+.109*smooth(this.enter)),smooth(this.enter*1.94));
     }else if(this.page==='grid'){
       this.items.forEach((c,i)=>{
         const {x,y,d:unit}=this.cells[i];
         const phase=smooth((this.enter-i/this.total*.208)/.792);
         const at=locate(x,y-Math.min(13,unit*.07));
         const a=unit*px*.362*clamp(1/W.zm,.6,1.108)/c.r;
         draw(c,at,a*(.824+.176*phase),phase)
       })
     }else{
       const s=Math.min(box.w,box.h)*px*.718/(Math.max(...this.bounds.size)*W.zm);
       const delta=Math.max(.77*this.bounds.size[1],.392*Math.max(...this.bounds.size))*s;
       for(let j=0;j<this.total;j++){
         const cut=this.items[this.order[j]];
         const p=fraction(j,this.clock,this.time);
         if(!p||Life.reduced()&&p<1)continue;
         const at=V.mad(origin,V.sub(cut.mid,this.bounds.center),s);
         at[1]+=(1-smooth(p))*delta;
         draw(cut,at,s,smooth(p*4))
       }
     }
   },

   html(){
     const d=Market.food,n=this.total,cut=window.BluuCutGuide.table[d.id],one=this.loose;
     const spin=()=>h`<button class="prepSpin" data-a="foodView:spin" aria-pressed="${String(Market.spin)}">${Market.spinLabel()}</button>`;
     const name=one?'單件':this.page==='grid'?'攤開':'擺盤';
     return h`<div class="marketScene prepScene ${one?'single':this.page}" aria-label="備料觀察台">
       <header class="prepBar">
         ${icoBtn('prepExit','x','關閉備料觀察台')}
         <div class="prepTitle"><small>ING.${d.no}　/　${cut.slice}</small><b>${d.n}</b></div>
         ${one?icoBtn('foodPrint','camera','儲存這一件的透明圖'):icoBtn('foodReset','turntable','重設視角')}
       </header>
       <div class="prepTabs" role="group" aria-label="展示方式">
         ${one?h`<button data-a="prepBack">${ic('left')}回到${this.page==='grid'?'全部':'擺盤'}</button>`:
           ['grid','make'].map((k,i)=>h`<button data-a="prepMode:${k}" aria-pressed="${String(k===this.page)}">
             ${ic(i?'prepTray':'prepGrid')}${i?'逐件擺放':'攤開看'}</button>`)}
       </div>
       <div id="prepViewport" role="group" aria-label="${name} · ${d.n}">
         ${!one&&this.page==='grid'?this.items.map((p,i)=>h`<button data-a="prepOne:${i}" aria-label="單獨看第 ${i+1} 件"><span>${label(i+1)}</span></button>`):''}
       </div>
       <div class="prepDock">
         ${one?h`<div class="prepRail">
           ${icoBtn('prepPrev','left','上一件')}
           <b role="status">${label(this.inspect+1)} / ${label(n)}</b>
           ${icoBtn('prepNext','right','下一件')}
           <i></i>${spin()}
         </div>
         <div class="prepAngles">
           ${['正面','側面','上方','底部'].map((a,j)=>h`<button data-a="foodView:${['front','side','top','bottom'][j]}">${a}</button>`)}
           ${icoBtn('foodReset','turntable','重設視角')}
         </div>`:
         this.page==='grid'?h`<div class="prepRail">
           <div class="prepIntro"><b>共 ${n} 件，輕點單獨看</b><small>各自縮放，拖曳可一起旋轉</small></div>
           ${spin()}
         </div>`:h`<div class="prepRail assembling">
           <div class="prepTransport">
             <output id="prepStep" for="prepProgress">${label(this.landed)} / ${label(n)}</output>
             ${icoBtn('prepStep:-1','prepBack','上一件')}
             ${icoBtn('prepPlay',this.playing?'pause':'play',this.playing?'暫停':'播放')}
             ${icoBtn('prepStep:1','prepStep','下一件')}
             <button class="cutRate" data-a="prepRate" aria-label="切換播放速度">${this.rate}×</button>
           </div>
           <input id="prepProgress" aria-label="擺放進度" type="range" min="0" max="1000" step="1" value="${Math.round(1000*this.clock/this.time.end)}">
         </div>`}
       </div>
     </div>`
   },
   key(e){
     if(!this.active)return false;
     if(e.key==='Escape')this.back();
     else if(e.target?.id==='prepProgress')return true;
     else if(this.loose&&['ArrowLeft','ArrowRight'].includes(e.key)){
       const inc=e.key==='ArrowLeft'?-1:1;
       this.pick((this.inspect+inc+this.total)%this.total,inc===1?'prepNext':'prepPrev')
     }else if(!this.loose&&this.page==='make'&&['ArrowLeft','ArrowRight'].includes(e.key)){
       this.step(e.key==='ArrowLeft'?-1:1)
     }else return false;
     e.preventDefault();return true
   }
 };
 Object.assign(ACTS,{
   prepOpen:()=>S.open(),prepBack:()=>S.back(),prepExit:()=>S.close(),
   prepMode:k=>{if(S.page!==k)S.show(k)},
   prepOne:i=>S.pick(+i),prepPrev:()=>S.pick((S.inspect-1+S.total)%S.total,'prepPrev'),
   prepNext:()=>S.pick((S.inspect+1)%S.total,'prepNext'),
   prepPlay:()=>S.play(),prepStep:i=>S.step(+i),
   prepRate:()=>{
     if(!S.active)return;
     S.rate=S.rate===1?.5:S.rate===.5?1.5:1;
     $('[data-a=prepRate]').textContent=S.rate+'×'
   }
 });
 document.addEventListener('input',e=>{if(e.target.id==='prepProgress')S.scrub(e.target.value)});
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden&&S.active&&S.playing){S.playing=false;S.sync()}
 });
 return S
})();
