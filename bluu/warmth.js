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
   if(Sheet.st.length){Sheet.close();return true}
   if(Edit.on){Edit.close();return true}
   if(Player.on){Player.quit();return true}
   if(Cook.on){ACTS.kquit();return true}
   if(UI.sub){UI.go(UI.tab);return true}
   if(UI.tab!=='home'){UI.go('home');return true}
   return false;
 }
 function route(hash){
   if(typeof hash!=='string'||!hash.startsWith('#')||Edit.on||Player.on||Cook.on||Sheet.st.length)return;
   const {tab,sub}=UI.hashRoute(hash);UI.go(tab,sub);
 }
 function offline(show){
   show('');
   return new Promise(done=>{
   let started=false;
   ask2('儲存離線素材','下載布嚕的食材、場景圖片和音景，另需約 30 MB。建議在 Wi-Fi 下使用。','下載',async()=>{
     started=true;
     show('準備離線素材…');
     let port,timer;
     try{
       const reg=await navigator.serviceWorker.getRegistration('./');
       if(!reg?.active||reg.scope!==new URL('./',location.href).href)throw Error('pending');
       const channel=new MessageChannel();
       port=channel.port1;
       await new Promise((resolve,reject)=>{
         const reset=()=>{clearTimeout(timer);timer=setTimeout(reject,90000)};
         reset();
         port.onmessage=({data})=>{
           reset();
           if(data.done)return resolve();
           if(data.failed)return reject(Error('offline'));
           show('儲存離線素材 · '+data.index+' / '+data.total);
         };
         reg.active.postMessage({type:'bluu:save-static'},[channel.port2]);
       });
       show('已儲存離線素材');
     }catch{show('素材還沒準備好，請連線後再試。')}
     finally{clearTimeout(timer);port?.close();done()}
   });
   Sheet.top().onClose=()=>queueMicrotask(()=>{if(!started)done()});
   });
 }
 window.BluuShell=Object.freeze({back,route,cover,get covered(){return covered},
   offline:window.isSecureContext&&'serviceWorker'in navigator&&/^https?:$/.test(location.protocol)?offline:null});
 if(frameElement?.id==='bw-app')frameElement.dispatchEvent(new parent.Event('bluu:ready'));
})();
