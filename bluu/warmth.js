// WARMTH OS only. Account isolation loads before DB.init().
(() => {
 'use strict';
 let covered=false, resume=false;
 function cover(flag){
   if(covered===flag)return;
   covered=flag;
   if(flag){
     DB.saveNow();
     Vault.hide();
     window.BluuSafe?.lock?.('hidden');
     if(Player.on&&Player.phase!=='pause'&&Player.phase!=='done')Player.toggle();
     if(Mic.live)Mic.stop();
     if(Voice.t||Voice.speech)Voice.stop();
     resume=Snd.c?.state==='running';
     if(resume)Snd.c.suspend().catch(()=>{});
     for(const el of document.querySelectorAll('audio,video'))el.pause();
     window.dispatchEvent(new Event('bluu:covered'));
   }else{
     if(resume)Snd.c?.resume().catch(()=>{});
     resume=false;Life.refreshDate();if(Stage.ok)Stage.size();
     window.dispatchEvent(new Event('bluu:visible'));
   }
 }
 function back(){
   if(Edit.covered)return true;
   if(Sheet.st.length){Sheet.close();return true}
   if(Edit.on){ACTS.edx();return true}
   if(Player.on){Player.quit();return true}
   if(Cook.on){ACTS.kquit();return true}
   if(!UI.sub&&UI.tab==='home')return false;
   // WARMTH OS 已經在處理返回。只替換目前的內頁，避免多加一筆聯合歷史。
   const tab=UI.sub?UI.tab:'home';
   UI.go(tab,'','',{hist:true});
   try{history.replaceState({tab,sub:'',arg:''},'','#'+tab)}catch{}
   return true;
 }
 function route(hash){
   if(typeof hash!=='string'||!hash.startsWith('#')||Edit.on||Player.on||Cook.on||Sheet.st.length)return;
   const {tab,sub,arg}=UI.hashRoute(hash);UI.go(tab,sub,arg);
 }
 function offline(show){
   show('');
   return new Promise(done=>{
   let started=false;
   ask2('儲存離線素材','名錄、圖片和音景最多約 70 MB','下載',async()=>{
     started=true;
     show('準備離線素材…');
     let port,timer;
     try{
       const reg=await navigator.serviceWorker.getRegistration('./');
       if(!reg?.active||reg.scope!==new URL('./',location.href).href)throw Error('pending');
       const channel=new MessageChannel();
       port=channel.port1;
       await new Promise((resolve,reject)=>{
         const reset=()=>{clearTimeout(timer);timer=setTimeout(reject,240000)};
         reset();
         port.onmessage=({data})=>{
           reset();
           if(data.done)return resolve();
           if(data.failed)return reject(Error('offline'));
           show('下載中 '+data.index+' / '+data.total);
         };
         reg.active.postMessage({type:'bluu:save-static'},[channel.port2]);
       });
       show('已儲存離線素材');
     }catch{show('請連線後再試')}
     finally{clearTimeout(timer);port?.close();done()}
   });
   Sheet.top().onClose=()=>queueMicrotask(()=>{if(!started)done()});
   });
 }
 // Keep account and provider credentials entirely in the OS. A direct visit
 // to /os/Bluu.html has the bridge script but does not have its backend.
 const wos=(()=>{
   try{
     if(frameElement?.id==='bw-app'&&parent.location.origin===location.origin&&
        /\/os\/Bluu\.html$/.test(parent.location.pathname)&&parent.WOS?.live)return parent.WOS
   }catch{}
 })();
 const tripAI=wos?Object.freeze({
   current(){return !!window.YWIdn?.isCurrent?.()&&!DB.outdated?.()},
   route(signal){return wos.api('/api/ai/design',{signal}).then(r=>r?.route)},
   send(expectedRoute,system,prompt,maxTokens,signal,image){
     return wos.api('/api/ai/design',{body:{expectedRoute,system,prompt,maxTokens,...(image?{image}:{}),timeoutMs:180000,long:true,distinctRoutes:true},signal})
   },
   settings(){wos.go('AI')}
 }):null;
 window.BluuShell=Object.freeze({back,route,cover,tripAI,textAI:tripAI,get covered(){return covered},
   offline:window.isSecureContext&&'serviceWorker'in navigator&&/^https?:$/.test(location.protocol)?offline:null});
 if(frameElement?.id==='bw-app')frameElement.dispatchEvent(new parent.Event('bluu:ready'));
})();
