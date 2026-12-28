'use strict';
/* A host performance preference never rewrites personal settings or reads
   another app's storage. The direct and portable editions need no parent. */
const BluuBudget=window.BluuBudget=(()=>{
 const host=(()=>{
    try {
       if(frameElement?.id==='bw-app'&&parent.location.origin===location.origin&&
          /\/os\/Bluu\.html$/.test(parent.location.pathname)&&parent.WOS?.live)return parent
    }catch{}
 })();
 function read(){
   let p;
   try{p=host?.WarmthFluid?.policy}catch{}
   const net=navigator.connection;
   return {
     save:!!(window.BluuPacks&&(p?.dataSaver||net?.saveData||/(^|-)2g$/.test(net?.effectiveType||''))),
     small:!!(p?.lowMemory||p?.lowQuality),
     still:p?.motion===false
   }
 }
 let state=read(),allow=false,listening=false;
 const poster=()=>!!(state.save&&!allow&&!Stage.ok&&!Stage.packError&&!Life.noGL&&!window.BluuPacks?.ready('actor'));
 function syncHome(){
   if(UI.tab!=='home')return;
   document.body.classList.toggle('roomStill',!!DB.pref('stillWorld',false)||poster());
   Life.scene();
   Stage.schedule()
 }
 // Let the desktop request the lighter compositor as well as the lower
 // mesh tier, but never persist that request as a user preference.
 function appearance(){
   const low=!!DB.pref('low',false)||state.small;
   if(low)Life.endSlide();
   document.body.classList.toggle('low',low)
 }
 DB.subs.push(k=>{if(k==='pref/low'||k==='*'||k==='sync')appearance()});
 function update(){
    const next=read(),before=state;
    state=next;appearance();
    if(next.still!==before.still)Life.motion();
    if(next.small!==before.small){
       if(next.small)window.BluuInteriors?.trim?.(1);
       if(Stage.ok)Stage.quality(false)
    }
    if(next.save!==before.save||next.still!==before.still)syncHome()
 }
 function observe(){
   if(listening)return;
   listening=true;
   host?.addEventListener('wos:fluid',update);
   navigator.connection?.addEventListener?.('change',update);
   update()
 }
 function stop(){
   listening=false;
   host?.removeEventListener('wos:fluid',update);
   navigator.connection?.removeEventListener?.('change',update)
 }
 // Only answer our installing, same-origin worker. No record, account,
 // device identifier or list of user's enabled apps passes to it.
 if(window.BluuPacks&&'serviceWorker'in navigator){
    navigator.serviceWorker.addEventListener('message',e=>{
       if(e.data?.type!=='bluu:cache-budget'||!e.ports?.[0])return;
       if(e.source?.scriptURL!==new URL('./sw.js',document.baseURI).href)return;
       e.ports[0].postMessage({save:read().save});
       e.ports[0].close()
    })
 }
 addEventListener('pagehide',stop);addEventListener('pageshow',observe);
 ACTS.budgetLive=()=>{allow=true;syncHome()};
 return {poster,observe,get small(){return state.small},get still(){return state.still},get saving(){return state.save}}
})();
