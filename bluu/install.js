'use strict';
// A parent app can own a separate worker at /. Its "ready" promise does
// not prove that this app's cache is usable. Watch our registration only.
if(window.isSecureContext&&/^https?:$/.test(location.protocol)&&'serviceWorker' in navigator&&!window.claude?.use){
 (()=>{
   const scope=new URL('./',location.href).href;
   const entry=new URL('sw.js',scope).href;
   const watched=new WeakSet();
   let pending=false,started=false,registration=null;
   const ours=w=>w?.scriptURL===entry;
   const publish=(status,version='')=>{
     const data=document.documentElement.dataset;
     if(data.offline===status&&(data.offlineUpdate||'')===version)return;
     data.offline=status;
     if(version)data.offlineUpdate=version;else delete data.offlineUpdate;
     window.dispatchEvent(new Event('bluu:offline'))
   };
   function inspect(){
     const r=registration;
     const active=ours(r?.active)&&r.active.state==='activated';
     const waiting=ours(r?.waiting)&&r.waiting.state==='installed';
     const running=ours(r?.installing)&&r.installing.state!=='redundant'||ours(r?.active)&&r.active.state==='activating';
     for(const w of [r?.installing,r?.waiting,r?.active]){
       if(!ours(w)||watched.has(w))continue;
       watched.add(w);w.addEventListener('statechange',inspect)
     }
     publish(active?'ready':pending||running||waiting?'installing':'unavailable',
       active&&waiting?'waiting':active&&running?'loading':'')
   }
   function observe(r){
     if(r?.scope!==scope||r===registration)return;
     registration?.removeEventListener('updatefound',inspect);
     registration=r;r.addEventListener('updatefound',inspect)
   }
   async function install(){
     if(pending)return;
     started=pending=true;
     inspect();
     try{
       const sw=navigator.serviceWorker;
       observe(await sw.getRegistration(scope));
       inspect();
       if(!registration?.installing&&(!ours(registration?.active)||navigator.onLine!==false)){
         observe(await sw.register(entry,{scope,updateViaCache:'none'}))
       }
     }catch{}finally{
       pending=false;inspect()
     }
   }
   // An explicit download may be requested on the very first screen,
   // before load or while this scope is still installing. Never fall back
   // to a worker owned by the outer app. No forced activation or reload.
   async function forDownload(signal){
     if(signal.aborted)throw Error('paused');
     const r=await navigator.serviceWorker.getRegistration(scope);
     const active=x=>x?.scope===scope&&ours(x.active)&&x.active.state==='activated';
     if(active(r))return r.active;
     if(signal.aborted)throw Error('paused');
     return new Promise((resolve,reject)=>{
       const timeout=setTimeout(()=>end('pending'),90000);
       const end=code=>{
         clearTimeout(timeout);
         signal.removeEventListener('abort',pause);
         window.removeEventListener('bluu:offline',check);
         if(code)reject(Error(code));else resolve(registration.active)
       };
       const pause=()=>end('paused');
       const check=()=>{
         if(active(registration))end();
         else if(document.documentElement.dataset.offline==='unavailable')end('pending')
       };
       signal.addEventListener('abort',pause,{once:true});
       window.addEventListener('bluu:offline',check);
       if(!pending&&(!started||document.documentElement.dataset.offline!=='installing'))install();
       check()
     })
   }
   window.BluuInstall=Object.freeze({retry:install,forDownload});
   window.addEventListener('load',()=>{if(!started)install()},{once:true});
   // A single reconnect may rescue a failed first install. Do not loop
   // on corrupt files, refresh the page, or force a waiting update.
   window.addEventListener('online',()=>{
     if(started&&document.documentElement.dataset.offline==='unavailable')install()
   })
 })()
}
