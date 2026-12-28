'use strict';
// Local attachments are sealed separately. An encrypted journal also protects
// the file key. Outside a locked journal the key is stored with the plain row.
const CareFiles={
 state(o){return o?.localFiles||o?.files},
 supports:new Set(['environment','oral','eyes','habit','visit','symptom','skin','mood','journal','dream','vital','med','period','sleep']),
 enabled(k){return this.supports.has(k)&&SecureStore.available()},
 ext:{'image/png':'png','image/webp':'webp','image/jpeg':'jpg','application/pdf':'pdf','audio/mp4':'m4a','audio/webm':'webm','audio/ogg':'ogg','audio/mpeg':'mp3','audio/wav':'wav'},
 init(k,item){
   const existing=Array.isArray(item.files)?item.files:[];
   return {k,existing,queue:existing.map(file=>({file})),busy:false,closed:false,record:null}
 },
 field(k){
   if(!this.enabled(k))return '';
   return h`<section class="careFiles">
    <div class="briefFiles"><b>相片與附件</b><small>最多 4 份，每份 8 MB</small></div>
    <div id="fileQueue"></div>
    ${k==='visit'&&window.MediaRecorder&&navigator.mediaDevices?.getUserMedia?BluuKit.check('audioConsent','我已取得在場每個人同意及院所錄音許可'):''}
    <div class="chips">
     <label class="chip attachLocal">${ic('photo')}加入檔案<input class="sr" type="file" accept="image/*,audio/*,application/pdf" data-c="careAttachment"></label>
     ${window.MediaRecorder&&navigator.mediaDevices?.getUserMedia?h`<button type="button" class="chip" id="voiceMemo" data-a="voiceMemo">${ic('voice')}錄語音備忘</button>`:''}
    </div>
    <p class="note">${Vault.has(k)?'附件也受密碼保護':'附件未加密，使用本機的人也能查看'}</p>
    <details class="briefGuide"><summary>如何備份附件？</summary><p>原檔只在本機，移轉請選含附件的加密備份</p></details>
   </section>`
 },
 refresh(){
   const box=$('#fileQueue'),s=CareFiles.state(Sheet.top());if(!box||!s)return;
   box.innerHTML=val(h`${s.queue.map(({file},i)=>h`<div class="localRow">
    <button type="button" class="more" data-a="showAttachment:${i}">${ic(file.type.startsWith('image/')?'photo':file.type==='application/pdf'?'paper':'voice')}<span>${file.name}</span></button>
    <button type="button" aria-label="移除附件" data-a="removeAttachment:${i}">${ic('x')}</button></div>${s.extra?.(file,i)||''}`)}
    ${s.busy?h`<p role="status">正在整理檔案…</p>`:''}`);
   const b=$('#voiceMemo');if(b){b.setAttribute('aria-pressed',String(!!s.record));b.innerHTML=val(s.record?h`${ic('pause')}停止錄音`:h`${ic('voice')}錄語音備忘`)}
 },
 allowed(s){
   if(!s||s.closed)return false;
   if(s.busy||s.record){toast('請先結束錄音或等待目前的檔案處理完成');return false}
   if(s.queue.length>=4){toast('每筆最多 4 個附件');return false}
   return true
 },
 async add(s,input){
   if(!this.allowed(s)||!input||Sheet.top()?.busy)return;
   s.busy=true;this.refresh();
   try{
    let blob=input,mime=String(blob.type).split(';')[0];
    if(mime.startsWith('image/')){blob=await Photo.shrink(input,1600);mime='image/jpeg'}
    const ext=this.ext[mime];if(!blob?.size||!ext)return toast('不支援這種附件格式');
    if(blob.size>8388608)return toast('檔案超過 8 MB');
    if(!s.closed){
     const name=(input.name||'語音備忘').replace(/\.[a-z0-9]+$/i,'').substring(0,92)+'.'+ext;
     s.queue.push({blob,file:{name,type:mime,size:blob.size}})
    }
   }catch{toast('讀取檔案失敗')}finally{s.busy=false;this.refresh()}
 },
 async seal(row){
   const secret=SecureStore.fresh(32),iv=SecureStore.fresh(12),id='l:pf'+[...SecureStore.fresh(12)].map(x=>x.toString(16).padStart(2,'0')).join('');
   const key=await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt']);
   const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:SecureStore.encode(id)},key,await row.blob.arrayBuffer());
   return {file:{...row.file,id,key:SecureStore.b64(secret),iv:SecureStore.b64(iv)},blob:new Blob([data],{type:'application/octet-stream'})}
 },
 async read({file,blob}){
   if(blob)return blob;
   const db=await Photo.open(),stored=await Backup.request(db.transaction('p').objectStore('p').get(file.id));
   if(!stored||!Object.hasOwn(this.ext,file.type))throw Error('missing');
   const key=await crypto.subtle.importKey('raw',SecureStore.bytes(file.key),'AES-GCM',false,['decrypt']);
   const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:SecureStore.bytes(file.iv),additionalData:SecureStore.encode(file.id)},key,await stored.arrayBuffer());
   return new Blob([data],{type:file.type})
 },
 async write(s){
   const rows=[];for(const r of s.queue)rows.push(r.blob?await this.seal(r):r);
   const staged=rows.filter(r=>r.blob);
   if(staged.length){
     const db=await Photo.open();if(!db||s.closed)throw Error('cancel');
     await new Promise((ok,no)=>{
      const tx=db.transaction('p','readwrite'),store=tx.objectStore('p');
      for(const r of staged)store.add(r.blob,r.file.id);
      tx.oncomplete=ok;tx.onabort=tx.onerror=()=>no(Error('storage'))
     })
   }
   return {files:rows.map(r=>r.file),added:staged.map(r=>r.file)}
 },
 clear(items=[]){
   for(const item of items)if(/^l:pf[0-9a-f]{24}$/.test(item.id))Photo.del(item.id)
 },
 async save(sheet,key,data,persist=(id,row)=>Vault.save(id,row)){
   const s=this.state(sheet);if(!s)return persist(key,data);
   if(s.record||s.busy){toast('請先結束錄音或等待檔案處理完成');return false}
   let changes;
   try{
     changes=await this.write(s);
     if(s.closed||Sheet.top()!==sheet)throw Error('cancel');
     if(changes.files.length)data.files=changes.files;else delete data.files;
     if(!await persist(key,data)){this.clear(changes.added);return false}
     this.clear(s.existing.filter(f=>!changes.files.some(q=>q.id===f.id)));
     return true
   }catch{
     if(changes)this.clear(changes.added);toast('檔案無法儲存，紀錄未變更');return false
   }
 },
 stop(s,drop){
   if(!s?.record)return;
   const rec=s.record;clearTimeout(rec.timer);rec.drop=drop;
   if(rec.state!=='inactive')rec.stop();
   rec.stream.getTracks().forEach(x=>x.stop())
 },
 close(s){if(!s)return;s.closed=true;this.stop(s,true);s.queue=[]}
};

ACTS.careAttachment=fs=>CareFiles.add(CareFiles.state(Sheet.top()),fs?.[0]);
ACTS.removeAttachment=i=>{
 const s=CareFiles.state(Sheet.top());
 if(s&&!Sheet.top().saving){s.queue.splice(+i,1);CareFiles.refresh()}
};
ACTS.showAttachment=async i=>{
 const parent=Sheet.top(),s=CareFiles.state(parent),entry=s?.queue[i];
 if(!entry||s.record||s.busy)return;
 try{
   const file=entry.file,blob=await CareFiles.read(entry);
   if(s.closed||Sheet.top()!==parent)return;
   const url=URL.createObjectURL(blob);
   const preview=file.type.startsWith('image/')?h`<img class="recordPreview" src="${url}" alt="${file.name}">`:file.type.startsWith('audio/')?h`<audio controls src="${url}"></audio>`:h`<p>PDF 文件 · ${Math.ceil(blob.size/1024)} KB</p>`;
   Sheet.open({title:file.name,protected:true,body:()=>h`${preview}<p class="note">下載後的副本不受工具密碼保護。</p>`,
    foot:()=>h`<a class="btn wide" href="${url}" download="${file.name}">下載副本</a>`,
    onClose:()=>URL.revokeObjectURL(url)})
 }catch{toast('本機缺少附件，請復原含附件的備份')}
};
ACTS.voiceMemo=async()=>{
 const s=CareFiles.state(Sheet.top());
 if(s?.record){CareFiles.stop(s,false);return}
 if(!CareFiles.allowed(s))return;
 if(s.k==='visit'&&!$('#modal input[name=audioConsent]')?.checked)return toast('錄音前請先確認已取得所有人的同意。');
 s.busy=true;let stream;
 try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(s.closed||CareFiles.state(Sheet.top())!==s||document.hidden||s.k==='visit'&&!$('#modal input[name=audioConsent]')?.checked){stream.getTracks().forEach(t=>t.stop());return}
   const rec=new MediaRecorder(stream),parts=[];
   rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
   rec.onerror=()=>{CareFiles.stop(s,true);toast('無法繼續錄音')};
   rec.onstop=()=>{
    clearTimeout(rec.timer);stream.getTracks().forEach(t=>t.stop());s.record=null;
    if(!rec.drop&&!s.closed)CareFiles.add(s,new Blob(parts,{type:rec.mimeType||parts[0]?.type}));CareFiles.refresh()
   };
   if(s.k==='visit')$('#modal input[name=audioConsent]').checked=false;
   rec.start(1000);s.record=rec;rec.timer=setTimeout(()=>CareFiles.stop(s,false),120000);
   toast('錄音限 2 分鐘，切到背景即停')
 }catch{stream?.getTracks().forEach(t=>t.stop());toast('沒有麥克風權限或裝置不支援錄音')}
 finally{s.busy=false;CareFiles.refresh()}
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)for(const panel of Sheet.st)CareFiles.stop(CareFiles.state(panel),false)});
