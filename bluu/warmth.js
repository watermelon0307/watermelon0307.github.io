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
 // One channel per user action. Only a worker which explicitly advertises
 // pause can receive it. This also works while an older worker is active.
 async function materials(task,progress){
   let port,timer,acknowledged=false;
   const {op,part,controller}=task,signal=controller.signal;
   const full=op==='full',request=full?{type:'bluu:save-static'}:{type:'bluu:parts',op,part};
   const pause=()=>{
     if(acknowledged){port.postMessage({pause:true});task.canPause=false;progress()}
   };
   try{
     const worker=await window.BluuInstall?.forDownload(signal);
     if(signal.aborted)throw Error('paused');
     if(!worker)throw Error('pending');
     const channel=new MessageChannel();
     port=channel.port1;task.canPause=false;progress();
     signal.addEventListener('abort',pause,{once:true});
     return await new Promise((resolve,reject)=>{
       const wait=()=>{clearTimeout(timer);timer=setTimeout(()=>{
         if(acknowledged)port.postMessage({pause:true});
         reject(Error('timeout'))
       },op==='list'?9000:180000)};
       wait();
       port.onmessage=({data})=>{
         if(data.paused)return reject(Error(data.elsewhere?'elsewhere':'paused'));
         if(data.error||data.failed)return reject(Error(data.error||'failed'));
         if(full?data.done:Array.isArray(data.items))return resolve(data.items);
         wait();
         acknowledged||=data.canPause===true;
         task.canPause=acknowledged&&!signal.aborted;
         task.at=full?data.index:data.at;task.total=data.total;
         progress()
       };
       worker.postMessage(request,[channel.port2])
     })
   }finally{
     clearTimeout(timer);port?.close();
     signal.removeEventListener('abort',pause);
     task.canPause=false
   }
 }
 const why={busy:'另有素材處理中',pending:'離線版尚未就緒',quota:'空間不足，可先移除部分素材',
   paused:'已暫停，完成的素材會保留',elsewhere:'本頁已暫停，其他分頁仍在下載'};
 const note=task=>task.controller.signal.aborted?'正在暫停…':
   task.total?'下載中 '+task.at+' / '+task.total:'準備離線素材…';
 let fullJob=null;
 const panel=job=>({
   downloadJob:job,title:'離線素材',
   body:()=>h`<section class="volSpace">
    <div class="volInfo"><div class="volFiles">${img('dy_box')}</div>
     <div><b id="bwTransferText" role="status">${job.message||note(job)}</b>
     <small>${job.ended?'可從儲存管理查看各組素材':'暫停後可接續下載'}</small></div>
    </div>
    <progress class="volProgress" max="${job.total||1}" value="${job.at||0}" aria-label="下載進度"></progress>
   </section>`,
   foot:()=>job.ended?job.failed?h`${btn('close','稍後','s')}${btn('bwResume','繼續下載')}`:btn('close','完成','wide'):
    h`${btn('close','繼續使用','s')}<button class="btn" data-a="bwPause"${BluuKit.attr('hidden',!job.canPause)}>暫停下載</button>`
 });
 function revealJob(){
   if(!fullJob||Sheet.st.some(o=>o.downloadJob===fullJob))return;
   Sheet.open(panel(fullJob))
 }
 ACTS.bwPause=()=>{
   const job=Sheet.top()?.downloadJob;
   if(job===fullJob&&job?.canPause)job.controller.abort()
 };
 ACTS.bwResume=()=>{
   if(!Sheet.top()?.downloadJob?.ended||fullJob)return;
   Sheet.close();runFull(null)
 };
 async function runFull(show){
   if(fullJob)return revealJob();
   const job=fullJob={op:'full',controller:new AbortController(),canPause:true};
   const tick=()=>{
     const text=job.message||note(job);
     show?.(text);
     if(Sheet.top()?.downloadJob!==job)return;
     const el=$('#bwTransferText'),bar=$('#modal .volProgress'),button=$('#modal [data-a=bwPause]');
     if(el&&el.textContent!==text)el.textContent=text;
     if(button)button.hidden=!job.canPause;
     if(bar){bar.max=job.total||1;bar.value=job.at||0}
   };
   try{
     revealJob();tick();await materials(job,tick);
     job.message='已儲存離線素材'
   }catch(e){
     job.failed=true;job.message=why[e.message]||'下載中斷，已保留進度'
   }finally{
     fullJob=null;job.ended=true;tick();
     if(Sheet.top()?.downloadJob===job){
       if(job.failed)Sheet.refresh();else Sheet.close()
     }
     if(!show&&!Sheet.top()?.downloadJob)toast(job.message);
     window.dispatchEvent(new Event('bluu:library'))
   }
 }
 function offline(show){
   if(fullJob)return revealJob();
   show('');
   return new Promise(done=>{
     let started=false;
     ask2('儲存離線素材','完整下載約 70 MB，可暫停','下載',async()=>{
       started=true;
       try{await runFull(show)}finally{done()}
     });
     Sheet.top().onClose=()=>queueMicrotask(()=>{if(!started)done()})
   })
 }
 // Keep account and provider credentials entirely in the OS. A direct visit
 // to /os/Bluu.html has the bridge script but does not have its backend.
 const wos=(()=>{
   try{
     if(frameElement?.id==='bw-app'&&parent.location.origin===location.origin&&
        /\/os\/Bluu\.html$/.test(parent.location.pathname)&&parent.WOS?.live)return parent.WOS
   }catch{}
 })();
 // Only the containing WARMTH shell can install an official provider.
 // Do not copy its endpoint, saved credentials or session into a trip.
 const shell=wos?parent.parent:null;
 const current=()=>!!window.YWIdn?.isCurrent?.()&&!DB.outdated?.();
 const modelRoute=signal=>wos.api('/api/ai/design',{signal}).then(r=>r?.route);
 const problem=code=>Object.assign(new Error(code),{planCode:code});
 async function planningRoute(signal,link=false){
   const svc=shell.YWOfficial,owner=svc?.accountId;
   const valid=()=>!signal.aborted&&current()&&svc===shell.YWOfficial&&svc?.accountId===owner;
   const check=()=>{if(!valid())throw problem('stale')};
   const read=async()=>{
     check();
     const choice=await modelRoute(signal);
     check();
     return choice
   };
   const first=await read();
   if(!svc?.base||!['official','demo'].includes(first?.mode))return first;
   if(!svc.signedIn)throw problem('login');
   if(navigator.onLine===false)throw problem('offline');
   // A saved custom default may appear as "demo" (or temporarily as
   // official) while WARMTH verifies account permissions on startup.
   // Join the shell's existing read, then ask its router for the result.
   // Never infer access from the name or dispatch directly to this label.
   if(svc.locked?.()&&!svc.tierCached?.()&&svc.quota){
     const {provider}=await wos.api('/api/providers?view=label',{signal});
     check();
     if(provider&&(first.mode==='demo'||provider.name!==first.provider||provider.model!==first.model)){
       try{await svc.quota()}
       catch(e){
         check();
         throw problem(e?.status===401?'login':navigator.onLine===false?'offline':'access_check')
       }
       const resolved=await read();
       if(resolved?.mode!=='demo')return resolved;
       // Some accounts need the shell to finish switching to its
       // allowed service. The model event will recheck a pending sheet.
       throw problem('unavailable')
     }
   }
   if(first.mode==='official')return first;
   // A signed-in first launch can reach Bluu before the shell's delayed
   // setup. Join that single, guarded operation. It never replaces a choice.
   const allowed=()=>valid()&&svc.signedIn&&!covered;
   if(link&&svc.addProvider){
     // The one-time setup may already have run on a different installation.
     // Only the explicit reconnect action can repair an empty provider list.
     const state=await svc.status(true);
     check();
     if(state?.ready&&allowed()){
       try{await svc.addProvider(true,allowed,true)}
       catch{
         const now=await read();
         if(!now||now.mode==='demo')throw problem('save_model');
         return now
       }
     }
   }else if(allowed()){
     const startup=svc.prepareLink?.(allowed);
     if(startup)await startup;
     // A returning installation can skip auto-setup. On a retry, do
     // not strand it on the failed readiness result from the last tap.
     else if(svc.health?.ready===false)await svc.status()
   }
   const next=await read();
   if(!svc.signedIn)throw problem('login');
   if(next?.mode!=='demo'||!svc.addProvider)return next;
   const state=svc.health;
   if(state&&!state.ready&&Date.now()-state.at<30000){
     throw problem(({timeout:'lookup_timeout',rate:'rate_limited',network:'net'})[state.problem]||'service')
   }
   const label=await wos.api('/api/providers?view=label',{signal});
   check();
   if(label?.provider===null)throw problem('link');
   throw problem('unavailable')
 }
 function onModelReady(fn){
   const events=['yw-official-added','yw-official-locked'];
   for(const type of events)shell.addEventListener(type,fn);
   return ()=>{for(const type of events)shell.removeEventListener(type,fn)}
 }
 // A downloaded copy can open a new planner, never use the account
 // as a remote AI proxy. Only take a single-use marker from the shell.
 function takePlanner(){
   if(shell!==top||!current()||covered)return;
   const url=new URL(shell.location.href),key=url.searchParams.get('bluuPlan');
   if(!key||!/^(?:new|[a-f0-9]{32})$/.test(key))return;
   url.searchParams.delete('bluuPlan');
   try{shell.history.replaceState(shell.history.state,'',url.href)}catch{return}
   return key
 }
 const tripAI=wos?Object.freeze({
   current,route:modelRoute,planningRoute,onModelReady,takePlanner,
   account(){wos.go('Account')},
   send(expectedRoute,system,prompt,maxTokens,signal,image){
     return wos.api('/api/ai/design',{body:{expectedRoute,system,prompt,maxTokens,...(image?{image}:{}),timeoutMs:180000,long:true,distinctRoutes:true},signal})
   },
   settings(){wos.go('AI')}
 }):null;
 window.BluuShell=Object.freeze({back,route,cover,materials,revealJob,get downloading(){return !!fullJob},tripAI,textAI:tripAI,get covered(){return covered},
   offline:window.isSecureContext&&'serviceWorker'in navigator&&/^https?:$/.test(location.protocol)?offline:null});
 if(frameElement?.id==='bw-app')frameElement.dispatchEvent(new parent.Event('bluu:ready'));
})();
