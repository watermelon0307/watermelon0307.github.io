'use strict';
/* A live inspection camera attached to the touch lab. It reads the animated
   points after the arm, leg, collar and ear constraints. It never poses them. */
(()=>{
 const T=BluuTouch,B=BluuStudio;
 const live=()=>T.closeUp&&UI.tab==='house'&&UI.sub==='touch'&&BluuShowcase.live===T&&Stage.ok;
 const wants=(el,k,val)=>{if(el&&el.getAttribute(k)!==val)el.setAttribute(k,val)};
 Object.assign(T,{
   closeUp:false,detailSide:1,
   focusControls(){
     if(!this.closeUp)return h`<button data-a="petFocus" class="petLens" aria-pressed="false">${ic('macro')}特寫</button>`;
     return h`<button data-a="petFocus" class="petLens" aria-pressed="true">${ic('macro')}全身</button>`
   },
   detailBar(){
     return h`<div class="petFilm" aria-label="特寫控制">
       <button data-a="petRate" class="petRate" aria-label="切換播放速度">${B.rate||1}×</button>
       <button data-a="petFreeze" aria-label="暫停">${ic('pause')}</button>
       <button data-a="petShot" aria-label="定格拍照">${ic('camera')}</button></div>`
   },
   detailList(){
     const item=this.parts[this.part];
     return item?h`<div class="petVariants" role="group" aria-label="${item.name}的反應">${item.replies.map((name,v)=>h`<button data-a="petVariant:${item.id}:${v}" aria-pressed="${String(this.reply===name)}">${name}</button>`)}</div>`:''
   },
   feedback(){
     if(!live())return;
     const r=$('#petVariants');
     if(r){
       if(r.dataset.part!==this.part){
         r.innerHTML=val(this.detailList());r.dataset.part=this.part
       }
       for(const b of $$('#petVariants button'))wants(b,'aria-pressed',String(this.reply===b.textContent))
     }
     const label=$('#petZoomLabel');
     if(label){
       const dual=this.part==='foot'||this.part==='eye';
       const side=this.detailSide<0?'右':'左',other=this.detailSide<0?'左':'右';
       const spot=this.part==='eye'?'眼':this.parts[this.part].name;
       const swap=label.querySelector('button');
       label.querySelector('span').textContent=(dual?side:'')+spot+'特寫';
       swap.hidden=!dual;
       if(dual)wants(swap,'aria-label','改看'+other+spot)
     }
     const freeze=$('[data-a="petFreeze"]');
     if(freeze){
       const name=B.paused?'繼續':'暫停';
       if(freeze.getAttribute('aria-label')!==name)freeze.innerHTML=val(ic(B.paused?'play':'pause'));
       wants(freeze,'aria-label',name);
       wants(freeze,'aria-pressed',String(!!B.paused))
     }
     const rate=$('[data-a="petRate"]');if(rate)rate.textContent=(B.rate||1)+'×'
   },
   track(active){
     if(!Stage.ok||UI.tab!=='house'||UI.sub!=='touch')return;
     this.closeUp=!!active;
     if(!window.BluuTouchBook?.current){B.rate=1;B.paused=false}
     B.autoFit=false;
     W.zm=W.zmT=1;
     if(active){
       this.detailSide=this.event?.sd??this.detailSide;
       this.frameDetail(1/60)
     }else W.shot(B.basePose);
     if(Life.reduced()){W.snap=1;W.stepCam(.016)}
     document.body.classList.toggle('petCloseUp',this.closeUp);
     BluuShowcase.overlay();
     const area=$('#petVariants');if(area){area.hidden=!active;area.innerHTML='';delete area.dataset.part}
     this.feedback();
     $('[data-a="petFocus"]')?.focus({preventScroll:true})
   },
   frameDetail(dt){
     if(!live()||!W.A.rig?.hc)return false;
     const r=W.A.rig,id=this.part,H=v=>r.hl(v),C=r.at('Chest');
     const side=this.detailSide<0?-1:1;
     const hits=this.volumes(r).filter(h=>h.k===id);
     let aim=hits.find(h=>h.sd===side)?.x||hits[0]?.x||C;
     let size=1.24,pitch=.11;
     switch(id){
       case 'mouth':aim=H([0,-.209,.379]);size=.84;pitch=.061;break;
       case 'nose':aim=H([0,-.181,.392]);size=.91;pitch=.055;break;
       case 'chin':aim=H([0,-.246,.325]);size=.93;pitch=.049;break;
       case 'eye':case 'forehead':aim=H([id==='eye'?side*.069:0,-.108,.268]);size=1.055;break;
       case 'cheekL':case 'cheekR':aim=V.lerp(aim,H([0,-.19,.315]),.38);size=.852;break;
       case 'earL':case 'earR':aim=V.lerp(hits[2]?.x||aim,r.hc,.32);size=1.18;break;
       case 'pawL':case 'pawR':aim=V.lerp(aim,C,.214);size=.716;pitch=.058;break;
       case 'foot':aim=V.lerp(aim,r.at('Pelvis'),.2);size=.69;pitch=.047;break;
       case 'tail':aim=V.lerp(hits.at(-1)?.x||aim,r.at('Pelvis'),.42);size=.936;break;
       case 'hat':aim=V.lerp(aim,r.hc,.38);size=1.3;pitch=.205;break;
       case 'bag':case 'back':case 'rump':size=1.05;break;
       case 'belly':case 'coat':case 'chest':case 'neck':size=1.026;pitch=.058;break;
       default:aim=H([0,-.048,.117]);size=1.546
     }
     if(!aim.every(Number.isFinite))return false;
     // Allow space above and below for the controls on landscape phones.
     const height=$('#stage').clientHeight;
     const ext=size*clamp(370/Math.max(260,height),1,1.20);
     W.shot({w:size,h:ext,pitch,lock:aim});
     const c=W.cam,k=Life.reduced()?1:1-Math.exp(-8.9*dt);
     c.t=V.lerp(c.t,aim,k);c.w=lerp(c.w,size,k);c.h=lerp(c.h,ext,k);
     if(Life.reduced())W.snap=1;
     W.stepCam(.00001);
     return true
   }
 });
 Object.assign(ACTS,{
   petFocus:()=>T.track(!T.closeUp),
   petRate:()=>{
     if(!live())return;
     B.rate=B.rate===1?.5:B.rate===.5?.75:1;T.feedback()
   },
   petFreeze:()=>{
     if(!live())return;
     if(window.BluuTouchBook?.current)return BluuTouchBook.freeze();
     B.paused=!B.paused;
     if(B.paused){
       clearTimeout(T.delay);T.points.clear();T.drag=null;T.multi=false;
       if(T.event?.held){T.event.held=false;T.event.life=T.event.t+.57}
       T.counter(0);T.mt=-1e4;T.flakes.forEach(f=>f.el.remove());T.flakes.length=0;
     }
     T.feedback()
   },
   petSwapSide:()=>{
     if(!live()||!['foot','eye'].includes(T.part))return;
     const choice=T.parts[T.part].replies.indexOf(T.reply);
     T.choose(T.part,Math.max(0,choice),T.detailSide<0?1:-1)
   },
   petVariant:(id,variant)=>{
     if(live()&&T.parts[id]?.replies[Number(variant)])T.choose(id,+variant)
   },
   petShot:()=>{
     if(!live()||Sheet.st.length)return;
     const before=B.paused;
     B.paused=true;T.feedback();
     const restore=()=>{if(live()){B.paused=before;T.feedback()}};
     Album.capture(false,T.reply==='摸摸布嚕'?'布嚕 · '+T.parts[T.part].name:T.reply);
     const s=Sheet.top();
     if(!s?.photo){restore();return}
     const end=s.onClose;s.onClose=()=>{end?.();restore()}
   }
 })
})();
