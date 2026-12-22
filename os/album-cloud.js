/* WARMTH OS 相簿 • private Storage + compare-and-swap manifests.
 * The client never sends private media without the album's explicit
 * opt-in. The backup is account protected, not end-to-end encrypted.
 * Every file is stored once per kind and verified before a local import.
 * Loading this module alone grants no permissions or background tasks. */
(function(){
  'use strict';
  if(window.WarmthAlbumCloud)return;
  const DB=window.WarmthAlbum,local=DB.cloud;
  const BUCKET='warmth-saves',MAX_FILE=100*1048576,MAX_LIST=32*1048576;
  const TOP=(()=>{try{return window.top?.location.origin===location.origin?window.top:window;}catch{return window;}})();
  const state={state:'off',msg:'',at:0,p:0,used:0,max:0};
  const subs=new Set();
  let running=null,controller=null,timer=0,prompt=null,subscribed=false;
  function set(changes){
    Object.assign(state,changes);
    for(const fn of subs)try{fn({...state});}catch{}
  }
  function err(code,message){return Object.assign(Error(message),{code});}
  function requireValue(condition,code='CHANGED',message='登入、權限或資料有變動，請再次同步。'){
    if(!condition)throw err(code,message);
  }
  const config=()=>{
    const c=TOP.YOWEN_AUTH_CONFIG||window.YOWEN_AUTH_CONFIG||{};
    return {url:String(c.supabaseUrl||'').replace(/\/+$/,''),
      key:String(c.supabasePublishableKey||c.supabaseAnonKey||'')};
  };
  function scope(){return TOP.YWIdn?.scope||'origin';}
  function user(token){
    try{
      const part=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
      const id=JSON.parse(atob(part.padEnd(Math.ceil(part.length/4)*4,'='))).sub;
      return /^[a-f0-9-]{36}$/.test(id)?id:'';
    }catch{return '';}
  }
  async function token(){return await TOP.YowenID?.accessToken?.()||'';}
  const freshId=()=>crypto.randomUUID();
  const enc=s=>s.split('/').map(encodeURIComponent).join('/');
  async function sha(blob){
    requireValue(crypto.subtle,'SECURE','需使用安全連線才能同步相簿');
    const h=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
    return Array.from(new Uint8Array(h),x=>x.toString(16).padStart(2,'0')).join('');
  }
  async function identity(){
    const cfg=config(),s=scope(),uid=user(await token());
    requireValue(uid,'AUTH','請先登入 WARMTH 帳號');
    requireValue(cfg.url&&cfg.key,'CONFIG','此環境尚未連接雲端備份');
    const tag=uid+'/'+s;
    const current=()=>scope()===s&&config().url===cfg.url&&
      TOP.YWIdn?.isCurrent?.()!==false&&window.YWIdn?.isCurrent?.()!==false&&
      (!TOP.YWIdn?.account||TOP.YWIdn.account===uid)&&(!window.YWIdn?.account||window.YWIdn.account===uid);
    requireValue(current());
    return {uid,cfg,scope:s,tag,current,root:tag+'/album/'};
  }
  class Transfer{
    constructor(who,signal,permission=null){
      this.who=who;
      this.signal=signal;
      this.permission=permission;
      this.guard=p=>!signal.aborted&&who.current()&&(!permission||
        (p?.cloud===true&&p.cloudOwner===who.tag&&p.cloudSession===permission.cloudSession&&
         !!p.cloudPriv===!!permission.cloudPriv));
    }
    async verify(){
      requireValue(this.guard(this.permission?await DB.prefs():null));
      requireValue(user(await token())===this.who.uid&&this.who.current()&&!this.signal.aborted);
    }
    async request(path,options={},check){
      const {cfg,current,uid}=this.who,tok=await token();
      requireValue(user(tok)===uid,'AUTH','相簿帳號已變更，請重新開啟');
      if(check)await check();
      requireValue(this.guard(this.permission?await DB.prefs():null)&&current());
      const ac=new AbortController(),cancel=()=>ac.abort();
      const timer=setTimeout(cancel,90000);
      this.signal.addEventListener('abort',cancel,{once:true});
      try{
        requireValue(!this.signal.aborted);
        const r=await fetch(cfg.url+path,{...options,cache:'no-store',credentials:'omit',redirect:'error',
          signal:ac.signal,headers:{Authorization:'Bearer '+tok,apikey:cfg.key,...options.headers}});
        if(!r.ok){
          const j=await r.json().catch(()=>({}));
          const message=String(j.message||j.error||'');
          if(/ALBUM_STALE/.test(message))throw err('STALE','另一台裝置剛儲存。請重新同步，兩邊的變更都還在。');
          if(/ALBUM_MISSING/.test(message))throw err('MISSING','雲端檔案不完整，未建立新版本。');
          if(r.status===409||j.statusCode==='409'||/already exists|duplicate/i.test(message))throw err('EXISTS','檔案已存在');
          if(r.status===401)throw err('AUTH','登入過期，請重新登入。');
          if(r.status===413||/row-level security|quota|too large/i.test(message))
            throw err('FULL','儲存空間不足或檔案未獲授權。原備份已保留。');
          if(j.code==='PGRST202'||r.status===404&&path.includes('/rpc/'))
            throw err('UPGRADE','雲端相簿版本服務尚未更新，原備份已保留。');
          throw err('HTTP','讀取或儲存雲端相簿失敗（'+r.status+'），請重新同步。');
        }
        const data=options.blob?await r.blob():await r.json();
        requireValue(!this.signal.aborted&&current());
        return data;
      }catch(e){
        if(this.signal.aborted)throw err('CANCEL','同步已停止。重新同步會先核對雲端版本。');
        if(e.name==='AbortError')throw err('TIMEOUT','連線逾時，請重新同步。');
        if(typeof e.code==='string')throw e;
        throw err('NETWORK','網路中斷或雲端資料不完整。請重新同步。');
      }finally{
        this.signal.removeEventListener('abort',cancel);clearTimeout(timer);
      }
    }
    rpc(name,args,check){
      return this.request('/rest/v1/rpc/warmth_'+name,{method:'POST',
        headers:{'content-type':'application/json'},body:JSON.stringify(args)},check);
    }
    async versions(){
      const result=await this.rpc('album_state',{p_scope:this.who.scope});
      requireValue(result?.scope===this.who.scope&&result.head?.token&&Array.isArray(result.versions),
        'FORMAT','無法確認雲端版本');
      return result;
    }
    async get(path,limit=MAX_FILE){
      requireValue(/^(?:manifest\.json|(?:v2\/)?[moe]\/[a-f0-9]{64})$/.test(path),'FORMAT','無法確認檔案所在的相簿');
      const b=await this.request('/storage/v1/object/authenticated/'+BUCKET+'/'+enc(this.who.root+path),{blob:true});
      requireValue(b?.size>0&&b.size<=limit,'SIZE','雲端檔案大小不符，已停止還原。');
      requireValue(path==='manifest.json'||path.endsWith('/'+await sha(b)),'CORRUPT','檔案內容不符，未寫入這台裝置。');
      return b;
    }
    async put(kind,b,check){
      requireValue(b?.size>0&&b.size<=(kind==='m'?MAX_LIST:MAX_FILE),'SIZE','圖片或清單超過單檔限制，未覆寫原備份。');
      const hash=await sha(b),path='v2/'+kind+'/'+hash;
      try{
        await this.request('/storage/v1/object/'+BUCKET+'/'+enc(this.who.root+path),{
          method:'POST',body:b,headers:{'content-type':b.type||'application/octet-stream','x-upsert':'false'}},check);
      }catch(e){
        // A previous interrupted save or another device may have staged
        // this content. Accept only a byte-for-byte verified existing file.
        if(e.code!=='EXISTS')throw e;
        await this.get(path);
      }
      return path;
    }
    async manifest(version,format){
      if(!version.file){
        requireValue(version.token==='empty');
        return {data:format.parseManifest('{"v":2,"photos":[],"albums":[]}')};
      }
      requireValue(version.bytes>0&&version.bytes<=MAX_LIST,'SIZE','備份清單過大，已保留原備份。');
      const bytes=await this.get(version.file,MAX_LIST);
      requireValue(bytes.size===version.bytes,'STALE','清單已變更，請重新比對。');
      return {data:format.parseManifest(await bytes.text()),bytes};
    }
    async stage(batch,p,format){
      requireValue(!p.priv||this.permission.cloudPriv);
      const o=await this.get(format.media(p,'o'));
      const e=p.esha?await this.get(format.media(p,'e')):null;
      await local.stage(batch,p.id,o,e,this.guard,p.priv);
    }
  }

  async function openTransfer(signal){
    const who=await identity(),p=await DB.prefs();
    requireValue(p.cloud,'OFF','這台裝置的雲端相簿已關閉');
    requireValue(p.cloudOwner===who.tag&&p.cloudSession,'BIND',
      '需確認此帳號的版本保護。原本的照片與雲端備份都還在。');
    return new Transfer(who,signal,p);
  }
  function launch(message,work){
    if(running)throw err('BUSY','請先等目前的同步完成，或停止同步。');
    controller=new AbortController();
    const signal=controller.signal;
    clearTimeout(timer);
    set({state:'sync',p:1,msg:message,code:''});
    running=Promise.resolve().then(()=>work(signal)).then(async result=>{
      const prefs=await DB.prefs();
      set({state:prefs.cloud?'idle':'off',p:100,at:prefs.cloudAt||0,code:'',msg:''});
      if(prefs.cloud)quota().catch(()=>{});
      return result;
    }).catch(e=>{
      set({state:'err',msg:e.message||'同步失敗',code:e.code||'',p:0});
      throw e;
    }).finally(()=>{controller=null;running=null;});
    return running;
  }
  function progress(label,index,total){
    set({msg:label+' '+index+' / '+total,p:Math.min(94,8+Math.round(86*index/Math.max(1,total)))});
  }
  function approvalKey(client,before,head){
    return JSON.stringify([client.who.tag,client.permission.cloudSession,!!client.permission.cloudPriv,
      head.token,before.photos.map(local.stamp),before.albums,before.gone,before.goneA]);
  }
  function checkApproval(plan,client,before,head,approval,legacy){
    const key=approvalKey(client,before,head);
    if(approval){
      requireValue(approval.key===key&&approval.until>Date.now(),'STALE','清單已更新或確認逾時，請再比對一次。');
      return;
    }
    if(!plan.conflicts&&!plan.catalogConflicts&&!legacy)return;
    const id=freshId();
    prompt={id,key,until:Date.now()+300000};
    const messages=[];
    if(legacy)messages.push('會先保留舊版備份，之後舊網頁需要更新才能同步相簿。');
    const copies=plan.conflicts-plan.restoreConflicts;
    if(copies)messages.push(copies+' 張照片的版本不同。保留本機修改，雲端版本會另存副本。');
    if(plan.restoreConflicts)messages.push(plan.restoreConflicts+' 張照片在別處已刪除，將把本機修改重新備份。');
    if(plan.catalogConflicts)messages.push(plan.catalogConflicts+' 本相冊的設定不同。這次採用本機設定，舊版仍可查閱。');
    const e=err('REVIEW',messages.join('\n'));
    e.review=id;e.action=copies?'保留兩份並同步':'確認並同步';
    throw e;
  }
  async function compare(client,format,approval,batch){
    const {guard,permission,who}=client;
    await local.clean();
    const before=await local.snapshot(guard);
    const {head}=await client.versions();
    const remote=await client.manifest(head,format);
    const legacy=head.file==='manifest.json';
    const byId=new Map(before.photos.map(p=>[p.id,p]));
    const cloud=new Map(remote.data.photos.map(p=>[p.id,p]));
    const input={...before,photos:before.photos.map(p=>({...p}))};
    requireValue(!before.base?.owner||before.base.owner===who.tag,'AUTH','請切換到這本相簿原本的帳號。');
    // A commit reply may have been lost. Recognise identical uploaded
    // bytes before suggesting any duplicate, even without a local receipt.
    const linked=[];
    for(const p of input.photos){
      const r=cloud.get(p.id);
      if(!r||p.priv&&!permission.cloudPriv||p.osha&&(!p.edited||p.esha)||p.mt!==r.mt)continue;
      const files=await local.source(guard,byId.get(p.id));
      if(await sha(files.o)!==r.osha||!!files.e!==!!r.esha||files.e&&await sha(files.e)!==r.esha)continue;
      for(const k of ['osha','ov','esha','ev'])if(r[k])p[k]=r[k];
      linked.push(p);
    }
    const plan=format.mergeAlbum(input,remote.data,{privateBackup:!!permission.cloudPriv,now:Date.now(),uid:freshId});
    checkApproval(plan,client,before,head,approval,legacy);
    const changed=new Set(plan.changes.map(x=>x.photo.id));
    for(const p of linked)if(!changed.has(p.id))plan.changes.push({photo:p,staged:false});
    const total=plan.changes.length+plan.uploads.length;
    let count=0;
    for(const item of plan.changes){
      progress('核對照片',++count,total);
      if(item.staged)await client.stage(batch,item.photo,format);
    }
    for(const p of plan.uploads){
      const orig=byId.get(p.id);
      progress('準備備份',++count,total);
      const check=()=>local.source(guard,orig,false);
      await check();
      if(p.osha&&(!p.edited||p.esha))continue;
      const parts=await local.source(guard,orig);
      for(const kind of ['o','e']){
        const b=parts[kind];
        if(!b||p[kind+'sha'])continue;
        const file=await client.put(kind,b,check);
        p[kind+'sha']=file.split('/').at(-1);
        p[kind+'v']=2;
      }
    }
    const data=plan.finish(),refs=format.references(data);
    const bytes=new Blob([JSON.stringify(data)],{type:'application/json'});
    const check=async()=>{await local.validate(guard,before);await client.verify();};
    const path='v2/m/'+await sha(bytes);
    set({msg:'核對備份版本…',p:95});
    let rev=head.rev;
    if(head.file!==path){
      const args={p_scope:who.scope,p_expected:head.token,p_file:path,p_refs:refs};
      if(legacy){
        args.p_legacy_file=await client.put('m',remote.bytes,check);
        args.p_legacy_refs=format.references(remote.data);
      }
      await client.put('m',bytes,check);
      const result=await client.rpc('album_commit',args,check);
      requireValue(['saved','unchanged'].includes(result?.status)&&Number.isSafeInteger(result.rev));
      rev=result.rev;
    }else requireValue((await client.versions()).head.token===head.token,'STALE','另一台裝置已更新，請再次同步。');
    set({msg:'更新這台裝置…',p:98});
    await client.verify();
    plan.at=Date.now();
    plan.base.owner=who.tag;
    plan.base.rev=rev;
    await local.apply(guard,before,plan,batch);
    return {rev,up:plan.uploads.length,down:plan.changes.filter(x=>x.staged).length,del:plan.del,
      conflicts:plan.conflicts,catalogConflicts:plan.catalogConflicts};
  }
  async function withStage(signal,fn){
    const client=await openTransfer(signal),batch=Date.now()+':'+freshId();
    const format=await import('./album-sync.mjs');
    try{return await fn(client,format,batch);}
    finally{await local.discard(batch).catch(()=>{});}
  }
  async function sync(options={}){
    const approval=options.review?prompt:null;
    if(options.review)requireValue(approval?.id===options.review,'STALE','請重新比對後確認');
    prompt=null;
    return launch('比對中…',async signal=>{
      const run=()=>withStage(signal,(client,format,batch)=>compare(client,format,approval,batch));
      try{return await run();}
      catch(e){
        if(approval||e.code!=='STALE'||signal.aborted)throw e;
        set({msg:'另一台裝置已更新，正在重新比對…',p:2});
        return run();
      }
    });
  }
  async function history(){
    const c=await openTransfer(new AbortController().signal);
    const {versions}=await c.versions();
    return versions.map(({rev,at,token,bytes})=>({rev,at,token,bytes}));
  }
  // Restore selected photos as local copies only, never replace a row or
  // restore a previously deleted item just by opening the history list.
  // A photo may have been hidden after the selected backup was made.
  // Combine the local state and every newer retained privacy label, even
  // if the latest manifest no longer contains that photo. Do not fetch
  // any image bytes to perform this check.
  async function readHistory(c,token,format){
    const before=await local.snapshot(c.guard);
    const {head,versions}=await c.versions();
    const row=versions.find(x=>x.token===token);
    requireValue(row,'STALE','找不到這一版，請重開版本紀錄。');
    const hidden=new Set(before.photos.filter(p=>p.priv).map(p=>p.id));
    for(const version of versions){
      if(version.rev<=row.rev)continue;
      const {data}=await c.manifest(version,format);
      for(const p of data.photos)if(p.priv)hidden.add(p.id);
    }
    const {data}=await c.manifest(row,format);
    const photos=data.photos.map(p=>hidden.has(p.id)?{...p,priv:true}:p);
    async function verify(){
      requireValue((await c.versions()).head.token===head.token,'STALE','備份已變更，請重開版本紀錄。');
      await c.verify();
      await local.validate(c.guard,before);
    }
    await verify();
    return {row,before,photos,verify};
  }
  async function listVersion(token){
    const access=local.historyAccess();
    const c=await openTransfer(new AbortController().signal);
    const {photos}=await readHistory(c,token,await import('./album-sync.mjs'));
    const allowed=c.permission.cloudPriv&&await access.check();
    return photos.filter(p=>!p.priv||allowed).map(p=>({id:p.id,
      name:String(p.name||'未命名照片'),bytes:p.size,at:p.at,deleted:!!p.del,private:!!p.priv}));
  }
  async function restore(token,ids){
    requireValue(Array.isArray(ids)&&ids.length&&ids.length<=50,'COUNT','請選擇 1 至 50 張照片');
    const access=local.historyAccess();
    return launch('讀取歷史版本…',signal=>withStage(signal,async(c,format,batch)=>{
      const {row,before,photos,verify}=await readHistory(c,token,format);
      const wanted=new Set(ids),changes=[];
      const selected=photos.filter(p=>wanted.has(p.id));
      requireValue(selected.length===wanted.size);
      const hasPrivate=selected.some(p=>p.priv);
      const checkAccess=async()=>requireValue(!hasPrivate||c.permission.cloudPriv&&await access.check(),
        'LOCKED','請先開啟私密備份並解鎖私密相冊。');
      for(const p of selected){
        await checkAccess();
        const restored=format.copyOf(p,freshId(),Date.now(),'還原自版本 '+row.rev);
        progress('還原副本',changes.length+1,wanted.size);
        await c.stage(batch,restored,format);
        changes.push({photo:restored,staged:true});
      }
      await verify();
      await checkAccess();
      await local.apply(c.guard,before,{changes,historyConsent:hasPrivate?access.valid:null},batch);
      schedule();
      return changes.length;
    }));
  }

  async function quota(){
    const who=await identity(),c=new Transfer(who,new AbortController().signal);
    const u=await c.rpc('save_usage',{});
    requireValue(who.current());
    const q={used:+u.bytes||0,max:+u.max_bytes||0,extra:+u.extra_bytes||0,until:u.extra_until||null};
    set({used:q.used,max:q.max});
    return q;
  }
  function stop(){
    prompt=null;
    clearTimeout(timer);
    controller?.abort();
  }
  async function enable(){
    const who=await identity(),before=await DB.prefs();
    requireValue(!before.cloudOwner||before.cloudOwner===who.tag,'AUTH','這本相簿屬於另一個雲端帳號。請先切回原本的帳號。');
    requireValue(!running,'BUSY','目前正在同步。');
    await DB.setPrefs({cloud:true,cloudOwner:who.tag,cloudSession:freshId(),
      cloudPriv:!!(before.cloudOwner===who.tag&&before.cloudPriv)},p=>
      who.current()&&p?.cloudOwner===before.cloudOwner&&p?.cloudSession===before.cloudSession);
    listen();
    return sync();
  }
  async function disable(){
    stop();
    await DB.setPrefs({cloud:false,cloudPriv:false,cloudSession:freshId()});
    set({state:'off',code:'',msg:'',p:0});
  }
  async function privacy(on){
    stop();
    await DB.setPrefs({cloudPriv:!!on,cloudSession:freshId()},p=>p?.cloud&&p.cloudOwner);
    if(on)schedule();
  }
  function schedule(){
    clearTimeout(timer);
    timer=setTimeout(async()=>{
      try{
        if(!(await DB.prefs()).cloud||prompt)return;
        if(running){schedule();return;}
        await sync();
      }catch{/* errors surface in the cloud status */}
    },20000);
  }
  function listen(){
    if(subscribed)return;
    subscribed=true;
    DB.on(what=>{
      if(what==='photos'||what==='albums')schedule();
      if(what==='prefs'||what==='external')DB.prefs().then(p=>{
        if(!p.cloud){stop();set({state:'off',p:0});}
      }).catch(stop);
    });
    window.addEventListener('pagehide',stop);
  }
  async function auto(){
    listen();
    try{
      const p=await DB.prefs();
      if(!p.cloud){set({state:'off'});return;}
      set({state:'idle',at:p.cloudAt||0});
      if(!running)await sync();
    }catch(e){if(state.state!=='err')set({state:'err',msg:e.message||'無法讀取相簿備份設定'});}
  }
  async function signedIn(){try{return !!user(await token());}catch{return false;}}
  function onChange(fn){subs.add(fn);return ()=>subs.delete(fn);}
  window.WarmthAlbumCloud={status:()=>({...state}),sync,onChange,auto,enable,disable,
    privacy,stop,quota,signedIn,history,listVersion,restore};
})();
