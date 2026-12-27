'use strict';
/* The actor and gesture clock stay live across the drawer. Only the garment,
   its trim and related IK clearance change, even on a paused close-up. */
(()=>{
 const B=BluuStudio,T=BluuTouch,D=BluuTouchBook;
 const active=()=>Stage.ok&&UI.tab==='house'&&UI.sub==='touch'&&BluuShowcase.live===T;
 const same=(a,b)=>JSON.stringify(cleanLook(a))===JSON.stringify(cleanLook(b));
 const records=LOOKBOOK.map(([id,name,set,wear])=>({id,name,set,wear}));
 let sets=true;
 const fit=r=>sets?{...r.wear}:r.wear.coat?{coat:r.wear.coat}:{};
 const heading=w=>records.find(r=>same(r.wear,w))?.name||CLOTHBOOK[w.coat]?.[0]||'我的搭配';
 function page(){
   const wear=W.outfit,pinned=same(wear,T.original);
   return h`<section class="instantFitting">
     <div class="fitCurrent">
       <div><small>${pinned?'小屋穿搭':'目前試穿'}</small><b>${heading(wear)}</b></div>
       ${pinned?'':btn('petWearReset','還原','s sm','swap')}
       ${pinned?'':btn('petWearHome','穿到小屋','sm','house')}
     </div>
     <div class="petFitPicker" role="group" aria-label="試穿方式">
      <button data-a="petWithExtras:1" aria-pressed="${String(sets)}">整套造型</button>
      <button data-a="petWithExtras:0" aria-pressed="${String(!sets)}">只穿上衣</button></div>
     <p>${Sheet.top()?.wasFrozen?'保留同一幀，比較爪子和袖口。':'輕點造型試穿，只在這裡預覽。'}${pinned?'':'想保留這套，請按「穿到小屋」。'}</p>
     <div class="petFitGrid">${records.map(r=>{
       const single=!sets&&r.wear.coat,key=single?'coat_'+single:'look_'+r.id;
       const text=single?CLOTHBOOK[single][0]:r.name;
       return h`<button data-a="petFit:${r.id}" aria-pressed="${String(same(fit(r),wear))}">
        <span style="--swatch:${BluuBook.sets[r.set][3]}"><img alt="" src="${bluuAsset('img/toys/'+key+'.webp')}" decoding="async" draggable="false">${ic('check')}</span><b>${text}</b>
       </button>`
     })}</div>
   </section>`
 }
 function apply(w){
   if(!active())return;
   if(Sheet.top()?.touchFit)Sheet.close();
   D.autoTrial=false;
   T.trial=false;
   T.localWear=cleanLook(w);
   T.redress({...T.localWear});
   // Static previews do not advance the animation clock when changing clothes.
   if(B.paused){W.ddt=0;W.draw()}
   T.feedback(); D.update()
 }
 Object.assign(ACTS,{
   petCloset:()=>{
     if(!active()||Sheet.st.length)return;
     const paused=B.paused;
     B.paused=true;
     Sheet.open({title:'觸摸試衣間',touchFit:1,wasFrozen:paused,body:page,
       onClose:()=>{if(active()){B.paused=paused;D.update();T.feedback()}}})
   },
   petWithExtras:v=>{if(Sheet.top()?.touchFit){sets=v==='1';Sheet.refresh()}},
   petFit:key=>{const r=records.find(q=>q.id===key);if(r)apply(fit(r))},
   petWearReset:()=>apply(T.original),
   petWearHome:()=>{
     if(!active()||!Sheet.top()?.touchFit)return;
     const w=cleanLook(W.outfit);
     Sheet.close();Album.wearHome(w)
   }
 })
})();
