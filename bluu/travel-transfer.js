'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

 const S=SecureStore,format='bluu.journey.v2',maxMedia=40*1024*1024;
 const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
 function legal(v,depth=0){
  if(depth>16)return false;
  if(v===null||typeof v==='boolean')return true;
  if(typeof v==='string')return v.length<=160000;
  if(typeof v==='number')return Number.isFinite(v);
  if(Array.isArray(v))return v.length<16000&&v.every(x=>legal(x,depth+1));
  if(!plain(v)||Object.getPrototypeOf(v)!==Object.prototype)return false;
  return Object.keys(v).every(k=>!Object.hasOwn(Object.prototype,k)&&k!=='prototype'&&legal(v[k],depth+1))
 }
 // Media belong to specific columns. Never treat text resembling an ID as a link.
 const cols={bins:'photo',pack:'photo',files:'file',ledger:'photo',photos:'photo',pilgrims:'photo',posts:'photo',team:'photo',finds:'photo',cards:'photo'};
 function fields(q){
  const out=[];
  for(const [key,k]of Object.entries(cols))for(const row of q[key]||[])if(row[k])out.push({row,k,id:row[k],pdf:key==='files'&&row.pdf});
  return out
 }
 function valid(q){
  try{
   if(!legal(q)||!T.hasPlan(q)||!q.name.trim()||!Number.isInteger(q.size)||q.members.length!==q.size||q.size>60||q.cities.length>40||!Number.isFinite(q.per))return false;
   if(!plain(q.rates)||!plain(q.areas)||!plain(q.allocation)||!q.tags.every(x=>typeof x==='string'))return false;
   if(!Object.entries(q.rates).every(([k,r])=>/^[A-Z]{3}_[A-Z]{3}$/.test(k)&&Array.isArray(r)&&r.every(x=>T.date(x?.d)&&x.rate>0)))return false;
   const series=['members','stops','pack','bins','notes','todo','checks','ledger','files','photos','entries','places','pilgrims','posts','cards','ballots','team','finds','orders'];
   if(q.cities.some(x=>!x.name||x.zone&&typeof x.zone!=='string')||q.files.some(x=>!['flight','hotel','ride','event','table','ticket','net','cover','doc','shop','order'].includes(x.type)))return false;
   for(const k of series){
    const rows=q[k]??[];
    if(!Array.isArray(rows)||!rows.every(x=>plain(x)&&T.validId(x.id)&&typeof x.n==='string'&&(!x.d||T.date(x.d))&&(!x.t||T.time(x.t))&&(!x.votes||Array.isArray(x.votes)&&x.votes.every(T.validId))))return false;
    if(new Set(rows.map(x=>x.id)).size!==rows.length)return false
   }
   if(q.ballots?.some(x=>!plain(x.picks)||!Array.isArray(x.options)||!x.options.every(a=>plain(a)&&T.validId(a.id)&&typeof a.n==='string')))return false;
   if(q.safety&&(!plain(q.safety)||Object.values(q.safety).some(x=>typeof x!=='string'||x.length>2000)))return false;
   if(q.safeTicks&&(!Array.isArray(q.safeTicks)||!q.safeTicks.every(x=>typeof x==='string')))return false;
   if(q.dialogue&&(!Array.isArray(q.dialogue)||q.dialogue.length>30||q.dialogue.some(x=>!T.date(x?.d)||typeof x?.q!=='string'||typeof x?.a!=='string')))return false;
   if(q.notes.some(x=>x.readBy&&(!Array.isArray(x.readBy)||!x.readBy.every(T.validId))))return false;
   if(q.stars&&(!Array.isArray(q.stars)||!q.stars.every(T.validId)))return false;
   if(q.words&&(!Array.isArray(q.words)||!q.words.every(x=>plain(x)&&T.validId(x.id)&&x.kind==='自訂'&&['zh','en','ko','ja'].every(k=>typeof x[k]==='string'))))return false;
   if(!q.members.every((x,i)=>x.id==='m'+i))return false;
   if(q.ledger.some(x=>!Number.isFinite(x.value)||!q.members.some(m=>m.id===x.by)||x.mode==='transfer'&&!q.members.some(m=>m.id===x.to)))return false;
   if((q.entries||[]).some(x=>!Array.isArray(x.ids)||!x.ids.every(T.validId)))return false;
   if(q.history.some(x=>!plain(x)||!Array.isArray(x.stops)||!T.hasPlan({...q,stops:x.stops})))return false;
   if(['retained','declined'].some(k=>q[k]&&!Array.isArray(q[k])))return false;
   if(fields(q).some(x=>!K.isPhoto(x.id)))return false;
   return true
  }catch{return false}
 }
 const password=(v,confirm=false)=>{
   if(!S.available())throw Error('這台裝置需要 HTTPS、localhost 或支援安全儲存的離線瀏覽器。');
   if(String(v.pass||'').length<8)throw Error('請輸入至少 8 個字元。');
   if(confirm&&v.pass!==v.repeat)throw Error('兩次輸入的密碼不同。');
   return v.pass
 };
 async function out(p,pw){
  const q=T.copy(p),media=[],seen=new Set();let total=0;
  if(!valid(q))throw Error('這本手帳有資料需要檢查，尚未匯出。');
  for(const {id,pdf}of fields(q)){
   if(seen.has(id))continue;
   const b=await K.getBlob(id);
   if(!b||(pdf?b.type!=='application/pdf':!/^image\/(webp|png|jpeg)$/.test(b.type)))throw Error('有附件尚未在這台裝置儲存，請回到原裝置或重新附上。');
   if((total+=b.size)>maxMedia)throw Error('本次附件合計超過 40 MB。請改用「我的」裡的完整備份。');
   media.push({id,bytes:S.b64(await b.arrayBuffer()),type:b.type});seen.add(id)
  }
  const salt=S.b64(S.fresh(16)),key=await S.key(pw,salt),blob=await S.seal(key,{q,media},format);
  return new Blob([JSON.stringify({format,salt,...blob})],{type:'application/json'})
 }
 async function open(file,pw){
  if(!file||file.size>86*1024*1024)throw Error('請選擇這趟旅行的 .bluu 檔案。');
  let b;try{b=JSON.parse(await file.text())}catch{}
  if(b?.format!==format||typeof b.salt!=='string'||b.salt.length!==24||b.iv?.length!==16||typeof b.ct!=='string')throw Error('檔案格式不符。請選擇單本旅行手帳的加密備份。');
  let a;try{a=await S.read(await S.key(pw,b.salt),b,format)}catch{throw Error('無法開啟，請檢查密碼和檔案是否正確。')}
  if(!valid(a?.q)||!Array.isArray(a.media))throw Error('資料不完整，未修改本機手帳。');
  const {q,media}=a,blobs=new Map();let total=0;
  for(const e of media){
   if(!plain(e)||!K.isPhoto(e.id)||blobs.has(e.id)||typeof e.bytes!=='string'||!e.bytes.length)throw Error('備份附件不完整。');
   const photo=/^image\/(png|jpeg|webp)$/.test(e.type),bytes=S.bytes(e.bytes);
   if(!photo&&e.type!=='application/pdf'||(total+=bytes.length)>maxMedia||bytes.length>12582912)throw Error('不支援的備份附件。');
   const blob=new Blob([bytes],{type:e.type});
   if(!photo&&await blob.slice(0,5).text()!=='%PDF-')throw Error('無法讀取備份裡的 PDF。');
   blobs.set(e.id,blob)
  }
  const cols=fields(q),ids=new Set(cols.map(x=>x.id));
  if(ids.size!==blobs.size||cols.some(x=>!blobs.has(x.id)||!!x.pdf!==(blobs.get(x.id).type==='application/pdf')))throw Error('缺少這本手帳的附件。');
  return {q,blobs}
 }
 async function restore(data,o){
  const q=T.copy(data.q),ids=new Map();
  for(const {row,k,id}of fields(q)){
   if(o.closed)return;
   if(!ids.has(id)){
    const newId=await K.putBlob(data.blobs.get(id));
    if(o.closed){K.drop(newId);return}
    ids.set(id,newId);o.files.push(newId)
   }
   row[k]=ids.get(id)
  }
  q.id=uid('j');q.rev=0;q.name=T.str(q.name,60)+' · 復原';q.created=Date.now();
  storeFresh(q)
 }
 function storeFresh(q){J.store(q);Sheet.closeAll(true);go('book',q);toast('已建立獨立的手帳副本')}
 ACTS.trTransfer=()=>{
  const p=work();if(!p)return;
  form('備份這趟旅行',()=>h`<h3>${p.name}</h3>${quiet('包含本機手帳、歷史、旅伴、票券、聯絡資訊、相片、支出和對話。這份加密檔案適合自己留存或換裝置，請妥善保管。','lock')}
   ${passwordFields(true)}${quiet('請牢記密碼，無法代為找回。每本附件上限合計 40 MB。匯入時會建立新副本。')}
   <output class="trSaving" aria-live="polite"></output>`,async(v,f,o)=>{
    const pw=password(v,true);
    f.querySelector('.trSaving').textContent='整理附件與加密中…';
    let b;try{b=await out(p,pw)}finally{f.querySelector('.trSaving').textContent=''}
    if(!o.closed){saveLocal('BLUU-journey-'+today()+'.bluu',b);Sheet.close();toast('已建立加密備份')}
   },{button:'加密並下載',icon:'lock',protected:true})
 };
 ACTS.trRestore=()=>{
  form('復原一本旅行手帳',()=>h`${K.pick('archive','加密備份','.bluu,application/json')}${passwordFields(false)}
   ${quiet('只開啟自己信任的備份。先核對內容，再加入本機。') }`,async(v,f,o)=>{
    const data=await open(f.elements.archive.files[0],password(v)),p=data.q;
    if(o.closed)return;
    form('確認復原手帳',()=>h`<h2>${p.name}</h2><p>${span(p)} · ${p.size} 人</p>
     ${quiet(p.stops.length+' 站 · '+p.ledger.length+' 筆帳目 · '+data.blobs.size+' 個附件','book')}
     ${quiet('會新增一份副本，原來的手帳會保留。匯入後的手帳依一般資料設定儲存，需要保密的證件請另用保險庫。')}`,
     (_,f,dlg)=>restore(data,dlg),{button:'復原為新手帳',protected:true,icon:'book'})
  },{button:'開啟備份',icon:'lock',protected:true})
 };
 Object.assign(J,{valid,mediaRefs:fields,transfer:{out,open,restore}})
})();
