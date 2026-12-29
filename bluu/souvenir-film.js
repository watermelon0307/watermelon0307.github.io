'use strict';
/* A small, offline, silent film. The input is exclusively the GL character.
   No screen recording, media-device access, album reads or uploaded frames. */
window.BluuReel=(()=>{
 // Shared, movie-specific colour table keeps a still background still.
 // Fit to an RGB666 histogram, then map using the mean of each occupied cell.
 function gif(w,h,frames,ms) {
   const bins=262144,count=new Uint32Array(bins),rgb=Array.from({length:3},()=>new Uint32Array(bins));
   // Ordered half-tone offsets stay anchored to the display, so pale
   // material gradients soften without animated speckles between frames.
   const offsets=[0,2,1,2,3,1,3,0,1,2,0,2,3,0,3,1];
   const cell=(a,i)=>{
     const d=offsets[(i>>2&3)|((i/(4*w)&3)<<2)];
     return Math.min(63,(a[i]+d)>>2)<<12|Math.min(63,(a[i+1]+d)>>2)<<6|Math.min(63,(a[i+2]+d)>>2)
   };
   const ids=[];
   for(const a of frames)for(let i=0;i<a.length;i+=4){
     const k=cell(a,i);
     if(count[k]++===0)ids.push(k);
     rgb[0][k]+=a[i];rgb[1][k]+=a[i+1];rgb[2][k]+=a[i+2]
   }
   const weight=[.91,1.13,1];
   function box(keys){
     let n=0;
     const sums=[0,0,0],sq=[0,0,0];
     for(const k of keys){
       n+=count[k];
       for(let c=0;c<3;c++){
         const v=rgb[c][k];sums[c]+=v;sq[c]+=v*v/count[k]
       }
     }
     let err=0,axis=0;
     const avg=sums.map((v,c)=>{
       const d=weight[c]*(sq[c]-v*v/n);
       if(d>err){err=d;axis=c}
       return Math.round(v/n)
     });
     return {keys,avg,axis,err:keys.length<2?0:err}
   }
   const boxes=[box(ids)];
   while(boxes.length<256){
     let b=0;
     for(let i=1;i<boxes.length;i++)if(boxes[i].err>boxes[b].err)b=i;
     const {err,keys,axis}=boxes[b];
     if(!err)break;
     const ch=rgb[axis];
     keys.sort((a,b)=>ch[a]/count[a]-ch[b]/count[b]);
     let sum=0,total=0,at=1,top=-1,t=0,n=0;
     for(const i of keys){total+=count[i];sum+=ch[i]}
     // Two cluster split minimizing the squared error of this channel.
     for(let j=1;j<keys.length;j++){
       const i=keys[j-1];t+=ch[i];n+=count[i];
       const between=t*t/n+(sum-t)*(sum-t)/(total-n);
       if(between>top){top=between;at=j}
     }
     boxes[b]=box(keys.slice(0,at));boxes.push(box(keys.slice(at)))
   }
   const pal=new Uint8Array(768),lut=new Uint8Array(bins);
   boxes.forEach(({avg},i)=>pal.set(avg,i*3));
   for(const k of ids){
     const r=rgb[0][k]/count[k],g=rgb[1][k]/count[k],b=rgb[2][k]/count[k];
     let dist=Infinity;
     for(let i=0;i<3*boxes.length;i+=3){
       const d=.91*(pal[i]-r)**2+1.13*(pal[i+1]-g)**2+(pal[i+2]-b)**2;
       if(d<dist){lut[k]=i/3;dist=d}
     }
   }
   const out=new Uint8Array(1024+(w*h*2+40)*frames.length);
   let pos=0;
   const wr=(...bytes)=>{out.set(bytes,pos);pos+=bytes.length};
   const word=x=>wr(x,x>>8);
   const ascii=s=>{for(let i=0;i<s.length;i++)out[pos++]=s.charCodeAt(i)};
   ascii('GIF89a');word(w);word(h);wr(247,0,0,...pal,33,255,11);
   ascii('NETSCAPE2.0');wr(3,1,0,0,0);
   // GIF LZW, 8-bit minimum, LSB first. The decoder installs a dictionary
   // entry one code later than the encoder, including at an end-of-frame.
   const dict=new Map(),cs=i=>Math.round(ms*i/(frames.length*10));
   frames.forEach((a,f)=>{
     wr(33,249,4,4);word(Math.max(2,cs(f+1)-cs(f)));wr(0,0,44,0,0,0,0);
     word(w);word(h);wr(0,8);
     let len=9,next=258,acc=0,bits=0,start=pos++;
     dict.clear();
     function byte(b){
       if(pos-start===256){out[start]=255;start=pos++}
       out[pos++]=b
     }
     function emit(code){
       acc|=code<<bits;bits+=len;
       while(bits>=8){byte(acc);acc>>>=8;bits-=8}
     }
     emit(256);
     let v=lut[cell(a,0)];
     for(let j=4;j<a.length;j+=4){
       const pixel=lut[cell(a,j)],k=v*256+pixel,match=dict.get(k);
       if(match!==undefined){v=match;continue}
       emit(v);
       if(next===4096){emit(256);len=9;next=258;dict.clear()}
       else{
         if(next===(1<<len))len++;
         dict.set(k,next++)
       }
       v=pixel
     }
     emit(v);
     if(next===(1<<len)&&len<12)len++;
     emit(257);
     if(bits)byte(acc);
     out[start]=pos-start-1;wr(0)
   });
   wr(59);
   return out.slice(0,pos)
 }
 // Browser-produced lossy WebP contains a complete VP8 keyframe. Keeping
 // those frames independent allows scrubbing without a real-time recorder.
 function vp8(a,w,h){
   const mark=i=>String.fromCharCode(...a.subarray(i,i+4));
   if(mark(0)!=='RIFF'||mark(8)!=='WEBP')return null;
   for(let i=12;i+8<=a.length;){
     const n=new DataView(a.buffer,a.byteOffset+i+4,4).getUint32(0,true),s=i+8;
     if(s+n>a.length)return null;
     if(mark(i)==='VP8 '&&n>=10&&!(a[s]&1)&&a[s+3]===157&&a[s+4]===1&&a[s+5]===42&&
       (a[s+6]+(a[s+7]&63)*256)===w&&(a[s+8]+(a[s+9]&63)*256)===h)return a.subarray(s,s+n);
     i=s+n+(n&1)
   }
   return null
 }
 function webm(w,h,frames,ms){
   const u=x=>{
     const a=[x&255];while((x=Math.floor(x/256)))a.unshift(x&255);return new Uint8Array(a)
   };
   const float=new Uint8Array(8);
   new DataView(float.buffer).setFloat64(0,ms);
   const node=(id,...parts)=>{
     const data=new Blob(parts.map(x=>typeof x==='number'?u(x):x));
     // Four-byte EBML size. Exports have just one cluster lasting < 5 s.
     if(data.size>=0x0fffffff)throw Error('film size');
     return new Blob([u(id),u(0x10000000+data.size),data])
   };
   const header=node(0x1a45dfa3,node(0x4286,1),node(0x42f7,1),node(0x42f2,4),node(0x42f3,8),
     node(0x4282,'webm'),node(0x4287,2),node(0x4285,2));
   const info=node(0x1549a966,node(0x2ad7b1,1000000),node(0x4d80,'Bluu'),node(0x5741,'Bluu'),node(0x4489,float));
   const track=node(0x1654ae6b,node(0xae,node(0xd7,1),node(0x73c5,1),node(0x83,1),node(0x86,'V_VP8'),
     node(0x23e383,Math.round(ms*1e6/frames.length)),node(0xe0,node(0xb0,w),node(0xba,h))));
   const cluster=node(0x1f43b675,node(0xe7,0),...frames.map((img,i)=>{
     const t=Math.round(ms*i/frames.length);
     return node(0xa3,new Uint8Array([129,t>>8,t,128]),img)
   }));
   const cue=node(0x1c53bb6b,node(0xbb,node(0xb3,0),node(0xb7,node(0xf7,1),node(0xf1,info.size+track.size))));
   return new Blob([header,node(0x18538067,info,track,cluster,cue)],{type:'video/webm'})
 }

 const ready=()=>{
   const s=window.BluuStudio;
   return !!(window.Stage?.ok&&Stage.painted&&window.Album?.live&&Album.wantsStage()&&
    s?.active&&s.current&&s.isolated&&!s.behavior&&!s.objectOnly&&!s.custom&&!s.floating&&
    !s.current.garment&&!s.focusCuffs&&!window.BluuCooking?.active&&W.exhibit===s&&
    !BluuSpace.privateView()&&BluuApps.allowed('mem'))
 };
 const showable=()=>ready()&&!document.hidden&&!window.BluuShell?.covered&&!Stage.surfaceLost;
 // Render a second actor with its own IK history and accessories. Borrow the
 // GL context only for a synchronous frame, never the current playback cursor.
 function camera(o,run,ctx){
   const s=BluuStudio,a=new W.A.constructor(),key=s.current.clip,clip=key?CLIPS[key]:null;
   const spin=o.turn||!clip,angle=W.orbit.y,tilt=W.orbit.p;
   const cam={...s.basePose,lock:s.basePose.lock.slice()};
   const size=run.size,source=W.canvas,savedHold=Stage.hold;
   const clone={...s,fit:1.061,focusCuffs:false,clock:0,completed:null,paused:false,silent:true,finished:false,scaleUp:1};
   const visible={
     A:a,cam:{...W.cam,t:W.cam.t.slice()},goal:{...W.goal,...cam},orbit:{...W.orbit},
     props:{},req:{},pts:[],icons:[],exhibit:clone,zm:1,zmT:1,time:0,free:true,fade:0,ddt:0,snap:1
   };
   const update=t=>{
     a.beat=clip?(a.ct+t)*(clip.bpm||108)/60:0;
     W.time+=t;a.dt=t;a.update(t);W.stepProps(t);W.stepPts(t);
     W.ddt+=t
   };
   let first=true,prev=0,restored=false;
   // A still hides any temporary canvas resizes, including for reduced motion.
   const poster=document.createElement('img');poster.src=o.poster;poster.alt='';poster.setAttribute('aria-hidden','true');
   poster.className='brReelShade';
   Stage.hold=true;
   run.restore=()=>{
     if(restored)return;
     restored=true;
     poster.remove();Stage.hold=savedHold;
     if(!Stage.ok||Stage.surfaceLost||s.current!==o.item)return;
     const dt=W.ddt,count=W.frames;
     try{
       if(W.A.pose?.face){applyFace(W.face,W.A.pose.face);G.update(W.face)}
       Stage.size();W.ddt=0;W.draw()
     }finally{W.frames=count;W.ddt=dt;if(!Stage.hold&&!Stage.running)Stage.schedule()}
   };
   source.after(poster);
   // Large prints supersample thin piping and the lip silhouette on
   // GPUs without multisampling. Pocket exports keep their small surface.
   run.edge=size>=384&&G.q.ms<2?size*2:size;
   W.resize(run.edge,run.edge,1);
   return function frame(f){
     const live={...W};
     Object.assign(W,visible);
     try{
       W.ddt=0;
       if(first){
         first=false;
         a.X.prop=W.prop;a.X.icon=W.icon;a.X.puff=W.puff;
         a.X.sfx=a.onStep=()=>{};
         a.lookK=0;a.time=0;a.blinkT=2.7;
         a.posture=clip?.base||o.item.posture||'stand2';
         Object.assign(a.root,{x:0,y:0,z:0,yaw:0});
         if(o.item.emo)a.mood({[o.item.emo]:1});
         for(let j=0;j<19;j++)update(1/60);
         if(clip){a.play(clip);a.ft=1}
         update(.0001);W.ddt=.0001
       }
       const t=run.length*f/run.frames;
       while(t-prev>1e-7){const d=Math.min(1/60,t-prev);update(d);prev+=d}
       clone.clock=t;
       // Stable square framing, including movements that travel sideways.
       const head=a.rig.hc,side=Math.hypot(head[0],head[2]),k=smooth(.18,.74,side);
       W.goal.lock=[head[0]*.57*k,lerp(cam.lock[1]-.074,.61,k*.58),lerp(cam.lock[2],head[2]*.56,k)];
       W.goal.w=Math.max(cam.w,side*1.9+1.47);W.goal.h=Math.max(cam.h,head[1]+.76);
       W.orbit.p=W.orbit.tp=tilt;
       W.orbit.y=W.orbit.ty=angle+(spin?2*Math.PI*f/run.frames:0);
       W.snap=1;W.stepCam(.001);
       applyFace(W.face,a.pose.face);G.update(W.face);
       W.draw();
       ctx.imageSmoothingQuality='high';ctx.drawImage(source,0,0,size,size);
       for(const k of Object.keys(visible))visible[k]=W[k]
     }finally{Object.assign(W,live)}
   }
 }
 function encode(run,frames){
   const args=[run.size,run.size,frames,run.ms];
   return new Promise((resolve,reject)=>{
     let backup=false,sent=false;
     const fallback=()=>{
       if(backup||run.done)return;
       clearTimeout(run.timer);
       if(sent){reject(Error('film worker'));return}
       backup=true;
       run.worker?.terminate();
       // Embedded browsers can forbid blob: workers. The same bounded encoder
       // still works locally. Yield to let the cancel control paint first.
       run.timer=setTimeout(()=>{
         try{if(!run.done)resolve(gif(...args))}catch(e){reject(e)}
       },0)
     };
     try{
       const code='onmessage=e=>{const data=('+gif.toString()+')(...e.data);postMessage(data,[data.buffer])};postMessage(0)';
       const url=run.url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
       const worker=run.worker=new Worker(url);
       worker.onerror=e=>{e.preventDefault();fallback()};
       worker.onmessageerror=fallback;
       // Keep ownership of the samples until the worker has actually
       // started. Transfer, never copy a second 28 MB movie to the worker.
       run.timer=setTimeout(fallback,1600);
       worker.onmessage=e=>{
         if(backup||run.done)return;
         clearTimeout(run.timer);
         if(e.data===0){
           try{
             worker.postMessage(args,frames.map(a=>a.buffer));
             sent=true;run.timer=setTimeout(fallback,25000)
           }catch{fallback()}
         }else resolve(e.data)
       }
     }catch{fallback()}
   })
 }
 function info(o){
   const rate=o.item.clip?o.rate:1;
   const length=Math.min(o.duration||2.5,4*rate);
   const ms=Math.round(length*1000/rate);
   const fps=o.fmt==='gif'?12:24;
   const frames=Math.min(4*fps,Math.max(2,Math.round(ms*fps/1000)));
   return {length,ms,frames,size:o.large?384:256}
 }
 function end(o,run,message){
   if(!run||run.done)return;
   run.done=true;
   cancelAnimationFrame(run.raf);clearTimeout(run.timer);
   run.worker?.terminate();if(run.url)URL.revokeObjectURL(run.url);
   run.images.length=0;
   if(run.canvas)run.canvas.width=run.canvas.height=1;
   try{run.restore?.()}finally{
     o.run=null;o.message=message;
     if(Sheet.top()===o&&!o.closed)Sheet.refresh()
   }
 }
 function discard(o){
   if(o.url)URL.revokeObjectURL(o.url);
   o.url=null;o.blob=null;o.play=false
 }
 function take(o){
   if(!showable()||o.item!==BluuStudio.current||o.visit!==UI.visit)return toast('請回到攝影棚再試一次');
   if(o.run||o.closed||Stage.hold)return;
   discard(o);
   const run=o.run={...info(o),images:[],at:0};
   const valid=()=>!run.done&&!o.closed&&Sheet.top()===o&&o.visit===UI.visit&&showable()&&o.item===BluuStudio.current;
   const check=()=>{
     if(valid())return true;
     end(o,run,'已停止製作');return false
   };
   o.message='';Sheet.refresh();
   const canvas=run.canvas=document.createElement('canvas'),fmt=o.fmt;
   canvas.height=canvas.width=run.size;
   let sample;
   const tick=async()=>{
     if(!check())return;
     try{
       const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:fmt==='gif'});
       if(!sample)sample=camera(o,run,ctx);
       if(W.canvas.width!==run.edge||W.canvas.height!==run.edge)return end(o,run,'視窗已變動，請再拍一次');
       sample(run.at);
       if(!run.at)o.cover=canvas.toDataURL('image/png');
       if(fmt==='gif')run.images.push(ctx.getImageData(0,0,run.size,run.size).data);
       else{
         const img=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.92));
         if(!check())return;
         const frame=img&&vp8(new Uint8Array(await img.arrayBuffer()),run.size,run.size);
         if(!check())return;
         if(!frame){o.fmt='gif';o.video=false;return end(o,run,'此裝置可改用 GIF')}
         run.images.push(frame)
       }
       ++run.at;
       const bar=$('#brReelBar'),count=$('#brReelCount');
       if(bar)bar.value=run.at;
       if(count)count.textContent=run.at===run.frames?'正在合成…':run.at+' / '+run.frames;
       if(run.at<run.frames){run.raf=requestAnimationFrame(tick);return}
       run.restore();
       const blob=fmt==='gif'?new Blob([await encode(run,run.images)],{type:'image/gif'}):webm(run.size,run.size,run.images,run.ms);
       if(!check())return;
       o.blob=blob;o.url=URL.createObjectURL(blob);o.play=!Life.reduced();
       end(o,run,'')
     }catch(e){end(o,run,'製作失敗，請換小尺寸試試')}
   };
   run.raf=requestAnimationFrame(tick)
 }

 const top=()=>Sheet.top()?.reel?Sheet.top():null;
 function open(){
   const base=Sheet.top();
   if(!showable()||!base?.photo||!$('#newKeepsake'))return;
   if(base.photo.pending)return toast('請等相框完成');
   let video=false;
   try{
     const c=document.createElement('canvas');c.width=c.height=4;
     video=!!document.createElement('video').canPlayType('video/webm; codecs="vp8"')&&c.toDataURL('image/webp',.9).startsWith('data:image/webp')
   }catch{}
   const s=BluuStudio;
   const o={title:'布嚕小短片',poster:base.photo.source?Photo.src(base.photo.source):'',reel:true,
     turn:!!Album.spin||!s.current.clip,item:s.current,rate:s.rate||1,duration:s.duration||0,
     fmt:'gif',large:!DB.pref('low',false)&&!W.lowP,video,visit:UI.visit,
     body:()=>{
       const {size,frames,ms}=info(o);
       const pick=(tag,label,opts,chosen)=>h`<div class="brFilmPick"><b>${label}</b>
         <div class="shelfRail" role="group" aria-label="${label}">${opts.map(([k,n])=>shelfTab('brFilmSet:'+tag+'-'+k,n,k===chosen))}</div></div>`;
       return h`<section class="brFilm">
         <div class="brMovie" aria-busy="${!!o.run}">${o.play&&o.fmt==='webm'?
           h`<video src="${o.url}" muted loop autoplay playsinline controls aria-label="無聲短片預覽"></video>`:
           h`<img src="${o.play?o.url:o.cover||o.poster}" alt="${o.play?'動圖預覽':'定格畫面'}">`}
           ${o.blob?h`<button data-a="brFilmPlay">${ic(o.play?'pause':'play')}${o.play?'停止':'播放'}</button>`:''}
         </div>
         <div class="brFilmMeta"><b>${CLIPS[o.item.clip]?.n||'造型轉台'}</b>
           <span>${ms/1000} 秒 · ${size} px · 無聲</span></div>
         ${o.run?h`<div class="brDevelop">
           <progress id="brReelBar" max="${frames}" value="${o.run.at}" aria-label="處理畫格"></progress>
           <b id="brReelCount">${o.run.at} / ${frames}</b></div>`:
           o.blob?h`<div class="brFilmMeta"><button data-a="brFilmAgain">${ic('left')}重新拍攝</button>
            <span>${o.fmt.toUpperCase()} · ${(o.blob.size/1024<1000?Math.ceil(o.blob.size/1024)+' KB':(o.blob.size/1048576).toFixed(1)+' MB')}</span></div>`:h`
           ${o.video?pick('fmt','格式',[['gif','GIF 動圖'],['webm','WebM 短片']],o.fmt):''}
           ${pick('large','尺寸',[['0','256 px'],['1','384 px']],o.large?'1':'0')}
           ${o.item.clip?pick('turn','鏡頭',[['0','目前角度'],['1','環繞一圈']],o.turn?'1':'0'):''}
           <p role="status">${o.message||(o.duration*1000/o.rate>ms?'只取開頭 4 秒':o.item.clip?'從動作起點開始':'沿用目前的服裝和配色')}</p>`}
       </section>`
     },
     foot:()=>o.run?btn('brFilmStop','取消製作','s'):o.blob?btn('brFilmSave','下載 '+o.fmt.toUpperCase(),'','download'):
       btn('brFilmStart',o.fmt==='gif'?'製作動圖':'製作短片','','play'),
     onClose:()=>{o.closed=true;end(o,o.run,'');discard(o);Photo.release(o.poster)}
   };
   Sheet.open(o)
 }
 const stop=()=>{
   const o=top();
   if(o?.run)end(o,o.run,'已停止製作');
   if(o?.play){o.play=false;Sheet.refresh()}
 };
 addEventListener('pagehide',stop);
 addEventListener('bluu:covered',stop);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 ACTS.brFilm=open;
 ACTS.brFilmStart=()=>{const o=top();if(o&&!o.blob)take(o)};
 ACTS.brFilmStop=stop;
 ACTS.brFilmSet=x=>{
   const o=top();if(!o||o.run||o.blob)return;
   const [k,v]=x.split('-');
   if(k==='fmt')o.fmt=v==='webm'&&o.video?'webm':'gif';
   else if(k==='large'||k==='turn')o[k]=v==='1';
   Sheet.refresh()
 };
 ACTS.brFilmPlay=()=>{
   const o=top();if(!o?.blob||!showable())return;
   o.play=!o.play;Sheet.refresh()
 };
 ACTS.brFilmAgain=()=>{
   const o=top();if(!o?.blob)return;
   discard(o);o.cover=null;Sheet.refresh()
 };
 ACTS.brFilmSave=async()=>{
   const o=top();
   if(!o?.blob||o.saving||!showable())return;
   o.saving=true;
   try{await Saver.save('Bluu-'+today()+'-'+(CLIPS[o.item.clip]?.id||'look')+'.'+o.fmt,o.blob)}
   catch{toast('下載未完成，可再試一次')}
   finally{o.saving=false}
 };
 return {ready}
})();
