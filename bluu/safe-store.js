'use strict';
/* Files stay on the device. Only the individual random attachment identifiers
   are public to the backup reader. File names, tags, notes, links, keys and
   event contents are sealed. No decrypted metadata in DB, URL or app search. */
const BluuSafe=window.BluuSafe=(()=>{
 const S=SecureStore,secret=()=>S.b64(S.fresh(32));
 const id=()=>[...S.fresh(16)].map(x=>x.toString(16).padStart(2,'0')).join('');
 const version=1,logKey='safeLog/events',rootKey='safeConfig/root',deviceKey='pref/safePRF';
 const owned=k=>/^safe(?:Config|Log|File)\//.test(k);
 const owner=o=>/^[a-f0-9]{32}$/.test(o);
 const media=m=>typeof m==='string'&&/^l:pf[0-9a-f]{24}$/.test(m);
 const token=(n,s)=>{try{return typeof s==='string'&&s.length<160&&S.bytes(s).length===n}catch{return false}};
 const cipher=x=>!!x&&token(12,x.iv)&&typeof x.ct==='string'&&x.ct.length>=24&&x.ct.length<820000&&/^[a-zA-Z0-9+/=]+$/.test(x.ct);
 const root=()=>DB.get('safeConfig','root'),configured=()=>!!root();
 const allowed=(v,keys)=>Object.keys(v).every(k=>keys.includes(k));
 function validRow(k,v){
  if(!v||v.version!==version||!owner(v.owner)||v.id!==k.split('/')[1])return false;
  if(k===rootKey)return allowed(v,['id','owner','version','salt','key','minutes'])&&[1,5,15].includes(v.minutes)&&token(16,v.salt)&&cipher(v.key)&&allowed(v.key,['iv','ct']);
  if(!cipher(v))return false;
  if(k===logKey)return allowed(v,['id','owner','version','ct','iv']);
  return k.startsWith('safeFile/')&&owner(v.id)&&allowed(v,['id','owner','version','ct','iv','refs'])&&Array.isArray(v.refs)&&v.refs.length<=4&&v.refs.every(media)
 }
 function inspect(m,prior){
   const active=m[rootKey]?.x?null:m[rootKey]?.v;
   if(active&&prior&&prior.owner!==active.owner)throw Error('vault-conflict');
   const used=new Set();
   for(const [k,r] of Object.entries(m)){
    if(!owned(k)||r.x)continue;
    if(!validRow(k,r.v)||!active||r.v.owner!==active.owner)throw Error('vault-conflict');
    for(const ref of r.v.refs||[]){if(used.has(ref))throw Error('vault-conflict');used.add(ref)}
   }
 }
 const aad=(o,k)=>'bluu.private.v1/'+o+'/'+k;
 const importAES=bytes=>crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
 const dek=async raw=>{
    if(!token(32,raw))throw Error('invalid');
    const bytes=S.bytes(raw);
    try{return await importAES(bytes)}finally{bytes.fill(0)}
 };
 async function check(pw,config){
    let raw;
    try{
      if(!validRow(rootKey,config))throw Error();
      const key=await S.key(pw,config.salt);
      raw=await S.read(key,config.key,aad(config.owner,'password'));
      if(!token(32,raw))throw Error()
    }catch{throw Error('密碼不符，或這份保險庫無法讀取。')}
    return raw
 }
 async function wrap(pw,raw,o,minutes){
    const salt=S.b64(S.fresh(16)),k=await S.key(pw,salt);
    return {id:'root',version,owner:o,minutes,salt,key:await S.seal(k,raw,aad(o,'password'))}
 }
 function validFile(f){
   return !!f&&media(f.id)&&Object.hasOwn(CareFiles.ext,f.type)&&typeof f.name==='string'&&f.name.length<=130&&token(32,f.key)&&token(12,f.iv)&&Number.isInteger(f.size)&&f.size>0&&f.size<=8388608
 }
 const cats=['旅行證件','醫療文件','保險','私人相片','生活日記','合約與保固','其他'];
 const okScope=s=>!s||/^(date|trip|care|skin|item|med|visit|record)\/[a-zA-Z0-9_-]{1,70}$/.test(s);
 function valid(x){
   return x&&owner(x.id)&&cats.includes(x.cat)&&typeof x.n==='string'&&!!x.n.trim()&&x.n.length<=140&&typeof x.note==='string'&&x.note.length<=24000&&typeof x.tags==='string'&&x.tags.length<=430&&okScope(x.link)&&(!x.due||BluuTravel.date(x.due))&&Number.isFinite(x.created)&&Number.isFinite(x.updated)&&Array.isArray(x.files)&&x.files.length<=4&&x.files.every(validFile)
 }
 const requireCrypto=()=>{if(!S.available())throw Error('需要支援 Web Crypto 的安全環境。')};
 let current=null,epoch=0,autolock=0,lastAt=0,queue=Promise.resolve();
 const ready=()=>!!current,all=()=>current?[...current.items.values()].sort((a,b)=>b.updated-a.updated):[],get=k=>current?.items.get(k),logs=()=>current?.events.slice()||[];
 function lock(why=''){
   ++epoch;clearTimeout(autolock);lastAt=0;
   const prev=current;current=null;
   prev?.items.clear();if(prev)prev.events=[];
   window.BluuVaultUI?.onLock?.(why,!!prev)
 }
 function alive(s,condition){
   if(!s||current!==s||s.config!==root()||document.hidden||DB.outdated()||(condition&&!condition()))throw Error('操作已取消。請重新開啟保險庫。')
 }
 function awake(){
    if(!current)return;
    if(Date.now()-lastAt>=current.config.minutes*60000){lock('idle');return}
    lastAt=Date.now();clearTimeout(autolock);autolock=setTimeout(()=>lock('idle'),60000*current.config.minutes)
 }
 function active(s){alive(s);awake();alive(s)}
 const put=pairs=>{
    if(DB.invalid||DB.unavailable||DB.outdated()||!Vault.commit(pairs))throw Error('本機空間不足、資料已更新或未開放儲存。本次操作沒有寫入。')
 };
 async function record(s,what,doc='',prev=s.events){
   const events=[{what,at:Date.now(),doc},...prev].slice(0,96);
   const value={id:'events',version,owner:s.config.owner,...await S.seal(s.key,events,aad(s.config.owner,logKey))};
   return {events,entry:[logKey,value]}
 }
 async function readFiles(s){
   const o=s.config.owner,old=DB.get('safeLog','events');
   inspect(DB.m);
   if(old){
     const a=await S.read(s.key,old,aad(o,logKey));
     if(!Array.isArray(a)||a.length>96||a.some(e=>!Number.isFinite(e?.at)||typeof e.what!=='string'))throw Error();
     s.events=a
   }
   for(const v of DB.all('safeFile')){
     const x=await S.read(s.key,v,aad(o,'safeFile/'+v.id));
     if(!valid(x)||x.id!==v.id||v.refs.join()!==x.files.map(f=>f.id).join())throw Error();
     s.items.set(x.id,x)
   }
 }
 const checkPass=pw=>{if(typeof pw!=='string'||pw.length<8||pw.length>160||!pw.trim())throw Error('請設定 8 到 160 個字元的獨立密碼。')};
 async function enter(pw,mode='open',condition){
   requireCrypto();
   const old=root(),creating=mode==='new',now=++epoch;
   if((!!old)===creating||ready())throw Error('狀態有變更，請重新開啟。');
   if(creating)checkPass(pw);
   const raw=creating?secret():mode==='device'?await deviceRead(old):await check(pw,old);
   const config=creating?await wrap(pw,raw,id(),5):old;
   const s={key:await dek(raw),config,items:new Map(),events:[]};
   try{await readFiles(s)}catch{throw Error('無法核對保險庫紀錄，原始檔案未變更。請使用完整備份。')}
   const a=await record(s,creating?'建立保險庫':mode==='device'?'裝置驗證解鎖':'密碼解鎖');
   if(now!==epoch||root()!==old||document.hidden||condition&&!condition())throw Error('已取消解鎖。');
   const changes=creating?[[rootKey,config],a.entry]:[a.entry];
   if(!DB.invalid&&!DB.outdated()&&!DB.unavailable){
     try{put(changes);s.events=a.events}
     catch(e){if(creating)throw e;s.readonly=true}
   }else throw Error('請確認可用的儲存空間並重新載入。');
   current=s;lastAt=Date.now();awake()
 }
 // All mutations share one serialized log. Verify scope again after every
 // async boundary so closing a dialog cannot save a late edit.
 function run(fn){
    const s=current;
    const p=queue.then(async()=>{active(s);return fn(s)});
    queue=p.catch(()=>{});return p
 }
 async function change(s,what,doc,pairs=[],condition){
   if(s.readonly)throw Error('唯讀狀態，請先備份並確認本機空間。');
   const a=await record(s,what,doc);
   alive(s,condition);put([...pairs,a.entry]);s.events=a.events
 }
 function audit(what,doc='',ok){
    return run(async s=>{if(!s.readonly)await change(s,what,doc,[],ok);alive(s,ok)})
 }
 function write(fields,old,files,condition){
   return run(async s=>{
    const x={...fields,id:old?.id||id(),created:old?.created||Date.now(),updated:Date.now()};
    if(old&&get(old.id)!==old)throw Error('內容已有變更，請重新開啟。');
    if(!okScope(x.link))throw Error('連結資料無法使用。');
    if(files.queue.length>4||files.busy||files.record)throw Error('請等待附件完成。');
    if(files.queue.some(r=>!r.blob&&!old?.files.includes(r.file)))throw Error('請重新加入附件。');
    let saved;
    try{
      const staging=await CareFiles.write(files);
      saved=staging.added;
      x.files=staging.files;
      if(!valid(x))throw Error('請核對名稱、日期、文字與附件。');
      const k='safeFile/'+x.id,o=s.config.owner;
      const v={id:x.id,version,owner:o,refs:x.files.map(f=>f.id),...await S.seal(s.key,x,aad(o,k))};
      await change(s,old?'更新內容':'新增內容',x.id,[[k,v]],condition);
      s.items.set(x.id,x);saved=null;
      if(old)CareFiles.clear(old.files.filter(f=>!v.refs.includes(f.id)));
      return x
    }catch(e){
      if(saved)CareFiles.clear(saved);
      throw /[一-龥]/.test(e.message)?e:Error('附件或保險庫寫入失敗，原始資料仍保留。')
    }
   })
 }
 function remove(x,condition){
   return run(async s=>{
      if(!x||get(x.id)!==x)throw Error('內容已有變更，請重新開啟。');
      await change(s,'刪除內容',x.id,[['safeFile/'+x.id,null]],condition);
      s.items.delete(x.id);CareFiles.clear(x.files)
   })
 }
 function changePass(old,pw,condition){
   return run(async s=>{
     checkPass(pw);
     if(old===pw)throw Error('新密碼應與原密碼不同。');
     const secret=await check(old,s.config),cfg=await wrap(pw,secret,s.config.owner,s.config.minutes);
     await change(s,'變更密碼並停用已連結的裝置驗證','',[[rootKey,cfg],[deviceKey,null]],condition);
     s.config=cfg
   })
 }
 function timeout(minutes){
   return run(async s=>{
      if(![1,5,15].includes(+minutes))throw Error('請選擇自動上鎖時間。');
      const cfg={...s.config,minutes:+minutes};await change(s,'設定 '+minutes+' 分鐘自動上鎖','',[[rootKey,cfg]]);
      s.config=cfg;awake()
   })
 }
 function wipe(pw,condition){
   return run(async s=>{
     await check(pw,s.config);
     const pairs=Object.keys(DB.m).filter(owned).map(k=>[k,null]);
     alive(s,condition);
     const refs=all().flatMap(x=>x.files);
     put([...pairs,[deviceKey,null]]);lock('removed');CareFiles.clear(refs)
   })
 }
 const possible=()=>!!(S.available()&&location.protocol==='https:'&&window.PublicKeyCredential&&navigator.credentials?.create&&navigator.credentials?.get);
 const device=()=>{
    const entry=DB.pref('safePRF',null);
    return entry&&entry.owner===root()?.owner&&entry.revision===root()?.key?.iv?entry:null
 };
 const noDevice=()=>Error('未啟用裝置驗證。請使用獨立密碼，並確認裝置支援通行金鑰 PRF。');
 async function prf(entry){
    const cred=await navigator.credentials.get({publicKey:{
      challenge:S.fresh(32),allowCredentials:[{type:'public-key',id:S.bytes(entry.cred)}],
      userVerification:'required',timeout:60000,extensions:{prf:{eval:{first:S.bytes(entry.salt)}}}
    }});
    if(!cred||cred.type!=='public-key'||S.b64(cred.rawId)!==entry.cred)throw noDevice();
    const first=cred.getClientExtensionResults()?.prf?.results?.first;
    if(first?.byteLength!==32)throw noDevice();
    try{return await importAES(first)}finally{new Uint8Array(first).fill(0)}
 }
 async function deviceRead(cfg){
    const entry=device();if(!possible()||!entry)throw noDevice();
    try{
      const k=await prf(entry);
      return await S.read(k,entry.key,aad(cfg.owner,'device/'+entry.cred))
    }catch{throw noDevice()}
 }
 function pair(pw,condition){
   return run(async s=>{
     if(!possible())throw noDevice();
     const cfg=s.config,raw=await check(pw,cfg);alive(s,condition);
     let entry;
     try{
       const code=await navigator.credentials.create({publicKey:{
         challenge:S.fresh(32),rp:{name:'布嚕健康'},
         user:{id:S.fresh(32),name:'BLUU '+cfg.owner.slice(0,6),displayName:'布嚕私人保險庫'},
         pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],
         authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required',residentKey:'preferred'},
         attestation:'none',timeout:60000,extensions:{prf:{}}
       }});
       if(!code?.rawId||!code.getClientExtensionResults()?.prf?.enabled)throw noDevice();
       alive(s,condition);
       entry={owner:cfg.owner,revision:cfg.key.iv,cred:S.b64(code.rawId),salt:secret()};
       const key=await prf(entry);
       entry.key=await S.seal(key,raw,aad(cfg.owner,'device/'+entry.cred))
     }catch{throw noDevice()}
     await change(s,'啟用裝置驗證','',[[deviceKey,{id:'safePRF',v:entry}]],condition)
   })
 }
 const unpair=()=>run(s=>change(s,'停用裝置驗證','',[[deviceKey,null]]));
 const session=()=>epoch,readonly=()=>!!current?.readonly;
 for(const event of ['pointerdown','keydown','wheel','touchstart'])document.addEventListener(event,()=>{if(current)awake()},{capture:true,passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)lock('hidden')});
 window.addEventListener('pagehide',()=>lock('hidden'));
 return {root,configured,owned,validRow,inspect,cats,okScope,ready,get,all,logs,awake,lock,enter,audit,write,remove,changePass,timeout,wipe,possible,device,pair,unpair,session,readonly}
})();
