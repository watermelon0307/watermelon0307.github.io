'use strict';
// 僅在安全來源使用瀏覽器內建 Web Crypto。每區使用獨立鹽值、每次寫入產生新 IV。
// 密碼及解密後的日誌只在記憶體停留，DB.m 與備份僅保存封裝過的紀錄。
const SecureStore={
 available:()=>!!(window.isSecureContext&&window.crypto?.subtle),
 encode:v=>new TextEncoder().encode(v),
 text:v=>new TextDecoder('utf-8',{fatal:true}).decode(v),
 b64(raw){
  let s='',a=new Uint8Array(raw);for(let i=0;i<a.length;i+=24576)s+=String.fromCharCode(...a.subarray(i,i+24576));return btoa(s)
 },
 bytes(s){
  if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(s);
  const raw=atob(s),bytes=new Uint8Array(raw.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i);
  return bytes
 },
 fresh:n=>crypto.getRandomValues(new Uint8Array(n)),
 async key(pw,salt){
  const material=await crypto.subtle.importKey('raw',this.encode(pw),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:this.bytes(salt),iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 },
 async seal(key,data,label){
  const iv=this.fresh(12);
  const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:this.encode(label)},key,this.encode(JSON.stringify(data)));
  return {iv:this.b64(iv),ct:this.b64(bytes)}
 },
 async read(key,blob,label){
  if(!blob?.iv||!blob?.ct)throw Error('格式錯誤');
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:this.bytes(blob.iv),additionalData:this.encode(label)},key,this.bytes(blob.ct));
  return JSON.parse(this.text(bytes))
 }
};
const Vault={
 kinds:['environment','water','oral','eyes','habit','period','journal','visit','mood','dream','symptom','vital','gut','skin'],
 open:new Map(),records:new Map(),epoch:0,
 has:k=>!!DB.get('lock',k),
 locked(k){return this.has(k)&&!this.open.has(k)},
 label(k,id){return 'bluu.health.lock.v1/'+k+'/'+id},
 plain(row){
   if(!row)return;
   if(row.vault)return this.open.has(row.vault)?this.records.get(row.id):null;
   return this.has(row.kind)?null:row
 },
 async encrypted(k,id,row,key){
  return {id,vault:k,...(row.files?.length?{mediaRefs:row.files.map(x=>x.id)}:{}),...await SecureStore.seal(key,row,this.label(k,id))}
 },
 async save(id,row){
  const k=row.kind,key=this.open.get(k);
  if(!this.has(k))return Health.save('care',id,row);
  if(!key){toast('請先解鎖這個工具');return false}
  try{
   const entry={...row,id},sealed=await this.encrypted(k,id,entry,key);
   if(key!==this.open.get(k)||!this.has(k)){toast('本次編輯尚未儲存');return false}
   if(!Health.save('care',id,sealed))return false;
   this.records.set(id,entry);return true
  }catch{toast('無法加密，沒有儲存這次變更');return false}
 },
 lock(k){
  if(Sheet.st.some(o=>o.protected||o.draft||o.privatePage))Sheet.closeAll(true);
  this.release(k);
 },
 release(k){
  window.BluuActions?.clear();window.BluuFind?.clear();Ask.clearPrivate();
  if(window.BluuGarden?.keys.includes(k))window.BluuGarden.leave();
  this.epoch++;this.open.delete(k);
  for(const [id,row] of this.records)if(row.kind===k)this.records.delete(id)
 },
 hide(){
   window.BluuActions?.clear();window.BluuFind?.clear();
   window.BluuGarden?.leave();
   this.epoch++;
   const forgot=Ask.clearPrivate();
   if(!this.open.size){
     if(Sheet.st.some(o=>o.protected))Sheet.closeAll();
     if(forgot&&UI.tab==='ask'&&!Player.on&&!Cook.on&&!Edit.on)UI.render();
     return
   }
   this.open.clear();this.records.clear();CareViews.selection=null;CareViews.calendar=null;
   const active=Sheet.st.some(o=>o.protected||o.draft||o.privatePage);
   if(active)Sheet.closeAll();else if(Sheet.st.length&&Sheet.top().lockList)Sheet.refresh();
   if(!Player.on&&!Cook.on&&!Edit.on)UI.render()
 },
 commit(entries){return DB.commit(entries)},
 async set(k,pw,mode){
   const token=this.epoch,old=DB.get('lock',k);
   if(!this.kinds.includes(k)||!SecureStore.available())throw Error('unavailable');
   const creating=mode==='set';
   if(creating===!!old)throw Error('changed');
   const salt=creating?SecureStore.b64(SecureStore.fresh(16)):old.salt,key=await SecureStore.key(pw,salt);
   const rows=DB.all('care').filter(r=>r.kind===k||r.vault===k),pairs=[],cache=[];
   if(creating){
    const check=await SecureStore.seal(key,{kind:k},this.label(k,'config'));
    pairs.push(['lock/'+k,{id:k,salt,version:1,check}]);
    for(const r of rows){
     if(r.vault)throw Error('changed');
     pairs.push(['care/'+r.id,await this.encrypted(k,r.id,r,key)]);cache.push(r)
    }
   }else{
    const check=await SecureStore.read(key,old.check,this.label(k,'config'));if(check.kind!==k)throw Error('changed');
    for(const r of rows){
     if(!r.vault)throw Error('mixed');
     const plain=await SecureStore.read(key,r,this.label(k,r.id));
     if(plain.id!==r.id||plain.kind!==k)throw Error('changed');
     cache.push(plain);
     if(mode==='remove')pairs.push(['care/'+r.id,plain])
    }
    if(mode==='remove')pairs.push(['lock/'+k,null])
   }
   if(document.hidden||this.epoch!==token||DB.get('lock',k)!==old)throw Error('changed');
   const live=DB.all('care').filter(r=>r.kind===k||r.vault===k);
   if(live.length!==rows.length||rows.some(r=>DB.get('care',r.id)!==r))throw Error('changed');
   if(pairs.length&&!this.commit(pairs))throw Error('space');
   this.release(k);
   if(mode!=='remove'){
     this.open.set(k,key);for(const r of cache)this.records.set(r.id,r)
   }
 },
 gate(k){
  return h`${back('go:health','健康中心')}${title2('PRIVATE',JOURNALS[k][0])}
   <div class="vaultGate">${img('e_sleepy')}<h2>這個工具已上鎖</h2><p>解鎖後才會顯示內容。</p>${btn('pass:open:'+k,'輸入密碼','','lock')}</div>`
 },
 banner(){
   const n=this.kinds.filter(k=>this.locked(k)).length;
   return n?h`<button class="more confidential noPrint" data-a="locks">${ic('lock')} ${n} 個已鎖定的工具不列入統計與匯出 ${ic('right')}</button>`:''
 }
};
IC.lock='<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>';
const passwordFields=(confirm)=>h`
 <label class="fld"><span>密碼</span><input type="password" autocomplete="${confirm?'new-password':'current-password'}" class="in" required minlength="8" maxlength="160" name="pass" placeholder="至少 8 個字元"></label>
 ${confirm?h`<label class="fld"><span>再次輸入</span><input type="password" autocomplete="new-password" class="in" required minlength="8" maxlength="160" name="repeat"></label>`:''}`;
ACTS.locks=()=>Sheet.open({title:'健康工具密碼',lockList:true,body:()=>h`
 <p class="note">各區可分開加密，忘記密碼無法復原</p>
 <details class="trExtra"><summary>上鎖範圍</summary><p>切到背景就上鎖，未儲存的修改會關閉</p><p>名稱、提醒和先前匯出的副本仍可見</p></details>
 ${!SecureStore.available()?h`<p>請用支援加密的安全網頁</p>`:Vault.kinds.map(k=>{
   const has=Vault.has(k),locked=Vault.locked(k);
   return h`<div class="pendingRow">${jump((!has?'pass:set:':locked?'pass:open:':'relock:')+k,has?'lock':JOURNALS[k][1],JOURNALS[k][0],!has?'設定獨立密碼':locked?'已上鎖 · 點選解鎖':'已解鎖 · 立即上鎖')}${has?btn('pass:remove:'+k,'停用','s sm'):''}</div>`
 })}`});
ACTS.relock=k=>{Vault.lock(k);CareViews.selection=null;CareViews.calendar=null;Ask.clearPrivate();UI.render();if(Sheet.st.length)Sheet.refresh();toast('已上鎖')};
ACTS.pass=(mode,k,next)=>{
 if(!SecureStore.available())return toast('目前的瀏覽器無法使用加密功能');
 const title=({set:'設定密碼',open:'解鎖',remove:'停用加密'})[mode],name=JOURNALS[k][0];
 Sheet.open({title:name+' · '+title,protected:true,next:typeof next==='function'?next:null,body:()=>h`<form id="lockForm" data-s="passConfirm:${mode}:${k}">
  <p class="note">${mode==='set'?'加密既有與未來紀錄，原備份不變':mode==='remove'?'確認後改為本機明文儲存':'解鎖只在本次前景使用期間有效。'}</p>
  ${passwordFields(mode==='set')}<p class="note dangerText" id="passError" role="alert"></p>
 </form>`,foot:()=>btn('sub:lockForm',title,'wide','lock')})
};
ACTS.passConfirm=async(v,mode,k)=>{
 const dialog=Sheet.top(),msg=$('#passError');if(dialog.running)return;
 if(mode==='set'&&v.pass!==v.repeat){msg.textContent='兩次密碼不同';return}
 dialog.running=true;msg.textContent='處理中…';
 try{
   await Vault.set(k,v.pass,mode);
   if(Sheet.top()===dialog)Sheet.close();UI.render();
   if(dialog.next)dialog.next();else toast(mode==='set'?'已啟用加密':mode==='open'?'已解鎖':'已停用加密')
 }catch(e){
   msg.textContent=e.message==='space'?'儲存空間不足，沒有變更。':mode==='set'?'暫時無法加密，內容未變更。':'無法解鎖，請確認密碼和資料是否完整。'
 }finally{dialog.running=false}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)Vault.hide()});
window.addEventListener('pagehide',()=>Vault.hide());


// 本機匯入不會授予雲端傳輸、錄音或通知權限，也不覆寫使用中的計時器。
const Backup={
 localOnly:DEVICE_PREFS,
 data(){return {schema:'bluu-health-v2',m:Object.fromEntries(Object.entries(DB.m).filter(([k])=>!this.localOnly.has(k))) }},
 request(q){return new Promise((yes,no)=>{q.onsuccess=()=>yes(q.result);q.onerror=()=>no(q.error)})},
 async photos(data){
  const ids=[...new Set(JSON.stringify(data.m).match(/l:p[a-z0-9]+/gi)||[])],results=[];
  const required=new Set(Object.entries(data.m).flatMap(([k,v])=>k.startsWith('safeFile/')&&!v.x?v.v?.refs||[]:[]));
  if(!ids.length)return results;
  const db=await Photo.open();if(!db)throw Error('photos');
  let total=0;
  for(const id of ids){
   const blob=Photo.unpack(await this.request(db.transaction('p').objectStore('p').get(id)));
   if(!blob){if(required.has(id))throw Error('missing');continue}total+=blob.size;
   if(total>60*1024*1024)throw Error('size');
   results.push({id,type:blob.type,bytes:SecureStore.b64(Photo.pixels.get(blob)||await blob.arrayBuffer())})
  }
  return results
 },
 async restorePhotos(items){
  if(!items.length)return;
  const db=await Photo.open();if(!db)throw Error('photos');
  const ready=items.map(({id,type,bytes})=>{
   if(!/^l:p[a-z0-9]+$/i.test(id)||!(/^image\/(png|jpeg|webp)$/i.test(type)||type==='application/pdf'&&typeof bytes==='string'&&bytes.startsWith('JVBERi0')||type==='application/octet-stream'&&/^l:pf[0-9a-f]{24}$/.test(id)))throw Error();
   return [id,Photo.rasterFile(SecureStore.bytes(bytes),type)]
  });
  try{await Photo.store(db,ready,true)}catch{throw Error('photos')}
 },
 inspect(data){
   if(data?.schema!=='bluu-health-v2'||!data.m||typeof data.m!=='object'||Array.isArray(data.m))throw Error('format');
   const rows=Object.entries(data.m).filter(([k])=>!this.localOnly.has(k));
   const result={...DB.m};let changed=0;
   for(const [k,v] of rows){
     if(!/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+$/.test(k)||!v||!Number.isFinite(v.t)||(!v.x&&(!v.v||typeof v.v!=='object'||Array.isArray(v.v))))throw Error('format');
     const [table,id]=k.split('/'),item=v.v;
     if(!v.x&&window.BluuSafe?.owned(k)&&!BluuSafe.validRow(k,item))throw Error('vault-conflict');
     if(!v.x&&(table==='lifeEntry'||table==='lifeEvent')&&!window.BluuDay?.valid(table,id,item))throw Error('format');
     const storage=window.BluuHome?.tableName?.(table);
     if(!v.x&&storage&&(id!==item?.id||!window.BluuHome.valid(storage,item)))throw Error('format');
     if(!v.x&&table==='lifeTemplate'&&(id!==item?.id||!window.BluuLists?.valid(item)))throw Error('format');
     if(!v.x&&table==='lifeLabel'&&(id!==item?.id||!window.BluuLabel?.valid(item)))throw Error('format');
     if(!v.x&&table==='dailyPlan'&&!window.BluuDaily?.validPlan(id,item))throw Error('format');
     if(!v.x&&table==='skinPlan'&&!window.BluuSkin?.plans?.valid?.(id,item))throw Error('format');
     if(!v.x&&table==='journey'&&(id!==item?.id||!window.BluuJournal?.valid?.(item)))throw Error('format');
     if(!v.x&&table==='drug'&&(item.id!==id||!Pharmacy.validate(item)))throw Error('format');
     if(!v.x&&table==='lock'&&(!Vault.kinds.includes(id)||item.version!==1||!item.salt||!item.check?.ct||!item.check?.iv))throw Error('format');
     if(!v.x&&table==='care'){
       if(!item.id||item.id!==id)throw Error('format');
       if(item.vault){
        if(!Vault.kinds.includes(item.vault)||!item.iv||!item.ct)throw Error('format')
       }else if(!Object.hasOwn(JOURNALS,item.kind)||typeof item.tag!=='string'||typeof item.d!=='string'||typeof item.t!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(item.d))throw Error('format')
     }
     if(!v.x&&table==='remind'&&(!Object.hasOwn(JOURNALS,item.kind)||typeof item.name!=='string'||typeof item.time!=='string'||item.week&&!Array.isArray(item.week)))throw Error('format');
     if(!result[k]||result[k].t<v.t){result[k]=v;changed++}
   }
   for(const [k,v] of Object.entries(result)){
     if(!k.startsWith('care/')||v.x)continue;
     const r=v.v,lockKey='lock/'+(r.vault||r.kind),config=result[lockKey];
     const active=config&&!config.x;
     if(r.vault){
       const prior=(DB.m[k]===v?DB.m:data.m)[lockKey];
       if(!active||!prior||prior.x||prior.v.salt!==config.v.salt)throw Error('conflict')
     }else if(active)throw Error('conflict')
   }
   if(data.media&&!Array.isArray(data.media))throw Error('format');
   if(window.BluuSafe){
     BluuSafe.inspect(data.m,BluuSafe.root());BluuSafe.inspect(result);
     if(BluuSafe.root()&&result['safeConfig/root']?.x)throw Error('vault-conflict')
   }
   return {result,changed}
 },
 propose(data){
   const {changed}=this.inspect(data),n=data.media?.length||0;
   ask2('合併備份？','將新增或更新 '+changed+' 筆資料，包含 '+n+' 份檔案，重複紀錄保留新版','合併',async()=>{
    try{
     const {result}=this.inspect(data);
     const prev=DB.m;DB.m=result;DB.saveNow();
     if(DB.full){DB.m=prev;return toast('空間不足，沒有合併資料')}
     try{await this.restorePhotos(data.media||[])}catch{DB.m=prev;DB.saveNow();return toast('相片無法寫入，已取消合併')}
     location.reload()
    }catch(e){this.error(e)}
   })
 },
 error(e){
   if(e.message==='vault-conflict')return toast('保險庫不同或資料不全，未合併');
   toast(e.message==='conflict'?'同區密碼或加密狀態不同，無法合併':e.message==='size'?'檔案太大，請改用不含相片的備份。':'無法讀取備份，請確認檔案完整。')
 }
};
ACTS.backup=()=>saveLocal('BLUU-'+today()+'.json',JSON.stringify(Backup.data()),'application/json');
ACTS.sealedBackup=()=>{
 if(!SecureStore.available())return toast('此瀏覽器無法使用加密功能');
 Sheet.open({title:'加密備份',protected:true,body:()=>h`<form id="privateExport" data-s="doExport">
 <p>備份另設密碼，還原後仍需各區密碼</p>
 ${passwordFields(true)}
 <label class="photoOpt"><input type="checkbox" name="media" checked>包含本機可讀取的相片與附件</label>
 <p class="note">附件共限 60 MB，密碼無法找回</p><p>只含本機附件，不會下載雲端照片</p>
 <p role="status" id="backupStatus"></p></form>`,foot:()=>btn('sub:privateExport','建立加密備份','wide','lock')})
};
ACTS.doExport=async v=>{
 const modal=Sheet.top(),status=$('#backupStatus');if(modal.running)return;
 if(v.pass!==v.repeat){status.textContent='兩次密碼不同';return}
 status.textContent='正在整理本機資料…';modal.running=true;
 try{
  const data=Backup.data();
  if(v.media)data.media=await Backup.photos(data);
  const salt=SecureStore.b64(SecureStore.fresh(16)),key=await SecureStore.key(v.pass,salt);
  const schema='bluu-health-encrypted-v1',sealed=await SecureStore.seal(key,data,schema);
  if(Sheet.top()!==modal)return;
  saveLocal('BLUU-private-'+today()+'.json',JSON.stringify({schema,salt,...sealed}),'application/json');
  Sheet.close();toast('已建立加密備份 · '+(data.media?.length||0)+' 個檔案')
 }catch(e){status.textContent=e.message==='missing'?'本機缺少保險庫附件，未建立完整備份':e.message==='size'?'附件超過 60 MB，請取消勾選':'無法建立備份，原始資料不受影響。'}finally{modal.running=false}
};
ACTS.restore=()=>Sheet.open({title:'匯入本機備份',body:()=>h`<p>請選自己的布嚕備份，不含的附件無法復原</p><input class="in" type="file" accept=".json,application/json" aria-label="選取備份" data-c="loadBackup">`});
ACTS.loadBackup=async files=>{
 const file=files[0];if(!file)return;
 try{
   if(file.size>135*1024*1024)throw Error('size');
   const data=JSON.parse(await file.text());
   if(data.schema==='bluu-health-encrypted-v1'){
    if(!SecureStore.available())return toast('請用支援加密的安全網頁');
    Sheet.open({title:'輸入備份密碼',protected:true,data,body:()=>h`<form id="privateImport" data-s="readPrivate">${passwordFields(false)}<p class="note" role="status" id="readStatus"></p></form>`,foot:()=>btn('sub:privateImport','讀取備份','wide')})
   }else Backup.propose(data)
 }catch(e){Backup.error(e)}
};
ACTS.readPrivate=async v=>{
 const modal=Sheet.top(),d=modal.data,status=$('#readStatus');
 if(modal.running)return;
 status.textContent='讀取中…';modal.running=true;
 try{
   const data=await SecureStore.read(await SecureStore.key(v.pass,d.salt),d,d.schema);
   if(Sheet.top()!==modal)return;
   Sheet.close();Backup.propose(data)
 }catch(e){
  if(Sheet.top()===modal)status.textContent='無法解密，請核對密碼與檔案。';else Backup.error(e)
 }finally{modal.running=false}
};
ACTS.eraseLocal=()=>Sheet.open({title:'清除這台裝置的資料',body:()=>h`<form id="eraseForm" data-s="confirmErase">
 <p>永久刪除本機所有布嚕資料和密碼</p>
 <p>已下載的備份與雲端副本不受影響</p>
 ${field2('name','輸入「清除布嚕」確認','','text','required autocomplete="off"')}</form>`,foot:()=>h`${btn('close','返回','s')}${btn('sub:eraseForm','清除本機','danger')}`});
ACTS.confirmErase=async v=>{
 if(DB.outdated())return;
 if(v.name!=='清除布嚕')return toast('請核對確認文字');
 const dialog=Sheet.top();if(dialog.erasing)return;
 dialog.erasing=true;
 try{
   const db=await Photo.open();
   if(db)await new Promise((yes,no)=>{const tx=db.transaction('p','readwrite');tx.objectStore('p').clear();tx.oncomplete=yes;tx.onabort=tx.onerror=no});
   clearTimeout(DB.sv);clearTimeout(DB.pu);DB.cloud=null;DB.dirty.clear();
   window.BluuSafe?.lock?.('erase');window.BluuCooking?.timer?.erase();localStorage.removeItem(DB.KEY);DB.base=null;window.BluuWeather?.erase();DB.m={};DB.useDemo=false;Photo.clear();Vault.open.clear();Vault.records.clear();
   removeEventListener('pagehide',DB.saveNow);
   try{history.replaceState({tab:'home',sub:''},'','#home')}catch{}
   location.reload()
 }catch{dialog.erasing=false;toast('清除未完成，請檢查瀏覽器的儲存權限')}
};
